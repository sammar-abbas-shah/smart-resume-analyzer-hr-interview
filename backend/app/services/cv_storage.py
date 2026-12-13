"""
Normalized CV Section Storage & Retrieval Service.
Persists every extracted section of a candidate's CV into its own dedicated relational table:
  - candidate_cvs
  - cv_personal_info
  - cv_education
  - cv_experiences
  - cv_skills
  - cv_certifications
  - cv_projects
  - cv_languages
  - cv_awards
Also stores Requirement Fulfillment Analyzer (#2) reports in `requirement_fulfillment_reports`.
"""

import json
from typing import Any, Optional
from app.database import utc_now


def save_parsed_cv_sections(
    conn,
    candidate_id: int,
    file_name: str,
    file_path: str,
    file_size_bytes: int,
    raw_text: str,
    extracted: dict[str, Any],
    ml_category: str = "",
    ml_confidence: float = 0.0,
) -> int:
    """Stores the uploaded CV and inserts every parsed section into its dedicated DB table."""
    cur = conn.cursor()
    now = utc_now()

    # Mark previous CVs of this candidate as non-active so the newest CV is active
    cur.execute("UPDATE candidate_cvs SET is_active = 0 WHERE candidate_id = ?", (candidate_id,))
    cur.execute(
        """INSERT INTO candidate_cvs
           (candidate_id, file_name, file_path, file_size_bytes, raw_text, ml_category, ml_confidence, is_active, uploaded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)""",
        (candidate_id, file_name, file_path, file_size_bytes, raw_text, ml_category, ml_confidence, now),
    )
    cv_id = cur.lastrowid

    sections = extracted.get("sections") or {}

    # 1. cv_personal_info
    pi = sections.get("personal_info") or {
        "full_name": extracted.get("candidate_name", ""),
        "email": extracted.get("email", ""),
        "phone": extracted.get("phone", ""),
        "location": extracted.get("location", ""),
        "linkedin_url": "",
        "github_url": "",
        "portfolio_url": "",
        "summary": "",
    }
    cur.execute(
        """INSERT INTO cv_personal_info
           (cv_id, candidate_id, full_name, headline, email, phone, location, linkedin_url, github_url, portfolio_url, summary)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            cv_id,
            candidate_id,
            pi.get("full_name", ""),
            pi.get("headline", ""),
            pi.get("email", ""),
            pi.get("phone", ""),
            pi.get("location", ""),
            pi.get("linkedin_url", ""),
            pi.get("github_url", ""),
            pi.get("portfolio_url", ""),
            pi.get("summary", ""),
        ),
    )

    # 2. cv_education
    for edu in sections.get("education") or []:
        cur.execute(
            """INSERT INTO cv_education
               (cv_id, candidate_id, qualification, subject, institution, graduation_year, gpa_grade)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                cv_id,
                candidate_id,
                edu.get("qualification", ""),
                edu.get("subject", ""),
                edu.get("institution", ""),
                edu.get("graduation_year", ""),
                edu.get("gpa_grade", ""),
            ),
        )

    # 3. cv_experiences
    for exp in sections.get("experiences") or []:
        cur.execute(
            """INSERT INTO cv_experiences
               (cv_id, candidate_id, job_title, company_name, duration_text, years_count, description)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                cv_id,
                candidate_id,
                exp.get("job_title", ""),
                exp.get("company_name", ""),
                exp.get("duration_text", ""),
                float(exp.get("years_count", 0) or 0),
                exp.get("description", ""),
            ),
        )

    # 4. cv_skills
    skills_list = sections.get("skills") or [
        {"skill_name": s, "category": "Technical"} for s in extracted.get("skills", [])
    ]
    for sk in skills_list:
        name = sk.get("skill_name", "") if isinstance(sk, dict) else str(sk)
        cat = sk.get("category", "Technical") if isinstance(sk, dict) else "Technical"
        if name.strip():
            cur.execute(
                "INSERT INTO cv_skills (cv_id, candidate_id, skill_name, category) VALUES (?, ?, ?, ?)",
                (cv_id, candidate_id, name.strip(), cat),
            )

    # 5. cv_certifications
    certs_list = sections.get("certifications") or [
        {"certification_name": c, "issuer": "", "issue_year": ""} for c in extracted.get("certifications", [])
    ]
    for c in certs_list:
        cname = c.get("certification_name", "") if isinstance(c, dict) else str(c)
        if cname.strip():
            cur.execute(
                """INSERT INTO cv_certifications
                   (cv_id, candidate_id, certification_name, issuer, issue_year)
                   VALUES (?, ?, ?, ?, ?)""",
                (cv_id, candidate_id, cname.strip(), c.get("issuer", "") if isinstance(c, dict) else "", c.get("issue_year", "") if isinstance(c, dict) else ""),
            )

    # 6. cv_projects
    projs_list = sections.get("projects") or [
        {"project_title": p[:100], "technologies": "", "description": p} for p in extracted.get("projects", [])
    ]
    for p in projs_list:
        ptitle = p.get("project_title", "") if isinstance(p, dict) else str(p)[:100]
        if ptitle.strip():
            cur.execute(
                """INSERT INTO cv_projects
                   (cv_id, candidate_id, project_title, technologies, description)
                   VALUES (?, ?, ?, ?, ?)""",
                (
                    cv_id,
                    candidate_id,
                    ptitle.strip(),
                    p.get("technologies", "") if isinstance(p, dict) else "",
                    p.get("description", "") if isinstance(p, dict) else str(p),
                ),
            )

    # 7. cv_languages
    for lang in sections.get("languages") or []:
        lname = lang.get("language_name", "") if isinstance(lang, dict) else str(lang)
        if lname.strip():
            cur.execute(
                "INSERT INTO cv_languages (cv_id, candidate_id, language_name, proficiency) VALUES (?, ?, ?, ?)",
                (cv_id, candidate_id, lname.strip(), lang.get("proficiency", "Professional") if isinstance(lang, dict) else "Professional"),
            )

    # 7b. cv_interests
    for it in sections.get("interests") or []:
        iname = it.get("interest_name", "") if isinstance(it, dict) else str(it)
        if iname.strip():
            cur.execute(
                "INSERT INTO cv_interests (cv_id, candidate_id, interest_name) VALUES (?, ?, ?)",
                (cv_id, candidate_id, iname.strip()),
            )

    # 8. cv_awards
    for aw in sections.get("awards") or []:
        atitle = aw.get("award_title", "") if isinstance(aw, dict) else str(aw)
        if atitle.strip():
            cur.execute(
                """INSERT INTO cv_awards
                   (cv_id, candidate_id, award_title, issuer, award_year, details)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (
                    cv_id,
                    candidate_id,
                    atitle.strip(),
                    aw.get("issuer", "") if isinstance(aw, dict) else "",
                    aw.get("award_year", "") if isinstance(aw, dict) else "",
                    aw.get("details", "") if isinstance(aw, dict) else "",
                ),
            )

    # Sync user profile summary columns with latest active CV
    cur.execute(
        """UPDATE users
           SET cv_filename = ?, cv_path = ?,
               qualification = CASE WHEN ? != '' THEN ? ELSE qualification END,
               subject = CASE WHEN ? != '' THEN ? ELSE subject END,
               university = CASE WHEN ? != '' THEN ? ELSE university END,
               experience_years = CASE WHEN ? > 0 THEN ? ELSE experience_years END,
               skills_json = CASE WHEN ? != '[]' THEN ? ELSE skills_json END
           WHERE id = ?""",
        (
            file_name,
            file_path,
            extracted.get("qualification", ""),
            extracted.get("qualification", ""),
            extracted.get("subject", ""),
            extracted.get("subject", ""),
            extracted.get("university", ""),
            extracted.get("university", ""),
            float(extracted.get("experience_years", 0) or 0),
            float(extracted.get("experience_years", 0) or 0),
            json.dumps(extracted.get("skills", [])),
            json.dumps(extracted.get("skills", [])),
            candidate_id,
        ),
    )

    return cv_id


def get_cv_sections_from_db(conn, cv_id: int) -> Optional[dict[str, Any]]:
    """Reads a CV and all 8 of its dedicated relational section tables."""
    cur = conn.cursor()
    cur.execute("SELECT * FROM candidate_cvs WHERE id = ?", (cv_id,))
    cv_row = cur.fetchone()
    if not cv_row:
        return None
    cv = dict(cv_row)

    cur.execute("SELECT * FROM cv_personal_info WHERE cv_id = ?", (cv_id,))
    pi_row = cur.fetchone()
    personal_info = dict(pi_row) if pi_row else {}

    def fetch_all(table: str) -> list[dict[str, Any]]:
        cur.execute(f"SELECT * FROM {table} WHERE cv_id = ? ORDER BY id ASC", (cv_id,))
        return [dict(r) for r in cur.fetchall()]

    education = fetch_all("cv_education")
    experiences = fetch_all("cv_experiences")
    skills = fetch_all("cv_skills")
    certifications = fetch_all("cv_certifications")
    projects = fetch_all("cv_projects")
    languages = fetch_all("cv_languages")
    interests = fetch_all("cv_interests")
    awards = fetch_all("cv_awards")

    primary_edu = education[0] if education else {}
    total_exp = max([float(e.get("years_count", 0) or 0) for e in experiences], default=0.0)

    return {
        "cv_id": cv["id"],
        "candidate_id": cv["candidate_id"],
        "file_name": cv["file_name"],
        "file_path": cv["file_path"],
        "file_size_bytes": cv["file_size_bytes"],
        "raw_text": cv["raw_text"],
        "ml_category": cv["ml_category"],
        "ml_confidence": cv["ml_confidence"],
        "uploaded_at": cv["uploaded_at"],
        "extracted_flat": {
            "candidate_name": personal_info.get("full_name", ""),
            "email": personal_info.get("email", ""),
            "phone": personal_info.get("phone", ""),
            "location": personal_info.get("location", ""),
            "qualification": primary_edu.get("qualification", ""),
            "subject": primary_edu.get("subject", ""),
            "university": primary_edu.get("institution", ""),
            "graduation_year": primary_edu.get("graduation_year", ""),
            "experience_years": total_exp,
            "skills": [s["skill_name"] for s in skills],
            "certifications": [c["certification_name"] for c in certifications],
            "projects": [p["project_title"] for p in projects],
        },
        "sections": {
            "personal_info": personal_info,
            "education": education,
            "experiences": experiences,
            "skills": skills,
            "certifications": certifications,
            "projects": projects,
            "languages": languages,
            "interests": interests,
            "awards": awards,
        },
        "table_counts": {
            "cv_personal_info": 1 if personal_info else 0,
            "cv_education": len(education),
            "cv_experiences": len(experiences),
            "cv_skills": len(skills),
            "cv_certifications": len(certifications),
            "cv_projects": len(projects),
            "cv_languages": len(languages),
            "cv_interests": len(interests),
            "cv_awards": len(awards),
        },
    }


def get_latest_candidate_cv(conn, candidate_id: int) -> Optional[dict[str, Any]]:
    cur = conn.cursor()
    cur.execute(
        "SELECT id FROM candidate_cvs WHERE candidate_id = ? ORDER BY is_active DESC, id DESC LIMIT 1",
        (candidate_id,),
    )
    row = cur.fetchone()
    if not row:
        return None
    return get_cv_sections_from_db(conn, row["id"])


def save_fulfillment_report(
    conn,
    application_id: Optional[int],
    cv_id: Optional[int],
    job_id: int,
    result: dict[str, Any],
) -> int:
    cur = conn.cursor()
    cur.execute(
        """INSERT INTO requirement_fulfillment_reports
           (application_id, cv_id, job_id, fulfills_requirements, fulfillment_verdict,
            mandatory_passed, mandatory_total, passed_checks_json, failed_checks_json,
            review_flags_json, summary, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            application_id,
            cv_id,
            job_id,
            1 if result.get("fulfills_requirements") else 0,
            result.get("fulfillment_verdict", "DOES_NOT_FULFILL"),
            int(result.get("mandatory_passed", 0)),
            int(result.get("mandatory_total", 0)),
            json.dumps(result.get("passed_checks", [])),
            json.dumps(result.get("failed_checks", [])),
            json.dumps(result.get("review_flags", [])),
            result.get("summary", ""),
            utc_now(),
        ),
    )
    return cur.lastrowid
