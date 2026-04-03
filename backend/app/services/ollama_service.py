"""
Ollama integration for the local LLM "Analyst" layer.

Sends enriched Context Packets to Llama 3.x (or any Ollama model) and
returns structured AI suggestions for the dashboard.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.config import settings
from app.models.schemas import AISuggestion, ContextPacket, GoldenSignals


_SYSTEM_PROMPT = """You are Aegis Analyst, an expert SRE and software architect embedded in a
microservices observability platform. Your job is to analyse Golden Signals
(Latency, Errors, Traffic, Saturation), recent metric trends and log snippets
for a given service and provide:
1. A short one-sentence summary of the service health.
2. One specific, actionable improvement (code, config, or scaling advice).
3. A brief code or config snippet when relevant.

Respond ONLY with valid JSON matching this schema:
{
  "summary": "<one sentence>",
  "suggestion": "<actionable recommendation>",
  "code_snippet": "<optional code/config block or null>",
  "config_patch": "<optional yaml/toml patch or null>",
  "confidence": <float 0-1>
}"""


def _build_user_prompt(packet: ContextPacket) -> str:
    gs = packet.golden_signals
    lines: list[str] = [
        f"Service: {packet.service_name}",
        "",
        "## Golden Signals",
        f"- Latency (p99): {gs.latency:.1f} ms",
        f"- Error Rate:    {gs.errors * 100:.2f}%",
        f"- Traffic:       {gs.traffic:.1f} req/s",
        f"- Saturation:    {gs.saturation * 100:.1f}%",
        "",
    ]

    if packet.active_alerts:
        lines.append("## Active Alerts")
        for alert in packet.active_alerts[:5]:
            lines.append(f"- [{alert.severity.upper()}] {alert.message}")
        lines.append("")

    if packet.log_snippets:
        lines.append("## Recent Log Snippets (last 5 min)")
        for log in packet.log_snippets[:10]:
            lines.append(f"  {log}")
        lines.append("")

    if packet.recent_metrics:
        trend_vals = [p.value for p in packet.recent_metrics[-10:]]
        trend_dir = "rising" if trend_vals[-1] > trend_vals[0] else "falling"
        avg = sum(trend_vals) / len(trend_vals)
        lines.append(f"## Metric Trend ({len(trend_vals)} samples): {trend_dir}, avg={avg:.3f}")
        lines.append("")

    if packet.readme_excerpt:
        lines.append("## Service README Excerpt")
        lines.append(packet.readme_excerpt[:500])
        lines.append("")

    lines.append("Provide your analysis as JSON.")
    return "\n".join(lines)


async def analyse_service(packet: ContextPacket) -> AISuggestion:
    """Send a Context Packet to Ollama and parse the structured response."""
    user_prompt = _build_user_prompt(packet)
    payload = {
        "model": settings.ollama_model,
        "messages": [
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.3, "top_p": 0.9},
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{settings.ollama_url}/api/chat",
                json=payload,
            )
            resp.raise_for_status()
            raw = resp.json()
            content = raw["message"]["content"]
            data: dict[str, Any] = json.loads(content)
    except Exception as exc:
        # Fallback suggestion when Ollama is unavailable
        data = _fallback_suggestion(packet, str(exc))

    return AISuggestion(
        service_name=packet.service_name,
        summary=data.get("summary", "Unable to reach local LLM."),
        suggestion=data.get("suggestion", "Ensure Ollama is running and the model is pulled."),
        code_snippet=data.get("code_snippet"),
        config_patch=data.get("config_patch"),
        confidence=float(data.get("confidence", 0.0)),
    )


async def stream_explanation(
    service_name: str,
    metric: str,
    spike_value: float,
) -> AsyncIterator[str]:
    """Stream a one-sentence explanation for a metric spike."""
    prompt = (
        f"In one sentence, explain why {service_name}'s {metric} metric "
        f"might have spiked to {spike_value:.2f}. Be direct and technical."
    )
    payload = {
        "model": settings.ollama_model,
        "prompt": prompt,
        "stream": True,
        "options": {"temperature": 0.2},
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            async with client.stream(
                "POST",
                f"{settings.ollama_url}/api/generate",
                json=payload,
            ) as resp:
                async for line in resp.aiter_lines():
                    if line:
                        chunk = json.loads(line)
                        token = chunk.get("response", "")
                        if token:
                            yield token
                        if chunk.get("done"):
                            return
    except Exception:
        yield (
            f"Unable to reach local LLM. Possible cause: {service_name} "
            f"experienced an unexpected load increase affecting {metric}."
        )


def _fallback_suggestion(packet: ContextPacket, error: str) -> dict[str, Any]:
    gs = packet.golden_signals
    suggestions = []
    if gs.errors > 0.05:
        suggestions.append("Investigate 5xx error logs; circuit-break upstream dependencies.")
    if gs.latency > 500:
        suggestions.append("Enable response caching or add a read replica.")
    if gs.saturation > 0.8:
        suggestions.append("Scale horizontally or increase resource limits.")
    if gs.traffic > 1000:
        suggestions.append("Consider rate-limiting at the API gateway.")
    suggestion = suggestions[0] if suggestions else "System appears healthy."
    return {
        "summary": f"LLM unavailable ({error[:60]}). Rule-based analysis applied.",
        "suggestion": suggestion,
        "code_snippet": None,
        "config_patch": None,
        "confidence": 0.4,
    }
