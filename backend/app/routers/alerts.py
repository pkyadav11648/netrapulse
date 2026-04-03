"""Alerts router – manage and query alerts."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.models.schemas import Alert, AlertRule
from app.services.alert_engine import (
    add_rule,
    get_active_alerts,
    list_rules,
)
from app.services.metrics_store import get_service_metrics, list_services

router = APIRouter()


@router.get("/", response_model=list[Alert])
async def list_alerts(service_name: str | None = None) -> list[Alert]:
    """Return all currently firing alerts, optionally filtered by service."""
    return get_active_alerts(service_name)


@router.get("/rules", response_model=list[AlertRule])
async def get_rules() -> list[AlertRule]:
    """Return all configured alert rules (default + custom)."""
    return list_rules()


@router.post("/rules", status_code=201)
async def create_rule(rule: AlertRule) -> dict:
    add_rule(rule)
    return {"status": "created", "rule": rule.name}


@router.post("/evaluate", response_model=list[Alert])
async def evaluate_all() -> list[Alert]:
    """
    Manually trigger a full evaluation pass across all known services.
    In production this runs automatically on a background schedule.
    """
    from app.services.alert_engine import evaluate_rules

    all_alerts: list[Alert] = []
    services = await list_services()
    for svc in services:
        m = await get_service_metrics(svc)
        fired = evaluate_rules(m)
        all_alerts.extend(fired)
    return all_alerts
