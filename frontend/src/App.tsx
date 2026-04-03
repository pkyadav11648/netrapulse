import { useCallback, useState } from 'react';
import { AIAnalyst } from './components/AIAnalyst';
import { AlertsPanel } from './components/AlertsPanel';
import { HealthCanvas } from './components/HealthCanvas';
import { MetricsPanel } from './components/MetricsPanel';
import { Sidebar } from './components/Sidebar';
import { useAlerts, useHealthCanvas } from './hooks/useMetrics';
import type { AISuggestion } from './types';

function Panel({
  title,
  children,
  noPad = false,
}: {
  title: string;
  children: React.ReactNode;
  noPad?: boolean;
}) {
  return (
    <div
      style={{
        background: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 12,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid #1e293b',
          color: '#94a3b8',
          fontSize: 12,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: 1,
          flexShrink: 0,
        }}
      >
        {title}
      </div>
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: noPad ? 0 : '12px 14px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function ApplyModal({
  suggestion,
  onClose,
}: {
  suggestion: AISuggestion;
  onClose: () => void;
}) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#00000088',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 16,
          padding: 24,
          maxWidth: 520,
          width: '90%',
        }}
      >
        <h3 style={{ color: '#f1f5f9', margin: '0 0 12px', fontSize: 16 }}>
          Apply Improvement – {suggestion.service_name}
        </h3>
        <p style={{ color: '#94a3b8', fontSize: 13, marginBottom: 16 }}>
          The local AI recommends the following change. Choose an action:
        </p>
        <div style={{ background: '#020817', borderRadius: 8, padding: '10px 12px', marginBottom: 16 }}>
          <p style={{ color: '#cbd5e1', fontSize: 13, margin: 0 }}>{suggestion.suggestion}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            style={{
              flex: 1,
              padding: '10px',
              background: '#1e293b',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#94a3b8',
              cursor: 'pointer',
              fontSize: 13,
            }}
            onClick={() => {
              alert('Git PR generation requires backend git integration. See docs.');
              onClose();
            }}
          >
            🔀 Generate Git PR
          </button>
          <button
            style={{
              flex: 1,
              padding: '10px',
              background: '#1e293b',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#94a3b8',
              cursor: 'pointer',
              fontSize: 13,
            }}
            onClick={() => {
              alert('Kubernetes ConfigMap update requires cluster access. See docs.');
              onClose();
            }}
          >
            ☸️ Update ConfigMap
          </button>
          <button
            onClick={onClose}
            style={{
              padding: '10px 16px',
              background: 'transparent',
              border: '1px solid #334155',
              borderRadius: 8,
              color: '#64748b',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState('canvas');
  const [selectedService, setSelectedService] = useState<string>('api-gateway');
  const [applyTarget, setApplyTarget] = useState<AISuggestion | null>(null);

  const { canvas, loading: canvasLoading } = useHealthCanvas();
  const { alerts } = useAlerts();

  const handleSpikeDetected = useCallback(
    (_metric: string, _value: number) => {
      // Future: auto-switch to AI view and trigger stream explanation
    },
    []
  );

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        background: '#020817',
        fontFamily: "'Inter', system-ui, sans-serif",
        color: '#f1f5f9',
        overflow: 'hidden',
      }}
    >
      <Sidebar
        selectedView={view}
        onSelectView={setView}
        alertCount={alerts.filter((a) => a.status === 'firing').length}
      />

      {/* Main content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Top bar */}
        <div
          style={{
            height: 52,
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            padding: '0 20px',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <div style={{ color: '#94a3b8', fontSize: 13 }}>
            Selected:{' '}
            <span style={{ color: '#3b82f6', fontWeight: 600 }}>{selectedService}</span>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            {alerts.filter((a) => a.severity === 'critical' && a.status === 'firing').length > 0 && (
              <span
                style={{
                  background: '#450a0a',
                  border: '1px solid #ef4444',
                  color: '#ef4444',
                  fontSize: 11,
                  padding: '3px 10px',
                  borderRadius: 20,
                  fontWeight: 600,
                }}
              >
                🔴 {alerts.filter((a) => a.severity === 'critical').length} CRITICAL
              </span>
            )}
            <span
              style={{
                background: '#052e16',
                border: '1px solid #166534',
                color: '#22c55e',
                fontSize: 11,
                padding: '3px 10px',
                borderRadius: 20,
              }}
            >
              🔒 Local AI Active
            </span>
          </div>
        </div>

        {/* Dashboard grid */}
        <div style={{ flex: 1, padding: 16, overflow: 'hidden' }}>
          {view === 'canvas' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 320px',
                gridTemplateRows: '1fr',
                gap: 12,
                height: '100%',
              }}
            >
              <Panel title="🗺️ Health Canvas – Service Topology" noPad>
                {canvasLoading ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b' }}>
                    Loading service topology…
                  </div>
                ) : canvas ? (
                  <HealthCanvas
                    canvas={canvas}
                    selectedService={selectedService}
                    onSelectService={setSelectedService}
                  />
                ) : null}
              </Panel>

              <Panel title="🤖 AI Analyst">
                <AIAnalyst
                  serviceName={selectedService}
                  autoTrigger={false}
                  onApplyImprovement={setApplyTarget}
                />
              </Panel>
            </div>
          )}

          {view === 'metrics' && (
            <div style={{ height: '100%', overflow: 'auto' }}>
              <Panel title={`📊 Metrics – ${selectedService}`}>
                <MetricsPanel
                  serviceName={selectedService}
                  onSpikeDetected={handleSpikeDetected}
                />
              </Panel>
            </div>
          )}

          {view === 'ai' && (
            <div style={{ maxWidth: 720, height: '100%', overflow: 'auto' }}>
              <Panel title="🤖 AI Analyst – Golden Signals Analysis">
                <AIAnalyst
                  serviceName={selectedService}
                  autoTrigger={true}
                  onApplyImprovement={setApplyTarget}
                />
              </Panel>
            </div>
          )}

          {view === 'alerts' && (
            <div style={{ height: '100%', overflow: 'auto' }}>
              <Panel title="🔔 Alerts – Threshold & Predictive Rules">
                <AlertsPanel />
              </Panel>
            </div>
          )}
        </div>
      </div>

      {applyTarget && (
        <ApplyModal suggestion={applyTarget} onClose={() => setApplyTarget(null)} />
      )}
    </div>
  );
}
