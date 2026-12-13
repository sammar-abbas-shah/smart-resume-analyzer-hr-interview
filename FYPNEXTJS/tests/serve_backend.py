"""Run the backend against disposable files during verification."""
import argparse
import os
import secrets
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-tests", action="store_true")
    parser.add_argument("--port", type=int, default=8107)
    args = parser.parse_args()

    project = Path(__file__).resolve().parents[1]
    with TemporaryDirectory(prefix="sra-backend-test-") as workspace:
        workspace = Path(workspace)
        backend = workspace / "backend"
        ignored = shutil.ignore_patterns("__pycache__")
        shutil.copytree(project / "backend" / "app", backend / "app", ignore=ignored)
        shutil.copytree(project / "ml" / "artifacts", workspace / "ml" / "artifacts")

        # Set SQLite before importing FastAPI and keep test sessions independent.
        os.environ["DB_ENGINE"] = "sqlite"
        os.environ["SRA_JWT_SECRET"] = secrets.token_urlsafe(48)
        if args.api_tests:
            test_dir = backend / "tests"
            test_dir.mkdir()
            test_file = test_dir / "test_api.py"
            shutil.copy2(project / "backend" / "tests" / "test_api.py", test_file)
            return subprocess.run([sys.executable, str(test_file)], cwd=backend).returncode

        import uvicorn

        sys.path.insert(0, str(backend))
        uvicorn.run("app.main:app", host="127.0.0.1", port=args.port, log_level="warning")
        return 0


if __name__ == "__main__":
    sys.exit(main())
