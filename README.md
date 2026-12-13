# Smart Resume Analyzer — CV Analyzer with AI-Powered HR Interviews

Complete full-stack recruitment platform built with **React Native CLI (JSX)** (Android & iOS — converted from the original Flutter frontend), **Python FastAPI**, **SQLite**, and a **trained NLP/ML resume classification & matching model** trained on your uploaded `Resume.csv` dataset (2,484 resumes across 24 job categories).

## App Screens

One hiring story, from HR posting a job to the candidate being selected. These are real screenshots of the running app; the full walkthrough is in [`docs/Smart Resume Analyzer - App Walkthrough.pdf`](docs/Smart%20Resume%20Analyzer%20-%20App%20Walkthrough.pdf).

| Sign in | HR dashboard | Post a job | AI CV analysis |
|:---:|:---:|:---:|:---:|
| <img src="docs/screens/01-sign-in.jpg" width="190" alt="Sign in screen with company and jobseeker demo logins"> | <img src="docs/screens/02-hr-dashboard.jpg" width="190" alt="HR dashboard with jobs, applications and notifications"> | <img src="docs/screens/03-post-a-job.jpg" width="190" alt="HR posting a job with its requirements"> | <img src="docs/screens/04-ai-cv-analysis.jpg" width="190" alt="Automatic AI CV analysis showing a 93% match, eligible"> |
| Login, sign-up and demo accounts | Company overview for HR | Requirements become the AI's rulebook | Uploaded CV checked in seconds |

| HR CV report | AI interview | Interview score | Selected |
|:---:|:---:|:---:|:---:|
| <img src="docs/screens/05-hr-cv-report.jpg" width="190" alt="HR CV analysis and audit report"> | <img src="docs/screens/06-ai-interview.jpg" width="190" alt="Timed AI interview question"> | <img src="docs/screens/07-interview-score.jpg" width="190" alt="Interview report with a 9 out of 10 score"> | <img src="docs/screens/08-selected.jpg" width="190" alt="Candidate application marked Selected"> |
| Match, reasons and HR decision | Timed questions from the CV | Answers scored instantly | Final decision with full history |

## Visual Identity
Preserves the exact theme and layout from `Smart_Resume_Analyzer_UI_Screens.pdf`:
- Primary Emerald (`#2EB67D`), Dark Emerald (`#137A4D`), Soft Mint (`#E6F7EE`)
- Warm Off-White Canvas (`#F6F5F0`), White Bordered Cards (`#FFFFFF` / `#E6E4DD`)
- Responsive Desktop Sidebar + Emerald Top Bar and Mobile Drawer + Emerald Bottom Navigation Bar
- Separate, strictly role-guarded **HR / Recruiter** and **Jobseeker** workspaces

---

## Project Structure

```text
smart_resume_analyzer_project/
├── README.md
├── docs/                                   # Pitch decks, app walkthrough PDF and README screenshots
├── ml/
│   ├── train_model.py                      # Trains TF-IDF + Multinomial Logistic Regression on Resume.csv
│   └── artifacts/
│       ├── resume_classifier_model.npz     # Pre-trained weights, IDF & category centroids (2,484 resumes)
│       ├── resume_classifier_meta.json     # Vocabulary, 24 classes & top keywords
│       └── training_report.json            # Full per-class Precision/Recall/F1 metrics
├── backend/
│   ├── requirements.txt
│   ├── run.py                              # FastAPI Uvicorn server entry point
│   ├── app/
│   │   ├── main.py                         # FastAPI app + CORS + routers
│   │   ├── config.py                       # Paths, JWT config, upload limits
│   │   ├── constants.py                    # Dependent Qualification -> Subject map, Experience, Universities
│   │   ├── schema.sql                      # Normalized 11-table SQLite relational schema
│   │   ├── database.py                     # SQLite init + realistic demo seed data
│   │   ├── auth.py                         # PBKDF2 password hashing, JWT HS256, recovery codes, RBAC guards
│   │   ├── schemas.py                      # Pydantic request validation models
│   │   ├── services/
│   │   │   ├── ml_inference.py             # Loads trained ML artifacts for category & semantic matching
│   │   │   ├── cv_extractor.py             # PDF/DOCX/TXT text & NLP entity extraction
│   │   │   ├── cv_analyzer.py              # Connects HR Job Requirements <-> CV + Restricted Institution Flagging
│   │   │   └── interview_engine.py         # Randomized AI interview question generator & answer evaluator
│   │   └── routers/
│   │       ├── auth_router.py
│   │       ├── jobs_router.py
│   │       ├── applications_router.py
│   │       ├── interviews_router.py
│   │       ├── dashboard_router.py
│   │       └── profile_router.py
│   ├── data/
│   │   ├── smart_resume_analyzer.db        # Pre-initialized & seeded SQLite database
│   │   └── uploads/                        # Uploaded CV files
│   └── tests/
│       └── test_api.py                     # End-to-end automated API test suite
└── react_native_app/                       # React Native CLI (JSX) — converted from flutter_app/
    ├── package.json
    ├── index.js / App.jsx                  # App entry & strict role-based workspace routing (main.dart)
    ├── android/ · ios/                     # Native projects (React Native 0.88.1)
    └── src/
        ├── theme/appTheme.js               # app_theme.dart
        ├── config/                         # apiConfig.js, constants.js
        ├── models/models.js                # models.dart
        ├── services/apiService.js          # api_service.dart
        ├── context/AuthContext.jsx         # providers/auth_provider.dart
        ├── navigation/Navigator.jsx        # MaterialPageRoute push / pop
        ├── components/                     # AppShell.jsx, ui.jsx (ui_components.dart) + Material equivalents
        ├── workspaces/                     # HrWorkspace.jsx, JobseekerWorkspace.jsx (main.dart)
        └── screens/
            ├── auth/                       # Login, Role Selection, Register (+ Recovery Code), Forgot Password
            ├── hr/                         # Dashboard, Post Job, Manage Jobs, CV Analyzer (3 tabs), Report & Audit, AI Interviews, Results
            ├── jobseeker/                  # Dashboard, Browse Jobs, Upload CV, My Applications (+ Correction), AI Interview Runner, Profile
            └── shared/                     # Settings & University References
```

---

## Quick Start

### 1. Set Up MySQL Database
1. Import the MySQL schema (`smart_resume_analyzer` database with all 11 tables and `UNIQUE(job_id, candidate_id)` constraint):
```bash
mysql -u root -p < backend/app/schema_mysql.sql
```
2. Copy `backend/.env.example` to `backend/.env` and fill in your MySQL credentials:
```env
SRA_DB_ENGINE=mysql
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_DATABASE=smart_resume_analyzer
```
*(Note: If `SRA_DB_ENGINE=sqlite` is used instead, the app falls back to the pre-seeded local SQLite database for instant offline testing.)*


### 1. Run the Python FastAPI Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python run.py
```
- API runs at `http://localhost:8000`
- Interactive Swagger docs: `http://localhost:8000/docs`
- Run automated tests: `python tests/test_api.py`

### 2. Run the React Native App (React Native CLI)
```bash
cd react_native_app
npm install
# Phone connected over USB (USB debugging on): let the phone reach the backend on this PC
adb reverse tcp:8000 tcp:8000
npx react-native run-android
```
*(The app uses `http://127.0.0.1:8000`, the same default as the Flutter app. With `adb reverse` that address on the phone reaches the backend on your PC. To use Wi-Fi instead, set `API_BASE_URL` in `react_native_app/src/config/apiConfig.js` to `http://YOUR_PC_IP:8000`. Full details: `react_native_app/README.md`.)*

### 3. Retrain the ML Model (Optional — Already Pre-Trained)
The model is already trained on `Resume/Resume.csv` (2,484 resumes, 24 categories; **69.33% Top-1 Accuracy**, **87.73% Top-3 Accuracy**, **66.71% Macro F1**). To retrain on updated data:
```bash
python ml/train_model.py /path/to/Resume.csv ml/artifacts
```

---

## Demo Accounts
You can also use the one-click **HR / Recruiter** and **Jobseeker** demo buttons on the Sign In screen:
- **HR / Recruiter:** `ayesha.khan@example.com` / `Password123` (Recovery code: `HR-DEMO-2026`)
- **Jobseeker:** `hamza.tariq@example.com` / `Password123` (Recovery code: `JS-DEMO-2026`)


## v2.0 Upgrades (Multi-Company, Normalized CV Database & Dual Analyzers)

1. **Multi-Company Support & Company Logos**:
   - Multiple companies can register (`POST /api/auth/register`), upload a custom logo (`POST /api/auth/company-logo`), and log in with their own company branding shown across the top bar, HR dashboard, and every job card.
   - Seeded company demo accounts: **TechLogix** (`ayesha.khan@example.com`), **CodeWorks** (`bilal.hr@codeworks.com`), **Insight Labs** (`zainab.hr@insightlabs.com`) — all password `Password123`.
2. **Jobseeker Dashboard — Universal CV Analyzer & All-Jobs Matching**:
   - Upload any-format CV (`POST /api/cv/upload-and-analyze`) to extract all sections and compute live **AI Matching Percentage** below **every open job** across all companies, with a one-tap **Apply Now** button (`POST /api/cv/quick-apply/{job_id}`).
3. **Normalized Database — Dedicated Table Per CV Section** (`schema_mysql.sql` & `schema.sql`):
   - `companies`, `candidate_cvs`, `cv_personal_info`, `cv_education`, `cv_experiences`, `cv_skills`, `cv_certifications`, `cv_projects`, `cv_languages`, `cv_awards`, and `requirement_fulfillment_reports`.
4. **Dedicated Analyzer #2 — Company Requirement Fulfillment Analyzer**:
   - `backend/app/services/requirement_fulfillment_analyzer.py` + `POST /api/cv/check-fulfillment` strictly evaluates whether an applicant fulfills all mandatory company requirements (`FULFILLS_REQUIREMENTS`, `PENDING_HR_VERIFICATION`, or `DOES_NOT_FULFILL`) with an explicit PASS/FAIL checklist.
