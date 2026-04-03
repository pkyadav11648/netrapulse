"""Backend unit/integration tests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# ──────────────────────────────────────────────
# Health check
# ──────────────────────────────────────────────

def test_healthz():
    r = client.get("/healthz")
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "ok"


# ──────────────────────────────────────────────
# Metrics router
# ──────────────────────────────────────────────

def test_list_services():
    r = client.get("/api/v1/metrics/services")
    assert r.status_code == 200
    services = r.json()
    assert isinstance(services, list)
    assert len(services) > 0


def test_get_service_metrics():
    r = client.get("/api/v1/metrics/services/api-gateway")
    assert r.status_code == 200
    data = r.json()
    assert data["service_name"] == "api-gateway"
    assert "cpu_usage" in data
    assert "memory_usage" in data
    assert "health_score" in data
    assert 0.0 <= data["health_score"] <= 1.0


def test_get_metric_history():
    r = client.get(
        "/api/v1/metrics/services/api-gateway/history",
        params={"metric": "cpu_usage", "minutes": 5},
    )
    assert r.status_code == 200
    points = r.json()
    assert isinstance(points, list)


# ──────────────────────────────────────────────
# Services / Health Canvas router
# ──────────────────────────────────────────────

def test_health_canvas():
    r = client.get("/api/v1/services/health-canvas")
    assert r.status_code == 200
    canvas = r.json()
    assert "nodes" in canvas
    assert "edges" in canvas
    assert len(canvas["nodes"]) > 0
    for node in canvas["nodes"]:
        assert "id" in node
        assert "health_score" in node
        assert "golden_signals" in node
        gs = node["golden_signals"]
        assert "latency" in gs
        assert "errors" in gs
        assert "traffic" in gs
        assert "saturation" in gs


# ──────────────────────────────────────────────
# Alerts router
# ──────────────────────────────────────────────

def test_list_alerts():
    r = client.get("/api/v1/alerts/")
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_get_rules():
    r = client.get("/api/v1/alerts/rules")
    assert r.status_code == 200
    rules = r.json()
    assert isinstance(rules, list)
    assert len(rules) > 0
    # Verify default rules exist
    names = [rule["name"] for rule in rules]
    assert "High CPU" in names
    assert "High Error Rate" in names


def test_create_custom_rule():
    rule = {
        "name": "Custom High Disk",
        "service_name": "payment-service",
        "metric": "disk_write_bps",
        "operator": ">",
        "threshold": 1e6,
        "severity": "warning",
        "enabled": True,
    }
    r = client.post("/api/v1/alerts/rules", json=rule)
    assert r.status_code == 201
    data = r.json()
    assert data["status"] == "created"
    assert data["rule"] == "Custom High Disk"


def test_evaluate_alerts():
    r = client.post("/api/v1/alerts/evaluate")
    assert r.status_code == 200
    assert isinstance(r.json(), list)


# ──────────────────────────────────────────────
# Alert engine unit tests
# ──────────────────────────────────────────────

def test_alert_engine_fires_on_high_cpu():
    from app.models.schemas import ServiceMetrics
    from app.services.alert_engine import evaluate_rules

    # Create metrics with CPU > 80%
    metrics = ServiceMetrics(
        service_name="test-svc",
        cpu_usage=0.95,
        memory_usage=0.50,
        error_rate=0.01,
        request_rate=100.0,
        latency_p99_ms=100.0,
        health_score=0.5,
    )
    fired = evaluate_rules(metrics)
    assert any(a.rule_name in ("High CPU", "Critical CPU") for a in fired)


def test_alert_engine_no_fire_on_healthy():
    from app.models.schemas import ServiceMetrics
    from app.services.alert_engine import _active_alerts, evaluate_rules

    # Clear any pre-existing state
    _active_alerts.clear()

    metrics = ServiceMetrics(
        service_name="healthy-svc",
        cpu_usage=0.30,
        memory_usage=0.40,
        error_rate=0.001,
        request_rate=50.0,
        latency_p99_ms=80.0,
        health_score=0.99,
    )
    fired = evaluate_rules(metrics)
    assert fired == []


def test_predictive_alert_fires_on_spike():
    from app.services.alert_engine import generate_predictive_alert

    alert = generate_predictive_alert(
        service_name="order-service",
        metric="request_rate",
        current_rate=240.0,
        typical_rate=100.0,  # 140% above typical – well above 20% threshold
    )
    assert alert is not None
    assert alert.ai_suggested is True
    assert alert.severity.value in ("warning", "critical")


def test_predictive_alert_no_fire_on_normal():
    from app.services.alert_engine import generate_predictive_alert

    alert = generate_predictive_alert(
        service_name="order-service",
        metric="request_rate",
        current_rate=105.0,
        typical_rate=100.0,  # only 5% above – below 20% threshold
    )
    assert alert is None


# ──────────────────────────────────────────────
# OTLP ingestion
# ──────────────────────────────────────────────

def test_otlp_logs_ingest():
    payload = {
        "resourceLogs": [
            {
                "resource": {
                    "attributes": [
                        {"key": "service.name", "value": {"stringValue": "test-service"}}
                    ]
                },
                "scopeLogs": [
                    {
                        "logRecords": [
                            {
                                "timeUnixNano": "1700000000000000000",
                                "severityText": "ERROR",
                                "body": {"stringValue": "Connection refused to DB"},
                            }
                        ]
                    }
                ],
            }
        ]
    }
    r = client.post("/otlp/v1/logs", json=payload)
    assert r.status_code == 204


def test_otlp_logs_retrieval():
    # First inject a log
    payload = {
        "resourceLogs": [
            {
                "resource": {
                    "attributes": [
                        {"key": "service.name", "value": {"stringValue": "retrieval-svc"}}
                    ]
                },
                "scopeLogs": [
                    {
                        "logRecords": [
                            {
                                "timeUnixNano": "1700000000000000000",
                                "severityText": "WARN",
                                "body": {"stringValue": "Slow query detected"},
                            }
                        ]
                    }
                ],
            }
        ]
    }
    client.post("/otlp/v1/logs", json=payload)

    r = client.get("/otlp/logs/retrieval-svc")
    assert r.status_code == 200
    logs = r.json()
    assert len(logs) >= 1
    assert logs[-1]["severity"] == "WARN"


def test_otlp_traces_ingest():
    r = client.post("/otlp/v1/traces", json={})
    assert r.status_code == 204
