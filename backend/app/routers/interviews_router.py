import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from app.access import ensure_hr_job, hr_owner_clause, hr_owns_job
from app.auth import get_current_user, require_hr, require_jobseeker
from app.database import get_connection, utc_now
from app.schemas import (
    InterviewConfigureRequest,
    InterviewHRDecisionRequest,
    InterviewScheduleRequest,
    InterviewSubmitRequest,
)
from app.services.interview_engine import evaluate_interview_answers, generate_interview_questions
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/interviews", tags=["AI Interviews"])

MAX_ANSWER_CHARS = 8000
ACTIVE_STATUSES = ("Generated", "Scheduled", "Invited", "In Progress")
_TIME_FORMATS = ("%I:%M %p", "%I:%M%p", "%I %p", "%H:%M", "%H:%M:%S")


# ----------------------------------------------------------------------------------------------
# Time helpers
#   started_at / submitted_at are stored in UTC ("2026-12-11T09:30:00Z").
#   scheduled_date / scheduled_time are what HR typed, read as the server's local time.
# ----------------------------------------------------------------------------------------------
def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_utc(value) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.strptime(str(value), "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        try:
            dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None


def parse_schedule(date_str: str, time_str: str) -> datetime | None:
    """Reads HR's date + time as the server's local time. Returns an aware datetime, or None if unreadable."""
    try:
        day = datetime.strptime((date_str or "").strip(), "%Y-%m-%d")
    except ValueError:
        return None
    raw = (time_str or "").strip().upper().replace(".", "")
    for fmt in _TIME_FORMATS:
        try:
            t = datetime.strptime(raw, fmt)
            break
        except ValueError:
            continue
    else:
        return None
    return datetime.combine(day.date(), t.time()).astimezone()  # naive -> server local time zone


def _available_at(iv) -> datetime | None:
    return parse_schedule(iv["scheduled_date"] or "", iv["scheduled_time"] or "")


def _deadline(iv) -> datetime | None:
    started = _parse_utc(iv["started_at"])
    if not started:
        return None
    return started + timedelta(minutes=int(iv["duration_minutes"] or 25))


def _start_state(iv, now: datetime) -> tuple[bool, str]:
    """Whether the candidate may open the interview now, and why not."""
    st = iv["status"]
    if st == "Completed":
        return False, "This interview has been submitted."
    if st == "In Progress":
        return True, ""
    if st == "Generated":
        return False, "HR has not scheduled this interview yet."
    available = _available_at(iv)
    if available and now < available:
        local = available.astimezone()
        return False, f"Opens on {local.strftime('%d %b %Y')} at {local.strftime('%I:%M %p').lstrip('0')}."
    return True, ""


# ----------------------------------------------------------------------------------------------
# Serialization
# ----------------------------------------------------------------------------------------------
def _serialize_interview(
    conn,
    row,
    include_questions: bool = False,
    include_result: bool = False,
    viewer_role: str = "hr",
) -> dict:
    cur = conn.cursor()
    cur.execute("SELECT title, company_name FROM jobs WHERE id = ?", (row["job_id"],))
    job = cur.fetchone()
    cur.execute("SELECT full_name, email FROM users WHERE id = ?", (row["candidate_id"],))
    cand = cur.fetchone()

    now = _now_utc()
    available = _available_at(row)
    deadline = _deadline(row)
    can_start, blocked_reason = _start_state(row, now)
    remaining = None
    if row["status"] == "In Progress" and deadline:
        remaining = max(0, int((deadline - now).total_seconds()))

    data = {
        "id": row["id"],
        "application_id": row["application_id"],
        "job_id": row["job_id"],
        "job_title": job["title"] if job else "",
        "company_name": job["company_name"] if job else "",
        "candidate_id": row["candidate_id"],
        "candidate_name": cand["full_name"] if cand else "",
        "candidate_email": cand["email"] if cand else "",
        "title": row["title"],
        "difficulty": row["difficulty"],
        "num_questions": row["num_questions"],
        "duration_minutes": row["duration_minutes"],
        "interview_type": row["interview_type"],
        "status": row["status"],
        "scheduled_date": row["scheduled_date"] or "",
        "scheduled_time": row["scheduled_time"] or "",
        "started_at": row["started_at"] or "",
        "submitted_at": row["submitted_at"] or "",
        "created_at": row["created_at"],
        # Timing, all decided by the server so a wrong phone clock cannot change it
        "server_time": _iso(now),
        "available_at": _iso(available) if available else "",
        "deadline_at": _iso(deadline) if deadline else "",
        "remaining_seconds": remaining,
        "can_start": can_start,
        "start_blocked_reason": blocked_reason,
    }

    if include_questions:
        # A candidate only sees the questions once the interview has actually been started.
        withhold = viewer_role == "jobseeker" and row["status"] not in ("In Progress", "Completed")
        data["questions_withheld"] = withhold
        if withhold:
            data["questions"] = []
        else:
            cur.execute(
                "SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC",
                (row["id"],),
            )
            qs = cur.fetchall()
            cur.execute("SELECT * FROM interview_answers WHERE interview_id = ?", (row["id"],))
            ans_map = {a["question_id"]: dict(a) for a in cur.fetchall()}
            graded = row["status"] == "Completed"
            data["questions"] = [
                {
                    "id": q["id"],
                    "question_number": q["question_number"],
                    "category": q["category"],
                    "difficulty": q["difficulty"],
                    "question_text": q["question_text"],
                    "answer_text": ans_map[q["id"]]["answer_text"] if q["id"] in ans_map else "",
                    "ai_score": ans_map[q["id"]]["ai_score"] if graded and q["id"] in ans_map else None,
                    "ai_feedback": ans_map[q["id"]]["ai_feedback"] if graded and q["id"] in ans_map else "",
                }
                for q in qs
            ]

    if include_result:
        cur.execute("SELECT * FROM interview_results WHERE interview_id = ?", (row["id"],))
        res = cur.fetchone()
        data["result"] = dict(res) if res else None

    return data


def _get_interview(conn, interview_id: int):
    cur = conn.cursor()
    cur.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,))
    return cur.fetchone()


def _ensure_access(conn, user: dict, iv):
    if not iv:
        raise HTTPException(status_code=404, detail="Interview not found.")
    if user.get("role") == "jobseeker":
        if iv["candidate_id"] != user["sub"]:
            raise HTTPException(status_code=404, detail="Interview not found.")
    elif iv["hr_id"] != user["sub"]:  # the recruiter who set up the interview always keeps access
        cur = conn.cursor()
        cur.execute("SELECT * FROM jobs WHERE id = ?", (iv["job_id"],))
        if not hr_owns_job(conn, user, cur.fetchone()):
            raise HTTPException(status_code=403, detail="Access denied. This interview belongs to another company.")
    return iv


# ----------------------------------------------------------------------------------------------
# Saving answers and grading
# ----------------------------------------------------------------------------------------------
def _question_ids(conn, interview_id: int) -> set[int]:
    cur = conn.cursor()
    cur.execute("SELECT id FROM interview_questions WHERE interview_id = ?", (interview_id,))
    return {r["id"] for r in cur.fetchall()}


def _saved_answers(conn, interview_id: int) -> dict[int, str]:
    cur = conn.cursor()
    cur.execute("SELECT question_id, answer_text FROM interview_answers WHERE interview_id = ?", (interview_id,))
    return {r["question_id"]: r["answer_text"] or "" for r in cur.fetchall()}


def _upsert_draft_answers(conn, interview_id: int, answers: list) -> int:
    valid = _question_ids(conn, interview_id)
    cur = conn.cursor()
    saved = 0
    for a in answers:
        if a.question_id not in valid:
            continue
        text = (a.answer_text or "")[:MAX_ANSWER_CHARS]
        cur.execute(
            "SELECT id FROM interview_answers WHERE interview_id = ? AND question_id = ?",
            (interview_id, a.question_id),
        )
        existing = cur.fetchone()
        if existing:
            cur.execute("UPDATE interview_answers SET answer_text = ? WHERE id = ?", (text, existing["id"]))
        else:
            cur.execute(
                "INSERT INTO interview_answers (interview_id, question_id, answer_text, ai_score, ai_feedback) VALUES (?, ?, ?, 0, '')",
                (interview_id, a.question_id, text),
            )
        saved += 1
    return saved


def _finalize(conn, iv, answers_map: dict[int, str], submitted_at: str, auto: bool) -> None:
    """Grades the answers and closes the interview. Used by a normal submit and when time runs out."""
    cur = conn.cursor()
    interview_id = iv["id"]
    cur.execute("SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC", (interview_id,))
    qs = [
        {"id": q["id"], "category": q["category"], "expected_keywords": json.loads(q["expected_keywords_json"] or "[]")}
        for q in cur.fetchall()
    ]
    evaluation = evaluate_interview_answers(qs, answers_map)

    cur.execute("DELETE FROM interview_answers WHERE interview_id = ?", (interview_id,))
    for pq in evaluation["per_question"]:
        cur.execute(
            "INSERT INTO interview_answers (interview_id, question_id, answer_text, ai_score, ai_feedback) VALUES (?, ?, ?, ?, ?)",
            (interview_id, pq["question_id"], pq["answer_text"], pq["ai_score"], pq["ai_feedback"]),
        )
    cur.execute(
        """
        INSERT OR REPLACE INTO interview_results (
            interview_id, overall_score, technical_score, communication_score,
            problem_solving_score, relevant_skills_score, answered_count, total_questions,
            strengths, areas_for_improvement, hr_decision, hr_note, evaluated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Review', '', ?)
        """,
        (
            interview_id, evaluation["overall_score"], evaluation["technical_score"],
            evaluation["communication_score"], evaluation["problem_solving_score"],
            evaluation["relevant_skills_score"], evaluation["answered_count"],
            evaluation["total_questions"], evaluation["strengths"],
            evaluation["areas_for_improvement"], utc_now(),
        ),
    )
    now = utc_now()
    cur.execute("UPDATE interviews SET status = 'Completed', submitted_at = ? WHERE id = ?", (submitted_at, interview_id))
    cur.execute(
        "UPDATE applications SET final_status = 'Interview Completed', updated_at = ? WHERE id = ?",
        (now, iv["application_id"]),
    )
    cur.execute("SELECT full_name FROM users WHERE id = ?", (iv["candidate_id"],))
    cand = cur.fetchone()
    cand_name = cand["full_name"] if cand else "Candidate"
    cur.execute(
        """
        INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
        VALUES (?, ?, ?, ?, 'Interview Scheduled', 'Interview Completed', ?, ?)
        """,
        (
            iv["application_id"],
            "System" if auto else cand_name,
            "system" if auto else "jobseeker",
            "Interview time expired" if auto else "Interview submitted",
            "Time limit reached. The answers saved before the deadline were submitted automatically."
            if auto else f"Answered {evaluation['answered_count']} of {evaluation['total_questions']} questions.",
            now,
        ),
    )
    create_notification(
        conn, iv["hr_id"], "hr", "interview_completed",
        f"Interview completed: {cand_name}",
        (
            f"{cand_name} finished the AI interview for {iv['title'].split(' — ')[0]} "
            f"with a score of {evaluation['overall_score']}/10"
            + (" (time ran out; saved answers were submitted)." if auto else ".")
        ),
        related_job_id=iv["job_id"], related_application_id=iv["application_id"], related_interview_id=interview_id,
    )
    if auto:
        create_notification(
            conn, iv["candidate_id"], "jobseeker", "interview_completed",
            "Interview time is up",
            f"Your time for {iv['title'].split(' — ')[0]} ran out, so the answers you had saved were submitted.",
            related_job_id=iv["job_id"], related_application_id=iv["application_id"], related_interview_id=interview_id,
        )


def _closed_by_timer(iv) -> bool:
    deadline = _deadline(iv)
    return bool(iv and iv["status"] == "Completed" and deadline and iv["submitted_at"] == _iso(deadline))


def _close_if_expired(conn, iv):
    """If an interview in progress has passed its deadline, submit what was saved and close it."""
    if not iv or iv["status"] != "In Progress":
        return iv, False
    deadline = _deadline(iv)
    if not deadline or _now_utc() < deadline:
        return iv, False
    _finalize(conn, iv, _saved_answers(conn, iv["id"]), _iso(deadline), auto=True)
    conn.commit()
    return _get_interview(conn, iv["id"]), True


# ----------------------------------------------------------------------------------------------
# HR endpoints
# ----------------------------------------------------------------------------------------------
@router.post("/configure", status_code=status.HTTP_201_CREATED)
def configure_and_generate_interview(req: InterviewConfigureRequest, hr_user: dict = Depends(require_hr)):
    """Only candidates approved as Eligible/Shortlisted can be configured for an AI interview."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM applications WHERE id = ?", (req.application_id,))
        app_row = cur.fetchone()
        if not app_row:
            raise HTTPException(status_code=404, detail="Application not found.")
        job_row = ensure_hr_job(conn, hr_user, app_row["job_id"])
        if app_row["cv_analysis_status"] != "Eligible":
            raise HTTPException(
                status_code=400,
                detail="Only HR-approved Eligible candidates can be invited to an AI Interview.",
            )
        placeholders = ",".join("?" for _ in ACTIVE_STATUSES)
        cur.execute(
            f"SELECT id, status FROM interviews WHERE application_id = ? AND status IN ({placeholders})",
            (req.application_id, *ACTIVE_STATUSES),
        )
        open_iv = cur.fetchone()
        if open_iv:
            raise HTTPException(
                status_code=409,
                detail=f"This candidate already has an open AI interview (#{open_iv['id']}, {open_iv['status']}). "
                "Finish or use that one instead of generating another.",
            )

        job = {
            "title": job_row["title"],
            "description": job_row["description"],
            "required_qualification": job_row["required_qualification"],
            "required_subject": job_row["required_subject"],
            "required_skills": json.loads(job_row["required_skills_json"] or "[]"),
        }
        cur.execute(
            "SELECT extracted_json FROM cv_analysis_reports WHERE application_id = ? ORDER BY version DESC LIMIT 1",
            (req.application_id,),
        )
        rep = cur.fetchone()
        extracted = json.loads(rep["extracted_json"]) if rep else {}

        questions = generate_interview_questions(
            job=job,
            extracted_cv=extracted,
            difficulty=req.difficulty,
            num_questions=req.num_questions,
            interview_type=req.interview_type,
        )

        now = utc_now()
        title = f"{job_row['title']} — AI Interview"
        cur.execute(
            """
            INSERT INTO interviews (
                application_id, job_id, candidate_id, hr_id, title, difficulty,
                num_questions, duration_minutes, interview_type, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Generated', ?)
            """,
            (
                req.application_id, app_row["job_id"], app_row["candidate_id"], hr_user["sub"],
                title, req.difficulty, req.num_questions, req.duration_minutes, req.interview_type, now,
            ),
        )
        iv_id = cur.lastrowid
        for q in questions:
            cur.execute(
                """
                INSERT INTO interview_questions (interview_id, question_number, category, difficulty, question_text, expected_keywords_json)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (iv_id, q["question_number"], q["category"], q["difficulty"], q["question_text"], json.dumps(q["expected_keywords"])),
            )
        conn.commit()
        return {
            "interview": _serialize_interview(conn, _get_interview(conn, iv_id), include_questions=True),
            "message": f"Generated {len(questions)} tailored {req.difficulty} interview questions.",
        }
    finally:
        conn.close()


@router.post("/{interview_id}/schedule")
def schedule_and_invite(interview_id: int, req: InterviewScheduleRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        iv = _ensure_access(conn, hr_user, _get_interview(conn, interview_id))
        if iv["status"] in ("In Progress", "Completed"):
            raise HTTPException(
                status_code=400,
                detail=f"This interview is already {iv['status'].lower()} and can no longer be rescheduled.",
            )
        when = parse_schedule(req.scheduled_date, req.scheduled_time)
        if not when:
            raise HTTPException(
                status_code=400,
                detail="Enter the date as YYYY-MM-DD and the time like 10:30 AM or 14:30 (server time).",
            )
        date_str = when.strftime("%Y-%m-%d")
        time_str = when.strftime("%I:%M %p")
        was_scheduled = bool(iv["scheduled_date"])

        new_status = "Invited" if req.send_invitation else "Scheduled"
        cur.execute(
            "UPDATE interviews SET scheduled_date = ?, scheduled_time = ?, status = ? WHERE id = ?",
            (date_str, time_str, new_status, interview_id),
        )
        now = utc_now()
        cur.execute("SELECT final_status FROM applications WHERE id = ?", (iv["application_id"],))
        app_row = cur.fetchone()
        prev_status = app_row["final_status"] if app_row else ""
        cur.execute(
            "UPDATE applications SET final_status = 'Interview Scheduled', updated_at = ? WHERE id = ?",
            (now, iv["application_id"]),
        )
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, ?, 'hr', ?, ?, 'Interview Scheduled', ?, ?)
            """,
            (
                iv["application_id"], hr_user["full_name"],
                "Interview rescheduled" if was_scheduled else "Interview scheduled & invited",
                prev_status, f"Scheduled for {date_str} at {time_str} (server time).", now,
            ),
        )
        if req.send_invitation:
            job_title = iv["title"].split(" — ")[0]
            create_notification(
                conn, iv["candidate_id"], "jobseeker", "interview_invitation",
                f"{'Interview rescheduled' if was_scheduled else 'AI interview invitation'}: {job_title}",
                f"Your AI interview opens on {when.strftime('%d %b %Y')} at {time_str.lstrip('0')}. "
                f"You will have {iv['duration_minutes']} minutes for {iv['num_questions']} questions once you start.",
                related_job_id=iv["job_id"], related_application_id=iv["application_id"], related_interview_id=interview_id,
            )
        conn.commit()
        return {
            "interview": _serialize_interview(conn, _get_interview(conn, interview_id), include_questions=True),
            "message": "Interview scheduled and invitation sent to candidate."
            if req.send_invitation else "Interview scheduled.",
        }
    finally:
        conn.close()


@router.get("")
def list_interviews(user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        if user["role"] == "hr":
            clause, params = hr_owner_clause(conn, user, "j")
            cur.execute(
                f"SELECT i.* FROM interviews i JOIN jobs j ON j.id = i.job_id WHERE ({clause} OR i.hr_id = ?) ORDER BY i.id DESC",
                [*params, user["sub"]],
            )
        else:
            cur.execute(
                "SELECT * FROM interviews WHERE candidate_id = ? AND status IN ('Scheduled', 'Invited', 'In Progress', 'Completed') ORDER BY id DESC",
                (user["sub"],),
            )
        rows = [_close_if_expired(conn, r)[0] for r in cur.fetchall()]
        return {
            "interviews": [_serialize_interview(conn, r, include_result=True, viewer_role=user["role"]) for r in rows],
            "server_time": _iso(_now_utc()),
        }
    finally:
        conn.close()


@router.get("/{interview_id}")
def get_interview_detail(interview_id: int, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        iv = _ensure_access(conn, user, _get_interview(conn, interview_id))
        iv, _ = _close_if_expired(conn, iv)
        return {
            "interview": _serialize_interview(
                conn, iv, include_questions=True, include_result=True, viewer_role=user["role"]
            )
        }
    finally:
        conn.close()


# ----------------------------------------------------------------------------------------------
# Candidate endpoints
# ----------------------------------------------------------------------------------------------
@router.post("/{interview_id}/start")
def start_interview(interview_id: int, user: dict = Depends(require_jobseeker)):
    """Starts the interview, or resumes it with the original timer and the answers saved so far."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        iv = _ensure_access(conn, user, _get_interview(conn, interview_id))
        iv, expired_now = _close_if_expired(conn, iv)
        expired_now = expired_now or _closed_by_timer(iv)
        if iv["status"] == "Completed":
            raise HTTPException(
                status_code=409 if expired_now else 400,
                detail="Time is up. Your saved answers were submitted automatically."
                if expired_now else "Interview has already been completed.",
            )
        if iv["status"] != "In Progress":
            allowed, reason = _start_state(iv, _now_utc())
            if not allowed:
                raise HTTPException(status_code=400, detail=reason)
            cur.execute(
                "UPDATE interviews SET status = 'In Progress', started_at = ? WHERE id = ? AND status <> 'In Progress'",
                (utc_now(), interview_id),
            )
            conn.commit()
        iv = _get_interview(conn, interview_id)
        return {"interview": _serialize_interview(conn, iv, include_questions=True, viewer_role="jobseeker")}
    finally:
        conn.close()


@router.put("/{interview_id}/draft")
def save_interview_draft(interview_id: int, req: InterviewSubmitRequest, user: dict = Depends(require_jobseeker)):
    """Autosaves answers while the interview is running. Rejected at or after the deadline."""
    conn = get_connection()
    try:
        iv = _ensure_access(conn, user, _get_interview(conn, interview_id))
        iv, expired_now = _close_if_expired(conn, iv)
        expired_now = expired_now or _closed_by_timer(iv)
        if iv["status"] == "Completed":
            raise HTTPException(
                status_code=409,
                detail="Time is up. Your saved answers were submitted automatically."
                if expired_now else "This interview has already been submitted.",
            )
        if iv["status"] != "In Progress":
            raise HTTPException(status_code=400, detail="Start the interview before saving answers.")
        saved = _upsert_draft_answers(conn, interview_id, req.answers)
        conn.commit()
        deadline = _deadline(iv)
        return {
            "saved": saved,
            "saved_at": utc_now(),
            "deadline_at": _iso(deadline) if deadline else "",
            "remaining_seconds": max(0, int((deadline - _now_utc()).total_seconds())) if deadline else None,
        }
    finally:
        conn.close()


@router.post("/{interview_id}/submit")
def submit_interview(interview_id: int, req: InterviewSubmitRequest, user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        iv = _ensure_access(conn, user, _get_interview(conn, interview_id))
        iv, expired_now = _close_if_expired(conn, iv)
        expired_now = expired_now or _closed_by_timer(iv)
        if iv["status"] == "Completed":
            raise HTTPException(
                status_code=409 if expired_now else 400,
                detail="Time is up. Your saved answers were submitted automatically."
                if expired_now else "Interview has already been submitted.",
            )
        if iv["status"] != "In Progress":
            raise HTTPException(status_code=400, detail="Start the interview before submitting it.")

        valid = _question_ids(conn, interview_id)
        answers_map = _saved_answers(conn, interview_id)
        for a in req.answers:
            if a.question_id in valid:
                answers_map[a.question_id] = (a.answer_text or "")[:MAX_ANSWER_CHARS]

        _finalize(conn, iv, answers_map, utc_now(), auto=False)
        conn.commit()
        return {
            "interview": _serialize_interview(
                conn, _get_interview(conn, interview_id), include_questions=True, include_result=True,
                viewer_role="jobseeker",
            ),
            "message": "Interview submitted and AI-assisted evaluation report generated.",
        }
    finally:
        conn.close()


@router.post("/{interview_id}/hr-decision")
def hr_interview_decision(interview_id: int, req: InterviewHRDecisionRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        iv = _ensure_access(conn, hr_user, _get_interview(conn, interview_id))
        iv, _ = _close_if_expired(conn, iv)
        cur.execute("SELECT id FROM interview_results WHERE interview_id = ?", (interview_id,))
        if iv["status"] != "Completed" or not cur.fetchone():
            raise HTTPException(
                status_code=400,
                detail="A decision can be recorded only after the candidate has completed the interview.",
            )

        cur.execute(
            "UPDATE interview_results SET hr_decision = ?, hr_note = ? WHERE interview_id = ?",
            (req.decision, req.note.strip(), interview_id),
        )
        final_app_status = (
            "Selected" if req.decision == "Approved"
            else ("Rejected" if req.decision == "Rejected" else "Shortlisted")
        )
        now = utc_now()
        cur.execute(
            "UPDATE applications SET final_status = ?, updated_at = ? WHERE id = ?",
            (final_app_status, now, iv["application_id"]),
        )
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, ?, 'hr', ?, 'Interview Completed', ?, ?, ?)
            """,
            (iv["application_id"], hr_user["full_name"], f"Interview {req.decision}", final_app_status, req.note.strip() or f"HR recorded: {req.decision}", now),
        )
        job_title = iv["title"].split(" — ")[0]
        messages = {
            "Approved": ("cv_accepted", f"You have been selected: {job_title}",
                         f"Congratulations! HR approved your AI interview for {job_title}."),
            "Shortlisted": ("interview_decision", f"You are shortlisted: {job_title}",
                            f"HR shortlisted you after the AI interview for {job_title}."),
            "Hold": ("interview_decision", f"Interview on hold: {job_title}",
                     f"HR has put your interview for {job_title} on hold for now."),
            "Rejected": ("cv_rejected", f"Interview result: {job_title}",
                         f"HR decided not to move forward with your application for {job_title}."),
        }
        cat, title, msg = messages.get(req.decision, messages["Hold"])
        if req.note.strip():
            msg = f"{msg} Note from HR: {req.note.strip()[:200]}"
        create_notification(
            conn, iv["candidate_id"], "jobseeker", cat, title, msg,
            related_job_id=iv["job_id"], related_application_id=iv["application_id"], related_interview_id=interview_id,
        )
        conn.commit()
        return {
            "interview": _serialize_interview(conn, _get_interview(conn, interview_id), include_questions=True, include_result=True),
            "message": f"Candidate decision recorded: {req.decision}.",
        }
    finally:
        conn.close()
