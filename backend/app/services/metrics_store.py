"""
VictoriaMetrics client and in-memory metrics store.
Falls back to synthetic demo data when VictoriaMetrics is unavailable.
"""

from __future__ import annotations

import math
import random
import time
from datetime import datetime, timedelta
from typing import Any

import httpx

from app.config import settings
from app.models.schemas import GoldenSignals, MetricPoint, ServiceMetrics


# ---------------------------------------------------------------------------
# Demo / fallback data – used when no real collector is wired up
# ---------------------------------------------------------------------------

_DEMO_SERVICES = [
    "api-gateway",
    "user-service",
    "order-service",
    "payment-service",
    "inventory-service",
    "notification-service",
]

_service_state: dict[str, dict[str, float]] = {}


def _init_demo_state() -> None:
    """Seed deterministic-ish demo state for all services."""
    for name in _DEMO_SERVICES:
        _service_state[name] = {
            "cpu": random.uniform(0.1, 0.6),
            "memory": random.uniform(0.2, 0.7),
            "latency_base": random.uniform(20.0, 120.0),
            "error_base": random.uniform(0.001, 0.05),
            "rps_base": random.uniform(50.0, 500.0),
        }


_init_demo_state()


def _demo_metric(name: str) -> ServiceMetrics:
    state = _service_state.get(name, {})
    t = time.time()
    jitter = lambda x: x * (1 + 0.15 * math.sin(t / 30 + hash(name) % 10))

    cpu = min(state.get("cpu", 0.3) + 0.05 * math.sin(t / 60), 0.99)
    mem = min(state.get("memory", 0.5) + 0.03 * math.sin(t / 45), 0.99)
    lat = jitter(state.get("latency_base", 50.0))
    err = max(0.0, state.get("error_base", 0.01) + 0.005 * math.sin(t / 20))
    rps = max(1.0, jitter(state.get("rps_base", 100.0)))

    health = max(0.0, 1.0 - (err * 5) - max(0.0, cpu - 0.8) - max(0.0, mem - 0.85))

    return ServiceMetrics(
        service_name=name,
        latency_p50_ms=lat * 0.6,
        latency_p95_ms=lat * 1.3,
        latency_p99_ms=lat * 2.1,
        error_rate=round(err, 4),
        request_rate=round(rps, 1),
        cpu_usage=round(cpu, 3),
        memory_usage=round(mem, 3),
        disk_read_bps=random.uniform(1e4, 5e5),
        disk_write_bps=random.uniform(1e3, 1e5),
        ingress_bps=rps * random.uniform(500, 2000),
        egress_bps=rps * random.uniform(200, 800),
        health_score=round(health, 3),
    )


# ---------------------------------------------------------------------------
# VictoriaMetrics helpers
# ---------------------------------------------------------------------------

_VM_QUERY = "{victoriametrics_url}/api/v1/query"
_VM_RANGE = "{victoriametrics_url}/api/v1/query_range"


async def query_instant(promql: str) -> list[dict[str, Any]]:
    url = f"{settings.victoriametrics_url}/api/v1/query"
    async with httpx.AsyncClient(timeout=5.0) as client:
        r = await client.get(url, params={"query": promql})
        r.raise_for_status()
        data = r.json()
        return data.get("data", {}).get("result", [])


async def query_range(
    promql: str,
    start: datetime,
    end: datetime,
    step: str = "30s",
) -> list[MetricPoint]:
    url = f"{settings.victoriametrics_url}/api/v1/query_range"
    params = {
        "query": promql,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "step": step,
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(url, params=params)
            r.raise_for_status()
            result = r.json().get("data", {}).get("result", [])
            if result:
                values = result[0].get("values", [])
                return [
                    MetricPoint(
                        timestamp=datetime.utcfromtimestamp(float(ts)),
                        value=float(val),
                    )
                    for ts, val in values
                ]
    except Exception:
        pass
    # Fallback: generate synthetic series
    points: list[MetricPoint] = []
    delta = (end - start).total_seconds()
    n = min(int(delta / 30), 120)
    for i in range(n):
        ts = start + timedelta(seconds=i * 30)
        points.append(MetricPoint(timestamp=ts, value=random.uniform(0.1, 1.0)))
    return points


async def get_service_metrics(service_name: str) -> ServiceMetrics:
    """Return live metrics from VictoriaMetrics or synthetic demo data."""
    try:
        cpu_res = await query_instant(
            f'rate(container_cpu_usage_seconds_total{{service="{service_name}"}}[5m])'
        )
        if cpu_res:
            # Parse real data
            cpu = float(cpu_res[0]["value"][1])
            mem_res = await query_instant(
                f'container_memory_usage_bytes{{service="{service_name}"}}'
                f' / container_spec_memory_limit_bytes{{service="{service_name}"}}'
            )
            mem = float(mem_res[0]["value"][1]) if mem_res else 0.5
            lat_res = await query_instant(
                f'histogram_quantile(0.99, rate(http_request_duration_seconds_bucket{{service="{service_name}"}}[5m]))'
            )
            lat = float(lat_res[0]["value"][1]) * 1000 if lat_res else 50.0
            err_res = await query_instant(
                f'rate(http_requests_total{{service="{service_name}",status=~"5.."}}[5m])'
                f' / rate(http_requests_total{{service="{service_name}"}}[5m])'
            )
            err = float(err_res[0]["value"][1]) if err_res else 0.01
            rps_res = await query_instant(
                f'rate(http_requests_total{{service="{service_name}"}}[5m])'
            )
            rps = float(rps_res[0]["value"][1]) if rps_res else 10.0
            health = max(0.0, 1.0 - err * 5 - max(0.0, cpu - 0.8))
            return ServiceMetrics(
                service_name=service_name,
                cpu_usage=round(cpu, 3),
                memory_usage=round(mem, 3),
                latency_p99_ms=round(lat, 1),
                error_rate=round(err, 4),
                request_rate=round(rps, 1),
                health_score=round(health, 3),
            )
    except Exception:
        pass
    return _demo_metric(service_name)


async def list_services() -> list[str]:
    """Discover services from VictoriaMetrics labels or return demo list."""
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            r = await client.get(
                f"{settings.victoriametrics_url}/api/v1/label/service/values"
            )
            r.raise_for_status()
            values = r.json().get("data", [])
            if values:
                return values
    except Exception:
        pass
    return list(_DEMO_SERVICES)
