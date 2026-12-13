import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except Exception:
    pass

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
LOGOS_DIR = DATA_DIR / "logos"
DB_PATH = DATA_DIR / "smart_resume_analyzer.db"
ML_ARTIFACTS_DIR = BASE_DIR.parent / "ml" / "artifacts"

# Database Engine Configuration:
# Set DB_ENGINE=mysql in backend/.env to connect to MySQL 8.0+ via PyMySQL,
# or leave default DB_ENGINE=sqlite for zero-setup local development.
DB_ENGINE = os.environ.get("DB_ENGINE", "sqlite").strip().lower()
MYSQL_HOST = os.environ.get("MYSQL_HOST", "127.0.0.1")
MYSQL_PORT = int(os.environ.get("MYSQL_PORT", "3306"))
MYSQL_USER = os.environ.get("MYSQL_USER", "root")
MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "")
MYSQL_DATABASE = os.environ.get("MYSQL_DATABASE", "smart_resume_analyzer")

JWT_SECRET = os.environ.get("SRA_JWT_SECRET", "").strip()
if len(JWT_SECRET) < 32:
    raise RuntimeError("Run scripts/setup.py to create a local SRA_JWT_SECRET of at least 32 characters.")
JWT_EXPIRY_HOURS = 24 * 7

MAX_CV_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_CV_EXTENSIONS = set()
ALLOWED_LOGO_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
LOGOS_DIR.mkdir(parents=True, exist_ok=True)
