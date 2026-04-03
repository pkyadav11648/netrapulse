# Project Aegis – NetraPulse Observability Platform

> **Local-First AI-Powered Microservices Monitoring & Auto-Remediation**

Project Aegis is a **"Decision-First"** observability platform that combines traditional telemetry with a **local LLM analyst** — so your data never leaves your infrastructure.

---

## ✨ Key Features

| Feature | Details |
|---|---|
| 🗺️ **Health Canvas** | Spatial service-topology map with glowing heatmaps for friction points |
| 📊 **Golden Signals** | Latency · Errors · Traffic · Saturation per service, real-time |
| 🤖 **AI Analyst** | Local Llama 3.2 (via Ollama) analyses context packets and streams actionable suggestions |
| 🔔 **Dual Alerting** | Threshold rules + predictive anomaly detection ("traffic 20% above typical") |
| 🔒 **Local-First Privacy** | Zero data egress — all AI runs on your hardware |
| ☸️ **Apply Improvement** | One-click Git PR / Kubernetes ConfigMap generation from AI suggestions |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Project Aegis Stack                          │
│                                                                     │
│  Your Services  ──OTLP──▶  OTel Collector  ──▶  VictoriaMetrics   │
│                     │                                ▲              │
│                     │ traces/logs                    │ query        │
│                     ▼                                │              │
│             FastAPI Backend  ◀───────────────────────┘              │
│              │    │    │                                             │
│          Metrics  AI  Alerts                                        │
│                   │                                                  │
│              Ollama (local LLM)  ◀──  ChromaDB (vector context)    │
│                   │                                                  │
│              React Dashboard  (Health Canvas · Metrics · Alerts)   │
└─────────────────────────────────────────────────────────────────────┘
```

### Components

| Component | Technology | Purpose |
|---|---|---|
| **Data Collection** | OpenTelemetry Collector 0.96 | OTLP receiver for metrics, traces, logs; host metrics scraper |
| **Time-Series Store** | VictoriaMetrics | High-performance metrics storage (30-day retention) |
| **Backend API** | Python FastAPI | Metrics proxy, AI orchestration, alert engine, OTLP ingestion |
| **Local LLM** | Ollama + Llama 3.2 | Privacy-preserving AI analysis — runs 100% locally |
| **Vector Store** | ChromaDB | Stores docs & past logs for LLM context injection |
| **Dashboard** | React + Vite + Recharts | Health Canvas, metrics charts, AI panel, alerts |

---

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- ≥ 8 GB RAM (16 GB recommended with GPU)
- (Optional) NVIDIA GPU for faster LLM inference

### 1. Clone & Start

```bash
git clone https://github.com/pkyadav11648/netrapulse.git
cd netrapulse
docker compose up -d
```

### 2. Pull the LLM model

```bash
docker exec -it aegis-ollama ollama pull llama3.2
```

### 3. Open the Dashboard

```
http://localhost:3000
```

### 4. Instrument your services

Point your OpenTelemetry SDK to:

```
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317  # gRPC
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318  # HTTP
```

---

## 🖥️ Dashboard Views

### 🗺️ Health Canvas
Interactive spatial map of all discovered services. Nodes glow red/amber when friction points are detected. Click a node to select it and trigger AI analysis.

### 📊 Metrics Panel
Real-time gauges and 30-minute trend charts for:
- CPU usage (per service)
- Memory usage
- Request rate (RPS)
- Error rate
- p99 latency
- Ingress/egress throughput

### 🤖 AI Analyst
Click **"Analyse with AI"** to send a **Context Packet** to your local Llama model:
- Last 5 minutes of Golden Signals
- Active alert summaries
- Metric trend direction
- Optional service README excerpt

The LLM returns:
- A one-sentence health summary
- A specific actionable recommendation
- Optional code snippet or config patch
- A confidence score

**Spike explanations** stream token-by-token when a metric spike is detected.

### 🔔 Alerts
Firing alerts from:
- **Threshold rules**: CPU > 80%, Error Rate > 5%, Latency p99 > 1000ms, etc.
- **AI-predictive rules**: Traffic rising > 20% faster than typical baseline

---

## 🔒 Local-First Privacy

All telemetry data and AI analysis is processed entirely within your infrastructure:

```
✅ No data sent to Datadog, Grafana Cloud, or any SaaS
✅ Ollama runs the LLM on your CPU/GPU
✅ ChromaDB stores vectors locally
✅ VictoriaMetrics stores metrics locally
```

This is the key competitive advantage over cloud-based observability tools.

---

## ⚙️ Configuration

Copy the example env file and customise:

```bash
# For Docker Compose (repo root)
cp .env.example .env

# For native local dev (backend reads backend/.env automatically)
cp .env.example backend/.env
```

| Variable | Docker default | Local default | Description |
|---|---|---|---|
| `OLLAMA_MODEL` | `llama3.2` | `llama3.2` | Any model available in your Ollama installation |
| `OLLAMA_URL` | `http://ollama:11434` | `http://localhost:11434` | Ollama server URL |
| `VICTORIAMETRICS_URL` | `http://victoriametrics:8428` | `http://localhost:8428` | VictoriaMetrics base URL |
| `CHROMADB_HOST` | `chromadb` | `localhost` | ChromaDB hostname |
| `CHROMADB_PORT` | `8000` | `8001` | ChromaDB port (host-mapped to 8001 in Docker) |
| `LOG_LEVEL` | `info` | `debug` | Backend log verbosity (`debug`/`info`/`warning`/`error`) |
| `CORS_ORIGINS` | `http://localhost:3000,...` | `http://localhost:3000,http://localhost:5173` | Comma-separated allowed CORS origins |
| `VITE_API_URL` | `http://localhost:8080` | `http://localhost:8080` | Backend URL used by the React dashboard |

---

## 🖥️ Running Locally (without Docker)

You can run every component natively — useful for rapid iteration or when Docker is unavailable.

### 1. Start infrastructure with Docker Compose (infra only)

The override file exposes all ports on localhost, so the native processes can reach them:

```bash
docker compose up -d victoriametrics chromadb ollama
```

Then pull the LLM model once:

```bash
docker exec -it aegis-ollama ollama pull llama3.2
```

### 2. Backend

```bash
cd backend

# Create a local .env pointing at localhost services
cp ../.env.example .env
# (defaults in .env.example already use localhost URLs)

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8080
```

### 3. Frontend

```bash
cd frontend

# Optional: create a local .env.local to override the API URL
echo "VITE_API_URL=http://localhost:8080" > .env.local

npm install
npm run dev        # Vite dev-server on http://localhost:5173 with HMR
```

### 4. Run tests

```bash
cd backend
pytest tests/ -v
```

### Local dev with Docker Compose hot-reload

If you prefer everything in Docker but with live-reloading, the supplied
`docker-compose.override.yml` is picked up automatically:

```bash
docker compose up   # backend uses --reload; frontend uses Vite HMR on :5173
```

---

## 📁 Project Structure

```
netrapulse/
├── docker-compose.yml          # Full-stack deployment
├── collector/
│   └── otel-config.yaml        # OTel Collector pipeline config
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI app entry point
│   │   ├── config.py           # Settings (env-driven)
│   │   ├── models/schemas.py   # Pydantic models
│   │   ├── routers/
│   │   │   ├── metrics.py      # Metrics API + VictoriaMetrics queries
│   │   │   ├── ai.py           # AI analysis + streaming endpoints
│   │   │   ├── alerts.py       # Alert management
│   │   │   ├── services.py     # Health Canvas topology
│   │   │   └── otlp.py         # OTLP log/trace ingestion
│   │   └── services/
│   │       ├── metrics_store.py    # VM client + synthetic demo data
│   │       ├── ollama_service.py   # Context packet builder + LLM caller
│   │       └── alert_engine.py    # Threshold + predictive rule engine
│   ├── tests/test_api.py       # 16 integration/unit tests
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.tsx              # Main layout + routing
    │   ├── api/client.ts        # Typed API client
    │   ├── hooks/useMetrics.ts  # React hooks for polling & streaming
    │   ├── types/index.ts       # Shared TypeScript types
    │   └── components/
    │       ├── HealthCanvas/    # Service topology map
    │       ├── MetricsPanel/    # Charts + gauge bars
    │       ├── AIAnalyst/       # LLM suggestion UI + streaming
    │       ├── AlertsPanel/     # Alert feed with filtering
    │       └── Sidebar/         # Navigation + privacy badge
    ├── vite.config.ts
    └── package.json
```

---

## 🗺️ Roadmap

- [ ] ChromaDB context injection (README embeddings, past incident correlation)
- [ ] Kubernetes operator for zero-config service discovery
- [ ] Git PR generation from AI improvement suggestions
- [ ] Jaeger/Tempo integration for distributed tracing
- [ ] Multi-tenant namespace support
- [ ] Slack/PagerDuty alert routing

---

## 📄 License

MIT