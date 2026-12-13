import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.database import engine, Base
from app.models.complaint import Complaint
from app.routes.complaints import router as complaints_router
from app.routes.ai_intake import router as ai_intake_router
from app.routes.samples import router as samples_router


def ensure_ai_columns():
    """Safely add new AI Copilot columns to existing PostgreSQL/SQL complaints table."""
    alter_statements = [
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS quantity_unit VARCHAR(50) DEFAULT 'units'",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_completeness_score INTEGER DEFAULT 0",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_missing_fields JSON",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_risk_level VARCHAR(50)",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_risk_justification TEXT",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_root_causes JSON",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_capa_plan JSON",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ai_summary TEXT",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS has_adverse_event BOOLEAN DEFAULT FALSE",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS is_duplicate BOOLEAN DEFAULT FALSE",
        "ALTER TABLE complaints ADD COLUMN IF NOT EXISTS duplicate_matched_number VARCHAR(50)",
    ]
    with engine.begin() as conn:
        for stmt in alter_statements:
            conn.execute(text(stmt))


Base.metadata.create_all(bind=engine)
ensure_ai_columns()

app = FastAPI(
    title="AIVOA Complaint Management API",
    description="AI-powered Pharmaceutical Complaint Management System (API & FDF QMS)",
    version="1.0.0"
)

_frontend_url = os.getenv("FRONTEND_URL", "").strip()
_allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:3000",
]
if _frontend_url:
    _allowed_origins.append(_frontend_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_origin_regex=r"^(http://(localhost|127\.0\.0\.1)(:\d+)?|https://.*\.(vercel\.app|netlify\.app|amplifyapp\.com|onrender\.com))$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(complaints_router)
app.include_router(ai_intake_router)
app.include_router(samples_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to AIVOA Complaint Management API",
        "status": "Running"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "database": "connected"
    }
