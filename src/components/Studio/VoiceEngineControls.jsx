import React from 'react';
import {
  DEFAULT_VOICE_MODEL,
  VOICE_MODEL_OPTIONS,
  EXPRESSIVE_AUDIO_TAG_PRESETS,
  resolveVoiceModelClient,
  supportsVoiceAudioTags,
  getVoiceModelMeta
} from '../../data/voices';

export default function VoiceEngineControls({
  voiceId = '',
  voiceModel = DEFAULT_VOICE_MODEL,
  onVoiceModelChange,
  enableAudioTags = true,
  onEnableAudioTagsChange,
  onInsertAudioTag,
  compact = false,
  accentColor = '#6366f1',
  title = 'Voice Synthesis Engine & Audio Tags'
}) {
  const isAzureVoice = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(String(voiceId || '').trim());
  const normalizedPrefModel = resolveVoiceModelClient(
    voiceModel === 'azure' ? DEFAULT_VOICE_MODEL : voiceModel,
    'elevenlabs'
  );
  const effectiveModel = isAzureVoice ? 'azure' : normalizedPrefModel;
  const effectiveMeta = getVoiceModelMeta(effectiveModel);
  const modelSupportsTags = !isAzureVoice && supportsVoiceAudioTags(normalizedPrefModel, 'elevenlabs');
  const tagsOn = enableAudioTags !== false;

  const elevenLabsModels = VOICE_MODEL_OPTIONS.filter(m => !m.azureOnly);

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
      {/* Header Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: compact ? '12px' : '14px' }}>🧠</span>
          <span style={{
            fontSize: compact ? '10.5px' : '11.5px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            textTransform: compact ? 'uppercase' : 'none',
            letterSpacing: compact ? '0.03em' : 'normal'
          }}>
            {title}
          </span>
          <span style={{
            fontSize: compact ? '10px' : '11px',
            fontWeight: 800,
            color: modelSupportsTags ? '#10b981' : accentColor,
            background: modelSupportsTags ? 'rgba(16,185,129,0.14)' : `${accentColor}1f`,
            padding: '2px 7px',
            borderRadius: '6px'
          }}>
            {effectiveMeta.shortLabel} · {effectiveMeta.badge}
          </span>
        </div>

        {/* Engine Select */}
        <select
          value={isAzureVoice ? 'azure' : normalizedPrefModel}
          disabled={isAzureVoice}
          title={isAzureVoice ? 'Microsoft Azure Neural voice automatically uses the azure engine' : 'Select Studio voice synthesis model'}
          onChange={(e) => {
            if (typeof onVoiceModelChange === 'function') {
              onVoiceModelChange(e.target.value);
            }
          }}
          style={{
            background: 'var(--bg-input, rgba(255,255,255,0.06))',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.14))',
            borderRadius: '8px',
            padding: compact ? '4px 8px' : '6px 10px',
            color: 'var(--text-primary)',
            fontSize: compact ? '11px' : '12px',
            fontWeight: 700,
            cursor: isAzureVoice ? 'not-allowed' : 'pointer',
            opacity: isAzureVoice ? 0.8 : 1,
            outline: 'none'
          }}
        >
          {isAzureVoice ? (
            <option value="azure">Azure Neural HD (Auto-locked)</option>
          ) : (
            elevenLabsModels.map(m => (
              <option key={m.id} value={m.id}>
                {m.label} {m.supportsAudioTags ? '★ Tags' : `(${m.badge})`}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Expressive Audio Tags Toggle Row */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: compact ? '7px 9px' : '8px 12px',
        borderRadius: '8px',
        background: tagsOn && modelSupportsTags ? 'rgba(16,185,129,0.08)' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${tagsOn && modelSupportsTags ? 'rgba(16,185,129,0.28)' : 'var(--border-subtle, rgba(255,255,255,0.08))'}`
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: compact ? '11px' : '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
              🎭 Expressive Audio Tags
            </span>
            <span style={{
              fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '99px',
              background: modelSupportsTags ? (tagsOn ? 'rgba(16,185,129,0.18)' : 'rgba(148,163,184,0.15)') : 'rgba(245,158,11,0.14)',
              color: modelSupportsTags ? (tagsOn ? '#10b981' : 'var(--text-muted)') : '#f59e0b'
            }}>
              {isAzureVoice ? 'EL Voices Only' : (modelSupportsTags ? (tagsOn ? 'Active' : 'Disabled') : 'v3 / v4 Only')}
            </span>
          </div>
          <span style={{ fontSize: compact ? '10px' : '11px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
            {isAzureVoice
              ? 'Azure Neural voices ignore audio tags; switch to any ElevenLabs Studio voice to use elevenlabs-v4 emotions.'
              : !modelSupportsTags
                ? `${effectiveMeta.shortLabel} strips inline [tags]. Switch to elevenlabs-v4 or v3 to hear [whispering], [tense], [excited].`
                : tagsOn
                  ? 'Inline direction tags like [whispering], [tense], [excited], [sighs] drive expressive delivery and auto-strip from captions.'
                  : 'All inline [audio] tags are stripped before synthesis and captions.'}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={tagsOn}
          onClick={() => {
            if (typeof onEnableAudioTagsChange === 'function') {
              onEnableAudioTagsChange(!tagsOn);
            }
          }}
          style={{
            position: 'relative',
            width: compact ? '38px' : '44px',
            height: compact ? '22px' : '24px',
            borderRadius: '999px',
            border: 'none',
            background: tagsOn ? '#10b981' : 'rgba(148,163,184,0.35)',
            cursor: 'pointer',
            flexShrink: 0,
            transition: 'background 0.15s ease',
            padding: 0
          }}
          title={tagsOn ? 'Disable Expressive Audio Tags' : 'Enable Expressive Audio Tags'}
        >
          <span style={{
            position: 'absolute',
            top: '3px',
            left: tagsOn ? (compact ? '19px' : '23px') : '3px',
            width: compact ? '16px' : '18px',
            height: compact ? '16px' : '18px',
            borderRadius: '50%',
            background: '#ffffff',
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
            transition: 'left 0.15s ease'
          }} />
        </button>
      </div>

      {/* Optional Interactive Sample Tag Chips for Live Audition */}
      {typeof onInsertAudioTag === 'function' && modelSupportsTags && tagsOn && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)' }}>
            Try sample tag:
          </span>
          {EXPRESSIVE_AUDIO_TAG_PRESETS.map(p => (
            <button
              key={p.tag}
              type="button"
              onClick={() => onInsertAudioTag(p)}
              style={{
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.28)',
                color: '#10b981',
                borderRadius: '6px',
                padding: '2px 7px',
                fontSize: '10.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
              title={p.sample}
            >
              {p.tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
