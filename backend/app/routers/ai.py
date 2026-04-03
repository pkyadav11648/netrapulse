"""AI Analyst router – LLM-powered service analysis and streaming explanations."""

from __future__ import annotations

from datetime import datetime, timedelta

from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.models.schemas import (
    AIAnalysisRequest,
    AISuggestion,
    ContextPacket,
    StreamExplanationRequest,
)
from app.services.alert_engine import get_active_alerts
from app.services.metrics_store import get_service_metrics, query_range
from app.services.ollama_service import analyse_service, stream_explanation

router = APIRouter()


@router.post("/analyse", response_model=AISuggestion)
async def analyse(request: AIAnalysisRequest) -> AISuggestion:
    """
    Build a Context Packet for the given service and request an AI analysis
    from the local LLM (Ollama).  Returns a structured AISuggestion.
    """
    metrics = await get_service_metrics(request.service_name)
    alerts = get_active_alerts(request.service_name)

    # Fetch a short CPU trend for context
    end = datetime.utcnow()
    start = end - timedelta(minutes=5)
    recent = await query_range(
        f'rate(container_cpu_usage_seconds_total{{service="{request.service_name}"}}[5m])',
        start,
        end,
        "30s",
    )

    from app.models.schemas import GoldenSignals

    gs = GoldenSignals(
        latency=metrics.latency_p99_ms,
        errors=metrics.error_rate,
        traffic=metrics.request_rate,
        saturation=max(metrics.cpu_usage, metrics.memory_usage),
    )

    packet = ContextPacket(
        service_name=request.service_name,
        golden_signals=gs,
        recent_metrics=recent,
        active_alerts=alerts,
        log_snippets=[],
        readme_excerpt="",
    )

    return await analyse_service(packet)


@router.post("/stream-explanation")
async def stream_metric_explanation(request: StreamExplanationRequest) -> StreamingResponse:
    """
    Stream a one-sentence LLM explanation for a metric spike.
    Returns Server-Sent Events (text/event-stream).
    """

    async def event_generator():
        async for token in stream_explanation(
            request.service_name,
            request.metric,
            request.spike_value,
        ):
            yield f"data: {token}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/suggest-scaling/{service_name}", response_model=AISuggestion)
async def suggest_scaling(service_name: str) -> AISuggestion:
    """Quick AI scaling recommendation based on current saturation."""
    metrics = await get_service_metrics(service_name)
    from app.models.schemas import GoldenSignals

    gs = GoldenSignals(
        latency=metrics.latency_p99_ms,
        errors=metrics.error_rate,
        traffic=metrics.request_rate,
        saturation=max(metrics.cpu_usage, metrics.memory_usage),
    )
    packet = ContextPacket(
        service_name=service_name,
        golden_signals=gs,
        log_snippets=[
            f"cpu_usage={metrics.cpu_usage:.1%}",
            f"memory_usage={metrics.memory_usage:.1%}",
            f"request_rate={metrics.request_rate:.1f} rps",
        ],
    )
    return await analyse_service(packet)
