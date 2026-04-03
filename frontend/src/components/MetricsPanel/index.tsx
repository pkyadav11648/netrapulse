import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../api/client';
import type { MetricPoint, ServiceMetrics } from '../../types';

interface Props {
  serviceName: string;
  onSpikeDetected?: (metric: string, value: number) => void;
}

const METRICS = [
  { key: 'cpu_usage', label: 'CPU Usage', unit: '%', color: '#3b82f6', scale: 100 },
  { key: 'memory_usage', label: 'Memory Usage', unit: '%', color: '#8b5cf6', scale: 100 },
  { key: 'error_rate', label: 'Error Rate', unit: '%', color: '#ef4444', scale: 100 },
  { key: 'request_rate', label: 'Request Rate', unit: 'rps', color: '#10b981', scale: 1 },
];

function GaugeBar({ value, max = 1, color }: { value: number; max?: number; color: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div style={{ background: '#1e293b', borderRadius: 4, height: 6, overflow: 'hidden' }}>
      <div
        style={{
          width: `${pct}%`,
          height: '100%',
          background: pct > 80 ? '#ef4444' : pct > 60 ? '#f59e0b' : color,
          borderRadius: 4,
          transition: 'width 0.4s',
        }}
      />
    </div>
  );
}

function formatTime(ts: string) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function MetricChart({
  serviceName,
  metricKey,
  label,
  unit,
  color,
  scale,
  onSpike,
}: {
  serviceName: string;
  metricKey: string;
  label: string;
  unit: string;
  color: string;
  scale: number;
  onSpike?: (value: number) => void;
}) {
  const [history, setHistory] = useState<{ time: string; value: number }[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const pts: MetricPoint[] = await api.getMetricHistory(serviceName, metricKey, 30);
        if (cancelled) return;
        const mapped = pts.map((p) => ({
          time: formatTime(p.timestamp),
          value: parseFloat((p.value * scale).toFixed(2)),
        }));
        setHistory(mapped);
        // Detect spike: last value > 1.5× average
        if (mapped.length > 5) {
          const avg = mapped.reduce((a, b) => a + b.value, 0) / mapped.length;
          const last = mapped[mapped.length - 1].value;
          if (last > avg * 1.5 && onSpike) onSpike(last / scale);
        }
      } catch {
        /* ignore */
      }
    };
    load();
    const id = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [serviceName, metricKey, scale, onSpike]);

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>{label}</div>
      <ResponsiveContainer width="100%" height={80}>
        <AreaChart data={history}>
          <defs>
            <linearGradient id={`grad-${metricKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis dataKey="time" hide />
          <YAxis
            width={30}
            tick={{ fill: '#64748b', fontSize: 10 }}
            tickFormatter={(v) => `${v}${unit}`}
          />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 6 }}
            labelStyle={{ color: '#64748b', fontSize: 10 }}
            itemStyle={{ color: color }}
            formatter={(v) => [`${v as number}${unit}`, label]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#grad-${metricKey})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatCard({
  label,
  value,
  unit,
  pct,
  color,
}: {
  label: string;
  value: string;
  unit: string;
  pct: number;
  color: string;
}) {
  return (
    <div
      style={{
        background: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 8,
        padding: '10px 12px',
      }}
    >
      <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4 }}>{label}</div>
      <div style={{ color: '#f1f5f9', fontSize: 18, fontWeight: 700, marginBottom: 4 }}>
        {value}
        <span style={{ fontSize: 11, color: '#64748b', marginLeft: 2 }}>{unit}</span>
      </div>
      <GaugeBar value={pct} max={100} color={color} />
    </div>
  );
}

export function MetricsPanel({ serviceName, onSpikeDetected }: Props) {
  const [metrics, setMetrics] = useState<ServiceMetrics | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const m = await api.getServiceMetrics(serviceName);
        if (!cancelled) setMetrics(m);
      } catch { /* ignore */ }
    };
    load();
    const id = setInterval(load, 3000);
    return () => { cancelled = true; clearInterval(id); };
  }, [serviceName]);

  if (!metrics) {
    return <div style={{ color: '#64748b', padding: 16 }}>Loading metrics…</div>;
  }

  return (
    <div style={{ padding: '0 4px' }}>
      {/* Header stats */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
        <StatCard
          label="CPU"
          value={(metrics.cpu_usage * 100).toFixed(1)}
          unit="%"
          pct={metrics.cpu_usage * 100}
          color="#3b82f6"
        />
        <StatCard
          label="Memory"
          value={(metrics.memory_usage * 100).toFixed(1)}
          unit="%"
          pct={metrics.memory_usage * 100}
          color="#8b5cf6"
        />
        <StatCard
          label="Latency p99"
          value={metrics.latency_p99_ms.toFixed(0)}
          unit="ms"
          pct={Math.min((metrics.latency_p99_ms / 2000) * 100, 100)}
          color="#f59e0b"
        />
        <StatCard
          label="Error Rate"
          value={(metrics.error_rate * 100).toFixed(2)}
          unit="%"
          pct={metrics.error_rate * 100 * 4}
          color="#ef4444"
        />
      </div>

      {/* Network row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
        <StatCard
          label="Ingress"
          value={(metrics.ingress_bps / 1024).toFixed(0)}
          unit="KB/s"
          pct={Math.min((metrics.ingress_bps / 1e6) * 100, 100)}
          color="#10b981"
        />
        <StatCard
          label="Egress"
          value={(metrics.egress_bps / 1024).toFixed(0)}
          unit="KB/s"
          pct={Math.min((metrics.egress_bps / 1e6) * 100, 100)}
          color="#06b6d4"
        />
      </div>

      <div style={{ color: '#475569', fontSize: 11, marginBottom: 12 }}>Historical Trends (30 min)</div>

      {METRICS.map((m) => (
        <MetricChart
          key={m.key}
          serviceName={serviceName}
          metricKey={m.key}
          label={m.label}
          unit={m.unit}
          color={m.color}
          scale={m.scale}
          onSpike={
            onSpikeDetected ? (val) => onSpikeDetected(m.key, val) : undefined
          }
        />
      ))}
    </div>
  );
}
