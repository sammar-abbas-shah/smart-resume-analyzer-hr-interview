"""
End-to-end automated test suite for the Smart Resume Analyzer FastAPI backend.
Verifies Auth, RBAC, Jobs + Restricted Institutions, CV Upload + ML Analysis,
HR Correction/Override/Audit Trail, AI Interview Generation & Evaluation.
"""

import io
import os
import sys
from pathlib import Path
from datetime import datetime, timedelta
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from app.config import DB_PATH
from app.database import init_db
from app.main import app


def run_all_tests():
    # Start from a clean seeded database
    if DB_PATH.exists():
        DB_PATH.unlink()
    init_db()

    with TestClient(app) as client:
        # 1. Health & ML model check
        r = client.get("/api/health")
        assert r.status_code == 200, r.text
        health = r.json()
        assert health["ml_model_loaded"] is True, "ML model failed to load!"
        assert health["ml_classes"] == 24
        print(f"[PASS] Health & ML model loaded ({health['ml_classes']} classes, acc={health['ml_metrics']['accuracy']})")

        # 2. Register + Forgot Password + Login
        reg = client.post("/api/auth/register", json={
            "full_name": "Bilal Ahmed",
            "email": "bilal.test@example.com",
            "password": "Password123",
            "role": "jobseeker",
        })
        assert reg.status_code == 201, reg.text
        rec_code = reg.json()["recovery_code"]
        assert len(rec_code) > 6

        fp = client.post("/api/auth/forgot-password", json={
            "email": "bilal.test@example.com",
            "recovery_code": rec_code,
            "new_password": "NewPassword123",
        })
        assert fp.status_code == 200, fp.text
        replacement_code = fp.json()["recovery_code"]
        assert replacement_code and replacement_code != rec_code
        replay = client.post("/api/auth/forgot-password", json={
            "email": "bilal.test@example.com",
            "recovery_code": rec_code,
            "new_password": "RejectedPassword123",
        })
        assert replay.status_code == 400, replay.text
        next_reset = client.post("/api/auth/forgot-password", json={
            "email": "bilal.test@example.com",
            "recovery_code": replacement_code,
            "new_password": "NewPassword123",
        })
        assert next_reset.status_code == 200, next_reset.text
        assert next_reset.json()["recovery_code"] != replacement_code
        print("[PASS] Recovery code was consumed and its replacement works once")

        login_js = client.post("/api/auth/login", json={
            "email": "bilal.test@example.com",
            "password": "NewPassword123",
        })
        assert login_js.status_code == 200, login_js.text
        js_headers = {"Authorization": f"Bearer {login_js.json()['access_token']}"}
        print("[PASS] Registration, recovery code reset & login")

        # 3. Demo HR login & strict Role-Based Access Control
        login_hr = client.post("/api/auth/demo-login", json={"role": "hr"})
        assert login_hr.status_code == 200
        hr_headers = {"Authorization": f"Bearer {login_hr.json()['access_token']}"}

        # Jobseeker cannot access HR dashboard or post jobs
        assert client.get("/api/dashboard/hr", headers=js_headers).status_code == 403
        assert client.post("/api/jobs", headers=js_headers, json={
            "title": "Hack", "company_name": "X", "description": "Y", "location": "Z",
            "required_qualification": "Matric", "required_subject": "Science", "required_experience": "1–2 Years"
        }).status_code == 403
        # HR cannot access Jobseeker dashboard
        assert client.get("/api/dashboard/jobseeker", headers=hr_headers).status_code == 403
        print("[PASS] Strict HR / Jobseeker role-based access control")

        # 4. HR Posts a Job with Restricted Institution
        job_res = client.post("/api/jobs", headers=hr_headers, json={
            "title": "AI / ML Engineer",
            "company_name": "TechLogix",
            "description": "Build NLP pipelines, FastAPI backends, and Flutter apps.",
            "location": "Islamabad",
            "employment_type": "Full-time",
            "salary_range": "PKR 150,000–220,000",
            "deadline": "2026-12-31",
            "required_skills": ["Python", "FastAPI", "Machine Learning", "SQL"],
            "required_certifications": [],
            "required_qualification": "Bachelor's Degree",
            "required_subject": "BS Artificial Intelligence",
            "required_experience": "1–2 Years",
            "required_gender": "Any",
            "required_age": "21–30 Years",
            "restricted_institutions": [
                {"institution_name": "Restricted Demo College", "location": "Lahore", "reason": "Policy POL-09 verification required"}
            ],
            "status": "Open",
        })
        assert job_res.status_code == 201, job_res.text
        job_id = job_res.json()["job"]["id"]
        assert job_res.json()["job"]["required_gender"] == "Any"
        assert job_res.json()["job"]["required_age"] == "21–30 Years"
        print(f"[PASS] HR posted job #{job_id} with restricted institution policy")

        # 5. Jobseeker uploads CV from Restricted Institution -> MUST flag Pending HR Review (not auto-reject)
        cv_restricted = (
            "Bilal Ahmed\nbilal.test@example.com | +92 300 123 4567\n"
            "Education: Bachelor's Degree in BS Artificial Intelligence, Restricted Demo College (2024)\n"
            "Experience: 2 years of experience in Python, FastAPI, Machine Learning, SQL.\n"
            "Projects:\n- NLP Resume Screening System\n"
        ).encode("utf-8")
        up_res = client.post(
            "/api/applications/apply",
            headers=js_headers,
            data={"job_id": str(job_id)},
            files={"cv_file": ("Bilal_CV.txt", io.BytesIO(cv_restricted), "text/plain")},
        )
        assert up_res.status_code == 201, up_res.text
        app_data = up_res.json()["application"]
        app_id = app_data["id"]
        rep = app_data["latest_report"]
        assert rep["institution_policy_status"] == "Flagged for HR Review", rep
        assert rep["status"] == "Pending HR Review", rep
        assert rep["overall_match"] == 100.0, rep
        assert rep["predicted_category"] != ""
        print(f"[PASS] CV Analyzer flagged restricted institution for HR Review (match={rep['overall_match']}%, ML cat={rep['predicted_category']})")

        # 6. HR verifies & approves eligibility (audit trail + override)
        dec = client.post(f"/api/applications/{app_id}/hr-decision", headers=hr_headers, json={
            "decision": "Eligible",
            "reason": "Accreditation verified manually against original CV.",
        })
        assert dec.status_code == 200, dec.text
        assert dec.json()["application"]["cv_analysis_status"] == "Eligible"
        assert len(dec.json()["application"]["audit_logs"]) >= 2
        print("[PASS] HR override & audit trail recorded")

        # 7. HR configures randomized AI Interview & schedules/invites
        iv_cfg = client.post("/api/interviews/configure", headers=hr_headers, json={
            "application_id": app_id,
            "difficulty": "Medium",
            "num_questions": 5,
            "duration_minutes": 25,
            "interview_type": "Mixed",
        })
        assert iv_cfg.status_code == 201, iv_cfg.text
        iv = iv_cfg.json()["interview"]
        iv_id = iv["id"]
        assert len(iv["questions"]) == 5

        interview_path = f"/api/interviews/{iv_id}"
        assert client.post(interview_path + "/start", headers=js_headers).status_code == 409
        future = datetime.now() + timedelta(days=1)
        sched = client.post(interview_path + "/schedule", headers=hr_headers, json={
            "scheduled_date": future.date().isoformat(),
            "scheduled_time": future.strftime("%I:%M %p"),
            "send_invitation": True,
        })
        assert sched.status_code == 200, sched.text
        assert sched.json()["interview"]["status"] == "Invited"
        duplicate_invite = client.post(interview_path + "/schedule", headers=hr_headers, json={
            "scheduled_date": future.date().isoformat(),
            "scheduled_time": future.strftime("%I:%M %p"),
            "send_invitation": True,
        })
        assert duplicate_invite.status_code == 200, duplicate_invite.text
        alerts = client.get("/api/notifications", headers=js_headers).json()["notifications"]
        invites = [n for n in alerts if n["related_interview_id"] == iv_id and n["category"] == "interview_invitation"]
        assert len(invites) == 1, invites
        print(f"[PASS] AI Interview #{iv_id} generated ({len(iv['questions'])} questions) & invitation sent")
        early = client.post(interview_path + "/start", headers=js_headers)
        assert early.status_code == 409 and "not open" in early.json()["detail"]
        candidate_detail = client.get(interview_path, headers=js_headers).json()["interview"]
        assert "questions" not in candidate_detail
        assert client.post(interview_path + "/submit", headers=js_headers, json={"answers": []}).status_code == 409
        ready = datetime.now() - timedelta(minutes=2)
        ready_schedule = {
            "scheduled_date": ready.date().isoformat(),
            "scheduled_time": ready.strftime("%I:%M %p"),
            "send_invitation": True,
        }
        assert client.post(interview_path + "/schedule", headers=hr_headers, json=ready_schedule).status_code == 200
        print("[PASS] Generated and future interviews cannot be started or submitted early")

        # 8. Jobseeker starts & submits AI Interview -> AI Evaluation generated
        start_r = client.post(f"/api/interviews/{iv_id}/start", headers=js_headers)
        assert start_r.status_code == 200
        answers = [
            {
                "question_id": q["id"],
                "answer_text": f"In my Python and FastAPI project, I tested this systematically and validated the output metrics with clear examples for question {q['question_number']}.",
            }
            for q in iv["questions"]
        ]
        started = start_r.json()["interview"]
        draft = client.put(interview_path + "/draft", headers=js_headers, json={"answers": [answers[0]]})
        assert draft.status_code == 200, draft.text
        scheduled_again = client.post(interview_path + "/schedule", headers=hr_headers, json=ready_schedule)
        assert scheduled_again.status_code == 409
        resume = client.post(interview_path + "/start", headers=js_headers).json()["interview"]
        assert resume["started_at"] == started["started_at"]
        assert resume["expires_at"] == started["expires_at"]
        assert resume["questions"][0]["answer_text"] == answers[0]["answer_text"]
        hr_detail = client.get(interview_path, headers=hr_headers).json()["interview"]
        assert hr_detail["questions"][0]["answer_text"] == ""
        print("[PASS] Draft survives resume, timer is preserved and recruiter cannot see drafts")

        deadline = datetime.fromisoformat(started["expires_at"])
        with patch("app.routers.interviews_router.datetime", wraps=datetime) as clock:
            clock.now.return_value = deadline
            late = client.post(interview_path + "/submit", headers=js_headers, json={"answers": answers})
            assert late.status_code == 409 and "expired" in late.json()["detail"]
            assert client.put(interview_path + "/draft", headers=js_headers, json={"answers": answers}).status_code == 409
            assert client.post(interview_path + "/start", headers=js_headers).status_code == 409
        print("[PASS] Deadline rejects late submissions, drafts and attempts to restart the clock")

        sub_r = client.post(interview_path + "/submit", headers=js_headers, json={"answers": answers[1:]})
        assert sub_r.status_code == 200, sub_r.text
        result = sub_r.json()["interview"]["result"]
        assert result["overall_score"] > 0
        assert result["answered_count"] == 5
        print(f"[PASS] Jobseeker submitted AI Interview -> Score: {result['overall_score']}/10")

        # 9. HR approves candidate after reviewing AI evaluation
        hr_iv_dec = client.post(f"/api/interviews/{iv_id}/hr-decision", headers=hr_headers, json={
            "decision": "Approved",
            "note": "Strong technical and communication answers.",
        })
        assert hr_iv_dec.status_code == 200
        print("[PASS] HR recorded final interview decision (Approved)")

        # 10. Dashboards check
        assert client.get("/api/dashboard/hr", headers=hr_headers).status_code == 200
        assert client.get("/api/dashboard/jobseeker", headers=js_headers).status_code == 200
        print("[PASS] HR & Jobseeker dashboards verified")
        # 11. Manual Audit queue check (Rejected -> Accept/Restore -> Restored queue)
        ma_rej = client.get("/api/applications/hr/manual-audit?filter=rejected", headers=hr_headers)
        assert ma_rej.status_code == 200, ma_rej.text
        rej_apps = ma_rej.json()["applications"]
        assert len(rej_apps) >= 1, "Expected at least one rejected CV in Manual Audit queue"
        audit_target_id = rej_apps[0]["id"]
        restore_r = client.post(f"/api/applications/{audit_target_id}/hr-decision", headers=hr_headers, json={
            "decision": "Eligible",
            "reason": "Manual audit verified original CV; HR exception accepted.",
        })
        assert restore_r.status_code == 200, restore_r.text
        ma_rest = client.get("/api/applications/hr/manual-audit?filter=restored", headers=hr_headers)
        assert ma_rest.status_code == 200
        assert any(a["id"] == audit_target_id for a in ma_rest.json()["applications"])
        print("[PASS] Manual Audit queue (Rejected -> HR Accept/Restore -> Restored) verified")
        # 12. Duplicate CV submission for the SAME job MUST be rejected with 409 Conflict
        dup_res = client.post(
            "/api/applications/apply",
            headers=js_headers,
            data={"job_id": str(job_id)},
            files={"cv_file": ("Bilal_CV_2.pdf", io.BytesIO(cv_restricted), "application/pdf")},
        )
        assert dup_res.status_code == 409, f"Expected 409 for duplicate submission, got {dup_res.status_code}"
        print("[PASS] Duplicate CV submission for same job blocked (409 Conflict)")

        # 13. Any-format CV upload (.rtf) with mismatched degree & skills -> detailed numbered rejection reasons
        rtf_cv = rb"{\rtf1\ansi Nadia Noor\par nadia@example.com\par Education: Bachelor's Degree in BS Economics, LUMS (2024)\par Experience: 0 years fresher\par Skills: Excel, Accounting\par}"
        rtf_res = client.post(
            "/api/applications/apply",
            headers=js_headers,
            data={"job_id": "2"},
            files={"cv_file": ("Nadia_CV.rtf", io.BytesIO(rtf_cv), "application/rtf")},
        )
        assert rtf_res.status_code == 201, rtf_res.text
        rtf_rep = rtf_res.json()["application"]["latest_report"]
        assert rtf_rep["status"] == "Ineligible", rtf_rep
        assert "Subject / Degree mismatch" in rtf_rep["eligibility_explanation"], rtf_rep
        assert "Missing required skills" in rtf_rep["eligibility_explanation"], rtf_rep
        print("[PASS] Any-format (.rtf) CV auto-analyzed with itemized rejection reasons")

        # 14. Verify AI Interview questions reference degree/subject & job title
        q_texts = " ".join(q["question_text"] for q in iv["questions"])
        assert ("AI / ML Engineer" in q_texts or "BS Artificial Intelligence" in q_texts), q_texts
        print("[PASS] AI Interview questions tailored to candidate degree and job")

    # 15. Multi-company registration, logo upload & multi-company demo logins
    co_reg = client.post("/api/auth/register", json={
        "full_name": "Usman Tariq",
        "email": "usman@nexatech.com",
        "password": "Password123",
        "role": "hr",
        "company_name": "NexaTech Solutions",
        "company_industry": "AI Engineering",
        "company_location": "Islamabad",
        "company_brand_color": "#0F766E",
    })
    assert co_reg.status_code == 201, co_reg.text
    co_user = co_reg.json()["user"]
    assert co_user["company_name"] == "NexaTech Solutions"
    assert co_user["company_logo_url"].startswith("/logos/")
    co_headers = {"Authorization": f"Bearer {co_reg.json()['access_token']}"}
    logo_resp = client.get(co_user["company_logo_url"])
    assert logo_resp.status_code == 200
    logo_up = client.post(
        "/api/auth/company-logo",
        headers=co_headers,
        files={"file": ("nexa_logo.svg", b"<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'></svg>", "image/svg+xml")},
    )
    assert logo_up.status_code == 200, logo_up.text
    cw_demo = client.post("/api/auth/demo-login", json={"role": "hr", "company_name": "CodeWorks"})
    assert cw_demo.status_code == 200 and cw_demo.json()["user"]["company_name"] == "CodeWorks"
    print("[PASS] Multi-company branding, logo serving/upload & company demo logins verified")

    # 16. Universal CV upload -> 8 normalized DB tables + match % for EVERY open job
    rich_cv = b"""
Amina Noor
amina.noor@example.com | +92 301 555 8899 | Islamabad
LinkedIn: https://linkedin.com/in/aminanoor | GitHub: https://github.com/aminanoor

Summary:
Full-stack software engineer with 2 years of experience building React, JavaScript, Python, FastAPI, and SQL applications.

Education:
Bachelor's Degree in BS Computer Science, NUST (2023) CGPA: 3.75

Experience:
Software Engineer at DevStudio (2 years) - Built REST APIs with FastAPI and React dashboards.

Skills: React, JavaScript, Git, Python, FastAPI, SQL, HTML, CSS

Certifications: Meta Front-End, AWS Certified Developer

Projects:
Smart Recruitment Portal: Built with Flutter, FastAPI, and MySQL.

Languages: English, Urdu

Awards:
Dean's Honor List 2023
"""
    univ = client.post(
        "/api/cv/upload-and-analyze",
        headers=js_headers,
        files={"file": ("Amina_Noor_CV.txt", rich_cv, "text/plain")},
    )
    assert univ.status_code == 200, univ.text
    udata = univ.json()
    tc = udata["table_counts"]
    for tbl in ["cv_personal_info", "cv_education", "cv_experiences", "cv_skills", "cv_certifications", "cv_projects", "cv_languages", "cv_awards"]:
        assert tc[tbl] >= 1, f"Expected >=1 row in {tbl}, got {tc}"
    assert len(udata["job_matches"]) >= 4, "Expected match scores for all open jobs"
    for jm in udata["job_matches"]:
        assert "overall_match" in jm and "fulfills_requirements" in jm and "company_logo_url" in jm
    print(f"[PASS] Universal CV parsed into all 8 DB tables ({tc}) & matched across {len(udata['job_matches'])} open jobs")

    # 17. Jobseeker Dashboard returns all_job_matches + one-click quick-apply + 409 duplicate guard
    jd = client.get("/api/dashboard/jobseeker", headers=js_headers)
    assert jd.status_code == 200
    assert len(jd.json()["all_job_matches"]) >= 4
    qa = client.post("/api/cv/quick-apply/4", headers=js_headers)
    assert qa.status_code == 200, qa.text
    assert qa.json()["requirement_fulfillment"]["fulfills_requirements"] is True
    qa_dup = client.post("/api/cv/quick-apply/4", headers=js_headers)
    assert qa_dup.status_code == 409
    print("[PASS] Jobseeker Dashboard all-jobs match %, quick-apply & duplicate prevention verified")

    # 18. Dedicated Analyzer #2 (Company Requirement Fulfillment Analyzer) PASS & FAIL cases
    rf_pass = client.post("/api/cv/check-fulfillment", headers=js_headers, json={"job_id": 4, "cv_id": udata["cv_id"]})
    assert rf_pass.status_code == 200 and rf_pass.json()["requirement_fulfillment"]["fulfillment_verdict"] == "FULFILLS_REQUIREMENTS"
    rf_fail = client.post("/api/cv/check-fulfillment", headers=js_headers, json={
        "job_id": 2,
        "raw_cv_text": "Tariq Ali\nEducation: Intermediate ICS\nSkills: MS Word\nExperience: 0 years",
    })
    assert rf_fail.status_code == 200 and rf_fail.json()["requirement_fulfillment"]["fulfills_requirements"] is False
    assert rf_fail.json()["requirement_fulfillment"]["fulfillment_verdict"] == "DOES_NOT_FULFILL"
    assert len(rf_fail.json()["requirement_fulfillment"]["failed_checks"]) >= 2
    print("[PASS] Dedicated Analyzer #2 (Company Requirement Fulfillment) PASS & FAIL verdicts verified")

    # 19. Notification center & CV-match alert flag on both HR & Jobseeker dashboards
    hr_n = client.get("/api/notifications", headers=hr_headers)
    assert hr_n.status_code == 200 and len(hr_n.json()["notifications"]) >= 3
    js_n = client.get("/api/notifications", headers=js_headers)
    assert js_n.status_code == 200 and js_n.json()["job_match_alert_enabled"] is True

    # Ensure CV-match alert flag triggers a matching_job_alert when a matching job is posted
    match_job = client.post("/api/jobs", headers=hr_headers, json={
        "title": "React & FastAPI Engineer",
        "company_name": "TechLogix",
        "description": "Build React and FastAPI apps with Python and SQL.",
        "location": "Islamabad",
        "employment_type": "Full-time",
        "salary_range": "PKR 120,000-170,000",
        "deadline": "2026-12-31",
        "required_skills": ["React", "JavaScript", "Python", "FastAPI", "SQL"],
        "required_certifications": [],
        "required_qualification": "Bachelor's Degree",
        "required_subject": "BS Computer Science",
        "required_experience": "1–2 Years",
        "status": "Open",
    })
    assert match_job.status_code == 201, match_job.text
    assert match_job.json()["notifications_sent"]["matching_job_alerts"] >= 1
    js_n2 = client.get("/api/notifications", headers=js_headers).json()
    assert any(n["category"] == "matching_job_alert" and "React & FastAPI Engineer" in n["title"] for n in js_n2["notifications"])

    # Toggle CV-match alert flag OFF and verify preference persists
    pref = client.put("/api/notifications/preferences", headers=js_headers, json={
        "job_match_alert_enabled": False,
        "job_match_alert_min_score": 70,
    })
    assert pref.status_code == 200 and pref.json()["job_match_alert_enabled"] is False

    # Mark all read
    mr = client.post("/api/notifications/read-all", headers=js_headers)
    assert mr.status_code == 200
    assert client.get("/api/notifications", headers=js_headers).json()["unread_count"] == 0
    print("[PASS] Notification center & CV-match alert flag (ON/OFF + read-all) verified")

    # 20. Jobseeker dashboard includes full profile & notification_center
    jd2 = client.get("/api/dashboard/jobseeker", headers=js_headers).json()
    assert "profile" in jd2 and jd2["profile"]["email"]
    assert "notification_center" in jd2
    hrd2 = client.get("/api/dashboard/hr", headers=hr_headers).json()
    assert "notification_center" in hrd2 and len(hrd2["notification_center"]["notifications"]) >= 1
    print("[PASS] HR & Jobseeker dashboard notification centers & Jobseeker profile verified")





    # Reset DB cleanly to demo seed state for packaging
    if DB_PATH.exists():
        DB_PATH.unlink()
    init_db()
    print("[PASS] Reset smart_resume_analyzer.db to clean seeded state!")


if __name__ == "__main__":
    run_all_tests()
