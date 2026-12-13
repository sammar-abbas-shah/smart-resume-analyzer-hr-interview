import json
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from app.auth import hash_password
from app.config import (
    DB_ENGINE,
    DB_PATH,
    MYSQL_DATABASE,
    MYSQL_HOST,
    MYSQL_PASSWORD,
    MYSQL_PORT,
    MYSQL_USER,
    LOGOS_DIR,
    UPLOADS_DIR,
)

SCHEMA_SQLITE_PATH = Path(__file__).resolve().parent / "schema.sql"
SCHEMA_MYSQL_PATH = Path(__file__).resolve().parent / "schema_mysql.sql"


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class _MySQLCursorAdapter:
    """Translates SQLite '?' placeholders and 'INSERT OR REPLACE' into MySQL syntax transparently."""

    def __init__(self, raw_cursor):
        self._cur = raw_cursor

    def _adapt_sql(self, sql: str) -> str:
        adapted = sql.replace("INSERT OR REPLACE INTO", "REPLACE INTO")
        return adapted.replace("?", "%s")

    def execute(self, sql: str, params=None):
        adapted = self._adapt_sql(sql)
        if params is None:
            return self._cur.execute(adapted)
        return self._cur.execute(adapted, tuple(params))

    def executemany(self, sql: str, seq_of_params):
        adapted = self._adapt_sql(sql)
        return self._cur.executemany(adapted, [tuple(p) for p in seq_of_params])

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()

    @property
    def lastrowid(self):
        return self._cur.lastrowid

    @property
    def rowcount(self):
        return self._cur.rowcount


class _MySQLConnectionAdapter:
    def __init__(self, raw_conn):
        self._conn = raw_conn

    def cursor(self):
        import pymysql.cursors
        return _MySQLCursorAdapter(self._conn.cursor(pymysql.cursors.DictCursor))

    def commit(self):
        self._conn.commit()

    def close(self):
        self._conn.close()


def _connect_mysql(with_db: bool = True):
    import pymysql
    kwargs = dict(
        host=MYSQL_HOST,
        port=MYSQL_PORT,
        user=MYSQL_USER,
        password=MYSQL_PASSWORD,
        charset="utf8mb4",
        autocommit=False,
    )
    if with_db:
        kwargs["database"] = MYSQL_DATABASE
    return pymysql.connect(**kwargs)


def get_connection():
    if DB_ENGINE == "mysql":
        return _MySQLConnectionAdapter(_connect_mysql(with_db=True))
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    if DB_ENGINE == "mysql":
        # Create database and tables using schema_mysql.sql
        raw = _connect_mysql(with_db=False)
        try:
            with raw.cursor() as cur:
                sql_script = SCHEMA_MYSQL_PATH.read_text(encoding="utf-8")
                for stmt in sql_script.split(";"):
                    s = stmt.strip()
                    if s and not s.startswith("--"):
                        cur.execute(s)
            raw.commit()
        finally:
            raw.close()
        conn = get_connection()
        try:
            seed_demo_data(conn)
        finally:
            conn.close()
    else:
        conn = get_connection()
        try:
            schema_sql = SCHEMA_SQLITE_PATH.read_text(encoding="utf-8")
            conn.executescript(schema_sql)
            conn.commit()
            seed_demo_data(conn)
        finally:
            conn.close()


def random_demo_hash() -> str:
    return hash_password(secrets.token_urlsafe(24))


def seed_demo_data(conn):
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) AS cnt FROM users")
    row = cur.fetchone()
    cnt = row["cnt"] if isinstance(row, dict) else row[0]
    if cnt > 0:
        return

    now = utc_now()

    # Seed multiple companies with SVG logos
    companies_seed = [
        ("TechLogix", "techlogix.svg", "/logos/techlogix.svg", "#137A4D", "Software Engineering", "Rawalpindi", "https://techlogix.example.com", "TL"),
        ("CodeWorks", "codeworks.svg", "/logos/codeworks.svg", "#1D4ED8", "Cloud & Backend Systems", "Islamabad", "https://codeworks.example.com", "CW"),
        ("Insight Labs", "insight_labs.svg", "/logos/insight_labs.svg", "#7C3AED", "Data & AI Analytics", "Lahore", "https://insightlabs.example.com", "IL"),
        ("Crescent Advisory", "crescent_advisory.svg", "/logos/crescent_advisory.svg", "#B45309", "Finance & Consulting", "Islamabad", "https://crescent.example.com", "CA"),
        ("PeopleFirst HR", "peoplefirst_hr.svg", "/logos/peoplefirst_hr.svg", "#0F766E", "Human Resources", "Lahore", "https://peoplefirst.example.com", "PF"),
        ("Apex Builders", "apex_builders.svg", "/logos/apex_builders.svg", "#DC2626", "Construction & Engineering", "Karachi", "https://apexbuilders.example.com", "AB"),
    ]
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    for cname, lfn, lurl, bcol, ind, loc, web, initials in companies_seed:
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">'
            f'<rect width="96" height="96" rx="22" fill="{bcol}"/>'
            f'<text x="48" y="58" text-anchor="middle" font-family="Arial, sans-serif" '
            f'font-size="34" font-weight="700" fill="#FFFFFF">{initials}</text></svg>'
        )
        (LOGOS_DIR / lfn).write_text(svg, encoding="utf-8")
        cur.execute(
            """INSERT INTO companies (name, logo_filename, logo_url, brand_color, industry, location, website, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (cname, lfn, lurl, bcol, ind, loc, web, now),
        )

    users_seed = [
        (
            "Demo Recruiter One", "recruiter.one@example.test", random_demo_hash(), "hr",
            random_demo_hash(), "", "Master's Degree", "MBA",
            "NUST", "2020", 5.0, "Lead Technical Recruiter at TechLogix.",
            json.dumps(["Talent Acquisition", "HR Analytics", "Technical Screening"]),
            json.dumps(["SHRM-CP"]), json.dumps([]), "", "", now
        ),
        (
            "Demo Applicant One", "candidate.one@example.test", random_demo_hash(), "jobseeker",
            random_demo_hash(), "", "Bachelor's Degree", "BS Computer Science",
            "NUST", "2024", 2.0, "Developed and tested accessible React and Python web applications.",
            json.dumps(["React", "JavaScript", "Git", "Python", "SQL", "FastAPI"]),
            json.dumps(["Meta Front-End"]), json.dumps(["Graduate project tracking portal"]),
            "Demo_Applicant_One_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_One_CV.txt"), now
        ),
        (
            "Demo Applicant Two", "candidate.two@example.test", random_demo_hash(), "jobseeker",
            random_demo_hash(), "", "Bachelor's Degree", "BS Computer Science",
            "Cedar Institute of Technology", "2024", 2.0, "Frontend developer building React dashboards.",
            json.dumps(["React", "JavaScript", "Git", "HTML", "CSS"]),
            json.dumps([]), json.dumps(["E-commerce storefront"]),
            "Demo_Applicant_Two_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Two_CV.txt"), now
        ),
        (
            "Demo Applicant Three", "candidate.three@example.test", random_demo_hash(), "jobseeker",
            random_demo_hash(), "", "Bachelor's Degree", "BS Economics",
            "University A", "2024", 1.0, "Junior financial and business analyst.",
            json.dumps(["Excel", "Accounting", "Data Analysis"]),
            json.dumps([]), json.dumps(["Graduate project tracking portal"]),
            "Demo_Applicant_Three_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Three_CV.txt"), now
        ),
        (
            "Demo Applicant Four", "candidate.four@example.test", random_demo_hash(), "jobseeker",
            random_demo_hash(), "", "Bachelor's Degree", "BS Computer Science",
            "COMSATS University Islamabad", "2023", 2.0, "Full-stack React and TypeScript developer.",
            json.dumps(["React", "JavaScript", "TypeScript", "Git", "CSS"]),
            json.dumps([]), json.dumps(["Accessible UI component library"]),
            "Demo_Applicant_Four_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Four_CV.txt"), now
        ),
        (
            "Demo Applicant Five", "candidate.five@example.test", random_demo_hash(), "jobseeker",
            random_demo_hash(), "", "Bachelor's Degree", "BS Software Engineering",
            "FAST-NUCES", "2025", 0.0, "Python backend internship projects.",
            json.dumps(["Python", "FastAPI", "SQL"]),
            json.dumps([]), json.dumps(["Automated invoice parser"]),
            "Demo_Applicant_Five_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Five_CV.txt"), now
        ),
    ]
    cur.executemany(
        """
        INSERT INTO users (
            full_name, email, password_hash, role, recovery_code_hash, phone,
            qualification, subject, university, graduation_year, experience_years,
            work_experience, skills_json, certifications_json, projects_json,
            cv_filename, cv_path, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        users_seed,
    )

    sample_cvs = {
        "Demo_Applicant_One_CV.txt": "Demo Applicant One\ncandidate.one@example.test\nEducation: Bachelor's Degree in BS Computer Science, NUST (2024)\nExperience: 2 years of experience developing React, JavaScript, Git, Python, SQL, FastAPI web applications.\nProjects:\n- Graduate project tracking portal\n",
        "Demo_Applicant_Two_CV.txt": "Demo Applicant Two\ncandidate.two@example.test\nEducation: Bachelor's Degree in BS Computer Science, Cedar Institute of Technology (2024)\nExperience: 2 years of experience in React, JavaScript, Git, HTML, CSS.\nProjects:\n- E-commerce storefront\n",
        "Demo_Applicant_Three_CV.txt": "Demo Applicant Three\ncandidate.three@example.test\nEducation: Bachelor's Degree in BS Economics, University A (2024)\nExperience: 1 year of experience in Excel, Accounting, Data Analysis.\nProjects:\n- Graduate project tracking portal\n",
        "Demo_Applicant_Four_CV.txt": "Demo Applicant Four\ncandidate.four@example.test\nEducation: Bachelor's Degree in BS Computer Science, COMSATS University Islamabad (2023)\nExperience: 2 years of experience in React, JavaScript, TypeScript, Git.\nProjects:\n- Accessible UI component library\n",
        "Demo_Applicant_Five_CV.txt": "Demo Applicant Five\ncandidate.five@example.test\nEducation: Bachelor's Degree in BS Software Engineering, FAST-NUCES (2025)\nSkills: Python, FastAPI, SQL.\nProjects:\n- Automated invoice parser\n",
    }
    for fname, content in sample_cvs.items():
        (UPLOADS_DIR / fname).write_text(content, encoding="utf-8")

    jobs_seed = [
        (
            1, "Junior Web Developer", "TechLogix",
            "Build accessible web pages and test reusable frontend components.",
            "Rawalpindi", "Full-time", "PKR 80,000–120,000", "2026-12-21",
            json.dumps(["React", "JavaScript", "Git"]), json.dumps([]),
            "Bachelor's Degree", "BS Computer Science", "1–2 Years",
            "Strong attention to UI accessibility.", json.dumps(["NUST", "COMSATS University Islamabad", "University A"]),
            "Open", "2026-10-25T09:00:00Z", now
        ),
        (
            1, "Python Developer", "CodeWorks",
            "Develop REST APIs using Python, FastAPI, and MySQL databases with automated testing.",
            "Islamabad", "Full-time", "PKR 110,000–160,000", "2026-12-30",
            json.dumps(["Python", "FastAPI", "SQL", "Git"]), json.dumps([]),
            "Bachelor's Degree", "BS Computer Science", "1–2 Years",
            "", json.dumps([]),
            "Open", "2026-10-28T09:00:00Z", now
        ),
        (
            1, "Data Analyst", "Insight Labs",
            "Analyze operational datasets, build KPI dashboards, and present insights using SQL and Power BI.",
            "Lahore", "Full-time", "PKR 95,000–140,000", "2026-12-28",
            json.dumps(["SQL", "Python", "Power BI", "Excel"]), json.dumps([]),
            "Bachelor's Degree", "BS Data Science", "1–2 Years",
            "", json.dumps([]),
            "Open", "2026-10-29T09:00:00Z", now
        ),
        (
            1, "Frontend Intern", "TechLogix",
            "Assist the UI engineering team with React components and responsive layouts.",
            "Rawalpindi", "Internship", "PKR 35,000–45,000", "2026-12-31",
            json.dumps(["HTML", "CSS", "JavaScript", "React"]), json.dumps([]),
            "Bachelor's Degree", "BS Computer Science", "Fresher (No Experience)",
            "", json.dumps([]),
            "Open", "2026-11-01T09:00:00Z", now
        ),
        (
            1, "Finance Associate", "Crescent Advisory",
            "Prepare financial reconciliations, monthly reports, and compliance audits.",
            "Islamabad", "Full-time", "PKR 70,000–95,000", "2026-12-15",
            json.dumps(["Excel", "Accounting", "Financial Modeling"]), json.dumps([]),
            "Bachelor's Degree", "BS Finance", "1–2 Years",
            "", json.dumps([]),
            "Draft", "2026-11-02T09:00:00Z", now
        ),
    ]
    cur.executemany(
        """
        INSERT INTO jobs (
            hr_id, title, company_name, description, location, employment_type,
            salary_range, deadline, required_skills_json, required_certifications_json,
            required_qualification, required_subject, required_experience,
            other_requirements, required_universities_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        jobs_seed,
    )

    cur.execute(
        """
        INSERT INTO restricted_institutions (job_id, institution_name, location, reason)
        VALUES (1, 'Cedar Institute of Technology', 'Islamabad', 'EDU-04: Verify programme accreditation for the graduation year.')
        """
    )

    apps_data = [
        (1, 2, "Demo_Applicant_One_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_One_CV.txt"), 340, sample_cvs["Demo_Applicant_One_CV.txt"], "Eligible", "Interview Scheduled", "2026-11-02T10:00:00Z", now),
        (1, 3, "Demo_Applicant_Two_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Two_CV.txt"), 290, sample_cvs["Demo_Applicant_Two_CV.txt"], "Pending HR Review", "Pending HR Review", "2026-10-31T11:00:00Z", now),
        (1, 4, "Demo_Applicant_Three_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Three_CV.txt"), 280, sample_cvs["Demo_Applicant_Three_CV.txt"], "Ineligible", "Rejected", "2026-10-30T14:00:00Z", now),
        (1, 5, "Demo_Applicant_Four_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Four_CV.txt"), 310, sample_cvs["Demo_Applicant_Four_CV.txt"], "Eligible", "Shortlisted", "2026-11-01T09:30:00Z", now),
        (2, 2, "Demo_Applicant_One_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_One_CV.txt"), 340, sample_cvs["Demo_Applicant_One_CV.txt"], "Eligible", "Interview Completed", "2026-11-01T08:00:00Z", now),
        (2, 6, "Demo_Applicant_Five_CV.txt", str(UPLOADS_DIR / "Demo_Applicant_Five_CV.txt"), 240, sample_cvs["Demo_Applicant_Five_CV.txt"], "Pending HR Review", "Pending HR Review", "2026-11-03T12:00:00Z", now),
    ]
    cur.executemany(
        """
        INSERT INTO applications (
            job_id, candidate_id, cv_filename, cv_path, cv_size_bytes, cv_raw_text,
            cv_analysis_status, final_status, applied_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        apps_data,
    )

    reports_data = [
        (
            1, 1, 100.0, 100.0, 100.0, 100.0, 100.0, 100.0, 84.5, "INFORMATION-TECHNOLOGY",
            "Clear", "No restricted institution policy conflict detected.",
            json.dumps({"candidate_name": "Demo Applicant One", "email": "candidate.one@example.test", "phone": "", "qualification": "Bachelor's Degree", "subject": "BS Computer Science", "university": "NUST", "graduation_year": "2024", "experience_years": 2.0, "skills": ["React", "JavaScript", "Git", "Python", "SQL"], "certifications": ["Meta Front-End"], "projects": ["Graduate project tracking portal"]}),
            json.dumps(["Qualification: Bachelor's Degree", "Subject: BS Computer Science", "Experience: 2 yrs", "Matched skills: React, JavaScript, Git"]),
            json.dumps([]),
            "Eligible: Candidate satisfies qualification, degree/subject, experience, and skills requirements (100% match).",
            "Advisory: Eligible for HR approval and AI Interview invitation.",
            "Eligible", "CV Analyzer", "2026-11-02T10:01:00Z"
        ),
        (
            2, 1, 100.0, 100.0, 100.0, 100.0, 100.0, 100.0, 81.2, "INFORMATION-TECHNOLOGY",
            "Flagged for HR Review", "CV match: Cedar Institute of Technology, Islamabad. Policy EDU-04 requires programme verification.",
            json.dumps({"candidate_name": "Demo Applicant Two", "email": "candidate.two@example.test", "phone": "", "qualification": "Bachelor's Degree", "subject": "BS Computer Science", "university": "Cedar Institute of Technology", "graduation_year": "2024", "experience_years": 2.0, "skills": ["React", "JavaScript", "Git", "HTML", "CSS"], "certifications": [], "projects": ["E-commerce storefront"]}),
            json.dumps(["Qualification: Bachelor's Degree", "Subject: BS Computer Science", "Experience: 2 yrs", "Matched skills: React, JavaScript, Git"]),
            json.dumps([]),
            "CV match: Cedar Institute of Technology, Islamabad. Policy EDU-04 requires programme verification.",
            "Manual HR verification required for restricted institution policy before final decision.",
            "Pending HR Review", "CV Analyzer", "2026-10-31T11:01:00Z"
        ),
        (
            3, 1, 50.0, 100.0, 0.0, 100.0, 0.0, 100.0, 32.4, "FINANCE",
            "Clear", "No restricted institution policy conflict detected.",
            json.dumps({"candidate_name": "Demo Applicant Three", "email": "candidate.three@example.test", "phone": "", "qualification": "Bachelor's Degree", "subject": "BS Economics", "university": "University A", "graduation_year": "2024", "experience_years": 1.0, "skills": ["Excel", "Accounting", "Data Analysis"], "certifications": [], "projects": ["Graduate project tracking portal"]}),
            json.dumps(["Qualification: Bachelor's Degree", "Experience: 1 yr"]),
            json.dumps(["Subject / Degree mismatch — Job requires BS Computer Science, but CV lists BS Economics.", "Missing required skills (3/3): React, JavaScript, Git."]),
            "Rejected / Ineligible due to: (1) Subject / Degree mismatch — Job requires BS Computer Science, but CV lists BS Economics. (2) Missing required skills (3/3): React, JavaScript, Git.",
            "Advisory: Candidate does not satisfy all posted requirements. Retained in HR Manual Audit queue for verification or override.",
            "Ineligible", "CV Analyzer", "2026-10-30T14:01:00Z"
        ),
        (
            4, 1, 100.0, 100.0, 100.0, 100.0, 100.0, 100.0, 88.0, "INFORMATION-TECHNOLOGY",
            "Clear", "No restricted institution policy conflict detected.",
            json.dumps({"candidate_name": "Demo Applicant Four", "email": "candidate.four@example.test", "phone": "", "qualification": "Bachelor's Degree", "subject": "BS Computer Science", "university": "COMSATS University Islamabad", "graduation_year": "2023", "experience_years": 2.0, "skills": ["React", "JavaScript", "TypeScript", "Git"], "certifications": [], "projects": ["Accessible UI component library"]}),
            json.dumps(["Qualification: Bachelor's Degree", "Subject: BS Computer Science", "Experience: 2 yrs", "Matched skills: React, JavaScript, Git"]),
            json.dumps([]),
            "Eligible: All job requirements matched cleanly.",
            "Advisory: Eligible for HR approval and AI Interview invitation.",
            "Eligible", "CV Analyzer", "2026-11-01T09:31:00Z"
        ),
        (
            5, 1, 100.0, 100.0, 100.0, 100.0, 100.0, 100.0, 86.1, "INFORMATION-TECHNOLOGY",
            "Clear", "No restricted institution policy conflict detected.",
            json.dumps({"candidate_name": "Demo Applicant One", "email": "candidate.one@example.test", "phone": "", "qualification": "Bachelor's Degree", "subject": "BS Computer Science", "university": "NUST", "graduation_year": "2024", "experience_years": 2.0, "skills": ["Python", "FastAPI", "SQL", "Git", "React"], "certifications": ["Meta Front-End"], "projects": ["Graduate project tracking portal"]}),
            json.dumps(["Qualification: Bachelor's Degree", "Subject: BS Computer Science", "Experience: 2 yrs", "Matched skills: Python, FastAPI, SQL, Git"]),
            json.dumps([]),
            "Eligible: All Python Developer requirements satisfied.",
            "Advisory: Eligible for AI Interview.",
            "Eligible", "CV Analyzer", "2026-11-01T08:01:00Z"
        ),
        (
            6, 1, 70.0, 100.0, 100.0, 0.0, 75.0, 100.0, 72.0, "INFORMATION-TECHNOLOGY",
            "Clear", "No restricted institution policy conflict detected.",
            json.dumps({"candidate_name": "Demo Applicant Five", "email": "candidate.five@example.test", "phone": "", "qualification": "Bachelor's Degree", "subject": "BS Software Engineering", "university": "FAST-NUCES", "graduation_year": "2025", "experience_years": None, "skills": ["Python", "FastAPI", "SQL"], "certifications": [], "projects": ["Automated invoice parser"]}),
            json.dumps(["Qualification: Bachelor's Degree", "Subject: BS Software Engineering", "Matched skills: Python, FastAPI, SQL"]),
            json.dumps(["Experience: Required 1–2 Years (not detected in CV)", "Missing required skills (1/4): Git."]),
            "Pending HR Review because: (1) Work experience duration could not be identified from the uploaded CV.",
            "Manual HR verification recommended.",
            "Pending HR Review", "CV Analyzer", "2026-11-03T12:01:00Z"
        ),
    ]
    cur.executemany(
        """
        INSERT INTO cv_analysis_reports (
            application_id, version, overall_match, education_match, subject_match,
            experience_match, skills_match, certification_match, semantic_ml_score,
            predicted_category, institution_policy_status, institution_policy_note,
            extracted_json, matched_requirements_json, missing_requirements_json,
            eligibility_explanation, ai_recommendation, status, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        reports_data,
    )

    cur.executemany(
        """
        INSERT INTO audit_logs (application_id, actor_name, actor_role, action, previous_status, new_status, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (1, "CV Analyzer", "system", "Initial analysis", "Submitted", "Eligible", "Matched 100% of posted requirements.", "2026-11-02T10:01:00Z"),
            (1, "Demo Recruiter One", "hr", "Eligibility approved", "Eligible", "Eligible", "Verified original CV and approved for interview.", "2026-11-03T09:00:00Z"),
            (1, "Demo Recruiter One", "hr", "Invitation sent", "Eligible", "Interview Scheduled", "AI Interview invitation sent.", "2026-11-03T09:15:00Z"),
            (2, "CV Analyzer", "system", "Initial analysis", "Submitted", "Pending HR Review", "Institution match: Cedar Institute of Technology (EDU-04).", "2026-10-31T11:01:00Z"),
            (3, "CV Analyzer", "system", "Initial analysis", "Submitted", "Ineligible", "Subject and required frontend skills missing.", "2026-10-30T14:01:00Z"),
            (3, "Demo Recruiter One", "hr", "Rejection confirmed", "Ineligible", "Rejected", "Skills not matching. Verified against the original CV.", "2026-10-31T15:00:00Z"),
        ],
    )

    cur.execute(
        """
        INSERT INTO interviews (
            application_id, job_id, candidate_id, hr_id, title, difficulty,
            num_questions, duration_minutes, interview_type, status,
            scheduled_date, scheduled_time, created_at
        ) VALUES (
            1, 1, 2, 1, 'Junior Web Developer — AI Interview', 'Medium',
            5, 25, 'Mixed', 'Invited', '2026-11-28', '10:00 AM', '2026-11-03T09:15:00Z'
        )
        """
    )
    inv_id = cur.lastrowid
    cur.executemany(
        """
        INSERT INTO interview_questions (interview_id, question_number, category, difficulty, question_text, expected_keywords_json)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        [
            (inv_id, 1, "Technical", "Medium", "Applying algorithms from your BS Computer Science degree, how would you test a change to a React component in Junior Web Developer?", json.dumps(["react", "test", "component", "render"])),
            (inv_id, 2, "Behavioral", "Medium", "Tell me about a project you built. Describe your contribution and how you checked the result.", json.dumps(["project", "contribution", "result", "tested"])),
            (inv_id, 3, "Technical", "Medium", "How do you manage state and avoid unnecessary re-renders in a React form?", json.dumps(["state", "react", "render", "form"])),
            (inv_id, 4, "General", "Medium", "How does your Bachelor's Degree in BS Computer Science prepare you for frontend quality in this Junior Web Developer role?", json.dumps(["accessibility", "performance", "quality", "metrics"])),
            (inv_id, 5, "Technical", "Medium", "Describe how you use Git branching and code reviews to ship changes safely.", json.dumps(["git", "branch", "review", "merge"])),
        ],
    )

    cur.execute(
        """
        INSERT INTO interviews (
            application_id, job_id, candidate_id, hr_id, title, difficulty,
            num_questions, duration_minutes, interview_type, status,
            scheduled_date, scheduled_time, started_at, submitted_at, created_at
        ) VALUES (
            5, 2, 2, 1, 'Python Developer — AI Interview', 'Medium',
            5, 25, 'Mixed', 'Completed', '2026-11-02', '02:00 PM',
            '2026-11-02T14:00:00Z', '2026-11-02T14:21:00Z', '2026-11-01T12:00:00Z'
        )
        """
    )
    comp_id = cur.lastrowid
    comp_qs = [
        (comp_id, 1, "Technical", "Medium", "How do indexing and query optimization concepts from BS Computer Science improve MySQL performance in Python Developer?", json.dumps(["sql", "query", "index", "output"])),
        (comp_id, 2, "Technical", "Medium", "How does FastAPI validate incoming request payloads using Pydantic?", json.dumps(["fastapi", "pydantic", "schema", "validation"])),
        (comp_id, 3, "Behavioral", "Medium", "Describe a debugging challenge you solved in Python and what you learned.", json.dumps(["python", "debug", "root cause", "fix"])),
        (comp_id, 4, "General", "Medium", "What steps do you take to keep REST API endpoints secure and maintainable?", json.dumps(["auth", "validation", "modular", "testing"])),
        (comp_id, 5, "Technical", "Medium", "How would you optimize a slow SQL query on an applications table?", json.dumps(["index", "explain", "sql", "optimize"])),
    ]
    cur.executemany(
        """
        INSERT INTO interview_questions (interview_id, question_number, category, difficulty, question_text, expected_keywords_json)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        comp_qs,
    )
    cur.execute("SELECT id FROM interview_questions WHERE interview_id = ? ORDER BY question_number", (comp_id,))
    q_rows = cur.fetchall()
    q_ids = [r["id"] if isinstance(r, dict) else r[0] for r in q_rows]
    sample_ans = [
        (comp_id, q_ids[0], "I tested the query against a known dataset and compared the output before and after adding indexes.", 8.5, "Mentions SQL testing and indexing. HR can verify technical depth."),
        (comp_id, q_ids[1], "FastAPI uses Pydantic models to type-check and validate JSON fields automatically, returning 422 errors on invalid input.", 9.0, "Clear, accurate explanation of FastAPI and Pydantic validation."),
        (comp_id, q_ids[2], "I traced an intermittent timezone bug using structured logs and unit tests, then standardized all timestamps to UTC.", 9.0, "Strong problem-solving example with root cause and durable fix."),
        (comp_id, q_ids[3], "I enforce JWT role checks, parameterized SQL queries, input validation, and clean router separation.", 9.0, "Covers authentication, query safety, and maintainability."),
        (comp_id, q_ids[4], "I inspect the query plan with EXPLAIN, add indexes on join and filter columns, and avoid SELECT *.", 8.5, "Practical SQL indexing and query plan reasoning."),
    ]
    cur.executemany(
        """
        INSERT INTO interview_answers (interview_id, question_id, answer_text, ai_score, ai_feedback)
        VALUES (?, ?, ?, ?, ?)
        """,
        sample_ans,
    )
    cur.execute(
        """
        INSERT INTO interview_results (
            interview_id, overall_score, technical_score, communication_score,
            problem_solving_score, relevant_skills_score, answered_count, total_questions,
            strengths, areas_for_improvement, hr_decision, hr_note, evaluated_at
        ) VALUES (
            ?, 8.8, 90.0, 90.0, 90.0, 80.0, 5, 5,
            'Clear reasoning connecting BS Computer Science fundamentals with SQL and FastAPI examples.',
            'Give an additional example of handling high-concurrency API edge cases.',
            'Pending Review', '', '2026-11-02T14:21:10Z'
        )
        """,
        (comp_id,),
    )


    # Attach company_id to HR #1 and seed additional company HR accounts (CodeWorks & Insight Labs)
    cur.execute("UPDATE users SET company_id = 1 WHERE id = 1")
    extra_hr = [
        (
            "Demo Recruiter Two", "recruiter.two@example.test", random_demo_hash(), "hr", 2,
            random_demo_hash(), "", "Master's Degree", "MS Computer Science",
            "FAST-NUCES", "2019", 6.0, "Engineering Manager at CodeWorks.",
            json.dumps(["Python", "FastAPI", "Technical Hiring"]), json.dumps([]), json.dumps([]), "", "", now
        ),
        (
            "Demo Recruiter Three", "recruiter.three@example.test", random_demo_hash(), "hr", 3,
            random_demo_hash(), "", "Master's Degree", "MS Data Science",
            "LUMS", "2020", 5.0, "Head of Talent at Insight Labs.",
            json.dumps(["Data Analytics", "SQL", "Recruitment"]), json.dumps([]), json.dumps([]), "", "", now
        ),
    ]
    cur.executemany(
        """INSERT INTO users (
            full_name, email, password_hash, role, company_id, recovery_code_hash, phone,
            qualification, subject, university, graduation_year, experience_years,
            work_experience, skills_json, certifications_json, projects_json,
            cv_filename, cv_path, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        extra_hr,
    )

    # Link seeded jobs to their respective companies & HR accounts
    cur.execute("UPDATE jobs SET company_id = 1, hr_id = 1 WHERE id IN (1, 4)")
    cur.execute("UPDATE jobs SET company_id = 2, hr_id = 7 WHERE id = 2")
    cur.execute("UPDATE jobs SET company_id = 3, hr_id = 8 WHERE id = 3")
    cur.execute("UPDATE jobs SET company_id = 4, hr_id = 1 WHERE id = 5")

    # Add diverse LinkedIn-style multi-company jobs (Finance/Accounts, HR, Construction/Sales)
    extra_jobs_seed = [
        (
            1, 4, "Account Assistant", "Crescent Advisory",
            "Manage ledger entries, invoices, reconciliations, and monthly financial reporting in Excel.",
            "Islamabad", "Full-time", "PKR 65,000–90,000", "2026-12-29",
            json.dumps(["Excel", "Invoices", "Ledger entries", "Accuracy", "Communication"]), json.dumps([]),
            "Intermediate", "I.Com", "1–2 Years", "Any", "Any", "", json.dumps([]), "Open", now, now
        ),
        (
            1, 5, "HR Assistant", "PeopleFirst HR",
            "Coordinate interview scheduling, maintain HRIS records, and support recruitment workflows.",
            "Lahore", "Full-time", "PKR 70,000–95,000", "2026-12-30",
            json.dumps(["HRIS", "Interview scheduling", "HR records", "Confidentiality", "Communication"]), json.dumps([]),
            "Bachelor's Degree", "BBA", "1–2 Years", "Any", "Any", "", json.dumps([]), "Open", now, now
        ),
        (
            1, 6, "Sales & Client Executive", "Apex Builders",
            "Drive lead generation, client relations, CRM pipeline tracking, and sales reporting.",
            "Karachi", "Full-time", "PKR 75,000–115,000", "2026-12-31",
            json.dumps(["Lead generation", "Sales reporting", "Client relations", "CRM", "Communication"]), json.dumps([]),
            "Intermediate", "ICS", "1–2 Years", "Any", "Any", "", json.dumps([]), "Open", now, now
        ),
    ]
    cur.executemany(
        """INSERT INTO jobs (
            hr_id, company_id, title, company_name, description, location, employment_type,
            salary_range, deadline, required_skills_json, required_certifications_json,
            required_qualification, required_subject, required_experience, required_gender, required_age,
            other_requirements, required_universities_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        extra_jobs_seed,
    )


    # Populate normalized CV section tables (8 tables) for all seeded jobseekers (Users 2..6)
    from app.services.cv_extractor import extract_cv_fields
    from app.services.cv_storage import save_fulfillment_report, save_parsed_cv_sections
    from app.services.requirement_fulfillment_analyzer import analyze_requirement_fulfillment

    cand_cv_map = {}
    cand_files = [
        (2, "Demo_Applicant_One_CV.txt"),
        (3, "Demo_Applicant_Two_CV.txt"),
        (4, "Demo_Applicant_Three_CV.txt"),
        (5, "Demo_Applicant_Four_CV.txt"),
        (6, "Demo_Applicant_Five_CV.txt"),
    ]
    for cid, fname in cand_files:
        fpath = UPLOADS_DIR / fname
        raw = fpath.read_text(encoding="utf-8")
        ext = extract_cv_fields(raw)
        cv_id = save_parsed_cv_sections(
            conn=conn,
            candidate_id=cid,
            file_name=fname,
            file_path=str(fpath),
            file_size_bytes=len(raw.encode("utf-8")),
            raw_text=raw,
            extracted=ext,
            ml_category="INFORMATION-TECHNOLOGY",
            ml_confidence=0.84,
        )
        cand_cv_map[cid] = (cv_id, ext, raw)
        cur.execute("UPDATE applications SET cv_id = ? WHERE candidate_id = ?", (cv_id, cid))

    # Populate dedicated Analyzer #2 (requirement_fulfillment_reports) for all seeded applications
    cur.execute("SELECT id, job_id, candidate_id FROM applications")
    for arow in cur.fetchall():
        aid, jid, cid = arow["id"], arow["job_id"], arow["candidate_id"]
        cur.execute("SELECT * FROM jobs WHERE id = ?", (jid,))
        jrow = dict(cur.fetchone())
        jrow["required_skills"] = json.loads(jrow.get("required_skills_json") or "[]")
        jrow["required_certifications"] = json.loads(jrow.get("required_certifications_json") or "[]")
        jrow["required_universities"] = json.loads(jrow.get("required_universities_json") or "[]")
        cur.execute("SELECT * FROM restricted_institutions WHERE job_id = ?", (jid,))
        restr = [dict(r) for r in cur.fetchall()]
        if cid in cand_cv_map:
            cv_id, ext, raw = cand_cv_map[cid]
            rf = analyze_requirement_fulfillment(ext, raw, jrow, restr)
            save_fulfillment_report(conn, aid, cv_id, jid, rf)


    # Seed realistic initial notifications for both HR (Demo Recruiter One, id=1) and Jobseeker (Demo Applicant One, id=2)
    notif_seed = [
        (
            2, "jobseeker", "cv_accepted",
            "CV Accepted (100% Match): Junior Web Developer",
            "Your CV for Junior Web Developer at TechLogix passed AI screening and is Eligible.",
            1, 1, None, 0, now
        ),
        (
            2, "jobseeker", "interview_reminder",
            "Upcoming AI Interview Reminder: Junior Web Developer",
            "Your Medium Mixed AI interview (5 questions, 25 min) for TechLogix is ready. Tap AI Interview to begin.",
            1, 1, 1, 0, now
        ),
        (
            2, "jobseeker", "matching_job_alert",
            "CV Match Alert (88%): Frontend Intern",
            "TechLogix posted 'Frontend Intern' in Rawalpindi matching 88% of your CV profile.",
            4, None, None, 0, now
        ),
        (
            1, "hr", "manual_audit",
            "Manual Audit Needed: Demo Applicant Three (50% Match)",
            "Demo Applicant Three's CV for Junior Web Developer was rejected by AI (BS Economics vs BS CS). Review in Manual Audit.",
            1, 3, None, 0, now
        ),
        (
            1, "hr", "manual_audit",
            "Policy Flag: Demo Applicant Two (Restricted Institution)",
            "Demo Applicant Two's CV matched Cedar Institute of Technology under policy EDU-04. Manual HR verification required.",
            1, 2, None, 0, now
        ),
        (
            1, "hr", "interview_completed",
            "AI Interview Completed: Demo Applicant One (8.8/10)",
            "Demo Applicant One completed the Python Developer AI interview with an overall score of 8.8/10.",
            2, 5, 2, 0, now
        ),
    ]
    cur.executemany(
        """INSERT INTO notifications (
            user_id, role, category, title, message,
            related_job_id, related_application_id, related_interview_id,
            is_read, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        notif_seed,
    )

    conn.commit()
