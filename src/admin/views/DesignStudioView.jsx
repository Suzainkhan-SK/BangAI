import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles, Key, Music, Mic2, Type, Upload, Trash2, Check, RefreshCw, Play, Square,
  ShieldCheck, AlertTriangle, Plus, CheckCircle2, Settings, Volume2, Loader2, Search, Zap
} from 'lucide-react';
import { adminService } from '../adminService';
import voiceCatalogMeta from '../../data/voiceCatalogMeta.json';
import { getAllVoices, loadJson2VideoVoices } from '../../data/voices';
import { MUSIC_TRACKS } from '../../data/musicTracks';
import {
  SUBTITLE_STYLES,
  SUBTITLE_FONTS,
  SUBTITLE_POSITIONS,
  SUBTITLE_ANIMATIONS,
  SLIDE_DIRECTIONS
} from '../../data/subtitleStyles';
import { normalizeSubtitleStyle, normalizeSubtitlePosition, normalizeHex6 } from '../../lib/json2videoSubtitles';
import SubtitleLivePreview from '../../components/Studio/SubtitleLivePreview';
import { invalidateDesignStudioCatalog } from '../../hooks/useDesignStudioCatalog';

export default function DesignStudioView() {
  const [activeTab, setActiveTab] = useState('keys'); // 'keys' | 'music' | 'voices' | 'subtitles'
  const [loading, setLoading] = useState(true);
  const [adminData, setAdminData] = useState(null);
  const [toast, setToast] = useState(null);

  // Keys state
  const [repairingService, setRepairingService] = useState(null);
  const [newJ2vKeysText, setNewJ2vKeysText] = useState('');
  const [newZvidKeysText, setNewZvidKeysText] = useState('');
  const [addingKeys, setAddingKeys] = useState(false);

  // Music Vault state
  const [musicTitle, setMusicTitle] = useState('');
  const [musicMood, setMusicMood] = useState('Commercial-Safe');
  const [musicCategory, setMusicCategory] = useState('viral');
  const [musicBpm, setMusicBpm] = useState('120 BPM');
  const [musicUrlInput, setMusicUrlInput] = useState('');
  const [musicUploading, setMusicUploading] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState(null);
  const musicFileRef = useRef(null);
  const audioRef = useRef(null);

  // Voices state
  const [voiceSearch, setVoiceSearch] = useState('');
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [voiceForm, setVoiceForm] = useState({
    id: '', name: '', provider: 'elevenlabs', tier: 'starter', category: 'storytelling',
    language: 'Hindi', badge: 'Creator Featured', flag: '🇮🇳 Hindi'
  });
  const [savingVoice, setSavingVoice] = useState(false);

  // Subtitles & Global Settings state
  const [subForm, setSubForm] = useState({ ...SUBTITLE_STYLES[0] });
  const [validatingZvid, setValidatingZvid] = useState(false);
  const [zvidValidationResult, setZvidValidationResult] = useState(null);
  const [savingSubPreset, setSavingSubPreset] = useState(false);
  const [studioSettings, setStudioSettings] = useState({
    defaultVoiceId: 'pNInz6obpgDQGcFmaJgB',
    defaultMusicId: 'mystery2',
    defaultSubtitlePresetId: 'mrbeast-viral',
    defaultMusicVolume: 0.25,
    byomEnabled: true,
    shortsRemixEnabled: true,
    cc0SearchEnabled: true
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchAll = async () => {
    setLoading(true);
    try {
      const res = await adminService.getDesignStudioAdmin();
      if (res?.success) {
        setAdminData(res);
        if (res.settings) setStudioSettings(prev => ({ ...prev, ...res.settings }));
      } else {
        showToast(res?.error || 'Failed to load Design Studio data', 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    loadJson2VideoVoices().then(() => setCatalogLoaded(true));
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  // ─── KEY HANDLERS ───────────────────────────────────────────────
  const handleRepairKeys = async (service, purgeDead = false) => {
    setRepairingService(`${service}-${purgeDead ? 'purge' : 'probe'}`);
    try {
      const res = await adminService.repairDesignKeys(service, purgeDead);
      if (res?.success) {
        const s = res.summary || {};
        showToast(
          `Verified! J2V Healthy: ${s.healthyJ2v} (Purged: ${s.purgedJ2v}) • Zvid Healthy: ${s.healthyZvid} (Purged: ${s.purgedZvid})`
        );
        await fetchAll();
      } else {
        showToast(res?.error || 'Key check failed', 'error');
      }
    } finally {
      setRepairingService(null);
    }
  };

  const handleAppendKeys = async (provider) => {
    const rawText = provider === 'j2v' ? newJ2vKeysText : newZvidKeysText;
    const list = rawText.split(/[\n,\s]+/).map(s => s.trim()).filter(Boolean);
    if (!list.length) return showToast('Paste at least 1 API key first', 'error');
    setAddingKeys(true);
    try {
      const res = provider === 'j2v'
        ? await adminService.appendJ2vKeys('all', list)
        : await adminService.appendZvidKeys('all', list);
      if (res?.success) {
        showToast(`Added ${list.length} ${provider === 'j2v' ? 'JSON2Video' : 'Zvid'} key(s) & synced live!`);
        if (provider === 'j2v') setNewJ2vKeysText('');
        else setNewZvidKeysText('');
        await handleRepairKeys(provider === 'j2v' ? 'json2video' : 'zvid', false);
      } else {
        showToast(res?.error || 'Failed to append keys', 'error');
      }
    } finally {
      setAddingKeys(false);
    }
  };

  const handleRemoveSingleKey = async (provider, key) => {
    setAddingKeys(true);
    try {
      const res = provider === 'j2v'
        ? await adminService.removeJ2vKeys('all', [key])
        : await adminService.removeZvidKeys('all', [key]);
      if (res?.success) {
        showToast('Removed key from vault & synced workflows.');
        await fetchAll();
      } else {
        showToast(res?.error || 'Failed to remove key', 'error');
      }
    } finally {
      setAddingKeys(false);
    }
  };

  // ─── MUSIC VAULT HANDLERS ───────────────────────────────────────
  const handleAdminUploadAudio = async (file) => {
    if (!file) return;
    setMusicUploading(true);
    try {
      const title = musicTitle.trim() || file.name.replace(/\.[^/.]+$/, '');
      let measuredSec = 45;
      try {
        const u = URL.createObjectURL(file);
        measuredSec = await new Promise((resolve) => {
          const a = new Audio(u);
          a.onloadedmetadata = () => { URL.revokeObjectURL(u); resolve(Math.round(a.duration || 45)); };
          a.onerror = () => { URL.revokeObjectURL(u); resolve(45); };
        });
      } catch (_) {}

      const r2Ready = Boolean(adminData?.capabilities?.r2Configured);
      if (r2Ready) {
        const pres = await adminService.uploadDesignMusic({
          actionMode: 'presign',
          name: title,
          filename: file.name,
          mimeType: file.type || 'audio/mpeg',
          durationSec: measuredSec,
          mood: musicMood,
          category: musicCategory,
          bpm: musicBpm
        });
        if (!pres?.success || !pres.putUrl) throw new Error(pres?.error || 'Presign failed');
        const putRes = await fetch(pres.putUrl, {
          method: 'PUT',
          headers: { 'Content-Type': pres.contentType || 'audio/mpeg' },
          body: file
        });
        if (!putRes.ok) throw new Error(`R2 upload failed (${putRes.status})`);
        await adminService.uploadDesignMusic({ actionMode: 'confirm', trackId: pres.trackId });
      } else {
        const maxB = adminData?.capabilities?.maxUploadBytes || Math.floor(4.2 * 1024 * 1024);
        if (file.size > maxB) throw new Error(`File ${(file.size / (1024 * 1024)).toFixed(2)}MB exceeds 4.2MB Blobs limit (setup Cloudflare R2 for 30MB).`);
        const audioBase64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
          r.onerror = () => reject(new Error('Could not read file'));
          r.readAsDataURL(file);
        });
        const up = await adminService.uploadDesignMusic({
          actionMode: 'upload',
          name: title,
          filename: file.name,
          mimeType: file.type || 'audio/mpeg',
          durationSec: measuredSec,
          mood: musicMood,
          category: musicCategory,
          bpm: musicBpm,
          audioBase64
        });
        if (!up?.success) throw new Error(up?.error || 'Upload failed');
      }
      setMusicTitle('');
      if (musicFileRef.current) musicFileRef.current.value = '';
      await invalidateDesignStudioCatalog();
      await fetchAll();
      showToast(`Track "${title}" published directly to Design Studio!`);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setMusicUploading(false);
    }
  };

  const handleSaveMusicByUrl = async (e) => {
    e.preventDefault();
    if (!musicTitle.trim() || !musicUrlInput.trim()) {
      return showToast('Enter track title and HTTPS audio URL', 'error');
    }
    setMusicUploading(true);
    try {
      const res = await adminService.saveDesignMusic({
        name: musicTitle.trim(),
        audioUrl: musicUrlInput.trim(),
        mood: musicMood,
        category: musicCategory,
        bpm: musicBpm,
        enabled: true
      });
      if (res?.success) {
        setMusicTitle('');
        setMusicUrlInput('');
        await invalidateDesignStudioCatalog();
        await fetchAll();
        showToast('Track added to Design Studio Music Vault!');
      } else {
        showToast(res?.error || 'Failed to save track', 'error');
      }
    } finally {
      setMusicUploading(false);
    }
  };

  const togglePlayPreview = (track) => {
    if (playingTrackId === track.id) {
      audioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    audioRef.current?.pause();
    const url = track.previewUrl || track.audioUrl;
    if (!url) return;
    const a = new Audio(url);
    a.volume = 0.4;
    audioRef.current = a;
    setPlayingTrackId(track.id);
    a.play().catch(() => setPlayingTrackId(null));
    a.onended = () => setPlayingTrackId(null);
    a.onerror = () => setPlayingTrackId(null);
  };

  // ─── VOICE HANDLERS ─────────────────────────────────────────────
  const searchedCatalogVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    const all = getAllVoices();
    if (!q) return all.slice(0, 24);
    return all
      .filter(v => `${v.name} ${v.id} ${v.language} ${v.accent}`.toLowerCase().includes(q))
      .slice(0, 30);
  }, [voiceSearch, catalogLoaded]);

  const handleSaveVoice = async (e) => {
    e.preventDefault();
    if (!voiceForm.id.trim() || !voiceForm.name.trim()) return showToast('Voice ID and Name are required', 'error');
    setSavingVoice(true);
    try {
      const res = await adminService.saveDesignVoice(voiceForm);
      if (res?.success) {
        showToast(`Voice "${res.voice.name}" saved as ${res.voice.tier.toUpperCase()}!`);
        await invalidateDesignStudioCatalog();
        await fetchAll();
      } else {
        showToast(res?.error || 'Failed to save voice', 'error');
      }
    } finally {
      setSavingVoice(false);
    }
  };

  // ─── SUBTITLE & SETTINGS HANDLERS ───────────────────────────────
  const handleValidatePresetOnZvid = async () => {
    setValidatingZvid(true);
    setZvidValidationResult(null);
    try {
      const res = await adminService.validateZvidSubtitlePreset(subForm, 'Watch how these Zvid captions perform on production Shorts!');
      setZvidValidationResult(res);
      showToast(res?.valid ? 'Zvid Schema Validator: 100% VALID!' : `Validation failed: ${res?.message}`, res?.valid ? 'success' : 'error');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setValidatingZvid(false);
    }
  };

  const handleSaveSubtitlePreset = async () => {
    if (!subForm.name?.trim()) return showToast('Enter preset name', 'error');
    setSavingSubPreset(true);
    try {
      const res = await adminService.saveDesignSubtitlePreset(subForm);
      if (res?.success) {
        await invalidateDesignStudioCatalog();
        await fetchAll();
        showToast(`Saved Zvid subtitle preset "${res.preset.name}" cleanly!`);
      } else {
        showToast(res?.error || 'Save failed', 'error');
      }
    } finally {
      setSavingSubPreset(false);
    }
  };

  const handleSaveGlobalSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await adminService.saveDesignStudioSettings(studioSettings);
      if (res?.success) {
        await invalidateDesignStudioCatalog();
        showToast('Saved Design Studio Global Defaults!');
      } else {
        showToast(res?.error || 'Failed to save settings', 'error');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const stats = voiceCatalogMeta?.stats || { total: 23858, azure: 657, elevenlabs: 23201, tiers: { free: 679, starter: 2978, pro: 14228, vip: 5973 } };
  const mergedPresets = useMemo(() => {
    const custom = adminData?.subtitlePresets || [];
    const map = new Map(SUBTITLE_STYLES.map(s => [s.id, s]));
    custom.forEach(c => map.set(c.id, { ...SUBTITLE_STYLES[0], ...c }));
    return Array.from(map.values());
  }, [adminData]);

  return (
    <div className="admin-view-container">
      {/* Header */}
      <div className="admin-view-header">
        <div>
          <h1 className="admin-view-title">Design Studio Control Plane</h1>
          <p className="admin-view-desc">
            Manage live JSON2Video + Zvid.io API keys, publish commercial-safe Music Vault & moderate BYOM uploads, govern 23,858+ voices by plan tier, and validate 100% Zvid-supported subtitles.
          </p>
        </div>
        <button onClick={fetchAll} disabled={loading} className="admin-btn admin-btn-primary">
          {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          <span>Refresh Live State</span>
        </button>
      </div>

      {/* Live Toast */}
      {toast && (
        <div style={{
          marginBottom: 14, padding: '10px 14px', borderRadius: 10,
          background: toast.type === 'error' ? 'rgba(239,68,68,0.16)' : 'rgba(16,185,129,0.16)',
          border: `1px solid ${toast.type === 'error' ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.4)'}`,
          color: toast.type === 'error' ? '#fca5a5' : '#6ee7b7',
          fontWeight: 700, fontSize: 13
        }}>
          {toast.msg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
        {[
          { id: 'keys', label: `API Key Vault (${(adminData?.keys?.json2video?.total || 0) + (adminData?.keys?.zvid?.total || 0)})`, icon: Key },
          { id: 'music', label: `Music Vault & BYOM (${(adminData?.music?.length || 0) + MUSIC_TRACKS.length - 1})`, icon: Music },
          { id: 'voices', label: `Voices & Tiers (${stats.total.toLocaleString()})`, icon: Mic2 },
          { id: 'subtitles', label: `Zvid Subtitles & Defaults (${mergedPresets.length})`, icon: Type }
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className="admin-btn"
              style={{
                background: active ? 'linear-gradient(135deg, #6366f1, #4f46e5)' : 'var(--admin-bg-card)',
                color: active ? '#fff' : 'var(--admin-text-muted)',
                borderColor: active ? '#6366f1' : 'var(--admin-border)'
              }}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════ TAB 1: KEY VAULT (JSON2VIDEO + ZVID) ══════════════════ */}
      {activeTab === 'keys' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Summary Action Strip */}
          <div className="admin-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--admin-text-main)' }}>
                Zero Direct ElevenLabs — Unified JSON2Video Voice + Zvid Render Engine
              </div>
              <div style={{ fontSize: 12, color: 'var(--admin-text-muted)', marginTop: 4 }}>
                JSON2Video Pool: <strong>{adminData?.keys?.json2video?.total || 0} keys</strong> ({adminData?.keys?.json2video?.hasPaidKey ? 'Paid Key Active (VIP Voices Unlocked)' : 'Free Pool Active'}) •
                Zvid Render Pool: <strong>{adminData?.keys?.zvid?.total || 0} keys</strong>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={Boolean(repairingService)}
                onClick={() => handleRepairKeys('all', false)}
                className="admin-btn admin-btn-primary"
              >
                {repairingService === 'all-probe' ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                <span>Probe All Balances (Free)</span>
              </button>
              <button
                type="button"
                disabled={Boolean(repairingService)}
                onClick={() => handleRepairKeys('all', true)}
                className="admin-btn"
                style={{ background: 'rgba(239,68,68,0.16)', color: '#fca5a5', borderColor: 'rgba(239,68,68,0.35)' }}
              >
                {repairingService === 'all-purge' ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                <span>Purge 0s & Suspended Keys</span>
              </button>
            </div>
          </div>

          <div className="admin-grid admin-grid-2">
            {/* Zvid.io Key Manager */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🎬 Zvid.io Render API Keys</h3>
                <span className="admin-badge admin-badge-cyan">{adminData?.keys?.zvid?.total || 0} Keys</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="admin-input"
                  value={newZvidKeysText}
                  onChange={e => setNewZvidKeysText(e.target.value)}
                  placeholder="Paste zvid_... key(s) comma/space separated"
                />
                <button type="button" disabled={addingKeys} onClick={() => handleAppendKeys('zvid')} className="admin-btn admin-btn-primary">
                  <Plus size={14} /> Add
                </button>
              </div>
              <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(adminData?.keys?.zvid?.entries || []).map((k) => (
                  <div key={k.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--admin-border)' }}>
                    <div>
                      <div style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700 }}>{k.masked}</div>
                      <div style={{ fontSize: 11, color: k.status === 'active' ? '#34d399' : '#f87171' }}>
                        {k.status === 'active' ? `${k.balance ?? '?'} Credits Ready` : `${k.error || k.status}`}
                      </div>
                    </div>
                    <button type="button" onClick={() => handleRemoveSingleKey('zvid', k.key)} className="admin-btn" style={{ padding: '4px 8px', color: '#f87171' }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* JSON2Video Key Manager */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🎙️ JSON2Video Unified Voice Keys</h3>
                <span className="admin-badge admin-badge-cyan">{adminData?.keys?.json2video?.total || 0} Keys</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="admin-input"
                  value={newJ2vKeysText}
                  onChange={e => setNewJ2vKeysText(e.target.value)}
                  placeholder="Paste JSON2Video key(s) comma/space separated"
                />
                <button type="button" disabled={addingKeys} onClick={() => handleAppendKeys('j2v')} className="admin-btn admin-btn-primary">
                  <Plus size={14} /> Add
                </button>
              </div>
              <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(adminData?.keys?.json2video?.entries || []).slice(0, 60).map((k) => (
                  <div key={k.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--admin-border)' }}>
                    <div>
                      <div style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700 }}>
                        #{k.index + 1} • {k.masked}
                      </div>
                      <div style={{ fontSize: 11, color: k.status === 'active' ? '#34d399' : k.status === 'low' ? '#fbbf24' : '#f87171' }}>
                        {k.seconds !== null ? `${k.seconds}s quota` : 'Not yet probed'} • {k.planName}
                      </div>
                    </div>
                    <button type="button" onClick={() => handleRemoveSingleKey('j2v', k.key)} className="admin-btn" style={{ padding: '4px 8px', color: '#f87171' }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 2: MUSIC VAULT & BYOM MODERATION ══════════════════ */}
      {activeTab === 'music' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Upload / Add Track Card */}
          <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎵 Publish Commercial-Safe Music to Design Studio</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                <span className="admin-badge admin-badge-cyan">
                  Storage: {adminData?.capabilities?.r2Configured ? 'Cloudflare R2 (30MB)' : 'Netlify Blobs Day-1 (4.2MB)'}
                </span>
                <span className="admin-badge" style={{ background: adminData?.capabilities?.freesoundConfigured ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.15)', color: adminData?.capabilities?.freesoundConfigured ? '#34d399' : '#fbbf24' }}>
                  Openverse CC0 Active {adminData?.capabilities?.freesoundConfigured ? '+ Freesound CC0 Active' : '(Freesound Key Optional)'}
                </span>
              </div>
            </div>

            <div className="admin-grid admin-grid-3" style={{ gap: 10 }}>
              <input className="admin-input" placeholder="Track Name (e.g. Epic Cinematic Rise)" value={musicTitle} onChange={e => setMusicTitle(e.target.value)} />
              <input className="admin-input" placeholder="Mood (e.g. Dark & Suspense)" value={musicMood} onChange={e => setMusicMood(e.target.value)} />
              <select className="admin-select" value={musicCategory} onChange={e => setMusicCategory(e.target.value)}>
                <option value="viral">Viral / Hooks</option>
                <option value="epic">Epic & Heroic</option>
                <option value="dark">Dark & Tense</option>
                <option value="emotional">Emotional</option>
                <option value="upbeat">Upbeat & Fun</option>
                <option value="chill">Chill & Ambient</option>
                <option value="professional">Corporate / News</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input ref={musicFileRef} type="file" accept=".mp3,.wav,.m4a,.ogg,.aac,.flac,audio/*" style={{ display: 'none' }}
                onChange={e => handleAdminUploadAudio(e.target.files?.[0])} />
              <button type="button" disabled={musicUploading} onClick={() => musicFileRef.current?.click()} className="admin-btn admin-btn-primary">
                {musicUploading ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                <span>Upload Audio File Directly</span>
              </button>
              <span style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>OR link verified CC0 URL:</span>
              <form onSubmit={handleSaveMusicByUrl} style={{ display: 'flex', gap: 6, flex: 1, minWidth: 240 }}>
                <input className="admin-input" placeholder="https://.../track.mp3" value={musicUrlInput} onChange={e => setMusicUrlInput(e.target.value)} />
                <button type="submit" disabled={musicUploading} className="admin-btn">Save URL</button>
              </form>
            </div>
          </div>

          <div className="admin-grid admin-grid-2">
            {/* Admin Vault Tracks */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🏛️ Admin Music Vault ({adminData?.music?.length || 0} Custom + {MUSIC_TRACKS.length - 1} Built-in)</h3>
              {(adminData?.music || []).length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>
                  No custom Admin tracks uploaded yet — 8 self-hosted CDN tracks + Openverse CC0 are live.
                </div>
              )}
              {(adminData?.music || []).map(t => (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--admin-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" onClick={() => togglePlayPreview(t)} className="admin-btn" style={{ padding: '6px 8px' }}>
                      {playingTrackId === t.id ? <Square size={12} /> : <Play size={12} />}
                    </button>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>{t.mood} • {t.duration} • {t.storageBackend || 'URL'}</div>
                    </div>
                  </div>
                  <button type="button" onClick={async () => { await adminService.deleteDesignMusic(t.id); await invalidateDesignStudioCatalog(); await fetchAll(); }} className="admin-btn" style={{ color: '#f87171' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>

            {/* User BYOM Moderation */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🎧 User BYOM Uploads Moderation ({adminData?.byomTotal || 0} Total)</h3>
              {(adminData?.byomTracks || []).length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>No user BYOM uploads recorded yet.</div>
              )}
              {(adminData?.byomTracks || []).map(t => (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--admin-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" onClick={() => togglePlayPreview(t)} className="admin-btn" style={{ padding: '6px 8px' }}>
                      {playingTrackId === t.id ? <Square size={12} /> : <Play size={12} />}
                    </button>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 700 }}>{t.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--admin-text-muted)' }}>{t.userEmail || t.userId} • {((t.fileSize || 0) / 1024).toFixed(0)} KB</div>
                    </div>
                  </div>
                  <button type="button" onClick={async () => { await adminService.purgeByomTrack(t.id); await invalidateDesignStudioCatalog(); await fetchAll(); }} className="admin-btn" style={{ color: '#f87171' }}>
                    <Trash2 size={13} /> Purge
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 3: VOICES CATALOG & TIER GOVERNANCE ══════════════════ */}
      {activeTab === 'voices' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="admin-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div><div style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Live JSON2Video Sync</div><div style={{ fontSize: 22, fontWeight: 900 }}>{stats.total.toLocaleString()}</div></div>
            <div><div style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Free (Azure Neural + Core)</div><div style={{ fontSize: 22, fontWeight: 900, color: '#34d399' }}>{stats.tiers?.free || 679}</div></div>
            <div><div style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Starter Creator Pack</div><div style={{ fontSize: 22, fontWeight: 900, color: '#a5b4fc' }}>{stats.tiers?.starter || 2978}</div></div>
            <div><div style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Creator Pro Library</div><div style={{ fontSize: 22, fontWeight: 900, color: '#fbbf24' }}>{(stats.tiers?.pro || 14228).toLocaleString()}</div></div>
            <div><div style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>VIP (Requires Paid J2V Key)</div><div style={{ fontSize: 22, fontWeight: 900, color: '#f87171' }}>{(stats.tiers?.vip || 5973).toLocaleString()}</div></div>
          </div>

          <div className="admin-grid admin-grid-2">
            {/* Add / Override Voice Tier */}
            <form onSubmit={handleSaveVoice} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🎙️ Add or Re-Tier JSON2Video Voice</h3>
              <div className="admin-grid admin-grid-2" style={{ gap: 8 }}>
                <input className="admin-input" placeholder="Voice ID (e.g. hi-IN-MadhurNeural or ID)" value={voiceForm.id} onChange={e => setVoiceForm({ ...voiceForm, id: e.target.value })} />
                <input className="admin-input" placeholder="Display Name" value={voiceForm.name} onChange={e => setVoiceForm({ ...voiceForm, name: e.target.value })} />
                <select className="admin-select" value={voiceForm.provider} onChange={e => setVoiceForm({ ...voiceForm, provider: e.target.value })}>
                  <option value="elevenlabs">ElevenLabs (via JSON2Video)</option>
                  <option value="azure">Microsoft Azure Neural (via JSON2Video)</option>
                </select>
                <select className="admin-select" value={voiceForm.tier} onChange={e => setVoiceForm({ ...voiceForm, tier: e.target.value })}>
                  <option value="free">Free Tier (All Plans)</option>
                  <option value="starter">Starter+ Tier</option>
                  <option value="pro">Creator Pro Only</option>
                  <option value="vip">VIP (Paid Key Only)</option>
                </select>
                <input className="admin-input" placeholder="Language (e.g. Hindi)" value={voiceForm.language} onChange={e => setVoiceForm({ ...voiceForm, language: e.target.value })} />
                <input className="admin-input" placeholder="Badge (e.g. Storyteller)" value={voiceForm.badge} onChange={e => setVoiceForm({ ...voiceForm, badge: e.target.value })} />
              </div>
              <button type="submit" disabled={savingVoice} className="admin-btn admin-btn-primary">
                {savingVoice ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                <span>Save & Sync Voice Tier</span>
              </button>

              <div style={{ marginTop: 8, fontWeight: 700, fontSize: 12 }}>Admin Curated Voices ({adminData?.voices?.length || 0}):</div>
              {(adminData?.voices || []).map(v => (
                <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--admin-border)' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>{v.name} <span style={{ color: '#a5b4fc', fontSize: 10 }}>({v.tier})</span></div>
                    <div style={{ fontSize: 10.5, fontFamily: 'monospace', color: 'var(--admin-text-muted)' }}>{v.id} • {v.provider}</div>
                  </div>
                  <button type="button" onClick={async () => { await adminService.deleteDesignVoice(v.id); await invalidateDesignStudioCatalog(); await fetchAll(); }} className="admin-btn" style={{ color: '#f87171' }}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </form>

            {/* Quick Voice Explorer to Pick Any of 23.8K */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🔎 Quick Assign From 23,858 Synced Voices</h3>
              <input className="admin-input" placeholder="Search by name, Hindi, Azure, Neural, or ID..." value={voiceSearch} onChange={e => setVoiceSearch(e.target.value)} />
              <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {searchedCatalogVoices.map(v => (
                  <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.025)', border: '1px solid var(--admin-border)' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--admin-text-muted)' }}>{v.provider} • {v.tier} • {v.language}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVoiceForm({
                        id: v.id,
                        name: v.name,
                        provider: v.provider || 'elevenlabs',
                        tier: v.tier || 'starter',
                        category: v.category || 'storytelling',
                        language: v.language || 'English',
                        badge: v.badge || 'Curated',
                        flag: v.flag || '🌍'
                      })}
                      className="admin-btn"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                    >
                      Edit Tier
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 4: ZVID SUBTITLE PRESETS & DEFAULTS ══════════════════ */}
      {activeTab === 'subtitles' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="admin-grid admin-grid-2">
            {/* Left: Zvid Subtitle Builder + Validator */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>✨ Zvid.io Subtitle Preset Studio</h3>
                <select
                  className="admin-select"
                  value={subForm.id}
                  onChange={e => {
                    const hit = mergedPresets.find(p => p.id === e.target.value);
                    if (hit) setSubForm({ ...hit });
                  }}
                  style={{ width: 'auto', minWidth: 190 }}
                >
                  {mergedPresets.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({normalizeSubtitleStyle(p.animation || p.style)})</option>
                  ))}
                </select>
              </div>

              <div className="admin-grid admin-grid-2" style={{ gap: 8 }}>
                <input className="admin-input" placeholder="Preset ID" value={subForm.id || ''} onChange={e => setSubForm({ ...subForm, id: e.target.value })} />
                <input className="admin-input" placeholder="Preset Name" value={subForm.name || ''} onChange={e => setSubForm({ ...subForm, name: e.target.value })} />
                <select className="admin-select" value={normalizeSubtitleStyle(subForm.animation || subForm.style)} onChange={e => setSubForm({ ...subForm, animation: e.target.value, style: e.target.value })}>
                  {SUBTITLE_ANIMATIONS.map(a => <option key={a.id} value={a.id}>{a.name} ({a.id})</option>)}
                </select>
                <select className="admin-select" value={subForm.fontFamily || 'Poppins'} onChange={e => setSubForm({ ...subForm, fontFamily: e.target.value })}>
                  {SUBTITLE_FONTS.map(f => <option key={f.id} value={f.family}>{f.name}</option>)}
                </select>
                <select className="admin-select" value={normalizeSubtitlePosition(subForm.position)} onChange={e => setSubForm({ ...subForm, position: e.target.value })}>
                  {SUBTITLE_POSITIONS.map(p => <option key={p.id} value={p.value}>{p.name}</option>)}
                </select>
                {normalizeSubtitleStyle(subForm.animation || subForm.style) === 'slide' ? (
                  <select className="admin-select" value={subForm.direction || 'up'} onChange={e => setSubForm({ ...subForm, direction: e.target.value })}>
                    {SLIDE_DIRECTIONS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                ) : (
                  <input className="admin-input" type="number" min={48} max={110} value={subForm.fontSize || 76} onChange={e => setSubForm({ ...subForm, fontSize: Number(e.target.value) })} />
                )}
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ fontSize: 11 }}>Active Word <input type="color" value={normalizeHex6(subForm.wordColor, '#FFE600')} onChange={e => setSubForm({ ...subForm, wordColor: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Text <input type="color" value={normalizeHex6(subForm.lineColor, '#FFFFFF')} onChange={e => setSubForm({ ...subForm, lineColor: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Stroke <input type="color" value={normalizeHex6(subForm.outlineColor, '#000000')} onChange={e => setSubForm({ ...subForm, outlineColor: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Pill Highlight <input type="color" value={normalizeHex6(subForm.activeWordBackground, '#16A34A')} onChange={e => setSubForm({ ...subForm, activeWordBackground: e.target.value })} /></label>
                <button type="button" onClick={() => setSubForm({ ...subForm, activeWordBackground: '', boxColor: '' })} className="admin-btn" style={{ padding: '4px 8px', fontSize: 10 }}>Clear Boxes</button>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" disabled={validatingZvid} onClick={handleValidatePresetOnZvid} className="admin-btn admin-btn-primary">
                  {validatingZvid ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />}
                  <span>Validate Live Against Zvid API (Free)</span>
                </button>
                <button type="button" disabled={savingSubPreset} onClick={handleSaveSubtitlePreset} className="admin-btn">
                  {savingSubPreset ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />}
                  <span>Save Preset to Catalog</span>
                </button>
              </div>

              {zvidValidationResult && (
                <div style={{
                  padding: 10, borderRadius: 8, fontSize: 11.5,
                  background: zvidValidationResult.valid ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.14)',
                  border: `1px solid ${zvidValidationResult.valid ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.4)'}`
                }}>
                  <strong>Zvid Response (HTTP {zvidValidationResult.httpStatus}):</strong> {zvidValidationResult.message}
                  {zvidValidationResult.compiledSubtitle && (
                    <pre style={{ marginTop: 6, fontSize: 10, maxHeight: 140, overflow: 'auto', opacity: 0.9 }}>
                      {JSON.stringify(zvidValidationResult.compiledSubtitle, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>

            {/* Right: Live 9:16 Safe-Zone Simulator */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>📱 Live 9:16 Safe-Zone Simulator</h3>
                <span className="admin-badge admin-badge-cyan">1080 × 1920 ZVID</span>
              </div>
              <SubtitleLivePreview subtitleSettings={subForm} customFrameWidth={230} />
            </div>
          </div>

          {/* Global Design Studio Defaults */}
          <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>⚙️ Global Design Studio Governance & Defaults</h3>
            <div className="admin-grid admin-grid-3" style={{ gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Default Voice ID</label>
                <input className="admin-input" value={studioSettings.defaultVoiceId} onChange={e => setStudioSettings({ ...studioSettings, defaultVoiceId: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Default Music ID</label>
                <input className="admin-input" value={studioSettings.defaultMusicId} onChange={e => setStudioSettings({ ...studioSettings, defaultMusicId: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--admin-text-muted)' }}>Default Music Volume ({Math.round((studioSettings.defaultMusicVolume || 0.25) * 100)}%)</label>
                <input type="range" min={0} max={0.5} step={0.05} value={studioSettings.defaultMusicVolume ?? 0.25} onChange={e => setStudioSettings({ ...studioSettings, defaultMusicVolume: parseFloat(e.target.value) })} style={{ width: '100%' }} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={studioSettings.byomEnabled !== false} onChange={e => setStudioSettings({ ...studioSettings, byomEnabled: e.target.checked })} />
                Allow Bring Your Own Music (BYOM)
              </label>
              <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={studioSettings.shortsRemixEnabled !== false} onChange={e => setStudioSettings({ ...studioSettings, shortsRemixEnabled: e.target.checked })} />
                Allow YouTube Shorts Remix Ready Mode
              </label>
              <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={studioSettings.cc0SearchEnabled !== false} onChange={e => setStudioSettings({ ...studioSettings, cc0SearchEnabled: e.target.checked })} />
                Enable Live Openverse/Freesound CC0 Search
              </label>
              <button type="button" disabled={savingSettings} onClick={handleSaveGlobalSettings} className="admin-btn admin-btn-primary">
                {savingSettings ? <Loader2 size={14} className="spin" /> : <Settings size={14} />}
                <span>Save Global Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
