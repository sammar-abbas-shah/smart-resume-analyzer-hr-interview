from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.config import LOGOS_DIR
from app.database import init_db
from app.routers import (
    applications_router,
    auth_router,
    cv_router,
    dashboard_router,
    interviews_router,
    jobs_router,
    notifications_router,
    profile_router,
)
from app.services.ml_inference import ml_model


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Smart Resume Analyzer — Multi-Company AI CV Analyzer & HR Interview API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve company logos statically at /logos/<filename>
LOGOS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/logos", StaticFiles(directory=str(LOGOS_DIR)), name="logos")

app.include_router(auth_router.router)
app.include_router(jobs_router.router)
app.include_router(applications_router.router)
app.include_router(cv_router.router)
app.include_router(interviews_router.router)
app.include_router(dashboard_router.router)
app.include_router(profile_router.router)
app.include_router(notifications_router.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "version": "2.0.0",
        "ml_model_loaded": ml_model.loaded,
        "ml_classes": len(ml_model.classes),
        "ml_metrics": ml_model.metrics_summary,
    }
