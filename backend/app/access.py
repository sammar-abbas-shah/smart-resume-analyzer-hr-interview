"""
Shared access checks.

An HR user may see and change records for jobs of their own company, and for jobs
they posted themselves (the demo data has a recruiter posting for several client companies).
Records of other companies' jobs, posted by other recruiters, are off limits.
"""

from fastapi import HTTPException


def hr_company_id(conn, hr_user: dict):
    cur = conn.cursor()
    cur.execute("SELECT company_id FROM users WHERE id = ?", (hr_user["sub"],))
    row = cur.fetchone()
    return row["company_id"] if row else None


def hr_owner_clause(conn, hr_user: dict, alias: str = "j") -> tuple[str, list]:
    """SQL condition (and its parameters) that limits a jobs alias to the HR user's own jobs."""
    cid = hr_company_id(conn, hr_user)
    if cid is not None:
        return f"({alias}.company_id = ? OR {alias}.hr_id = ?)", [cid, hr_user["sub"]]
    return f"{alias}.hr_id = ?", [hr_user["sub"]]


def hr_owns_job(conn, hr_user: dict, job_row) -> bool:
    if job_row is None:
        return False
    job = dict(job_row)
    if job.get("hr_id") == hr_user["sub"]:
        return True
    cid = hr_company_id(conn, hr_user)
    return cid is not None and job.get("company_id") == cid


def ensure_hr_job(conn, hr_user: dict, job_id: int):
    """Returns the job row, or raises 404 when it is missing and 403 when it belongs to another company."""
    cur = conn.cursor()
    cur.execute("SELECT * FROM jobs WHERE id = ?", (job_id,))
    job = cur.fetchone()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    if not hr_owns_job(conn, hr_user, job):
        raise HTTPException(status_code=403, detail="Access denied. This job belongs to another company.")
    return job


def ensure_application_access(conn, user: dict, application_id: int):
    """Jobseekers may open their own applications; HR may open applications to their own company's jobs."""
    cur = conn.cursor()
    cur.execute("SELECT * FROM applications WHERE id = ?", (application_id,))
    app_row = cur.fetchone()
    if not app_row:
        raise HTTPException(status_code=404, detail="Application not found.")
    if user.get("role") == "jobseeker":
        if app_row["candidate_id"] != user["sub"]:
            raise HTTPException(status_code=403, detail="Access denied.")
    elif user.get("role") == "hr":
        cur.execute("SELECT * FROM jobs WHERE id = ?", (app_row["job_id"],))
        if not hr_owns_job(conn, user, cur.fetchone()):
            raise HTTPException(status_code=403, detail="Access denied. This application belongs to another company.")
    else:
        raise HTTPException(status_code=403, detail="Access denied.")
    return app_row
