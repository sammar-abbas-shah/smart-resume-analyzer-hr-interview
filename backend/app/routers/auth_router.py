import re
import secrets
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from app.auth import (
    create_access_token,
    generate_recovery_code,
    get_current_user,
    hash_password,
    require_hr,
    verify_password,
)
from app.config import ALLOWED_LOGO_EXTENSIONS, LOGOS_DIR, MAX_LOGO_SIZE_BYTES
from app.database import get_connection, utc_now
from app.services.notification_service import create_notification
from app.schemas import (
    CompanyUpdateRequest,
    DemoLoginRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication & Companies"])


def _make_default_company_svg(company_name: str, brand_color: str = "#2EB67D") -> tuple[str, str]:
    """Generates a clean monogram SVG logo for any newly registered company."""
    words = [w for w in re.split(r"[^A-Za-z0-9]+", company_name.strip()) if w]
    initials = "".join(w[0].upper() for w in words[:2]) or "CO"
    slug = re.sub(r"[^a-z0-9]+", "_", company_name.lower()).strip("_") or "company"
    filename = f"{slug}_{secrets.token_hex(3)}.svg"
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">'
        f'<rect width="96" height="96" rx="22" fill="{brand_color}"/>'
        f'<text x="48" y="58" text-anchor="middle" font-family="Arial, sans-serif" '
        f'font-size="34" font-weight="700" fill="#FFFFFF">{initials}</text></svg>'
    )
    (LOGOS_DIR / filename).write_text(svg, encoding="utf-8")
    return filename, f"/logos/{filename}"


def _company_dict(conn, company_id) -> dict | None:
    if not company_id:
        return None
    cur = conn.cursor()
    cur.execute("SELECT * FROM companies WHERE id = ?", (company_id,))
    row = cur.fetchone()
    if not row:
        return None
    c = dict(row)
    return {
        "id": c["id"],
        "name": c["name"],
        "logo_filename": c.get("logo_filename", ""),
        "logo_url": c.get("logo_url", ""),
        "brand_color": c.get("brand_color", "#2EB67D"),
        "industry": c.get("industry", "Technology"),
        "location": c.get("location", ""),
        "website": c.get("website", ""),
    }


def _user_dict(conn, row) -> dict:
    r = dict(row)
    comp = _company_dict(conn, r.get("company_id"))
    return {
        "id": r["id"],
        "full_name": r["full_name"],
        "email": r["email"],
        "role": r["role"],
        "company_id": r.get("company_id"),
        "company_name": comp["name"] if comp else "",
        "company_logo_url": comp["logo_url"] if comp else "",
        "company_brand_color": comp["brand_color"] if comp else "#2EB67D",
        "company": comp,
        "phone": r.get("phone", ""),
        "qualification": r.get("qualification", ""),
        "subject": r.get("subject", ""),
        "university": r.get("university", ""),
        "graduation_year": r.get("graduation_year", ""),
        "experience_years": r.get("experience_years", 0),
        "cv_filename": r.get("cv_filename", ""),
    }


@router.get("/companies")
def list_companies():
    """Lists all companies registered on the platform with their logos and open job counts."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT c.*, (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id AND j.status = 'Open') AS open_jobs
            FROM companies c
            ORDER BY c.id ASC
            """
        )
        return {"companies": [dict(r) for r in cur.fetchall()]}
    finally:
        conn.close()


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(req: RegisterRequest):
    conn = get_connection()
    try:
        cur = conn.cursor()
        email = req.email.strip().lower()
        cur.execute("SELECT id FROM users WHERE email = ?", (email,))
        if cur.fetchone():
            raise HTTPException(status_code=400, detail="An account with this email already exists.")

        company_id = None
        if req.role == "hr":
            cname = (req.company_name or "").strip() or f"{req.full_name.strip()}'s Company"
            cur.execute("SELECT id FROM companies WHERE LOWER(name) = LOWER(?)", (cname,))
            existing_co = cur.fetchone()
            if existing_co:
                company_id = existing_co["id"]
            else:
                color = (req.company_brand_color or "#2EB67D").strip() or "#2EB67D"
                logo_url = (req.company_logo_url or "").strip()
                logo_fn = ""
                if not logo_url:
                    logo_fn, logo_url = _make_default_company_svg(cname, color)
                cur.execute(
                    """
                    INSERT INTO companies (name, logo_filename, logo_url, brand_color, industry, location, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        cname,
                        logo_fn,
                        logo_url,
                        color,
                        (req.company_industry or "Technology").strip(),
                        (req.company_location or "").strip(),
                        utc_now(),
                    ),
                )
                company_id = cur.lastrowid

        recovery_code = generate_recovery_code()
        cur.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, company_id, recovery_code_hash, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req.full_name.strip(),
                email,
                hash_password(req.password),
                req.role,
                company_id,
                hash_password(recovery_code),
                utc_now(),
            ),
        )
        user_id = cur.lastrowid
        conn.commit()
        cur.execute("SELECT * FROM users WHERE id = ?", (user_id,))
        user = cur.fetchone()
        udict = _user_dict(conn, user)
        token = create_access_token({
            "sub": udict["id"],
            "email": udict["email"],
            "role": udict["role"],
            "full_name": udict["full_name"],
            "company_id": udict["company_id"],
            "company_name": udict["company_name"],
        })
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": udict,
            "recovery_code": recovery_code,
            "message": "Account created. Save your recovery code securely; it is shown once.",
        }
    finally:
        conn.close()


@router.post("/login")
def login(req: LoginRequest):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE email = ?", (req.email.strip().lower(),))
        user = cur.fetchone()
        if not user or not verify_password(req.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        udict = _user_dict(conn, user)
        token = create_access_token({
            "sub": udict["id"],
            "email": udict["email"],
            "role": udict["role"],
            "full_name": udict["full_name"],
            "company_id": udict["company_id"],
            "company_name": udict["company_name"],
        })
        return {"access_token": token, "token_type": "bearer", "user": udict}
    finally:
        conn.close()


@router.post("/demo-login")
def demo_login(req: DemoLoginRequest):
    conn = get_connection()
    try:
        cur = conn.cursor()
        if req.role == "hr":
            co_map = {
                "techlogix": "ayesha.khan@example.com",
                "codeworks": "bilal.hr@codeworks.com",
                "insight labs": "zainab.hr@insightlabs.com",
            }
            demo_email = co_map.get((req.company_name or "").strip().lower(), "ayesha.khan@example.com")
        else:
            demo_email = "hamza.tariq@example.com"
        cur.execute("SELECT * FROM users WHERE email = ?", (demo_email,))
        user = cur.fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="Demo user not seeded.")
        udict = _user_dict(conn, user)
        token = create_access_token({
            "sub": udict["id"],
            "email": udict["email"],
            "role": udict["role"],
            "full_name": udict["full_name"],
            "company_id": udict["company_id"],
            "company_name": udict["company_name"],
        })
        return {"access_token": token, "token_type": "bearer", "user": udict}
    finally:
        conn.close()


@router.post("/forgot-password")
def forgot_password(req: ForgotPasswordRequest):
    """
    Resets the password with the account's recovery code. Each code works once:
    the same database update that sets the new password also replaces the code,
    and the replacement is returned so the user can save it.
    """
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE email = ?", (req.email.strip().lower(),))
        user = cur.fetchone()
        supplied = req.recovery_code.strip()
        if not user or not user["recovery_code_hash"] or not (
            verify_password(supplied, user["recovery_code_hash"])
            or verify_password(supplied.upper(), user["recovery_code_hash"])
        ):
            raise HTTPException(status_code=400, detail="Invalid email or recovery code.")

        new_code = generate_recovery_code()
        # The WHERE on the old hash means two requests racing with the same code cannot both succeed.
        cur.execute(
            "UPDATE users SET password_hash = ?, recovery_code_hash = ? WHERE id = ? AND recovery_code_hash = ?",
            (hash_password(req.new_password), hash_password(new_code), user["id"], user["recovery_code_hash"]),
        )
        if cur.rowcount != 1:
            raise HTTPException(status_code=400, detail="Invalid email or recovery code.")
        create_notification(
            conn, user["id"], user["role"], "account_security",
            "Your password was reset",
            "Your password was changed with your recovery code. That code no longer works; "
            "a new recovery code was shown on the reset screen.",
        )
        conn.commit()
        return {
            "message": "Password reset successfully. Your old recovery code no longer works. "
            "Save the new recovery code below, then sign in with your new password.",
            "recovery_code": new_code,
        }
    finally:
        conn.close()


@router.get("/me")
def get_me(current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM users WHERE id = ?", (current_user["sub"],))
        user = cur.fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found.")
        return {"user": _user_dict(conn, user)}
    finally:
        conn.close()


@router.put("/company")
def update_company(req: CompanyUpdateRequest, hr_user: dict = Depends(require_hr)):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT company_id FROM users WHERE id = ?", (hr_user["sub"],))
        row = cur.fetchone()
        cid = row["company_id"] if row else None
        if not cid:
            raise HTTPException(status_code=404, detail="No company linked to this HR account.")
        updates, params = [], []
        for field in ("name", "industry", "location", "website", "brand_color"):
            val = getattr(req, field)
            if val is not None:
                updates.append(f"{field} = ?")
                params.append(val.strip())
        if updates:
            params.append(cid)
            cur.execute(f"UPDATE companies SET {', '.join(updates)} WHERE id = ?", params)
            if req.name:
                cur.execute("UPDATE jobs SET company_name = ? WHERE company_id = ?", (req.name.strip(), cid))
            conn.commit()
        return {"company": _company_dict(conn, cid), "message": "Company profile updated."}
    finally:
        conn.close()


@router.post("/company-logo")
async def upload_company_logo(
    file: UploadFile = File(...),
    hr_user: dict = Depends(require_hr),
):
    """Uploads a company logo image (PNG/JPG/WEBP/SVG) and links it to the logged-in HR's company."""
    ext = Path(file.filename or "logo.png").suffix.lower()
    if ext not in ALLOWED_LOGO_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Supported logo formats: {', '.join(sorted(ALLOWED_LOGO_EXTENSIONS))}")
    content = await file.read()
    if not content or len(content) > MAX_LOGO_SIZE_BYTES:
        raise HTTPException(status_code=400, detail="Logo file must be between 1 byte and 5 MB.")

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT company_id FROM users WHERE id = ?", (hr_user["sub"],))
        row = cur.fetchone()
        cid = row["company_id"] if row else None
        if not cid:
            raise HTTPException(status_code=404, detail="No company linked to this HR account.")
        safe_name = f"company_{cid}_{secrets.token_hex(4)}{ext}"
        (LOGOS_DIR / safe_name).write_bytes(content)
        logo_url = f"/logos/{safe_name}"
        cur.execute(
            "UPDATE companies SET logo_filename = ?, logo_url = ? WHERE id = ?",
            (safe_name, logo_url, cid),
        )
        conn.commit()
        return {
            "company": _company_dict(conn, cid),
            "logo_url": logo_url,
            "message": "Company logo uploaded successfully.",
        }
    finally:
        conn.close()
