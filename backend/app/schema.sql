PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    logo_filename TEXT DEFAULT '',
    logo_url TEXT DEFAULT '',
    brand_color TEXT DEFAULT '#2EB67D',
    industry TEXT DEFAULT 'Technology',
    location TEXT DEFAULT '',
    website TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('hr', 'jobseeker')),
    company_id INTEGER DEFAULT NULL,
    recovery_code_hash TEXT NOT NULL,
    phone TEXT DEFAULT '',
    qualification TEXT DEFAULT '',
    subject TEXT DEFAULT '',
    university TEXT DEFAULT '',
    graduation_year TEXT DEFAULT '',
    experience_years REAL DEFAULT 0,
    work_experience TEXT DEFAULT '',
    skills_json TEXT DEFAULT '[]',
    certifications_json TEXT DEFAULT '[]',
    projects_json TEXT DEFAULT '[]',
    cv_filename TEXT DEFAULT '',
    cv_path TEXT DEFAULT '',
    job_match_alert_enabled INTEGER NOT NULL DEFAULT 1,
    job_match_alert_min_score REAL NOT NULL DEFAULT 60,
    created_at TEXT NOT NULL,
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hr_id INTEGER NOT NULL,
    company_id INTEGER DEFAULT NULL,
    title TEXT NOT NULL,
    company_name TEXT NOT NULL,
    description TEXT NOT NULL,
    location TEXT NOT NULL,
    employment_type TEXT NOT NULL DEFAULT 'Full-time',
    salary_range TEXT NOT NULL DEFAULT '',
    deadline TEXT NOT NULL DEFAULT '',
    required_skills_json TEXT NOT NULL DEFAULT '[]',
    required_certifications_json TEXT NOT NULL DEFAULT '[]',
    required_qualification TEXT NOT NULL,
    required_subject TEXT NOT NULL,
    required_experience TEXT NOT NULL,
    required_gender TEXT NOT NULL DEFAULT 'Any',
    required_age TEXT NOT NULL DEFAULT 'Any',
    other_requirements TEXT DEFAULT '',
    required_universities_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Draft', 'Closed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (hr_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS restricted_institutions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    institution_name TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

-- ============================================================================
-- NORMALIZED CV TABLES (Every section of a parsed CV has its own table)
-- ============================================================================

CREATE TABLE IF NOT EXISTS candidate_cvs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    candidate_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    raw_text TEXT NOT NULL DEFAULT '',
    ml_category TEXT NOT NULL DEFAULT '',
    ml_confidence REAL NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_personal_info (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL UNIQUE,
    candidate_id INTEGER NOT NULL,
    full_name TEXT DEFAULT '',
    headline TEXT DEFAULT '',
    email TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    location TEXT DEFAULT '',
    linkedin_url TEXT DEFAULT '',
    github_url TEXT DEFAULT '',
    portfolio_url TEXT DEFAULT '',
    summary TEXT DEFAULT '',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_education (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    qualification TEXT DEFAULT '',
    subject TEXT DEFAULT '',
    institution TEXT DEFAULT '',
    graduation_year TEXT DEFAULT '',
    gpa_grade TEXT DEFAULT '',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_experiences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    job_title TEXT DEFAULT '',
    company_name TEXT DEFAULT '',
    duration_text TEXT DEFAULT '',
    years_count REAL DEFAULT 0,
    description TEXT DEFAULT '',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_skills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    skill_name TEXT NOT NULL,
    category TEXT DEFAULT 'Technical',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_certifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    certification_name TEXT NOT NULL,
    issuer TEXT DEFAULT '',
    issue_year TEXT DEFAULT '',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    project_title TEXT NOT NULL,
    technologies TEXT DEFAULT '',
    description TEXT DEFAULT '',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_languages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    language_name TEXT NOT NULL,
    proficiency TEXT DEFAULT 'Professional',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_interests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    interest_name TEXT NOT NULL,
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cv_awards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    award_title TEXT NOT NULL,
    issuer TEXT DEFAULT '',
    award_year TEXT DEFAULT '',
    details TEXT DEFAULT '',
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================================
-- APPLICATIONS, DUAL ANALYZER REPORTS, AUDIT & INTERVIEWS
-- ============================================================================

CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    cv_id INTEGER DEFAULT NULL,
    cv_filename TEXT NOT NULL,
    cv_path TEXT NOT NULL,
    cv_size_bytes INTEGER NOT NULL DEFAULT 0,
    cv_raw_text TEXT NOT NULL DEFAULT '',
    cv_analysis_status TEXT NOT NULL DEFAULT 'Under Analysis',
    final_status TEXT NOT NULL DEFAULT 'Submitted',
    applied_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    UNIQUE(job_id, candidate_id),
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS cv_analysis_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    overall_match REAL NOT NULL DEFAULT 0,
    education_match REAL NOT NULL DEFAULT 0,
    subject_match REAL NOT NULL DEFAULT 0,
    experience_match REAL NOT NULL DEFAULT 0,
    skills_match REAL NOT NULL DEFAULT 0,
    certification_match REAL NOT NULL DEFAULT 100,
    semantic_ml_score REAL NOT NULL DEFAULT 0,
    predicted_category TEXT NOT NULL DEFAULT '',
    institution_policy_status TEXT NOT NULL DEFAULT 'Clear',
    institution_policy_note TEXT NOT NULL DEFAULT '',
    extracted_json TEXT NOT NULL DEFAULT '{}',
    matched_requirements_json TEXT NOT NULL DEFAULT '[]',
    missing_requirements_json TEXT NOT NULL DEFAULT '[]',
    eligibility_explanation TEXT NOT NULL DEFAULT '',
    ai_recommendation TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending HR Review',
    created_by TEXT NOT NULL DEFAULT 'CV Analyzer',
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
);

-- Dedicated Analyzer #2: Company Requirement Fulfillment Report
CREATE TABLE IF NOT EXISTS requirement_fulfillment_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER DEFAULT NULL,
    cv_id INTEGER DEFAULT NULL,
    job_id INTEGER NOT NULL,
    fulfills_requirements INTEGER NOT NULL DEFAULT 0,
    fulfillment_verdict TEXT NOT NULL DEFAULT 'DOES_NOT_FULFILL',
    mandatory_passed INTEGER NOT NULL DEFAULT 0,
    mandatory_total INTEGER NOT NULL DEFAULT 0,
    passed_checks_json TEXT NOT NULL DEFAULT '[]',
    failed_checks_json TEXT NOT NULL DEFAULT '[]',
    review_flags_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE SET NULL,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    previous_status TEXT DEFAULT '',
    new_status TEXT DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS correction_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open',
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    job_id INTEGER NOT NULL,
    candidate_id INTEGER NOT NULL,
    hr_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
    num_questions INTEGER NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 25,
    interview_type TEXT NOT NULL CHECK (interview_type IN ('Technical', 'General', 'Behavioral', 'Mixed')),
    status TEXT NOT NULL DEFAULT 'Generated' CHECK (status IN ('Generated', 'Scheduled', 'Invited', 'In Progress', 'Completed')),
    scheduled_date TEXT DEFAULT '',
    scheduled_time TEXT DEFAULT '',
    started_at TEXT DEFAULT '',
    submitted_at TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (hr_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interview_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    interview_id INTEGER NOT NULL,
    question_number INTEGER NOT NULL,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    question_text TEXT NOT NULL,
    expected_keywords_json TEXT NOT NULL DEFAULT '[]',
    FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interview_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    interview_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    answer_text TEXT NOT NULL DEFAULT '',
    ai_score REAL NOT NULL DEFAULT 0,
    ai_feedback TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES interview_questions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS interview_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    interview_id INTEGER NOT NULL UNIQUE,
    overall_score REAL NOT NULL DEFAULT 0,
    technical_score REAL NOT NULL DEFAULT 0,
    communication_score REAL NOT NULL DEFAULT 0,
    problem_solving_score REAL NOT NULL DEFAULT 0,
    relevant_skills_score REAL NOT NULL DEFAULT 0,
    answered_count INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    strengths TEXT NOT NULL DEFAULT '',
    areas_for_improvement TEXT NOT NULL DEFAULT '',
    hr_decision TEXT NOT NULL DEFAULT 'Pending Review',
    hr_note TEXT NOT NULL DEFAULT '',
    evaluated_at TEXT NOT NULL,
    FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    related_job_id INTEGER DEFAULT NULL,
    related_application_id INTEGER DEFAULT NULL,
    related_interview_id INTEGER DEFAULT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
