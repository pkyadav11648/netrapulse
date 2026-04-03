"""
In-memory alert engine with both threshold-based and AI-predictive rules.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from app.models.schemas import Alert, AlertRule, AlertSeverity, AlertStatus, ServiceMetrics

# ──────────────────────────────────────────────────────────────────────────────
# Default rule set – mirrors the problem-statement requirements
# ──────────────────────────────────────────────────────────────────────────────

DEFAULT_RULES: list[AlertRule] = [
    AlertRule(
        name="High CPU",
        service_name="*",
        metric="cpu_usage",
        operator=">",
        threshold=0.80,
        severity=AlertSeverity.warning,
    ),
    AlertRule(
        name="Critical CPU",
        service_name="*",
        metric="cpu_usage",
        operator=">",
        threshold=0.95,
        severity=AlertSeverity.critical,
    ),
    AlertRule(
        name="High Memory",
        service_name="*",
        metric="memory_usage",
        operator=">",
        threshold=0.85,
        severity=AlertSeverity.warning,
    ),
    AlertRule(
        name="High Error Rate",
        service_name="*",
        metric="error_rate",
        operator=">",
        threshold=0.05,
        severity=AlertSeverity.warning,
    ),
    AlertRule(
        name="Critical Error Rate",
        service_name="*",
        metric="error_rate",
        operator=">",
        threshold=0.15,
        severity=AlertSeverity.critical,
    ),
    AlertRule(
        name="High Latency (p99)",
        service_name="*",
        metric="latency_p99_ms",
        operator=">",
        threshold=1000.0,
        severity=AlertSeverity.warning,
    ),
    AlertRule(
        name="Very High Latency (p99)",
        service_name="*",
        metric="latency_p99_ms",
        operator=">",
        threshold=3000.0,
        severity=AlertSeverity.critical,
    ),
]

# In-process store (replace with Redis/DB in production)
_active_alerts: dict[str, Alert] = {}
_custom_rules: list[AlertRule] = []


# ──────────────────────────────────────────────────────────────────────────────

def _compare(value: float, operator: str, threshold: float) -> bool:
    ops = {">": value > threshold, "<": value < threshold,
           ">=": value >= threshold, "<=": value <= threshold}
    return ops.get(operator, False)


def evaluate_rules(metrics: ServiceMetrics) -> list[Alert]:
    """Evaluate all rules against a ServiceMetrics snapshot; return fired alerts."""
    all_rules = DEFAULT_RULES + _custom_rules
    fired: list[Alert] = []

    for rule in all_rules:
        if rule.service_name not in ("*", metrics.service_name):
            continue
        if not rule.enabled:
            continue

        value = getattr(metrics, rule.metric, None)
        if value is None:
            continue

        alert_id = f"{metrics.service_name}::{rule.name}"

        if _compare(value, rule.operator, rule.threshold):
            if alert_id not in _active_alerts:
                alert = Alert(
                    id=str(uuid.uuid4()),
                    service_name=metrics.service_name,
                    rule_name=rule.name,
                    severity=rule.severity,
                    status=AlertStatus.firing,
                    message=(
                        f"{rule.name} on {metrics.service_name}: "
                        f"{rule.metric}={value:.3f} {rule.operator} {rule.threshold}"
                    ),
                    value=value,
                    threshold=rule.threshold,
                    fired_at=datetime.utcnow(),
                )
                _active_alerts[alert_id] = alert
                fired.append(alert)
        else:
            # Auto-resolve
            if alert_id in _active_alerts:
                _active_alerts[alert_id].status = AlertStatus.resolved
                _active_alerts[alert_id].resolved_at = datetime.utcnow()
                del _active_alerts[alert_id]

    return fired


def get_active_alerts(service_name: str | None = None) -> list[Alert]:
    alerts = list(_active_alerts.values())
    if service_name:
        alerts = [a for a in alerts if a.service_name == service_name]
    return alerts


def add_rule(rule: AlertRule) -> None:
    _custom_rules.append(rule)


def list_rules() -> list[AlertRule]:
    return DEFAULT_RULES + _custom_rules


def generate_predictive_alert(
    service_name: str,
    metric: str,
    current_rate: float,
    typical_rate: float,
) -> Alert | None:
    """
    AI-style predictive alert: fires when traffic is rising significantly
    faster than baseline (problem statement: 20% faster than typical pattern).
    """
    if current_rate <= 0 or typical_rate <= 0:
        return None
    ratio = current_rate / typical_rate
    if ratio < 1.2:
        return None
    pct = (ratio - 1.0) * 100
    return Alert(
        id=str(uuid.uuid4()),
        service_name=service_name,
        rule_name="Predictive Traffic Spike",
        severity=AlertSeverity.warning if ratio < 1.5 else AlertSeverity.critical,
        status=AlertStatus.firing,
        message=(
            f"Traffic on {service_name} is {pct:.0f}% above typical pattern. "
            "Consider scaling now."
        ),
        value=current_rate,
        threshold=typical_rate * 1.2,
        fired_at=datetime.utcnow(),
        ai_suggested=True,
    )
