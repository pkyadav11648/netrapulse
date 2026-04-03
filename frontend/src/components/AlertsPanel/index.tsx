import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { Alert, AlertSeverity } from '../../types';

function severityColor(s: AlertSeverity) {
  return s === 'critical' ? '#ef4444' : s === 'warning' ? '#f59e0b' : '#3b82f6';
}

function severityBg(s: AlertSeverity) {
  return s === 'critical' ? '#450a0a' : s === 'warning' ? '#451a03' : '#172554';
}

function timeSince(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

function AlertRow({ alert }: { alert: Alert }) {
  const color = severityColor(alert.severity);
  const bg = severityBg(alert.severity);
  return (
    <div
      style={{
        background: bg,
        border: `1px solid ${color}44`,
        borderLeft: `3px solid ${color}`,
        borderRadius: 8,
        padding: '10px 12px',
        marginBottom: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span
            style={{
              background: color,
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 4,
              textTransform: 'uppercase',
            }}
          >
            {alert.severity}
          </span>
          {alert.ai_suggested && (
            <span
              style={{
                background: '#4f46e5',
                color: '#fff',
                fontSize: 10,
                fontWeight: 600,
                padding: '1px 6px',
                borderRadius: 4,
              }}
            >
              AI
            </span>
          )}
          <span style={{ color: '#cbd5e1', fontSize: 12, fontWeight: 600 }}>
            {alert.rule_name}
          </span>
        </div>
        <span style={{ color: '#475569', fontSize: 11 }}>{timeSince(alert.fired_at)}</span>
      </div>
      <div style={{ color: '#94a3b8', fontSize: 12, marginTop: 4 }}>{alert.message}</div>
      <div style={{ color: '#64748b', fontSize: 11, marginTop: 2 }}>
        Service: <span style={{ color: '#94a3b8' }}>{alert.service_name}</span>
        {' '}· Value: <span style={{ color }}>{alert.value.toFixed(3)}</span>
        {' '}· Threshold: {alert.threshold}
      </div>
    </div>
  );
}

export function AlertsPanel() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | AlertSeverity>('all');

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api.listAlerts();
        setAlerts(data);
      } catch { /* ignore */ }
      finally { setLoading(false); }
    };
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  const filtered = filter === 'all' ? alerts : alerts.filter((a) => a.severity === filter);
  const counts = {
    critical: alerts.filter((a) => a.severity === 'critical').length,
    warning: alerts.filter((a) => a.severity === 'warning').length,
    info: alerts.filter((a) => a.severity === 'info').length,
  };

  return (
    <div>
      {/* Summary row */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {(['all', 'critical', 'warning', 'info'] as const).map((f) => {
          const count = f === 'all' ? alerts.length : counts[f];
          const color = f === 'all' ? '#94a3b8' : severityColor(f);
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                background: filter === f ? `${color}22` : 'transparent',
                border: `1px solid ${filter === f ? color : '#1e293b'}`,
                borderRadius: 6,
                padding: '4px 10px',
                color: filter === f ? color : '#64748b',
                fontSize: 12,
                cursor: 'pointer',
                fontWeight: filter === f ? 600 : 400,
              }}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)} ({count})
            </button>
          );
        })}
      </div>

      {loading && <div style={{ color: '#64748b', fontSize: 13 }}>Loading alerts…</div>}

      {!loading && filtered.length === 0 && (
        <div
          style={{
            textAlign: 'center',
            padding: '32px 0',
            color: '#475569',
            fontSize: 13,
          }}
        >
          ✅ No {filter !== 'all' ? filter : ''} alerts firing
        </div>
      )}

      {filtered.map((alert) => (
        <AlertRow key={alert.id} alert={alert} />
      ))}
    </div>
  );
}
