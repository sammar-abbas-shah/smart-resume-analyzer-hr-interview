# Smart Resume Analyzer (React Native) — Fixes and in-app notifications

11 December 2026

## Issues fixed (same four as the Next.js QA report)

| Issue | What changed |
|---|---|
| Interview answers were lost on refresh or when the app closed | Answers autosave to the database (`PUT /api/interviews/{id}/draft`) a moment after typing, and to the phone (AsyncStorage) on every change. Reopening the interview brings them back. Resuming keeps the original start time, so the timer does not reset. |
| Answers could be submitted after the timer ran out | The server works out the deadline (start time + duration) and rejects drafts and submissions at or after it (409). The app takes its countdown from the server, locks editing and submission at zero, and submits by itself 3 seconds before. If the app is closed, the server grades whatever was saved once the deadline has passed. |
| Scheduled interviews could be started early, and their questions were visible before starting | `POST /start` is refused before the scheduled date and time (read as the server's local time), and for interviews HR has not scheduled. Candidates do not receive the questions until they have started. The Start button stays disabled with "Opens in …" and enables itself when the time comes. |
| A recovery code could be used again and again | A successful reset replaces the code in the same database update that sets the new password (guarded so two requests with the same code cannot both succeed). The reset screen shows the new code. |

## Similar issues found and fixed

- **Resume reset the timer**: `start` overwrote `started_at` every time. Now an interview that is already in progress is resumed as it is.
- **Duplicate interviews**: HR could generate several open interviews for the same application. Now blocked (409) until the open one is finished.
- **Rescheduling a running or finished interview**: now refused.
- **Bad schedule input**: date/time that cannot be read (e.g. "11/12/2026", "soon") is rejected with a clear message instead of being saved. Times are stored in one format (`10:30 AM`).
- **HR decision before the interview was done**: now refused.
- **"Schedule Next Interview" button never worked**: it sent a decision value the API does not accept. It now records *Shortlisted* (next round).
- **Errors hidden in the app**: scheduling, interview decisions, CV-report decisions and correction requests failed silently. They now show a message.
- **Correction requests**: a candidate could send any number while one was still waiting; now one at a time. Open requests are closed when HR acts on the application.
- **HR could see and change other companies' data**: every HR screen except the dashboard listed all companies' applications and interviews, and job edit/delete, application details, CV downloads, decisions and interview actions had no company check. Now an HR account works with its own company's jobs plus any job or interview it created itself (the demo recruiter posts for several client companies, so that access is kept). With the current data, TechLogix HR sees 5 of the 7 applications; the other 2 are another company's jobs posted by another recruiter. A jobseeker can no longer analyse another person's application or CV through `/api/cv/check-fulfillment`.

## In-app notifications (new)

- **Bell with unread count** in the top bar (phone and desktop layouts), and a **Notifications** page in the menu with All / Unread tabs and *Mark all read*. Tapping a notification marks it read and opens the related page.
- **Banner**: when a new notification arrives while the app is open, a banner slides in at the top (tap to open). The app checks every 15 seconds and whenever it comes back to the foreground, using a small new endpoint `GET /api/notifications/unread-count`.
- The dashboard notification cards now share the same state, so reading a notification anywhere updates the badge and the cards.
- **New notifications created by the server**

  | Who | When |
  |---|---|
  | Candidate | Interview invitation or reschedule (with date, time and duration); interview time ran out; interview decision (selected, shortlisted, on hold, not selected); HR decision on an application; password reset |
  | HR | Candidate completed an interview (with score); candidate sent a correction request |

## Files

New: `backend/app/access.py`, `backend/tests/test_fixes.py`, `react_native_app/src/context/NotificationsContext.jsx`, `react_native_app/src/components/Notifications.jsx`, `react_native_app/src/screens/shared/NotificationsScreen.jsx`.

Changed: backend routers (`interviews`, `auth`, `applications`, `jobs`, `cv`, `notifications`); app files `AppShell`, `ui`, `AuthContext`, `ForgotPasswordScreen`, `HrCvReportScreen`, `HrDashboardScreen`, `HrInterviewResultsScreen`, `HrInterviewsScreen`, `JobseekerDashboardScreen`, `JobseekerInterviewScreen`, `MyApplicationsScreen`, `HrWorkspace`, `JobseekerWorkspace`.

No database schema change and no new npm or pip packages.

## Verification

- `python tests/test_api.py` (original suite): all 21 checks pass. Note that this suite deletes and reseeds `backend/data/smart_resume_analyzer.db`.
- `python tests/test_fixes.py` (new): 10 checks pass. It runs on a temporary copy, so it never touches the real database. It covers: one-time recovery codes, duplicate interviews, early start blocked and questions hidden, start at the scheduled time, autosave and resume with the original timer, no reschedule/decision mid-interview, rejection at the exact deadline with saved answers graded, submission inside the window, company isolation, and the new notifications.
- Every app source file was parsed for syntax errors. The app itself was not built or run on a device here (no Android/iOS build tools in this environment), so run `npm start` and `npm run android` once to check the new screens.

## Note on existing data

Interview #1 in the current database has been "In Progress" since 2 December, long past its 25 minutes. The first time it is opened or listed after this update, the server closes it and grades the answers saved for it (there are none, so it will score 0).

## Rollback

`_backup_before_fixes_2026-12-11.zip` in the project folder holds the original versions of every changed file.
