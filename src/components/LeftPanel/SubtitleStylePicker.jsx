import React, { useState, useRef } from 'react';
import { Type, Loader2, Play, Check, Palette, ChevronDown, ChevronUp } from 'lucide-react';
import { SUBTITLE_STYLES, SUBTITLE_FONTS, SUBTITLE_POSITIONS, SUBTITLE_ANIMATIONS, SLIDE_DIRECTIONS } from '../../data/subtitleStyles';
import {
  normalizeSubtitleStyle,
  normalizeSubtitlePosition,
  normalizeHex6,
  WORD_SPACING_OPTIONS,
  normalizeWordSpacing
} from '../../lib/json2videoSubtitles';
import { useDesignStudioCatalog } from '../../hooks/useDesignStudioCatalog';
import SubtitleLivePreview from '../Studio/SubtitleLivePreview';
import { getAuthToken, updateStoredUserBilling } from '../../utils/authClient';

export default function SubtitleStylePicker({ subtitleSettings, onSubtitleChange }) {
  const { allSubtitlePresets } = useDesignStudioCatalog();
  const [selectedPresetId, setSelectedPresetId] = useState(subtitleSettings?.presetId || 'mrbeast-viral');
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [previewVideoUrl, setPreviewVideoUrl] = useState(null);
  const [previewError, setPreviewError] = useState(null);
  const [backdropBg, setBackdropBg] = useState('#0F172A');

  const presets = allSubtitlePresets?.length > 0 ? allSubtitlePresets : SUBTITLE_STYLES;
  const currentPreset = presets.find(s => s.id === selectedPresetId) || presets[0];
  const animVal = normalizeSubtitleStyle(subtitleSettings?.animation || subtitleSettings?.style || currentPreset.animation || currentPreset.style);
  const settings = {
    presetId: selectedPresetId,
    animation: animVal,
    style: animVal,
    direction: subtitleSettings?.direction || currentPreset.direction || 'up',
    fontFamily: subtitleSettings?.fontFamily || currentPreset.fontFamily,
    fontSize: subtitleSettings?.fontSize || currentPreset.fontSize,
    bold: subtitleSettings?.bold ?? (currentPreset.bold !== false),
    italic: subtitleSettings?.italic ?? Boolean(currentPreset.italic),
    transform: subtitleSettings?.transform || currentPreset.transform || 'uppercase',
    wordColor: subtitleSettings?.wordColor || currentPreset.wordColor,
    activeWordBackground: subtitleSettings?.activeWordBackground ?? currentPreset.activeWordBackground ?? '',
    activeWordRadius: subtitleSettings?.activeWordRadius ?? currentPreset.activeWordRadius ?? 8,
    lineColor: subtitleSettings?.lineColor || currentPreset.lineColor,
    outlineColor: subtitleSettings?.outlineColor || currentPreset.outlineColor,
    outlineWidth: subtitleSettings?.outlineWidth ?? currentPreset.outlineWidth,
    boxColor: subtitleSettings?.boxColor ?? currentPreset.boxColor ?? '',
    backgroundOpacity: subtitleSettings?.backgroundOpacity ?? currentPreset.backgroundOpacity ?? 0,
    position: normalizeSubtitlePosition(subtitleSettings?.position || currentPreset.position),
    allCaps: subtitleSettings?.allCaps ?? currentPreset.allCaps,
    wordSpacing: normalizeWordSpacing(subtitleSettings?.wordSpacing ?? currentPreset.wordSpacing)
  };

  const handleSelectPreset = (preset) => {
    const anim = normalizeSubtitleStyle(preset.animation || preset.style);
    setSelectedPresetId(preset.id);
    setPreviewVideoUrl(null);
    onSubtitleChange({
      presetId: preset.id,
      animation: anim,
      style: anim,
      direction: preset.direction || 'up',
      fontFamily: preset.fontFamily,
      fontSize: preset.fontSize,
      bold: preset.bold !== false,
      italic: Boolean(preset.italic),
      transform: preset.transform || (preset.allCaps ? 'uppercase' : 'none'),
      wordColor: preset.wordColor,
      activeWordBackground: preset.activeWordBackground || '',
      activeWordRadius: preset.activeWordRadius ?? 8,
      lineColor: preset.lineColor,
      outlineColor: preset.outlineColor,
      outlineWidth: preset.outlineWidth,
      boxColor: preset.boxColor || '',
      backgroundOpacity: preset.backgroundOpacity ?? (preset.boxColor ? 0.72 : 0),
      position: normalizeSubtitlePosition(preset.position),
      allCaps: preset.allCaps,
      wordSpacing: normalizeWordSpacing(preset.wordSpacing ?? settings.wordSpacing)
    });
  };

  const handleSettingChange = (key, value) => {
    const updated = { ...settings, [key]: value };
    if (key === 'animation' || key === 'style') {
      updated.animation = value;
      updated.style = value;
    } else if (key === 'allCaps') {
      updated.transform = value ? 'uppercase' : 'none';
    } else if (key === 'boxColor') {
      updated.backgroundOpacity = value ? (settings.backgroundOpacity || 0.72) : 0;
    }
    onSubtitleChange(updated);
  };

  // Generate real 1080x1920 subtitle video clip natively via Zvid.io
  const handleRenderPreview = async () => {
    setIsRendering(true);
    setPreviewError(null);
    setPreviewVideoUrl(null);
    const authToken = getAuthToken();

    try {
      const res = await fetch('/.netlify/functions/preview-subtitle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          subtitleSettings: settings,
          backgroundColor: backdropBg || '#0F172A',
          text: 'This is how your viral Zvid subtitles will look in the final video. High retention and high energy!'
        })
      });

      const data = await res.json();
      if (data.billing) {
        updateStoredUserBilling(data.billing);
      }
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || 'Failed to render Zvid subtitle preview');
      }

      if (data.videoUrl) {
        setPreviewVideoUrl(data.videoUrl);
        return;
      }

      if (data.project) {
        const projectId = data.project;
        const start = Date.now();

        while (Date.now() - start < 150000) {
          await new Promise(r => setTimeout(r, 2200));
          const pollRes = await fetch(`/.netlify/functions/preview-subtitle?project=${encodeURIComponent(projectId)}&engine=zvid`, {
            headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : undefined
          });
          const pollData = await pollRes.json();
          if (pollData.success && pollData.videoUrl) {
            setPreviewVideoUrl(pollData.videoUrl);
            return;
          }
          if (pollData.status === 'error' || pollData.success === false) {
            throw new Error(pollData.error || 'Zvid render failed');
          }
        }
        throw new Error('Zvid subtitle preview render timed out after 150s. Please retry.');
      }
    } catch (err) {
      setPreviewError(err.message || 'Network error');
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <div className="glass-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            background: 'rgba(245, 158, 11, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Type size={16} color="#fbbf24" />
          </div>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '15px' }}>
            Subtitle Style Studio
          </span>
        </div>
        <span className="badge-pill" style={{ background: 'rgba(16, 185, 129, 0.14)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '2px 8px', borderRadius: '20px', fontSize: '10px', fontWeight: 700 }}>
          Zvid 9:16 Native
        </span>
      </div>

      {/* Live Interactive 9:16 Zvid Simulation Canvas */}
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0' }}>
        <SubtitleLivePreview
          subtitleSettings={settings}
          text="Watch how these Zvid animated captions look live!"
          customFrameWidth={195}
          compact
        />
      </div>

      {/* Preset Style Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', maxHeight: '220px', overflowY: 'auto', paddingRight: '2px' }}>
        {presets.map((preset) => {
          const isActive = selectedPresetId === preset.id;
          const pColor = preset.wordColor || '#fbbf24';
          return (
            <button
              key={preset.id}
              onClick={() => handleSelectPreset(preset)}
              style={{
                background: isActive ? `${pColor}20` : 'rgba(255, 255, 255, 0.03)',
                border: `1px solid ${isActive ? pColor : 'var(--border-subtle)'}`,
                borderRadius: '8px',
                padding: '8px 6px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.15s ease',
                position: 'relative'
              }}
            >
              <span style={{ fontSize: '9px', fontWeight: 800, color: pColor, textTransform: 'uppercase' }}>
                {normalizeSubtitleStyle(preset.animation || preset.style)}
              </span>
              <span style={{ fontSize: '9.5px', fontWeight: 700, color: isActive ? pColor : '#ffffff', textAlign: 'center', lineHeight: 1.2 }}>
                {preset.name}
              </span>
              {isActive && (
                <div style={{
                  position: 'absolute',
                  top: '4px',
                  right: '4px',
                  width: '14px',
                  height: '14px',
                  borderRadius: '50%',
                  background: pColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Check size={8} color="#000" strokeWidth={3} />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Customization Toggle */}
      <button
        onClick={() => setIsCustomizing(!isCustomizing)}
        style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '8px',
          padding: '6px 10px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#ffffff',
          fontSize: '11px',
          fontWeight: 600
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Palette size={12} color="#fbbf24" />
          Customize Colors & Font
        </span>
        {isCustomizing ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {/* Customization Panel */}
      {isCustomizing && (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          padding: '10px',
          background: 'rgba(0, 0, 0, 0.2)',
          borderRadius: '8px',
          border: '1px solid var(--border-subtle)'
        }}>
          {/* Zvid Animation Selector */}
          <div>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px', display: 'block' }}>Zvid Animation Mode</label>
            <select
              value={settings.animation}
              onChange={(e) => handleSettingChange('animation', e.target.value)}
              style={{
                width: '100%', background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-subtle)', borderRadius: '6px',
                padding: '5px 8px', color: '#ffffff', fontSize: '11px', outline: 'none', cursor: 'pointer'
              }}
            >
              {SUBTITLE_ANIMATIONS.map(a => (
                <option key={a.id} value={a.id} style={{ background: '#1a1a2e' }}>{a.name} ({a.id})</option>
              ))}
            </select>
          </div>

          {settings.animation === 'slide' && (
            <div>
              <label style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px', display: 'block' }}>Slide Direction</label>
              <select
                value={settings.direction || 'up'}
                onChange={(e) => handleSettingChange('direction', e.target.value)}
                style={{
                  width: '100%', background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid var(--border-subtle)', borderRadius: '6px',
                  padding: '5px 8px', color: '#ffffff', fontSize: '11px', outline: 'none', cursor: 'pointer'
                }}
              >
                {SLIDE_DIRECTIONS.map(d => (
                  <option key={d.id} value={d.id} style={{ background: '#1a1a2e' }}>{d.icon} {d.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Font Family */}
          <div>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px', display: 'block' }}>Font Family</label>
            <select
              value={settings.fontFamily}
              onChange={(e) => handleSettingChange('fontFamily', e.target.value)}
              style={{
                width: '100%',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '5px 8px',
                color: '#ffffff',
                fontSize: '11px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {SUBTITLE_FONTS.map(f => (
                <option key={f.id} value={f.family} style={{ background: '#1a1a2e' }}>{f.name}</option>
              ))}
            </select>
          </div>

          {/* Font Size */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>
              <span>Font Size</span>
              <span style={{ color: '#fff', fontWeight: 600 }}>{settings.fontSize}px</span>
            </div>
            <input
              type="range" min="56" max="100" step="2"
              value={settings.fontSize}
              onChange={(e) => handleSettingChange('fontSize', parseInt(e.target.value))}
              style={{ width: '100%', accentColor: '#fbbf24', cursor: 'pointer' }}
            />
          </div>

          {/* Color Pickers Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <ColorPicker label="Word Color" value={settings.wordColor} onChange={(v) => handleSettingChange('wordColor', v)} />
            <ColorPicker label="Line Color" value={settings.lineColor} onChange={(v) => handleSettingChange('lineColor', v)} />
            <ColorPicker label="Outline Color" value={settings.outlineColor} onChange={(v) => handleSettingChange('outlineColor', v)} />
            <ColorPicker label="Pill Highlight" value={normalizeHex6(settings.activeWordBackground, '#16A34A')} onChange={(v) => handleSettingChange('activeWordBackground', v)} />
            <ColorPicker label="Box Color" value={normalizeHex6(settings.boxColor, '#000000')} onChange={(v) => handleSettingChange('boxColor', v)} />
          </div>
          {(settings.activeWordBackground || settings.boxColor) && (
            <button
              type="button"
              onClick={() => onSubtitleChange({ ...settings, activeWordBackground: '', boxColor: '', backgroundOpacity: 0 })}
              style={{ fontSize: '10px', color: '#f87171', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', fontWeight: 700 }}
            >
              Clear Background &amp; Pill Boxes
            </button>
          )}

          {/* Outline Width */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>
              <span>Outline Width</span>
              <span style={{ color: '#fff', fontWeight: 600 }}>{settings.outlineWidth}px</span>
            </div>
            <input
              type="range" min="0" max="20" step="2"
              value={settings.outlineWidth}
              onChange={(e) => handleSettingChange('outlineWidth', parseInt(e.target.value))}
              style={{ width: '100%', accentColor: '#fbbf24', cursor: 'pointer' }}
            />
          </div>

          {/* Position (10-zone grid + Shorts safe) */}
          <div>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px', display: 'block' }}>Position (9-Grid + Shorts Safe)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
              {SUBTITLE_POSITIONS.map(pos => {
                const isPos = normalizeSubtitlePosition(settings.position) === pos.value;
                const isLowerMid = pos.id === 'lower-middle';
                return (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => handleSettingChange('position', pos.value)}
                    style={{
                      gridColumn: isLowerMid ? '1 / -1' : undefined,
                      padding: isLowerMid ? '5px 7px' : '4px 4px',
                      fontSize: '9px',
                      fontWeight: 700,
                      background: isPos
                        ? (isLowerMid ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)')
                        : (isLowerMid ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.05)'),
                      border: `1px solid ${isPos ? (isLowerMid ? '#10b981' : '#fbbf24') : (isLowerMid ? 'rgba(16, 185, 129, 0.35)' : 'var(--border-subtle)')}`,
                      borderRadius: '6px',
                      color: isPos ? (isLowerMid ? '#34d399' : '#fbbf24') : (isLowerMid ? '#6ee7b7' : '#fff'),
                      cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: isLowerMid ? 'space-between' : 'center', gap: '4px'
                    }}
                  >
                    <span>{isLowerMid ? 'Lower-Middle (Zack D. Films)' : pos.id.replace('-', ' ')}</span>
                    {isLowerMid && <span style={{ fontSize: '7.5px', fontWeight: 800, color: '#34d399' }}>SHORTS SAFE</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Word Spacing */}
          <div>
            <label style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>Space Between Words</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
              {WORD_SPACING_OPTIONS.map(opt => {
                const isWs = normalizeWordSpacing(settings.wordSpacing) === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSettingChange('wordSpacing', opt.id)}
                    style={{
                      padding: '4px 4px',
                      fontSize: '9px',
                      fontWeight: 700,
                      background: isWs ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                      border: `1px solid ${isWs ? '#10b981' : 'var(--border-subtle)'}`,
                      borderRadius: '6px',
                      color: isWs ? '#34d399' : '#fff',
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* All Caps */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              checked={settings.allCaps}
              onChange={(e) => handleSettingChange('allCaps', e.target.checked)}
              style={{ accentColor: '#fbbf24', cursor: 'pointer' }}
            />
            <span style={{ fontSize: '11px', color: '#fff' }}>ALL CAPS</span>
          </div>
        </div>
      )}

      {/* Render Preview Button */}
      <button
        onClick={handleRenderPreview}
        disabled={isRendering}
        style={{
          background: isRendering
            ? 'rgba(245, 158, 11, 0.1)'
            : 'linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(234, 88, 12, 0.2))',
          border: '1px solid rgba(245, 158, 11, 0.4)',
          borderRadius: '8px',
          padding: '8px 12px',
          color: '#fbbf24',
          fontSize: '12px',
          fontWeight: 700,
          cursor: isRendering ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          transition: 'all 0.2s ease'
        }}
      >
        {isRendering ? (
          <>
            <Loader2 size={14} className="spin-animation" />
            Rendering via Zvid.io...
          </>
        ) : (
          <>
            <Play size={14} />
            Render Zvid Live Video Clip
          </>
        )}
      </button>

      {/* Live 9:16 Simulator & Rendered Zvid MP4 Monitor */}
      <div style={{
        padding: '10px 8px',
        borderRadius: '12px',
        background: 'rgba(5, 7, 14, 0.72)',
        border: '1px solid rgba(255,255,255,0.08)'
      }}>
        <SubtitleLivePreview
          compact
          subtitleSettings={settings}
          text="This is how your viral Zvid subtitles look!"
          customFrameWidth={196}
          renderedVideoUrl={previewVideoUrl}
          onClearRenderedVideo={() => setPreviewVideoUrl(null)}
          onBackdropChange={setBackdropBg}
          presetName={currentPreset?.name || ''}
        />
      </div>

      {/* Error */}
      {previewError && (
        <div style={{
          padding: '8px 10px',
          borderRadius: '8px',
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          fontSize: '11px',
          color: '#f87171'
        }}>
          ⚠️ {previewError}
        </div>
      )}
    </div>
  );
}

// Color Picker helper component
function ColorPicker({ label, value, onChange }) {
  return (
    <div>
      <label style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px', display: 'block' }}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <input
          type="color"
          value={value || '#FFFFFF'}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: '28px',
            height: '24px',
            border: '1px solid var(--border-subtle)',
            borderRadius: '4px',
            background: 'transparent',
            cursor: 'pointer',
            padding: 0
          }}
        />
        <span style={{ fontSize: '10px', color: '#fff', fontFamily: 'monospace' }}>{value || '#FFFFFF'}</span>
      </div>
    </div>
  );
}
