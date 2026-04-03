// Shared TypeScript types for the Aegis dashboard

export interface GoldenSignals {
  latency: number;   // p99 ms
  errors: number;    // 0–1
  traffic: number;   // req/s
  saturation: number; // 0–1
}

export interface ServiceMetrics {
  service_name: string;
  latency_p50_ms: number;
  latency_p95_ms: number;
  latency_p99_ms: number;
  error_rate: number;
  request_rate: number;
  cpu_usage: number;
  memory_usage: number;
  disk_read_bps: number;
  disk_write_bps: number;
  ingress_bps: number;
  egress_bps: number;
  health_score: number;
  updated_at: string;
}

export interface MetricPoint {
  timestamp: string;
  value: number;
}

export interface ServiceNode {
  id: string;
  name: string;
  namespace: string;
  health_score: number;
  golden_signals: GoldenSignals;
  position: { x: number; y: number };
  dependencies: string[];
  friction_points: string[];
}

export interface HealthCanvasEdge {
  source: string;
  target: string;
  type: string;
}

export interface HealthCanvas {
  nodes: ServiceNode[];
  edges: HealthCanvasEdge[];
  generated_at: string;
}

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertStatus = 'firing' | 'resolved';

export interface Alert {
  id: string;
  service_name: string;
  rule_name: string;
  severity: AlertSeverity;
  status: AlertStatus;
  message: string;
  value: number;
  threshold: number;
  fired_at: string;
  resolved_at: string | null;
  ai_suggested: boolean;
}

export interface AlertRule {
  name: string;
  service_name: string;
  metric: string;
  operator: string;
  threshold: number;
  severity: AlertSeverity;
  enabled: boolean;
}

export interface AISuggestion {
  service_name: string;
  summary: string;
  suggestion: string;
  code_snippet: string | null;
  config_patch: string | null;
  confidence: number;
  generated_at: string;
}
