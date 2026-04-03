"""Pydantic models / schemas for the Aegis API."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


# ──────────────────────────────────────────────
# Metrics
# ──────────────────────────────────────────────

class MetricPoint(BaseModel):
    timestamp: datetime
    value: float


class ServiceMetrics(BaseModel):
    service_name: str
    latency_p50_ms: float = 0.0
    latency_p95_ms: float = 0.0
    latency_p99_ms: float = 0.0
    error_rate: float = 0.0        # 0–1
    request_rate: float = 0.0     # req/s
    cpu_usage: float = 0.0        # 0–1
    memory_usage: float = 0.0     # 0–1
    disk_read_bps: float = 0.0
    disk_write_bps: float = 0.0
    ingress_bps: float = 0.0
    egress_bps: float = 0.0
    health_score: float = Field(default=1.0, ge=0.0, le=1.0)
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class GoldenSignals(BaseModel):
    """The four Google SRE Golden Signals."""
    latency: float    # p99 ms
    errors: float     # error rate 0–1
    traffic: float    # req/s
    saturation: float # max(cpu, memory) 0–1


# ──────────────────────────────────────────────
# Alerts
# ──────────────────────────────────────────────

class AlertSeverity(str, Enum):
    critical = "critical"
    warning = "warning"
    info = "info"


class AlertStatus(str, Enum):
    firing = "firing"
    resolved = "resolved"


class Alert(BaseModel):
    id: str
    service_name: str
    rule_name: str
    severity: AlertSeverity
    status: AlertStatus
    message: str
    value: float
    threshold: float
    fired_at: datetime
    resolved_at: datetime | None = None
    ai_suggested: bool = False


class AlertRule(BaseModel):
    name: str
    service_name: str
    metric: str
    operator: str = ">"       # >, <, >=, <=
    threshold: float
    severity: AlertSeverity = AlertSeverity.warning
    enabled: bool = True


# ──────────────────────────────────────────────
# Services / Health Canvas
# ──────────────────────────────────────────────

class ServiceNode(BaseModel):
    id: str
    name: str
    namespace: str = "default"
    health_score: float = Field(ge=0.0, le=1.0)
    golden_signals: GoldenSignals
    position: dict[str, float] = Field(default_factory=lambda: {"x": 0.0, "y": 0.0})
    dependencies: list[str] = Field(default_factory=list)
    friction_points: list[str] = Field(default_factory=list)


class HealthCanvas(BaseModel):
    nodes: list[ServiceNode]
    edges: list[dict[str, Any]]
    generated_at: datetime = Field(default_factory=datetime.utcnow)


# ──────────────────────────────────────────────
# AI / LLM
# ──────────────────────────────────────────────

class ContextPacket(BaseModel):
    """Rich context bundle sent to the LLM for analysis."""
    service_name: str
    golden_signals: GoldenSignals
    recent_metrics: list[MetricPoint] = Field(default_factory=list)
    active_alerts: list[Alert] = Field(default_factory=list)
    log_snippets: list[str] = Field(default_factory=list)
    readme_excerpt: str = ""


class AISuggestion(BaseModel):
    service_name: str
    summary: str
    suggestion: str
    code_snippet: str | None = None
    config_patch: str | None = None
    confidence: float = Field(ge=0.0, le=1.0)
    generated_at: datetime = Field(default_factory=datetime.utcnow)


class AIAnalysisRequest(BaseModel):
    service_name: str
    include_logs: bool = True
    include_readme: bool = False


class StreamExplanationRequest(BaseModel):
    service_name: str
    metric: str
    spike_value: float
    spike_time: datetime


# ──────────────────────────────────────────────
# OTLP Ingestion
# ──────────────────────────────────────────────

class OTLPLogRecord(BaseModel):
    timestamp: datetime
    severity: str
    body: str
    attributes: dict[str, Any] = Field(default_factory=dict)
    resource: dict[str, Any] = Field(default_factory=dict)
