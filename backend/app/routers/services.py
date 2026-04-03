"""Services router – Health Canvas topology data."""

from __future__ import annotations

import math
import random

from fastapi import APIRouter

from app.models.schemas import GoldenSignals, HealthCanvas, ServiceNode
from app.services.alert_engine import evaluate_rules, get_active_alerts
from app.services.metrics_store import get_service_metrics, list_services

router = APIRouter()

# Static topology graph (replace with dynamic discovery in production)
_EDGES = [
    {"source": "api-gateway", "target": "user-service", "type": "http"},
    {"source": "api-gateway", "target": "order-service", "type": "http"},
    {"source": "order-service", "target": "payment-service", "type": "grpc"},
    {"source": "order-service", "target": "inventory-service", "type": "http"},
    {"source": "order-service", "target": "notification-service", "type": "async"},
    {"source": "user-service", "target": "notification-service", "type": "async"},
]


def _circle_position(index: int, total: int, radius: float = 350.0) -> dict[str, float]:
    angle = (2 * math.pi * index) / total
    return {
        "x": 500 + radius * math.cos(angle),
        "y": 400 + radius * math.sin(angle),
    }


@router.get("/health-canvas", response_model=HealthCanvas)
async def health_canvas() -> HealthCanvas:
    """
    Return the full Health Canvas payload: service nodes with golden-signal
    summaries, positions, friction-point annotations, and dependency edges.
    """
    services = await list_services()
    nodes: list[ServiceNode] = []

    for idx, svc in enumerate(services):
        metrics = await get_service_metrics(svc)
        evaluate_rules(metrics)  # keep alert state fresh
        alerts = get_active_alerts(svc)

        gs = GoldenSignals(
            latency=metrics.latency_p99_ms,
            errors=metrics.error_rate,
            traffic=metrics.request_rate,
            saturation=max(metrics.cpu_usage, metrics.memory_usage),
        )

        friction_points = _derive_friction_points(metrics, alerts)

        nodes.append(
            ServiceNode(
                id=svc,
                name=svc,
                health_score=metrics.health_score,
                golden_signals=gs,
                position=_circle_position(idx, len(services)),
                dependencies=_get_dependencies(svc),
                friction_points=friction_points,
            )
        )

    return HealthCanvas(nodes=nodes, edges=_EDGES)


def _derive_friction_points(metrics, alerts) -> list[str]:
    points: list[str] = []
    if metrics.cpu_usage > 0.80:
        points.append(f"High CPU: {metrics.cpu_usage:.0%}")
    if metrics.memory_usage > 0.85:
        points.append(f"High Memory: {metrics.memory_usage:.0%}")
    if metrics.error_rate > 0.05:
        points.append(f"Error Rate: {metrics.error_rate:.1%}")
    if metrics.latency_p99_ms > 500:
        points.append(f"Slow p99: {metrics.latency_p99_ms:.0f}ms")
    for alert in alerts:
        if alert.severity.value in ("critical", "warning"):
            points.append(f"Alert: {alert.rule_name}")
    return list(dict.fromkeys(points))  # deduplicate preserving order


def _get_dependencies(service_name: str) -> list[str]:
    return [
        edge["target"]
        for edge in _EDGES
        if edge["source"] == service_name
    ]
