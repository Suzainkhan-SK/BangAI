import React, { useState, useEffect } from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { DEFAULT_THINKING_LEVELS } from '../../utils/chatCatalog';

export function formatThinkingBadge(level = 'medium') {
  const v = String(level || '').trim().toLowerCase();
  if (v === 'high') return 'High';
  if (v === 'medium') return 'Medium';
  if (v === 'low') return 'Low';
  return 'Off';
}

export function getThinkingAccentColor(level = 'medium') {
  const v = String(level || '').trim().toLowerCase();
  if (v === 'high') return '#a855f7';
  if (v === 'medium') return '#6366f1';
  if (v === 'low') return '#0ea5e9';
  return 'var(--text-muted)';
}

export default function ThinkingLevelSubmenu({
  thinkingLevel = 'medium',
  onSelectThinkingLevel,
  thinkingConfig = null,
  onAfterSelect = null,
  flyoutDirection = 'up', // 'up' (bottom prompt bar) | 'down' (top header dropdown)
  compact = false
}) {
  const [subOpen, setSubOpen] = useState(false);
  const [isNarrow, setIsNarrow] = useState(typeof window !== 'undefined' ? window.innerWidth < 680 : false);

  useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 680);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const configuredLevels = Array.isArray(thinkingConfig?.levels) && thinkingConfig.levels.length > 0
    ? thinkingConfig.levels
    : DEFAULT_THINKING_LEVELS;

  const activeLevel = ['off', 'low', 'medium', 'high'].includes(String(thinkingLevel).toLowerCase())
    ? String(thinkingLevel).toLowerCase()
    : 'medium';

  const pickLevel = (lvlKey) => {
    try { audioEngine.playSfx('click'); } catch (e) {}
    if (typeof onSelectThinkingLevel === 'function') onSelectThinkingLevel(lvlKey);
    setSubOpen(false);
    if (typeof onAfterSelect === 'function') onAfterSelect(lvlKey);
  };

  return (
    <div
      style={{
        position: 'relative',
        marginTop: '6px',
        paddingTop: '6px',
        borderTop: '1px solid var(--border-subtle)'
      }}
      onMouseEnter={() => { if (!isNarrow) setSubOpen(true); }}
      onMouseLeave={() => { if (!isNarrow) setSubOpen(false); }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setSubOpen(prev => !prev);
        }}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: compact ? '8px 10px' : '9px 11px',
          borderRadius: '11px',
          background: subOpen ? 'var(--bg-input)' : 'transparent',
          border: `1.5px solid ${subOpen ? 'var(--accent-primary, #6366f1)' : 'var(--border-medium, rgba(148,163,184,0.28))'}`,
          color: 'var(--text-primary)',
          fontSize: '12.5px',
          fontWeight: 650,
          cursor: 'pointer',
          transition: 'all 0.14s ease',
          boxSizing: 'border-box'
        }}
        aria-expanded={subOpen}
        aria-haspopup="menu"
      >
        <span>Thinking level</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span style={{
            fontSize: '10.5px',
            fontWeight: 750,
            color: getThinkingAccentColor(activeLevel),
            padding: '1px 6px',
            borderRadius: '6px',
            background: activeLevel === 'off' ? 'rgba(148,163,184,0.12)' : 'rgba(139, 92, 246, 0.14)'
          }}>
            {formatThinkingBadge(activeLevel)}
          </span>
          <ChevronRight
            size={13}
            style={{
              opacity: 0.78,
              transform: isNarrow && subOpen ? 'rotate(90deg)' : 'none',
              transition: 'transform 0.15s ease'
            }}
          />
        </span>
      </button>

      {subOpen && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={isNarrow ? {
            marginTop: '6px',
            padding: '5px',
            borderRadius: '12px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)'
          } : {
            position: 'absolute',
            left: 'calc(100% + 8px)',
            ...(flyoutDirection === 'down' ? { top: '-6px' } : { bottom: '-2px' }),
            width: '215px',
            padding: '6px',
            borderRadius: '15px',
            background: 'var(--bg-popover, var(--bg-elevated, #111726))',
            border: '1px solid var(--border-medium)',
            boxShadow: 'var(--shadow-lg, 0 14px 36px -6px rgba(0, 0, 0, 0.55))',
            zIndex: 320
          }}
        >
          {configuredLevels.map((lvl) => {
            const isSel = activeLevel === lvl.key;
            return (
              <button
                key={lvl.key}
                type="button"
                role="menuitemradio"
                aria-checked={isSel}
                onClick={() => pickLevel(lvl.key)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  border: 'none',
                  textAlign: 'left',
                  background: isSel ? 'var(--bg-input)' : 'transparent',
                  cursor: 'pointer',
                  transition: 'background 0.12s ease'
                }}
                onMouseEnter={(e) => { if (!isSel) e.currentTarget.style.background = 'var(--bg-card-hover, rgba(255,255,255,0.05))'; }}
                onMouseLeave={(e) => { if (!isSel) e.currentTarget.style.background = 'transparent'; }}
              >
                <span style={{ width: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)', flexShrink: 0 }}>
                  {isSel ? <Check size={13} strokeWidth={2.6} /> : null}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: isSel ? 750 : 600, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                    {lvl.label}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.25, marginTop: '2px' }}>
                    {lvl.desc}
                  </div>
                </div>
              </button>
            );
          })}

          <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 6px' }} />

          <button
            type="button"
            role="menuitemradio"
            aria-checked={activeLevel === 'off'}
            onClick={() => pickLevel('off')}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '7px 10px',
              borderRadius: '10px',
              border: 'none',
              textAlign: 'left',
              background: activeLevel === 'off' ? 'var(--bg-input)' : 'transparent',
              cursor: 'pointer',
              transition: 'background 0.12s ease'
            }}
            onMouseEnter={(e) => { if (activeLevel !== 'off') e.currentTarget.style.background = 'var(--bg-card-hover, rgba(255,255,255,0.05))'; }}
            onMouseLeave={(e) => { if (activeLevel !== 'off') e.currentTarget.style.background = 'transparent'; }}
          >
            <span style={{ width: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)', flexShrink: 0 }}>
              {activeLevel === 'off' ? <Check size={13} strokeWidth={2.6} /> : null}
            </span>
            <div>
              <div style={{ fontSize: '12px', fontWeight: activeLevel === 'off' ? 750 : 600, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                Off
              </div>
              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.2, marginTop: '1px' }}>
                Instant direct reply
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
