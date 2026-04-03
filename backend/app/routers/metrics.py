"""Metrics router – query service telemetry data."""

from __future__ import annotations

from datetime import datetime, timedelta

from fastapi import APIRouter, Query

from app.models.schemas import MetricPoint, ServiceMetrics
from app.services.metrics_store import (
    get_service_metrics,
    list_services,
    query_range,
)

router = APIRouter()


@router.get("/services", summary="List all discovered services")
async def get_services() -> list[str]:
    return await list_services()


@router.get("/services/{service_name}", response_model=ServiceMetrics)
async def get_service(service_name: str) -> ServiceMetrics:
    """Return current golden-signal metrics for a service."""
    return await get_service_metrics(service_name)


@router.get("/services/{service_name}/history", response_model=list[MetricPoint])
async def get_metric_history(
    service_name: str,
    metric: str = Query("cpu_usage", description="PromQL metric name or shorthand"),
    minutes: int = Query(30, ge=1, le=1440, description="Look-back window in minutes"),
    step: str = Query("30s", description="Resolution step"),
) -> list[MetricPoint]:
    """Return a time-series for a specific metric."""
    end = datetime.utcnow()
    start = end - timedelta(minutes=minutes)
    promql = _resolve_promql(service_name, metric)
    return await query_range(promql, start, end, step)


def _resolve_promql(service_name: str, metric: str) -> str:
    shorthands = {
        "cpu_usage": f'rate(container_cpu_usage_seconds_total{{service="{service_name}"}}[5m])',
        "memory_usage": f'container_memory_usage_bytes{{service="{service_name}"}} / container_spec_memory_limit_bytes{{service="{service_name}"}}',
        "error_rate": f'rate(http_requests_total{{service="{service_name}",status=~"5.."}}[5m]) / rate(http_requests_total{{service="{service_name}"}}[5m])',
        "request_rate": f'rate(http_requests_total{{service="{service_name}"}}[5m])',
        "latency_p99": f'histogram_quantile(0.99, rate(http_request_duration_seconds_bucket{{service="{service_name}"}}[5m]))',
        "network_ingress": f'rate(container_network_receive_bytes_total{{service="{service_name}"}}[5m])',
        "network_egress": f'rate(container_network_transmit_bytes_total{{service="{service_name}"}}[5m])',
    }
    return shorthands.get(metric, metric)
