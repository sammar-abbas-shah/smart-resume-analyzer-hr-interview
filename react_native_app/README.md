# Smart Resume Analyzer — React Native CLI (JSX)

This is the frontend of Smart Resume Analyzer, converted from the original **Flutter** app
(`flutter_app/`) to **React Native CLI with JSX**. Only the frontend technology changed:
it talks to the **same FastAPI backend** (`../backend`) with the same endpoints, request
fields and demo accounts, and keeps the same screens, texts, colours, layout and role rules.

- React Native 0.88.1 · React 19.3 · JavaScript/JSX (no TypeScript)
- Android package: `com.example.smartresumeanalyzer`

## Run it (phone over USB)

1. Start the backend first (from the project root):
   ```bash
   cd backend
   python -m venv .venv
   .venv\Scripts\activate          # Windows
   pip install -r requirements.txt
   python run.py                    # http://localhost:8000
   ```
2. In a new terminal:
   ```bash
   cd react_native_app
   npm install
   adb reverse tcp:8000 tcp:8000    # phone's 127.0.0.1:8000 -> this PC's backend
   npx react-native run-android
   ```
   `adb reverse` has to be run again each time the phone is reconnected.

**Using Wi-Fi instead of USB:** open `src/config/apiConfig.js` and set
`API_BASE_URL = 'http://YOUR_PC_IP:8000'` (the same thing `--dart-define=API_BASE_URL` did
in Flutter). Phone and PC must be on the same network.

**Demo accounts** (same as before): tap *TechLogix HR*, *CodeWorks HR*, *Insight Labs HR* or
*Jobseeker Demo* on the Sign in screen, or use `ayesha.khan@example.com` / `Password123`.

Other commands: `npm test` (Jest), `npm run lint` (ESLint), `npm start` (Metro bundler).

## Flutter → React Native mapping

| Flutter (`flutter_app/lib/…`) | React Native (`react_native_app/…`) |
|---|---|
| `main.dart` (`SmartResumeAnalyzerApp`, role routing) | `App.jsx` |
| `main.dart` (`HrWorkspace`, `JobseekerWorkspace`) | `src/workspaces/HrWorkspace.jsx`, `JobseekerWorkspace.jsx` |
| `theme/app_theme.dart` | `src/theme/appTheme.js` |
| `config/api_config.dart`, `config/constants.dart` | `src/config/apiConfig.js`, `src/config/constants.js` |
| `models/models.dart` | `src/models/models.js` |
| `services/api_service.dart` (`http`) | `src/services/apiService.js` (`fetch` + `FormData`) |
| `providers/auth_provider.dart` (`provider`) | `src/context/AuthContext.jsx` (React Context) |
| `shared_preferences` (`sra_token`) | `@react-native-async-storage/async-storage` (`sra_token`) |
| `file_picker` | `@react-native-documents/picker` (`src/utils/filePicker.js`) |
| Material `Icons.*` | `@react-native-vector-icons/material-icons` |
| `Navigator.push / pop / popUntil` | `src/navigation/Navigator.jsx` |
| `widgets/app_shell.dart` | `src/components/AppShell.jsx` |
| `widgets/ui_components.dart` | `src/components/ui.jsx` |
| Material widgets (buttons, fields, dropdowns, chips, dialogs, bottom sheet, snackbar, list tile, grid) | `src/components/Buttons.jsx`, `Inputs.jsx`, `Chips.jsx`, `Dialogs.jsx`, `Feedback.jsx`, `Layout.jsx`, `AppBar.jsx` |
| `screens/auth/*_screen.dart` | `src/screens/auth/*Screen.jsx` |
| `screens/hr/*_screen.dart` | `src/screens/hr/*Screen.jsx` |
| `screens/jobseeker/*_screen.dart` | `src/screens/jobseeker/*Screen.jsx` |
| `screens/shared/settings_screen.dart` | `src/screens/shared/SettingsScreen.jsx` |
| `test/widget_test.dart` | `__tests__/App.test.jsx` |

### Layout
As in Flutter, screens 900 px wide or more get the emerald top bar plus a white sidebar.
Phones get the emerald app bar, a slide-out drawer and the emerald bottom navigation bar.

### Backend endpoints used (unchanged)
`/api/auth/*` (login, demo-login, register, forgot-password, me, company-logo) ·
`/api/jobs` · `/api/applications/*` (apply, my, hr, hr/manual-audit, {id}, correct,
hr-decision, correction-request) · `/api/cv/upload-and-analyze`, `/api/cv/quick-apply/{id}` ·
`/api/interviews/*` (configure, schedule, start, submit, hr-decision) · `/api/dashboard/hr`,
`/api/dashboard/jobseeker` · `/api/profile` · `/api/notifications/*` · company logos from `/logos/…`.
