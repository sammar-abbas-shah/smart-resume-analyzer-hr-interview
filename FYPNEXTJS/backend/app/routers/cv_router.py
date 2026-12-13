"""
Universal CV Analyzer & Company Requirement Fulfillment Router.
- POST /api/cv/upload-and-analyze : Parses EVERY section of any-format CV into dedicated DB tables
  and matches it against EVERY open job on the platform with match % + fulfillment verdict.
- GET  /api/cv/my-sections        : Reads the candidate's active CV from all 8 normalized DB tables.
- GET  /api/cv/job-matches        : Returns EVERY open job on the platform with live match % and
  Company Requirement Fulfillment verdict for the logged-in jobseeker.
- POST /api/cv/quick-apply/{job_id}: One-click Apply using the candidate's active analyzed CV.
- POST /api/cv/check-fulfillment  : Dedicated Analyzer #2 endpoint (fulfills company requirements or not).
- GET  /api/cv/application-sections/{application_id}: Reads normalized CV tables & fulfillment report for HR/candidate.
"""

import json
import secrets
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from app.auth import get_current_user, require_jobseeker
from app.config import MAX_CV_SIZE_BYTES, UPLOADS_DIR
from app.database import get_connection, utc_now
from app.schemas import FulfillmentCheckRequest
from app.services.cv_analyzer import analyze_cv_against_job
from app.services.cv_extractor import extract_cv_fields, extract_text_from_bytes
from app.services.cv_storage import (
    get_cv_sections_from_db,
    get_latest_candidate_cv,
    save_fulfillment_report,
    save_parsed_cv_sections,
)
from app.services.ml_inference import ml_model
from app.services.requirement_fulfillment_analyzer import analyze_requirement_fulfillment
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/cv", tags=["Universal CV Analyzer & Requirement Fulfillment"])


def _load_job_with_company_and_policies(conn, job_id: int) -> tuple[dict, list[dict]]:
    cur = conn.cursor()
    cur.execute(
        """
        SELECT j.*, c.logo_url AS company_logo_url, c.brand_color AS company_brand_color,
               c.industry AS company_industry
        FROM jobs j
        LEFT JOIN companies c ON c.id = j.company_id
        WHERE j.id = ?
        """,
        (job_id,),
    )
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Job not found.")
    job = dict(row)
    job["required_skills"] = json.loads(job.get("required_skills_json") or "[]")
    job["required_certifications"] = json.loads(job.get("required_certifications_json") or "[]")
    job["required_universities"] = json.loads(job.get("required_universities_json") or "[]")
    cur.execute("SELECT * FROM restricted_institutions WHERE job_id = ?", (job_id,))
    restricted = [dict(r) for r in cur.fetchall()]
    return job, restricted


def _compute_all_job_matches(conn, candidate_id: int, cv_data: dict | None) -> list[dict]:
    cur = conn.cursor()
    cur.execute(
        """
        SELECT j.*, c.logo_url AS company_logo_url, c.brand_color AS company_brand_color,
               c.industry AS company_industry
        FROM jobs j
        LEFT JOIN companies c ON c.id = j.company_id
        WHERE j.status = 'Open'
        ORDER BY j.id DESC
        """
    )
    jobs = [dict(r) for r in cur.fetchall()]

    cur.execute("SELECT id, job_id, cv_analysis_status, final_status FROM applications WHERE candidate_id = ?", (candidate_id,))
    applied_map = {r["job_id"]: dict(r) for r in cur.fetchall()}

    results = []
    for job in jobs:
        job["required_skills"] = json.loads(job.get("required_skills_json") or "[]")
        job["required_certifications"] = json.loads(job.get("required_certifications_json") or "[]")
        job["required_universities"] = json.loads(job.get("required_universities_json") or "[]")
        cur.execute("SELECT * FROM restricted_institutions WHERE job_id = ?", (job["id"],))
        restricted = [dict(r) for r in cur.fetchall()]

        app_info = applied_map.get(job["id"])
        entry = {
            "job_id": job["id"],
            "title": job["title"],
            "company_id": job.get("company_id"),
            "company_name": job["company_name"],
            "company_logo_url": job.get("company_logo_url") or "",
            "company_brand_color": job.get("company_brand_color") or "#2EB67D",
            "location": job["location"],
            "employment_type": job["employment_type"],
            "salary_range": job["salary_range"],
            "deadline": job["deadline"],
            "required_qualification": job["required_qualification"],
            "required_subject": job["required_subject"],
            "required_experience": job["required_experience"],
            "required_gender": job.get("required_gender", "Any"),
            "required_age": job.get("required_age", "Any"),
            "required_skills": job["required_skills"],
            "already_applied": app_info is not None,
            "application_id": app_info["id"] if app_info else None,
            "application_status": app_info["final_status"] if app_info else None,
        }

        if cv_data:
            extracted = cv_data["extracted_flat"]
            raw_text = cv_data["raw_text"]
            a1 = analyze_cv_against_job(extracted, raw_text, job, restricted)
            a2 = analyze_requirement_fulfillment(extracted, raw_text, job, restricted)
            entry.update({
                "has_cv_match": True,
                "overall_match": a1["overall_match"],
                "education_match": a1["education_match"],
                "subject_match": a1["subject_match"],
                "experience_match": a1["experience_match"],
                "skills_match": a1["skills_match"],
                "ai_status": a1["status"],
                "matched_requirements": a1["matched_requirements"],
                "missing_requirements": a1["missing_requirements"],
                "fulfills_requirements": a2["fulfills_requirements"],
                "fulfillment_verdict": a2["fulfillment_verdict"],
                "mandatory_passed": a2["mandatory_passed"],
                "mandatory_total": a2["mandatory_total"],
                "fulfillment_summary": a2["summary"],
                "passed_checks": a2["passed_checks"],
                "failed_checks": a2["failed_checks"],
            })
        else:
            entry.update({
                "has_cv_match": False,
                "overall_match": 0.0,
                "ai_status": "Upload CV to Analyze",
                "fulfills_requirements": False,
                "fulfillment_verdict": "NO_CV",
                "mandatory_passed": 0,
                "mandatory_total": 0,
                "fulfillment_summary": "Upload your CV to calculate match percentage and check company requirements.",
                "passed_checks": [],
                "failed_checks": [],
            })
        results.append(entry)

    if cv_data:
        results.sort(key=lambda x: x["overall_match"], reverse=True)
    return results


@router.post("/upload-and-analyze")
async def upload_and_analyze_cv(
    file: UploadFile = File(...),
    user: dict = Depends(require_jobseeker),
):
    """Uploads any-format CV, stores every section in its own DB table, and matches against ALL open jobs."""
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded CV file is empty.")
    if len(content) > MAX_CV_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="CV file exceeds 10 MB limit.")

    original_name = Path(file.filename or "candidate_cv.txt").name
    safe_name = f"{user['sub']}_{secrets.token_hex(4)}_{original_name}"
    saved_path = UPLOADS_DIR / safe_name
    saved_path.write_bytes(content)

    raw_text = extract_text_from_bytes(original_name, content)
    extracted = extract_cv_fields(raw_text, fallback_name=user.get("full_name", ""), fallback_email=user.get("email", ""))
    ml_pred = ml_model.predict_category(raw_text) if ml_model.loaded else {"predicted_category": "GENERAL", "confidence": 0.0}

    conn = get_connection()
    try:
        cv_id = save_parsed_cv_sections(
            conn=conn,
            candidate_id=user["sub"],
            file_name=original_name,
            file_path=str(saved_path),
            file_size_bytes=len(content),
            raw_text=raw_text,
            extracted=extracted,
            ml_category=ml_pred.get("predicted_category", ""),
            ml_confidence=float(ml_pred.get("confidence", 0.0)),
        )
        conn.commit()
        cv_data = get_cv_sections_from_db(conn, cv_id)
        job_matches = _compute_all_job_matches(conn, user["sub"], cv_data)
        return {
            "cv_id": cv_id,
            "file_name": original_name,
            "ml_category": cv_data["ml_category"],
            "sections": cv_data["sections"],
            "table_counts": cv_data["table_counts"],
            "job_matches": job_matches,
            "message": f"CV analyzed and stored across 8 database tables. Matched against {len(job_matches)} available jobs.",
        }
    finally:
        conn.close()


@router.get("/my-sections")
def get_my_cv_sections(user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        cv_data = get_latest_candidate_cv(conn, user["sub"])
        if not cv_data:
            return {"has_cv": False, "cv": None}
        return {"has_cv": True, "cv": cv_data}
    finally:
        conn.close()


@router.get("/job-matches")
def get_all_job_matches(user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        cv_data = get_latest_candidate_cv(conn, user["sub"])
        matches = _compute_all_job_matches(conn, user["sub"], cv_data)
        return {
            "has_cv": cv_data is not None,
            "cv_id": cv_data["cv_id"] if cv_data else None,
            "cv_file_name": cv_data["file_name"] if cv_data else "",
            "table_counts": cv_data["table_counts"] if cv_data else {},
            "job_matches": matches,
        }
    finally:
        conn.close()


@router.post("/quick-apply/{job_id}")
def quick_apply_with_active_cv(job_id: int, user: dict = Depends(require_jobseeker)):
    """One-click Apply on any job card using the candidate's already-analyzed active CV."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        job, restricted = _load_job_with_company_and_policies(conn, job_id)
        if job["status"] != "Open":
            raise HTTPException(status_code=400, detail="This job is no longer accepting applications.")

        cur.execute("SELECT id FROM applications WHERE job_id = ? AND candidate_id = ?", (job_id, user["sub"]))
        if cur.fetchone():
            raise HTTPException(
                status_code=409,
                detail="You have already submitted a CV for this job. Only one CV submission is allowed per job.",
            )

        cv_data = get_latest_candidate_cv(conn, user["sub"])
        if not cv_data:
            raise HTTPException(status_code=400, detail="Please upload your CV first before using quick apply.")

        extracted = cv_data["extracted_flat"]
        raw_text = cv_data["raw_text"]
        a1 = analyze_cv_against_job(extracted, raw_text, job, restricted)
        a2 = analyze_requirement_fulfillment(extracted, raw_text, job, restricted)

        now = utc_now()
        cur.execute(
            """
            INSERT INTO applications
            (job_id, candidate_id, cv_id, cv_filename, cv_path, cv_size_bytes, cv_raw_text,
             cv_analysis_status, final_status, applied_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id,
                user["sub"],
                cv_data["cv_id"],
                cv_data["file_name"],
                cv_data["file_path"],
                cv_data["file_size_bytes"],
                raw_text,
                a1["status"],
                a1["status"],
                now,
                now,
            ),
        )
        app_id = cur.lastrowid

        cur.execute(
            """
            INSERT INTO cv_analysis_reports
            (application_id, version, overall_match, education_match, subject_match, experience_match,
             skills_match, certification_match, semantic_ml_score, predicted_category,
             institution_policy_status, institution_policy_note, extracted_json,
             matched_requirements_json, missing_requirements_json, eligibility_explanation,
             ai_recommendation, status, created_by, created_at)
            VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CV Analyzer', ?)
            """,
            (
                app_id,
                a1["overall_match"],
                a1["education_match"],
                a1["subject_match"],
                a1["experience_match"],
                a1["skills_match"],
                a1["certification_match"],
                a1["semantic_ml_score"],
                a1["predicted_category"],
                a1["institution_policy_status"],
                a1["institution_policy_note"],
                json.dumps(extracted),
                json.dumps(a1["matched_requirements"]),
                json.dumps(a1["missing_requirements"]),
                a1["eligibility_explanation"],
                a1["ai_recommendation"],
                a1["status"],
                now,
            ),
        )

        save_fulfillment_report(conn, app_id, cv_data["cv_id"], job_id, a2)
        cur.execute(
            """
            INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
            VALUES (?, 'Dual AI Analyzer', 'system', 'Quick Apply & Dual Analysis', 'New', ?, ?, ?)
            """,
            (app_id, a1["status"], f"{a1['eligibility_explanation']} | {a2['summary']}", now),
        )
        qa_cat = "cv_accepted" if a1["status"] == "Eligible" else ("cv_rejected" if a1["status"] in ("Ineligible", "Rejected") else "cv_pending")
        create_notification(
            conn, user["sub"], "jobseeker", qa_cat,
            f"CV {a1['status']} ({a1['overall_match']:.0f}%): {job['title']}",
            a1["eligibility_explanation"][:260],
            related_job_id=job_id, related_application_id=app_id,
        )
        if job.get("hr_id"):
            create_notification(
                conn, job["hr_id"], "hr", "new_application" if a1["status"] == "Eligible" else "manual_audit",
                f"New Quick-Apply ({a1['overall_match']:.0f}%): {user.get('full_name', 'Applicant')}",
                f"{user.get('full_name', 'Applicant')} applied to {job['title']} — {a1['status']}.",
                related_job_id=job_id, related_application_id=app_id,
            )
        conn.commit()

        return {
            "application_id": app_id,
            "job_id": job_id,
            "status": a1["status"],
            "overall_match": a1["overall_match"],
            "analysis": a1,
            "requirement_fulfillment": a2,
            "message": f"Applied to {job['title']} at {job['company_name']} ({a1['overall_match']:.0f}% match).",
        }
    finally:
        conn.close()


@router.post("/check-fulfillment")
def check_company_requirement_fulfillment(
    req: FulfillmentCheckRequest,
    current_user: dict = Depends(get_current_user),
):
    """Dedicated Analyzer #2 endpoint: checks strictly if an applicant fulfills company job requirements."""
    conn = get_connection()
    try:
        job, restricted = _load_job_with_company_and_policies(conn, req.job_id)
        extracted = None
        raw_text = ""
        cv_id = req.cv_id

        if req.application_id:
            cur = conn.cursor()
            cur.execute("SELECT * FROM applications WHERE id = ?", (req.application_id,))
            app_row = cur.fetchone()
            if not app_row:
                raise HTTPException(status_code=404, detail="Application not found.")
            raw_text = app_row["cv_raw_text"] or ""
            cv_id = app_row["cv_id"]
            if cv_id:
                cv_data = get_cv_sections_from_db(conn, cv_id)
                if cv_data:
                    extracted = cv_data["extracted_flat"]
            if extracted is None:
                extracted = extract_cv_fields(raw_text)
        elif req.cv_id:
            cv_data = get_cv_sections_from_db(conn, req.cv_id)
            if not cv_data:
                raise HTTPException(status_code=404, detail="CV not found.")
            extracted = cv_data["extracted_flat"]
            raw_text = cv_data["raw_text"]
        elif req.raw_cv_text:
            raw_text = req.raw_cv_text
            extracted = extract_cv_fields(raw_text)
        else:
            cv_data = get_latest_candidate_cv(conn, current_user["sub"])
            if not cv_data:
                raise HTTPException(status_code=400, detail="Provide application_id, cv_id, or raw_cv_text.")
            cv_id = cv_data["cv_id"]
            extracted = cv_data["extracted_flat"]
            raw_text = cv_data["raw_text"]

        result = analyze_requirement_fulfillment(extracted, raw_text, job, restricted)
        return {
            "analyzer": "Company Requirement Fulfillment Analyzer",
            "job_id": job["id"],
            "job_title": job["title"],
            "company_name": job["company_name"],
            "cv_id": cv_id,
            "requirement_fulfillment": result,
        }
    finally:
        conn.close()


@router.get("/application-sections/{application_id}")
def get_application_cv_sections(
    application_id: int,
    current_user: dict = Depends(get_current_user),
):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM applications WHERE id = ?", (application_id,))
        app_row = cur.fetchone()
        if not app_row:
            raise HTTPException(status_code=404, detail="Application not found.")
        if current_user["role"] == "jobseeker" and app_row["candidate_id"] != current_user["sub"]:
            raise HTTPException(status_code=403, detail="Access denied.")

        cv_data = get_cv_sections_from_db(conn, app_row["cv_id"]) if app_row["cv_id"] else get_latest_candidate_cv(conn, app_row["candidate_id"])
        cur.execute(
            "SELECT * FROM requirement_fulfillment_reports WHERE application_id = ? ORDER BY id DESC LIMIT 1",
            (application_id,),
        )
        rf = cur.fetchone()
        fulfillment = None
        if rf:
            rfd = dict(rf)
            fulfillment = {
                "fulfills_requirements": bool(rfd["fulfills_requirements"]),
                "fulfillment_verdict": rfd["fulfillment_verdict"],
                "mandatory_passed": rfd["mandatory_passed"],
                "mandatory_total": rfd["mandatory_total"],
                "passed_checks": json.loads(rfd["passed_checks_json"] or "[]"),
                "failed_checks": json.loads(rfd["failed_checks_json"] or "[]"),
                "review_flags": json.loads(rfd["review_flags_json"] or "[]"),
                "summary": rfd["summary"],
            }
        return {
            "application_id": application_id,
            "cv_sections": cv_data,
            "requirement_fulfillment": fulfillment,
        }
    finally:
        conn.close()
