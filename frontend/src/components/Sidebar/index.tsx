interface Props {
  selectedView: string;
  onSelectView: (v: string) => void;
  alertCount: number;
}

const NAV_ITEMS = [
  { id: 'canvas', icon: '🗺️', label: 'Health Canvas' },
  { id: 'metrics', icon: '📊', label: 'Metrics' },
  { id: 'ai', icon: '🤖', label: 'AI Analyst' },
  { id: 'alerts', icon: '🔔', label: 'Alerts' },
];

export function Sidebar({ selectedView, onSelectView, alertCount }: Props) {
  return (
    <div
      style={{
        width: 200,
        background: '#0a0f1e',
        borderRight: '1px solid #1e293b',
        display: 'flex',
        flexDirection: 'column',
        padding: '0 8px',
        flexShrink: 0,
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: '20px 12px 16px',
          borderBottom: '1px solid #1e293b',
          marginBottom: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
            }}
          >
            ⚡
          </div>
          <div>
            <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: 14 }}>Aegis</div>
            <div style={{ color: '#475569', fontSize: 10 }}>NetraPulse v1.0</div>
          </div>
        </div>
      </div>

      {/* Nav items */}
      {NAV_ITEMS.map((item) => {
        const active = selectedView === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onSelectView(item.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 12px',
              marginBottom: 2,
              background: active ? '#1e293b' : 'transparent',
              border: 'none',
              borderRadius: 8,
              cursor: 'pointer',
              color: active ? '#f1f5f9' : '#64748b',
              fontSize: 13,
              fontWeight: active ? 600 : 400,
              textAlign: 'left',
              width: '100%',
              position: 'relative',
            }}
          >
            <span style={{ fontSize: 16 }}>{item.icon}</span>
            {item.label}
            {item.id === 'alerts' && alertCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  right: 10,
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '1px 5px',
                  borderRadius: 10,
                  minWidth: 18,
                  textAlign: 'center',
                }}
              >
                {alertCount}
              </span>
            )}
          </button>
        );
      })}

      {/* Bottom: privacy badge */}
      <div style={{ marginTop: 'auto', padding: '12px', borderTop: '1px solid #1e293b' }}>
        <div
          style={{
            background: '#052e16',
            border: '1px solid #166534',
            borderRadius: 8,
            padding: '8px 10px',
          }}
        >
          <div style={{ color: '#22c55e', fontSize: 11, fontWeight: 600, marginBottom: 2 }}>
            🔒 Local-First
          </div>
          <div style={{ color: '#166534', fontSize: 10, lineHeight: 1.4 }}>
            All telemetry and AI analysis stays on your infrastructure. Zero data egress.
          </div>
        </div>
      </div>
    </div>
  );
}
