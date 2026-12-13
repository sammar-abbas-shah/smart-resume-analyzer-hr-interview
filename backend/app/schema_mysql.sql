-- Smart Resume Analyzer — MySQL 8.0+ Database Schema
-- Includes Multi-Company branding, Normalized CV Section Tables, and Dual Analyzer Reports.
-- Run with: mysql -u root -p < backend/app/schema_mysql.sql

CREATE DATABASE IF NOT EXISTS smart_resume_analyzer
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_resume_analyzer;

CREATE TABLE IF NOT EXISTS companies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL UNIQUE,
    logo_filename VARCHAR(255) DEFAULT '',
    logo_url VARCHAR(500) DEFAULT '',
    brand_color VARCHAR(30) DEFAULT '#2EB67D',
    industry VARCHAR(150) DEFAULT 'Technology',
    location VARCHAR(255) DEFAULT '',
    website VARCHAR(255) DEFAULT '',
    created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('hr', 'jobseeker') NOT NULL,
    company_id INT DEFAULT NULL,
    recovery_code_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(60) DEFAULT '',
    qualification VARCHAR(120) DEFAULT '',
    subject VARCHAR(150) DEFAULT '',
    university VARCHAR(255) DEFAULT '',
    graduation_year VARCHAR(20) DEFAULT '',
    experience_years DOUBLE DEFAULT 0,
    work_experience TEXT,
    skills_json LONGTEXT,
    certifications_json LONGTEXT,
    projects_json LONGTEXT,
    cv_filename VARCHAR(255) DEFAULT '',
    cv_path VARCHAR(500) DEFAULT '',
    job_match_alert_enabled TINYINT(1) NOT NULL DEFAULT 1,
    job_match_alert_min_score DOUBLE NOT NULL DEFAULT 60,
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_users_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    hr_id INT NOT NULL,
    company_id INT DEFAULT NULL,
    title VARCHAR(255) NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(255) NOT NULL,
    employment_type VARCHAR(80) NOT NULL DEFAULT 'Full-time',
    salary_range VARCHAR(120) NOT NULL DEFAULT '',
    deadline VARCHAR(40) NOT NULL DEFAULT '',
    required_skills_json LONGTEXT NOT NULL,
    required_certifications_json LONGTEXT NOT NULL,
    required_qualification VARCHAR(120) NOT NULL,
    required_subject VARCHAR(150) NOT NULL,
    required_experience VARCHAR(80) NOT NULL,
    required_gender VARCHAR(40) NOT NULL DEFAULT 'Any',
    required_age VARCHAR(60) NOT NULL DEFAULT 'Any',
    other_requirements TEXT,
    required_universities_json LONGTEXT NOT NULL,
    status ENUM('Open', 'Draft', 'Closed') NOT NULL DEFAULT 'Open',
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_jobs_hr FOREIGN KEY (hr_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_jobs_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS restricted_institutions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_id INT NOT NULL,
    institution_name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL DEFAULT '',
    reason TEXT NOT NULL,
    CONSTRAINT fk_restricted_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================================
-- NORMALIZED CV TABLES (Every section of a parsed CV has its own table)
-- ============================================================================

CREATE TABLE IF NOT EXISTS candidate_cvs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    candidate_id INT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size_bytes INT NOT NULL DEFAULT 0,
    raw_text LONGTEXT NOT NULL,
    ml_category VARCHAR(120) NOT NULL DEFAULT '',
    ml_confidence DOUBLE NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    uploaded_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_cvs_candidate FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_personal_info (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL UNIQUE,
    candidate_id INT NOT NULL,
    full_name VARCHAR(255) DEFAULT '',
    headline VARCHAR(255) DEFAULT '',
    email VARCHAR(255) DEFAULT '',
    phone VARCHAR(60) DEFAULT '',
    location VARCHAR(255) DEFAULT '',
    linkedin_url VARCHAR(500) DEFAULT '',
    github_url VARCHAR(500) DEFAULT '',
    portfolio_url VARCHAR(500) DEFAULT '',
    summary TEXT,
    CONSTRAINT fk_cv_personal_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_personal_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_education (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    qualification VARCHAR(120) DEFAULT '',
    subject VARCHAR(180) DEFAULT '',
    institution VARCHAR(255) DEFAULT '',
    graduation_year VARCHAR(20) DEFAULT '',
    gpa_grade VARCHAR(40) DEFAULT '',
    CONSTRAINT fk_cv_edu_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_edu_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_experiences (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    job_title VARCHAR(255) DEFAULT '',
    company_name VARCHAR(255) DEFAULT '',
    duration_text VARCHAR(120) DEFAULT '',
    years_count DOUBLE DEFAULT 0,
    description TEXT,
    CONSTRAINT fk_cv_exp_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_exp_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_skills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    skill_name VARCHAR(150) NOT NULL,
    category VARCHAR(80) DEFAULT 'Technical',
    CONSTRAINT fk_cv_skill_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_skill_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_certifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    certification_name VARCHAR(255) NOT NULL,
    issuer VARCHAR(255) DEFAULT '',
    issue_year VARCHAR(20) DEFAULT '',
    CONSTRAINT fk_cv_cert_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_cert_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    project_title VARCHAR(255) NOT NULL,
    technologies VARCHAR(255) DEFAULT '',
    description TEXT,
    CONSTRAINT fk_cv_proj_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_proj_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_languages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    language_name VARCHAR(100) NOT NULL,
    proficiency VARCHAR(80) DEFAULT 'Professional',
    CONSTRAINT fk_cv_lang_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_lang_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_interests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    interest_name VARCHAR(150) NOT NULL,
    CONSTRAINT fk_cv_int_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_int_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_awards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cv_id INT NOT NULL,
    candidate_id INT NOT NULL,
    award_title VARCHAR(255) NOT NULL,
    issuer VARCHAR(255) DEFAULT '',
    award_year VARCHAR(20) DEFAULT '',
    details TEXT,
    CONSTRAINT fk_cv_award_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE CASCADE,
    CONSTRAINT fk_cv_award_user FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================================
-- APPLICATIONS, DUAL ANALYZER REPORTS, AUDIT & INTERVIEWS
-- ============================================================================

CREATE TABLE IF NOT EXISTS applications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_id INT NOT NULL,
    candidate_id INT NOT NULL,
    cv_id INT DEFAULT NULL,
    cv_filename VARCHAR(255) NOT NULL,
    cv_path VARCHAR(500) NOT NULL,
    cv_size_bytes INT NOT NULL DEFAULT 0,
    cv_raw_text LONGTEXT NOT NULL,
    cv_analysis_status VARCHAR(80) NOT NULL DEFAULT 'Under Analysis',
    final_status VARCHAR(80) NOT NULL DEFAULT 'Submitted',
    applied_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    UNIQUE KEY uq_one_cv_per_job (job_id, candidate_id),
    CONSTRAINT fk_app_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    CONSTRAINT fk_app_candidate FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_app_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cv_analysis_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_id INT NOT NULL,
    version INT NOT NULL DEFAULT 1,
    overall_match DOUBLE NOT NULL DEFAULT 0,
    education_match DOUBLE NOT NULL DEFAULT 0,
    subject_match DOUBLE NOT NULL DEFAULT 0,
    experience_match DOUBLE NOT NULL DEFAULT 0,
    skills_match DOUBLE NOT NULL DEFAULT 0,
    certification_match DOUBLE NOT NULL DEFAULT 100,
    semantic_ml_score DOUBLE NOT NULL DEFAULT 0,
    predicted_category VARCHAR(120) NOT NULL DEFAULT '',
    institution_policy_status VARCHAR(60) NOT NULL DEFAULT 'Clear',
    institution_policy_note TEXT NOT NULL,
    extracted_json LONGTEXT NOT NULL,
    matched_requirements_json LONGTEXT NOT NULL,
    missing_requirements_json LONGTEXT NOT NULL,
    eligibility_explanation TEXT NOT NULL,
    ai_recommendation TEXT NOT NULL,
    status VARCHAR(80) NOT NULL DEFAULT 'Pending HR Review',
    created_by VARCHAR(120) NOT NULL DEFAULT 'CV Analyzer',
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_report_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS requirement_fulfillment_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_id INT DEFAULT NULL,
    cv_id INT DEFAULT NULL,
    job_id INT NOT NULL,
    fulfills_requirements TINYINT(1) NOT NULL DEFAULT 0,
    fulfillment_verdict VARCHAR(60) NOT NULL DEFAULT 'DOES_NOT_FULFILL',
    mandatory_passed INT NOT NULL DEFAULT 0,
    mandatory_total INT NOT NULL DEFAULT 0,
    passed_checks_json LONGTEXT NOT NULL,
    failed_checks_json LONGTEXT NOT NULL,
    review_flags_json LONGTEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_fulfill_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    CONSTRAINT fk_fulfill_cv FOREIGN KEY (cv_id) REFERENCES candidate_cvs(id) ON DELETE SET NULL,
    CONSTRAINT fk_fulfill_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_id INT NOT NULL,
    actor_name VARCHAR(255) NOT NULL,
    actor_role VARCHAR(40) NOT NULL,
    action VARCHAR(120) NOT NULL,
    previous_status VARCHAR(80) DEFAULT '',
    new_status VARCHAR(80) DEFAULT '',
    reason TEXT NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_audit_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS correction_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_id INT NOT NULL,
    candidate_id INT NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Open',
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_corr_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    CONSTRAINT fk_corr_candidate FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    application_id INT NOT NULL,
    job_id INT NOT NULL,
    candidate_id INT NOT NULL,
    hr_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    difficulty ENUM('Easy', 'Medium', 'Hard') NOT NULL,
    num_questions INT NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 25,
    interview_type ENUM('Technical', 'General', 'Behavioral', 'Mixed') NOT NULL,
    status ENUM('Generated', 'Scheduled', 'Invited', 'In Progress', 'Completed') NOT NULL DEFAULT 'Generated',
    scheduled_date VARCHAR(40) DEFAULT '',
    scheduled_time VARCHAR(40) DEFAULT '',
    started_at VARCHAR(40) DEFAULT '',
    submitted_at VARCHAR(40) DEFAULT '',
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_int_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
    CONSTRAINT fk_int_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    CONSTRAINT fk_int_candidate FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_int_hr FOREIGN KEY (hr_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interview_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    interview_id INT NOT NULL,
    question_number INT NOT NULL,
    category VARCHAR(60) NOT NULL,
    difficulty VARCHAR(40) NOT NULL,
    question_text TEXT NOT NULL,
    expected_keywords_json LONGTEXT NOT NULL,
    CONSTRAINT fk_q_int FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interview_answers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    interview_id INT NOT NULL,
    question_id INT NOT NULL,
    answer_text TEXT NOT NULL,
    ai_score DOUBLE NOT NULL DEFAULT 0,
    ai_feedback TEXT NOT NULL,
    CONSTRAINT fk_ans_int FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE,
    CONSTRAINT fk_ans_q FOREIGN KEY (question_id) REFERENCES interview_questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS interview_results (
    id INT AUTO_INCREMENT PRIMARY KEY,
    interview_id INT NOT NULL UNIQUE,
    overall_score DOUBLE NOT NULL DEFAULT 0,
    technical_score DOUBLE NOT NULL DEFAULT 0,
    communication_score DOUBLE NOT NULL DEFAULT 0,
    problem_solving_score DOUBLE NOT NULL DEFAULT 0,
    relevant_skills_score DOUBLE NOT NULL DEFAULT 0,
    answered_count INT NOT NULL DEFAULT 0,
    total_questions INT NOT NULL DEFAULT 0,
    strengths TEXT NOT NULL,
    areas_for_improvement TEXT NOT NULL,
    hr_decision VARCHAR(80) NOT NULL DEFAULT 'Pending Review',
    hr_note TEXT NOT NULL,
    evaluated_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_res_int FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    role VARCHAR(30) NOT NULL,
    category VARCHAR(60) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    related_job_id INT DEFAULT NULL,
    related_application_id INT DEFAULT NULL,
    related_interview_id INT DEFAULT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
