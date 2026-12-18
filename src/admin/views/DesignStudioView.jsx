import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles, Key, Music, Mic2, Type, Upload, Trash2, Check, RefreshCw, Play, Square,
  ShieldCheck, AlertTriangle, Plus, CheckCircle2, Settings, Volume2, Loader2, Search,
  Zap, Eye, Copy, Film, Sliders, Radio, ShieldAlert
} from 'lucide-react';
import { adminService } from '../adminService';
import voiceCatalogMeta from '../../data/voiceCatalogMeta.json';
import { getAllVoices, loadJson2VideoVoices, DEFAULT_VOICE_MODEL } from '../../data/voices';
import { MUSIC_TRACKS } from '../../data/musicTracks';
import {
  SUBTITLE_STYLES,
  SUBTITLE_FONTS,
  SUBTITLE_POSITIONS,
  SUBTITLE_ANIMATIONS,
  SLIDE_DIRECTIONS
} from '../../data/subtitleStyles';
import {
  normalizeSubtitleStyle,
  normalizeSubtitlePosition,
  normalizeHex6,
  WORD_SPACING_OPTIONS,
  normalizeWordSpacing
} from '../../lib/json2videoSubtitles';
import { base64ToBlobUrl } from '../../lib/voicePreview';
import SubtitleLivePreview from '../../components/Studio/SubtitleLivePreview';
import VoiceSpeedControl from '../../components/Studio/VoiceSpeedControl';
import VoiceEngineControls from '../../components/Studio/VoiceEngineControls';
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
  const [keySearch, setKeySearch] = useState('');
  const [keyFilter, setKeyFilter] = useState('all'); // 'all' | 'active' | 'low' | 'exhausted' | 'paid'
  const [showAllJ2vKeys, setShowAllJ2vKeys] = useState(false);

  // Music Vault state
  const [musicInputMode, setMusicInputMode] = useState('upload'); // 'upload' | 'url'
  const [musicSearch, setMusicSearch] = useState('');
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
  const [voiceTierFilter, setVoiceTierFilter] = useState('all'); // 'all' | 'free' | 'starter' | 'pro' | 'vip'
  const [voiceProviderFilter, setVoiceProviderFilter] = useState('all'); // 'all' | 'azure' | 'elevenlabs'
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [auditioningVoiceId, setAuditioningVoiceId] = useState(null);
  const [playingVoiceId, setPlayingVoiceId] = useState(null);
  const [adminAuditionSpeed, setAdminAuditionSpeed] = useState(1.05);
  const [voiceForm, setVoiceForm] = useState({
    id: '', name: '', provider: 'elevenlabs', tier: 'starter', category: 'storytelling',
    language: 'Hindi', badge: 'Creator Featured', flag: '🇮🇳 Hindi'
  });
  const [savingVoice, setSavingVoice] = useState(false);

  // Subtitles & Global Settings state
  const [subForm, setSubForm] = useState({ ...SUBTITLE_STYLES[0], wordSpacing: 'normal' });
  const [adminSampleText, setAdminSampleText] = useState('Watch how Zvid kinetic captions skyrocket Shorts retention!');
  const [adminBackdropBg, setAdminBackdropBg] = useState('#0F172A');
  const [validatingZvid, setValidatingZvid] = useState(false);
  const [zvidValidationResult, setZvidValidationResult] = useState(null);
  const [renderingZvid, setRenderingZvid] = useState(false);
  const [adminRenderedMp4Url, setAdminRenderedMp4Url] = useState(null);
  const [savingSubPreset, setSavingSubPreset] = useState(false);
  const [studioSettings, setStudioSettings] = useState({
    defaultVoiceId: 'pNInz6obpgDQGcFmaJgB',
    defaultVoiceModel: DEFAULT_VOICE_MODEL,
    defaultEnableAudioTags: true,
    defaultVoiceSpeed: 1.10,
    defaultMusicId: 'mystery2',
    defaultSubtitlePresetId: 'mrbeast-viral',
    defaultWordSpacing: 'normal',
    defaultMusicVolume: 0.25,
    byomEnabled: true,
    shortsRemixEnabled: true,
    cc0SearchEnabled: true,
    navbarMusic: {
      enabled: true,
      playOrder: 'shuffle',
      loopPlaylist: true,
      volume: 0.32,
      sourceMode: 'all_library',
      selectedTrackIds: []
    }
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
        if (res.settings) {
          setStudioSettings(prev => ({
            ...prev,
            ...res.settings,
            navbarMusic: {
              ...(prev.navbarMusic || {}),
              ...(res.settings.navbarMusic && typeof res.settings.navbarMusic === 'object' ? res.settings.navbarMusic : {})
            }
          }));
        }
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

  const copyText = (txt, label = 'Copied') => {
    try {
      navigator.clipboard?.writeText(txt);
      showToast(`${label} copied to clipboard`);
    } catch (_) {}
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
    if (!url) return showToast('This track has no playable URL', 'error');
    const a = new Audio(url);
    a.volume = 0.45;
    audioRef.current = a;
    setPlayingTrackId(track.id);
    a.play().catch((err) => {
      setPlayingTrackId(null);
      showToast(`Could not play "${track.name}": ${err.message}`, 'error');
    });
    a.onended = () => setPlayingTrackId(null);
    a.onerror = () => {
      setPlayingTrackId(null);
      showToast(`Audio failed to load for "${track.name}"`, 'error');
    };
  };

  // ─── VOICE HANDLERS ─────────────────────────────────────────────
  const searchedCatalogVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    const all = getAllVoices();
    const filtered = all.filter(v => {
      if (voiceTierFilter !== 'all' && (v.tier || 'pro') !== voiceTierFilter) return false;
      if (voiceProviderFilter !== 'all' && v.provider !== voiceProviderFilter) return false;
      if (q && !`${v.name} ${v.id} ${v.language} ${v.accent}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return filtered.slice(0, 36);
  }, [voiceSearch, voiceTierFilter, voiceProviderFilter, catalogLoaded]);

  const handleAuditionAdminVoice = async (v) => {
    if (playingVoiceId === v.id) {
      audioRef.current?.pause();
      setPlayingVoiceId(null);
      return;
    }
    audioRef.current?.pause();
    setAuditioningVoiceId(v.id);
    setPlayingVoiceId(null);
    try {
      const urlStr = String(v.previewUrl || '');
      if (Math.abs(adminAuditionSpeed - 1.05) < 0.02 && urlStr.startsWith('https://cdn.json2video.com/') && (studioSettings.defaultVoiceModel || DEFAULT_VOICE_MODEL) === DEFAULT_VOICE_MODEL) {
        const a = new Audio(urlStr);
        a.volume = 0.85;
        audioRef.current = a;
        setPlayingVoiceId(v.id);
        await a.play();
        a.onended = () => setPlayingVoiceId(null);
        a.onerror = () => setPlayingVoiceId(null);
        return;
      }
      const res = await adminService.auditionDesignVoice({
        voiceId: v.provider === 'azure' ? v.id : (v.elevenLabsId || v.id),
        provider: v.provider,
        previewUrl: urlStr,
        speed: adminAuditionSpeed,
        voiceModel: studioSettings.defaultVoiceModel || DEFAULT_VOICE_MODEL,
        enableAudioTags: studioSettings.defaultEnableAudioTags !== false
      });
      if (!res?.success || (!res.audio && !res.audioUrl)) {
        throw new Error(res?.error || 'Could not audition voice');
      }
      const src = res.audio ? base64ToBlobUrl(res.audio, res.mimeType || 'audio/mp4') : res.audioUrl;
      const a = new Audio(src);
      a.volume = 0.85;
      audioRef.current = a;
      setPlayingVoiceId(v.id);
      await a.play();
      a.onended = () => setPlayingVoiceId(null);
      a.onerror = () => {
        setPlayingVoiceId(null);
        showToast('Audio decoder rejected stream for this voice', 'error');
      };
    } catch (e) {
      showToast(e.message || 'Voice audition failed', 'error');
      setPlayingVoiceId(null);
    } finally {
      setAuditioningVoiceId(null);
    }
  };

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
      const res = await adminService.validateZvidSubtitlePreset(subForm, adminSampleText);
      setZvidValidationResult(res);
      showToast(res?.valid ? 'Zvid Schema Validator: 100% VALID!' : `Validation failed: ${res?.message}`, res?.valid ? 'success' : 'error');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setValidatingZvid(false);
    }
  };

  const handleRenderAdminZvidClip = async () => {
    setRenderingZvid(true);
    setAdminRenderedMp4Url(null);
    try {
      const startRes = await adminService.renderZvidSubtitlePreset({
        preset: subForm,
        sampleText: adminSampleText,
        backgroundColor: adminBackdropBg
      });
      if (!startRes?.success || !startRes.jobId) {
        throw new Error(startRes?.error || 'Zvid render failed to start');
      }
      const start = Date.now();
      while (Date.now() - start < 120000) {
        await new Promise(r => setTimeout(r, 2000));
        const poll = await adminService.renderZvidSubtitlePreset({ jobId: startRes.jobId });
        if (poll?.status === 'done' && poll.videoUrl) {
          setAdminRenderedMp4Url(poll.videoUrl);
          showToast('Rendered real 1080×1920 Zvid MP4 preview!');
          return;
        }
        if (poll?.status === 'error' || poll?.success === false) {
          throw new Error(poll?.error || 'Zvid rendering failed');
        }
      }
      throw new Error('Zvid render timed out after 120s');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setRenderingZvid(false);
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

  // Computed metrics
  const j2vEntries = adminData?.keys?.json2video?.entries || [];
  const zvidEntries = adminData?.keys?.zvid?.entries || [];
  const totalZvidCredits = zvidEntries.reduce((acc, k) => acc + (Number(k.balance) || 0), 0);
  const totalJ2vSeconds = Number(
    adminData?.keys?.json2video?.totalSeconds ??
    j2vEntries.reduce((acc, k) => acc + Math.max(0, Number(k.seconds) || 0), 0)
  );
  const j2vStats = useMemo(() => {
    let active = 0, low = 0, exhausted = 0, paid = 0;
    for (const k of j2vEntries) {
      if (k.paid || k.planId > 0) paid++;
      if (k.status === 'active') active++;
      else if (k.status === 'low') low++;
      else exhausted++;
    }
    return { active, low, exhausted, paid, total: j2vEntries.length };
  }, [j2vEntries]);

  const filteredJ2vEntries = useMemo(() => {
    const q = keySearch.trim().toLowerCase();
    return j2vEntries.filter(entry => {
      if (keyFilter === 'paid' && !(entry.paid || entry.planId > 0)) return false;
      if (['active', 'low', 'exhausted'].includes(keyFilter) && entry.status !== keyFilter) return false;
      if (q && !`${entry.masked} ${entry.key} ${entry.planName}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [j2vEntries, keySearch, keyFilter]);

  const builtInMusicList = useMemo(
    () => MUSIC_TRACKS.filter(t => t.id !== 'none').map(t => ({
      id: t.id,
      name: t.name,
      mood: t.mood || t.genre,
      bpm: t.tempo || 'Studio',
      duration: t.duration || 'Built-in',
      audioUrl: t.audioUrl,
      source: 'bangai_cdn'
    })),
    []
  );

  const filteredCustomMusic = useMemo(() => {
    const q = musicSearch.trim().toLowerCase();
    const list = adminData?.music || [];
    if (!q) return list;
    return list.filter(m => `${m.name} ${m.mood} ${m.category} ${m.id}`.toLowerCase().includes(q));
  }, [adminData?.music, musicSearch]);

  const filteredBuiltInMusic = useMemo(() => {
    const q = musicSearch.trim().toLowerCase();
    if (!q) return builtInMusicList;
    return builtInMusicList.filter(m => `${m.name} ${m.mood} ${m.id}`.toLowerCase().includes(q));
  }, [builtInMusicList, musicSearch]);

  const stats = voiceCatalogMeta?.stats || { total: 23858, azure: 657, elevenlabs: 23201, tiers: { free: 679, starter: 2978, pro: 14228, vip: 5973 } };
  const mergedPresets = useMemo(() => {
    const custom = adminData?.subtitlePresets || [];
    const customIds = new Set(custom.map(c => c.id));
    const map = new Map(SUBTITLE_STYLES.map(s => [s.id, { ...s, isCustomDb: customIds.has(s.id) }]));
    custom.forEach(c => map.set(c.id, { ...SUBTITLE_STYLES[0], ...c, isCustomDb: true }));
    return Array.from(map.values());
  }, [adminData?.subtitlePresets]);

  const labelStyle = {
    display: 'block',
    fontSize: 11.5,
    fontWeight: 700,
    color: 'var(--admin-text-sub)',
    marginBottom: 6,
    letterSpacing: '0.02em'
  };

  return (
    <div className="admin-view-container">
      {/* Header */}
      <div className="admin-view-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <h1 className="admin-view-title" style={{ margin: 0 }}>Design Studio Control Plane</h1>
            <span className="admin-badge admin-badge-green">
              <span className="admin-status-dot" /> Production Engine
            </span>
          </div>
          <p className="admin-view-desc">
            Govern JSON2Video voice keys &amp; Zvid.io render keys, publish commercial-safe Music Vault &amp; moderate BYOM audio, manage 23,858+ tiered narrators, and design verified 1080×1920 Zvid subtitle presets.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => handleRepairKeys('all', false)}
            disabled={!!repairingService}
            className="admin-btn admin-btn-secondary"
          >
            {repairingService ? <Loader2 size={14} className="spin" /> : <Zap size={14} color="var(--admin-accent-amber)" />}
            <span>Probe All Keys</span>
          </button>
          <button type="button" onClick={fetchAll} disabled={loading} className="admin-btn admin-btn-primary">
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            <span>Refresh Live State</span>
          </button>
        </div>
      </div>

      {/* Live Toast */}
      {toast && (
        <div style={{
          padding: '12px 16px', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: toast.type === 'error' ? 'rgba(239,68,68,0.16)' : 'rgba(16,185,129,0.16)',
          border: `1px solid ${toast.type === 'error' ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.4)'}`,
          color: toast.type === 'error' ? '#fca5a5' : '#6ee7b7',
          fontWeight: 700, fontSize: 13
        }}>
          <span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 900 }}>✕</button>
        </div>
      )}

      {/* Top KPI Overview Strip */}
      <div className="admin-grid-4">
        <div className="admin-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--admin-text-sub)' }}>JSON2VIDEO VOICE POOL</span>
            <Key size={16} color="var(--admin-accent-cyan)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--admin-text-main)' }}>
            {j2vStats.active} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--admin-text-sub)' }}>/ {j2vStats.total} active</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="admin-badge admin-badge-cyan">{totalJ2vSeconds.toLocaleString()}s (~{Math.round(totalJ2vSeconds / 60)}m)</span>
            <span className="admin-badge admin-badge-amber">Low: {j2vStats.low}</span>
            <span className="admin-badge admin-badge-red">0s: {j2vStats.exhausted}</span>
            <span className="admin-badge admin-badge-purple">{adminData?.keys?.json2video?.hasPaidKey ? `Paid (${j2vStats.paid})` : 'Free Mode'}</span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--admin-text-sub)' }}>ZVID.IO RENDER POOL</span>
            <Film size={16} color="var(--admin-accent-green)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--admin-text-main)' }}>
            {totalZvidCredits.toLocaleString()} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--admin-text-sub)' }}>credits</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="admin-badge admin-badge-green">{zvidEntries.filter(k => k.status === 'active').length}/{zvidEntries.length} Healthy Keys</span>
            <span className="admin-badge admin-badge-cyan">1080×1920 Shorts</span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--admin-text-sub)' }}>MUSIC VAULT &amp; BYOM</span>
            <Music size={16} color="var(--admin-accent-purple)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--admin-text-main)' }}>
            {(adminData?.music?.length || 0) + builtInMusicList.length} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--admin-text-sub)' }}>curated tracks</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="admin-badge admin-badge-purple">BYOM: {adminData?.byomTotal || 0}</span>
            <span className="admin-badge admin-badge-cyan">{adminData?.capabilities?.r2Configured ? 'R2 30MB' : 'Blobs 4.2MB'}</span>
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--admin-text-sub)' }}>VOICES &amp; ZVID CAPTIONS</span>
            <Sparkles size={16} color="var(--admin-accent-amber)" />
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--admin-text-main)' }}>
            {stats.total.toLocaleString()} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--admin-text-sub)' }}>voices</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="admin-badge admin-badge-green">{mergedPresets.length} Presets</span>
            <span className="admin-badge admin-badge-amber">12 Animations</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{
        display: 'flex', gap: 8, flexWrap: 'wrap', padding: 6, borderRadius: 14,
        background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)'
      }}>
        {[
          { id: 'keys', label: `API Key Vault (${j2vEntries.length + zvidEntries.length})`, icon: Key },
          { id: 'music', label: `Music Vault & BYOM (${(adminData?.music?.length || 0) + builtInMusicList.length})`, icon: Music },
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
                flex: '1 1 auto',
                background: active ? 'linear-gradient(135deg, var(--admin-accent-cyan), var(--admin-accent-purple))' : 'transparent',
                color: active ? '#ffffff' : 'var(--admin-text-sub)',
                border: active ? 'none' : '1px solid transparent',
                boxShadow: active ? '0 4px 14px rgba(6, 182, 212, 0.25)' : 'none'
              }}
            >
              <Icon size={15} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════ TAB 1: KEY VAULT (JSON2VIDEO + ZVID) ══════════════════ */}
      {activeTab === 'keys' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Bulk Health Action Bar */}
          <div className="admin-card" style={{ gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Live Balance Probe &amp; Auto-Purge Console</h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--admin-text-sub)' }}>
                  Direct ElevenLabs billing is retired — all voices run via unified JSON2Video rotation and all Shorts captions render on Zvid.io.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={!!repairingService}
                  onClick={() => handleRepairKeys('all', false)}
                  className="admin-btn admin-btn-primary"
                >
                  {repairingService === 'all-probe' ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />}
                  <span>Verify All Balances Now</span>
                </button>
                <button
                  type="button"
                  disabled={!!repairingService}
                  onClick={() => handleRepairKeys('all', true)}
                  className="admin-btn admin-btn-danger"
                >
                  {repairingService === 'all-purge' ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                  <span>Purge Dead &amp; 0s Keys</span>
                </button>
              </div>
            </div>
          </div>

          {/* Side-by-Side Key Managers */}
          <div className="admin-grid-2">
            {/* Zvid.io Key Vault */}
            <div className="admin-card" style={{ gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎬 Zvid.io Subtitle Render Keys</h3>
                  <span style={{ fontSize: 12, color: 'var(--admin-text-sub)' }}>Powers live clips &amp; full 1080×1920 renders</span>
                </div>
                <span className="admin-badge admin-badge-green">{totalZvidCredits.toLocaleString()} Cr Total</span>
              </div>

              <div>
                <label style={labelStyle}>Add Zvid API Key(s)</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="admin-input"
                    value={newZvidKeysText}
                    onChange={e => setNewZvidKeysText(e.target.value)}
                    placeholder="Paste zvid_... key(s) comma/newline separated"
                  />
                  <button type="button" disabled={addingKeys} onClick={() => handleAppendKeys('zvid')} className="admin-btn admin-btn-primary">
                    <Plus size={14} /> Add
                  </button>
                </div>
              </div>

              <div className="admin-table-container" style={{ maxHeight: 360, overflowY: 'auto' }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Credits</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {zvidEntries.map((entry) => (
                      <tr key={entry.key}>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>{entry.masked}</td>
                        <td style={{ fontWeight: 800 }}>{entry.balance != null ? entry.balance.toLocaleString() : 'Unknown'}</td>
                        <td>
                          <span className={`admin-badge ${entry.status === 'active' ? 'admin-badge-green' : 'admin-badge-red'}`}>
                            {entry.status === 'active' ? 'Active' : entry.error || entry.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" onClick={() => copyText(entry.key, 'Zvid key')} className="admin-btn admin-btn-secondary" style={{ padding: '4px 8px', fontSize: 11 }}>
                              <Copy size={12} />
                            </button>
                            <button type="button" onClick={() => handleRemoveSingleKey('zvid', entry.key)} className="admin-btn admin-btn-danger" style={{ padding: '4px 8px', fontSize: 11 }}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {zvidEntries.length === 0 && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--admin-text-sub)' }}>No Zvid keys found in pool.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* JSON2Video Key Manager */}
            <div className="admin-card" style={{ gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎙️ JSON2Video Voice Pool</h3>
                  <span style={{ fontSize: 12, color: 'var(--admin-text-sub)' }}>Unified Azure Neural + ElevenLabs Library TTS</span>
                </div>
                <span className="admin-badge admin-badge-cyan">{j2vStats.total} Keys</span>
              </div>

              <div>
                <label style={labelStyle}>Append JSON2Video Key(s)</label>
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
              </div>

              {/* Search & Filter Row */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--admin-text-sub)' }} />
                  <input
                    className="admin-input"
                    value={keySearch}
                    onChange={e => setKeySearch(e.target.value)}
                    placeholder="Search key prefix or plan..."
                    style={{ paddingLeft: 32 }}
                  />
                </div>
                <select className="admin-select" value={keyFilter} onChange={e => setKeyFilter(e.target.value)} style={{ width: 'auto', minWidth: 120 }}>
                  <option value="all">All ({j2vStats.total})</option>
                  <option value="active">Active ({j2vStats.active})</option>
                  <option value="low">Low &lt;5s ({j2vStats.low})</option>
                  <option value="exhausted">0s Dead ({j2vStats.exhausted})</option>
                  <option value="paid">Paid ({j2vStats.paid})</option>
                </select>
              </div>

              <div className="admin-table-container" style={{ maxHeight: 310, overflowY: 'auto' }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Quota</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(showAllJ2vKeys ? filteredJ2vEntries : filteredJ2vEntries.slice(0, 40)).map((entry) => (
                      <tr key={entry.key}>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12 }}>
                          <div>{entry.masked}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--admin-text-sub)', fontFamily: 'inherit' }}>{entry.planName}</div>
                        </td>
                        <td style={{ fontWeight: 700 }}>{entry.seconds != null ? `${entry.seconds}s` : 'Unchecked'}</td>
                        <td>
                          <span className={`admin-badge ${entry.status === 'active' ? 'admin-badge-green' : entry.status === 'low' ? 'admin-badge-amber' : 'admin-badge-red'}`}>
                            {entry.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" onClick={() => copyText(entry.key, 'JSON2Video key')} className="admin-btn admin-btn-secondary" style={{ padding: '4px 8px', fontSize: 11 }}>
                              <Copy size={12} />
                            </button>
                            <button type="button" onClick={() => handleRemoveSingleKey('j2v', entry.key)} className="admin-btn admin-btn-danger" style={{ padding: '4px 8px', fontSize: 11 }}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredJ2vEntries.length > 40 && (
                <button type="button" onClick={() => setShowAllJ2vKeys(!showAllJ2vKeys)} className="admin-btn admin-btn-secondary" style={{ fontSize: 12 }}>
                  {showAllJ2vKeys ? 'Collapse Key List' : `Show All ${filteredJ2vEntries.length} Matching Keys`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 2: MUSIC VAULT & BYOM ══════════════════ */}
      {activeTab === 'music' && (
        <div className="admin-grid-2" style={{ alignItems: 'start' }}>
          {/* Left Column: Publish Track + Navbar Ambient Music Player Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Left: Publish New Music Track */}
          <div className="admin-card" style={{ gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎵 Publish Track to Global Studio</h3>
              <span className={`admin-badge ${adminData?.capabilities?.r2Configured ? 'admin-badge-green' : 'admin-badge-cyan'}`}>
                {adminData?.capabilities?.r2Configured ? 'Cloudflare R2 (30 MB)' : 'Netlify Blobs (4.2 MB)'}
              </span>
            </div>

            {/* Mode Switcher */}
            <div style={{ display: 'flex', gap: 6, background: 'var(--admin-bg-elevated)', padding: 4, borderRadius: 10 }}>
              <button
                type="button"
                onClick={() => setMusicInputMode('upload')}
                className="admin-btn"
                style={{
                  flex: 1, padding: '7px 10px', fontSize: 12,
                  background: musicInputMode === 'upload' ? 'var(--admin-accent-purple)' : 'transparent',
                  color: musicInputMode === 'upload' ? '#fff' : 'var(--admin-text-sub)'
                }}
              >
                <Upload size={13} /> Upload Audio File
              </button>
              <button
                type="button"
                onClick={() => setMusicInputMode('url')}
                className="admin-btn"
                style={{
                  flex: 1, padding: '7px 10px', fontSize: 12,
                  background: musicInputMode === 'url' ? 'var(--admin-accent-cyan)' : 'transparent',
                  color: musicInputMode === 'url' ? '#fff' : 'var(--admin-text-sub)'
                }}
              >
                <Plus size={13} /> Link HTTPS Audio URL
              </button>
            </div>

            <div className="admin-grid-2" style={{ gap: 12 }}>
              <div>
                <label style={labelStyle}>Track Display Title</label>
                <input className="admin-input" value={musicTitle} onChange={e => setMusicTitle(e.target.value)} placeholder="e.g. Dark Cyber Tension" />
              </div>
              <div>
                <label style={labelStyle}>Mood Tag</label>
                <input className="admin-input" value={musicMood} onChange={e => setMusicMood(e.target.value)} placeholder="Dark & Dramatic" />
              </div>
              <div>
                <label style={labelStyle}>Category</label>
                <select className="admin-select" value={musicCategory} onChange={e => setMusicCategory(e.target.value)}>
                  <option value="viral">🔥 Viral / Trending</option>
                  <option value="dark">🌒 Dark &amp; Mystery</option>
                  <option value="epic">⚡ Epic / Phonk / Trailer</option>
                  <option value="chill">🌊 Chill / Lofi</option>
                  <option value="emotional">💔 Emotional / Story</option>
                  <option value="upbeat">✨ Upbeat Pop</option>
                  <option value="professional">💼 Tech / Finance</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Tempo / BPM</label>
                <input className="admin-input" value={musicBpm} onChange={e => setMusicBpm(e.target.value)} placeholder="120 BPM" />
              </div>
            </div>

            {musicInputMode === 'upload' ? (
              <div style={{
                padding: 18, borderRadius: 12, textAlign: 'center',
                border: '1.5px dashed var(--admin-border-glow)', background: 'var(--admin-bg-elevated)'
              }}>
                <input
                  ref={musicFileRef}
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.m4a,.ogg"
                  onChange={e => e.target.files?.[0] && handleAdminUploadAudio(e.target.files[0])}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  disabled={musicUploading}
                  onClick={() => musicFileRef.current?.click()}
                  className="admin-btn admin-btn-primary"
                >
                  {musicUploading ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                  <span>{musicUploading ? 'Publishing Track...' : 'Choose MP3 / WAV / M4A / OGG File'}</span>
                </button>
                <div style={{ fontSize: 11.5, color: 'var(--admin-text-sub)', marginTop: 8 }}>
                  Immediately syncs to Design Studio, AI Director, Templates &amp; REST API `/music`.
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveMusicByUrl} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Public Direct MP3/M4A/WAV URL</label>
                  <input className="admin-input" value={musicUrlInput} onChange={e => setMusicUrlInput(e.target.value)} placeholder="https://cdn.example.com/track.mp3" />
                </div>
                <button type="submit" disabled={musicUploading} className="admin-btn admin-btn-success">
                  {musicUploading ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                  <span>Publish Track URL to Vault</span>
                </button>
              </form>
            )}

            {/* Quick Openverse & Freesound API Capability Banner */}
            <div style={{
              padding: 12, borderRadius: 10, background: 'var(--admin-bg-elevated)',
              border: '1px solid var(--admin-border-glass)', fontSize: 12, color: 'var(--admin-text-sub)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10
            }}>
              <span>CC0 Search APIs: <strong>Openverse Live Active</strong></span>
              <span className={`admin-badge ${adminData?.capabilities?.freesoundConfigured ? 'admin-badge-green' : 'admin-badge-amber'}`}>
                Freesound: {adminData?.capabilities?.freesoundConfigured ? 'Connected' : 'Optional Env'}
              </span>
            </div>
          </div>

          {/* Public Navbar Ambient Music Button Settings */}
          {(() => {
            const navCfg = {
              enabled: true,
              playOrder: 'shuffle',
              loopPlaylist: true,
              volume: 0.32,
              sourceMode: 'all_library',
              selectedTrackIds: [],
              ...(studioSettings.navbarMusic || {})
            };
            const updateNavCfg = (patch) => {
              setStudioSettings(prev => ({
                ...prev,
                navbarMusic: {
                  enabled: true,
                  playOrder: 'shuffle',
                  loopPlaylist: true,
                  volume: 0.32,
                  sourceMode: 'all_library',
                  selectedTrackIds: [],
                  ...(prev.navbarMusic || {}),
                  ...patch
                }
              }));
            };
            const combinedPool = [...(adminData?.music || []), ...builtInMusicList];
            const selectedSet = new Set(Array.isArray(navCfg.selectedTrackIds) ? navCfg.selectedTrackIds : []);
            const toggleTrackPick = (trackId) => {
              const next = new Set(selectedSet);
              if (next.has(trackId)) next.delete(trackId);
              else next.add(trackId);
              updateNavCfg({ selectedTrackIds: Array.from(next) });
            };
            return (
              <div className="admin-card" style={{ gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎧 Navbar Music Button Controls</h3>
                  <span className={`admin-badge ${navCfg.enabled !== false ? 'admin-badge-green' : 'admin-badge-red'}`}>
                    {navCfg.enabled !== false ? 'LIVE IN NAVBAR' : 'HIDDEN'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--admin-text-sub)', lineHeight: 1.5 }}>
                  Visitors only see a single clean music icon in the navbar to start or stop continuous library playback.
                </div>

                <label style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={navCfg.enabled !== false}
                    onChange={e => updateNavCfg({ enabled: e.target.checked })}
                  />
                  <span>Enable Music Button in Public Navbar</span>
                </label>

                <div className="admin-grid-2" style={{ gap: 12 }}>
                  <div>
                    <label style={labelStyle}>Playback Order</label>
                    <select
                      className="admin-select"
                      value={navCfg.playOrder || 'shuffle'}
                      onChange={e => updateNavCfg({ playOrder: e.target.value })}
                    >
                      <option value="shuffle">Random Shuffle (No Repeat Cycle)</option>
                      <option value="sequential">Sequential Library Order</option>
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle}>Playlist Track Source</label>
                    <select
                      className="admin-select"
                      value={navCfg.sourceMode || 'all_library'}
                      onChange={e => updateNavCfg({ sourceMode: e.target.value })}
                    >
                      <option value="all_library">All Active Library ({combinedPool.length} Tracks)</option>
                      <option value="builtin_only">Built-In Self-Hosted ({builtInMusicList.length})</option>
                      <option value="admin_vault_only">Admin Vault Only ({(adminData?.music || []).length})</option>
                      <option value="custom_selection">Custom Picked Allowlist ({selectedSet.size})</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>
                    Ambient Playback Volume ({Math.round((Number(navCfg.volume ?? 0.32)) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={Number(navCfg.volume ?? 0.32)}
                    onChange={e => updateNavCfg({ volume: parseFloat(e.target.value) })}
                    style={{ width: '100%', accentColor: 'var(--admin-accent-cyan)' }}
                  />
                </div>

                <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={navCfg.loopPlaylist !== false}
                    onChange={e => updateNavCfg({ loopPlaylist: e.target.checked })}
                  />
                  <span>Loop Playlist Continuously One Track After Another</span>
                </label>

                {navCfg.sourceMode === 'custom_selection' && (
                  <div style={{
                    padding: 10, borderRadius: 10, background: 'var(--admin-bg-elevated)',
                    border: '1px solid var(--admin-border-glass)', maxHeight: 165, overflowY: 'auto',
                    display: 'flex', flexDirection: 'column', gap: 6
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--admin-text-sub)', textTransform: 'uppercase' }}>
                      Pick Allowed Navbar Tracks ({selectedSet.size} selected)
                    </div>
                    {combinedPool.map(t => (
                      <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={selectedSet.has(t.id)}
                          onChange={() => toggleTrackPick(t.id)}
                        />
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
                        <span style={{ fontSize: 10.5, color: 'var(--admin-text-sub)' }}>{t.source === 'bangai_cdn' ? 'Built-in' : 'Vault'}</span>
                      </label>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                  <button type="button" disabled={savingSettings} onClick={handleSaveGlobalSettings} className="admin-btn admin-btn-primary">
                    {savingSettings ? <Loader2 size={14} className="spin" /> : <Settings size={14} />}
                    <span>Save Navbar Music Settings</span>
                  </button>
                </div>
              </div>
            );
          })()}
          </div>

          {/* Right: Unified Music Vault + Built-In CDN + BYOM Moderation */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="admin-card" style={{ gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎼 Published Catalog ({(adminData?.music?.length || 0) + builtInMusicList.length})</h3>
                <div style={{ position: 'relative', minWidth: 200 }}>
                  <Search size={13} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--admin-text-sub)' }} />
                  <input
                    className="admin-input"
                    value={musicSearch}
                    onChange={e => setMusicSearch(e.target.value)}
                    placeholder="Filter tracks..."
                    style={{ padding: '7px 10px 7px 30px', fontSize: 12 }}
                  />
                </div>
              </div>

              {/* Admin Uploaded Custom Vault */}
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--admin-text-sub)', textTransform: 'uppercase' }}>
                Admin Custom Vault ({filteredCustomMusic.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 210, overflowY: 'auto' }}>
                {filteredCustomMusic.map(m => (
                  <div key={m.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px',
                    borderRadius: 10, background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <button type="button" onClick={() => togglePlayPreview(m)} className="admin-btn admin-btn-primary" style={{ padding: '6px 10px' }}>
                        {playingTrackId === m.id ? <Square size={12} fill="#fff" /> : <Play size={12} fill="#fff" />}
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 13 }}>{m.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--admin-text-sub)' }}>{m.mood} • {m.bpm || 'Studio'} • {m.duration || 'Custom'}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button type="button" onClick={() => setStudioSettings(s => ({ ...s, defaultMusicId: m.id }))} className="admin-btn admin-btn-secondary" style={{ padding: '5px 8px', fontSize: 11 }}>
                        Set Default
                      </button>
                      <button type="button" onClick={async () => { await adminService.deleteDesignMusic(m.id); await invalidateDesignStudioCatalog(); fetchAll(); }} className="admin-btn admin-btn-danger" style={{ padding: '5px 8px' }}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
                {filteredCustomMusic.length === 0 && (
                  <div style={{ fontSize: 12, color: 'var(--admin-text-sub)', padding: '8px 0' }}>No custom Admin tracks uploaded yet.</div>
                )}
              </div>

              {/* Built-In Self-Hosted CDN Vault */}
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--admin-text-sub)', textTransform: 'uppercase', marginTop: 6 }}>
                Built-In Self-Hosted CDN Library ({filteredBuiltInMusic.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 210, overflowY: 'auto' }}>
                {filteredBuiltInMusic.map(m => (
                  <div key={m.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 12px',
                    borderRadius: 10, background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <button type="button" onClick={() => togglePlayPreview(m)} className="admin-btn admin-btn-secondary" style={{ padding: '6px 9px' }}>
                        {playingTrackId === m.id ? <Square size={12} /> : <Play size={12} />}
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{m.name}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--admin-text-sub)' }}>{m.mood} • {m.bpm} • {m.duration}</div>
                      </div>
                    </div>
                    <button type="button" onClick={() => setStudioSettings(s => ({ ...s, defaultMusicId: m.id }))} className="admin-btn admin-btn-secondary" style={{ padding: '4px 9px', fontSize: 11 }}>
                      {studioSettings.defaultMusicId === m.id ? '✓ Default' : 'Set Default'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* User BYOM Moderation Card */}
            <div className="admin-card" style={{ gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>🎧 Creator BYOM Uploads Queue ({adminData?.byomTotal || 0})</h3>
                <span className="admin-badge admin-badge-cyan">Auto-Streamed</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                {(adminData?.byomTracks || []).map(t => (
                  <div key={t.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px',
                    borderRadius: 10, background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <button type="button" onClick={() => togglePlayPreview(t)} className="admin-btn admin-btn-secondary" style={{ padding: '5px 8px' }}>
                        {playingTrackId === t.id ? <Square size={11} /> : <Play size={11} />}
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 12 }}>{t.name}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--admin-text-sub)' }}>{t.email} • {t.storageProvider}</div>
                      </div>
                    </div>
                    <button type="button" onClick={async () => { await adminService.purgeByomTrack(t.id); fetchAll(); }} className="admin-btn admin-btn-danger" style={{ padding: '5px 8px' }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                {(!adminData?.byomTracks || adminData.byomTracks.length === 0) && (
                  <div style={{ fontSize: 12, color: 'var(--admin-text-sub)' }}>No user BYOM uploads recorded yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 3: VOICES & TIERS (23,858 JSON2VIDEO VOICES) ══════════════════ */}
      {activeTab === 'voices' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Clickable 4-Tier Allocation Overview */}
          <div className="admin-grid-4">
            {[
              { id: 'free', label: 'FREE PLAN ACCESS', val: stats.tiers?.free ?? 679, sub: '657 Azure HD + 22 Core', badge: 'admin-badge-green' },
              { id: 'starter', label: 'STARTER TIER', val: stats.tiers?.starter ?? 2978, sub: 'Hindi Storytellers + Top Library', badge: 'admin-badge-cyan' },
              { id: 'pro', label: 'CREATOR PRO', val: stats.tiers?.pro ?? 14228, sub: 'Full Standard Multilingual Library', badge: 'admin-badge-purple' },
              { id: 'vip', label: 'VIP / PAID KEY GATE', val: stats.tiers?.vip ?? 5973, sub: adminData?.keys?.json2video?.hasPaidKey ? 'Paid Key Unlocked' : 'Needs Paid J2V Key', badge: 'admin-badge-amber' }
            ].map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => setVoiceTierFilter(prev => prev === item.id ? 'all' : item.id)}
                className="admin-kpi-card"
                style={{
                  textAlign: 'left', cursor: 'pointer',
                  borderColor: voiceTierFilter === item.id ? 'var(--admin-accent-cyan)' : 'var(--admin-border-glass)',
                  boxShadow: voiceTierFilter === item.id ? '0 0 0 1px var(--admin-accent-cyan)' : 'var(--admin-card-shadow)'
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--admin-text-sub)' }}>{item.label}</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--admin-text-main)' }}>{item.val.toLocaleString()}</div>
                <span className={`admin-badge ${item.badge}`}>{item.sub}</span>
              </button>
            ))}
          </div>

          <div className="admin-grid-2" style={{ alignItems: 'start' }}>
            {/* Add / Override Voice Tier Form */}
            <form onSubmit={handleSaveVoice} className="admin-card" style={{ gap: 14 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🎙️ Add or Re-Tier Voice Entry</h3>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--admin-text-sub)' }}>
                Click any voice on the right to pre-fill, or enter any JSON2Video / Azure Voice ID to feature it or assign a subscription tier.
              </p>

              <div className="admin-grid-2" style={{ gap: 12 }}>
                <div>
                  <label style={labelStyle}>Voice ID (JSON2Video / Azure)</label>
                  <input className="admin-input" placeholder="e.g. hi-IN-ArjunNeural" value={voiceForm.id} onChange={e => setVoiceForm({ ...voiceForm, id: e.target.value })} />
                </div>
                <div>
                  <label style={labelStyle}>Display Name</label>
                  <input className="admin-input" placeholder="e.g. Arjun Storyteller" value={voiceForm.name} onChange={e => setVoiceForm({ ...voiceForm, name: e.target.value })} />
                </div>
                <div>
                  <label style={labelStyle}>Engine Model</label>
                  <select className="admin-select" value={voiceForm.provider} onChange={e => setVoiceForm({ ...voiceForm, provider: e.target.value })}>
                    <option value="elevenlabs">ElevenLabs (via JSON2Video)</option>
                    <option value="azure">Microsoft Azure Neural (via JSON2Video)</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Subscription Tier Gate</label>
                  <select className="admin-select" value={voiceForm.tier} onChange={e => setVoiceForm({ ...voiceForm, tier: e.target.value })}>
                    <option value="free">Free Plan</option>
                    <option value="starter">Starter Plan</option>
                    <option value="pro">Creator Pro</option>
                    <option value="vip">VIP (Paid J2V Key)</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Language Tag</label>
                  <input className="admin-input" placeholder="Hindi / English" value={voiceForm.language} onChange={e => setVoiceForm({ ...voiceForm, language: e.target.value })} />
                </div>
                <div>
                  <label style={labelStyle}>UI Badge</label>
                  <input className="admin-input" placeholder="Creator Featured" value={voiceForm.badge} onChange={e => setVoiceForm({ ...voiceForm, badge: e.target.value })} />
                </div>
              </div>

              <button type="submit" disabled={savingVoice} className="admin-btn admin-btn-primary">
                {savingVoice ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />}
                <span>Publish Custom Voice / Tier Override</span>
              </button>

              {/* Saved Custom Overrides */}
              {(adminData?.voices || []).length > 0 && (
                <div style={{ marginTop: 8, paddingTop: 12, borderTop: '1px solid var(--admin-border-glass)' }}>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--admin-text-sub)', marginBottom: 8 }}>
                    ACTIVE ADMIN OVERRIDES ({adminData.voices.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                    {adminData.voices.map(v => (
                      <div key={v.id} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px',
                        borderRadius: 8, background: 'var(--admin-bg-elevated)', fontSize: 12
                      }}>
                        <div>
                          <strong>{v.name}</strong> <span className="admin-badge admin-badge-purple">{v.tier}</span>
                          <div style={{ fontSize: 10.5, color: 'var(--admin-text-sub)', fontFamily: 'JetBrains Mono, monospace' }}>{v.id}</div>
                        </div>
                        <button type="button" onClick={async () => { await adminService.deleteDesignVoice(v.id); await invalidateDesignStudioCatalog(); fetchAll(); }} className="admin-btn admin-btn-danger" style={{ padding: '4px 8px' }}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* Right: Live 23,858+ Voice Explorer with Play Audition */}
            <div className="admin-card" style={{ gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>🔊 Live Voice Explorer &amp; Audition</h3>
                <span className="admin-badge admin-badge-cyan">{catalogLoaded ? '23,858 Loaded' : 'Loading...'}</span>
              </div>

              <VoiceSpeedControl
                value={adminAuditionSpeed}
                onChange={setAdminAuditionSpeed}
                compact
                accentColor="#06b6d4"
                label="Audition Pacing Speed (0.50x–4.00x)"
              />

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--admin-text-sub)' }} />
                  <input
                    className="admin-input"
                    value={voiceSearch}
                    onChange={e => setVoiceSearch(e.target.value)}
                    placeholder="Search name, ID, Hindi, Arabic..."
                    style={{ paddingLeft: 32 }}
                  />
                </div>
                <select className="admin-select" value={voiceProviderFilter} onChange={e => setVoiceProviderFilter(e.target.value)} style={{ width: 'auto' }}>
                  <option value="all">All Engines</option>
                  <option value="azure">Azure Neural</option>
                  <option value="elevenlabs">ElevenLabs Studio</option>
                </select>
                <select className="admin-select" value={voiceTierFilter} onChange={e => setVoiceTierFilter(e.target.value)} style={{ width: 'auto' }}>
                  <option value="all">All Tiers</option>
                  <option value="free">Free</option>
                  <option value="starter">Starter</option>
                  <option value="pro">Pro</option>
                  <option value="vip">VIP</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 430, overflowY: 'auto' }}>
                {searchedCatalogVoices.map(v => {
                  const isBusy = auditioningVoiceId === v.id;
                  const isPlaying = playingVoiceId === v.id;
                  return (
                    <div key={v.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '9px 12px',
                      borderRadius: 10, background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)', fontSize: 12
                    }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{v.name}</span>
                          <span className="admin-badge admin-badge-purple">{v.tier || 'pro'}</span>
                          <span className="admin-badge admin-badge-cyan">{v.provider}</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--admin-text-sub)', marginTop: 2 }}>
                          {v.language} • <code style={{ fontSize: 10 }}>{v.id}</code>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => handleAuditionAdminVoice(v)}
                          disabled={isBusy}
                          className={`admin-btn ${isPlaying ? 'admin-btn-success' : 'admin-btn-secondary'}`}
                          style={{ padding: '5px 9px', fontSize: 11 }}
                        >
                          {isBusy ? <Loader2 size={12} className="spin" /> : (isPlaying ? <Square size={11} /> : <Volume2 size={12} />)}
                          <span>{isBusy ? 'Synth...' : (isPlaying ? 'Stop' : 'Play')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setVoiceForm({ ...voiceForm, id: v.id, name: v.name, provider: v.provider, tier: v.tier || 'starter', language: v.language || 'English' })}
                          className="admin-btn admin-btn-secondary"
                          style={{ padding: '5px 9px', fontSize: 11 }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => { setStudioSettings(s => ({ ...s, defaultVoiceId: v.id })); showToast(`Default Voice set to ${v.name} (click Save Defaults on Tab 4)`); }}
                          className="admin-btn admin-btn-secondary"
                          style={{ padding: '5px 9px', fontSize: 11 }}
                          title="Set as Default Voice"
                        >
                          Default
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════ TAB 4: ZVID SUBTITLES & GLOBAL SETTINGS ══════════════════ */}
      {activeTab === 'subtitles' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'start' }}>
            {/* Left: Zvid Subtitle Designer */}
            <div className="admin-card" style={{ gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>✨ Zvid.io Kinetic Subtitle Preset Studio</h3>
                  <span style={{ fontSize: 12, color: 'var(--admin-text-sub)' }}>Every preset validates &amp; renders 100% natively on Zvid.io (1080×1920)</span>
                </div>
                <span className="admin-badge admin-badge-green">{mergedPresets.length} Verified Presets</span>
              </div>

              {/* Verified & Admin Custom Presets Pills */}
              <div>
                <label style={labelStyle}>Load Existing Preset or Edit Custom Preset</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', maxHeight: 130, overflowY: 'auto', padding: 8, borderRadius: 10, background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                  {mergedPresets.map(p => {
                    const isActive = subForm.id === p.id;
                    return (
                      <div key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          onClick={() => { setSubForm({ ...p }); setZvidValidationResult(null); setAdminRenderedMp4Url(null); }}
                          className="admin-btn"
                          style={{
                            padding: '5px 11px', fontSize: 11.5, borderRadius: 8,
                            background: isActive ? (p.wordColor || '#FFE600') : 'var(--admin-bg-card)',
                            color: isActive ? '#000' : 'var(--admin-text-main)',
                            borderColor: isActive ? 'transparent' : 'var(--admin-border-glass)'
                          }}
                        >
                          <span>{p.name}</span>
                        </button>
                        {p.isCustomDb && (
                          <button
                            type="button"
                            onClick={async () => { await adminService.deleteDesignSubtitlePreset(p.id); await invalidateDesignStudioCatalog(); fetchAll(); }}
                            title="Delete custom preset"
                            style={{ background: 'rgba(239,68,68,0.16)', border: 'none', color: '#fca5a5', borderRadius: 6, padding: '4px 6px', cursor: 'pointer', fontSize: 10 }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sample Text with EN / HI Toggle */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ ...labelStyle, marginBottom: 0 }}>Canvas &amp; Render Sample Script</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" onClick={() => setAdminSampleText('Watch how Zvid kinetic captions skyrocket Shorts retention!')} className="admin-btn admin-btn-secondary" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                      🇺🇸 English
                    </button>
                    <button type="button" onClick={() => setAdminSampleText('ये एक AI ट्रिक आपके शॉर्ट्स को रातों-रात वायरल कर सकती है!')} className="admin-btn admin-btn-secondary" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                      🇮🇳 Hindi Devanagari
                    </button>
                    <button type="button" onClick={() => setAdminSampleText('ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ನೀವು ಹೇಗೆ ಬದುಕುಳಿಯುತ್ತೀರಾ?')} className="admin-btn admin-btn-secondary" style={{ padding: '2px 8px', fontSize: 10.5 }}>
                      🇮🇳 Kannada (ಕನ್ನಡ)
                    </button>
                  </div>
                </div>
                <input
                  className="admin-input"
                  value={adminSampleText}
                  onChange={e => setAdminSampleText(e.target.value)}
                  placeholder="Enter sample sentence..."
                />
              </div>

              {/* Identity, Animation & Typography */}
              <div className="admin-grid-2" style={{ gap: 12 }}>
                <div>
                  <label style={labelStyle}>Preset Slug ID</label>
                  <input className="admin-input" value={subForm.id || ''} onChange={e => setSubForm({ ...subForm, id: e.target.value })} placeholder="preset-slug" />
                </div>
                <div>
                  <label style={labelStyle}>Display Name</label>
                  <input className="admin-input" value={subForm.name || ''} onChange={e => setSubForm({ ...subForm, name: e.target.value })} placeholder="Preset Display Name" />
                </div>
                <div>
                  <label style={labelStyle}>Zvid Animation Mode (12 Native)</label>
                  <select className="admin-select" value={normalizeSubtitleStyle(subForm.animation || subForm.style)} onChange={e => setSubForm({ ...subForm, animation: e.target.value, style: e.target.value })}>
                    {SUBTITLE_ANIMATIONS.map(a => <option key={a.id} value={a.id}>{a.name} ({a.id})</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Font Family (Google Fonts + Zvid)</label>
                  <select className="admin-select" value={subForm.fontFamily || 'Poppins'} onChange={e => setSubForm({ ...subForm, fontFamily: e.target.value })}>
                    {SUBTITLE_FONTS.map(f => <option key={f.id} value={f.family}>{f.name}</option>)}
                  </select>
                </div>

                {normalizeSubtitleStyle(subForm.animation || subForm.style) === 'slide' ? (
                  <div>
                    <label style={labelStyle}>Slide Motion Direction</label>
                    <select className="admin-select" value={subForm.direction || 'up'} onChange={e => setSubForm({ ...subForm, direction: e.target.value })}>
                      {SLIDE_DIRECTIONS.map(d => <option key={d.id} value={d.id}>{d.icon} {d.name}</option>)}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={labelStyle}>Words Per Caption Phrase</label>
                    <input className="admin-input" type="number" min={1} max={6} value={subForm.maxWordsPerLine || 3} onChange={e => setSubForm({ ...subForm, maxWordsPerLine: Number(e.target.value) })} />
                  </div>
                )}

                <div>
                  <label style={labelStyle}>Font Size ({subForm.fontSize || 76}px on 1920p)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input type="range" min={48} max={110} step={2} value={subForm.fontSize || 76} onChange={e => setSubForm({ ...subForm, fontSize: Number(e.target.value) })} style={{ flex: 1, accentColor: 'var(--admin-accent-cyan)' }} />
                    <span style={{ fontSize: 12, fontWeight: 800, minWidth: 38 }}>{subForm.fontSize || 76}px</span>
                  </div>
                </div>
              </div>

              {/* 9-Grid Visual Position Picker + Typography Style Flags */}
              <div className="admin-grid-2" style={{ gap: 12 }}>
                <div>
                  <label style={labelStyle}>Zvid Screen Position · 10 Zones ({normalizeSubtitlePosition(subForm.position)})</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                    {SUBTITLE_POSITIONS.map(pos => {
                      const isPos = normalizeSubtitlePosition(subForm.position) === pos.value;
                      const isLowerMid = pos.id === 'lower-middle';
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => setSubForm({ ...subForm, position: pos.value })}
                          style={{
                            gridColumn: isLowerMid ? '1 / -1' : undefined,
                            padding: isLowerMid ? '6px 8px' : '6px 4px',
                            borderRadius: 7, fontSize: 10, fontWeight: 700, cursor: 'pointer',
                            background: isPos
                              ? (isLowerMid ? 'rgba(16, 185, 129, 0.2)' : 'rgba(6, 182, 212, 0.22)')
                              : (isLowerMid ? 'rgba(16, 185, 129, 0.07)' : 'var(--admin-bg-elevated)'),
                            border: `1px solid ${isPos ? (isLowerMid ? '#10b981' : 'var(--admin-accent-cyan)') : (isLowerMid ? 'rgba(16, 185, 129, 0.35)' : 'var(--admin-border-glass)')}`,
                            color: isPos ? (isLowerMid ? '#34d399' : 'var(--admin-accent-cyan)') : (isLowerMid ? '#6ee7b7' : 'var(--admin-text-sub)'),
                            display: 'flex', alignItems: 'center', justifyContent: isLowerMid ? 'space-between' : 'center', gap: 4
                          }}
                        >
                          <span>{isLowerMid ? 'Lower-Middle Safe Zone (Zack D. · Shorts Safe)' : pos.id.replace('-', ' ')}</span>
                          {isLowerMid && <span style={{ fontSize: 8.5, fontWeight: 800, color: '#34d399' }}>SHORTS SAFE</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <label style={labelStyle}>Font Style &amp; Stroke Thickness ({subForm.outlineWidth ?? 8}px)</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {[
                      { key: 'bold', label: 'Bold', active: subForm.bold !== false },
                      { key: 'italic', label: 'Italic', active: Boolean(subForm.italic) },
                      { key: 'allCaps', label: 'ALL CAPS', active: subForm.transform === 'uppercase' || subForm.allCaps }
                    ].map(f => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          if (f.key === 'allCaps') {
                            const nextCaps = !(subForm.transform === 'uppercase' || subForm.allCaps);
                            setSubForm({ ...subForm, allCaps: nextCaps, transform: nextCaps ? 'uppercase' : 'none' });
                          } else {
                            setSubForm({ ...subForm, [f.key]: !f.active });
                          }
                        }}
                        className={`admin-btn ${f.active ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
                        style={{ padding: '5px 10px', fontSize: 11 }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <input type="range" min={0} max={20} step={1} value={subForm.outlineWidth ?? 8} onChange={e => setSubForm({ ...subForm, outlineWidth: Number(e.target.value) })} style={{ width: '100%', accentColor: 'var(--admin-accent-amber)' }} />

                  <label style={{ ...labelStyle, marginTop: 6 }}>Space Between Words ({normalizeWordSpacing(subForm.wordSpacing)})</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                    {WORD_SPACING_OPTIONS.map(opt => {
                      const active = normalizeWordSpacing(subForm.wordSpacing) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSubForm({ ...subForm, wordSpacing: opt.id })}
                          className={`admin-btn ${active ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
                          style={{ padding: '5px 6px', fontSize: 10.5 }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Color Swatches & Background Pill Controls */}
              <div style={{
                padding: 12, borderRadius: 12, background: 'var(--admin-bg-elevated)',
                border: '1px solid var(--admin-border-glass)', display: 'flex', flexDirection: 'column', gap: 10
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--admin-text-sub)' }}>Colors, Word Pill &amp; Caption Container Box</span>
                  <button
                    type="button"
                    onClick={() => setSubForm({ ...subForm, activeWordBackground: '', boxColor: '', backgroundOpacity: 0 })}
                    className="admin-btn admin-btn-secondary"
                    style={{ padding: '4px 9px', fontSize: 10.5 }}
                  >
                    Clear Pill &amp; Box
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="color" value={normalizeHex6(subForm.wordColor, '#FFE600')} onChange={e => setSubForm({ ...subForm, wordColor: e.target.value })} />
                    <span>Active Word</span>
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="color" value={normalizeHex6(subForm.lineColor, '#FFFFFF')} onChange={e => setSubForm({ ...subForm, lineColor: e.target.value })} />
                    <span>Base Text</span>
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="color" value={normalizeHex6(subForm.outlineColor, '#000000')} onChange={e => setSubForm({ ...subForm, outlineColor: e.target.value })} />
                    <span>Stroke</span>
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="color" value={normalizeHex6(subForm.activeWordBackground, '#16A34A')} onChange={e => setSubForm({ ...subForm, activeWordBackground: e.target.value })} />
                    <span>Word Pill</span>
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="color" value={normalizeHex6(subForm.boxColor, '#000000')} onChange={e => setSubForm({ ...subForm, boxColor: e.target.value, backgroundOpacity: subForm.backgroundOpacity || 0.75 })} />
                    <span>Container Box</span>
                  </label>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" disabled={validatingZvid} onClick={handleValidatePresetOnZvid} className="admin-btn admin-btn-secondary">
                  {validatingZvid ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} color="var(--admin-accent-cyan)" />}
                  <span>Validate Schema (Free)</span>
                </button>
                <button type="button" disabled={renderingZvid} onClick={handleRenderAdminZvidClip} className="admin-btn admin-btn-primary">
                  {renderingZvid ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                  <span>{renderingZvid ? 'Rendering Zvid MP4...' : 'Render Live Zvid MP4'}</span>
                </button>
                <button type="button" disabled={savingSubPreset} onClick={handleSaveSubtitlePreset} className="admin-btn admin-btn-success">
                  {savingSubPreset ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />}
                  <span>Save Preset to Catalog</span>
                </button>
              </div>

              {zvidValidationResult && (
                <div style={{
                  padding: 12, borderRadius: 10, fontSize: 12,
                  background: zvidValidationResult.valid ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.14)',
                  border: `1px solid ${zvidValidationResult.valid ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.4)'}`
                }}>
                  <strong>Zvid Validator (HTTP {zvidValidationResult.httpStatus}):</strong> {zvidValidationResult.message}
                  {zvidValidationResult.compiledSubtitle && (
                    <pre style={{ marginTop: 8, fontSize: 10.5, maxHeight: 160, overflow: 'auto', opacity: 0.9, padding: 8, borderRadius: 8, background: 'rgba(0,0,0,0.35)' }}>
                      {JSON.stringify(zvidValidationResult.compiledSubtitle, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>

            {/* Right: Sticky Live 9:16 Safe-Zone Simulator & Zvid MP4 Monitor */}
            <div className="admin-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, position: 'sticky', top: 20 }}>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>📱 9:16 Studio Monitor</h3>
                <span className="admin-badge admin-badge-cyan">1080 × 1920 ZVID</span>
              </div>
              <SubtitleLivePreview
                subtitleSettings={subForm}
                text={adminSampleText}
                customFrameWidth={268}
                renderedVideoUrl={adminRenderedMp4Url}
                onClearRenderedVideo={() => setAdminRenderedMp4Url(null)}
                onBackdropChange={setAdminBackdropBg}
                presetName={subForm.name || subForm.id}
              />
            </div>
          </div>

          {/* Global Design Studio Defaults */}
          <div className="admin-card" style={{ gap: 14 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>⚙️ Global Design Studio Governance &amp; Defaults</h3>
            <div className="admin-grid-3" style={{ gap: 14 }}>
              <div>
                <label style={labelStyle}>Default Narrator Voice ID</label>
                <input className="admin-input" value={studioSettings.defaultVoiceId} onChange={e => setStudioSettings({ ...studioSettings, defaultVoiceId: e.target.value })} />
              </div>
              <div>
                <label style={labelStyle}>Default Background Music</label>
                <select className="admin-select" value={studioSettings.defaultMusicId} onChange={e => setStudioSettings({ ...studioSettings, defaultMusicId: e.target.value })}>
                  {builtInMusicList.map(m => <option key={m.id} value={m.id}>{m.name} ({m.id})</option>)}
                  {(adminData?.music || []).map(m => <option key={m.id} value={m.id}>{m.name} (Admin Vault)</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Default Zvid Subtitle Preset</label>
                <select className="admin-select" value={studioSettings.defaultSubtitlePresetId} onChange={e => setStudioSettings({ ...studioSettings, defaultSubtitlePresetId: e.target.value })}>
                  {mergedPresets.map(p => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                </select>
              </div>
            </div>

            <div className="admin-grid-2" style={{ gap: 14 }}>
              <VoiceSpeedControl
                value={studioSettings.defaultVoiceSpeed ?? 1.10}
                onChange={(val) => setStudioSettings({ ...studioSettings, defaultVoiceSpeed: val })}
                compact
                accentColor="#06b6d4"
                label="Default Voiceover Speed (0.50x–4.00x)"
              />
              <div>
                <label style={labelStyle}>Default Zvid Subtitle Word Spacing</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {WORD_SPACING_OPTIONS.map(opt => {
                    const active = normalizeWordSpacing(studioSettings.defaultWordSpacing) === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStudioSettings({ ...studioSettings, defaultWordSpacing: opt.id })}
                        style={{
                          padding: '8px 6px', borderRadius: 8, cursor: 'pointer', fontSize: 11, fontWeight: 700,
                          background: active ? 'rgba(6, 182, 212, 0.22)' : 'var(--admin-bg-elevated)',
                          border: `1px solid ${active ? 'var(--admin-accent-cyan)' : 'var(--admin-border-glass)'}`,
                          color: active ? 'var(--admin-accent-cyan)' : 'var(--admin-text-sub)'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <VoiceEngineControls
              voiceId={studioSettings.defaultVoiceId}
              voiceModel={studioSettings.defaultVoiceModel || DEFAULT_VOICE_MODEL}
              onVoiceModelChange={(val) => setStudioSettings(prev => ({ ...prev, defaultVoiceModel: val }))}
              enableAudioTags={studioSettings.defaultEnableAudioTags !== false}
              onEnableAudioTagsChange={(val) => setStudioSettings(prev => ({ ...prev, defaultEnableAudioTags: val }))}
              compact
              accentColor="#06b6d4"
              title="Default Studio Voice Model & Expressive Audio Tags"
            />

            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', paddingTop: 4 }}>
              <div style={{ minWidth: 210 }}>
                <label style={labelStyle}>Default Music Volume ({Math.round((studioSettings.defaultMusicVolume || 0.25) * 100)}%)</label>
                <input type="range" min={0} max={0.5} step={0.05} value={studioSettings.defaultMusicVolume ?? 0.25} onChange={e => setStudioSettings({ ...studioSettings, defaultMusicVolume: parseFloat(e.target.value) })} style={{ width: '100%', accentColor: 'var(--admin-accent-cyan)' }} />
              </div>
              <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                <input type="checkbox" checked={studioSettings.byomEnabled !== false} onChange={e => setStudioSettings({ ...studioSettings, byomEnabled: e.target.checked })} />
                <span>Allow Bring Your Own Music (BYOM)</span>
              </label>
              <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                <input type="checkbox" checked={studioSettings.shortsRemixEnabled !== false} onChange={e => setStudioSettings({ ...studioSettings, shortsRemixEnabled: e.target.checked })} />
                <span>Allow YouTube Shorts Remix Ready Mode</span>
              </label>
              <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                <input type="checkbox" checked={studioSettings.cc0SearchEnabled !== false} onChange={e => setStudioSettings({ ...studioSettings, cc0SearchEnabled: e.target.checked })} />
                <span>Enable Live Openverse/Freesound CC0 Search</span>
              </label>
              <button type="button" disabled={savingSettings} onClick={handleSaveGlobalSettings} className="admin-btn admin-btn-primary" style={{ marginLeft: 'auto' }}>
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
