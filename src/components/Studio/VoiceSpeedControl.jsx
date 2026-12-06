import React from 'react';
import {
  VOICE_SPEED_MIN,
  VOICE_SPEED_MAX,
  VOICE_SPEED_DEFAULT,
  VOICE_SPEED_STEP,
  VOICE_SPEED_PRESETS,
  clampVoiceSpeed
} from '../../data/voices';

function describeSpeed(val) {
  if (val < 0.85) return 'Slow / Calm';
  if (val < 1.05) return 'Natural';
  if (val < 1.15) return 'Calibrated';
  if (val < 1.28) return 'Dynamic';
  if (val < 1.45) return 'Viral';
  if (val < 1.80) return 'Fast';
  if (val < 2.60) return 'Rapid';
  return 'Turbo Max';
}

export default function VoiceSpeedControl({
  value = VOICE_SPEED_DEFAULT,
  onChange,
  compact = false,
  accentColor = '#6366f1',
  label = 'Voiceover Pacing / Speed',
  maxPresets = compact ? 6 : 8
}) {
  const safeVal = clampVoiceSpeed(value, VOICE_SPEED_DEFAULT);
  const presets = compact
    ? [
        { val: 0.75, label: '0.75x' },
        { val: 1.00, label: '1.00x' },
        { val: 1.10, label: '1.10x' },
        { val: 1.20, label: '1.20x' },
        { val: 1.50, label: '1.50x' },
        { val: 2.00, label: '2.00x' }
      ]
    : VOICE_SPEED_PRESETS.slice(0, maxPresets);

  const emit = (next) => {
    if (typeof onChange === 'function') {
      onChange(clampVoiceSpeed(next, VOICE_SPEED_DEFAULT));
    }
  };

  return (
    <div style={{
      background: compact ? 'var(--bg-input, rgba(255,255,255,0.03))' : 'var(--bg-card)',
      border: '1px solid var(--border-subtle, rgba(255,255,255,0.1))',
      borderRadius: compact ? '10px' : '12px',
      padding: compact ? '10px 12px' : '12px 16px',
      display: 'flex',
      flexDirection: 'column',
      gap: compact ? '8px' : '10px'
    }}>
      {/* Top Header + Direct Micro-Stepper */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: compact ? '12px' : '14px' }}>⚡</span>
          <span style={{
            fontSize: compact ? '10.5px' : '11.5px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            textTransform: compact ? 'uppercase' : 'none',
            letterSpacing: compact ? '0.03em' : 'normal'
          }}>
            {label}
          </span>
          <span style={{
            fontSize: compact ? '10.5px' : '11.5px',
            fontWeight: 900,
            color: accentColor,
            background: `${accentColor}1f`,
            padding: '2px 7px',
            borderRadius: '6px'
          }}>
            {safeVal.toFixed(2)}x · {describeSpeed(safeVal)}
          </span>
        </div>

        {/* Fine - / + Step Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            type="button"
            title="Decrease speed by 0.05x"
            onClick={() => emit(safeVal - VOICE_SPEED_STEP)}
            style={{
              width: '24px', height: '24px', borderRadius: '6px',
              background: 'var(--bg-input, rgba(255,255,255,0.06))',
              border: '1px solid var(--border-subtle, rgba(255,255,255,0.12))',
              color: 'var(--text-primary)', fontWeight: 800, fontSize: '13px',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            −
          </button>
          <input
            type="number"
            min={VOICE_SPEED_MIN}
            max={VOICE_SPEED_MAX}
            step={VOICE_SPEED_STEP}
            aria-label="Voice speed multiplier"
            value={safeVal}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v) && v >= VOICE_SPEED_MIN && v <= VOICE_SPEED_MAX) emit(v);
            }}
            onBlur={(e) => emit(parseFloat(e.target.value))}
            style={{
              width: '54px', textAlign: 'center',
              background: 'var(--bg-input, rgba(255,255,255,0.06))',
              border: '1px solid var(--border-subtle, rgba(255,255,255,0.12))',
              borderRadius: '6px', padding: '2px 4px',
              color: 'var(--text-primary)', fontSize: '11px', fontWeight: 700, outline: 'none'
            }}
          />
          <button
            type="button"
            title="Increase speed by 0.05x"
            onClick={() => emit(safeVal + VOICE_SPEED_STEP)}
            style={{
              width: '24px', height: '24px', borderRadius: '6px',
              background: 'var(--bg-input, rgba(255,255,255,0.06))',
              border: '1px solid var(--border-subtle, rgba(255,255,255,0.12))',
              color: 'var(--text-primary)', fontWeight: 800, fontSize: '13px',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            +
          </button>
        </div>
      </div>

      {/* Preset Chips across full 0.50x - 4.00x range */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
        {presets.map((p) => {
          const isSelected = Math.abs(safeVal - p.val) < 0.015;
          return (
            <button
              key={p.val}
              type="button"
              onClick={() => emit(p.val)}
              style={{
                flex: compact ? '1 1 auto' : '0 1 auto',
                background: isSelected ? `linear-gradient(135deg, ${accentColor}, ${accentColor}dd)` : 'var(--bg-input, rgba(255,255,255,0.05))',
                border: `1px solid ${isSelected ? accentColor : 'var(--border-subtle, rgba(255,255,255,0.12))'}`,
                color: isSelected ? '#ffffff' : 'var(--text-muted)',
                padding: compact ? '4px 6px' : '4px 9px',
                borderRadius: '7px',
                fontSize: compact ? '10px' : '11px',
                fontWeight: isSelected ? 800 : 600,
                cursor: 'pointer',
                transition: 'all 0.12s ease',
                whiteSpace: 'nowrap'
              }}
            >
              {compact || !p.tag ? p.label : `${p.label} ${p.tag}`}
            </button>
          );
        })}
      </div>

      {/* Full Continuous JSON2Video Range Slider (0.50x - 4.00x) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <input
          type="range"
          min={VOICE_SPEED_MIN}
          max={VOICE_SPEED_MAX}
          step={VOICE_SPEED_STEP}
          value={safeVal}
          onChange={(e) => emit(parseFloat(e.target.value))}
          style={{ width: '100%', accentColor, cursor: 'pointer' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--text-muted)' }}>
          <span>0.50x (Slow)</span>
          <span>1.00x (Normal)</span>
          <span>2.00x (Fast)</span>
          <span>4.00x (Max JSON2Video)</span>
        </div>
      </div>
    </div>
  );
}
