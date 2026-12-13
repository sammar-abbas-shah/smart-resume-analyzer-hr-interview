"""Install the locked project dependencies and initialize local settings."""
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
VENV = ROOT / "backend" / ".venv"
VENV_PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def checked(args):
    return subprocess.run(args, cwd=ROOT, check=True)


def main():
    if sys.version_info[:2] != (3, 12) or sys.maxsize <= 2**32:
        raise SystemExit("Setup requires 64-bit Python 3.12. On Windows run py -3.12 scripts/setup.py.")
    node = shutil.which("node")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not node or not npm:
        raise SystemExit("Install Node.js 22.13+ (22.x) or 24+ and npm before running setup.")
    version = subprocess.check_output([node, "--version"], text=True).strip()
    major, minor, _ = version.removeprefix("v").split(".", 2)
    if not (int(major) >= 24 or int(major) == 22 and int(minor) >= 13):
        raise SystemExit(f"Setup requires Node.js 22.13+ (22.x) or 24+. Found {version}.")

    checked([sys.executable, "-m", "venv", str(VENV)])
    checked([str(VENV_PYTHON), "-m", "pip", "install", "--disable-pip-version-check",
             "-r", str(ROOT / "backend" / "requirements.lock.txt")])
    checked([str(VENV_PYTHON), "-m", "pip", "check"])

    npm_command = ["cmd.exe", "/d", "/c", "npm.cmd"] if os.name == "nt" else [npm]
    checked([*npm_command, "ci"])

    config = ROOT / "backend" / ".env"
    try:
        with config.open("x", encoding="utf-8") as file:
            file.write(f"DB_ENGINE=sqlite\nSRA_JWT_SECRET={secrets.token_urlsafe(48)}\n")
    except FileExistsError:
        print("Kept the existing backend/.env.")

    subprocess.run([str(VENV_PYTHON), "-c", "import app.config"], cwd=ROOT / "backend", check=True)
    print("Setup complete. Use the two startup commands in README.md or guide.txt.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"Setup failed: {error}", file=sys.stderr)
        sys.exit(1)
