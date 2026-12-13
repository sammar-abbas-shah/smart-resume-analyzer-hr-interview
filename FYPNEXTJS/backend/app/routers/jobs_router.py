import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from app.auth import get_current_user, require_hr
from app.config import DB_ENGINE
from app.constants import (
    AGE_RANGE_OPTIONS,
    EMPLOYMENT_TYPES,
    GENDER_OPTIONS,
    EXPERIENCE_OPTIONS,
    INTERVIEW_DIFFICULTIES,
    INTERVIEW_QUESTION_COUNTS,
    INTERVIEW_TYPES,
    PAKISTAN_UNIVERSITIES,
    QUALIFICATION_LEVELS,
    QUALIFICATION_SUBJECT_MAP,
)
from app.database import get_connection, utc_now
from app.schemas import JobCreateRequest, JobUpdateRequest
from app.services.notification_service import notify_jobseekers_on_new_job

router = APIRouter(prefix="/api/jobs", tags=["Jobs"])


def _serialize_job(conn, row) -> dict:
    cur = conn.cursor()
    cur.execute("SELECT * FROM restricted_institutions WHERE job_id = ?", (row["id"],))
    restricted = [
        {
            "id": r["id"],
            "institution_name": r["institution_name"],
            "location": r["location"],
            "reason": r["reason"],
        }
        for r in cur.fetchall()
    ]
    cur.execute(
        """
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN cv_analysis_status = 'Eligible' THEN 1 ELSE 0 END) AS eligible,
            SUM(CASE WHEN cv_analysis_status IN ('Ineligible', 'Rejected') THEN 1 ELSE 0 END) AS rejected,
            SUM(CASE WHEN cv_analysis_status = 'Pending HR Review' THEN 1 ELSE 0 END) AS pending
        FROM applications WHERE job_id = ?
        """,
        (row["id"],),
    )
    stats = cur.fetchone()
    co_logo = ""
    co_color = "#2EB67D"
    co_id = row["company_id"] if "company_id" in row.keys() else None
    if co_id:
        cur.execute("SELECT logo_url, brand_color FROM companies WHERE id = ?", (co_id,))
        crow = cur.fetchone()
        if crow:
            co_logo = crow["logo_url"] or ""
            co_color = crow["brand_color"] or "#2EB67D"
    return {
        "id": row["id"],
        "hr_id": row["hr_id"],
        "company_id": co_id,
        "company_logo_url": co_logo,
        "company_brand_color": co_color,
        "title": row["title"],
        "company_name": row["company_name"],
        "description": row["description"],
        "location": row["location"],
        "employment_type": row["employment_type"],
        "salary_range": row["salary_range"],
        "deadline": row["deadline"],
        "required_skills": json.loads(row["required_skills_json"] or "[]"),
        "required_certifications": json.loads(row["required_certifications_json"] or "[]"),
        "required_qualification": row["required_qualification"],
        "required_subject": row["required_subject"],
        "required_experience": row["required_experience"],
        "required_gender": row["required_gender"] or "Any",
        "required_age": row["required_age"] or "Any",
        "other_requirements": row["other_requirements"] or "",
        "required_universities": json.loads(row["required_universities_json"] or "[]"),
        "restricted_institutions": restricted,
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "total_applicants": stats["total"] or 0,
        "eligible_applicants": stats["eligible"] or 0,
        "rejected_applicants": stats["rejected"] or 0,
        "pending_applicants": stats["pending"] or 0,
    }


@router.get("/metadata/options")
def get_job_metadata_options():
    return {
        "qualifications": QUALIFICATION_LEVELS,
        "qualification_subjects": QUALIFICATION_SUBJECT_MAP,
        "experience_options": EXPERIENCE_OPTIONS,
        "employment_types": EMPLOYMENT_TYPES,
        "gender_options": GENDER_OPTIONS,
        "age_range_options": AGE_RANGE_OPTIONS,
        "interview_difficulties": INTERVIEW_DIFFICULTIES,
        "interview_question_counts": INTERVIEW_QUESTION_COUNTS,
        "interview_types": INTERVIEW_TYPES,
        "universities": PAKISTAN_UNIVERSITIES,
    }


@router.get("")
def list_jobs(
    q: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    qualification: Optional[str] = Query(default=None),
    subject: Optional[str] = Query(default=None),
    experience: Optional[str] = Query(default=None),
    location: Optional[str] = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    conn = get_connection()
    try:
        sql = "SELECT * FROM jobs WHERE 1=1"
        params = []
        # Jobseekers only see Open jobs; HR sees all (or filtered by status)
        if current_user["role"] == "jobseeker":
            sql += " AND status = 'Open'"
        elif status_filter and status_filter != "All":
            sql += " AND status = ?"
            params.append(status_filter)

        if q:
            sql += " AND (LOWER(title) LIKE ? OR LOWER(company_name) LIKE ? OR LOWER(required_skills_json) LIKE ?)"
            like = f"%{q.strip().lower()}%"
            params.extend([like, like, like])
        if qualification and qualification != "All":
            sql += " AND required_qualification = ?"
            params.append(qualification)
        if subject and subject != "All":
            sql += " AND required_subject = ?"
            params.append(subject)
        if experience and experience != "All":
            sql += " AND required_experience = ?"
            params.append(experience)
        if location and location != "All":
            sql += " AND LOWER(location) LIKE ?"
            params.append(f"%{location.strip().lower()}%")

        sql += " ORDER BY id DESC"
        cur = conn.cursor()
        cur.execute(sql, params)
        rows = cur.fetchall()
        return {"jobs": [_serialize_job(conn, r) for r in rows]}
    finally:
        conn.close()


@router.get("/{job_id}")
def get_job(job_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM jobs WHERE id = ?", (job_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Job not found.")
        if current_user["role"] == "jobseeker" and row["status"] != "Open":
            raise HTTPException(status_code=403, detail="This job is not open for applications.")
        return {"job": _serialize_job(conn, row)}
    finally:
        conn.close()


@router.post("", status_code=status.HTTP_201_CREATED)
def create_job(req: JobCreateRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        now = utc_now()
        cur = conn.cursor()
        cur.execute("SELECT company_id FROM users WHERE id = ?", (hr_user["sub"],))
        u_co = cur.fetchone()
        hr_company_id = u_co["company_id"] if u_co else None
        effective_company_name = req.company_name.strip()
        if not effective_company_name and hr_company_id:
            cur.execute("SELECT name FROM companies WHERE id = ?", (hr_company_id,))
            crow = cur.fetchone()
            if crow:
                effective_company_name = crow["name"]
        cur.execute(
            """
            INSERT INTO jobs (
                hr_id, company_id, title, company_name, description, location, employment_type,
                salary_range, deadline, required_skills_json, required_certifications_json,
                required_qualification, required_subject, required_experience, required_gender, required_age,
                other_requirements, required_universities_json, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                hr_user["sub"], hr_company_id, req.title.strip(), effective_company_name or "Company", req.description.strip(),
                req.location.strip(), req.employment_type, req.salary_range.strip(), req.deadline.strip(),
                json.dumps(req.required_skills), json.dumps(req.required_certifications),
                req.required_qualification.strip(), req.required_subject.strip(), req.required_experience.strip(), req.required_gender.strip(), req.required_age.strip(),
                req.other_requirements.strip(), json.dumps(req.required_universities),
                req.status, now, now,
            ),
        )
        job_id = cur.lastrowid
        for inst in req.restricted_institutions:
            if inst.institution_name.strip():
                cur.execute(
                    """
                    INSERT INTO restricted_institutions (job_id, institution_name, location, reason)
                    VALUES (?, ?, ?, ?)
                    """,
                    (job_id, inst.institution_name.strip(), inst.location.strip(), inst.reason.strip()),
                )
        cur.execute("SELECT * FROM jobs WHERE id = ?", (job_id,))
        saved_job = _serialize_job(conn, cur.fetchone())
        notif_stats = {"new_job_notifications": 0, "matching_job_alerts": 0}
        if req.status == "Open":
            notif_stats = notify_jobseekers_on_new_job(conn, saved_job, saved_job.get("restricted_institutions", []))
        conn.commit()
        return {
            "job": saved_job,
            "notifications_sent": notif_stats,
            "message": "Job saved successfully.",
        }
    finally:
        conn.close()


@router.put("/{job_id}")
def update_job(job_id: int, req: JobUpdateRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        if DB_ENGINE != "mysql":
            cur.execute("BEGIN IMMEDIATE")
        lock = " FOR UPDATE" if DB_ENGINE == "mysql" else ""
        cur.execute("SELECT * FROM jobs WHERE id = ?" + lock, (job_id,))
        existing = cur.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Job not found.")

        data = req.model_dump(exclude_none=True)
        restricted = data.pop("restricted_institutions", None)

        col_map = {
            "required_skills": "required_skills_json",
            "required_certifications": "required_certifications_json",
            "required_universities": "required_universities_json",
        }
        updates, params = [], []
        for k, v in data.items():
            if k in col_map:
                updates.append(f"{col_map[k]} = ?")
                params.append(json.dumps(v))
            else:
                updates.append(f"{k} = ?")
                params.append(v)

        if updates:
            updates.append("updated_at = ?")
            params.append(utc_now())
            params.append(job_id)
            cur.execute(f"UPDATE jobs SET {', '.join(updates)} WHERE id = ?", params)

        if restricted is not None:
            cur.execute("DELETE FROM restricted_institutions WHERE job_id = ?", (job_id,))
            for inst in restricted:
                if inst["institution_name"].strip():
                    cur.execute(
                        "INSERT INTO restricted_institutions (job_id, institution_name, location, reason) VALUES (?, ?, ?, ?)",
                        (job_id, inst["institution_name"].strip(), inst.get("location", "").strip(), inst.get("reason", "").strip()),
                    )

        cur.execute("SELECT * FROM jobs WHERE id = ?", (job_id,))
        saved_job = _serialize_job(conn, cur.fetchone())
        if existing["status"] == "Draft" and saved_job["status"] == "Open":
            notify_jobseekers_on_new_job(conn, saved_job, saved_job.get("restricted_institutions", []))
        conn.commit()
        return {"job": saved_job, "message": "Job updated successfully."}
    finally:
        conn.close()


@router.delete("/{job_id}")
def delete_job(job_id: int, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM jobs WHERE id = ?", (job_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Job not found.")
        conn.commit()
        return {"message": "Job deleted successfully."}
    finally:
        conn.close()
