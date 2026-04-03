import type {
  Alert,
  AlertRule,
  AISuggestion,
  HealthCanvas,
  MetricPoint,
  ServiceMetrics,
} from '../types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

// ── Metrics ──────────────────────────────────────────────────────────────────

export const api = {
  listServices: () => get<string[]>('/api/v1/metrics/services'),

  getServiceMetrics: (name: string) =>
    get<ServiceMetrics>(`/api/v1/metrics/services/${name}`),

  getMetricHistory: (name: string, metric: string, minutes = 30) =>
    get<MetricPoint[]>(
      `/api/v1/metrics/services/${name}/history?metric=${metric}&minutes=${minutes}`
    ),

  // ── Services / Health Canvas ────────────────────────────────────────────────

  getHealthCanvas: () => get<HealthCanvas>('/api/v1/services/health-canvas'),

  // ── Alerts ──────────────────────────────────────────────────────────────────

  listAlerts: (serviceName?: string) =>
    get<Alert[]>(
      `/api/v1/alerts/${serviceName ? `?service_name=${serviceName}` : ''}`
    ),

  listRules: () => get<AlertRule[]>('/api/v1/alerts/rules'),

  createRule: (rule: Omit<AlertRule, 'enabled'> & { enabled?: boolean }) =>
    post<{ status: string; rule: string }>('/api/v1/alerts/rules', rule),

  evaluateAlerts: () => post<Alert[]>('/api/v1/alerts/evaluate', {}),

  // ── AI Analyst ──────────────────────────────────────────────────────────────

  analyseService: (serviceName: string) =>
    post<AISuggestion>('/api/v1/ai/analyse', {
      service_name: serviceName,
      include_logs: true,
    }),

  suggestScaling: (serviceName: string) =>
    get<AISuggestion>(`/api/v1/ai/suggest-scaling/${serviceName}`),

  /** Returns an EventSource for streaming metric spike explanations. */
  streamExplanation: (
    _serviceName: string,
    _metric: string,
    _spikeValue: number
  ): EventSource => {
    throw new Error('Use streamExplanationAsync instead');
  },

  /** Async-iterator wrapper for streaming SSE explanations. */
  async *streamExplanationAsync(
    serviceName: string,
    metric: string,
    spikeValue: number
  ): AsyncIterableIterator<string> {
    const res = await fetch(`${BASE_URL}/api/v1/ai/stream-explanation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_name: serviceName,
        metric,
        spike_value: spikeValue,
        spike_time: new Date().toISOString(),
      }),
    });
    if (!res.ok || !res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const token = line.slice(6);
          if (token === '[DONE]') return;
          yield token;
        }
      }
    }
  },
};
