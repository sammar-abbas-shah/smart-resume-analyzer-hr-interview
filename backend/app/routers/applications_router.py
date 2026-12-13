import json
import secrets
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from app.auth import get_current_user, require_hr, require_jobseeker
from app.config import MAX_CV_SIZE_BYTES, UPLOADS_DIR
from app.database import get_connection, utc_now
from app.schemas import CorrectExtractionRequest, CorrectionRequestIn, HRDecisionRequest
from app.services.cv_analyzer import analyze_cv_against_job
from app.services.cv_extractor import extract_cv_entities, extract_text_from_file
from app.services.cv_storage import get_cv_sections_from_db, save_fulfillment_report, save_parsed_cv_sections
from app.services.ml_inference import ml_model
from app.services.requirement_fulfillment_analyzer import analyze_requirement_fulfillment
from app.services.notification_service import create_notification
from app.access import ensure_application_access, hr_owner_clause

router = APIRouter(prefix="/api/applications", tags=["Applications & CV Analyzer"])


def _fetch_job_with_restrictions(conn, job_id: int):
    cur = conn.cursor()
    cur.execute("SELECT * FROM jobs WHERE id = ?", (job_id,))
    job_row = cur.fetchone()
    if not job_row:
        return None, []
    job = {
        "id": job_row["id"],
        "title": job_row["title"],
        "company_name": job_row["company_name"],
        "description": job_row["description"],
        "location": job_row["location"],
        "required_qualification": job_row["required_qualification"],
        "required_subject": job_row["required_subject"],
        "required_experience": job_row["required_experience"],
        "required_skills": json.loads(job_row["required_skills_json"] or "[]"),
        "required_certifications": json.loads(job_row["required_certifications_json"] or "[]"),
    }
    cur.execute("SELECT * FROM restricted_institutions WHERE job_id = ?", (job_id,))
    restricted = [dict(r) for r in cur.fetchall()]
    return job, restricted


def _serialize_application(conn, app_row, include_history: bool = False) -> dict:
    cur = conn.cursor()
    cur.execute(
        """SELECT j.title, j.company_name, j.location, j.required_qualification, j.required_subject, j.required_experience,
                  c.logo_url AS company_logo_url, c.brand_color AS company_brand_color
           FROM jobs j LEFT JOIN companies c ON c.id = j.company_id WHERE j.id = ?""",
        (app_row["job_id"],),
    )
    job = cur.fetchone()
    cur.execute("SELECT full_name, email, phone FROM users WHERE id = ?", (app_row["candidate_id"],))
    cand = cur.fetchone()

    cur.execute(
        "SELECT * FROM cv_analysis_reports WHERE application_id = ? ORDER BY version DESC LIMIT 1",
        (app_row["id"],),
    )
    rep = cur.fetchone()
    latest_report = None
    if rep:
        latest_report = {
            "id": rep["id"],
            "version": rep["version"],
            "overall_match": rep["overall_match"],
            "education_match": rep["education_match"],
            "subject_match": rep["subject_match"],
            "experience_match": rep["experience_match"],
            "skills_match": rep["skills_match"],
            "certification_match": rep["certification_match"],
            "semantic_ml_score": rep["semantic_ml_score"],
            "predicted_category": rep["predicted_category"],
            "institution_policy_status": rep["institution_policy_status"],
            "institution_policy_note": rep["institution_policy_note"],
            "extracted": json.loads(rep["extracted_json"] or "{}"),
            "matched_requirements": json.loads(rep["matched_requirements_json"] or "[]"),
            "missing_requirements": json.loads(rep["missing_requirements_json"] or "[]"),
            "eligibility_explanation": rep["eligibility_explanation"],
            "ai_recommendation": rep["ai_recommendation"],
            "status": rep["status"],
            "created_by": rep["created_by"],
            "created_at": rep["created_at"],
        }

    cur.execute("SELECT id, status FROM interviews WHERE application_id = ? ORDER BY id DESC LIMIT 1", (app_row["id"],))
    iv = cur.fetchone()

    result = {
        "id": app_row["id"],
        "job_id": app_row["job_id"],
        "job_title": job["title"] if job else "",
        "company_name": job["company_name"] if job else "",
        "job_location": job["location"] if job else "",
        "candidate_id": app_row["candidate_id"],
        "candidate_name": cand["full_name"] if cand else "",
        "candidate_email": cand["email"] if cand else "",
        "cv_filename": app_row["cv_filename"],
        "cv_size_bytes": app_row["cv_size_bytes"],
        "cv_analysis_status": app_row["cv_analysis_status"],
        "final_status": app_row["final_status"],
        "interview_id": iv["id"] if iv else None,
        "interview_status": iv["status"] if iv else "Not Scheduled",
        "applied_at": app_row["applied_at"],
        "updated_at": app_row["updated_at"],
        "company_logo_url": (job["company_logo_url"] if job and "company_logo_url" in job.keys() else "") or "",
        "company_brand_color": (job["company_brand_color"] if job and "company_brand_color" in job.keys() else "#2EB67D") or "#2EB67D",
        "cv_id": app_row["cv_id"] if "cv_id" in app_row.keys() else None,
        "latest_report": latest_report,
    }
    cur.execute(
        "SELECT * FROM requirement_fulfillment_reports WHERE application_id = ? ORDER BY id DESC LIMIT 1",
        (app_row["id"],),
    )
    rf = cur.fetchone()
    if rf:
        result["requirement_fulfillment"] = {
            "fulfills_requirements": bool(rf["fulfills_requirements"]),
            "fulfillment_verdict": rf["fulfillment_verdict"],
            "mandatory_passed": rf["mandatory_passed"],
            "mandatory_total": rf["mandatory_total"],
            "passed_checks": json.loads(rf["passed_checks_json"] or "[]"),
            "failed_checks": json.loads(rf["failed_checks_json"] or "[]"),
            "review_flags": json.loads(rf["review_flags_json"] or "[]"),
            "summary": rf["summary"],
        }
    else:
        result["requirement_fulfillment"] = None

    if include_history:
        cur.execute("SELECT * FROM cv_analysis_reports WHERE application_id = ? ORDER BY version DESC", (app_row["id"],))
        result["report_history"] = [
            {
                "version": r["version"],
                "overall_match": r["overall_match"],
                "status": r["status"],
                "institution_policy_status": r["institution_policy_status"],
                "eligibility_explanation": r["eligibility_explanation"],
                "created_by": r["created_by"],
                "created_at": r["created_at"],
            }
            for r in cur.fetchall()
        ]
        cur.execute("SELECT * FROM audit_logs WHERE application_id = ? ORDER BY id DESC", (app_row["id"],))
        result["audit_logs"] = [dict(r) for r in cur.fetchall()]
        cur.execute("SELECT * FROM correction_requests WHERE application_id = ? ORDER BY id DESC", (app_row["id"],))
        result["correction_requests"] = [dict(r) for r in cur.fetchall()]

    return result


@router.post("/apply", status_code=status.HTTP_201_CREATED)
async def apply_with_cv(
    job_id: int = Form(...),
    cv_file: UploadFile = File(...),
    user: dict = Depends(require_jobseeker),
):
    # Accept CVs in ANY file format (PDF, DOCX, DOC, RTF, ODT, TXT, HTML, MD, images, etc.)
    if not (cv_file.filename or "").strip():
        raise HTTPException(status_code=400, detail="Please upload a valid CV file.")

    content = await cv_file.read()
    if len(content) > MAX_CV_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB limit.")

    conn = get_connection()
    try:
        job, restricted = _fetch_job_with_restrictions(conn, job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Selected job not found.")

        # Enforce: One CV can be submitted ONLY ONE TIME for the same job
        dup_cur = conn.cursor()
        dup_cur.execute("SELECT id FROM applications WHERE job_id = ? AND candidate_id = ?", (job_id, user["sub"]))
        if dup_cur.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You have already submitted a CV for this job. Only one CV submission is allowed per job.",
            )

        safe_name = f"{user['sub']}_{secrets.token_hex(4)}_{Path(cv_file.filename).name}"
        saved_path = UPLOADS_DIR / safe_name
        saved_path.write_bytes(content)

        raw_text = extract_text_from_file(saved_path)
        extracted = extract_cv_entities(
            raw_text,
            fallback_name=user.get("full_name", ""),
            fallback_email=user.get("email", ""),
        )
        analysis = analyze_cv_against_job(extracted, raw_text, job, restricted)
        fulfillment = analyze_requirement_fulfillment(extracted, raw_text, job, restricted)
        ml_pred = ml_model.predict_category(raw_text) if ml_model.loaded else {"predicted_category": "", "confidence": 0.0}
        cv_id = save_parsed_cv_sections(
            conn=conn,
            candidate_id=user["sub"],
            file_name=cv_file.filename,
            file_path=str(saved_path),
            file_size_bytes=len(content),
            raw_text=raw_text,
            extracted=extracted,
            ml_category=ml_pred.get("predicted_category", ""),
            ml_confidence=float(ml_pred.get("confidence", 0.0)),
        )

        now = utc_now()
        final_status = (
            "Eligible" if analysis["status"] == "Eligible"
            else ("Pending HR Review" if analysis["status"] == "Pending HR Review" else "Ineligible")
        )

        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO applications (
                job_id, candidate_id, cv_id, cv_filename, cv_path, cv_size_bytes, cv_raw_text,
                cv_analysis_status, final_status, applied_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id, user["sub"], cv_id, cv_file.filename, str(saved_path), len(content), raw_text,
                analysis["status"], final_status, now, now,
            ),
        )
        app_id = cur.lastrowid
        save_fulfillment_report(conn, app_id, cv_id, job_id, fulfillment)

        cur.execute(
            """
            INSERT INTO cv_analysis_reports (
                application_id, version, overall_match, education_match, subject_match,
                experience_match, skills_match, certification_match, semantic_ml_score,
                predicted_category, institution_policy_status, institution_policy_note,
                extracted_json, matched_requirements_json, missing_requirements_json,
                eligibility_explanation, ai_recommendation, status, created_by, created_at
            ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CV Analyzer', ?)
            """,
            (
                app_id, analysis["overall_match"], analysis["education_match"], analysis["subject_match"],
                analysis["experience_match"], analysis["skills_match"], analysis["certification_match"],
                analysis["semantic_ml_score"], analysis["predicted_category"],
                analysis["institution_policy_status"], analysis["institution_policy_note"],
                json.dumps(analysis["extracted"]), json.dumps(analysis["matched_requirements"]),
                json.dumps(analysis["missing_requirements"]), analysis["eligibility_explanation"],
                analysis["ai_recommendation"], analysis["status"], now,
            ),
        )

        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, 'CV Analyzer', 'system', 'Initial analysis', 'Submitted', ?, ?, ?)
            """,
            (app_id, analysis["status"], analysis["eligibility_explanation"], now),
        )

        # Update candidate's latest uploaded CV on profile
        cur.execute(
            "UPDATE users SET cv_filename = ?, cv_path = ? WHERE id = ?",
            (cv_file.filename, str(saved_path), user["sub"]),
        )

        # Notify Jobseeker of CV Accepted / Rejected / Pending status
        if analysis["status"] == "Eligible":
            create_notification(
                conn, user["sub"], "jobseeker", "cv_accepted",
                f"CV Accepted ({analysis['overall_match']:.0f}% Match): {job['title']}",
                f"Your CV for {job['title']} at {job['company_name']} passed AI screening and is Eligible.",
                related_job_id=job_id, related_application_id=app_id,
            )
        elif analysis["status"] in ("Ineligible", "Rejected"):
            create_notification(
                conn, user["sub"], "jobseeker", "cv_rejected",
                f"CV Rejected ({analysis['overall_match']:.0f}% Match): {job['title']}",
                analysis["eligibility_explanation"][:260],
                related_job_id=job_id, related_application_id=app_id,
            )
        else:
            create_notification(
                conn, user["sub"], "jobseeker", "cv_pending",
                f"CV Under HR Review: {job['title']}",
                f"Your CV for {job['title']} at {job['company_name']} is flagged for HR review.",
                related_job_id=job_id, related_application_id=app_id,
            )

        # Notify HR job owner
        cur.execute("SELECT hr_id FROM jobs WHERE id = ?", (job_id,))
        hr_row = cur.fetchone()
        if hr_row:
            create_notification(
                conn, hr_row["hr_id"], "hr",
                "new_application" if analysis["status"] == "Eligible" else "manual_audit",
                f"New CV ({analysis['overall_match']:.0f}%): {user.get('full_name', 'Applicant')}",
                f"{user.get('full_name', 'Applicant')} applied to {job['title']} — Status: {analysis['status']}.",
                related_job_id=job_id, related_application_id=app_id,
            )

        conn.commit()
        cur.execute("SELECT * FROM applications WHERE id = ?", (app_id,))
        return {
            "application": _serialize_application(conn, cur.fetchone(), include_history=True),
            "message": "CV uploaded and analyzed against job requirements.",
        }
    finally:
        conn.close()


@router.get("/my")
def list_my_applications(user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM applications WHERE candidate_id = ? ORDER BY id DESC", (user["sub"],))
        rows = cur.fetchall()
        return {"applications": [_serialize_application(conn, r) for r in rows]}
    finally:
        conn.close()


@router.get("/hr")
def list_hr_applications(
    tab: Optional[str] = Query(default="all"),  # all | eligible | rejected | pending
    job_id: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None),
    hr_user: dict = Depends(require_hr),
):
    conn = get_connection()
    try:
        owner_sql, owner_params = hr_owner_clause(conn, hr_user, "j")
        sql = f"""
            SELECT a.* FROM applications a
            JOIN users u ON u.id = a.candidate_id
            JOIN jobs j ON j.id = a.job_id
            WHERE {owner_sql}
        """
        params = list(owner_params)
        if tab == "eligible":
            sql += " AND a.cv_analysis_status = 'Eligible'"
        elif tab == "rejected":
            sql += " AND (a.cv_analysis_status IN ('Ineligible', 'Rejected') OR a.final_status IN ('Ineligible', 'Rejected'))"
        elif tab == "pending":
            sql += " AND a.cv_analysis_status = 'Pending HR Review'"

        if job_id:
            sql += " AND a.job_id = ?"
            params.append(job_id)
        if q:
            like = f"%{q.strip().lower()}%"
            sql += " AND (LOWER(u.full_name) LIKE ? OR LOWER(j.title) LIKE ?)"
            params.extend([like, like])

        sql += " ORDER BY a.id DESC"
        cur = conn.cursor()
        cur.execute(sql, params)
        rows = cur.fetchall()
        return {"applications": [_serialize_application(conn, r) for r in rows]}
    finally:
        conn.close()




@router.get("/hr/manual-audit")
def list_manual_audit_queue(
    filter_mode: Optional[str] = Query(default="rejected", alias="filter"),  # rejected | restored | all
    job_id: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None),
    hr_user: dict = Depends(require_hr),
):
    """Returns model-rejected CVs and HR-restored CVs for the dedicated Manual Audit queue."""
    conn = get_connection()
    try:
        owner_sql, owner_params = hr_owner_clause(conn, hr_user, "j")
        sql = f"""
            SELECT DISTINCT a.*,
                EXISTS(
                    SELECT 1 FROM audit_logs al
                    WHERE al.application_id = a.id
                      AND al.action LIKE '%restored%'
                ) AS was_restored_flag
            FROM applications a
            JOIN users u ON u.id = a.candidate_id
            JOIN jobs j ON j.id = a.job_id
            WHERE {owner_sql}
        """
        params = list(owner_params)
        if filter_mode == "rejected":
            sql += " AND (a.cv_analysis_status IN ('Ineligible', 'Rejected') OR a.final_status IN ('Ineligible', 'Rejected'))"
        elif filter_mode == "restored":
            sql += """
                AND a.cv_analysis_status = 'Eligible'
                AND EXISTS(
                    SELECT 1 FROM audit_logs al
                    WHERE al.application_id = a.id AND al.action LIKE '%restored%'
                )
            """
        else:
            sql += """
                AND (
                    a.cv_analysis_status IN ('Ineligible', 'Rejected')
                    OR a.final_status IN ('Ineligible', 'Rejected')
                    OR EXISTS(
                        SELECT 1 FROM audit_logs al
                        WHERE al.application_id = a.id AND al.action LIKE '%restored%'
                    )
                )
            """

        if job_id:
            sql += " AND a.job_id = ?"
            params.append(job_id)
        if q:
            like = f"%{q.strip().lower()}%"
            sql += " AND (LOWER(u.full_name) LIKE ? OR LOWER(j.title) LIKE ?)"
            params.extend([like, like])

        sql += " ORDER BY a.id DESC"
        cur = conn.cursor()
        cur.execute(sql, params)
        rows = cur.fetchall()
        items = []
        for r in rows:
            item = _serialize_application(conn, r)
            item["was_restored"] = bool(r["was_restored_flag"])
            items.append(item)
        return {"applications": items}
    finally:
        conn.close()


@router.get("/{application_id}")
def get_application_detail(application_id: int, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        app_row = ensure_application_access(conn, user, application_id)
        return {"application": _serialize_application(conn, app_row, include_history=True)}
    finally:
        conn.close()


@router.get("/{application_id}/cv")
def download_original_cv(application_id: int, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        app_row = ensure_application_access(conn, user, application_id)
        cv_path = Path(app_row["cv_path"])
        if not cv_path.exists():
            raise HTTPException(status_code=404, detail="Original CV file not found on disk.")
        return FileResponse(path=str(cv_path), filename=app_row["cv_filename"])
    finally:
        conn.close()


@router.put("/{application_id}/correct")
def correct_and_reanalyze(
    application_id: int,
    req: CorrectExtractionRequest,
    hr_user: dict = Depends(require_hr),
):
    """HR corrects extracted CV fields and re-runs the AI analyzer, creating a new report version while retaining history."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        app_row = ensure_application_access(conn, hr_user, application_id)

        cur.execute(
            "SELECT * FROM cv_analysis_reports WHERE application_id = ? ORDER BY version DESC LIMIT 1",
            (application_id,),
        )
        prev = cur.fetchone()
        extracted = json.loads(prev["extracted_json"]) if prev else {}
        next_version = (prev["version"] + 1) if prev else 1

        updates = req.model_dump(exclude_none=True)
        note = updates.pop("review_note", "HR verified and updated extracted CV fields.")
        extracted.update(updates)

        job, restricted = _fetch_job_with_restrictions(conn, app_row["job_id"])
        analysis = analyze_cv_against_job(extracted, app_row["cv_raw_text"], job, restricted)

        now = utc_now()
        cur.execute(
            """
            INSERT INTO cv_analysis_reports (
                application_id, version, overall_match, education_match, subject_match,
                experience_match, skills_match, certification_match, semantic_ml_score,
                predicted_category, institution_policy_status, institution_policy_note,
                extracted_json, matched_requirements_json, missing_requirements_json,
                eligibility_explanation, ai_recommendation, status, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                application_id, next_version, analysis["overall_match"], analysis["education_match"],
                analysis["subject_match"], analysis["experience_match"], analysis["skills_match"],
                analysis["certification_match"], analysis["semantic_ml_score"], analysis["predicted_category"],
                analysis["institution_policy_status"], analysis["institution_policy_note"],
                json.dumps(analysis["extracted"]), json.dumps(analysis["matched_requirements"]),
                json.dumps(analysis["missing_requirements"]), analysis["eligibility_explanation"],
                analysis["ai_recommendation"], analysis["status"], hr_user["full_name"], now,
            ),
        )

        prev_status = app_row["cv_analysis_status"]
        cur.execute(
            "UPDATE applications SET cv_analysis_status = ?, final_status = ?, updated_at = ? WHERE id = ?",
            (analysis["status"], analysis["status"], now, application_id),
        )
        cur.execute(
            "UPDATE correction_requests SET status = 'Resolved' WHERE application_id = ? AND status = 'Open'",
            (application_id,),
        )
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, ?, 'hr', 'Information corrected & reanalyzed', ?, ?, ?, ?)
            """,
            (application_id, hr_user["full_name"], prev_status, analysis["status"], note, now),
        )
        conn.commit()
        cur.execute("SELECT * FROM applications WHERE id = ?", (application_id,))
        return {
            "application": _serialize_application(conn, cur.fetchone(), include_history=True),
            "message": f"Extracted information updated and re-analyzed (v{next_version}).",
        }
    finally:
        conn.close()


@router.post("/{application_id}/hr-decision")
def record_hr_decision(
    application_id: int,
    req: HRDecisionRequest,
    hr_user: dict = Depends(require_hr),
):
    """HR overrides or confirms status: Approve/Move to Eligible, Shortlist, Confirm Rejection, Reconsider (Pending HR Review), or Request Updated CV."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        app_row = ensure_application_access(conn, hr_user, application_id)

        prev_status = app_row["final_status"]
        now = utc_now()

        if req.decision == "Eligible":
            new_cv_status = "Eligible"
            new_final = "Eligible"
            action_label = "Eligibility approved / restored"
        elif req.decision == "Shortlisted":
            new_cv_status = "Eligible"
            new_final = "Shortlisted"
            action_label = "Candidate shortlisted"
        elif req.decision == "Rejected":
            new_cv_status = "Ineligible"
            new_final = "Rejected"
            action_label = "Rejection confirmed"
        elif req.decision == "Request Updated CV":
            new_cv_status = "Pending HR Review"
            new_final = "Pending HR Review"
            action_label = "Updated CV requested"
        else:
            new_cv_status = "Pending HR Review"
            new_final = "Pending HR Review"
            action_label = "Application reconsidered"

        cur.execute(
            "UPDATE applications SET cv_analysis_status = ?, final_status = ?, updated_at = ? WHERE id = ?",
            (new_cv_status, new_final, now, application_id),
        )
        # HR has acted on the application, so any open correction request is answered.
        cur.execute(
            "UPDATE correction_requests SET status = 'Resolved' WHERE application_id = ? AND status = 'Open'",
            (application_id,),
        )
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, ?, 'hr', ?, ?, ?, ?, ?)
            """,
            (application_id, hr_user["full_name"], action_label, prev_status, new_final, req.reason.strip(), now),
        )
        cur.execute("SELECT title FROM jobs WHERE id = ?", (app_row["job_id"],))
        job_row = cur.fetchone()
        job_title = job_row["title"] if job_row else "your application"
        cand_messages = {
            "Eligible": ("cv_accepted", f"Application approved: {job_title}",
                         f"HR reviewed your CV for {job_title} and marked you Eligible."),
            "Shortlisted": ("cv_accepted", f"You are shortlisted: {job_title}",
                            f"HR shortlisted your application for {job_title}."),
            "Rejected": ("cv_rejected", f"Application update: {job_title}",
                         f"HR reviewed your CV for {job_title} and confirmed it does not meet the requirements."),
            "Request Updated CV": ("cv_pending", f"Updated CV requested: {job_title}",
                                   f"HR asked you to upload an updated CV for {job_title}."),
        }
        cat, title, msg = cand_messages.get(
            req.decision,
            ("cv_pending", f"Application under review: {job_title}", f"HR is reviewing your application for {job_title} again."),
        )
        if req.reason.strip():
            msg = f"{msg} Reason: {req.reason.strip()[:200]}"
        create_notification(
            conn, app_row["candidate_id"], "jobseeker", cat, title, msg,
            related_job_id=app_row["job_id"], related_application_id=application_id,
        )
        conn.commit()
        cur.execute("SELECT * FROM applications WHERE id = ?", (application_id,))
        return {
            "application": _serialize_application(conn, cur.fetchone(), include_history=True),
            "message": f"HR decision recorded: {new_final}.",
        }
    finally:
        conn.close()


@router.post("/{application_id}/correction-request", status_code=status.HTTP_201_CREATED)
def submit_correction_request(
    application_id: int,
    req: CorrectionRequestIn,
    user: dict = Depends(require_jobseeker),
):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM applications WHERE id = ? AND candidate_id = ?", (application_id, user["sub"]))
        app_row = cur.fetchone()
        if not app_row:
            raise HTTPException(status_code=404, detail="Application not found.")
        if not req.message.strip():
            raise HTTPException(status_code=400, detail="Please describe what should be corrected.")
        cur.execute(
            "SELECT id FROM correction_requests WHERE application_id = ? AND candidate_id = ? AND status = 'Open'",
            (application_id, user["sub"]),
        )
        if cur.fetchone():
            raise HTTPException(
                status_code=409,
                detail="You already have a correction request waiting for HR. Please wait for HR to review it.",
            )
        now = utc_now()
        cur.execute(
            "INSERT INTO correction_requests (application_id, candidate_id, message, status, created_at) VALUES (?, ?, ?, 'Open', ?)",
            (application_id, user["sub"], req.message.strip(), now),
        )
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, ?, 'jobseeker', 'Correction requested', ?, 'Pending HR Review', ?, ?)
            """,
            (application_id, user["full_name"], app_row["final_status"], req.message.strip(), now),
        )
        cur.execute(
            "UPDATE applications SET cv_analysis_status = 'Pending HR Review', final_status = 'Pending HR Review', updated_at = ? WHERE id = ?",
            (now, application_id),
        )
        cur.execute("SELECT hr_id, title FROM jobs WHERE id = ?", (app_row["job_id"],))
        job_row = cur.fetchone()
        if job_row:
            create_notification(
                conn, job_row["hr_id"], "hr", "correction_request",
                f"Correction requested: {user.get('full_name', 'Applicant')}",
                f"{user.get('full_name', 'Applicant')} asked HR to recheck their CV for {job_row['title']}: "
                f"{req.message.strip()[:180]}",
                related_job_id=app_row["job_id"], related_application_id=application_id,
            )
        conn.commit()
        return {"message": "Correction request sent to HR for review against your original CV."}
    finally:
        conn.close()
