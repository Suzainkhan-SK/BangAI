import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Settings, Save, CheckCircle2, AlertCircle, Sliders, Share2,
  Webhook, Send, RefreshCw, Download, Copy, Check, Key, X,
  RotateCcw, Play, Square, Loader2, Volume2, VolumeX, Sun, Moon,
  Sparkles, Bot, Music, FileSpreadsheet, ExternalLink, Type, Search,
  Mic, Lock, Palette, ArrowUpRight, Film, Layers
} from 'lucide-react';
import { TEMPLATE_PROFILES } from '../data/templateProfiles';
import {
  VOICES,
  VOICE_SPEED_DEFAULT,
  clampVoiceSpeed,
  getVoiceById,
  DEFAULT_VOICE_MODEL,
  resolveVoiceModelClient
} from '../data/voices';
import { VISUAL_STYLES } from '../data/visualStyles';
import { SUBTITLE_ANIMATIONS, SUBTITLE_POSITIONS } from '../data/subtitleStyles';
import { DEFAULT_MUSIC_ID, resolveMusicId } from '../data/musicTracks';
import { BangAILogo, BangAIBoltIcon } from '../components/Brand/BangAILogo';
import {
  WORD_SPACING_OPTIONS,
  normalizeWordSpacing,
  getWordSpacingMeta,
  normalizeSubtitlePosition,
  migrateSubtitleSettings
} from '../lib/json2videoSubtitles';
import {
  createPrimedAudio,
  synthesizeVoicePreview,
  playPrimedAudio
} from '../lib/voicePreview';
import VoiceSpeedControl from '../components/Studio/VoiceSpeedControl';
import VoiceEngineControls from '../components/Studio/VoiceEngineControls';
import SubtitleLivePreview from '../components/Studio/SubtitleLivePreview';
import { useVoiceCatalog } from '../hooks/useVoiceCatalog';
import { useDesignStudioCatalog } from '../hooks/useDesignStudioCatalog';
import { useBreakpoint } from '../hooks/useMediaQuery';
import {
  DEFAULT_VIDEO_SETTINGS,
  useVideoSettings,
  getCustomizedTemplateIds,
  resolveEffectiveTemplateSettings
} from '../state/videoSettings';
import { audioEngine } from '../audio/audioEngine';
import { getAuthToken, updateUserSettings, exportUserData } from '../utils/authClient';

const LANGUAGES = [
  { id: 'Hinglish', label: 'Hinglish (Devanagari + English)' },
  { id: 'Hindi', label: 'Pure Hindi (Devanagari)' },
  { id: 'Kannada', label: 'Pure Kannada (ಕನ್ನಡ)' },
  { id: 'English', label: 'English (Global)' },
  { id: 'Spanish', label: 'Spanish' },
  { id: 'French', label: 'French' },
  { id: 'German', label: 'German' },
  { id: 'Japanese', label: 'Japanese' },
  { id: 'Portuguese', label: 'Portuguese' },
  { id: 'Arabic', label: 'Arabic' }
];

const TEMPLATE_OPTIONS = [
  { id: 'world-mysteries', label: 'World Mysteries & Paranormal' },
  { id: 'last-24-hours', label: 'Last 24 Hours [True Stories]' },
  { id: '3am-horror', label: '3-AM Horror & Paranormal' },
  { id: 'time-travel-influencer', label: 'Time Travel Influencer [Native Voice]' },
  { id: 'family-micro-drama', label: 'Ghar Ki Kahani [Family Drama]' },
  { id: 'islamic-stories-hindi', label: 'Islamic Stories [Hindi]' },
  { id: 'islamic-stories-60s', label: 'Islamic Stories [60s Concise]' },
  { id: 'islamic-stories-60s-cinema', label: 'Islamic Stories 60s — Film-Grade Cinema [v2.0]' },
  { id: 'what-actually-happens', label: 'What Actually Happens [3D Sim · 45s · English]' },
  { id: 'could-you-survive', label: 'Could You Survive? [3D Tactical Survival · 45s · English]' },
  { id: 'kannada-survival-science', label: 'Kannada Survival & Science [3D Sim · 45s · ಕನ್ನಡ]' },
  { id: 'kannada-epic-mythology', label: 'Kannada Epic Mythology & Puranas [3D · 45s · ಕನ್ನಡ]' }
];

const PRIVACY_MODES = [
  { id: 'public', label: 'Public', desc: 'Go live on YouTube Shorts immediately after render' },
  { id: 'unlisted', label: 'Unlisted', desc: 'Upload hidden for private check before publishing' },
  { id: 'private', label: 'Private', desc: 'Only visible to channel owners & managers' }
];

export default function SettingsPage({
  user,
  theme = 'dark',
  onToggleTheme,
  onNavigateToDashboard,
  onNavigate
}) {
  const { isMobile, isTablet } = useBreakpoint();
  const {
    settings: videoSettings,
    updateSettings: updateVideoSettings,
    resetSettings: resetVideoSettings,
    resetTemplateSettings,
    syncAllTemplatesToGlobal
  } = useVideoSettings();
  const customizedTemplateIds = useMemo(() => getCustomizedTemplateIds(videoSettings), [videoSettings]);
  const { ready: voicesReady, loading: voicesLoading, getAllVoices } = useVoiceCatalog();
  const { allMusicTracks, allSubtitlePresets } = useDesignStudioCatalog();

  const [activeTab, setActiveTab] = useState('studio');
  const [notice, setNotice] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const us = user?.settings || {};
  const mp = user?.mcpPreferences || {};

  // ── 1. Studio & Audio Defaults (synced live with VideoSettingsProvider + MongoDB)
  const [voiceId, setVoiceId] = useState(() => videoSettings.voiceId || us.voiceId || DEFAULT_VIDEO_SETTINGS.voiceId);
  const [elevenLabsVoiceId, setElevenLabsVoiceId] = useState(() => videoSettings.elevenLabsVoiceId || us.elevenLabsVoiceId || '');
  const [voiceModel, setVoiceModel] = useState(() => resolveVoiceModelClient(videoSettings.voiceModel || us.voiceModel || mp.defaultVoiceModel, 'elevenlabs'));
  const [enableAudioTags, setEnableAudioTags] = useState(() => {
    const raw = videoSettings.enableAudioTags ?? us.enableAudioTags ?? mp.defaultEnableAudioTags;
    return raw === undefined ? true : !(raw === false || raw === 'false' || raw === 0);
  });
  const [voiceSpeed, setVoiceSpeed] = useState(() => clampVoiceSpeed(videoSettings.voiceSpeed ?? us.voiceSpeed, VOICE_SPEED_DEFAULT));
  const [language, setLanguage] = useState(() => videoSettings.language || us.language || mp.preferredLanguage || DEFAULT_VIDEO_SETTINGS.language);
  const [styleId, setStyleId] = useState(() => videoSettings.styleId || us.styleId || us.visualStyle || DEFAULT_VIDEO_SETTINGS.styleId);
  const [musicId, setMusicId] = useState(() => resolveMusicId(videoSettings.musicId || us.musicId || DEFAULT_MUSIC_ID));
  const [musicTrackUrl, setMusicTrackUrl] = useState(() => videoSettings.musicTrackUrl || us.musicTrackUrl || '');
  const [musicVolume, setMusicVolume] = useState(() => {
    const v = Number(videoSettings.musicVolume ?? us.musicVolume);
    return Number.isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08;
  });
  const [uploadMode, setUploadMode] = useState(() => (
    videoSettings.uploadMode === 'remix_ready' || us.uploadMode === 'remix_ready' ? 'remix_ready' : 'standard'
  ));
  const [voiceSearch, setVoiceSearch] = useState('');

  // Live audio audition state inside Settings
  const [auditioningVoice, setAuditioningVoice] = useState(false);
  const [playingVoiceDemo, setPlayingVoiceDemo] = useState(false);
  const [playingMusicId, setPlayingMusicId] = useState(null);
  const voiceAudioRef = useRef(null);
  const musicAudioRef = useRef(null);

  // ── 2. Subtitle Defaults (Zvid presets + word spacing)
  const [subtitleSettings, setSubtitleSettings] = useState(() => migrateSubtitleSettings({
    ...DEFAULT_VIDEO_SETTINGS.subtitleSettings,
    ...(us.subtitleSettings || {}),
    ...(videoSettings.subtitleSettings || {})
  }));

  // ── 3. YouTube & Sheets Cloud Destinations
  const [privacyStatus, setPrivacyStatus] = useState(() => videoSettings.privacyStatus || us.privacyStatus || us.defaultPrivacy || 'public');
  const [channels, setChannels] = useState([]);
  const [sheets, setSheets] = useState([]);
  const [loadingCloud, setLoadingCloud] = useState(true);
  const [creatingSheet, setCreatingSheet] = useState(false);

  // ── 4. Workspace Experience & MCP AI Agent Defaults
  const [enableSfx, setEnableSfx] = useState(() => {
    if (typeof window !== 'undefined' && window.localStorage.getItem('bangai_sfx_muted') !== null) {
      return window.localStorage.getItem('bangai_sfx_muted') !== 'true';
    }
    return us.enableSfx !== false;
  });
  const [mcpNiche, setMcpNiche] = useState(() => mp.niche || user?.niche || '');
  const [mcpTemplateId, setMcpTemplateId] = useState(() => mp.defaultTemplateId || 'world-mysteries');
  const [mcpThumbRes, setMcpThumbRes] = useState(() => mp.defaultThumbnailResolution || '2K');
  const [mcpNotes, setMcpNotes] = useState(() => mp.notes || '');

  // ── 5. Webhooks & Data
  const [billingInfo, setBillingInfo] = useState(null);
  const [webhookUrl, setWebhookUrl] = useState(() => us.webhookUrl || '');
  const [webhookSecret, setWebhookSecret] = useState(() => us.webhookSecret || '');
  const [webhookEvents, setWebhookEvents] = useState(() => (
    Array.isArray(us.webhookEvents) && us.webhookEvents.length > 0 ? us.webhookEvents : ['job.completed', 'job.failed']
  ));
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [rotatingSecret, setRotatingSecret] = useState(false);
  const [pingingWebhook, setPingingWebhook] = useState(false);
  const [pingResult, setPingResult] = useState(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => setNotice(prev => (prev?.message === message ? null : prev)), 6000);
  };

  // Stop preview audio cleanly on unmount
  useEffect(() => {
    return () => {
      try { voiceAudioRef.current?.pause(); } catch (_) {}
      try { musicAudioRef.current?.pause(); } catch (_) {}
    };
  }, []);

  // Load real YouTube channels, Google Sheets, Billing entitlements & Webhook delivery history
  const loadAccountIntegrations = async () => {
    const token = getAuthToken();
    if (!token) {
      setLoadingCloud(false);
      return;
    }
    setLoadingCloud(true);
    setLoadingLogs(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [oauthRes, sumRes, logsRes] = await Promise.all([
        fetch('/.netlify/functions/google-oauth?action=channels', { headers }).catch(() => null),
        fetch('/.netlify/functions/billing?action=summary', { headers }).catch(() => null),
        fetch('/.netlify/functions/billing?action=webhook-logs', { headers }).catch(() => null)
      ]);

      if (oauthRes?.ok) {
        const od = await oauthRes.json().catch(() => ({}));
        if (Array.isArray(od.channels)) setChannels(od.channels);
        if (Array.isArray(od.sheets)) setSheets(od.sheets);
      }
      if (sumRes?.ok) {
        const sd = await sumRes.json().catch(() => ({}));
        if (sd?.success) setBillingInfo(sd);
      }
      if (logsRes?.ok) {
        const ld = await logsRes.json().catch(() => ({}));
        if (ld?.success) {
          if (ld.webhookUrl && !webhookUrl) setWebhookUrl(ld.webhookUrl);
          if (ld.webhookSecret) setWebhookSecret(ld.webhookSecret);
          if (Array.isArray(ld.webhookEvents) && ld.webhookEvents.length) setWebhookEvents(ld.webhookEvents);
          if (Array.isArray(ld.logs)) setWebhookLogs(ld.logs);
        }
      }
    } finally {
      setLoadingCloud(false);
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    loadAccountIntegrations();

    const onOAuthMsg = (event) => {
      if (event.data?.type === 'BANG_OAUTH_SUCCESS') {
        showNotice('success', `Connected Google account: ${event.data.channel || 'YouTube Channel'}`);
        audioEngine.playSfx('success');
        loadAccountIntegrations();
      } else if (event.data?.type === 'BANG_OAUTH_ERROR') {
        showNotice('error', `Google authorization failed: ${event.data.error || 'Access denied'}`);
      }
    };
    window.addEventListener('message', onOAuthMsg);
    return () => window.removeEventListener('message', onOAuthMsg);
  }, []);

  // Voice catalog search (preserves selected voice even when filtering 23,800+ narrators)
  const voiceList = useMemo(() => {
    const all = typeof getAllVoices === 'function' ? getAllVoices() : VOICES;
    const q = voiceSearch.trim().toLowerCase();
    const matched = q
      ? all.filter(v => `${v.name} ${v.id} ${v.language} ${v.accent} ${v.category} ${v.description}`.toLowerCase().includes(q)).slice(0, 80)
      : all.slice(0, 60);

    const active = getVoiceById(voiceId) || all.find(v => v.id === voiceId || v.elevenLabsId === voiceId);
    if (active && !matched.some(v => v.id === active.id)) {
      return [active, ...matched];
    }
    return matched;
  }, [getAllVoices, voicesReady, voiceSearch, voiceId]);

  const activeVoiceObj = useMemo(() => {
    const all = typeof getAllVoices === 'function' ? getAllVoices() : VOICES;
    return getVoiceById(voiceId) || all.find(v => v.id === voiceId || v.elevenLabsId === voiceId) || {
      id: voiceId,
      name: voiceId || 'Adam',
      language: 'Universal',
      provider: /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(voiceId || '') ? 'azure' : 'elevenlabs',
      tier: 'pro'
    };
  }, [getAllVoices, voicesReady, voiceId]);

  const activeVisualStyle = useMemo(
    () => VISUAL_STYLES.find(s => s.id === styleId || s.name === styleId) || VISUAL_STYLES[0],
    [styleId]
  );

  const activeMusicTrack = useMemo(
    () => allMusicTracks.find(t => t.id === musicId) || allMusicTracks[0] || { id: 'none', name: 'No Background Music' },
    [allMusicTracks, musicId]
  );

  const activeSubtitlePreset = useMemo(
    () => allSubtitlePresets.find(p => p.id === subtitleSettings?.presetId) || allSubtitlePresets[0] || { id: 'mrbeast-viral', name: 'MrBeast Viral Pop' },
    [allSubtitlePresets, subtitleSettings?.presetId]
  );

  const defaultChannel = useMemo(
    () => channels.find(c => c.isDefault) || channels[0] || null,
    [channels]
  );

  const webhooksUnlocked = Boolean(
    user?.unlimitedCredits ||
    billingInfo?.plan?.api?.webhooksEnabled ||
    billingInfo?.api?.webhooksEnabled
  );

  const markDirty = () => setDirty(true);

  const handleSelectVoice = (chosenId) => {
    const all = typeof getAllVoices === 'function' ? getAllVoices() : VOICES;
    const match = getVoiceById(chosenId) || all.find(v => v.id === chosenId || v.elevenLabsId === chosenId);
    const isAzure = match?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(match?.id || chosenId || '');
    setVoiceId(match?.id || chosenId);
    setElevenLabsVoiceId(isAzure ? '' : (match?.elevenLabsId || match?.id || chosenId));
    markDirty();
  };

  const handleAuditionSelectedVoice = async () => {
    if (playingVoiceDemo && voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
      setPlayingVoiceDemo(false);
      return;
    }
    try { voiceAudioRef.current?.pause(); } catch (_) {}
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      setPlayingMusicId(null);
    }

    const primed = createPrimedAudio();
    voiceAudioRef.current = primed;
    setAuditioningVoice(true);
    try {
      const targetId = activeVoiceObj?.provider === 'azure'
        ? activeVoiceObj.id
        : (elevenLabsVoiceId || activeVoiceObj?.elevenLabsId || activeVoiceObj?.id || voiceId);
      const sampleText = language === 'Kannada'
        ? 'ನಮಸ್ಕಾರ! ಬ್ಯಾಂಗ್ ಎಐ ಸ್ಟುಡಿಯೋ ನಿಮ್ಮ ಧ್ವನಿ ಮತ್ತು ವೇಗದಲ್ಲಿ ವಿಡಿಯೋ ತಯಾರಿಸುತ್ತದೆ.'
        : (language === 'Hindi' || language === 'Hinglish'
          ? 'नमस्ते! बैंग एआई स्टूडियो आपकी आवाज़ और तेज़ी से वीडियो तैयार करता है।'
          : 'Welcome to Bang AI Studio. Here is how your narrator sounds at this pacing.');
      const audioSrc = await synthesizeVoicePreview({
        voiceId: targetId,
        speed: voiceSpeed,
        text: sampleText,
        provider: activeVoiceObj?.provider,
        voiceModel,
        enableAudioTags
      });
      setPlayingVoiceDemo(true);
      await playPrimedAudio(primed, audioSrc, {
        onEnded: () => {
          setPlayingVoiceDemo(false);
          voiceAudioRef.current = null;
        },
        onError: () => {
          setPlayingVoiceDemo(false);
          showNotice('error', 'Audio playback blocked by browser. Click Play once more.');
        }
      });
    } catch (err) {
      try { primed.pause(); } catch (_) {}
      setPlayingVoiceDemo(false);
      showNotice('error', err.message || 'Voice preview failed.');
    } finally {
      setAuditioningVoice(false);
    }
  };

  const handleToggleMusicAudition = (track) => {
    if (playingMusicId === track.id) {
      musicAudioRef.current?.pause();
      musicAudioRef.current = null;
      setPlayingMusicId(null);
      return;
    }
    try { musicAudioRef.current?.pause(); } catch (_) {}
    const url = track.previewUrl || track.audioUrl;
    if (!url) {
      setPlayingMusicId(null);
      return;
    }
    const audio = new Audio(url);
    audio.volume = Math.max(0.15, Math.min(0.8, musicVolume > 0 ? musicVolume * 2 : 0.35));
    musicAudioRef.current = audio;
    setPlayingMusicId(track.id);
    audio.onended = () => setPlayingMusicId(null);
    audio.onerror = () => {
      setPlayingMusicId(null);
      showNotice('error', `Could not play preview for "${track.name}".`);
    };
    audio.play().catch(() => {
      setPlayingMusicId(null);
    });
  };

  const handlePickSubtitlePreset = (preset) => {
    const next = migrateSubtitleSettings({
      ...subtitleSettings,
      ...preset,
      presetId: preset.id,
      wordSpacing: normalizeWordSpacing(subtitleSettings.wordSpacing || preset.wordSpacing)
    });
    setSubtitleSettings(next);
    markDirty();
  };

  const handleToggleSfx = (enabled) => {
    const next = Boolean(enabled);
    setEnableSfx(next);
    audioEngine.setMuted(!next);
    if (next) audioEngine.playSfx('success');
    markDirty();
  };

  const handleConnectGoogle = () => {
    audioEngine.playSfx('click');
    const token = getAuthToken();
    const uid = user?.id || user?._id || 'creator';
    const email = user?.email || '';
    const connectUrl = `/.netlify/functions/google-oauth?action=connect&userId=${encodeURIComponent(uid)}&email=${encodeURIComponent(email)}&returnUrl=${encodeURIComponent(window.location.origin + '/#/settings')}&token=${encodeURIComponent(token || '')}`;
    try {
      const popup = window.open(connectUrl, 'BangGoogleOAuth', 'width=560,height=680,status=no,toolbar=no,menubar=no');
      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        window.location.href = connectUrl;
      }
    } catch (_) {
      window.location.href = connectUrl;
    }
  };

  const handleSetDefaultChannel = async (channelId) => {
    audioEngine.playSfx('click');
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=set-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ channelId })
      });
      if (!res.ok) throw new Error('Could not update default YouTube channel.');
      setChannels(prev => prev.map(c => ({ ...c, isDefault: c.channelId === channelId })));
      showNotice('success', 'Default YouTube upload channel updated.');
    } catch (err) {
      showNotice('error', err.message);
    }
  };

  const handleSetDefaultSheet = async (sheetId) => {
    audioEngine.playSfx('click');
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=set-default', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sheetId })
      });
      if (!res.ok) throw new Error('Could not update default Google Sheet.');
      setSheets(prev => prev.map(s => ({ ...s, isDefault: s.sheetId === sheetId || s.spreadsheetId === sheetId })));
      showNotice('success', 'Default Google Sheet log destination updated.');
    } catch (err) {
      showNotice('error', err.message);
    }
  };

  const handleAutoCreateSheet = async () => {
    setCreatingSheet(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/google-oauth?action=add-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: '{}'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.sheet) {
        setSheets(prev => [data.sheet, ...prev]);
        showNotice('success', 'Created "Bang AI Production Log" Google Sheet in Drive.');
        audioEngine.playSfx('success');
      } else {
        showNotice('error', data.error || 'Connect Google OAuth first so Bang AI can create a Sheet.');
      }
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleRotateWebhookSecret = async () => {
    setRotatingSecret(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=rotate-webhook-secret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: '{}'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not rotate signing secret.');
      setWebhookSecret(data.webhookSecret || '');
      showNotice('success', 'Generated fresh HMAC-SHA256 webhook signing secret.');
      audioEngine.playSfx('success');
    } catch (err) {
      showNotice('error', err.message);
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleSendWebhookTest = async () => {
    setPingingWebhook(true);
    setPingResult(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=test-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim(), webhookSecret: webhookSecret.trim() })
      });
      const data = await res.json().catch(() => ({}));
      setPingResult({
        success: Boolean(data.success),
        message: data.message || data.reason || data.error || `HTTP ${res.status}`,
        latencyMs: data.latencyMs || 0
      });
      audioEngine.playSfx(data.success ? 'success' : 'error');
      loadAccountIntegrations();
    } catch (err) {
      setPingResult({ success: false, message: err.message, latencyMs: 0 });
    } finally {
      setPingingWebhook(false);
    }
  };

  const handleSaveAll = async (e) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    try {
      const cleanMusicId = uploadMode === 'remix_ready' ? 'none' : resolveMusicId(musicId);
      const cleanMusicVol = uploadMode === 'remix_ready' ? 0 : Math.max(0, Math.min(0.4, Number(musicVolume) || 0));
      const cleanMusicUrl = cleanMusicId === 'none' ? '' : (musicTrackUrl || activeMusicTrack?.audioUrl || '');
      const cleanSpeed = clampVoiceSpeed(voiceSpeed, VOICE_SPEED_DEFAULT);
      const cleanSubs = migrateSubtitleSettings(subtitleSettings);
      const visualMeta = VISUAL_STYLES.find(s => s.id === styleId || s.name === styleId) || VISUAL_STYLES[0];

      // 1. Live Studio Context Sync (Design Studio + AI Director + Templates immediately pick this up)
      updateVideoSettings({
        voiceId,
        elevenLabsVoiceId,
        voiceModel,
        enableAudioTags,
        voiceSpeed: cleanSpeed,
        styleId: visualMeta.id,
        visualStyle: visualMeta.name,
        language,
        musicId: cleanMusicId,
        musicTrackUrl: cleanMusicUrl,
        musicVolume: cleanMusicVol,
        uploadMode,
        privacyStatus,
        subtitleSettings: cleanSubs
      });

      audioEngine.setMuted(!enableSfx);

      // 2. Unified MongoDB Persistence (user.settings + mcpPreferences for API/MCP agents)
      const settingsPayload = {
        voiceId,
        elevenLabsVoiceId,
        voiceModel,
        enableAudioTags,
        voiceSpeed: cleanSpeed,
        styleId: visualMeta.id,
        visualStyle: visualMeta.name,
        language,
        musicId: cleanMusicId,
        musicTrackUrl: cleanMusicUrl,
        musicVolume: cleanMusicVol,
        uploadMode,
        privacyStatus,
        subtitleSettings: cleanSubs,
        templateOverrides: videoSettings?.templateOverrides || {},
        enableSfx,
        webhookUrl: webhookUrl.trim(),
        webhookSecret: webhookSecret.trim(),
        webhookEvents
      };

      const mcpPayload = {
        preferredLanguage: language,
        niche: mcpNiche.trim(),
        defaultTemplateId: mcpTemplateId,
        defaultVoiceId: voiceId,
        defaultVoiceModel: resolveVoiceModelClient(voiceModel, /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(voiceId || '') ? 'azure' : 'elevenlabs'),
        defaultEnableAudioTags: enableAudioTags !== false,
        defaultVoiceSpeed: cleanSpeed,
        defaultVisualStyle: visualMeta.id,
        defaultThumbnailResolution: mcpThumbRes,
        defaultSubtitleStyle: cleanSubs.presetId,
        defaultSubtitleSettings: cleanSubs,
        defaultMusicId: cleanMusicId,
        defaultMusicTrackUrl: cleanMusicUrl,
        defaultMusicVolume: cleanMusicVol,
        defaultUploadMode: uploadMode,
        defaultPrivacyStatus: privacyStatus,
        defaultChannelId: defaultChannel?.channelId || '',
        templateOverrides: videoSettings?.templateOverrides || {},
        notes: mcpNotes.trim().slice(0, 500)
      };

      await updateUserSettings(settingsPayload, { mcpPreferences: mcpPayload });
      setDirty(false);
      audioEngine.playSfx('boom');
      showNotice('success', 'Saved cleanly — live across Design Studio, AI Director, Templates, and MCP AI Agents.');
    } catch (err) {
      audioEngine.playSfx('error');
      showNotice('error', err.message || 'Could not save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setConfirmResetOpen(false);
    setIsSaving(true);
    try {
      resetVideoSettings();
      const def = DEFAULT_VIDEO_SETTINGS;
      setVoiceId(def.voiceId);
      setElevenLabsVoiceId(def.elevenLabsVoiceId);
      setVoiceModel(def.voiceModel || DEFAULT_VOICE_MODEL);
      setEnableAudioTags(def.enableAudioTags !== false);
      setVoiceSpeed(def.voiceSpeed);
      setLanguage(def.language);
      setStyleId(def.styleId);
      setMusicId(def.musicId);
      setMusicTrackUrl('');
      setMusicVolume(def.musicVolume);
      setUploadMode(def.uploadMode);
      setPrivacyStatus(def.privacyStatus);
      setSubtitleSettings(def.subtitleSettings);
      setEnableSfx(true);
      audioEngine.setMuted(false);

      await updateUserSettings(
        {
          voiceId: def.voiceId,
          elevenLabsVoiceId: '',
          voiceModel: def.voiceModel || DEFAULT_VOICE_MODEL,
          enableAudioTags: def.enableAudioTags !== false,
          voiceSpeed: def.voiceSpeed,
          styleId: def.styleId,
          visualStyle: def.visualStyle,
          language: def.language,
          musicId: def.musicId,
          musicTrackUrl: '',
          musicVolume: def.musicVolume,
          uploadMode: def.uploadMode,
          privacyStatus: def.privacyStatus,
          subtitleSettings: def.subtitleSettings,
          enableSfx: true,
          webhookUrl: webhookUrl.trim(),
          webhookSecret: webhookSecret.trim(),
          webhookEvents
        },
        {
          replaceSettings: true,
          mcpPreferences: {
            preferredLanguage: def.language,
            defaultVoiceId: def.voiceId,
            defaultVoiceSpeed: def.voiceSpeed,
            defaultVisualStyle: def.styleId,
            defaultSubtitleStyle: def.subtitleSettings.presetId,
            defaultSubtitleSettings: def.subtitleSettings,
            defaultMusicId: def.musicId,
            defaultMusicVolume: def.musicVolume,
            defaultUploadMode: def.uploadMode,
            defaultPrivacyStatus: def.privacyStatus,
            notes: mcpNotes.trim(),
            niche: mcpNiche.trim(),
            defaultTemplateId: mcpTemplateId,
            defaultThumbnailResolution: mcpThumbRes
          }
        }
      );
      setDirty(false);
      audioEngine.playSfx('success');
      showNotice('success', 'Restored Studio & AI defaults locally and in MongoDB.');
    } catch (err) {
      showNotice('error', err.message || 'Reset failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearCaches = () => {
    try {
      localStorage.removeItem('bangai_pending_prompt');
      localStorage.removeItem('bangai_voice_cache');
      voiceAudioRef.current?.pause();
      musicAudioRef.current?.pause();
      setPlayingVoiceDemo(false);
      setPlayingMusicId(null);
    } catch (_) {}
    audioEngine.playSfx('click');
    showNotice('success', 'Cleared local prompt drafts & audio preview buffers (session preserved).');
  };

  const handleExportAccountBundle = async () => {
    setExporting(true);
    try {
      const bundle = await exportUserData();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bangai-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice('success', 'Downloaded your complete Bang AI account & settings JSON export.');
    } catch (err) {
      showNotice('error', err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const goTo = (route) => {
    if (typeof onNavigate === 'function') onNavigate(route);
    else window.location.hash = `#/${route}`;
  };

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px',
    padding: isMobile ? '16px 14px' : '24px'
  };

  const inputStyle = {
    width: '100%',
    background: 'var(--bg-input)',
    border: '1px solid var(--border-medium)',
    borderRadius: '10px',
    padding: '10px 12px',
    fontSize: '13px',
    color: 'var(--text-primary)',
    outline: 'none',
    boxSizing: 'border-box'
  };

  const labelStyle = {
    fontSize: '11.5px',
    fontWeight: 800,
    color: 'var(--text-secondary)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    display: 'block',
    marginBottom: '6px'
  };

  const spacingMeta = getWordSpacingMeta(subtitleSettings?.wordSpacing);

  return (
    <form
      onSubmit={handleSaveAll}
      style={{ maxWidth: '1160px', margin: '0 auto', padding: isMobile ? '18px 12px 72px' : '32px 24px 96px', width: '100%' }}
    >
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 11px',
              borderRadius: '99px', background: 'rgba(255,79,0,0.1)', border: '1px solid rgba(255,79,0,0.28)',
              color: '#ff6d2b', fontSize: '11px', fontWeight: 800
            }}>
              <Settings size={12} />
              <span>STUDIO COMMAND SETTINGS</span>
            </span>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 11px',
              borderRadius: '99px',
              background: dirty ? 'rgba(245,158,11,0.14)' : 'rgba(16,185,129,0.12)',
              border: `1px solid ${dirty ? 'rgba(245,158,11,0.4)' : 'rgba(16,185,129,0.35)'}`,
              color: dirty ? '#fbbf24' : '#34d399',
              fontSize: '11px', fontWeight: 700
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: dirty ? '#f59e0b' : '#10b981' }} />
              {dirty ? 'Unsaved Edits' : 'Live Synced (Studio + MongoDB + MCP)'}
            </span>
          </div>
          <h1 className="font-display" style={{ fontSize: 'clamp(24px, 3.5vw, 32px)', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Workspace &amp; Automation Settings
          </h1>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '5px 0 0' }}>
            Every control here directly configures your active Design Studio, AI Director, Templates, YouTube destinations, and connected AI Agents.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
          {typeof onNavigateToDashboard === 'function' && (
            <button
              type="button"
              onClick={onNavigateToDashboard}
              className="btn-outline"
              style={{ padding: '10px 15px', fontSize: '12.5px', fontWeight: 700, borderRadius: '10px', cursor: 'pointer' }}
            >
              Back to Studio
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="btn-glow"
            style={{
              padding: '10px 20px', fontSize: '13px', fontWeight: 800,
              display: 'inline-flex', alignItems: 'center', gap: '7px',
              justifyContent: 'center', flex: isMobile ? 1 : 'initial'
            }}
          >
            {isSaving ? <RefreshCw size={14} className="spin-animation" /> : <Save size={14} />}
            <span>{isSaving ? 'Syncing...' : 'Save & Sync Settings'}</span>
          </button>
        </div>
      </div>

      {/* Live Quick Snapshot Ribbon */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
        gap: '10px',
        marginBottom: '20px'
      }}>
        {[
          { k: 'Default Voice', v: `${activeVoiceObj?.name || 'Adam'} (${Number(voiceSpeed).toFixed(2)}x)`, color: '#6366f1' },
          { k: 'Background Mix', v: uploadMode === 'remix_ready' ? 'Remix Ready (0%)' : `${activeMusicTrack?.name?.slice(0, 22) || 'Default'} (${Math.round(musicVolume * 100)}%)`, color: '#10b981' },
          { k: 'Zvid Subtitles', v: `${activeSubtitlePreset?.name || 'Preset'} · ${spacingMeta.label}`, color: '#f59e0b' },
          { k: 'Upload Target', v: defaultChannel ? `${defaultChannel.channelTitle} (${privacyStatus})` : `No Channel · ${privacyStatus}`, color: '#06b6d4' },
          { k: 'Theme & SFX', v: `${theme === 'light' ? 'Daylight' : 'Dark Studio'} · SFX ${enableSfx ? 'On' : 'Muted'}`, color: '#ec4899' }
        ].map(chip => (
          <div key={chip.k} style={{
            padding: '10px 12px',
            borderRadius: '12px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderLeft: `3px solid ${chip.color}`
          }}>
            <div style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
              {chip.k}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {chip.v}
            </div>
          </div>
        ))}
      </div>

      {/* Inline Status Notice */}
      {notice && (
        <div style={{
          marginBottom: '18px', padding: '12px 16px', borderRadius: '12px',
          background: notice.type === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
          border: `1px solid ${notice.type === 'success' ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}`,
          color: notice.type === 'success' ? '#10b981' : '#f87171',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', fontWeight: 600, gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {notice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{notice.message}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
        {[
          { id: 'studio', label: 'Studio & Audio', icon: Sliders },
          { id: 'subtitles', label: 'Subtitles (Zvid)', icon: Type },
          { id: 'publishing', label: 'YouTube & Sheets', icon: Share2 },
          { id: 'agent', label: 'Experience & AI Agent', icon: BangAIBoltIcon },
          { id: 'webhooks', label: 'Webhooks & Data', icon: Webhook }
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
                background: isActive ? 'linear-gradient(135deg, #ff4f00, #ea580c)' : 'var(--bg-card)',
                color: isActive ? '#ffffff' : 'var(--text-secondary)',
                border: `1px solid ${isActive ? 'transparent' : 'var(--border-subtle)'}`,
                fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '7px',
                boxShadow: isActive ? '0 4px 14px rgba(255,79,0,0.28)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* TAB 1: STUDIO & AUDIO DEFAULTS                                  */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'studio' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Voice & Speed Card */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  AI Narrator Voice &amp; JSON2Video Speed
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Search Azure Neural &amp; 23,800+ Studio voices, audition live at your exact speed, and sync across all generators.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goTo('studio/voices')}
                className="btn-outline"
                style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
              >
                <Mic size={13} />
                <span>Open Full Voice Matrix</span>
                <ArrowUpRight size={12} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.1fr 0.9fr', gap: '16px', alignItems: 'start' }}>
              {/* Search & Voice Select */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={labelStyle}>Default AI Voice ({voicesLoading ? 'Loading catalog...' : `${voiceList.length} shown`})</label>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={voiceSearch}
                    onChange={(e) => setVoiceSearch(e.target.value)}
                    placeholder="Filter voices by name, Hindi, English, accent..."
                    style={{ ...inputStyle, paddingLeft: '32px' }}
                  />
                </div>
                <select
                  aria-label="Default AI voice"
                  value={voiceId}
                  onChange={(e) => handleSelectVoice(e.target.value)}
                  style={inputStyle}
                >
                  {voiceList.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.language || 'Universal'} · {v.provider === 'azure' ? 'Azure Neural' : 'Studio'})
                    </option>
                  ))}
                </select>

                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px',
                  padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {activeVoiceObj?.name || voiceId}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {activeVoiceObj?.language || 'Universal'} • {activeVoiceObj?.provider === 'azure' ? 'Azure Neural' : 'ElevenLabs via JSON2Video'} • {Number(voiceSpeed).toFixed(2)}x
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={auditioningVoice}
                    onClick={handleAuditionSelectedVoice}
                    style={{
                      padding: '7px 12px', borderRadius: '8px', border: 'none', cursor: auditioningVoice ? 'wait' : 'pointer',
                      background: playingVoiceDemo ? 'rgba(239,68,68,0.18)' : 'rgba(99,102,241,0.18)',
                      color: playingVoiceDemo ? '#f87171' : '#a5b4fc',
                      fontSize: '11.5px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '6px'
                    }}
                  >
                    {auditioningVoice ? (
                      <><Loader2 size={13} className="spin-animation" /><span>Synthesizing...</span></>
                    ) : playingVoiceDemo ? (
                      <><Square size={12} /><span>Stop Audio</span></>
                    ) : (
                      <><Play size={12} /><span>Audition ({Number(voiceSpeed).toFixed(2)}x)</span></>
                    )}
                  </button>
                </div>
              </div>

              {/* Speed & Language */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <VoiceSpeedControl
                  value={voiceSpeed}
                  onChange={(val) => { setVoiceSpeed(val); markDirty(); }}
                  compact
                  accentColor="#ff4f00"
                  label="Default Narration Speed (0.50x–4.00x)"
                />
                <VoiceEngineControls
                  voiceId={voiceId}
                  voiceModel={voiceModel}
                  onVoiceModelChange={(val) => { setVoiceModel(val); markDirty(); }}
                  enableAudioTags={enableAudioTags}
                  onEnableAudioTagsChange={(val) => { setEnableAudioTags(val); markDirty(); }}
                  compact
                  accentColor="#ff4f00"
                />
                <div>
                  <label style={labelStyle}>Default Script &amp; Narration Language</label>
                  <select
                    aria-label="Default script language"
                    value={language}
                    onChange={(e) => { setLanguage(e.target.value); markDirty(); }}
                    style={inputStyle}
                  >
                    {LANGUAGES.map(l => (
                      <option key={l.id} value={l.id}>{l.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Visual Style Grid */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Default Visual Direction Style
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                Applied as the opening art direction in AI Video Director.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '10px' }}>
              {VISUAL_STYLES.map((vs) => {
                const selected = styleId === vs.id || styleId === vs.name;
                return (
                  <button
                    key={vs.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setStyleId(vs.id); markDirty(); }}
                    style={{
                      textAlign: 'left', padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                      background: selected ? `${vs.color}16` : 'var(--bg-input)',
                      border: `1.5px solid ${selected ? vs.color : 'var(--border-subtle)'}`,
                      display: 'flex', flexDirection: 'column', gap: '5px', transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 800, color: selected ? vs.color : 'var(--text-primary)' }}>{vs.name}</span>
                      <span style={{
                        fontSize: '9.5px', fontWeight: 800, padding: '2px 6px', borderRadius: '99px',
                        background: `${vs.color}25`, color: vs.color
                      }}>
                        {vs.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.4 }}>{vs.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Music & Shorts Remix Ready */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Background Soundtrack &amp; Shorts Remix Mode
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Choose royalty-free BGM or export Voiceover-Only for YouTube’s native trending sounds.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goTo('studio/music')}
                className="btn-outline"
                style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
              >
                <Music size={13} />
                <span>Upload BYOM / Open Music Vault</span>
                <ArrowUpRight size={12} />
              </button>
            </div>

            {/* Remix Ready Toggle + Volume */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
              <label style={{
                padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                background: uploadMode === 'remix_ready' ? 'rgba(99,102,241,0.14)' : 'var(--bg-input)',
                border: `1.5px solid ${uploadMode === 'remix_ready' ? '#6366f1' : 'var(--border-subtle)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'
              }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    YouTube Shorts Remix Ready Mode
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Exports pure narration (0% BGM) so you can attach trending audio directly in YouTube Shorts.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={uploadMode === 'remix_ready'}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUploadMode(checked ? 'remix_ready' : 'standard');
                    if (checked) {
                      setMusicId('none');
                      setMusicTrackUrl('');
                    } else if (musicId === 'none') {
                      setMusicId(DEFAULT_MUSIC_ID);
                    }
                    markDirty();
                  }}
                  style={{ width: '18px', height: '18px', accentColor: '#6366f1', flexShrink: 0 }}
                />
              </label>

              <div style={{
                padding: '12px 14px', borderRadius: '12px',
                background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '8px',
                opacity: uploadMode === 'remix_ready' ? 0.5 : 1
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700 }}>
                  <span>Under-Voice BGM Mix Volume</span>
                  <span style={{ color: '#10b981' }}>{uploadMode === 'remix_ready' ? 'Muted (Remix Ready)' : `${Math.round(musicVolume * 100)}%`}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.01}
                  disabled={uploadMode === 'remix_ready'}
                  value={uploadMode === 'remix_ready' ? 0 : musicVolume}
                  onChange={(e) => { setMusicVolume(parseFloat(e.target.value)); markDirty(); }}
                  style={{ width: '100%', accentColor: '#10b981', cursor: uploadMode === 'remix_ready' ? 'not-allowed' : 'pointer' }}
                />
              </div>
            </div>

            {/* Compact Playable Track Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '8px' }}>
              {allMusicTracks.slice(0, 12).map((t) => {
                const isSel = musicId === t.id;
                const isPlay = playingMusicId === t.id;
                const hasAudio = Boolean(t.audioUrl || t.previewUrl);
                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      audioEngine.playSfx('click');
                      setMusicId(t.id);
                      setMusicTrackUrl(t.audioUrl || '');
                      setUploadMode(t.id === 'none' ? 'remix_ready' : 'standard');
                      markDirty();
                    }}
                    style={{
                      padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                      background: isSel ? 'rgba(16,185,129,0.12)' : 'var(--bg-input)',
                      border: `1.5px solid ${isSel ? '#10b981' : 'var(--border-subtle)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.name}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        {t.genre || t.moodLabel || 'Royalty-Free'} • {t.source === 'byom' ? 'My Upload (BYOM)' : 'CC0 Safe'}
                      </div>
                    </div>
                    {hasAudio && (
                      <button
                        type="button"
                        aria-label={isPlay ? `Stop ${t.name}` : `Play ${t.name}`}
                        onClick={(ev) => { ev.stopPropagation(); handleToggleMusicAudition(t); }}
                        style={{
                          width: '30px', height: '30px', borderRadius: '8px', border: 'none', cursor: 'pointer', flexShrink: 0,
                          background: isPlay ? 'rgba(239,68,68,0.2)' : 'rgba(16,185,129,0.2)',
                          color: isPlay ? '#f87171' : '#34d399',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {isPlay ? <Square size={12} /> : <Play size={12} />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Template Studio Customizations Summary & Sync */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Per-Template Voice, Subtitle &amp; Music Overrides
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Each AI Template inherits the Global Studio defaults above unless customized separately below or from its Template card.
                </p>
              </div>
              {customizedTemplateIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('success');
                    syncAllTemplatesToGlobal({
                      voiceId,
                      elevenLabsVoiceId,
                      voiceModel,
                      enableAudioTags,
                      voiceSpeed: clampVoiceSpeed(voiceSpeed, VOICE_SPEED_DEFAULT),
                      musicId,
                      musicTrackUrl,
                      musicVolume,
                      uploadMode,
                      privacyStatus,
                      subtitleSettings: migrateSubtitleSettings(subtitleSettings)
                    });
                    showNotice('success', 'Applied Global Studio settings across all 8 AI Templates.');
                  }}
                  className="btn-outline"
                  style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: '#818cf8', borderColor: 'rgba(99,102,241,0.4)' }}
                >
                  <Layers size={13} />
                  <span>Sync All Templates to Global ({customizedTemplateIds.length} custom)</span>
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '8px' }}>
              {TEMPLATE_PROFILES.map((tp) => {
                const eff = resolveEffectiveTemplateSettings(videoSettings, tp.id);
                const subName = allSubtitlePresets.find(p => p.id === eff.subtitleSettings?.presetId)?.name || eff.subtitleSettings?.presetId || 'Viral Pop';
                const musicName = eff.uploadMode === 'remix_ready' || eff.musicId === 'none'
                  ? 'No BGM'
                  : (allMusicTracks.find(t => t.id === eff.musicId)?.name || eff.musicId);
                const chObj = eff.overrideGroups?.channel && eff.selectedChannelId
                  ? channels.find(c => c.channelId === eff.selectedChannelId)
                  : null;
                const channelLabel = eff.overrideGroups?.channel && eff.selectedChannelId
                  ? ` · 📺 ${chObj?.channelTitle || chObj?.title || eff.channelTitle || eff.selectedChannelId}`
                  : '';
                return (
                  <div
                    key={tp.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '11px',
                      background: eff.hasOverride ? 'rgba(99,102,241,0.08)' : 'var(--bg-input)',
                      border: `1px solid ${eff.hasOverride ? 'rgba(99,102,241,0.35)' : 'var(--border-subtle)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '14px' }}>{tp.emoji}</span>
                        <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{tp.shortTitle}</span>
                        <span style={{
                          fontSize: '9.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '99px',
                          background: eff.hasOverride ? 'rgba(99,102,241,0.18)' : 'rgba(16,185,129,0.12)',
                          color: eff.hasOverride ? '#a5b4fc' : '#34d399'
                        }}>
                          {eff.hasOverride ? 'Custom' : 'Global'}
                        </span>
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {tp.isNativeVoice ? 'Native Voice' : `${eff.voiceName || eff.voiceId} (${Number(eff.voiceSpeed).toFixed(2)}x · ${eff.effectiveVoiceModel || eff.voiceModel || DEFAULT_VOICE_MODEL})`} · {subName} · {musicName}{channelLabel}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {eff.hasOverride && (
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playSfx('click');
                            resetTemplateSettings(tp.id);
                            showNotice('success', `Reset ${tp.shortTitle} back to Global Studio defaults.`);
                          }}
                          style={{
                            padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-card)', color: 'var(--text-secondary)', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => goTo(`studio/voices?template=${encodeURIComponent(tp.id)}&returnTo=settings`)}
                        style={{
                          padding: '4px 8px', borderRadius: '6px', border: '1px solid rgba(99,102,241,0.3)',
                          background: 'rgba(99,102,241,0.12)', color: '#a5b4fc', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer'
                        }}
                      >
                        Studio ↗
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* TAB 2: SUBTITLES (REAL ZVID PRESETS + WORD SPACING + PREVIEW)   */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'subtitles' && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: (isMobile || isTablet) ? '1fr' : '1.25fr 0.75fr',
          gap: '18px',
          alignItems: 'start'
        }}>
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Zvid.io Kinetic Subtitle Defaults ({allSubtitlePresets.length} Verified)
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  100% synced with real 1080×1920 Zvid render presets — no legacy fake slugs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goTo('studio/subtitles')}
                className="btn-outline"
                style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
              >
                <Palette size={13} />
                <span>Open Full Subtitle Lab</span>
                <ArrowUpRight size={12} />
              </button>
            </div>

            {/* Word Spacing Between Words */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>Space Between Words (Zvid &amp; Simulator)</label>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#34d399' }}>{spacingMeta.label}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '8px' }}>
                {WORD_SPACING_OPTIONS.map((opt) => {
                  const active = normalizeWordSpacing(subtitleSettings?.wordSpacing) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSubtitleSettings(prev => migrateSubtitleSettings({ ...prev, wordSpacing: opt.id }));
                        markDirty();
                      }}
                      style={{
                        padding: '9px 10px', borderRadius: '10px', cursor: 'pointer', textAlign: 'left',
                        background: active ? 'rgba(16,185,129,0.16)' : 'var(--bg-input)',
                        border: `1.5px solid ${active ? '#10b981' : 'var(--border-subtle)'}`,
                        color: active ? '#34d399' : 'var(--text-secondary)',
                        display: 'flex', flexDirection: 'column', gap: '2px'
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 800 }}>{opt.label}</span>
                      <span style={{ fontSize: '10px', opacity: 0.78 }}>{opt.badge}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Screen Position (10 Zones · Lower-Middle Shorts Safe) */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>Screen Position (10 Zones · Shorts Safe)</label>
                <span style={{ fontSize: '11px', fontWeight: 800, color: normalizeSubtitlePosition(subtitleSettings?.position) === 'lower-middle' ? '#34d399' : '#fbbf24' }}>
                  {normalizeSubtitlePosition(subtitleSettings?.position)}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                {SUBTITLE_POSITIONS.map((pos) => {
                  const active = normalizeSubtitlePosition(subtitleSettings?.position) === pos.value;
                  const isLowerMid = pos.id === 'lower-middle';
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setSubtitleSettings(prev => migrateSubtitleSettings({ ...prev, position: pos.value }));
                        markDirty();
                      }}
                      style={{
                        gridColumn: isLowerMid ? '1 / -1' : undefined,
                        padding: isLowerMid ? '8px 11px' : '7px 8px',
                        borderRadius: '9px',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: 700,
                        background: active
                          ? (isLowerMid ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.16)')
                          : (isLowerMid ? 'rgba(16,185,129,0.06)' : 'var(--bg-input)'),
                        border: `1.5px solid ${active ? (isLowerMid ? '#10b981' : '#f59e0b') : (isLowerMid ? 'rgba(16,185,129,0.35)' : 'var(--border-subtle)')}`,
                        color: active ? (isLowerMid ? '#34d399' : '#fbbf24') : (isLowerMid ? '#6ee7b7' : 'var(--text-secondary)'),
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: isLowerMid ? 'space-between' : 'center',
                        gap: '5px'
                      }}
                    >
                      <span>{isLowerMid ? 'Lower-Middle Safe Zone (Zack D. Films)' : pos.id.replace('-', ' ')}</span>
                      {isLowerMid && (
                        <span style={{ fontSize: '9px', fontWeight: 800, padding: '1px 6px', borderRadius: '99px', background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>
                          SHORTS SAFE
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Presets Grid */}
            <div>
              <label style={labelStyle}>Choose Verified Kinetic Preset</label>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '9px' }}>
                {allSubtitlePresets.map((preset) => {
                  const selected = subtitleSettings?.presetId === preset.id;
                  const animInfo = SUBTITLE_ANIMATIONS.find(a => a.id === preset.animation);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => { audioEngine.playSfx('click'); handlePickSubtitlePreset(preset); }}
                      style={{
                        textAlign: 'left', padding: '11px 12px', borderRadius: '11px', cursor: 'pointer',
                        background: selected ? 'rgba(245,158,11,0.14)' : 'var(--bg-input)',
                        border: `1.5px solid ${selected ? '#f59e0b' : 'var(--border-subtle)'}`,
                        display: 'flex', flexDirection: 'column', gap: '4px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 800, color: selected ? '#fbbf24' : 'var(--text-primary)' }}>
                          {preset.name}
                        </span>
                        <span style={{
                          fontSize: '9.5px', fontWeight: 700, padding: '2px 6px', borderRadius: '99px',
                          background: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)'
                        }}>
                          {animInfo?.name || preset.animation}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: preset.wordColor || '#FFE600', border: '1px solid rgba(255,255,255,0.25)' }} />
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: preset.lineColor || '#FFFFFF', border: '1px solid rgba(255,255,255,0.25)' }} />
                        <span>{preset.fontFamily} · {preset.fontSize || 76}px · {preset.position}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live 9:16 Simulator */}
          <div style={{
            ...cardSurface,
            position: (isMobile || isTablet) ? 'relative' : 'sticky',
            top: '80px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '10px',
            background: 'linear-gradient(165deg, rgba(15,23,42,0.92), rgba(5,7,14,0.98))'
          }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#e2e8f0' }}>Live 9:16 Preview</span>
              <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#34d399' }}>Gap: {spacingMeta.label}</span>
            </div>
            <SubtitleLivePreview
              subtitleSettings={subtitleSettings}
              presetName={activeSubtitlePreset?.name || ''}
              customFrameWidth={228}
              compact
            />
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* TAB 3: YOUTUBE CHANNELS & GOOGLE SHEETS DESTINATIONS            */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'publishing' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Default Visibility */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Default YouTube Upload Visibility
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                Controls privacy status used across AI Director auto-publish, Templates, and MCP publishing tools.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '10px' }}>
              {PRIVACY_MODES.map(m => {
                const active = privacyStatus === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setPrivacyStatus(m.id); markDirty(); }}
                    style={{
                      textAlign: 'left', padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                      background: active ? 'rgba(255,79,0,0.12)' : 'var(--bg-input)',
                      border: `1.5px solid ${active ? '#ff4f00' : 'var(--border-subtle)'}`
                    }}
                  >
                    <div style={{ fontSize: '13.5px', fontWeight: 800, color: active ? '#ff6d2b' : 'var(--text-primary)' }}>
                      {m.label}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connected YouTube Channels */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Connected YouTube Channels ({channels.length})
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Pick the default upload channel for 1-click generation and autonomous schedules.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={loadAccountIntegrations}
                  className="btn-outline"
                  style={{ padding: '7px 11px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
                >
                  <RefreshCw size={12} className={loadingCloud ? 'spin-animation' : ''} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  className="btn-glow"
                  style={{ padding: '7px 14px', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer' }}
                >
                  + Connect Google / YouTube
                </button>
              </div>
            </div>

            {channels.length === 0 ? (
              <div style={{
                padding: '18px', borderRadius: '12px', background: 'var(--bg-input)',
                border: '1px dashed var(--border-medium)', fontSize: '12.5px', color: 'var(--text-muted)'
              }}>
                {loadingCloud ? 'Loading connected YouTube channels...' : 'No YouTube channel connected yet. Click "+ Connect Google / YouTube" above to authorize uploads.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {channels.map(ch => {
                  const expired = Boolean(ch.needsReconnect || ch.isTokenExpired);
                  return (
                    <div key={ch.channelId} style={{
                      padding: '11px 14px', borderRadius: '12px', background: 'var(--bg-input)',
                      border: `1px solid ${ch.isDefault ? 'rgba(16,185,129,0.45)' : 'var(--border-subtle)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: '50%', background: 'rgba(239,68,68,0.16)', color: '#f87171',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '13px'
                        }}>
                          <Film size={15} />
                        </div>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {ch.channelTitle || 'YouTube Channel'}
                          </div>
                          <div style={{ fontSize: '11px', color: expired ? '#f87171' : '#34d399', fontWeight: 700 }}>
                            {expired ? 'Token expired — reconnect OAuth' : 'OAuth Token Healthy'} · ID: {ch.channelId}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {expired && (
                          <button type="button" onClick={handleConnectGoogle} className="btn-outline" style={{ padding: '6px 10px', fontSize: '11px', color: '#f87171', cursor: 'pointer' }}>
                            Reconnect
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={ch.isDefault}
                          onClick={() => handleSetDefaultChannel(ch.channelId)}
                          style={{
                            padding: '6px 12px', borderRadius: '8px', border: 'none', cursor: ch.isDefault ? 'default' : 'pointer',
                            background: ch.isDefault ? 'rgba(16,185,129,0.2)' : 'rgba(99,102,241,0.18)',
                            color: ch.isDefault ? '#34d399' : '#a5b4fc',
                            fontSize: '11.5px', fontWeight: 800
                          }}
                        >
                          {ch.isDefault ? 'Default Channel' : 'Set as Default'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Connected Google Sheets Logs */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Google Sheets Production Logs ({sheets.length})
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Automatically append script metadata, video URLs, and upload links to Drive.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={creatingSheet}
                  onClick={handleAutoCreateSheet}
                  className="btn-outline"
                  style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
                >
                  <FileSpreadsheet size={13} />
                  <span>{creatingSheet ? 'Creating...' : '1-Click Create Sheet in Drive'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => goTo('profile')}
                  className="btn-outline"
                  style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
                >
                  <span>Manage Cast &amp; Sheets</span>
                  <ArrowUpRight size={12} />
                </button>
              </div>
            </div>

            {sheets.length === 0 ? (
              <div style={{
                padding: '16px', borderRadius: '12px', background: 'var(--bg-input)',
                border: '1px dashed var(--border-medium)', fontSize: '12.5px', color: 'var(--text-muted)'
              }}>
                No Google Sheet linked yet. Click "1-Click Create Sheet in Drive" after connecting Google OAuth.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {sheets.map((s) => {
                  const sid = s.sheetId || s.spreadsheetId;
                  const sheetUrl = s.url || (s.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${s.spreadsheetId}` : '');
                  return (
                    <div key={sid} style={{
                      padding: '10px 14px', borderRadius: '11px', background: 'var(--bg-input)',
                      border: `1px solid ${s.isDefault ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FileSpreadsheet size={16} color="#10b981" />
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>{s.title || 'Production Log'}</div>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>ID: {s.spreadsheetId || sid}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        {sheetUrl && (
                          <a href={sheetUrl} target="_blank" rel="noopener noreferrer" className="btn-outline"
                            style={{ padding: '5px 10px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}>
                            <span>Open</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={s.isDefault}
                          onClick={() => handleSetDefaultSheet(sid)}
                          style={{
                            padding: '5px 11px', borderRadius: '8px', border: 'none', cursor: s.isDefault ? 'default' : 'pointer',
                            background: s.isDefault ? 'rgba(16,185,129,0.2)' : 'rgba(99,102,241,0.18)',
                            color: s.isDefault ? '#34d399' : '#a5b4fc',
                            fontSize: '11px', fontWeight: 800
                          }}
                        >
                          {s.isDefault ? 'Default Sheet' : 'Set Default'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* TAB 4: EXPERIENCE & CONNECTED AI AGENT (MCP) MEMORY             */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'agent' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Interface & Sound Controls */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
              Interface Theme &amp; Studio Audio Feedback
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
              {/* Theme Switcher */}
              <div style={{
                padding: '14px', borderRadius: '12px', background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px'
              }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>Workspace Color Theme</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {[
                    { id: 'dark', label: 'Dark Studio', icon: Moon },
                    { id: 'light', label: 'Warm Daylight', icon: Sun }
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          if (theme !== t.id && typeof onToggleTheme === 'function') {
                            audioEngine.playSfx('click');
                            onToggleTheme();
                          }
                        }}
                        style={{
                          padding: '9px 10px', borderRadius: '9px', cursor: 'pointer',
                          background: active ? 'rgba(99,102,241,0.16)' : 'var(--bg-card)',
                          border: `1.5px solid ${active ? '#6366f1' : 'var(--border-subtle)'}`,
                          color: active ? '#6366f1' : 'var(--text-secondary)',
                          fontSize: '12px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                        }}
                      >
                        <Icon size={14} />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* UI Sound FX Toggle */}
              <div style={{
                padding: '14px', borderRadius: '12px', background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>Interactive UI Sound Effects</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Subtle synthesized chimes on button clicks and completion events.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={enableSfx}
                    onChange={(e) => handleToggleSfx(e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: '#ff4f00' }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: enableSfx ? '#34d399' : '#f87171', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    {enableSfx ? <Volume2 size={13} /> : <VolumeX size={13} />}
                    <span>{enableSfx ? 'Studio SFX Active' : 'Muted Across Workspace'}</span>
                  </span>
                  <button
                    type="button"
                    disabled={!enableSfx}
                    onClick={() => audioEngine.playSfx('success')}
                    className="btn-outline"
                    style={{ padding: '5px 10px', fontSize: '11px', cursor: enableSfx ? 'pointer' : 'not-allowed', opacity: enableSfx ? 1 : 0.45 }}
                  >
                    Test Sound Chime
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Connected AI Agent / MCP Preferences */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <BangAILogo size={20} rounded={6} shadow={false} />
                  <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Connected AI Agents &amp; MCP Creator Memory
                  </h2>
                </div>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Automatically exposed to Claude, ChatGPT, Cursor &amp; n8n via <code style={{ fontSize: '11px' }}>get_creator_preferences</code> and <code style={{ fontSize: '11px' }}>/api/v1/user-preferences</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goTo('api')}
                className="btn-outline"
                style={{ padding: '7px 12px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
              >
                <span>Open Developer API &amp; MCP Hub</span>
                <ArrowUpRight size={12} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '12px' }}>
              <div>
                <label style={labelStyle}>Channel Niche / Topic Focus</label>
                <input
                  type="text"
                  value={mcpNiche}
                  onChange={(e) => { setMcpNiche(e.target.value); markDirty(); }}
                  placeholder="e.g. Hindi Mystery, Islamic History, Tech"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Default Autonomous Template</label>
                <select
                  value={mcpTemplateId}
                  onChange={(e) => { setMcpTemplateId(e.target.value); markDirty(); }}
                  style={inputStyle}
                >
                  {TEMPLATE_OPTIONS.map(t => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Default AI Thumbnail Resolution</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                  {['1K', '2K', '4K'].map(res => {
                    const active = mcpThumbRes === res;
                    return (
                      <button
                        key={res}
                        type="button"
                        onClick={() => { setMcpThumbRes(res); markDirty(); }}
                        style={{
                          padding: '9px 6px', borderRadius: '9px', cursor: 'pointer', fontSize: '12px', fontWeight: 800,
                          background: active ? 'rgba(99,102,241,0.16)' : 'var(--bg-input)',
                          border: `1.5px solid ${active ? '#6366f1' : 'var(--border-subtle)'}`,
                          color: active ? '#6366f1' : 'var(--text-secondary)'
                        }}
                      >
                        {res}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>Persistent Creative Rules for AI Agents</label>
                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{mcpNotes.length}/500</span>
              </div>
              <textarea
                rows={3}
                maxLength={500}
                value={mcpNotes}
                onChange={(e) => { setMcpNotes(e.target.value.slice(0, 500)); markDirty(); }}
                placeholder="e.g. Always open with a high-curiosity 2-second question hook, keep narration in conversational Hinglish, and upload Unlisted for review."
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* TAB 5: DEVELOPER WEBHOOKS, LIVE LOGS & ACCOUNT UTILITIES        */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'webhooks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Developer Event Webhooks */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: 0 }}>
                    HMAC-SHA256 Developer Event Webhooks
                  </h2>
                  <span style={{
                    fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '99px',
                    background: webhooksUnlocked ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.14)',
                    color: webhooksUnlocked ? '#34d399' : '#fbbf24'
                  }}>
                    {webhooksUnlocked ? 'Entitled Active' : 'Studio Agency Feature'}
                  </span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '4px 0 0' }}>
                  Receive signed POST notifications (<code>X-BangAI-Signature</code>) when async jobs complete or fail.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {!webhooksUnlocked && (
                  <button
                    type="button"
                    onClick={() => goTo('pricing')}
                    className="btn-outline"
                    style={{ padding: '7px 12px', fontSize: '11.5px', color: '#fbbf24', cursor: 'pointer' }}
                  >
                    Unlock on Agency Plan →
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSendWebhookTest}
                  disabled={pingingWebhook}
                  className="btn-outline"
                  style={{ padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                  {pingingWebhook ? <RefreshCw size={13} className="spin-animation" /> : <Send size={13} />}
                  <span>{pingingWebhook ? 'Testing...' : 'Send Live Test Ping'}</span>
                </button>
              </div>
            </div>

            {pingResult && (
              <div style={{
                padding: '11px 14px', borderRadius: '10px', fontSize: '12.5px', fontWeight: 600,
                background: pingResult.success ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                border: `1px solid ${pingResult.success ? '#10b981' : '#ef4444'}`,
                color: pingResult.success ? '#34d399' : '#f87171'
              }}>
                {pingResult.message}{pingResult.latencyMs ? ` (${pingResult.latencyMs}ms)` : ''}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={labelStyle}>HTTPS Webhook Endpoint URL</label>
                <input
                  type="url"
                  placeholder="https://your-server.example.com/webhooks/bangai"
                  value={webhookUrl}
                  onChange={(e) => { setWebhookUrl(e.target.value); markDirty(); }}
                  style={{ ...inputStyle, fontFamily: 'JetBrains Mono, monospace' }}
                />
              </div>
              <div>
                <label style={labelStyle}>HMAC Signing Secret</label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    readOnly
                    placeholder="Generate a signing secret ->"
                    value={webhookSecret}
                    style={{ ...inputStyle, flex: 1, minWidth: '160px', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-secondary)' }}
                  />
                  <button
                    type="button"
                    disabled={!webhookSecret}
                    onClick={() => { navigator.clipboard.writeText(webhookSecret); setCopiedSecret(true); setTimeout(() => setCopiedSecret(false), 2000); }}
                    className="btn-outline"
                    style={{ padding: '8px 11px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: webhookSecret ? 'pointer' : 'not-allowed' }}
                  >
                    {copiedSecret ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                    <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={rotatingSecret}
                    onClick={handleRotateWebhookSecret}
                    className="btn-outline"
                    style={{ padding: '8px 11px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                  >
                    <Key size={13} />
                    <span>{rotatingSecret ? 'Rotating...' : (webhookSecret ? 'Rotate' : 'Generate')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Events */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
              {[
                { id: 'job.completed', desc: 'Delivered when Template, AI Director, Thumbnail, or Stock Studio finishes.' },
                { id: 'job.failed', desc: 'Delivered when an async job fails and credits are reconciled.' }
              ].map(ev => (
                <label key={ev.id} style={{
                  display: 'flex', alignItems: 'flex-start', gap: '9px', cursor: 'pointer',
                  padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)'
                }}>
                  <input
                    type="checkbox"
                    checked={webhookEvents.includes(ev.id)}
                    onChange={() => {
                      setWebhookEvents(prev => prev.includes(ev.id) ? prev.filter(x => x !== ev.id) : [...prev, ev.id]);
                      markDirty();
                    }}
                    style={{ width: '16px', height: '16px', accentColor: '#ff4f00', marginTop: '2px' }}
                  />
                  <div>
                    <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>{ev.id}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{ev.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            {/* Live Recent Webhook Deliveries */}
            <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-secondary)' }}>
                  Recent Delivery Logs ({webhookLogs.length})
                </span>
                <button
                  type="button"
                  onClick={loadAccountIntegrations}
                  className="btn-outline"
                  style={{ padding: '4px 10px', fontSize: '11px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <RefreshCw size={11} className={loadingLogs ? 'spin-animation' : ''} />
                  <span>Refresh Logs</span>
                </button>
              </div>
              {webhookLogs.length === 0 ? (
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-input)', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  No webhook deliveries recorded yet. Configure an HTTPS URL, save changes, and send a Live Test Ping.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {webhookLogs.slice(0, 8).map((log, i) => (
                    <div key={log.id || i} style={{
                      padding: '8px 11px', borderRadius: '9px', background: 'var(--bg-input)',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '11.5px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{
                          padding: '2px 6px', borderRadius: '6px', fontSize: '10px', fontWeight: 800,
                          background: log.ok ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)',
                          color: log.ok ? '#34d399' : '#f87171'
                        }}>
                          HTTP {log.statusCode || 0}
                        </span>
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: 'var(--text-primary)' }}>{log.event}</span>
                        {log.testMode && <span style={{ fontSize: '10px', color: '#818cf8', fontWeight: 700 }}>TEST</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)', fontSize: '11px' }}>
                        <span>{log.latencyMs}ms</span>
                        <span>{log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Real Data & Reset Tools */}
          <div style={{ ...cardSurface, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 className="font-display" style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)' }}>
              Workspace Data, Caches &amp; Security Shortcuts
            </h2>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Restore Factory Studio Defaults</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Resets local Studio defaults and MongoDB settings back to clean defaults (preserves YouTube OAuth &amp; Webhooks).
                </div>
              </div>
              {!confirmResetOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="btn-outline"
                  style={{ padding: '8px 14px', fontSize: '12px', color: '#f87171', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                  <RotateCcw size={13} />
                  <span>Reset Defaults</span>
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={handleRestoreDefaults}
                    style={{ padding: '7px 13px', borderRadius: '8px', border: 'none', background: '#ef4444', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="btn-outline"
                    style={{ padding: '7px 11px', fontSize: '12px', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Clear Browser Drafts &amp; Audio Preview Buffers</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Clears cached prompt drafts and synthesized voice buffers without logging you out.
                </div>
              </div>
              <button type="button" onClick={handleClearCaches} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12px', cursor: 'pointer' }}>
                Clear Browser Buffers
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '13.5px' }}>Export Account &amp; Preferences Bundle (JSON)</div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Downloads your sanitized MongoDB preferences, credit ledger, channels, and generation history.
                </div>
              </div>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportAccountBundle}
                className="btn-outline"
                style={{ padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <Download size={13} />
                <span>{exporting ? 'Exporting...' : 'Export JSON'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => goTo('profile')} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <Lock size={13} />
                <span>Password &amp; Account Security (Profile)</span>
                <ArrowUpRight size={12} />
              </button>
              <button type="button" onClick={() => goTo('api')} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <Key size={13} />
                <span>Manage Developer API Keys (bg_live_...)</span>
                <ArrowUpRight size={12} />
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
