from fastapi import FastAPI
from sqlalchemy import text

from fastapi.middleware.cors import CORSMiddleware
from app.database import engine
from app.routers import api_incidents, twilio_webhooks, api_dashboard, api_policies, api_ui_incidents, api_auth, api_contacts, api_clusters

# NOTE: `models.Base.metadata.create_all()` used to run here. It was removed
# when the incident domain moved to PostgreSQL: schema is owned by Alembic now,
# and create_all would happily boot a process against a schema no migration
# describes. Run `alembic upgrade head` before starting the app.

app = FastAPI(title="IncidentIQ Premium")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", 
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://localhost:5176",
        "http://127.0.0.1:5176",
        "https://akatsuki-six.vercel.app",
        "https://akatsuki-git-main-faizalimam017-7690s-projects.vercel.app",
        "https://incidentiq.in"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_auth.router)
app.include_router(api_contacts.router)
app.include_router(api_incidents.router)
app.include_router(api_dashboard.router)
app.include_router(api_clusters.router)
# Deprecated: clusters absorbed escalation policies. Retained for one release
# as the rollback path; see docs/runbooks/phase2-cluster-absorbs-policy.md.
app.include_router(api_policies.router)
app.include_router(api_ui_incidents.router)
app.include_router(twilio_webhooks.router)

@app.get("/")
def read_root():
    return {
        "message": "Welcome to IncidentIQ API",
        "docs_url": "/docs",
        "redoc_url": "/redoc",
        "status": "active"
    }


@app.get("/healthz", tags=["ops"])
def healthz():
    """
    Liveness + database readiness.

    Grafana and Twilio both depend on this service being reachable, and a
    process that is up but cannot reach PostgreSQL will accept a webhook and
    then silently fail to page anyone. So this checks the database rather than
    just returning 200 — a health check that cannot fail is not a health check.
    """
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ok", "database": "ok"}
    except Exception as exc:  # noqa: BLE001 — surfaced to the caller as 503
        from fastapi.responses import JSONResponse

        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "unreachable", "detail": str(exc)},
        )




# Reload trigger
