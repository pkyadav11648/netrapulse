import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { Alert, HealthCanvas, ServiceMetrics } from '../types';

// ── useHealthCanvas ──────────────────────────────────────────────────────────

export function useHealthCanvas(refreshMs = 5000) {
  const [canvas, setCanvas] = useState<HealthCanvas | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const data = await api.getHealthCanvas();
      setCanvas(data);
      setError(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, refreshMs);
    return () => clearInterval(id);
  }, [fetchData, refreshMs]);

  return { canvas, loading, error, refresh: fetchData };
}

// ── useServiceMetrics ────────────────────────────────────────────────────────

export function useServiceMetrics(serviceName: string, refreshMs = 3000) {
  const [metrics, setMetrics] = useState<ServiceMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetch = async () => {
      try {
        const data = await api.getServiceMetrics(serviceName);
        if (!cancelled) setMetrics(data);
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetch();
    const id = setInterval(fetch, refreshMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [serviceName, refreshMs]);

  return { metrics, loading };
}

// ── useAlerts ────────────────────────────────────────────────────────────────

export function useAlerts(refreshMs = 5000) {
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    const fetch = async () => {
      try {
        const data = await api.listAlerts();
        setAlerts(data);
      } catch {
        /* ignore */
      }
    };
    fetch();
    const id = setInterval(fetch, refreshMs);
    return () => clearInterval(id);
  }, [refreshMs]);

  return { alerts };
}

// ── useStreamExplanation ──────────────────────────────────────────────────────

export function useStreamExplanation() {
  const [text, setText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const explain = useCallback(
    async (serviceName: string, metric: string, spikeValue: number) => {
      if (abortRef.current) abortRef.current.abort();
      abortRef.current = new AbortController();
      setText('');
      setStreaming(true);
      try {
        for await (const token of api.streamExplanationAsync(
          serviceName,
          metric,
          spikeValue
        )) {
          setText((prev) => prev + token);
        }
      } finally {
        setStreaming(false);
      }
    },
    []
  );

  return { text, streaming, explain };
}
