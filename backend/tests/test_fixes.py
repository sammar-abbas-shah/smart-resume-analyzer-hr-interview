"""
Regression tests for the interview, recovery-code, access and notification fixes.

Runs on a throw-away copy of the database (a temporary folder), so the real
backend/data/smart_resume_analyzer.db is never touched.

    cd backend
    python tests/test_fixes.py
"""

import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import app.config as config  # noqa: E402
import app.database as database  # noqa: E402

TMP_DIR = Path(tempfile.mkdtemp(prefix="sra_fix_tests_"))
TMP_DB = TMP_DIR / "test.db"
config.DB_PATH = TMP_DB
database.DB_PATH = TMP_DB

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def db_exec(sql: str, params=()):
    con = sqlite3.connect(str(TMP_DB))
    con.execute(sql, params)
    con.commit()
    con.close()


def login_demo(client, role, company=None):
    body = {"role": role}
    if company:
        body["company_name"] = company
    r = client.post("/api/auth/demo-login", json=body)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def run():
    passed = 0
    with TestClient(app) as client:
        hr = login_demo(client, "hr", "TechLogix")
        hr_other = login_demo(client, "hr", "CodeWorks")
        js = login_demo(client, "jobseeker")

        # ------------------------------------------------------------------ recovery codes
        reg = client.post("/api/auth/register", json={
            "full_name": "Recovery Tester", "email": "recovery.tester@example.com",
            "password": "Password123", "role": "jobseeker",
        })
        assert reg.status_code == 201, reg.text
        code1 = reg.json()["recovery_code"]
        r = client.post("/api/auth/forgot-password", json={
            "email": "recovery.tester@example.com", "recovery_code": code1, "new_password": "Password456",
        })
        assert r.status_code == 200, r.text
        code2 = r.json()["recovery_code"]
        assert code2 and code2 != code1
        r = client.post("/api/auth/forgot-password", json={
            "email": "recovery.tester@example.com", "recovery_code": code1, "new_password": "Password789",
        })
        assert r.status_code == 400, "a used recovery code must be rejected"
        r = client.post("/api/auth/forgot-password", json={
            "email": "recovery.tester@example.com", "recovery_code": code2.lower(), "new_password": "Password789",
        })
        assert r.status_code == 200, r.text
        r = client.post("/api/auth/login", json={"email": "recovery.tester@example.com", "password": "Password789"})
        assert r.status_code == 200, r.text
        print("[PASS] Recovery code works once and is replaced; replacement works")
        passed += 1

        # ------------------------------------------------------------------ pick an eligible application
        apps = client.get("/api/applications/hr?tab=eligible", headers=hr).json()["applications"]
        iv = None
        for a in apps:
            r = client.post("/api/interviews/configure", headers=hr, json={
                "application_id": a["id"], "difficulty": "Easy", "num_questions": 5,
                "duration_minutes": 5, "interview_type": "Mixed",
            })
            if r.status_code == 201:
                iv = r.json()["interview"]
                app_id = a["id"]
                break
        assert iv, "no eligible application could be configured"
        iv_id = iv["id"]
        cand_id = iv["candidate_id"]
        cand_headers = js
        if cand_id != 2:  # the demo jobseeker is user 2; anyone else needs their own token
            con = sqlite3.connect(str(TMP_DB))
            email = con.execute("SELECT email FROM users WHERE id = ?", (cand_id,)).fetchone()[0]
            con.close()
            from app.auth import create_access_token
            tok = create_access_token({"sub": cand_id, "email": email, "role": "jobseeker", "full_name": "Candidate"})
            cand_headers = {"Authorization": f"Bearer {tok}"}

        r = client.post("/api/interviews/configure", headers=hr, json={
            "application_id": app_id, "difficulty": "Easy", "num_questions": 5,
            "duration_minutes": 5, "interview_type": "Mixed",
        })
        assert r.status_code == 409, "a second open interview for the same application must be blocked"
        print("[PASS] Duplicate open interview for one application blocked")
        passed += 1

        # ------------------------------------------------------------------ scheduling gates the start
        r = client.post(f"/api/interviews/{iv_id}/start", headers=cand_headers)
        assert r.status_code in (400, 404), "an unscheduled interview must not start"

        future = datetime.now() + timedelta(hours=2)
        r = client.post(f"/api/interviews/{iv_id}/schedule", headers=hr, json={
            "scheduled_date": future.strftime("%Y-%m-%d"), "scheduled_time": future.strftime("%I:%M %p"),
            "send_invitation": True,
        })
        assert r.status_code == 200, r.text
        bad = client.post(f"/api/interviews/{iv_id}/schedule", headers=hr, json={
            "scheduled_date": "11/12/2026", "scheduled_time": "soon", "send_invitation": True,
        })
        assert bad.status_code == 400

        d = client.get(f"/api/interviews/{iv_id}", headers=cand_headers).json()["interview"]
        assert d["can_start"] is False and d["questions"] == [] and d["questions_withheld"] is True
        r = client.post(f"/api/interviews/{iv_id}/start", headers=cand_headers)
        assert r.status_code == 400, "an interview must not start before its scheduled time"
        print("[PASS] Scheduled interview stays closed (and its questions hidden) until its time")
        passed += 1

        past = datetime.now() - timedelta(minutes=1)
        r = client.post(f"/api/interviews/{iv_id}/schedule", headers=hr, json={
            "scheduled_date": past.strftime("%Y-%m-%d"), "scheduled_time": past.strftime("%H:%M"),
            "send_invitation": True,
        })
        assert r.status_code == 200, r.text
        r = client.post(f"/api/interviews/{iv_id}/start", headers=cand_headers)
        assert r.status_code == 200, r.text
        started = r.json()["interview"]
        qs = started["questions"]
        assert len(qs) == 5 and started["remaining_seconds"] is not None
        print("[PASS] Interview opens once its scheduled time arrives")
        passed += 1

        # ------------------------------------------------------------------ autosave + resume keeps timer
        draft = [{"question_id": qs[0]["id"], "answer_text": "I built REST APIs with FastAPI and React."},
                 {"question_id": qs[1]["id"], "answer_text": "I debug by reproducing the issue first."}]
        r = client.put(f"/api/interviews/{iv_id}/draft", headers=cand_headers, json={"answers": draft})
        assert r.status_code == 200, r.text
        resumed = client.post(f"/api/interviews/{iv_id}/start", headers=cand_headers).json()["interview"]
        assert resumed["started_at"] == started["started_at"], "resuming must keep the original timer"
        saved = {q["id"]: q["answer_text"] for q in resumed["questions"]}
        assert saved[qs[0]["id"]].startswith("I built REST APIs")
        print("[PASS] Answers autosave and come back on resume with the original timer")
        passed += 1

        r = client.post(f"/api/interviews/{iv_id}/schedule", headers=hr, json={
            "scheduled_date": future.strftime("%Y-%m-%d"), "scheduled_time": "10:00 AM", "send_invitation": True,
        })
        assert r.status_code == 400, "an interview in progress must not be rescheduled"
        r = client.post(f"/api/interviews/{iv_id}/hr-decision", headers=hr, json={"decision": "Approved", "note": ""})
        assert r.status_code == 400, "no decision before the interview is completed"
        print("[PASS] No rescheduling or HR decision while the interview is running")
        passed += 1

        # ------------------------------------------------------------------ deadline (exact cutoff)
        db_exec(
            "UPDATE interviews SET started_at = ? WHERE id = ?",
            (utc(datetime.now(timezone.utc) - timedelta(minutes=5)), iv_id),
        )
        r = client.put(f"/api/interviews/{iv_id}/draft", headers=cand_headers, json={"answers": draft})
        assert r.status_code == 409, "drafts must be rejected at the deadline"
        r = client.post(f"/api/interviews/{iv_id}/submit", headers=cand_headers, json={"answers": draft})
        assert r.status_code == 409, "submission must be rejected at the deadline"
        done = client.get(f"/api/interviews/{iv_id}", headers=cand_headers).json()["interview"]
        assert done["status"] == "Completed" and done["result"]["answered_count"] == 2
        print("[PASS] At the deadline drafts and submissions are rejected; saved answers are graded")
        passed += 1

        r = client.post(f"/api/interviews/{iv_id}/hr-decision", headers=hr, json={"decision": "Approved", "note": "Well done"})
        assert r.status_code == 200, r.text

        # ------------------------------------------------------------------ submit inside the window
        apps2 = [{"id": app_id}]  # the first interview is closed, so the same application can be interviewed again
        iv2 = None
        for a in apps2:
            r = client.post("/api/interviews/configure", headers=hr, json={
                "application_id": a["id"], "difficulty": "Easy", "num_questions": 5,
                "duration_minutes": 10, "interview_type": "Mixed",
            })
            if r.status_code == 201:
                iv2 = r.json()["interview"]
                break
        assert iv2, "a new interview should be allowed once the previous one is closed"
        if iv2:
            client.post(f"/api/interviews/{iv2['id']}/schedule", headers=hr, json={
                "scheduled_date": past.strftime("%Y-%m-%d"), "scheduled_time": past.strftime("%H:%M"),
                "send_invitation": True,
            })
            s2 = client.post(f"/api/interviews/{iv2['id']}/start", headers=cand_headers).json()["interview"]
            db_exec(
                "UPDATE interviews SET started_at = ? WHERE id = ?",
                (utc(datetime.now(timezone.utc) - timedelta(minutes=10) + timedelta(seconds=20)), iv2["id"]),
            )
            ans = [{"question_id": q["id"], "answer_text": "Clear answer with a concrete example."} for q in s2["questions"]]
            r = client.post(f"/api/interviews/{iv2['id']}/submit", headers=cand_headers, json={"answers": ans})
            assert r.status_code == 200, r.text
            print("[PASS] Submission accepted inside the time window")
            passed += 1

        # ------------------------------------------------------------------ company isolation
        r = client.get(f"/api/interviews/{iv_id}", headers=hr_other)
        assert r.status_code == 403, "another company's HR must not open this interview"
        other_ids = {a["id"] for a in client.get("/api/applications/hr", headers=hr_other).json()["applications"]}
        assert app_id not in other_ids, "another company's HR must not list this application"
        r = client.get(f"/api/applications/{app_id}", headers=hr_other)
        assert r.status_code == 403
        print("[PASS] HR accounts only see their own company's applications and interviews")
        passed += 1

        # ------------------------------------------------------------------ notifications
        n = client.get("/api/notifications?limit=50", headers=cand_headers).json()["notifications"]
        cats = {x["category"] for x in n}
        assert "interview_invitation" in cats, cats
        c = client.get("/api/notifications/unread-count", headers=cand_headers).json()
        assert c["unread_count"] >= 1 and c["latest_id"] >= 1
        hr_cats = {x["category"] for x in client.get("/api/notifications?limit=50", headers=hr).json()["notifications"]}
        assert "interview_completed" in hr_cats, hr_cats
        print("[PASS] Interview invitations, results and decisions create in-app notifications")
        passed += 1

    print(f"\n{passed} checks passed.")


if __name__ == "__main__":
    try:
        run()
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)
