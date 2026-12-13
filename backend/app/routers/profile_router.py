import json
from fastapi import APIRouter, Depends, HTTPException
from app.auth import get_current_user
from app.database import get_connection
from app.schemas import ProfileUpdateRequest

router = APIRouter(prefix="/api/profile", tags=["Profile"])


def _serialize_profile(row) -> dict:
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "role": row["role"],
        "phone": row["phone"] or "",
        "qualification": row["qualification"] or "",
        "subject": row["subject"] or "",
        "university": row["university"] or "",
        "graduation_year": row["graduation_year"] or "",
        "experience_years": row["experience_years"] or 0,
        "work_experience": row["work_experience"] or "",
        "skills": json.loads(row["skills_json"] or "[]"),
        "certifications": json.loads(row["certifications_json"] or "[]"),
        "projects": json.loads(row["projects_json"] or "[]"),
        "cv_filename": row["cv_filename"] or "",
    }


@router.get("")
def get_profile(user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE id = ?", (user["sub"],))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found.")
        return {"profile": _serialize_profile(row)}
    finally:
        conn.close()


@router.put("")
def update_profile(req: ProfileUpdateRequest, user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        data = req.model_dump(exclude_none=True)
        col_map = {
            "skills": "skills_json",
            "certifications": "certifications_json",
            "projects": "projects_json",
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
            params.append(user["sub"])
            cur = conn.cursor()
            cur.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?", params)
            conn.commit()

        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE id = ?", (user["sub"],))
        return {"profile": _serialize_profile(cur.fetchone()), "message": "Profile updated successfully."}
    finally:
        conn.close()
