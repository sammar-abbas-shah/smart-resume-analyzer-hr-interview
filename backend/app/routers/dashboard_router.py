import json
from fastapi import APIRouter, Depends
from app.auth import require_hr, require_jobseeker
from app.database import get_connection
from app.routers.auth_router import _company_dict
from app.routers.cv_router import _compute_all_job_matches
from app.services.cv_storage import get_latest_candidate_cv
from app.services.ml_inference import ml_model
from app.services.notification_service import get_user_notifications

router = APIRouter(prefix="/api/dashboard", tags=["Dashboards"])


@router.get("/hr")
def get_hr_dashboard(hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT company_id FROM users WHERE id = ?", (hr_user["sub"],))
        u_row = cur.fetchone()
        company_id = u_row["company_id"] if u_row else None
        company = _company_dict(conn, company_id)

        # Filter every dashboard metric and list strictly to the logged-in company
        owner_clause = "j.company_id = ?" if company_id is not None else "j.hr_id = ?"
        owner_param = (company_id if company_id is not None else hr_user["sub"],)

        cur.execute(f"SELECT COUNT(*) AS cnt FROM jobs j WHERE {owner_clause}", owner_param)
        company_jobs = cur.fetchone()["cnt"]
        total_jobs = company_jobs

        cur.execute(
            f"SELECT COUNT(*) AS cnt FROM applications a JOIN jobs j ON j.id = a.job_id WHERE {owner_clause}",
            owner_param,
        )
        total_apps = cur.fetchone()["cnt"]
        cur.execute(
            f"SELECT COUNT(*) AS cnt FROM applications a JOIN jobs j ON j.id = a.job_id WHERE {owner_clause} AND a.cv_analysis_status = 'Eligible'",
            owner_param,
        )
        eligible_apps = cur.fetchone()["cnt"]
        cur.execute(
            f"SELECT COUNT(*) AS cnt FROM applications a JOIN jobs j ON j.id = a.job_id WHERE {owner_clause} AND (a.cv_analysis_status IN ('Ineligible', 'Rejected') OR a.final_status IN ('Ineligible', 'Rejected'))",
            owner_param,
        )
        rejected_apps = cur.fetchone()["cnt"]
        cur.execute(
            f"SELECT COUNT(*) AS cnt FROM applications a JOIN jobs j ON j.id = a.job_id WHERE {owner_clause} AND a.cv_analysis_status = 'Pending HR Review'",
            owner_param,
        )
        pending_apps = cur.fetchone()["cnt"]
        cur.execute(
            f"SELECT COUNT(*) AS cnt FROM interviews i JOIN jobs j ON j.id = i.job_id WHERE {owner_clause} AND i.status IN ('Scheduled', 'Invited', 'In Progress')",
            owner_param,
        )
        scheduled_iv = cur.fetchone()["cnt"]
        cur.execute(
            f"SELECT COUNT(*) AS cnt FROM interviews i JOIN jobs j ON j.id = i.job_id WHERE {owner_clause} AND i.status = 'Completed'",
            owner_param,
        )
        completed_iv = cur.fetchone()["cnt"]

        cur.execute(
            f"""
            SELECT j.id, j.title, j.company_name, j.location, j.status, j.created_at,
                   c.logo_url AS company_logo_url, c.brand_color AS company_brand_color
            FROM jobs j
            LEFT JOIN companies c ON c.id = j.company_id
            WHERE {owner_clause}
            ORDER BY j.id DESC LIMIT 5
            """,
            owner_param,
        )
        recent_jobs = [dict(r) for r in cur.fetchall()]

        cur.execute(
            f"""
            SELECT a.id, u.full_name AS candidate_name, j.title AS job_title, j.company_name,
                   a.cv_analysis_status, a.final_status, r.overall_match, a.applied_at,
                   rf.fulfills_requirements, rf.fulfillment_verdict
            FROM applications a
            JOIN users u ON u.id = a.candidate_id
            JOIN jobs j ON j.id = a.job_id
            LEFT JOIN cv_analysis_reports r ON r.id = (
                SELECT id FROM cv_analysis_reports WHERE application_id = a.id ORDER BY version DESC LIMIT 1
            )
            LEFT JOIN requirement_fulfillment_reports rf ON rf.id = (
                SELECT id FROM requirement_fulfillment_reports WHERE application_id = a.id ORDER BY id DESC LIMIT 1
            )
            WHERE {owner_clause}
            ORDER BY a.id DESC LIMIT 6
            """,
            owner_param,
        )
        recent_applicants = [dict(r) for r in cur.fetchall()]

        cur.execute(
            f"""
            SELECT i.id, u.full_name AS candidate_name, j.title AS job_title,
                   res.overall_score, res.answered_count, res.total_questions, res.hr_decision, res.evaluated_at
            FROM interview_results res
            JOIN interviews i ON i.id = res.interview_id
            JOIN users u ON u.id = i.candidate_id
            JOIN jobs j ON j.id = i.job_id
            WHERE {owner_clause}
            ORDER BY res.id DESC LIMIT 5
            """,
            owner_param,
        )
        recent_interview_results = [dict(r) for r in cur.fetchall()]

        return {
            "company": company,
            "summary": {
                "total_posted_jobs": total_jobs,
                "company_posted_jobs": company_jobs,
                "total_applications": total_apps,
                "eligible_candidates": eligible_apps,
                "rejected_applications": rejected_apps,
                "pending_applications": pending_apps,
                "scheduled_interviews": scheduled_iv,
                "completed_interviews": completed_iv,
            },
            "cv_analyzer_overview": {
                "eligible": eligible_apps,
                "pending_review": pending_apps,
                "ineligible": rejected_apps,
            },
            "application_statistics": [
                {"day": "Mon", "count": max(1, eligible_apps)},
                {"day": "Tue", "count": max(1, pending_apps)},
                {"day": "Wed", "count": max(1, rejected_apps)},
                {"day": "Thu", "count": total_apps},
                {"day": "Fri", "count": max(1, eligible_apps + pending_apps)},
                {"day": "Sat", "count": max(1, scheduled_iv + completed_iv)},
                {"day": "Sun", "count": max(1, completed_iv)},
            ],
            "recent_jobs": recent_jobs,
            "recent_applicants": recent_applicants,
            "recent_interview_results": recent_interview_results,
            "ml_model_metrics": ml_model.metrics_summary,
            "notification_center": get_user_notifications(conn, hr_user["sub"], limit=10),
        }
    finally:
        conn.close()


@router.get("/jobseeker")
def get_jobseeker_dashboard(user: dict = Depends(require_jobseeker)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        uid = user["sub"]
        cur.execute("SELECT COUNT(*) AS cnt FROM jobs WHERE status = 'Open'")
        available_jobs = cur.fetchone()["cnt"]
        cur.execute("SELECT COUNT(*) AS cnt FROM applications WHERE candidate_id = ?", (uid,))
        total_apps = cur.fetchone()["cnt"]
        cur.execute("SELECT COUNT(*) AS cnt FROM applications WHERE candidate_id = ? AND cv_analysis_status = 'Eligible'", (uid,))
        eligible_apps = cur.fetchone()["cnt"]
        cur.execute("SELECT COUNT(*) AS cnt FROM applications WHERE candidate_id = ? AND (cv_analysis_status IN ('Ineligible', 'Rejected') OR final_status IN ('Ineligible', 'Rejected'))", (uid,))
        rejected_apps = cur.fetchone()["cnt"]
        cur.execute("SELECT COUNT(*) AS cnt FROM interviews WHERE candidate_id = ? AND status IN ('Scheduled', 'Invited', 'In Progress')", (uid,))
        upcoming_iv = cur.fetchone()["cnt"]
        cur.execute("SELECT COUNT(*) AS cnt FROM interviews WHERE candidate_id = ? AND status = 'Completed'", (uid,))
        completed_iv = cur.fetchone()["cnt"]

        active_cv = get_latest_candidate_cv(conn, uid)
        all_job_matches = _compute_all_job_matches(conn, uid, active_cv)

        cur.execute(
            """
            SELECT a.id, j.title AS job_title, j.company_name, c.logo_url AS company_logo_url,
                   a.cv_analysis_status, a.final_status, r.overall_match, a.applied_at,
                   rf.fulfills_requirements, rf.fulfillment_verdict
            FROM applications a
            JOIN jobs j ON j.id = a.job_id
            LEFT JOIN companies c ON c.id = j.company_id
            LEFT JOIN cv_analysis_reports r ON r.id = (
                SELECT id FROM cv_analysis_reports WHERE application_id = a.id ORDER BY version DESC LIMIT 1
            )
            LEFT JOIN requirement_fulfillment_reports rf ON rf.id = (
                SELECT id FROM requirement_fulfillment_reports WHERE application_id = a.id ORDER BY id DESC LIMIT 1
            )
            WHERE a.candidate_id = ?
            ORDER BY a.id DESC LIMIT 5
            """,
            (uid,),
        )
        recent_applications = [dict(r) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT i.id, i.title, j.title AS job_title, j.company_name, i.difficulty,
                   i.interview_type, i.duration_minutes, i.num_questions, i.status,
                   i.scheduled_date, i.scheduled_time
            FROM interviews i
            JOIN jobs j ON j.id = i.job_id
            WHERE i.candidate_id = ? AND i.status IN ('Scheduled', 'Invited', 'In Progress')
            ORDER BY i.id DESC LIMIT 3
            """,
            (uid,),
        )
        upcoming_interviews = [dict(r) for r in cur.fetchall()]

        return {
            "summary": {
                "available_jobs": available_jobs,
                "total_applications": total_apps,
                "eligible_applications": eligible_apps,
                "rejected_applications": rejected_apps,
                "upcoming_interviews": upcoming_iv,
                "completed_interviews": completed_iv,
            },
            "active_cv": {
                "cv_id": active_cv["cv_id"],
                "file_name": active_cv["file_name"],
                "ml_category": active_cv["ml_category"],
                "uploaded_at": active_cv["uploaded_at"],
                "table_counts": active_cv["table_counts"],
                "sections": active_cv["sections"],
            } if active_cv else None,
            "all_job_matches": all_job_matches,
            "recommended_jobs": all_job_matches[:4],
            "recent_applications": recent_applications,
            "cv_analysis_results": [
                {
                    "application_id": a["id"],
                    "job_title": a["job_title"],
                    "company_name": a["company_name"],
                    "overall_match": a["overall_match"] or 0,
                    "status": a["cv_analysis_status"],
                    "fulfills_requirements": bool(a.get("fulfills_requirements")),
                    "fulfillment_verdict": a.get("fulfillment_verdict") or "",
                }
                for a in recent_applications
            ],
            "upcoming_interviews": upcoming_interviews,
            "notification_center": get_user_notifications(conn, uid, limit=12),
            "profile": _build_jobseeker_profile(conn, uid),
        }
    finally:
        conn.close()


def _build_jobseeker_profile(conn, uid: int) -> dict:
    cur = conn.cursor()
    cur.execute("SELECT * FROM users WHERE id = ?", (uid,))
    row = cur.fetchone()
    if not row:
        return {}
    u = dict(row)
    return {
        "id": u["id"],
        "full_name": u["full_name"],
        "email": u["email"],
        "phone": u.get("phone") or "",
        "qualification": u.get("qualification") or "",
        "subject": u.get("subject") or "",
        "university": u.get("university") or "",
        "graduation_year": u.get("graduation_year") or "",
        "experience_years": u.get("experience_years") or 0,
        "work_experience": u.get("work_experience") or "",
        "skills": json.loads(u.get("skills_json") or "[]"),
        "certifications": json.loads(u.get("certifications_json") or "[]"),
        "projects": json.loads(u.get("projects_json") or "[]"),
        "cv_filename": u.get("cv_filename") or "",
        "job_match_alert_enabled": bool(u.get("job_match_alert_enabled", 1)),
        "job_match_alert_min_score": float(u.get("job_match_alert_min_score", 60) or 60),
    }