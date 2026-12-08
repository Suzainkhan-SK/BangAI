import React, { useState } from 'react';
import { Brain, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';

export default function ThinkingAccordion({ thoughtText, duration = '2s', isThinking = false, thinkingTime = 1 }) {
  const [expanded, setExpanded] = useState(false);

  // If thinking is actively in progress
  if (isThinking) {
    return (
      <div style={{
        margin: '2px 0 10px 0',
        padding: '6px 0',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        animation: 'fadeSlideUp 0.2s ease'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '9px' }}>
            <span className="bangai-gen-orb" aria-hidden="true" />
            <span className="bangai-shimmer-text">
              Reasoning deeply...
            </span>
            <span className="bangai-gen-timer">{thinkingTime}s</span>
          </div>
        </div>
        {thoughtText && (
          <div style={{
            paddingLeft: '12px',
            marginLeft: '4px',
            borderLeft: '2px solid rgba(168, 85, 247, 0.35)',
            fontSize: '12.5px',
            lineHeight: 1.5,
            color: 'var(--text-muted)',
            maxHeight: '84px',
            overflow: 'hidden',
            maskImage: 'linear-gradient(180deg, rgba(0,0,0,1) 60%, rgba(0,0,0,0) 100%)',
            WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,1) 60%, rgba(0,0,0,0) 100%)',
            whiteSpace: 'pre-wrap'
          }}>
            {thoughtText.slice(-340)}
          </div>
        )}
      </div>
    );
  }

  const defaultThought = thoughtText || `1. Deconstructed creator query for core intent and platform constraints.
2. Cross-referenced viral retention heuristics (3-second hook gap + 5-scene golden blueprint).
3. Evaluated audience psychological triggers and high-CTR phrasing.
4. Formatted actionable output with viral camera cues and production notes.`;

  return (
    <div style={{
      margin: '6px 0 12px 0',
      borderRadius: '10px',
      border: '1px solid var(--border-subtle)',
      background: 'var(--bg-card)',
      overflow: 'hidden',
      boxShadow: 'var(--shadow-xs)',
      transition: 'border-color 0.15s ease'
    }}>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '7px 12px',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--text-muted)',
          fontSize: '12px'
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-card-hover)'}
        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Brain size={13} color="#a855f7" />
          <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Thought for {duration}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{expanded ? 'Hide reasoning' : 'Show reasoning'}</span>
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </div>
      </button>

      {expanded && (
        <div style={{
          padding: '10px 14px 12px 14px',
          fontSize: '12px',
          color: 'var(--text-secondary)',
          lineHeight: 1.6,
          borderTop: '1px solid var(--border-subtle)',
          whiteSpace: 'pre-wrap',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          background: 'var(--bg-input)',
          maxHeight: '320px',
          overflowY: 'auto'
        }}>
          {defaultThought}
        </div>
      )}
    </div>
  );
}
