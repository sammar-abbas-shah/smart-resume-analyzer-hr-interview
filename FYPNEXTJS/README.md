# Smart Resume Analyzer with Next.js

This folder contains the Next.js Pages Router frontend, FastAPI backend, synthetic demo seed and local trained CV classifier. Run the following commands from the **FYPNEXTJS** directory.

## Requirements

Install 64-bit Python **3.12** and Node.js **22.13+ (22.x) or 24+** with npm. The first setup downloads the versions pinned in package-lock.json and backend/requirements.lock.txt. Keep both servers on localhost for the local demo.

## Windows and VS Code

Open FYPNEXTJS in VS Code. In its PowerShell terminal, check the Python 3.12 launcher and run setup.

~~~powershell
py -3.12 --version
py -3.12 scripts/setup.py
~~~

If PowerShell cannot find py.exe but python --version reports 3.12, run python scripts/setup.py. Setup verifies the Python version and architecture, installs both lockfiles, and creates backend/.env with a unique signing secret. It stops with a nonzero exit code if any setup step fails.

In the first VS Code terminal, start FastAPI.

~~~powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
~~~

In a second terminal, start Next.js.

~~~powershell
npm.cmd run dev
~~~

Open http://127.0.0.1:3000 in your browser. Check the backend and model at http://127.0.0.1:8000/api/health. Keep both terminals open. Stop each server with Ctrl+C in its terminal. If port 3000 is occupied, use the address Next.js prints.

## macOS and Linux commands

Run python3.12 scripts/setup.py from FYPNEXTJS. Start the backend in one terminal and the frontend in another.

~~~sh
./backend/.venv/bin/python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
~~~

~~~sh
npm run dev
~~~

## Demo and local data

On the sign-in page, choose a recruiter company demo or Jobseeker Demo. The demo buttons sign in with a real local session. Use Sign up to create a personal login, and store the one-time recovery code shown by the app.

The first backend startup generates its SQLite database, company logos and fictional CVs under backend/data. An existing local database stays in place on setup. The zip or repository checkout can be copied before setup. Keep a local database and any uploaded CVs private.

Recruiters can manage jobs, review applications and CVs, configure and schedule interviews, and record decisions. Jobseekers can manage profiles, analyze CVs, apply, and take interviews at the scheduled time. Both roles have in-app notifications. The included classifier and interview scoring run on the computer. After installation, the local demo works offline. The app has shared recruiter views for demonstration. Limit it to local testing with synthetic data.

Use backend/.env.example to see backend settings. Run setup to create your local secret, or set a unique SRA_JWT_SECRET of at least 32 characters in backend/.env. To change the backend port, set BACKEND_URL in .env.local at the project root and restart Next.js. Leave COOKIE_SECURE off for localhost HTTP.

## Production-style local start and verification

Keep FastAPI running while you build and start Next.js. Stop the development frontend first.

~~~powershell
npm.cmd run build
npm.cmd start
~~~

Run the checks from FYPNEXTJS.

~~~powershell
npm.cmd run lint
npm.cmd run test:api
npm.cmd run build
npm.cmd run test:browser
~~~

On Windows the default browser tests use Edge. On macOS or Linux, run npx playwright install chromium before running the browser tests. To use installed Brave, run npm.cmd run test:brave on Windows or npm run test:brave elsewhere. Set SRA_BRAVE_PATH to the browser binary when it is installed in a different location. Remove .cmd from the other npm commands on macOS and Linux.

The API and browser tests create disposable SQLite data. Run tests through the npm scripts. The standalone backend test file resets the database in its own backend directory.
