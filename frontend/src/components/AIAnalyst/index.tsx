import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import type { AISuggestion } from '../../types';

interface Props {
  serviceName: string;
  autoTrigger?: boolean;
  onApplyImprovement?: (suggestion: AISuggestion) => void;
}

function ConfidenceBar({ value }: { value: number }) {
  const pct = value * 100;
  const color = pct > 70 ? '#22c55e' : pct > 40 ? '#f59e0b' : '#ef4444';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
      <span style={{ color: '#64748b', fontSize: 11, minWidth: 72 }}>Confidence</span>
      <div style={{ flex: 1, background: '#1e293b', borderRadius: 4, height: 4 }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4 }} />
      </div>
      <span style={{ color, fontSize: 11, minWidth: 32 }}>{pct.toFixed(0)}%</span>
    </div>
  );
}

function CodeBlock({ code, language = 'code' }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div
      style={{
        position: 'relative',
        background: '#020817',
        border: '1px solid #1e293b',
        borderRadius: 8,
        marginTop: 10,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          padding: '4px 10px',
          background: '#0f172a',
          borderBottom: '1px solid #1e293b',
        }}
      >
        <span style={{ color: '#475569', fontSize: 11 }}>{language}</span>
        <button
          onClick={copy}
          style={{
            background: 'none',
            border: 'none',
            color: copied ? '#22c55e' : '#64748b',
            fontSize: 11,
            cursor: 'pointer',
          }}
        >
          {copied ? '✓ copied' : 'copy'}
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: '10px 12px',
          color: '#a5f3fc',
          fontSize: 12,
          lineHeight: 1.5,
          overflowX: 'auto',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {code}
      </pre>
    </div>
  );
}

export function AIAnalyst({ serviceName, autoTrigger = false, onApplyImprovement }: Props) {
  const [suggestion, setSuggestion] = useState<AISuggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [lastService, setLastService] = useState('');
  const streamRef = useRef<AbortController | null>(null);

  const analyse = useCallback(async () => {
    setLoading(true);
    setSuggestion(null);
    try {
      const result = await api.analyseService(serviceName);
      setSuggestion(result);
    } catch (e) {
      setSuggestion({
        service_name: serviceName,
        summary: 'AI analysis unavailable – ensure Ollama is running.',
        suggestion: 'Start Ollama: `ollama serve` and pull the model: `ollama pull llama3.2`',
        code_snippet: null,
        config_patch: null,
        confidence: 0,
        generated_at: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
    }
  }, [serviceName]);

  // Auto-analyse when service changes
  useEffect(() => {
    if (autoTrigger && serviceName !== lastService) {
      setLastService(serviceName);
      analyse();
    }
  }, [serviceName, autoTrigger, lastService, analyse]);

  const streamExplain = useCallback(
    async (metric: string, value: number) => {
      if (streamRef.current) streamRef.current.abort();
      streamRef.current = new AbortController();
      setStreamText('');
      setStreaming(true);
      try {
        for await (const token of api.streamExplanationAsync(serviceName, metric, value)) {
          setStreamText((t) => t + token);
        }
      } finally {
        setStreaming(false);
      }
    },
    [serviceName]
  );
  void streamExplain; // exposed for external callers via ref if needed

  const handleApply = useCallback(() => {
    if (suggestion && onApplyImprovement) {
      onApplyImprovement(suggestion);
    }
  }, [suggestion, onApplyImprovement]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Analyse button */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onClick={analyse}
          disabled={loading}
          style={{
            flex: 1,
            padding: '8px 16px',
            background: loading ? '#1e293b' : '#3b82f6',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontWeight: 600,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {loading ? (
            <>
              <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⟳</span>
              Analysing…
            </>
          ) : (
            '🤖 Analyse with AI'
          )}
        </button>
      </div>

      {/* Streaming explanation (triggered externally via hover on spike) */}
      {(streaming || streamText) && (
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: 8,
            padding: '10px 12px',
          }}
        >
          <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4 }}>
            💬 Spike explanation {streaming && <span style={{ color: '#3b82f6' }}>streaming…</span>}
          </div>
          <p style={{ color: '#cbd5e1', fontSize: 13, margin: 0, lineHeight: 1.6 }}>{streamText}</p>
        </div>
      )}

      {/* AI suggestion card */}
      {suggestion && (
        <div
          style={{
            background: '#0f172a',
            border: '1px solid #1e293b',
            borderRadius: 8,
            padding: '12px 14px',
          }}
        >
          {/* Summary */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 18 }}>🔍</span>
            <p style={{ color: '#e2e8f0', fontSize: 13, margin: 0, lineHeight: 1.6 }}>
              {suggestion.summary}
            </p>
          </div>

          {/* Actionable recommendation */}
          <div
            style={{
              background: '#020817',
              border: '1px solid #1e3a5f',
              borderRadius: 8,
              padding: '10px 12px',
              marginBottom: 8,
            }}
          >
            <div style={{ color: '#3b82f6', fontSize: 11, fontWeight: 600, marginBottom: 4 }}>
              💡 RECOMMENDATION
            </div>
            <p style={{ color: '#cbd5e1', fontSize: 13, margin: 0, lineHeight: 1.6 }}>
              {suggestion.suggestion}
            </p>
          </div>

          {/* Code snippet */}
          {suggestion.code_snippet && (
            <CodeBlock code={suggestion.code_snippet} language="code" />
          )}

          {/* Config patch */}
          {suggestion.config_patch && (
            <CodeBlock code={suggestion.config_patch} language="yaml / config" />
          )}

          <ConfidenceBar value={suggestion.confidence} />

          {/* Apply button */}
          {onApplyImprovement && (
            <button
              onClick={handleApply}
              style={{
                marginTop: 12,
                width: '100%',
                padding: '8px',
                background: 'transparent',
                border: '1px solid #22c55e',
                color: '#22c55e',
                borderRadius: 8,
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              ✅ Apply Improvement (Generate PR / ConfigMap)
            </button>
          )}
        </div>
      )}

      {!suggestion && !loading && (
        <div
          style={{
            color: '#475569',
            fontSize: 13,
            textAlign: 'center',
            padding: '24px 0',
          }}
        >
          Click "Analyse with AI" to get local LLM insights for{' '}
          <strong style={{ color: '#94a3b8' }}>{serviceName}</strong>.
          <br />
          <span style={{ fontSize: 11, marginTop: 4, display: 'block' }}>
            All analysis runs locally – your data never leaves the environment.
          </span>
        </div>
      )}
    </div>
  );
}
