import React, { useState, useEffect } from 'react';
import {
  Settings, Save, CheckCircle2, AlertCircle, Sliders, Share2,
  Film, Smartphone, Monitor, Square, Webhook, Send, RefreshCw,
  ShieldCheck, Download, Copy, Check, Key, X, RotateCcw
} from 'lucide-react';
import { VOICES } from '../data/voices';
import { VISUAL_STYLES } from '../data/visualStyles';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { useVideoSettings } from '../state/videoSettings';
import { getAuthToken, updateUserSettings, exportUserData } from '../utils/authClient';

const DEFAULT_PREFS = {
  voiceId: 'adam',
  visualStyle: 'cinematic',
  language: 'Hinglish',
  aspectRatio: '9:16',
  pacingMode: 'viral',
  auto4K: false,
  frameRate: '60',
  autoSubtitles: true,
  subtitlePreset: 'hormozi',
  audioDuckingDepth: '-18',
  enableSfx: true,
  defaultPrivacy: 'public',
  autoPinComment: true,
  autoSeoTags: true
};

export default function SettingsPage({ user }) {
  const { isMobile } = useBreakpoint();
  const { updateSettings: updateVideoSettings } = useVideoSettings();
  const [activeTab, setActiveTab] = useState('ai');

  const us = user?.settings || {};

  // Studio & AI Defaults
  const [defaultVoice, setDefaultVoice] = useState(us.voiceId || DEFAULT_PREFS.voiceId);
  const [defaultStyle, setDefaultStyle] = useState(us.visualStyle || DEFAULT_PREFS.visualStyle);
  const [defaultLang, setDefaultLang] = useState(us.language || DEFAULT_PREFS.language);
  const [defaultAspect, setDefaultAspect] = useState(us.aspectRatio || DEFAULT_PREFS.aspectRatio);
  const [pacingMode, setPacingMode] = useState(us.pacingMode || DEFAULT_PREFS.pacingMode);

  // Render, Subtitles & Audio
  const [auto4K, setAuto4K] = useState(Boolean(us.auto4K));
  const [frameRate, setFrameRate] = useState(String(us.frameRate || DEFAULT_PREFS.frameRate));
  const [autoSubtitles, setAutoSubtitles] = useState(us.autoSubtitles !== false);
  const [subtitlePreset, setSubtitlePreset] = useState(us.subtitlePreset || DEFAULT_PREFS.subtitlePreset);
  const [audioDuckingDepth, setAudioDuckingDepth] = useState(String(us.audioDuckingDepth || DEFAULT_PREFS.audioDuckingDepth));
  const [enableSfx, setEnableSfx] = useState(us.enableSfx !== false);

  // Publishing & SEO
  const [defaultPrivacy, setDefaultPrivacy] = useState(us.defaultPrivacy || DEFAULT_PREFS.defaultPrivacy);
  const [autoPinComment, setAutoPinComment] = useState(us.autoPinComment !== false);
  const [autoSeoTags, setAutoSeoTags] = useState(us.autoSeoTags !== false);

  // Webhooks (zero fake URLs or hardcoded secrets)
  const [webhookUrl, setWebhookUrl] = useState(us.webhookUrl || '');
  const [webhookSecret, setWebhookSecret] = useState(us.webhookSecret || '');
  const [webhookEvents, setWebhookEvents] = useState(
    Array.isArray(us.webhookEvents) && us.webhookEvents.length > 0
      ? us.webhookEvents
      : ['job.completed', 'job.failed']
  );

  // UI Status
  const [isSaving, setIsSaving] = useState(false);
  const [rotatingSecret, setRotatingSecret] = useState(false);
  const [isPingingWebhook, setIsPingingWebhook] = useState(false);
  const [webhookPingResult, setWebhookPingResult] = useState(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [notice, setNotice] = useState(null);
  const [exporting, setExporting] = useState(false);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => setNotice(prev => (prev?.message === message ? null : prev)), 5000);
  };

  useEffect(() => {
    const s = user?.settings || {};
    if (s.voiceId) setDefaultVoice(s.voiceId);
    if (s.visualStyle) setDefaultStyle(s.visualStyle);
    if (s.language) setDefaultLang(s.language);
    if (s.aspectRatio) setDefaultAspect(s.aspectRatio);
    if (s.pacingMode) setPacingMode(s.pacingMode);
    if (s.auto4K !== undefined) setAuto4K(Boolean(s.auto4K));
    if (s.frameRate) setFrameRate(String(s.frameRate));
    if (s.autoSubtitles !== undefined) setAutoSubtitles(Boolean(s.autoSubtitles));
    if (s.subtitlePreset) setSubtitlePreset(s.subtitlePreset);
    if (s.audioDuckingDepth) setAudioDuckingDepth(String(s.audioDuckingDepth));
    if (s.enableSfx !== undefined) setEnableSfx(Boolean(s.enableSfx));
    if (s.defaultPrivacy) setDefaultPrivacy(s.defaultPrivacy);
    if (s.autoPinComment !== undefined) setAutoPinComment(Boolean(s.autoPinComment));
    if (s.autoSeoTags !== undefined) setAutoSeoTags(Boolean(s.autoSeoTags));
    if (s.webhookUrl !== undefined) setWebhookUrl(s.webhookUrl || '');
    if (s.webhookSecret !== undefined) setWebhookSecret(s.webhookSecret || '');
    if (Array.isArray(s.webhookEvents)) setWebhookEvents(s.webhookEvents);
  }, [user?.updatedAt]);

  const persistAllSettings = async (overridePrefs = null) => {
    const payload = overridePrefs || {
      voiceId: defaultVoice,
      visualStyle: defaultStyle,
      language: defaultLang,
      aspectRatio: defaultAspect,
      pacingMode,
      auto4K,
      frameRate,
      autoSubtitles,
      subtitlePreset,
      audioDuckingDepth,
      enableSfx,
      defaultPrivacy,
      autoPinComment,
      autoSeoTags,
      webhookUrl: webhookUrl.trim(),
      webhookSecret: webhookSecret.trim(),
      webhookEvents
    };

    setIsSaving(true);
    try {
      await updateUserSettings(payload);
      // Sync live defaults into VideoSettingsProvider so studios & templates reflect them immediately
      const matchedStyle = VISUAL_STYLES.find(v => v.id === payload.visualStyle);
      updateVideoSettings({
        voiceId: payload.voiceId,
        visualStyle: matchedStyle?.name || payload.visualStyle,
        language: payload.language,
        aspectRatio: payload.aspectRatio,
        subtitleStyle: payload.subtitlePreset
      });
      if (typeof audioEngine?.setMuted === 'function') {
        audioEngine.setMuted(!payload.enableSfx);
      }
      audioEngine.playSfx('boom');
      showNotice('success', 'Settings saved to your BangAI account and applied across Studio workspaces.');
    } catch (err) {
      audioEngine.playSfx('error');
      showNotice('error', err.message || 'Could not save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = (e) => {
    if (e) e.preventDefault();
    persistAllSettings(null);
  };

  const handleResetDefaults = async () => {
    if (!window.confirm('Restore studio voice, style, subtitles, and format preferences to factory defaults?')) return;
    setDefaultVoice(DEFAULT_PREFS.voiceId);
    setDefaultStyle(DEFAULT_PREFS.visualStyle);
    setDefaultLang(DEFAULT_PREFS.language);
    setDefaultAspect(DEFAULT_PREFS.aspectRatio);
    setPacingMode(DEFAULT_PREFS.pacingMode);
    setAuto4K(DEFAULT_PREFS.auto4K);
    setFrameRate(DEFAULT_PREFS.frameRate);
    setAutoSubtitles(DEFAULT_PREFS.autoSubtitles);
    setSubtitlePreset(DEFAULT_PREFS.subtitlePreset);
    setAudioDuckingDepth(DEFAULT_PREFS.audioDuckingDepth);
    setEnableSfx(DEFAULT_PREFS.enableSfx);
    setDefaultPrivacy(DEFAULT_PREFS.defaultPrivacy);
    setAutoPinComment(DEFAULT_PREFS.autoPinComment);
    setAutoSeoTags(DEFAULT_PREFS.autoSeoTags);
    await persistAllSettings({
      ...DEFAULT_PREFS,
      webhookUrl: webhookUrl.trim(),
      webhookSecret: webhookSecret.trim(),
      webhookEvents
    });
  };

  const handleRotateWebhookSecret = async () => {
    setRotatingSecret(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=rotate-webhook-secret', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: '{}'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not rotate signing secret.');
      setWebhookSecret(data.webhookSecret || '');
      showNotice('success', 'Generated new HMAC-SHA256 webhook signing secret.');
      audioEngine.playSfx('success');
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleSendWebhookTest = async () => {
    setIsPingingWebhook(true);
    setWebhookPingResult(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=test-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim(), webhookSecret: webhookSecret.trim() })
      });
      const data = await res.json().catch(() => ({}));
      setWebhookPingResult({
        success: Boolean(data.success),
        message: data.message || data.error || `HTTP ${res.status}`,
        latencyMs: data.latencyMs || 0
      });
      audioEngine.playSfx(data.success ? 'success' : 'error');
    } catch (err) {
      setWebhookPingResult({ success: false, message: err.message, latencyMs: 0 });
    } finally {
      setIsPingingWebhook(false);
    }
  };

  const handleClearCaches = () => {
    localStorage.removeItem('bangai_pending_prompt');
    localStorage.removeItem('bangai_voice_cache');
    audioEngine.playSfx('click');
    showNotice('success', 'Cleared local prompt drafts and cached audio preview buffers.');
  };

  const handleExportAccountBundle = async () => {
    setExporting(true);
    try {
      const bundle = await exportUserData();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bangai-settings-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice('success', 'Downloaded your complete studio & account JSON export.');
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setExporting(false);
    }
  };

  const toggleWebhookEvent = (evtName) => {
    setWebhookEvents(prev =>
      prev.includes(evtName) ? prev.filter(x => x !== evtName) : [...prev, evtName]
    );
  };

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px',
    padding: isMobile ? '18px 14px' : '26px'
  };

  const inputStyle = {
    width: '100%',
    background: 'var(--bg-input)',
    border: '1px solid var(--border-medium)',
    borderRadius: '10px',
    padding: '10px 12px',
    fontSize: '13px',
    color: 'var(--text-primary)',
    outline: 'none'
  };

  return (
    <form onSubmit={handleSave} style={{ maxWidth: '1080px', margin: '0 auto', padding: isMobile ? '20px 14px 72px' : '36px 24px 96px', width: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '22px' }}>
        <div>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '5px 12px',
            borderRadius: '99px', background: 'rgba(255,79,0,0.1)', border: '1px solid rgba(255,79,0,0.28)',
            color: '#ff6d2b', fontSize: '11.5px', fontWeight: 700, marginBottom: '10px'
          }}>
            <Settings size={13} />
            <span>STUDIO CONFIGURATION</span>
          </div>
          <h1 className="font-display" style={{ fontSize: 'clamp(24px, 4vw, 32px)', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Studio Settings & Webhooks
          </h1>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '5px 0 0' }}>
            Preferences saved here sync to MongoDB Atlas and apply across Dashboard Director & Templates.
          </p>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="btn-glow"
          style={{ padding: '10px 20px', fontSize: '13px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '7px', width: isMobile ? '100%' : 'auto', justifyContent: 'center' }}
        >
          {isSaving ? <RefreshCw size={14} className="spin-animation" /> : <Save size={14} />}
          <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      {/* Inline Status Notice */}
      {notice && (
        <div style={{
          marginBottom: '18px', padding: '12px 16px', borderRadius: '12px',
          background: notice.type === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
          border: `1px solid ${notice.type === 'success' ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}`,
          color: notice.type === 'success' ? '#10b981' : '#f87171',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', fontWeight: 600
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {notice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{notice.message}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}><X size={15} /></button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '22px' }}>
        {[
          { id: 'ai', label: 'AI & Format Defaults', icon: Sliders },
          { id: 'video', label: 'Render, Subtitles & Audio', icon: Film },
          { id: 'social', label: 'YouTube Defaults', icon: Share2 },
          { id: 'webhooks', label: 'Event Webhooks', icon: Webhook },
          { id: 'data', label: 'Workspace & Reset', icon: ShieldCheck }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => { audioEngine.playSfx('click'); setActiveTab(tab.id); }}
              style={{
                padding: '9px 14px', borderRadius: '10px', cursor: 'pointer',
                background: isActive ? 'var(--text-primary)' : 'var(--bg-card)',
                color: isActive ? 'var(--bg-app)' : 'var(--text-secondary)',
                border: `1px solid ${isActive ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '7px'
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI & FORMAT DEFAULTS */}
      {activeTab === 'ai' && (
        <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Default AI Voice Narrator</label>
              <select value={defaultVoice} onChange={(e) => setDefaultVoice(e.target.value)} style={inputStyle}>
                {VOICES.map(v => (
                  <option key={v.id} value={v.id}>{v.name} — {v.tone}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Default Visual Direction Style</label>
              <select value={defaultStyle} onChange={(e) => setDefaultStyle(e.target.value)} style={inputStyle}>
                {VISUAL_STYLES.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.tagline})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Default Script & Narration Language</label>
              <select value={defaultLang} onChange={(e) => setDefaultLang(e.target.value)} style={inputStyle}>
                <option value="English">English (Global)</option>
                <option value="Hinglish">Hinglish (Devanagari + English)</option>
                <option value="Hindi">Pure Hindi</option>
                <option value="Spanish">Spanish</option>
                <option value="French">French</option>
                <option value="German">German</option>
                <option value="Japanese">Japanese</option>
                <option value="Portuguese">Portuguese</option>
                <option value="Arabic">Arabic</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Editing Pacing Preset</label>
              <select value={pacingMode} onChange={(e) => setPacingMode(e.target.value)} style={inputStyle}>
                <option value="viral">Viral Retention (Fast 2–3s Cuts)</option>
                <option value="balanced">Balanced Storytelling</option>
                <option value="cinematic">Slow Atmospheric Documentary</option>
              </select>
            </div>
          </div>

          <div style={{ paddingTop: '16px', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>Default Aspect Ratio</div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '12px' }}>
              {[
                { id: '9:16', title: '9:16 Vertical', desc: 'Shorts, Reels & TikTok', icon: Smartphone },
                { id: '16:9', title: '16:9 Widescreen', desc: 'YouTube Standard', icon: Monitor },
                { id: '1:1', title: '1:1 Square', desc: 'Social Feed & Ads', icon: Square }
              ].map((fmt) => {
                const Icon = fmt.icon;
                const active = defaultAspect === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setDefaultAspect(fmt.id)}
                    style={{
                      textAlign: 'left', padding: '14px', borderRadius: '12px', cursor: 'pointer',
                      background: active ? 'rgba(255,79,0,0.09)' : 'var(--bg-input)',
                      border: `1.5px solid ${active ? '#ff4f00' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13px', color: active ? '#ff6d2b' : 'var(--text-primary)' }}>
                      <Icon size={15} />
                      <span>{fmt.title}</span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>{fmt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RENDER, SUBTITLES & AUDIO */}
      {activeTab === 'video' && (
        <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>Default AI Director 4K Output</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Requests 4K upscale on new AI Director generations (95 Cr vs 75 Cr 1080p standard).
              </div>
            </div>
            <input type="checkbox" checked={auto4K} onChange={(e) => setAuto4K(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#ff4f00' }} />
          </label>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>Burn-In Dynamic Captions Automatically</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Applies styled word-synced captions inside Template & Studio renders.
              </div>
            </div>
            <input type="checkbox" checked={autoSubtitles} onChange={(e) => setAutoSubtitles(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#ff4f00' }} />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Default Subtitle Preset</label>
              <select value={subtitlePreset} onChange={(e) => setSubtitlePreset(e.target.value)} style={inputStyle}>
                <option value="hormozi">Hormozi Bold Pop</option>
                <option value="mrbeast-viral">MrBeast Viral Gold</option>
                <option value="punchy">Punchy High-Contrast</option>
                <option value="clean">Minimal Clean Sans</option>
                <option value="cinematic">Cinema Serif</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Target Frame Rate</label>
              <select value={frameRate} onChange={(e) => setFrameRate(e.target.value)} style={inputStyle}>
                <option value="30">30 FPS (Standard)</option>
                <option value="60">60 FPS (Smooth Motion)</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>BGM Auto-Ducking Depth</label>
              <select value={audioDuckingDepth} onChange={(e) => setAudioDuckingDepth(e.target.value)} style={inputStyle}>
                <option value="-12">-12 dB (Subtle)</option>
                <option value="-18">-18 dB (Recommended)</option>
                <option value="-24">-24 dB (Crisp Speech Priority)</option>
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)', cursor: 'pointer', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>Interactive Studio UI Sound Effects</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>Subtle audio feedback on button clicks and completion events.</div>
            </div>
            <input type="checkbox" checked={enableSfx} onChange={(e) => setEnableSfx(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#ff4f00' }} />
          </label>
        </div>
      )}

      {/* TAB 3: YOUTUBE DEFAULTS */}
      {activeTab === 'social' && (
        <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Default YouTube Upload Visibility</label>
            <select value={defaultPrivacy} onChange={(e) => setDefaultPrivacy(e.target.value)} style={{ ...inputStyle, maxWidth: '320px' }}>
              <option value="public">Public (Go Live Immediately)</option>
              <option value="unlisted">Unlisted (Review First)</option>
              <option value="private">Private (Creator Only)</option>
            </select>
          </div>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', cursor: 'pointer' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>Auto-Generate SEO Titles, Descriptions & Hashtags</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>Appends structured metadata tags during automated publishing.</div>
            </div>
            <input type="checkbox" checked={autoSeoTags} onChange={(e) => setAutoSeoTags(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#ff4f00' }} />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', cursor: 'pointer' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>Auto-Pin Engagement Hook Comment</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>Posts a question hook on supported upload workflows.</div>
            </div>
            <input type="checkbox" checked={autoPinComment} onChange={(e) => setAutoPinComment(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#ff4f00' }} />
          </label>
        </div>
      )}

      {/* TAB 4: REAL EVENT WEBHOOKS */}
      {activeTab === 'webhooks' && (
        <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Developer Event Webhooks</h2>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                Signed HMAC-SHA256 POST notifications delivered when jobs complete or fail (Studio Agency tier).
              </p>
            </div>
            <button
              type="button"
              onClick={handleSendWebhookTest}
              disabled={isPingingWebhook}
              className="btn-outline"
              style={{ padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              {isPingingWebhook ? <RefreshCw size={13} className="spin-animation" /> : <Send size={13} />}
              <span>{isPingingWebhook ? 'Testing...' : 'Send Live Test Ping'}</span>
            </button>
          </div>

          {webhookPingResult && (
            <div style={{
              padding: '12px 14px', borderRadius: '10px', fontSize: '12.5px', fontWeight: 600,
              background: webhookPingResult.success ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
              border: `1px solid ${webhookPingResult.success ? '#10b981' : '#ef4444'}`,
              color: webhookPingResult.success ? '#10b981' : '#f87171'
            }}>
              {webhookPingResult.message}{webhookPingResult.latencyMs ? ` (${webhookPingResult.latencyMs}ms)` : ''}
            </div>
          )}

          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>HTTPS Endpoint URL</label>
            <input
              type="url"
              placeholder="https://your-server.example.com/webhooks/bangai"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              style={{ ...inputStyle, fontFamily: 'JetBrains Mono, monospace' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>HMAC Signing Secret</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                readOnly
                placeholder="No signing secret generated yet — click Generate"
                value={webhookSecret}
                style={{ ...inputStyle, flex: 1, minWidth: '220px', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-secondary)' }}
              />
              <button
                type="button"
                disabled={!webhookSecret}
                onClick={() => { navigator.clipboard.writeText(webhookSecret); setCopiedSecret(true); setTimeout(() => setCopiedSecret(false), 2000); }}
                className="btn-outline"
                style={{ padding: '8px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {copiedSecret ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                disabled={rotatingSecret}
                onClick={handleRotateWebhookSecret}
                className="btn-outline"
                style={{ padding: '8px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Key size={13} />
                <span>{rotatingSecret ? 'Rotating...' : (webhookSecret ? 'Rotate Secret' : 'Generate Secret')}</span>
              </button>
            </div>
          </div>

          <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700 }}>Subscribed Events</div>
            {[
              { id: 'job.completed', desc: 'Delivered when a Template, Thumbnail, AI Director, or Stock Studio job finishes.' },
              { id: 'job.failed', desc: 'Delivered when a background render fails and triggers credit refund.' }
            ].map(ev => (
              <label key={ev.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={webhookEvents.includes(ev.id)}
                  onChange={() => toggleWebhookEvent(ev.id)}
                  style={{ width: '17px', height: '17px', accentColor: '#ff4f00', marginTop: '2px' }}
                />
                <div>
                  <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12.5px', fontWeight: 700 }}>{ev.id}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{ev.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: WORKSPACE & RESET */}
      {activeTab === 'data' && (
        <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14.5px' }}>Restore Default Studio Preferences</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Resets voice, style, aspect ratio, and subtitle settings immediately in MongoDB.
              </div>
            </div>
            <button type="button" onClick={handleResetDefaults} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px', color: '#f87171', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <RotateCcw size={13} />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14.5px' }}>Clear Local Prompt Drafts & Voice Buffer</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Frees temporary browser caches without affecting saved account data.
              </div>
            </div>
            <button type="button" onClick={handleClearCaches} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px' }}>
              Clear Session Cache
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '14.5px' }}>Export Account & Preferences Bundle (JSON)</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Download your complete MongoDB preferences, ledger, and workspace data.
              </div>
            </div>
            <button type="button" disabled={exporting} onClick={handleExportAccountBundle} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Download size={13} />
              <span>{exporting ? 'Exporting...' : 'Export JSON'}</span>
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
