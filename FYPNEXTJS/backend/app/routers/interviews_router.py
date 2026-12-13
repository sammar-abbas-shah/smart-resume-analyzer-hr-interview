import json
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from app.auth import get_current_user, require_hr, require_jobseeker
from app.config import DB_ENGINE
from app.database import get_connection, utc_now
from app.services.notification_service import create_notification
from app.schemas import (
    InterviewConfigureRequest,
    InterviewHRDecisionRequest,
    InterviewScheduleRequest,
    InterviewSubmitRequest,
)
from app.services.interview_engine import evaluate_interview_answers, generate_interview_questions

router = APIRouter(prefix="/api/interviews", tags=["AI Interviews"])


def _scheduled_at(date_text: str, time_text: str) -> datetime | None:
    try:
        scheduled_date = date.fromisoformat(date_text or "")
        try:
            scheduled_time = time.fromisoformat(time_text or "")
        except ValueError:
            # Existing demo data and older clients use 12-hour times.
            scheduled_time = datetime.strptime(time_text or "", "%I:%M %p").time()
        return datetime.combine(scheduled_date, scheduled_time).astimezone(timezone.utc)
    except ValueError:
        return None


def _expires_at(interview) -> datetime | None:
    try:
        started = datetime.fromisoformat(interview["started_at"] or "")
    except ValueError:
        return None
    if started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    return started + timedelta(minutes=interview["duration_minutes"])


def _locked_interview(conn, interview_id: int, candidate_id: int | None = None):
    cur = conn.cursor()
    if DB_ENGINE != "mysql":
        cur.execute("BEGIN IMMEDIATE")
    sql = "SELECT * FROM interviews WHERE id = ?"
    params = (interview_id,)
    if candidate_id is not None:
        sql += " AND candidate_id = ?"
        params += (candidate_id,)
    if DB_ENGINE == "mysql":
        sql += " FOR UPDATE"
    cur.execute(sql, params)
    interview = cur.fetchone()
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found.")
    return cur, interview


def _check_running_window(interview, now: datetime):
    if interview["status"] != "In Progress":
        raise HTTPException(status_code=409, detail="This interview is not in progress.")
    deadline = _expires_at(interview)
    if not deadline or now >= deadline:
        raise HTTPException(status_code=409, detail="This interview's time limit has expired.")


def _serialize_interview(
    conn, row, include_questions: bool = False, include_result: bool = False,
    include_drafts: bool = False,
) -> dict:
    cur = conn.cursor()
    cur.execute("SELECT title, company_name FROM jobs WHERE id = ?", (row["job_id"],))
    job = cur.fetchone()
    cur.execute("SELECT full_name, email FROM users WHERE id = ?", (row["candidate_id"],))
    cand = cur.fetchone()

    scheduled_at = _scheduled_at(row["scheduled_date"], row["scheduled_time"])
    expires_at = _expires_at(row)
    data = {
        "scheduled_at": scheduled_at.isoformat() if scheduled_at else None,
        "expires_at": expires_at.isoformat() if expires_at else None,
        "server_now": datetime.now(timezone.utc).isoformat(),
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
    }

    if include_questions:
        cur.execute(
            "SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC",
            (row["id"],),
        )
        qs = cur.fetchall()
        ans_map = {}
        if include_drafts or row["status"] == "Completed":
            cur.execute("SELECT * FROM interview_answers WHERE interview_id = ?", (row["id"],))
            ans_map = {a["question_id"]: dict(a) for a in cur.fetchall()}
        data["questions"] = [
            {
                "id": q["id"],
                "question_number": q["question_number"],
                "category": q["category"],
                "difficulty": q["difficulty"],
                "question_text": q["question_text"],
                "answer_text": ans_map[q["id"]]["answer_text"] if q["id"] in ans_map else "",
                "ai_score": ans_map[q["id"]]["ai_score"] if row["status"] == "Completed" and q["id"] in ans_map else None,
                "ai_feedback": ans_map[q["id"]]["ai_feedback"] if q["id"] in ans_map else "",
            }
            for q in qs
        ]

    if include_result:
        cur.execute("SELECT * FROM interview_results WHERE interview_id = ?", (row["id"],))
        res = cur.fetchone()
        data["result"] = dict(res) if res else None

    return data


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
        if app_row["cv_analysis_status"] != "Eligible":
            raise HTTPException(
                status_code=400,
                detail="Only HR-approved Eligible candidates can be invited to an AI Interview.",
            )

        cur.execute("SELECT * FROM jobs WHERE id = ?", (app_row["job_id"],))
        job_row = cur.fetchone()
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
        cur.execute("SELECT * FROM interviews WHERE id = ?", (iv_id,))
        return {
            "interview": _serialize_interview(conn, cur.fetchone(), include_questions=True),
            "message": f"Generated {len(questions)} tailored {req.difficulty} interview questions.",
        }
    finally:
        conn.close()


@router.post("/{interview_id}/schedule")
def schedule_and_invite(interview_id: int, req: InterviewScheduleRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur, iv = _locked_interview(conn, interview_id)
        if iv["status"] in ("In Progress", "Completed") or iv["started_at"]:
            raise HTTPException(status_code=409, detail="An interview that has started cannot be rescheduled.")
        if not _scheduled_at(req.scheduled_date, req.scheduled_time):
            raise HTTPException(status_code=400, detail="Enter a valid interview date and time.")

        new_status = "Invited" if req.send_invitation else "Scheduled"
        cur.execute(
            "UPDATE interviews SET scheduled_date = ?, scheduled_time = ?, status = ? WHERE id = ?",
            (req.scheduled_date, req.scheduled_time, new_status, interview_id),
        )
        now = utc_now()
        cur.execute(
            "UPDATE applications SET final_status = 'Interview Scheduled', updated_at = ? WHERE id = ?",
            (now, iv["application_id"]),
        )
        send = req.send_invitation and (
            iv["status"], iv["scheduled_date"], iv["scheduled_time"]
        ) != ("Invited", req.scheduled_date, req.scheduled_time)
        audit_action = "Interview scheduled & invited" if send else "Interview scheduled"
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, ?, 'hr', ?, 'Eligible', 'Interview Scheduled', ?, ?)
            """,
            (iv["application_id"], hr_user["full_name"], audit_action, f"Scheduled for {req.scheduled_date} at {req.scheduled_time}.", now),
        )
        if send:
            create_notification(
                conn, iv["candidate_id"], "jobseeker", "interview_invitation",
                "Interview invitation",
                f"{iv['title']} is scheduled for {req.scheduled_date} at {req.scheduled_time} (server time).",
                related_job_id=iv["job_id"], related_application_id=iv["application_id"],
                related_interview_id=interview_id,
            )
        conn.commit()
        cur.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,))
        return {
            "interview": _serialize_interview(conn, cur.fetchone(), include_questions=True),
            "message": "Interview scheduled and in-app invitation sent." if send else "Interview schedule saved.",
        }
    finally:
        conn.close()


@router.get("")
def list_interviews(user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        if user["role"] == "hr":
            cur.execute("SELECT * FROM interviews ORDER BY id DESC")
        else:
            cur.execute(
                "SELECT * FROM interviews WHERE candidate_id = ? AND status IN ('Scheduled', 'Invited', 'In Progress', 'Completed') ORDER BY id DESC",
                (user["sub"],),
            )
        rows = cur.fetchall()
        return {"interviews": [_serialize_interview(conn, r, include_result=True) for r in rows]}
    finally:
        conn.close()


@router.get("/{interview_id}")
def get_interview_detail(interview_id: int, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,))
        iv = cur.fetchone()
        if not iv:
            raise HTTPException(status_code=404, detail="Interview not found.")
        if user["role"] == "jobseeker" and iv["candidate_id"] != user["sub"]:
            raise HTTPException(status_code=403, detail="Access denied.")
        candidate = user["role"] == "jobseeker"
        return {
            "interview": _serialize_interview(
                conn, iv,
                include_questions=not candidate or iv["status"] in ("In Progress", "Completed"),
                include_result=True,
                include_drafts=candidate,
            )
        }
    finally:
        conn.close()


@router.post("/{interview_id}/start")
def start_interview(interview_id: int, user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        cur, iv = _locked_interview(conn, interview_id, user["sub"])
        now = datetime.now(timezone.utc)
        if iv["status"] == "Completed":
            raise HTTPException(status_code=400, detail="Interview has already been completed.")
        if iv["status"] == "In Progress":
            _check_running_window(iv, now)
        else:
            if iv["status"] not in ("Scheduled", "Invited"):
                raise HTTPException(status_code=409, detail="This interview is not available to start.")
            scheduled_at = _scheduled_at(iv["scheduled_date"], iv["scheduled_time"])
            if not scheduled_at or now < scheduled_at:
                raise HTTPException(status_code=409, detail="This interview is not open yet. Check the scheduled start time.")
            cur.execute(
                "UPDATE interviews SET status = 'In Progress', started_at = ? WHERE id = ?",
                (now.isoformat(), interview_id),
            )
            cur.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,))
            iv = cur.fetchone()
        result = _serialize_interview(conn, iv, include_questions=True, include_drafts=True)
        conn.commit()
        return {"interview": result}
    finally:
        conn.close()


@router.put("/{interview_id}/draft")
def save_interview_draft(
    interview_id: int, req: InterviewSubmitRequest, user: dict = Depends(require_jobseeker),
):
    conn = get_connection()
    try:
        cur, iv = _locked_interview(conn, interview_id, user["sub"])
        _check_running_window(iv, datetime.now(timezone.utc))
        cur.execute("SELECT id FROM interview_questions WHERE interview_id = ?", (interview_id,))
        question_ids = {row["id"] for row in cur.fetchall()}
        answers = {answer.question_id: answer.answer_text for answer in req.answers}
        if not answers.keys() <= question_ids:
            raise HTTPException(status_code=400, detail="A draft answer refers to an invalid question.")
        for question_id, answer_text in answers.items():
            cur.execute(
                "DELETE FROM interview_answers WHERE interview_id = ? AND question_id = ?",
                (interview_id, question_id),
            )
            cur.execute(
                """
                INSERT INTO interview_answers (interview_id, question_id, answer_text, ai_score, ai_feedback)
                VALUES (?, ?, ?, 0, '')
                """,
                (interview_id, question_id, answer_text),
            )
        conn.commit()
        return {"message": "Interview draft saved."}
    finally:
        conn.close()


@router.post("/{interview_id}/submit")
def submit_interview(interview_id: int, req: InterviewSubmitRequest, user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        cur, iv = _locked_interview(conn, interview_id, user["sub"])
        received_at = datetime.now(timezone.utc)
        if iv["status"] == "Completed":
            raise HTTPException(status_code=400, detail="Interview has already been submitted.")
        _check_running_window(iv, received_at)

        cur.execute("SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC", (interview_id,))
        qs = [
            {
                "id": q["id"],
                "category": q["category"],
                "expected_keywords": json.loads(q["expected_keywords_json"] or "[]"),
            }
            for q in cur.fetchall()
        ]
        cur.execute("SELECT question_id, answer_text FROM interview_answers WHERE interview_id = ?", (interview_id,))
        answers_map = {row["question_id"]: row["answer_text"] for row in cur.fetchall()}
        answers_map.update({a.question_id: a.answer_text for a in req.answers})
        evaluation = evaluate_interview_answers(qs, answers_map)

        now = received_at.strftime("%Y-%m-%dT%H:%M:%SZ")
        cur.execute("DELETE FROM interview_answers WHERE interview_id = ?", (interview_id,))
        for pq in evaluation["per_question"]:
            cur.execute(
                """
                INSERT INTO interview_answers (interview_id, question_id, answer_text, ai_score, ai_feedback)
                VALUES (?, ?, ?, ?, ?)
                """,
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
                evaluation["areas_for_improvement"], now,
            ),
        )

        cur.execute("UPDATE interviews SET status = 'Completed', submitted_at = ? WHERE id = ?", (now, interview_id))
        cur.execute(
            "UPDATE applications SET final_status = 'Interview Completed', updated_at = ? WHERE id = ?",
            (now, iv["application_id"]),
        )
        create_notification(
            conn, iv["hr_id"], "hr", "interview_submitted",
            "Interview submitted",
            f"{user['full_name']} submitted {iv['title']}. The evaluation is ready to review.",
            related_job_id=iv["job_id"], related_application_id=iv["application_id"],
            related_interview_id=interview_id,
        )
        conn.commit()
        cur.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,))
        return {
            "interview": _serialize_interview(conn, cur.fetchone(), include_questions=True, include_result=True),
            "message": "Interview submitted and AI-assisted evaluation report generated.",
        }
    finally:
        conn.close()


@router.post("/{interview_id}/hr-decision")
def hr_interview_decision(interview_id: int, req: InterviewHRDecisionRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur, iv = _locked_interview(conn, interview_id)
        cur.execute("SELECT hr_decision FROM interview_results WHERE interview_id = ?", (interview_id,))
        previous = cur.fetchone()
        if not previous:
            raise HTTPException(status_code=409, detail="An interview must have an evaluation before a decision can be recorded.")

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
        if previous["hr_decision"] != req.decision:
            create_notification(
                conn, iv["candidate_id"], "jobseeker", "interview_decision",
                "Interview decision",
                f"The recruiter recorded a decision of {req.decision} for {iv['title']}.",
                related_job_id=iv["job_id"], related_application_id=iv["application_id"],
                related_interview_id=interview_id,
            )
        conn.commit()
        cur.execute("SELECT * FROM interviews WHERE id = ?", (interview_id,))
        return {
            "interview": _serialize_interview(conn, cur.fetchone(), include_questions=True, include_result=True),
            "message": f"Candidate decision recorded: {req.decision}.",
        }
    finally:
        conn.close()
