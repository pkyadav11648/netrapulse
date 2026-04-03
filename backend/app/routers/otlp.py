"""OTLP ingestion endpoint – receives logs and traces from the OTel Collector."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Request, Response

router = APIRouter()

# Simple in-memory log buffer (last 500 entries per service)
_log_buffer: dict[str, list[dict[str, Any]]] = {}
_MAX_LOGS = 500


@router.post("/v1/logs", status_code=204)
async def ingest_logs(request: Request) -> Response:
    """Accept OTLP logs from the collector and buffer them for AI context."""
    try:
        body = await request.json()
        for resource_log in body.get("resourceLogs", []):
            resource = resource_log.get("resource", {})
            service_name = _extract_service(resource)
            for scope_log in resource_log.get("scopeLogs", []):
                for record in scope_log.get("logRecords", []):
                    entry = {
                        "timestamp": record.get("timeUnixNano"),
                        "severity": record.get("severityText", "INFO"),
                        "body": _extract_body(record.get("body", {})),
                        "service": service_name,
                    }
                    buf = _log_buffer.setdefault(service_name, [])
                    buf.append(entry)
                    if len(buf) > _MAX_LOGS:
                        buf.pop(0)
    except Exception:
        pass
    return Response(status_code=204)


@router.post("/v1/traces", status_code=204)
async def ingest_traces(request: Request) -> Response:
    """Accept OTLP trace spans (currently acknowledged; future: store in Jaeger/Tempo)."""
    return Response(status_code=204)


@router.get("/logs/{service_name}", response_model=list[dict])
async def get_logs(service_name: str, limit: int = 50) -> list[dict[str, Any]]:
    """Retrieve buffered log snippets for a service (used by AI context injection)."""
    logs = _log_buffer.get(service_name, [])
    return logs[-limit:]


def _extract_service(resource: dict[str, Any]) -> str:
    for attr in resource.get("attributes", []):
        if attr.get("key") == "service.name":
            return attr.get("value", {}).get("stringValue", "unknown")
    return "unknown"


def _extract_body(body: dict[str, Any]) -> str:
    return body.get("stringValue", str(body))
