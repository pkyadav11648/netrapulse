import React, { useCallback, useState } from 'react';
import type { HealthCanvas as HC, ServiceNode } from '../../types';

interface Props {
  canvas: HC;
  onSelectService: (name: string) => void;
  selectedService: string | null;
}

function healthColor(score: number): string {
  if (score > 0.8) return '#22c55e';   // green
  if (score > 0.5) return '#f59e0b';   // amber
  return '#ef4444';                     // red
}

function glowStyle(score: number): React.CSSProperties {
  const color = healthColor(score);
  const blur = score > 0.8 ? 0 : score > 0.5 ? 12 : 24;
  return {
    boxShadow: blur > 0 ? `0 0 ${blur}px ${blur / 2}px ${color}88` : 'none',
  };
}

function NodeCard({
  node,
  selected,
  onClick,
}: {
  node: ServiceNode;
  selected: boolean;
  onClick: () => void;
}) {
  const color = healthColor(node.health_score);
  const gs = node.golden_signals;

  return (
    <div
      onClick={onClick}
      style={{
        position: 'absolute',
        left: node.position.x - 80,
        top: node.position.y - 50,
        width: 160,
        padding: '10px 12px',
        background: selected ? '#1e293b' : '#0f172a',
        border: `2px solid ${selected ? '#3b82f6' : color}`,
        borderRadius: 10,
        cursor: 'pointer',
        transition: 'all 0.2s',
        zIndex: selected ? 10 : 1,
        ...glowStyle(node.health_score),
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: color,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            color: '#f1f5f9',
            fontSize: 12,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {node.name}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 8px' }}>
        <Kv label="Lat" value={`${gs.latency.toFixed(0)}ms`} />
        <Kv label="Err" value={`${(gs.errors * 100).toFixed(1)}%`} warn={gs.errors > 0.05} />
        <Kv label="RPS" value={gs.traffic.toFixed(0)} />
        <Kv label="Sat" value={`${(gs.saturation * 100).toFixed(0)}%`} warn={gs.saturation > 0.8} />
      </div>
      {node.friction_points.length > 0 && (
        <div style={{ marginTop: 6 }}>
          {node.friction_points.slice(0, 2).map((fp, i) => (
            <div
              key={i}
              style={{
                fontSize: 10,
                color: '#fbbf24',
                background: '#451a0380',
                borderRadius: 4,
                padding: '1px 4px',
                marginBottom: 2,
              }}
            >
              ⚠ {fp}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Kv({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <span style={{ color: '#64748b', fontSize: 10 }}>{label} </span>
      <span style={{ color: warn ? '#fbbf24' : '#94a3b8', fontSize: 11, fontWeight: 500 }}>
        {value}
      </span>
    </div>
  );
}

function EdgeLine({
  from,
  to,
  nodes,
  edgeType,
}: {
  from: string;
  to: string;
  nodes: ServiceNode[];
  edgeType: string;
}) {
  const src = nodes.find((n) => n.id === from);
  const dst = nodes.find((n) => n.id === to);
  if (!src || !dst) return null;
  const x1 = src.position.x;
  const y1 = src.position.y;
  const x2 = dst.position.x;
  const y2 = dst.position.y;
  const color = edgeType === 'grpc' ? '#a78bfa' : edgeType === 'async' ? '#34d399' : '#475569';
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={1.5}
      strokeDasharray={edgeType === 'async' ? '5,4' : undefined}
      opacity={0.6}
      markerEnd="url(#arrow)"
    />
  );
}

export function HealthCanvas({ canvas, onSelectService, selectedService }: Props) {
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-node]')) return;
      setDragging(true);
      setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    },
    [pan]
  );

  const onMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!dragging) return;
      setPan({ x: e.clientX - startPan.x, y: e.clientY - startPan.y });
    },
    [dragging, startPan]
  );

  const stopDrag = useCallback(() => setDragging(false), []);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#020817',
        overflow: 'hidden',
        cursor: dragging ? 'grabbing' : 'grab',
        borderRadius: 12,
      }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={stopDrag}
      onMouseLeave={stopDrag}
    >
      {/* Legend */}
      <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 20, display: 'flex', gap: 12 }}>
        {[
          { color: '#22c55e', label: 'Healthy' },
          { color: '#f59e0b', label: 'Degraded' },
          { color: '#ef4444', label: 'Critical' },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
            <span style={{ color: '#94a3b8', fontSize: 11 }}>{label}</span>
          </div>
        ))}
        <span style={{ color: '#475569', fontSize: 11 }}>· · async  ── http  ── grpc</span>
      </div>

      <div
        style={{ transform: `translate(${pan.x}px, ${pan.y}px)`, position: 'relative', width: '100%', height: '100%' }}
      >
        {/* SVG edges */}
        <svg
          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        >
          <defs>
            <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 z" fill="#475569" />
            </marker>
          </defs>
          {canvas.edges.map((edge, i) => (
            <EdgeLine
              key={i}
              from={edge.source}
              to={edge.target}
              nodes={canvas.nodes}
              edgeType={edge.type}
            />
          ))}
        </svg>

        {/* Service nodes */}
        {canvas.nodes.map((node) => (
          <div key={node.id} data-node>
            <NodeCard
              node={node}
              selected={selectedService === node.id}
              onClick={() => onSelectService(node.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
