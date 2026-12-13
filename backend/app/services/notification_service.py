"""
Notification Service for Both HR & Jobseeker Dashboards.
Handles:
  - Jobseeker alerts: CV accepted/shortlisted/restored, CV rejected (with reason),
    interview invitations/reminders, new job posted, and CV-matching job alerts
    controlled by the user's `job_match_alert_enabled` flag.
  - HR alerts: new application submitted, manual audit / restricted institution flags,
    candidate correction requests, and completed AI interviews.
"""

from typing import Optional
from app.database import utc_now
from app.services.cv_analyzer import analyze_cv_against_job
from app.services.cv_storage import get_latest_candidate_cv


def create_notification(
    conn,
    user_id: int,
    role: str,
    category: str,
    title: str,
    message: str,
    related_job_id: Optional[int] = None,
    related_application_id: Optional[int] = None,
    related_interview_id: Optional[int] = None,
) -> int:
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO notifications (
            user_id, role, category, title, message,
            related_job_id, related_application_id, related_interview_id,
            is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (
            user_id,
            role,
            category,
            title,
            message,
            related_job_id,
            related_application_id,
            related_interview_id,
            utc_now(),
        ),
    )
    return cur.lastrowid


def notify_jobseekers_on_new_job(conn, job: dict, restricted_institutions: list[dict]) -> dict:
    """
    Called whenever any company posts a new Open job:
    1. Notifies jobseekers about the new job posting.
    2. For every jobseeker with `job_match_alert_enabled = 1` and an active CV,
       runs the AI CV Analyzer against the new job; if match % >= threshold,
       sends a priority CV-Match Job Alert notification!
    """
    cur = conn.cursor()
    cur.execute(
        "SELECT id, full_name, job_match_alert_enabled, job_match_alert_min_score FROM users WHERE role = 'jobseeker'"
    )
    seekers = [dict(r) for r in cur.fetchall()]

    new_job_count = 0
    matched_alert_count = 0
    for s in seekers:
        uid = s["id"]
        flag_on = bool(s.get("job_match_alert_enabled", 1))
        min_score = float(s.get("job_match_alert_min_score", 60.0) or 60.0)

        sent_match_alert = False
        if flag_on:
            cv_data = get_latest_candidate_cv(conn, uid)
            if cv_data:
                analysis = analyze_cv_against_job(
                    cv_data["extracted_flat"],
                    cv_data["raw_text"],
                    job,
                    restricted_institutions,
                )
                score = float(analysis.get("overall_match", 0.0))
                if score >= min_score:
                    create_notification(
                        conn=conn,
                        user_id=uid,
                        role="jobseeker",
                        category="matching_job_alert",
                        title=f"CV Match Alert ({score:.0f}%): {job['title']}",
                        message=(
                            f"{job['company_name']} just posted '{job['title']}' in {job['location']} — "
                            f"it matches {score:.0f}% of your CV ({analysis['status']}). Tap to apply now!"
                        ),
                        related_job_id=job["id"],
                    )
                    matched_alert_count += 1
                    sent_match_alert = True

        if not sent_match_alert:
            create_notification(
                conn=conn,
                user_id=uid,
                role="jobseeker",
                category="new_job",
                title=f"New Job Posted: {job['title']}",
                message=(
                    f"{job['company_name']} posted a new {job.get('employment_type', 'Full-time')} role "
                    f"in {job['location']} ({job.get('required_qualification', '')} · {job.get('required_subject', '')})."
                ),
                related_job_id=job["id"],
            )
            new_job_count += 1

    return {"new_job_notifications": new_job_count, "matching_job_alerts": matched_alert_count}


def get_user_notifications(conn, user_id: int, limit: int = 25) -> dict:
    cur = conn.cursor()
    cur.execute(
        "SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?",
        (user_id, limit),
    )
    items = [dict(r) for r in cur.fetchall()]
    for it in items:
        it["is_read"] = bool(it.get("is_read"))

    cur.execute("SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0", (user_id,))
    unread_row = cur.fetchone()
    unread = unread_row["cnt"] if isinstance(unread_row, dict) else unread_row[0]

    cur.execute("SELECT job_match_alert_enabled, job_match_alert_min_score FROM users WHERE id = ?", (user_id,))
    urow = cur.fetchone()
    flag_on = bool(urow["job_match_alert_enabled"]) if urow else True
    min_score = float(urow["job_match_alert_min_score"]) if urow else 60.0

    return {
        "notifications": items,
        "unread_count": unread,
        "job_match_alert_enabled": flag_on,
        "job_match_alert_min_score": min_score,
    }
