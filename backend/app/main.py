"""
Project Aegis – Backend API
FastAPI application entry point.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import metrics, ai, alerts, services, otlp

app = FastAPI(
    title="Project Aegis – Monitoring & AI Analytics API",
    description=(
        "Core backend for the Aegis microservices observability platform. "
        "Exposes metrics, AI analysis, alerting and service health endpoints."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(metrics.router, prefix="/api/v1/metrics", tags=["Metrics"])
app.include_router(ai.router, prefix="/api/v1/ai", tags=["AI Analyst"])
app.include_router(alerts.router, prefix="/api/v1/alerts", tags=["Alerts"])
app.include_router(services.router, prefix="/api/v1/services", tags=["Services"])
app.include_router(otlp.router, prefix="/otlp", tags=["OTLP Ingestion"])


@app.get("/healthz", tags=["Health"])
async def healthz() -> dict:
    return {"status": "ok", "version": "1.0.0"}
