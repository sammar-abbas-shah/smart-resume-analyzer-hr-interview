from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from app.auth import get_current_user
from app.database import get_connection
from app.services.notification_service import get_user_notifications

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


class NotificationPreferencesRequest(BaseModel):
    job_match_alert_enabled: bool
    job_match_alert_min_score: float = Field(default=60.0, ge=0.0, le=100.0)


@router.get("")
def list_notifications(
    limit: int = Query(default=30, ge=1, le=200),
    current_user: dict = Depends(get_current_user),
):
    conn = get_connection()
    try:
        return get_user_notifications(conn, current_user["sub"], limit=limit)
    finally:
        conn.close()


@router.get("/unread-count")
def unread_notification_count(current_user: dict = Depends(get_current_user)):
    """Small, cheap endpoint the app polls to update the bell badge and spot new notifications."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0",
            (current_user["sub"],),
        )
        unread = cur.fetchone()["cnt"]
        cur.execute("SELECT MAX(id) AS max_id FROM notifications WHERE user_id = ?", (current_user["sub"],))
        latest = cur.fetchone()["max_id"]
        return {"unread_count": int(unread or 0), "latest_id": int(latest or 0)}
    finally:
        conn.close()


@router.post("/{notification_id}/read")
def mark_notification_read(notification_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT id FROM notifications WHERE id = ? AND user_id = ?",
            (notification_id, current_user["sub"]),
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Notification not found.")
        cur.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notification_id,))
        conn.commit()
        return {"message": "Notification marked as read."}
    finally:
        conn.close()


@router.post("/read-all")
def mark_all_notifications_read(current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (current_user["sub"],))
        conn.commit()
        return {"message": "All notifications marked as read."}
    finally:
        conn.close()


@router.put("/preferences")
def update_notification_preferences(
    req: NotificationPreferencesRequest,
    current_user: dict = Depends(get_current_user),
):
    """Updates the Jobseeker CV-Matching Job Alert flag and minimum match threshold."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            UPDATE users
            SET job_match_alert_enabled = ?, job_match_alert_min_score = ?
            WHERE id = ?
            """,
            (1 if req.job_match_alert_enabled else 0, float(req.job_match_alert_min_score), current_user["sub"]),
        )
        conn.commit()
        state = "enabled" if req.job_match_alert_enabled else "disabled"
        return {
            "job_match_alert_enabled": req.job_match_alert_enabled,
            "job_match_alert_min_score": req.job_match_alert_min_score,
            "message": f"CV-matching job alert notifications {state} (min match {req.job_match_alert_min_score:.0f}%).",
        }
    finally:
        conn.close()
