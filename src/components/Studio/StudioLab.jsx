import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Mic2, 
  Type, 
  Music, 
  Sparkles, 
  Volume2, 
  Square, 
  Play, 
  Check, 
  Loader2, 
  Search, 
  Sliders, 
  Palette, 
  ArrowRight,
  ExternalLink,
  RefreshCw,
  Zap,
  Film,
  Download,
  Share2,
  ChevronDown,
  Layers,
  Flame,
  Radio,
  Clock,
  X,
  Timer,
  AlertTriangle,
  CheckCircle2,
  Upload,
  ShieldCheck,
  Trash2,
  Smartphone,
  Globe,
  RotateCcw,
  ArrowLeft,
  Copy
} from 'lucide-react';
import { 
  VOICES as STATIC_VOICES, 
  JSON2VIDEO_VOICES, 
  VOICE_PROVIDERS, 
  VOICE_CATEGORIES, 
  VOICE_LANGUAGES, 
  VOICE_ACCENTS, 
  filterVoices,
  getAllVoices, 
  getVoiceById,
  clampVoiceSpeed,
  DEFAULT_VOICE_MODEL,
  resolveVoiceModelClient
} from '../../data/voices';
import VoiceSpeedControl from './VoiceSpeedControl';
import VoiceEngineControls from './VoiceEngineControls';
import { useVoiceCatalog } from '../../hooks/useVoiceCatalog';
import { useDesignStudioCatalog, invalidateDesignStudioCatalog } from '../../hooks/useDesignStudioCatalog';
import SubtitleLivePreview from './SubtitleLivePreview';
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
  normalizeWordSpacing,
  getWordSpacingMeta
} from '../../lib/json2videoSubtitles';
import { MUSIC_TRACKS as STATIC_MUSIC, MUSIC_MOODS, getMusicTrackById, resolveMusicId, mergeMusicCatalog } from '../../data/musicTracks';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { synthesizeVoicePreview, fetchVoiceSampleAudio, base64ToBlobUrl, createPrimedAudio, playPrimedAudio } from '../../lib/voicePreview';
import { getAuthToken, getStoredUser, updateStoredUserBilling } from '../../utils/authClient';

// ─── DURATION TARGETS ─────────────────────────────────────────────────
const DURATION_TARGETS = [
  { value: 0,  label: 'No Limit' },
  { value: 5,  label: '5s' },
  { value: 10, label: '10s' },
  { value: 15, label: '15s' },
  { value: 20, label: '20s' },
  { value: 30, label: '30s' },
  { value: 45, label: '45s' },
  { value: 60, label: '60s' },
];

export default function StudioLab({
  user = null,
  initialTab = 'voices',
  onTabChange,
  scopeId = 'global',
  onScopeChange,
  templateProfiles = [],
  customizedTemplateIds = [],
  overrideGroups = {},
  channels = [],
  selectedTemplateChannelId = '',
  onSelectTemplateChannel,
  onResetScopeToGlobal,
  onApplyToAllTemplates,
  returnTo = 'dashboard',
  selectedVoiceId,
  onSelectVoice,
  voiceSpeed = 1.10,
  onVoiceSpeedChange,
  voiceModel = DEFAULT_VOICE_MODEL,
  onVoiceModelChange,
  enableAudioTags = true,
  onEnableAudioTagsChange,
  subtitleSettings,
  onSubtitleChange,
  selectedMusicId,
  onSelectMusic,
  musicVolume = 0.08,
  onMusicVolumeChange,
  uploadMode = 'standard',
  onUploadModeChange,
  privacyStatus = 'public',
  onPrivacyStatusChange,
  onApplySettingsToVideo,
  onClose
}) {
  const isGlobalScope = !scopeId || scopeId === 'global';
  const activeScopeProfile = useMemo(
    () => (!isGlobalScope ? (templateProfiles || []).find(t => t.id === scopeId) || null : null),
    [isGlobalScope, scopeId, templateProfiles]
  );
  const touchedGroupsRef = useRef(new Set());
  const [scopeFeedback, setScopeFeedback] = useState(null);
  const [currentTemplateChannelId, setCurrentTemplateChannelId] = useState(selectedTemplateChannelId || '');

  const showScopeFeedback = (msg) => {
    setScopeFeedback(msg);
    setTimeout(() => {
      setScopeFeedback(prev => (prev === msg ? null : prev));
    }, 3800);
  };

  useEffect(() => {
    touchedGroupsRef.current = new Set();
    setScopeFeedback(null);
  }, [scopeId]);

  useEffect(() => {
    setCurrentTemplateChannelId(selectedTemplateChannelId || '');
  }, [selectedTemplateChannelId, scopeId]);

  const activeUser = user || getStoredUser();
  const designEnt = activeUser?.planEntitlements?.designStudio || {};
  const isEnforcedBilling = activeUser?.planEntitlements?.enforcementMode === 'enforced' && !activeUser?.unlimitedCredits;
  const designLevel = activeUser?.unlimitedCredits ? 'pro' : (designEnt.level || 'basic');
  const maxPreviewChars = activeUser?.unlimitedCredits ? 520 : Math.max(50, Number(designEnt.maxPreviewChars ?? 500));
  const voicePreviewCap = activeUser?.unlimitedCredits ? 99999 : Number(designEnt.voicePreviewDailyCap ?? 25);
  const voiceUsedToday = Number(designEnt.voiceUsedToday ?? activeUser?.designUsage?.voicePreviews ?? 0);
  const subtitlePreviewCap = activeUser?.unlimitedCredits ? 99999 : Number(designEnt.subtitlePreviewDailyCap ?? 5);
  const subtitleUsedToday = Number(designEnt.subtitleUsedToday ?? activeUser?.designUsage?.subtitlePreviews ?? 0);
  const [voiceTtsError, setVoiceTtsError] = useState(null);

  const {
    allMusicTracks,
    adminSubtitles,
    allSubtitlePresets,
    adminVoices,
    capabilities,
    reload: reloadDesignCatalog
  } = useDesignStudioCatalog();

  const FREE_CORE_VOICE_IDS = useMemo(() => new Set([
    'adam', 'laura', 'liam', 'brian', 'george', 'daniel', 'lily', 'sarah', 'jessica', 'roger', 'aarav', 'priya',
    'hi-in-madhurneural', 'hi-in-swaraneural', 'en-us-arianeural', 'en-us-guyneural', 'en-us-jennyneural',
    'pninz6obpgdqgcfmajgb', 'fgy2whtyppnridtdskh5', 'tx3lpaxmhkxfdv7voqhj', 'npczcjzi2devnbz1zqrb',
    'jbfqncbsd6rmkjvdrzzb', 'onwk4e9zlutakqww03f9', 'pfzp5jqg7iqjiquc4bku', 'exavitqu4vr4xnsdxmal',
    'cgsgspj2msm6clmckdw9', 'cwhrbwxzgahq8tq4fs17'
  ]), []);

  const getVoiceRequiredTier = (voice) => {
    if (!voice) return null;
    if (voice.freeAllowed === false || voice.tier === 'vip') {
      return capabilities?.hasPaidVoiceKey ? 'Creator Pro (VIP)' : 'Paid J2V Key';
    }
    const idLower = String(voice.id || '').toLowerCase();
    const elIdLower = String(voice.elevenLabsId || '').toLowerCase();
    if (voice.provider === 'azure' || voice.tier === 'free' || FREE_CORE_VOICE_IDS.has(idLower) || FREE_CORE_VOICE_IDS.has(elIdLower)) {
      return null;
    }
    if (voice.tier === 'starter') {
      return designLevel === 'basic' ? 'Starter' : null;
    }
    return designLevel === 'pro' ? null : 'Creator Pro';
  };

  const [activeTab, setActiveTab] = useState(initialTab); // 'voices' | 'subtitles' | 'music'
  const { ready, loading: isCatalogLoading, error: catalogError, reload: reloadCatalog } = useVoiceCatalog();

  useEffect(() => {
    if (initialTab && (initialTab === 'voices' || initialTab === 'subtitles' || initialTab === 'music')) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleTabClick = (tabId) => {
    setActiveTab(tabId);
    if (typeof onTabChange === 'function') {
      onTabChange(tabId);
    }
  };

  // Inline styles beat CSS classes, so structural responsiveness is driven here.
  const { isMobile, isTablet } = useBreakpoint();

  // ─── TOUCH SCROLL GUARD (prevents accidental card selections on mobile swipe) ───
  const touchStartPos = useRef({ x: 0, y: 0, time: 0 });
  const handleTouchStartCapture = (e) => {
    if (e.touches && e.touches[0]) {
      touchStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, time: Date.now() };
    }
  };
  const isTouchScrollGesture = (e) => {
    if (!e.changedTouches || e.changedTouches.length === 0) return false;
    const t = e.changedTouches[0];
    const dx = Math.abs(t.clientX - touchStartPos.current.x);
    const dy = Math.abs(t.clientY - touchStartPos.current.y);
    return dx > 8 || dy > 8; // If finger moved more than 8px, it was a scroll swipe, not an intentional tap!
  };

  // Mobile Subtitle View Switcher: 'controls' | 'preview'
  const [mobileSubtitleMode, setMobileSubtitleMode] = useState('controls');
  // Mobile Voice expanded details toggle
  const [mobileExpandedVoiceId, setMobileExpandedVoiceId] = useState(null);
  const [copiedVoiceId, setCopiedVoiceId] = useState(null);

  const handleCopyVoiceId = (e, rawVoiceId) => {
    e.stopPropagation();
    const idStr = String(rawVoiceId || '').trim();
    if (!idStr) return;
    try {
      navigator.clipboard?.writeText(idStr);
    } catch (_) {}
    setCopiedVoiceId(idStr);
    setTimeout(() => {
      setCopiedVoiceId(prev => (prev === idStr ? null : prev));
    }, 1800);
  };

  // ─── 1. VOICE STUDIO STATE ───────────────────────────────────────
  const [voices, setVoices] = useState(getAllVoices);
  const [currentVoiceSpeed, setCurrentVoiceSpeed] = useState(() => clampVoiceSpeed(voiceSpeed, 1.10));
  const [currentVoiceModel, setCurrentVoiceModel] = useState(() => resolveVoiceModelClient(voiceModel, selectedVoiceId));
  const [currentEnableAudioTags, setCurrentEnableAudioTags] = useState(() => enableAudioTags !== false);
  const [isLoadingVoices, setIsLoadingVoices] = useState(false);
  const [voiceProviderFilter, setVoiceProviderFilter] = useState('all');
  const [voiceLanguageFilter, setVoiceLanguageFilter] = useState('all');
  const [voiceSearchQuery, setVoiceSearchQuery] = useState('');
  const [voiceGenderFilter, setVoiceGenderFilter] = useState('all'); // 'all', 'male', 'female'
  const [voiceAccentFilter, setVoiceAccentFilter] = useState('all');
  const [voiceCategoryFilter, setVoiceCategoryFilter] = useState('all');
  const [visibleVoiceCount, setVisibleVoiceCount] = useState(40);
  const [customTtsText, setCustomTtsText] = useState('In the depths of space, a signal from an unknown civilization was just detected.');
  const [playingVoiceId, setPlayingVoiceId] = useState(null);
  const [loadingSampleId, setLoadingSampleId] = useState(null);
  const [generatingVoiceId, setGeneratingVoiceId] = useState(null);
  const [voiceAudioCache, setVoiceAudioCache] = useState({}); // { voiceId: base64Audio }
  const [targetDuration, setTargetDuration] = useState(0); // seconds, 0 = no limit
  const [lastAudioDuration, setLastAudioDuration] = useState(null); // { voiceId, duration }

  // ─── 2. SUBTITLE STUDIO STATE ────────────────────────────────────
  const [currentSubtitleSettings, setCurrentSubtitleSettings] = useState(() => {
    return subtitleSettings || {
      presetId: 'mrbeast-viral',
      style: 'pop',
      fontFamily: 'Poppins',
      fontSize: 78,
      wordColor: '#FFE600',
      lineColor: '#FFFFFF',
      outlineColor: '#000000',
      outlineWidth: 10,
      shadowColor: '#000000',
      boxColor: '',
      animation: 'pop',
      direction: 'up',
      bold: true,
      italic: false,
      transform: 'uppercase',
      activeWordBackground: '',
      activeWordRadius: 8,
      backgroundOpacity: 0,
      backgroundPadding: 12,
      backgroundRadius: 10,
      position: 'bottom-center',
      allCaps: true,
      maxWordsPerLine: 3,
      wordSpacing: 'normal'
    };
  });
  const [subtitleCustomText, setSubtitleCustomText] = useState('Watch how these animated subtitles boost your viewer retention by 300%!');
  const [subtitleBackdropBg, setSubtitleBackdropBg] = useState('#0F172A');
  const [isSubtitleRendering, setIsSubtitleRendering] = useState(false);
  const [renderedSubtitleVideoUrl, setRenderedSubtitleVideoUrl] = useState(null);
  const [subtitleRenderError, setSubtitleRenderError] = useState(null);
  const [subtitleRenderStatus, setSubtitleRenderStatus] = useState(null);
  const [subtitleVoiceId, setSubtitleVoiceId] = useState('adam'); // Voice used for subtitle render

  // ─── 3. MUSIC STUDIO & BYOM STATE ─────────────────────────────────
  const [searchMusicResults, setSearchMusicResults] = useState(null);
  const [musicSearchQuery, setMusicSearchQuery] = useState('');
  const [musicMoodFilter, setMusicMoodFilter] = useState('all');
  const [isSearchingMusic, setIsSearchingMusic] = useState(false);
  const [playingMusicId, setPlayingMusicId] = useState(null);
  const [byomTitle, setByomTitle] = useState('');
  const [byomMood, setByomMood] = useState('Custom Commercial');
  const [byomAttested, setByomAttested] = useState(false);
  const [byomUploading, setByomUploading] = useState(false);
  const [byomError, setByomError] = useState(null);
  const [byomSuccess, setByomSuccess] = useState(null);
  const [currentUploadMode, setCurrentUploadMode] = useState(uploadMode === 'remix_ready' ? 'remix_ready' : 'standard');
  const [currentPrivacyStatus, setCurrentPrivacyStatus] = useState(privacyStatus || 'public');
  const byomFileInputRef = useRef(null);
  const musicTracks = useMemo(() => {
    if (Array.isArray(searchMusicResults)) {
      return mergeMusicCatalog({ adminMusic: searchMusicResults, byomMusic: allMusicTracks.filter(t => t.source === 'byom') });
    }
    return allMusicTracks;
  }, [searchMusicResults, allMusicTracks]);
  const [currentMusicVolume, setCurrentMusicVolume] = useState(() => {
    const v = Number(musicVolume);
    return isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08;
  });
  const [duckingLevel, setDuckingLevel] = useState(18);

  // Sync uploadMode, privacyStatus & subtitleSettings smoothly when switching scope (Global <-> Template)
  useEffect(() => {
    setCurrentUploadMode(uploadMode === 'remix_ready' ? 'remix_ready' : 'standard');
  }, [uploadMode, scopeId]);

  useEffect(() => {
    if (privacyStatus) {
      setCurrentPrivacyStatus(privacyStatus);
    }
  }, [privacyStatus, scopeId]);

  useEffect(() => {
    if (subtitleSettings && typeof subtitleSettings === 'object') {
      setCurrentSubtitleSettings(subtitleSettings);
    }
  }, [subtitleSettings, scopeId]);

  const triggerSelectVoice = (voice) => {
    if (!voice) return;
    touchedGroupsRef.current.add('voice');
    if (typeof onSelectVoice === 'function') {
      onSelectVoice(voice.id, voice.elevenLabsId, voice.name);
    }
  };

  const triggerSelectMusic = (trackId, trackUrl) => {
    touchedGroupsRef.current.add('music');
    if (typeof onSelectMusic === 'function') {
      onSelectMusic(trackId, trackUrl);
    }
  };

  // Sync volume if prop changes
  useEffect(() => {
    if (musicVolume !== undefined) {
      const v = Number(musicVolume);
      setCurrentMusicVolume(isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08);
    }
  }, [musicVolume]);

  // Sync voice speed & engine settings if props change
  useEffect(() => {
    if (voiceSpeed !== undefined) {
      const v = Number(voiceSpeed);
      if (isFinite(v) && v > 0) {
        setCurrentVoiceSpeed(clampVoiceSpeed(v, 1.10));
      }
    }
  }, [voiceSpeed]);

  useEffect(() => {
    if (voiceModel !== undefined) {
      setCurrentVoiceModel(resolveVoiceModelClient(voiceModel, voiceModel === 'azure' ? selectedVoiceId : 'elevenlabs'));
    }
  }, [voiceModel, scopeId]);

  useEffect(() => {
    if (enableAudioTags !== undefined) {
      setCurrentEnableAudioTags(enableAudioTags !== false);
    }
  }, [enableAudioTags, scopeId]);

  const handleMusicVolumeChange = (newVol) => {
    const clamped = Math.max(0, Math.min(1, parseFloat(newVol) || 0));
    setCurrentMusicVolume(clamped);
    if (typeof onMusicVolumeChange === 'function') {
      touchedGroupsRef.current.add('music');
      onMusicVolumeChange(clamped);
    }
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = clamped;
    }
    audioEngine.setBgmVolume(clamped);
  };

  const voiceAudioRef = useRef(null);
  const musicAudioRef = useRef(null);
  const subtitleVideoRef = useRef(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (voiceAudioRef.current) voiceAudioRef.current.pause();
      if (musicAudioRef.current) musicAudioRef.current.pause();
    };
  }, []);

  // Sync unified hero & admin voices (Zero direct ElevenLabs calls — 100% JSON2Video Catalog)
  useEffect(() => {
    setVoices(getAllVoices());
  }, [ready, adminVoices]);

  // Unified filtered voice list across Free (Azure + Core 22), Starter (3,000+ Hindi/Creators) & Pro (23,800+)
  const filteredVoices = useMemo(() => {
    const res = filterVoices({
      provider: voiceProviderFilter,
      category: voiceCategoryFilter,
      language: voiceLanguageFilter,
      accent: voiceAccentFilter,
      gender: voiceGenderFilter,
      search: voiceSearchQuery,
      includeVip: Boolean(capabilities?.hasPaidVoiceKey),
      limit: 25000,
      offset: 0
    });
    return res.voices || [];
  }, [voices, voiceProviderFilter, voiceCategoryFilter, voiceLanguageFilter, voiceAccentFilter, voiceGenderFilter, voiceSearchQuery, ready, adminVoices, capabilities?.hasPaidVoiceKey]);

  useEffect(() => {
    setVisibleVoiceCount(40);
  }, [voiceProviderFilter, voiceCategoryFilter, voiceLanguageFilter, voiceAccentFilter, voiceGenderFilter, voiceSearchQuery]);

  // Filter music tracks by mood (smartly matches BYOM, CC0, Admin Vault, and mood/category)
  const matchesMusicMood = (t, moodId) => {
    if (!moodId || moodId === 'all') return true;
    if (moodId === 'byom') return t.source === 'byom' || t.category === 'byom';
    if (moodId === 'none') return t.id === 'none' || t.mood === 'none';
    if (moodId === 'cc0') return ['admin_vault', 'openverse_cc0', 'freesound_cc0', 'self-hosted'].includes(t.source) || Boolean(t.copyrightCleared);
    return t.mood === moodId || t.category === moodId;
  };
  const musicSearchLower = musicSearchQuery.trim().toLowerCase();
  const filteredMusic = musicTracks.filter(t => {
    if (!matchesMusicMood(t, musicMoodFilter)) return false;
    if (musicSearchLower && !Array.isArray(searchMusicResults)) {
      const hay = `${t.name || ''} ${t.artist || ''} ${t.genre || ''} ${t.moodLabel || t.mood || ''} ${(t.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(musicSearchLower)) return false;
    }
    return true;
  });

  // Play pre-recorded or auto-synthesized voice sample (100% CORS/codec safe)
  const handlePlayVoiceSample = async (e, voice) => {
    e.stopPropagation();
    if (playingVoiceId === voice.id || loadingSampleId === voice.id) {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
      setPlayingVoiceId(null);
      setLoadingSampleId(null);
      return;
    }

    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }

    setVoiceTtsError(null);
    const primedAudio = createPrimedAudio();
    voiceAudioRef.current = primedAudio;
    setLoadingSampleId(voice.id);

    try {
      const sampleSrc = await fetchVoiceSampleAudio(voice, {
        speed: currentVoiceSpeed,
        voiceModel: currentVoiceModel,
        enableAudioTags: currentEnableAudioTags
      });
      if (!sampleSrc) {
        throw new Error('Sample audio unavailable for this voice');
      }
      setLoadingSampleId(null);
      setPlayingVoiceId(voice.id);
      playPrimedAudio(primedAudio, sampleSrc, {
        onEnded: () => {
          setPlayingVoiceId(null);
          voiceAudioRef.current = null;
        },
        onError: (errPlay) => {
          console.warn('Voice sample playback failed:', errPlay);
          setPlayingVoiceId(null);
          setVoiceTtsError(`Could not play sample for ${voice.name}. Try "Generate TTS" right next to it.`);
        }
      });
    } catch (err) {
      console.warn('Sample resolution error:', err);
      setLoadingSampleId(null);
      setPlayingVoiceId(null);
      try { primedAudio.pause(); } catch (_) {}
      setVoiceTtsError(err?.message || `Sample unavailable for ${voice.name}.`);
    }
  };

  // Synthesize voice sample reliably via JSON2Video Unified Engine (Azure Neural + ElevenLabs Library)
  const handleGenerateTts = async (e, voice) => {
    e.stopPropagation();
    if (generatingVoiceId) return;

    const defaultLine = /hindi|marathi|nepali/i.test(voice.language || '')
      ? 'नमस्ते, यह बैंग एआई स्टूडियो की आवाज़ का एक लाइव सैंपल है।'
      : 'Experience crystal-clear viral narration powered by Bang AI Studio.';
    const textToSpeak = customTtsText.trim() || voice.sampleText || defaultLine;
    const voiceKey = voice.provider === 'azure' ? voice.id : (voice.elevenLabsId || voice.id);
    const effSynthModel = resolveVoiceModelClient(currentVoiceModel, voice.provider === 'azure' ? 'azure' : voiceKey);
    const cacheKey = `${effSynthModel}:${currentEnableAudioTags ? '1' : '0'}:${voiceKey}_${currentVoiceSpeed}_${textToSpeak}`;

    if (voiceAudioCache[cacheKey]) {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
      const cached = voiceAudioCache[cacheKey];
      const audioSrc = typeof cached === 'string' && (cached.startsWith('http') || cached.startsWith('blob:') || cached.startsWith('data:'))
        ? cached
        : (base64ToBlobUrl(cached.audio || cached, cached.mimeType || 'audio/mp4') || `data:audio/mp4;base64,${cached.audio || cached}`);
      const audio = createPrimedAudio();
      voiceAudioRef.current = audio;
      setPlayingVoiceId(voice.id);
      audio.onloadedmetadata = () => {
        if (isFinite(audio.duration) && audio.duration > 0) {
          setLastAudioDuration({ voiceId: voice.id, duration: audio.duration });
        }
      };
      playPrimedAudio(audio, audioSrc, {
        onEnded: () => {
          setPlayingVoiceId(null);
          voiceAudioRef.current = null;
        },
        onError: (errPlay) => {
          console.warn('Cached TTS playback error:', errPlay);
          setPlayingVoiceId(null);
          setVoiceTtsError(errPlay?.message || 'Cached audio playback failed. Please try regenerating.');
        }
      });
      return;
    }

    setVoiceTtsError(null);
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }
    const primedAudio = createPrimedAudio();
    voiceAudioRef.current = primedAudio;
    setGeneratingVoiceId(voice.id);

    try {
      const audioSrc = await synthesizeVoicePreview({
        voiceId: voiceKey,
        text: isEnforcedBilling ? textToSpeak.substring(0, maxPreviewChars) : textToSpeak,
        speed: currentVoiceSpeed,
        provider: voice.provider || (voice.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(voice.id) ? 'azure' : 'elevenlabs'),
        voiceModel: effSynthModel,
        enableAudioTags: currentEnableAudioTags
      });

      if (audioSrc) {
        setVoiceAudioCache(prev => ({ ...prev, [cacheKey]: audioSrc }));
        setPlayingVoiceId(voice.id);
        primedAudio.onloadedmetadata = () => {
          if (isFinite(primedAudio.duration) && primedAudio.duration > 0) {
            setLastAudioDuration({ voiceId: voice.id, duration: primedAudio.duration });
          }
        };
        playPrimedAudio(primedAudio, audioSrc, {
          onEnded: () => {
            setPlayingVoiceId(null);
            voiceAudioRef.current = null;
          },
          onError: (errPlay) => {
            console.warn('Playback error:', errPlay);
            setPlayingVoiceId(null);
            setVoiceTtsError(`Playback error for ${voice.name}. Please try clicking once more.`);
          }
        });
      } else {
        primedAudio.pause();
        setPlayingVoiceId(null);
      }
    } catch (err) {
      console.error('TTS error:', err);
      setVoiceTtsError(err.message || 'Voice preview failed.');
      primedAudio.pause();
      setPlayingVoiceId(null);
    } finally {
      setGeneratingVoiceId(null);
    }
  };

  // Play Background Music Track
  const handleTogglePlayMusic = (e, track) => {
    e.stopPropagation();
    if (playingMusicId === track.id) {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current = null;
      }
      setPlayingMusicId(null);
      return;
    }

    if (musicAudioRef.current) musicAudioRef.current.pause();

    // Pure voiceover track (No BGM)
    if (!track.audioUrl && !track.previewUrl) {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current = null;
      }
      setPlayingMusicId(null);
      triggerSelectMusic(track.id, '');
      return;
    }

    const audioUrl = track.previewUrl || track.audioUrl;
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.volume = Math.max(0, Math.min(1, Number(currentMusicVolume) || 0.15));
      audio.crossOrigin = 'anonymous';
      musicAudioRef.current = audio;
      setPlayingMusicId(track.id);
      audio.play().catch(() => setPlayingMusicId(null));
      audio.onended = () => setPlayingMusicId(null);
      audio.onerror = () => setPlayingMusicId(null);
    }
  };

  // Update volume on playing track in real time, and duck under voiceovers.
  // duckGain converts the -dB slider into the linear multiplier the browser
  // audio element actually understands, so the control is not decorative.
  const duckGain = Math.pow(10, -Math.abs(Number(duckingLevel) || 0) / 20);

  useEffect(() => {
    if (!musicAudioRef.current) return;
    const base = Math.max(0, Math.min(1, Number(currentMusicVolume) || 0));
    musicAudioRef.current.volume = playingVoiceId ? base * duckGain : base;
  }, [currentMusicVolume, duckGain, playingVoiceId]);

  const handleDuckingChange = (db) => {
    const next = Math.max(0, Math.min(40, parseInt(db, 10) || 0));
    setDuckingLevel(next);
    audioEngine.setDuckingDb(next);
  };

  // Search Openverse CC0 + Freesound CC0 + Admin Vault + BYOM
  const handleSearchMusic = async () => {
    if (!musicSearchQuery.trim()) return;
    setIsSearchingMusic(true);
    try {
      const token = getAuthToken();
      const res = await fetch(`/.netlify/functions/search-music?q=${encodeURIComponent(musicSearchQuery)}&source=all`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.tracks)) {
        setSearchMusicResults(data.tracks);
      }
    } catch (err) {
      console.warn('Music search failed:', err);
    } finally {
      setIsSearchingMusic(false);
    }
  };

  // Reset music to merged live Admin + BYOM + Studio catalog
  const handleResetMusicLibrary = () => {
    setSearchMusicResults(null);
    setMusicSearchQuery('');
    setMusicMoodFilter('all');
  };

  // BYOM (Bring Your Own Music) Upload Handler (supports 30MB R2 Presign OR 4.2MB Day-1 Netlify Blobs)
  const handleByomFileUpload = async (file) => {
    if (!file) return;
    setByomError(null);
    setByomSuccess(null);
    if (!byomAttested) {
      setByomError('Please check the commercial rights / CC0 attestation checkbox before uploading.');
      return;
    }
    const maxBytes = capabilities?.maxUploadBytes || Math.floor(4.2 * 1024 * 1024);
    if (file.size > maxBytes) {
      setByomError(`File ${(file.size / (1024 * 1024)).toFixed(2)}MB exceeds limit (${(maxBytes / (1024 * 1024)).toFixed(1)}MB).`);
      return;
    }
    const token = getAuthToken();
    if (!token) {
      setByomError('Please sign in first to upload your own background music.');
      return;
    }

    setByomUploading(true);
    try {
      // Measure duration cleanly on client
      let measuredSec = 30;
      try {
        const objUrl = URL.createObjectURL(file);
        measuredSec = await new Promise((resolve) => {
          const aud = new Audio(objUrl);
          aud.onloadedmetadata = () => {
            URL.revokeObjectURL(objUrl);
            resolve(Math.round(aud.duration || 30));
          };
          aud.onerror = () => { URL.revokeObjectURL(objUrl); resolve(30); };
        });
      } catch (_) {}

      const cleanTitle = byomTitle.trim() || file.name.replace(/\.[^/.]+$/, '');
      if (capabilities?.r2Configured) {
        const presRes = await fetch('/.netlify/functions/upload-music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: 'presign',
            name: cleanTitle,
            filename: file.name,
            mimeType: file.type || 'audio/mpeg',
            fileSize: file.size,
            durationSec: measuredSec,
            mood: byomMood,
            attestedRights: true
          })
        });
        const presData = await presRes.json();
        if (!presRes.ok || !presData.putUrl) throw new Error(presData.error || 'Failed to prepare upload');

        const putRes = await fetch(presData.putUrl, {
          method: 'PUT',
          headers: { 'Content-Type': presData.contentType || file.type || 'audio/mpeg' },
          body: file
        });
        if (!putRes.ok) throw new Error(`Direct upload failed (${putRes.status})`);

        const confRes = await fetch('/.netlify/functions/upload-music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'confirm', trackId: presData.trackId, durationSec: measuredSec })
        });
        const confData = await confRes.json();
        if (!confRes.ok || !confData.success) throw new Error(confData.error || 'Failed to finalize upload');

        await invalidateDesignStudioCatalog();
        await reloadDesignCatalog();
        if (confData.track?.id) triggerSelectMusic(confData.track.id, confData.track.audioUrl);
        setByomSuccess(`Uploaded "${confData.track?.name}" to Cloud R2 & selected!`);
      } else {
        const audioBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(new Error('Could not read audio file'));
          reader.readAsDataURL(file);
        });
        const upRes = await fetch('/.netlify/functions/upload-music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: 'upload',
            name: cleanTitle,
            filename: file.name,
            mimeType: file.type || 'audio/mpeg',
            durationSec: measuredSec,
            mood: byomMood,
            attestedRights: true,
            audioBase64
          })
        });
        const upData = await upRes.json();
        if (!upRes.ok || !upData.success) throw new Error(upData.error || 'Audio upload failed');

        await invalidateDesignStudioCatalog();
        await reloadDesignCatalog();
        if (upData.track?.id) triggerSelectMusic(upData.track.id, upData.track.audioUrl);
        setByomSuccess(`Uploaded "${upData.track?.name}" cleanly & activated!`);
      }
      setByomTitle('');
      if (byomFileInputRef.current) byomFileInputRef.current.value = '';
      setCurrentUploadMode('standard');
      if (typeof onUploadModeChange === 'function') onUploadModeChange('standard');
    } catch (err) {
      setByomError(err.message || 'Failed to upload custom audio');
    } finally {
      setByomUploading(false);
    }
  };

  const handleDeleteByomTrack = async (e, trackId) => {
    e.stopPropagation();
    const token = getAuthToken();
    if (!token) return;
    try {
      const res = await fetch(`/.netlify/functions/upload-music?id=${encodeURIComponent(trackId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        if (selectedMusicId === trackId) triggerSelectMusic('mystery2', '');
        await invalidateDesignStudioCatalog();
        await reloadDesignCatalog();
      }
    } catch (_) {}
  };

  const handleToggleUploadMode = (mode) => {
    touchedGroupsRef.current.add('publish');
    touchedGroupsRef.current.add('music');
    setCurrentUploadMode(mode);
    if (typeof onUploadModeChange === 'function') onUploadModeChange(mode);
    if (mode === 'remix_ready') {
      triggerSelectMusic('none', '');
      const nextPrivacy = currentPrivacyStatus === 'public' ? 'unlisted' : currentPrivacyStatus;
      setCurrentPrivacyStatus(nextPrivacy);
      if (typeof onPrivacyStatusChange === 'function') onPrivacyStatusChange(nextPrivacy);
    } else if (selectedMusicId === 'none') {
      triggerSelectMusic('mystery2', '');
    }
  };

  // Render Real 1080x1920 Subtitle Clip natively via Zvid.io
  const handleRenderSubtitlePreview = async () => {
    setIsSubtitleRendering(true);
    setSubtitleRenderError(null);
    setSubtitleRenderStatus('Submitting Zvid.io kinetic subtitle job...');
    setRenderedSubtitleVideoUrl(null);

    const chosenVoice = voices.find(v => v.id === subtitleVoiceId) || voices[0];
    const authToken = getAuthToken();
    const isKannada = /[\u0C80-\u0CFF]/.test(subtitleCustomText || '');
    const isDevanagari = !isKannada && /[\u0900-\u097F]/.test(subtitleCustomText || '');
    const detectedLanguage = isKannada ? 'Kannada' : (isDevanagari ? 'Hindi' : (/[\u0600-\u06FF]/.test(subtitleCustomText || '') ? 'Arabic' : 'English'));

    try {
      const res = await fetch('/.netlify/functions/preview-subtitle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          subtitleSettings: currentSubtitleSettings,
          text: subtitleCustomText.substring(0, isEnforcedBilling ? maxPreviewChars : 520),
          voiceId: chosenVoice?.provider === 'azure' ? chosenVoice.id : (chosenVoice?.id || 'adam'),
          elevenLabsVoiceId: chosenVoice?.provider === 'azure' ? '' : (chosenVoice?.elevenLabsId || chosenVoice?.id || 'pNInz6obpgDQGcFmaJgB'),
          voiceModel: resolveVoiceModelClient(currentVoiceModel, chosenVoice?.provider === 'azure' ? 'azure' : (chosenVoice?.id || 'adam')),
          enableAudioTags: currentEnableAudioTags,
          language: detectedLanguage,
          voiceSpeed: currentVoiceSpeed,
          backgroundColor: subtitleBackdropBg || '#0F172A'
        })
      });

      const data = await res.json();
      if (data.billing) {
        updateStoredUserBilling(data.billing);
      }
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || 'Zvid render failed');
      }

      if (data.videoUrl) {
        setRenderedSubtitleVideoUrl(data.videoUrl);
        setSubtitleRenderStatus(null);
        return;
      }

      if (data.project) {
        const projectId = data.project;
        const start = Date.now();
        setSubtitleRenderStatus(`Rendering natively on Zvid.io (${normalizeSubtitleStyle(currentSubtitleSettings.animation || currentSubtitleSettings.style).toUpperCase()})…`);

        while (Date.now() - start < 150000) {
          await new Promise(r => setTimeout(r, 2200));
          const pollRes = await fetch(`/.netlify/functions/preview-subtitle?project=${encodeURIComponent(projectId)}&engine=zvid`, {
            headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : undefined
          });
          const pollData = await pollRes.json();

          if (pollData.videoUrl) {
            setRenderedSubtitleVideoUrl(pollData.videoUrl);
            setSubtitleRenderStatus(null);
            return;
          }
          if (pollData.status === 'error' || pollData.success === false) {
            throw new Error(pollData.error || 'Render failed on Zvid.io engine');
          }
          setSubtitleRenderStatus(`Zvid.io Rendering (1080×1920)… ${Math.round((Date.now() - start) / 1000)}s`);
        }
        throw new Error('Zvid subtitle render timed out after 150s. Please retry.');
      }

      throw new Error(data.error || 'Zvid.io render engine did not return a job id');
    } catch (err) {
      setSubtitleRenderError(err.message || 'Network error rendering subtitles');
      setSubtitleRenderStatus(null);
    } finally {
      setIsSubtitleRendering(false);
    }
  };

  // Handle preset select (preserves all Zvid properties + defaults safely)
  const handleSelectSubtitlePreset = (preset) => {
    const anim = normalizeSubtitleStyle(preset.animation || preset.style);
    const updated = {
      presetId: preset.id,
      animation: anim,
      style: anim,
      direction: preset.direction || 'up',
      fontFamily: preset.fontFamily || 'Poppins',
      fontSize: preset.fontSize || 76,
      bold: preset.bold !== false,
      italic: Boolean(preset.italic),
      transform: preset.transform || (preset.allCaps ? 'uppercase' : 'none'),
      wordColor: preset.wordColor || '#FFE600',
      activeWordBackground: preset.activeWordBackground || '',
      activeWordRadius: preset.activeWordRadius ?? 8,
      lineColor: preset.lineColor || '#FFFFFF',
      outlineColor: preset.outlineColor || '#000000',
      outlineWidth: preset.outlineWidth ?? 8,
      shadowColor: currentSubtitleSettings.shadowColor || '#000000',
      boxColor: preset.boxColor || '',
      backgroundOpacity: preset.backgroundOpacity ?? (preset.boxColor ? 0.72 : 0),
      backgroundPadding: preset.backgroundPadding ?? 12,
      backgroundRadius: preset.backgroundRadius ?? 10,
      position: normalizeSubtitlePosition(preset.position),
      allCaps: preset.allCaps !== undefined ? Boolean(preset.allCaps) : (preset.transform === 'uppercase'),
      maxWordsPerLine: preset.maxWordsPerLine || currentSubtitleSettings.maxWordsPerLine || 3,
      wordSpacing: normalizeWordSpacing(preset.wordSpacing ?? currentSubtitleSettings.wordSpacing)
    };
    touchedGroupsRef.current.add('subtitles');
    setCurrentSubtitleSettings(updated);
    if (typeof onSubtitleChange === 'function') onSubtitleChange(updated);
  };

  const handleUpdateSubtitleSetting = (key, value) => {
    let updated = { ...currentSubtitleSettings, [key]: value };
    if (key === 'animation' || key === 'style') {
      const anim = normalizeSubtitleStyle(value);
      updated.animation = anim;
      updated.style = anim;
      if (anim === 'one-word') updated.maxWordsPerLine = 1;
    } else if (key === 'allCaps') {
      updated.transform = value ? 'uppercase' : 'none';
    } else if (key === 'transform') {
      updated.allCaps = value === 'uppercase';
    } else if (key === 'boxColor') {
      if (value && !(updated.backgroundOpacity > 0)) updated.backgroundOpacity = 0.72;
      if (!value) updated.backgroundOpacity = 0;
    }
    touchedGroupsRef.current.add('subtitles');
    setCurrentSubtitleSettings(updated);
    if (typeof onSubtitleChange === 'function') onSubtitleChange(updated);
  };

  const buildFullSettingsPayload = () => {
    const chosenVoice = voices.find(v => v.id === selectedVoiceId || v.elevenLabsId === selectedVoiceId) || getVoiceById(selectedVoiceId) || STATIC_VOICES[0];
    const chosenMusic = musicTracks.find(m => m.id === selectedMusicId) || getMusicTrackById(selectedMusicId, musicTracks);
    const isAzure = chosenVoice?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoice?.id || '');
    return {
      voiceId: chosenVoice?.id || selectedVoiceId,
      elevenLabsVoiceId: isAzure ? '' : (chosenVoice?.elevenLabsId || chosenVoice?.id || selectedVoiceId),
      voiceName: chosenVoice?.name || '',
      voiceModel: isAzure ? 'azure' : resolveVoiceModelClient(currentVoiceModel, 'elevenlabs'),
      enableAudioTags: currentEnableAudioTags,
      voiceSpeed: currentVoiceSpeed,
      subtitleSettings: currentSubtitleSettings,
      musicId: currentUploadMode === 'remix_ready' ? 'none' : (chosenMusic?.id || resolveMusicId(selectedMusicId, musicTracks)),
      musicTrackUrl: currentUploadMode === 'remix_ready' ? '' : (chosenMusic?.audioUrl || chosenMusic?.previewUrl || ''),
      musicVolume: currentMusicVolume,
      uploadMode: currentUploadMode,
      privacyStatus: currentPrivacyStatus
    };
  };

  // Apply selections to either Global Studio or the targeted AI Template ONLY
  const handleApplyToVideo = () => {
    audioEngine.playSfx('success');
    if (typeof onApplySettingsToVideo === 'function') {
      const fullPayload = buildFullSettingsPayload();
      if (!isGlobalScope) {
        const touched = touchedGroupsRef.current;
        const sparsePayload = {};
        if (touched.has('voice')) {
          sparsePayload.voiceId = fullPayload.voiceId;
          sparsePayload.elevenLabsVoiceId = fullPayload.elevenLabsVoiceId;
          sparsePayload.voiceName = fullPayload.voiceName;
        }
        if (touched.has('voiceEngine')) {
          sparsePayload.voiceModel = fullPayload.voiceModel;
          sparsePayload.enableAudioTags = fullPayload.enableAudioTags;
        }
        if (touched.has('speed')) {
          sparsePayload.voiceSpeed = fullPayload.voiceSpeed;
        }
        if (touched.has('subtitles')) {
          sparsePayload.subtitleSettings = fullPayload.subtitleSettings;
        }
        if (touched.has('music')) {
          sparsePayload.musicId = fullPayload.musicId;
          sparsePayload.musicTrackUrl = fullPayload.musicTrackUrl;
          sparsePayload.musicVolume = fullPayload.musicVolume;
        }
        if (touched.has('publish')) {
          sparsePayload.uploadMode = fullPayload.uploadMode;
          sparsePayload.privacyStatus = fullPayload.privacyStatus;
        }
        if (touched.has('channel') && currentTemplateChannelId) {
          const chosenCh = (channels || []).find(c => c.channelId === currentTemplateChannelId);
          sparsePayload.selectedChannelId = currentTemplateChannelId;
          sparsePayload.channelTitle = chosenCh?.channelTitle || chosenCh?.title || '';
        }
        onApplySettingsToVideo(sparsePayload);
        return;
      }
      onApplySettingsToVideo(fullPayload);
      return;
    }
    if (typeof onClose === 'function') onClose();
  };

  const handleApplyCurrentToAllTemplates = () => {
    audioEngine.playSfx('success');
    const fullPayload = buildFullSettingsPayload();
    if (typeof onApplyToAllTemplates === 'function') {
      onApplyToAllTemplates(fullPayload);
      showScopeFeedback('✅ Synced these exact Voice, Subtitles & Music settings to Global + all 10 Templates!');
    }
  };

  // Duration badge helper
  const getDurationBadge = (voiceId) => {
    if (!lastAudioDuration || lastAudioDuration.voiceId !== voiceId) return null;
    if (targetDuration <= 0) return null;
    const actual = lastAudioDuration.duration;
    const diff = actual - targetDuration;
    if (diff <= 0) return { type: 'success', text: `${actual.toFixed(1)}s — fits in ${targetDuration}s ✅`, color: '#10b981' };
    if (diff <= 2) return { type: 'warning', text: `${actual.toFixed(1)}s — over by ${diff.toFixed(1)}s ⚠️`, color: '#f59e0b' };
    return { type: 'error', text: `${actual.toFixed(1)}s — exceeds ${targetDuration}s by ${diff.toFixed(1)}s ❌`, color: '#ef4444' };
  };

  // ─── TABS CONFIG ────────────────────────────────────────────────
  const tabs = [
    { id: 'voices',    label: `Voice Matrix (${voices.length.toLocaleString()})`, icon: Mic2,  color: '#10b981' },
    { id: 'subtitles', label: 'Subtitle Studio',                                 icon: Type,  color: '#f59e0b' },
    { id: 'music',     label: `Music Library (${musicTracks.length})`,           icon: Music, color: '#06b6d4' },
  ];

  const selectedVoice = voices.find(v => v.id === selectedVoiceId || v.elevenLabsId === selectedVoiceId) || getVoiceById(selectedVoiceId) || STATIC_VOICES[0];
  const selectedMusic = musicTracks.find(m => m.id === selectedMusicId) || getMusicTrackById(selectedMusicId);
  const currentPresetName = SUBTITLE_STYLES.find(s => s.id === currentSubtitleSettings.presetId)?.name || 'MrBeast Viral';

  return (
    <div style={{
      maxWidth: '1240px',
      width: '100%',
      minWidth: 0,
      margin: '0 auto',
      paddingTop: isMobile ? '16px' : '24px',
      paddingLeft: isMobile ? '12px' : '24px',
      paddingRight: isMobile ? '12px' : '24px',
      paddingBottom: isMobile ? 'calc(64px + var(--safe-b, 0px))' : '80px',
      display: 'flex',
      flexDirection: 'column',
      gap: isMobile ? '14px' : '20px'
    }}>
      {/* ─── TOP HERO BANNER (Desktop intact, Mobile sleek & minimalist) ─── */}
      {isMobile ? (
        <div style={{
          background: 'var(--bg-card)',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxShadow: 'var(--shadow-card)'
        }}>
          {/* Top row: Brand & Apply Action */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #6366f1, #ec4899)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 2px 10px rgba(99, 102, 241, 0.4)',
                flexShrink: 0
              }}>
                <Sparkles size={16} color="#fff" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '15px', fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
                  Design Studio
                </span>
                <span style={{
                  background: 'rgba(16, 185, 129, 0.15)', color: '#34d399',
                  fontSize: '9px', fontWeight: 800, padding: '1px 6px',
                  borderRadius: '5px', border: '1px solid rgba(16,185,129,0.3)'
                }}>
                  LIVE
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button type="button" onClick={handleApplyToVideo}
                style={{
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  padding: '7px 14px', borderRadius: '8px',
                  fontSize: '12px', fontWeight: 800, gap: '5px',
                  border: 'none', color: '#fff', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 2px 10px rgba(16,185,129,0.3)',
                  touchAction: 'manipulation', minHeight: '34px'
                }}>
                <Check size={13} /> {isGlobalScope ? 'Apply' : 'Save Template'}
              </button>
              {typeof onClose === 'function' && (
                <button type="button" onClick={onClose}
                  style={{
                    background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                    borderRadius: '8px', padding: '7px 10px',
                    cursor: 'pointer', color: 'var(--text-muted)', fontSize: '11px', fontWeight: 600,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    touchAction: 'manipulation', minHeight: '34px'
                  }}>
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Bottom row: Stack summary strip */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto',
            paddingTop: '6px', borderTop: '1px solid var(--border-subtle)',
            fontSize: '10.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap'
          }}>
            <span>🎤 <strong style={{ color: 'var(--text-primary)' }}>{selectedVoice?.name || 'Adam'}</strong> ({currentVoiceSpeed}x)</span>
            <span>•</span>
            <span>🔤 <strong style={{ color: 'var(--text-primary)' }}>{currentPresetName}</strong></span>
            <span>•</span>
            <span>🎵 <strong style={{ color: 'var(--text-primary)' }}>{selectedMusic?.name || 'Ambient'}</strong></span>
          </div>
        </div>
      ) : (
        /* Desktop View Kept 100% Intact */
        <div style={{
          background: 'var(--bg-card)',
          borderRadius: '20px',
          border: '1.5px solid var(--border-medium)',
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '18px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '44px', height: '44px', borderRadius: '14px',
              background: 'linear-gradient(135deg, #6366f1, #ec4899)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 20px rgba(99, 102, 241, 0.4)',
              flexShrink: 0
            }}>
              <Sparkles size={22} color="#fff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '20px', fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
                  Design Studio
                </h2>
                <span style={{
                  background: 'rgba(16, 185, 129, 0.15)', color: '#34d399',
                  fontSize: '10px', fontWeight: 800, padding: '2px 8px',
                  borderRadius: '6px', border: '1px solid rgba(16,185,129,0.3)'
                }}>
                  LIVE SANDBOX
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '3px 0 0 0', lineHeight: 1.4 }}>
                Audition 23,800+ unified voices, design 16 Zvid subtitle presets, and mix BYOM/CC0 audio.
              </p>
            </div>
          </div>

          {/* Current Stack Quick Badges & Apply Actions */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            justifyContent: 'flex-end'
          }}>
            {/* Quick Config Badges */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap',
              fontSize: '11px', color: 'var(--text-secondary)'
            }}>
              <span style={{
                background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                padding: '3px 8px', borderRadius: '6px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px'
              }}>
                <Mic2 size={11} color="#10b981" />
                <span>{selectedVoice?.name || 'Adam'} ({currentVoiceSpeed}x)</span>
              </span>
              <span style={{
                background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                padding: '3px 8px', borderRadius: '6px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px'
              }}>
                <Type size={11} color="#f59e0b" />
                <span>{currentPresetName}</span>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button type="button" onClick={handleApplyToVideo}
                style={{
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  padding: '9px 18px', borderRadius: '10px',
                  fontSize: '12.5px', fontWeight: 800, gap: '6px',
                  border: 'none', color: '#fff', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 14px rgba(16,185,129,0.3)',
                  transition: 'all 0.2s ease'
                }}>
                <Check size={14} /> {isGlobalScope ? 'Apply to Video' : `Apply to ${activeScopeProfile?.shortTitle || 'Template'}`}
              </button>
              {typeof onClose === 'function' && (
                <button type="button" onClick={onClose}
                  style={{
                    background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                    borderRadius: '10px', padding: '9px 14px',
                    cursor: 'pointer', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                    flexShrink: 0, transition: 'all 0.15s ease'
                  }}>
                  {returnTo === 'templates' ? <ArrowLeft size={14} /> : <X size={14} />}
                  <span>{returnTo === 'templates' ? 'Templates' : 'Close'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── TARGET SCOPE BAR (Global vs Per-Template Customization + Sync All) ─── */}
      {(Array.isArray(templateProfiles) && templateProfiles.length > 0) && (
        <div style={{
          background: isGlobalScope ? 'var(--bg-card)' : `linear-gradient(135deg, ${(activeScopeProfile?.color || '#06b6d4')}16, var(--bg-card))`,
          border: `1.5px solid ${isGlobalScope ? 'var(--border-subtle)' : `${activeScopeProfile?.color || '#06b6d4'}55`}`,
          borderRadius: '14px',
          padding: isMobile ? '10px 12px' : '12px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          <div style={{
            display: 'flex',
            alignItems: isMobile ? 'stretch' : 'center',
            flexDirection: isMobile ? 'column' : 'row',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '5px',
                fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em',
                color: isGlobalScope ? 'var(--text-muted)' : (activeScopeProfile?.color || '#06b6d4'),
                whiteSpace: 'nowrap'
              }}>
                <Globe size={13} />
                <span>Customizing For:</span>
              </span>

              <div style={{ position: 'relative', minWidth: isMobile ? '100%' : '270px', maxWidth: '100%' }}>
                <select
                  aria-label="Target Studio Scope"
                  value={scopeId || 'global'}
                  onChange={(e) => {
                    if (typeof onScopeChange === 'function') onScopeChange(e.target.value);
                  }}
                  style={{
                    width: '100%',
                    padding: '7px 30px 7px 10px',
                    borderRadius: '9px',
                    border: `1px solid ${isGlobalScope ? 'var(--border-medium)' : `${activeScopeProfile?.color || '#06b6d4'}66`}`,
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    outline: 'none',
                    cursor: 'pointer',
                    appearance: 'none'
                  }}
                >
                  <option value="global">
                    🌐 Global Studio (Shared Default + Video Director)
                  </option>
                  <optgroup label="🎯 Individual AI Template Profiles (Apply to 1 Template Only)">
                    {templateProfiles.map((tp) => {
                      const hasOv = customizedTemplateIds.includes(tp.id);
                      return (
                        <option key={tp.id} value={tp.id}>
                          {tp.emoji} {tp.title}{hasOv ? ' • ★ Custom' : ' (Global)'}{tp.isNativeVoice ? ' [Native Voice]' : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
                <ChevronDown size={14} style={{ position: 'absolute', right: '9px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
              </div>

              {!isGlobalScope && activeScopeProfile && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {Object.values(overrideGroups || {}).some(Boolean) ? (
                    <span style={{
                      fontSize: '10.5px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px',
                      background: `${activeScopeProfile.color || '#06b6d4'}20`,
                      color: activeScopeProfile.color || '#22d3ee',
                      border: `1px solid ${activeScopeProfile.color || '#06b6d4'}40`
                    }}>
                      🎯 Custom Override: {[
                        overrideGroups.channel && 'Channel',
                        overrideGroups.voice && 'Voice',
                        overrideGroups.voiceEngine && 'Voice Engine',
                        overrideGroups.speed && 'Speed',
                        overrideGroups.subtitles && 'Subtitles',
                        overrideGroups.music && 'Music',
                        overrideGroups.publish && 'Upload/Privacy'
                      ].filter(Boolean).join(' · ')}
                    </span>
                  ) : (
                    <span style={{
                      fontSize: '10.5px', fontWeight: 600, padding: '3px 8px', borderRadius: '6px',
                      background: 'var(--bg-input)', color: 'var(--text-muted)',
                      border: '1px solid var(--border-subtle)'
                    }}>
                      Inheriting Global Studio — pick any setting below to customize ONLY {activeScopeProfile.shortTitle}
                    </span>
                  )}
                </div>
              )}

              {isGlobalScope && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {customizedTemplateIds.length > 0
                    ? `${customizedTemplateIds.length} template${customizedTemplateIds.length > 1 ? 's have' : ' has'} custom overrides; ${Math.max(0, templateProfiles.length - customizedTemplateIds.length)} inherit Global.`
                    : 'All 8 AI Templates & AI Video Director share these Global settings.'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
              {!isGlobalScope && customizedTemplateIds.includes(scopeId) && typeof onResetScopeToGlobal === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('click');
                    onResetScopeToGlobal();
                    showScopeFeedback(`↺ Reset ${activeScopeProfile?.shortTitle || scopeId} back to Global Studio.`);
                  }}
                  style={{
                    padding: '6px 11px', borderRadius: '8px', cursor: 'pointer',
                    background: 'var(--bg-input)', border: '1px solid var(--border-medium)',
                    color: 'var(--text-secondary)', fontSize: '11.5px', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '5px'
                  }}
                >
                  <RotateCcw size={12} />
                  <span>Reset to Global</span>
                </button>
              )}

              {typeof onApplyToAllTemplates === 'function' && (!isGlobalScope || customizedTemplateIds.length > 0) && (
                <button
                  type="button"
                  onClick={handleApplyCurrentToAllTemplates}
                  title="Push current Voice, Speed, Subtitles & Music to Global Studio and clear per-template overrides so every template uses these exact settings."
                  style={{
                    padding: '6px 12px', borderRadius: '8px', cursor: 'pointer',
                    background: 'rgba(99, 102, 241, 0.14)', border: '1px solid rgba(99, 102, 241, 0.38)',
                    color: '#818cf8', fontSize: '11.5px', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '5px'
                  }}
                >
                  <Layers size={12} />
                  <span>Apply Same Settings to All Templates</span>
                </button>
              )}
            </div>
          </div>

          {!isGlobalScope && activeScopeProfile && Array.isArray(channels) && channels.length > 0 && typeof onSelectTemplateChannel === 'function' && (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px',
              paddingTop: '8px', borderTop: '1px solid var(--border-subtle)'
            }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span>📺</span>
                <span>Upload Channel ({activeScopeProfile.shortTitle} Only):</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', minWidth: isMobile ? '220px' : '260px' }}>
                  <select
                    aria-label={`Upload channel for ${activeScopeProfile.shortTitle}`}
                    value={currentTemplateChannelId || '__inherit__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      audioEngine.playSfx('click');
                      if (val === '__inherit__') {
                        touchedGroupsRef.current.delete('channel');
                        setCurrentTemplateChannelId('');
                        onSelectTemplateChannel('__inherit__');
                        showScopeFeedback(`↺ ${activeScopeProfile.shortTitle} upload channel reset to Global Header default.`);
                        return;
                      }
                      touchedGroupsRef.current.add('channel');
                      setCurrentTemplateChannelId(val);
                      onSelectTemplateChannel(val);
                      const chObj = channels.find(c => c.channelId === val);
                      showScopeFeedback(`📺 ${activeScopeProfile.shortTitle} uploads locked to ${chObj?.channelTitle || chObj?.title || val} only.`);
                    }}
                    style={{
                      width: '100%', padding: '6px 28px 6px 10px', borderRadius: '8px',
                      border: `1px solid ${currentTemplateChannelId ? 'rgba(16, 185, 129, 0.45)' : 'var(--border-medium)'}`,
                      background: 'var(--bg-input)', color: 'var(--text-primary)',
                      fontSize: '12px', fontWeight: 600, outline: 'none', cursor: 'pointer', appearance: 'none'
                    }}
                  >
                    <option value="__inherit__">🌐 Inherit Header YouTube Channel</option>
                    {channels.map(ch => (
                      <option key={ch.channelId} value={ch.channelId}>
                        📺 {ch.channelTitle || ch.title || ch.channelId}{ch.isDefault ? ' (Default)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                </div>
              </div>
            </div>
          )}

          {!isGlobalScope && activeScopeProfile?.isNativeVoice && activeTab === 'voices' && (
            <div style={{
              padding: '7px 10px', borderRadius: '8px',
              background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)',
              color: '#34d399', fontSize: '11px', fontWeight: 600
            }}>
              🗣️ <strong>{activeScopeProfile.title}</strong> generates native character dialogue directly inside the video scenes — switch to the <strong>Subtitle Studio</strong> or <strong>Music Library</strong> tab above to customize subtitles and soundtrack for this template, or select another template in the dropdown to customize narration voice.
            </div>
          )}

          {scopeFeedback && (
            <div style={{
              padding: '6px 10px', borderRadius: '8px',
              background: 'rgba(16, 185, 129, 0.14)', border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#10b981', fontSize: '11.5px', fontWeight: 700
            }}>
              {scopeFeedback}
            </div>
          )}
        </div>
      )}

      {/* ─── NAVIGATION TABS: Responsive & Touch-Safe ─── */}
      <div
        className={isMobile ? 'rail' : undefined}
        style={{
          display: 'flex', alignItems: 'center', gap: isMobile ? '6px' : '8px',
          borderBottom: '1px solid var(--border-subtle)', paddingBottom: isMobile ? '8px' : '12px',
          overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch',
          width: '100%', touchAction: 'pan-x'
        }}
      >
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} type="button" onClick={() => handleTabClick(tab.id)}
              style={{
                flex: isMobile ? '1 1 0px' : 'none',
                paddingTop: isMobile ? '8px' : '9px',
                paddingBottom: isMobile ? '8px' : '9px',
                paddingLeft: isMobile ? '8px' : '18px',
                paddingRight: isMobile ? '8px' : '18px',
                borderRadius: '8px',
                border: `1.5px solid ${isActive ? tab.color : 'var(--border-subtle)'}`,
                background: isActive ? `${tab.color}18` : 'var(--bg-input)',
                color: isActive ? tab.color : 'var(--text-muted)',
                fontSize: isMobile ? '11.5px' : '13px', fontWeight: 800, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                whiteSpace: 'nowrap', flexShrink: 0,
                transition: 'all 0.15s ease',
                boxShadow: isActive ? `0 0 14px ${tab.color}25` : 'none',
                touchAction: 'manipulation',
                minHeight: isMobile ? '38px' : 'auto'
              }}>
              <Icon size={isMobile ? 14 : 15} />
              <span>{isMobile ? (tab.id === 'voices' ? 'Voices' : tab.id === 'subtitles' ? 'Subtitles' : 'Music') : tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ═══ TAB 1: ELEVENLABS VOICE MATRIX ═══════════════════════════ */}
      {activeTab === 'voices' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Custom Text + Duration Target */}
          <div style={{
            background: 'var(--bg-card)', borderRadius: '16px',
            padding: '16px 20px', border: '1px solid var(--border-subtle)',
            display: 'flex', flexDirection: 'column', gap: '10px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Zap size={14} color="#10b981" />
                Custom Text to Synthesize:
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {/* Target Duration Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Timer size={13} color="var(--text-muted)" />
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target:</span>
                  <select value={targetDuration}
                    onChange={e => setTargetDuration(Number(e.target.value))}
                    style={{
                      background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                      borderRadius: '6px', padding: '3px 8px', color: 'var(--text-primary)',
                      fontSize: '11px', outline: 'none', cursor: 'pointer'
                    }}>
                    {DURATION_TARGETS.map(d => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <span style={{
                  fontSize: '10.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '99px',
                  background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.25)'
                }}>
                  Previews: {voiceUsedToday}/{voicePreviewCap >= 9999 ? '∞' : voicePreviewCap} today • {designLevel.toUpperCase()}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {customTtsText.length}/{isEnforcedBilling ? maxPreviewChars : 520}
                </span>
              </div>
            </div>
            <textarea
              value={customTtsText}
              onChange={(e) => setCustomTtsText(e.target.value)}
              placeholder="Type any narration or hook to hear how each voice sounds with your exact words..."
              rows={2} maxLength={isEnforcedBilling ? maxPreviewChars : 520}
              style={{
                width: '100%', background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)', borderRadius: '10px',
                padding: '10px 14px', color: 'var(--text-primary)',
                fontSize: '13px', lineHeight: 1.5, outline: 'none',
                fontFamily: 'inherit', resize: 'none'
              }}
            />
            {voiceTtsError && (
              <div style={{
                padding: '8px 12px', borderRadius: '8px',
                background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)',
                color: '#fca5a5', fontSize: '11.5px', fontWeight: 600,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px'
              }}>
                <span>⚠️ {voiceTtsError}</span>
                <button type="button" onClick={() => setVoiceTtsError(null)} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '12px' }}>✕</button>
              </div>
            )}
          </div>

          {/* Voiceover Speed Selector (Full JSON2Video 0.50x–4.00x) */}
          <VoiceSpeedControl
            value={currentVoiceSpeed}
            onChange={(nextSpeed) => {
              touchedGroupsRef.current.add('speed');
              setCurrentVoiceSpeed(nextSpeed);
              if (typeof onVoiceSpeedChange === 'function') onVoiceSpeedChange(nextSpeed);
            }}
            compact={isMobile}
            accentColor="#6366f1"
          />

          {/* Voice Synthesis Engine (elevenlabs-v4 default) + Expressive Audio Tags */}
          <VoiceEngineControls
            voiceId={selectedVoiceId}
            voiceModel={currentVoiceModel}
            onVoiceModelChange={(nextModel) => {
              touchedGroupsRef.current.add('voiceEngine');
              setCurrentVoiceModel(nextModel);
              if (typeof onVoiceModelChange === 'function') onVoiceModelChange(nextModel);
            }}
            enableAudioTags={currentEnableAudioTags}
            onEnableAudioTagsChange={(nextTags) => {
              touchedGroupsRef.current.add('voiceEngine');
              setCurrentEnableAudioTags(nextTags);
              if (typeof onEnableAudioTagsChange === 'function') onEnableAudioTagsChange(nextTags);
            }}
            onInsertAudioTag={(preset) => {
              setCustomTtsText(prev => {
                const base = String(prev || '').trim();
                if (!base) return preset.sample;
                return base.startsWith('[') ? preset.sample : `${preset.tag} ${base}`.slice(0, isEnforcedBilling ? maxPreviewChars : 520);
              });
            }}
            compact={isMobile}
            accentColor="#6366f1"
          />

          {/* Provider Switcher Tabs — grid on desktop, swipeable rail on phones */}
          <div
            className={isMobile ? 'rail' : undefined}
            style={{
              display: isMobile ? 'flex' : 'grid',
              gridTemplateColumns: isMobile ? undefined : 'repeat(4, 1fr)',
              gap: '8px',
              background: 'rgba(0, 0, 0, 0.3)',
              padding: '4px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {VOICE_PROVIDERS.map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setVoiceProviderFilter(p.id)}
                style={{
                  background: voiceProviderFilter === p.id ? 'var(--accent-primary)' : 'transparent',
                  color: voiceProviderFilter === p.id ? '#ffffff' : 'var(--text-muted)',
                  border: 'none',
                  borderRadius: '8px',
                  paddingTop: '7px',
                  paddingBottom: '7px',
                  paddingLeft: '12px',
                  paddingRight: '12px',
                  fontSize: isMobile ? '11.5px' : '12px',
                  fontWeight: voiceProviderFilter === p.id ? 800 : 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{p.icon}</span>
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          {/* Category Filter + Search + Language/Gender Filters */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Category Filter Row */}
            <div
              className={isMobile ? 'rail' : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: isMobile ? 'nowrap' : 'wrap' }}
            >
              {VOICE_CATEGORIES.map(cat => (
                <button key={cat.id} type="button"
                  onClick={() => setVoiceCategoryFilter(cat.id)}
                  style={{
                    paddingTop: '5px', paddingBottom: '5px', paddingLeft: '12px', paddingRight: '12px',
                    borderRadius: '8px',
                    border: `1px solid ${voiceCategoryFilter === cat.id ? '#6366f1' : 'var(--border-subtle)'}`,
                    background: voiceCategoryFilter === cat.id ? 'rgba(99,102,241,0.12)' : 'var(--bg-input)',
                    color: voiceCategoryFilter === cat.id ? '#a5b4fc' : 'var(--text-muted)',
                    fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '4px',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s ease'
                  }}>
                  <span>{cat.icon}</span> {cat.label}
                </button>
              ))}
            </div>

            {/* Search + Language + Gender + Accent Filters */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '1fr 1fr' : '1.4fr 1fr auto'),
              gap: '10px',
              alignItems: 'center'
            }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '12px' }} />
                <input type="text" value={voiceSearchQuery}
                  onChange={(e) => setVoiceSearchQuery(e.target.value)}
                  placeholder="Search 23,800+ Azure Neural & Studio voices by name, language, accent, or ID..."
                  style={{
                    width: '100%', background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)', borderRadius: '10px',
                    padding: '8px 12px 8px 34px', color: 'var(--text-primary)',
                    fontSize: '12px', outline: 'none'
                  }} />
                {voiceSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setVoiceSearchQuery('')}
                    style={{ position: 'absolute', right: '10px', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Language Selector */}
              <select
                value={voiceLanguageFilter}
                onChange={e => setVoiceLanguageFilter(e.target.value)}
                style={{
                  width: '100%',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {VOICE_LANGUAGES.map(l => (
                  <option key={l.id} value={l.id} style={{ background: '#18181b', color: '#fff' }}>
                    {l.flag} {l.label} ({l.count})
                  </option>
                ))}
              </select>

              {/* Gender Filter Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {['all', 'male', 'female'].map(g => (
                  <button key={g} type="button" onClick={() => setVoiceGenderFilter(g)}
                    style={{
                      flex: isMobile ? '1 1 0' : '0 0 auto',
                      paddingTop: '6px', paddingBottom: '6px', paddingLeft: '12px', paddingRight: '12px',
                      borderRadius: '8px',
                      border: `1px solid ${voiceGenderFilter === g ? '#10b981' : 'var(--border-subtle)'}`,
                      background: voiceGenderFilter === g ? 'rgba(16,185,129,0.12)' : 'var(--bg-input)',
                      color: voiceGenderFilter === g ? '#34d399' : 'var(--text-muted)',
                      fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                      textTransform: 'capitalize'
                    }}>
                    {g === 'all' ? 'All' : g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Voice Cards Grid */}
          {isLoadingVoices ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 10px' }} />
              <div>Fetching latest Bang AI Studio voices...</div>
            </div>
          ) : (isCatalogLoading && (voiceProviderFilter === 'json2video' || (voiceProviderFilter === 'all' && filteredVoices.length === 0))) ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 10px' }} />
              <div>Loading 23,800+ unified voices…</div>
            </div>
          ) : (catalogError && voiceProviderFilter === 'json2video' && filteredVoices.length === 0) ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#ef4444' }}>
              <AlertTriangle size={32} style={{ margin: '0 auto 10px', opacity: 0.8 }} />
              <div style={{ fontSize: '14px', fontWeight: 600 }}>{catalogError}</div>
              <button
                type="button"
                onClick={reloadCatalog}
                style={{ marginTop: '12px', padding: '6px 16px', borderRadius: '8px', background: 'var(--accent-primary)', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 700 }}
              >
                Retry
              </button>
            </div>
          ) : filteredVoices.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Mic2 size={32} style={{ margin: '0 auto 10px', opacity: 0.3 }} />
              <div style={{ fontSize: '14px', fontWeight: 600 }}>No voices match your filters</div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>Try adjusting the category, language, or gender filter</div>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fill, minmax(min(${isMobile ? 220 : 280}px, 100%), 1fr))`,
              gap: '12px'
            }}>
              {filteredVoices.slice(0, visibleVoiceCount).map((voice) => {
                const isSelected = selectedVoiceId === voice.id || selectedVoiceId === voice.elevenLabsId;
                const isPlayingThis = playingVoiceId === voice.id;
                const isGeneratingThis = generatingVoiceId === voice.id;
                const durationBadge = getDurationBadge(voice.id);
                const cardColor = voice.color || '#6366f1';
                const requiredTier = getVoiceRequiredTier(voice);
                const displayVoiceId = String(voice.id || voice.elevenLabsId || '').trim();
                const secondaryElId = (voice.elevenLabsId && voice.elevenLabsId !== voice.id) ? voice.elevenLabsId : '';
                const isVoiceIdCopied = copiedVoiceId === displayVoiceId;

                if (isMobile) {
                  return (
                    <div key={voice.id}
                      onTouchStartCapture={handleTouchStartCapture}
                      onClick={(e) => {
                        if (isTouchScrollGesture(e)) return;
                        triggerSelectVoice(voice);
                      }}
                      style={{
                        background: isSelected ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                        border: `1.5px solid ${isSelected ? cardColor : 'var(--border-subtle)'}`,
                        borderRadius: '12px', padding: '10px 12px', cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', gap: '8px',
                        boxShadow: isSelected ? `0 0 16px ${cardColor}30` : 'none',
                        transition: 'all 0.15s ease', position: 'relative',
                        touchAction: 'manipulation'
                      }}>
                      {/* Compact Mobile Header Row */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                          <div style={{
                            width: '32px', height: '32px', borderRadius: '8px',
                            background: `${cardColor}20`, border: `1.5px solid ${cardColor}50`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 900, fontSize: '12px', color: cardColor,
                            flexShrink: 0
                          }}>
                            {voice.name ? voice.name[0] : 'V'}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <span style={{
                                fontWeight: 800, fontSize: '13px', color: 'var(--text-primary)',
                                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                              }}>
                                {voice.name}
                              </span>
                              {voice.provider === 'azure' ? (
                                <span style={{ fontSize: '8px', fontWeight: 800, padding: '1px 4px', borderRadius: '4px', background: 'rgba(6,182,212,0.16)', color: '#22d3ee', flexShrink: 0 }}>
                                  ☁️ Azure HD Free
                                </span>
                              ) : voice.tier === 'free' ? (
                                <span style={{ fontSize: '8px', fontWeight: 800, padding: '1px 4px', borderRadius: '4px', background: 'rgba(16,185,129,0.16)', color: '#34d399', flexShrink: 0 }}>
                                  ⚡ Free Core
                                </span>
                              ) : voice.tier === 'starter' ? (
                                <span style={{ fontSize: '8px', fontWeight: 800, padding: '1px 4px', borderRadius: '4px', background: 'rgba(99,102,241,0.16)', color: '#a5b4fc', flexShrink: 0 }}>
                                  🌟 Starter
                                </span>
                              ) : (
                                <span style={{ fontSize: '8px', fontWeight: 800, padding: '1px 4px', borderRadius: '4px', background: 'rgba(245,158,11,0.15)', color: '#f59e0b', flexShrink: 0 }}>
                                  💎 Pro
                                </span>
                              )}
                              {requiredTier && (
                                <span style={{ fontSize: '8px', fontWeight: 800, padding: '1px 4px', borderRadius: '4px', background: 'rgba(239,68,68,0.14)', color: '#f87171', flexShrink: 0 }}>
                                  🔒 {requiredTier}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              <span>{voice.flag || voice.language || 'English'}</span>
                              <span>•</span>
                              <span>{voice.gender || 'Universal'}</span>
                              {voice.accent && <><span>•</span><span>{voice.accent}</span></>}
                            </div>
                            {displayVoiceId && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px', maxWidth: '100%' }}>
                                <span
                                  title={secondaryElId ? `Voice ID: ${displayVoiceId} (EL: ${secondaryElId})` : `Voice ID: ${displayVoiceId}`}
                                  style={{
                                    fontFamily: 'monospace',
                                    fontSize: '9.5px',
                                    fontWeight: 700,
                                    color: 'var(--text-secondary)',
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-subtle)',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '185px'
                                  }}
                                >
                                  ID: {displayVoiceId}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Copy voice ID ${displayVoiceId}`}
                                  onClick={(e) => handleCopyVoiceId(e, displayVoiceId)}
                                  style={{
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-subtle)',
                                    borderRadius: '4px',
                                    padding: '2px 5px',
                                    cursor: 'pointer',
                                    color: isVoiceIdCopied ? '#10b981' : 'var(--text-muted)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '2px',
                                    fontSize: '9px',
                                    fontWeight: 700,
                                    flexShrink: 0
                                  }}
                                >
                                  {isVoiceIdCopied ? <Check size={9} /> : <Copy size={9} />}
                                  <span>{isVoiceIdCopied ? 'Copied' : ''}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Explicit Select pill / indicator */}
                        <div style={{
                          padding: '3px 8px', borderRadius: '6px',
                          background: isSelected ? cardColor : 'var(--bg-input)',
                          color: isSelected ? '#000' : 'var(--text-muted)',
                          border: `1px solid ${isSelected ? cardColor : 'var(--border-subtle)'}`,
                          fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '3px',
                          flexShrink: 0
                        }}>
                          {isSelected ? <><Check size={11} strokeWidth={3} /> Selected</> : 'Select'}
                        </div>
                      </div>

                      {/* Compact Action Buttons with Min 38px Touch Targets */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePlayVoiceSample(e, voice);
                          }}
                          style={{
                            flex: 1, background: isPlayingThis ? cardColor : 'var(--bg-input)',
                            color: isPlayingThis ? '#000' : 'var(--text-primary)',
                            border: `1px solid ${isPlayingThis ? cardColor : 'var(--border-subtle)'}`,
                            borderRadius: '8px', padding: '7px 8px', fontSize: '11px',
                            fontWeight: 700, cursor: 'pointer', display: 'flex',
                            alignItems: 'center', justifyContent: 'center', gap: '4px',
                            minHeight: '38px', touchAction: 'manipulation'
                          }}>
                          {loadingSampleId === voice.id ? <Loader2 size={11} className="animate-spin" /> : (isPlayingThis ? <Square size={11} fill="#000" /> : <Volume2 size={12} />)}
                          <span>{loadingSampleId === voice.id ? 'Loading...' : (isPlayingThis ? 'Stop' : 'Sample')}</span>
                        </button>

                        <button type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleGenerateTts(e, voice);
                          }}
                          disabled={!!generatingVoiceId}
                          style={{
                            flex: 1.3, background: isGeneratingThis ? `${cardColor}15` : 'rgba(16,185,129,0.1)',
                            color: isGeneratingThis ? cardColor : '#10b981',
                            border: `1px solid ${isGeneratingThis ? cardColor : 'rgba(16,185,129,0.3)'}`,
                            borderRadius: '8px', padding: '7px 8px', fontSize: '11px',
                            fontWeight: 700, cursor: generatingVoiceId ? 'not-allowed' : 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                            minHeight: '38px', touchAction: 'manipulation'
                          }}>
                          {isGeneratingThis ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                          <span>{isGeneratingThis ? 'Synthesizing...' : 'Test TTS'}</span>
                        </button>

                        {/* Expand details accordion toggle */}
                        <button type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMobileExpandedVoiceId(prev => prev === voice.id ? null : voice.id);
                          }}
                          style={{
                            width: '38px', height: '38px', borderRadius: '8px',
                            background: mobileExpandedVoiceId === voice.id ? 'var(--bg-card-hover)' : 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-muted)', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            touchAction: 'manipulation', flexShrink: 0
                          }}>
                          <ChevronDown size={14} style={{
                            transform: mobileExpandedVoiceId === voice.id ? 'rotate(180deg)' : 'none',
                            transition: 'transform 0.2s ease'
                          }} />
                        </button>
                      </div>

                      {/* Expandable Info for Mobile */}
                      {mobileExpandedVoiceId === voice.id && (
                        <div style={{
                          paddingTop: '8px', borderTop: '1px dashed var(--border-subtle)',
                          display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '10.5px'
                        }}>
                          {voice.description && (
                            <div style={{ color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                              {voice.description}
                            </div>
                          )}
                          {voice.bestFor && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                              {voice.bestFor.map((bf, idx) => (
                                <span key={idx} style={{
                                  fontSize: '9px', fontWeight: 700, padding: '2px 5px',
                                  borderRadius: '4px', background: 'var(--bg-input)',
                                  color: 'var(--text-muted)', border: '1px solid var(--border-subtle)'
                                }}>
                                  {bf}
                                </span>
                              ))}
                            </div>
                          )}
                          {durationBadge && (
                            <div style={{
                              fontSize: '10.5px', fontWeight: 700, color: durationBadge.color,
                              padding: '3px 6px', borderRadius: '5px',
                              background: `${durationBadge.color}15`, display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content'
                            }}>
                              <Clock size={10} /> {durationBadge.text}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                {/* Desktop View Kept 100% Intact */}
                return (
                  <div key={voice.id}
                    onClick={() => triggerSelectVoice(voice)}
                    style={{
                      background: isSelected ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                      border: `1.5px solid ${isSelected ? cardColor : 'var(--border-subtle)'}`,
                      borderRadius: '14px', padding: '14px', cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', gap: '10px',
                      boxShadow: isSelected ? `0 0 18px ${cardColor}30` : 'none',
                      transition: 'all 0.2s ease', position: 'relative'
                    }}>
                    {/* Header */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                        <div style={{
                          width: '34px', height: '34px', borderRadius: '9px',
                          background: `${cardColor}20`, border: `1.5px solid ${cardColor}50`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 900, fontSize: '13px', color: cardColor,
                          flexShrink: 0
                        }}>
                          {voice.name ? voice.name[0] : 'V'}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{
                              fontWeight: 800, fontSize: '13.5px', color: 'var(--text-primary)',
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                            }}>
                              {voice.name}
                            </span>
                            {voice.provider === 'azure' ? (
                              <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(6,182,212,0.16)', color: '#22d3ee', flexShrink: 0 }}>
                                ☁️ Azure HD
                              </span>
                            ) : voice.tier === 'free' ? (
                              <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(16,185,129,0.16)', color: '#34d399', flexShrink: 0 }}>
                                ⚡ Free Core
                              </span>
                            ) : voice.tier === 'starter' ? (
                              <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(99,102,241,0.16)', color: '#a5b4fc', flexShrink: 0 }}>
                                🌟 Starter
                              </span>
                            ) : (
                              <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(245,158,11,0.15)', color: '#f59e0b', flexShrink: 0 }}>
                                💎 Pro
                              </span>
                            )}
                            {requiredTier && (
                              <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(239,68,68,0.14)', color: '#f87171', flexShrink: 0 }}>
                                🔒 {requiredTier}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <span>{voice.flag || voice.language || 'English'}</span>
                            <span>•</span>
                            <span>{voice.gender || 'Universal'}</span>
                            {voice.accent && <><span>•</span><span>{voice.accent}</span></>}
                          </div>
                        </div>
                      </div>

                      {isSelected && (
                        <div style={{
                          width: '22px', height: '22px', borderRadius: '50%',
                          background: cardColor, display: 'flex',
                          alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                          <Check size={13} color="#000" strokeWidth={3} />
                        </div>
                      )}
                    </div>

                    {/* Tag + Voice ID + Tone / Description */}
                    {displayVoiceId && (
                      <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px',
                        padding: '4px 8px', borderRadius: '6px',
                        background: 'var(--bg-input)', border: '1px solid var(--border-subtle)'
                      }}>
                        <span
                          title={secondaryElId ? `Voice ID: ${displayVoiceId} • Engine ID: ${secondaryElId}` : `Voice ID: ${displayVoiceId}`}
                          style={{
                            fontFamily: 'monospace', fontSize: '10.5px', fontWeight: 700,
                            color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                          }}
                        >
                          ID: {displayVoiceId}
                        </span>
                        <button
                          type="button"
                          aria-label={`Copy voice ID ${displayVoiceId}`}
                          onClick={(e) => handleCopyVoiceId(e, displayVoiceId)}
                          style={{
                            background: 'transparent', border: 'none', padding: '1px 4px',
                            cursor: 'pointer', color: isVoiceIdCopied ? '#10b981' : 'var(--text-muted)',
                            display: 'inline-flex', alignItems: 'center', gap: '3px',
                            fontSize: '10px', fontWeight: 700, flexShrink: 0
                          }}
                        >
                          {isVoiceIdCopied ? <><Check size={10} /><span>Copied</span></> : <><Copy size={10} /><span>Copy</span></>}
                        </button>
                      </div>
                    )}
                    {voice.tag && <div style={{ fontSize: '11px', color: cardColor, fontWeight: 600 }}>{voice.tag}</div>}
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4, maxHeight: '38px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {voice.description || voice.tone}
                    </div>

                    {/* Best For Tags */}
                    {voice.bestFor && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                        {voice.bestFor.slice(0, 5).map((bf, idx) => (
                          <span key={idx} style={{
                            fontSize: '9px', fontWeight: 700, padding: '2px 5px',
                            borderRadius: '4px', background: 'var(--bg-input)',
                            color: 'var(--text-muted)', border: '1px solid var(--border-subtle)'
                          }}>
                            {bf}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Duration Badge */}
                    {durationBadge && (
                      <div style={{
                        fontSize: '11px', fontWeight: 700, color: durationBadge.color,
                        padding: '4px 8px', borderRadius: '6px',
                        background: `${durationBadge.color}15`,
                        border: `1px solid ${durationBadge.color}40`,
                        display: 'flex', alignItems: 'center', gap: '4px'
                      }}>
                        <Clock size={11} /> {durationBadge.text}
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                      <button type="button" onClick={(e) => handlePlayVoiceSample(e, voice)}
                        style={{
                          flex: 1, background: isPlayingThis ? cardColor : 'var(--bg-input)',
                          color: isPlayingThis ? '#000' : 'var(--text-primary)',
                          border: `1px solid ${isPlayingThis ? cardColor : 'var(--border-subtle)'}`,
                          borderRadius: '8px', padding: '6px 8px', fontSize: '11px',
                          fontWeight: 700, cursor: 'pointer', display: 'flex',
                          alignItems: 'center', justifyContent: 'center', gap: '4px',
                          transition: 'all 0.15s ease'
                        }}>
                        {loadingSampleId === voice.id ? <Loader2 size={10} className="animate-spin" /> : (isPlayingThis ? <Square size={10} fill="#000" /> : <Volume2 size={11} />)}
                        <span>{loadingSampleId === voice.id ? 'Loading...' : (isPlayingThis ? 'Stop' : 'Sample')}</span>
                      </button>

                      <button type="button" onClick={(e) => handleGenerateTts(e, voice)}
                        disabled={!!generatingVoiceId}
                        style={{
                          flex: 1.4, background: isGeneratingThis ? `${cardColor}15` : 'rgba(16,185,129,0.1)',
                          color: isGeneratingThis ? cardColor : '#10b981',
                          border: `1px solid ${isGeneratingThis ? cardColor : 'rgba(16,185,129,0.3)'}`,
                          borderRadius: '8px', padding: '6px 8px', fontSize: '11px',
                          fontWeight: 700, cursor: generatingVoiceId ? 'not-allowed' : 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                          transition: 'all 0.15s ease'
                        }}>
                        {isGeneratingThis ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={10} />}
                        <span>{isGeneratingThis ? 'Synthesizing...' : 'Generate TTS'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Load More Button */}
              {visibleVoiceCount < filteredVoices.length && (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', paddingTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setVisibleVoiceCount(prev => prev + 50)}
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      padding: '10px 20px',
                      color: 'var(--accent-primary)',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Load 50 More ({(filteredVoices.length - visibleVoiceCount).toLocaleString()} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB 2: SUBTITLE STUDIO ═══════════════════════════════════ */}
      {activeTab === 'subtitles' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Mobile View Switcher */}
          {isMobile && (
            <div style={{
              display: 'flex',
              background: 'rgba(0,0,0,0.4)',
              padding: '4px',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              gap: '4px',
              touchAction: 'manipulation'
            }}>
              <button
                type="button"
                onClick={() => setMobileSubtitleMode('controls')}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: mobileSubtitleMode === 'controls' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'transparent',
                  color: mobileSubtitleMode === 'controls' ? '#000' : 'var(--text-muted)',
                  fontWeight: 800,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  minHeight: '36px',
                  touchAction: 'manipulation'
                }}
              >
                <Sliders size={13} />
                <span>Style Controls</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSubtitleMode('preview')}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: mobileSubtitleMode === 'preview' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'transparent',
                  color: mobileSubtitleMode === 'preview' ? '#000' : 'var(--text-muted)',
                  fontWeight: 800,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  minHeight: '36px',
                  touchAction: 'manipulation'
                }}
              >
                <Film size={13} />
                <span>Live Canvas & Preview</span>
              </button>
            </div>
          )}

          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '1fr' : 'minmax(300px, 1.2fr) minmax(300px, 0.8fr)'),
            gap: '20px'
          }}>
            {/* Controls Column */}
            {(!isMobile || mobileSubtitleMode === 'controls') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Custom Text + Voice Selector */}
                <div style={{
                  background: 'var(--bg-card)', borderRadius: '14px',
                  padding: '14px', border: '1px solid var(--border-subtle)',
                  display: 'flex', flexDirection: 'column', gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                      Test Subtitle Narration Text:
                    </span>
                    <span style={{
                      fontSize: '10.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '99px',
                      background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.28)'
                    }}>
                      Renders: {subtitleUsedToday}/{subtitlePreviewCap >= 9999 ? '∞' : subtitlePreviewCap} today • {subtitleCustomText.length}/{isEnforcedBilling ? maxPreviewChars : 520} chars
                    </span>
                  </div>
                  <input type="text" value={subtitleCustomText}
                    onChange={(e) => setSubtitleCustomText(e.target.value)}
                    maxLength={isEnforcedBilling ? maxPreviewChars : 520}
                    style={{
                      width: '100%', background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)', borderRadius: '8px',
                      padding: '8px 12px', color: 'var(--text-primary)',
                      fontSize: '13px', outline: 'none'
                    }} />
                  {/* Voice selector for subtitle render */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Mic2 size={13} color="var(--text-muted)" />
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Voice for render:</span>
                    <select value={subtitleVoiceId}
                      onChange={e => setSubtitleVoiceId(e.target.value)}
                      style={{
                        flex: 1, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                        borderRadius: '6px', padding: '4px 8px', color: 'var(--text-primary)',
                        fontSize: '11px', outline: 'none', cursor: 'pointer'
                      }}>
                      {voices.slice(0, 23).map(v => (
                        <option key={v.id} value={v.id}>{v.name} ({v.flag})</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 1. Zvid Viral Presets Grid */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      1. Choose Zvid Subtitle Preset ({allSubtitlePresets.length} Verified):
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setSubtitleCustomText('Watch how these animated Zvid subtitles boost your Shorts retention!')}
                        style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '6px', background: 'var(--bg-input)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                      >
                        🇺🇸 English Sample
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubtitleCustomText('ये एक AI ट्रिक आपके शॉर्ट्स को रातों-रात वायरल कर सकती है!')}
                        style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '6px', background: 'var(--bg-input)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                      >
                        🇮🇳 Hindi Sample
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubtitleCustomText('ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ನೀವು ಹೇಗೆ ಬದುಕುಳಿಯುತ್ತೀರಾ?')}
                        style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '6px', background: 'var(--bg-input)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                      >
                        🇮🇳 Kannada Sample
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${isMobile ? 150 : 185}px, 100%), 1fr))`, gap: '8px' }}>
                    {allSubtitlePresets.map((preset) => {
                      const isActive = currentSubtitleSettings.presetId === preset.id;
                      const accent = preset.wordColor || '#6366F1';
                      const animLabel = normalizeSubtitleStyle(preset.animation || preset.style);
                      return (
                        <div
                          key={preset.id}
                          onTouchStartCapture={handleTouchStartCapture}
                          onClick={(e) => {
                            if (isTouchScrollGesture(e)) return;
                            handleSelectSubtitlePreset(preset);
                          }}
                          style={{
                            background: isActive ? `${accent}15` : 'var(--bg-input)',
                            border: `1.5px solid ${isActive ? accent : 'var(--border-subtle)'}`,
                            borderRadius: '12px', padding: '10px', cursor: 'pointer',
                            display: 'flex', flexDirection: 'column', gap: '6px',
                            boxShadow: isActive ? `0 0 16px ${accent}30` : 'none',
                            transition: 'all 0.15s ease',
                            touchAction: 'manipulation'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                            <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {preset.name}
                            </span>
                            <span style={{
                              fontSize: '8.5px', fontWeight: 800, padding: '2px 5px', borderRadius: '5px',
                              background: `${accent}25`, color: accent, flexShrink: 0, textTransform: 'uppercase'
                            }}>
                              {animLabel}
                            </span>
                          </div>

                          <div style={{
                            background: preset.previewBg || '#09090b', borderRadius: '7px', padding: '7px 8px',
                            textAlign: 'center', border: '1px solid rgba(255,255,255,0.08)'
                          }}>
                            <span style={{
                              fontFamily: `'${preset.fontFamily}', sans-serif`,
                              fontWeight: preset.bold === false ? 600 : 900,
                              fontStyle: preset.italic ? 'italic' : 'normal',
                              fontSize: '11px',
                              color: preset.lineColor || '#FFFFFF',
                              textTransform: preset.transform || (preset.allCaps ? 'uppercase' : 'none'),
                              background: preset.boxColor ? `${preset.boxColor}cc` : 'transparent',
                              padding: preset.boxColor ? '2px 6px' : '0',
                              borderRadius: '4px'
                            }}>
                              THIS{' '}
                              <span style={{
                                color: accent,
                                background: preset.activeWordBackground || 'transparent',
                                padding: preset.activeWordBackground ? '1px 5px' : '0',
                                borderRadius: preset.activeWordBackground ? '4px' : '0'
                              }}>
                                VIRAL
                              </span>
                            </span>
                          </div>

                          <div style={{ fontSize: '9.5px', color: 'var(--text-muted)', lineHeight: 1.3 }}>
                            {preset.description}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Zvid Animation Engine (12 Supported Modes + Slide Direction) */}
                <div style={{
                  background: 'var(--bg-card)', borderRadius: '14px',
                  padding: '14px', border: '1px solid var(--border-subtle)',
                  display: 'flex', flexDirection: 'column', gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      2. Zvid Kinetic Animation Engine (All 12 Modes):
                    </div>
                    <span style={{
                      fontSize: '9.5px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px',
                      background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.28)'
                    }}>
                      100% Supported by Zvid Renderer
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? '115px' : '125px'}, 1fr))`, gap: '6px' }}>
                    {SUBTITLE_ANIMATIONS.map((anim) => {
                      const curAnim = normalizeSubtitleStyle(currentSubtitleSettings.animation || currentSubtitleSettings.style);
                      const isSel = curAnim === anim.id;
                      return (
                        <button
                          key={anim.id}
                          type="button"
                          onClick={() => handleUpdateSubtitleSetting('animation', anim.id)}
                          title={anim.desc}
                          style={{
                            padding: '7px 8px',
                            borderRadius: '8px',
                            border: `1.5px solid ${isSel ? '#f59e0b' : 'var(--border-subtle)'}`,
                            background: isSel ? 'rgba(245,158,11,0.15)' : 'var(--bg-input)',
                            color: isSel ? '#fbbf24' : 'var(--text-secondary)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px'
                          }}
                        >
                          <span style={{ fontSize: '11px', fontWeight: 800 }}>{anim.name}</span>
                          <span style={{ fontSize: '9px', opacity: 0.75 }}>{anim.badge}</span>
                        </button>
                      );
                    })}
                  </div>

                  {normalizeSubtitleStyle(currentSubtitleSettings.animation || currentSubtitleSettings.style) === 'slide' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '4px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)' }}>Slide Direction:</span>
                      {SLIDE_DIRECTIONS.map((dir) => {
                        const isDir = (currentSubtitleSettings.direction || 'up') === dir.id;
                        return (
                          <button
                            key={dir.id}
                            type="button"
                            onClick={() => handleUpdateSubtitleSetting('direction', dir.id)}
                            style={{
                              padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                              background: isDir ? 'rgba(245,158,11,0.22)' : 'var(--bg-input)',
                              border: `1px solid ${isDir ? '#f59e0b' : 'var(--border-subtle)'}`,
                              color: isDir ? '#fbbf24' : 'var(--text-muted)'
                            }}
                          >
                            {dir.icon} {dir.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. Typography, Colors, Active Pill & Container Box */}
                <div style={{
                  background: 'var(--bg-card)', borderRadius: '14px',
                  padding: '14px', border: '1px solid var(--border-subtle)',
                  display: 'flex', flexDirection: 'column', gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      3. Fine-Tune Typography, Pill Highlight & Stroke:
                    </div>
                    <span style={{
                      fontSize: '9.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '99px',
                      background: designLevel === 'pro' ? 'rgba(16,185,129,0.12)' : 'rgba(99,102,241,0.12)',
                      color: designLevel === 'pro' ? '#10b981' : '#818cf8'
                    }}>
                      {designLevel === 'pro'
                        ? 'PRO STUDIO UNLOCKED'
                        : designLevel === 'standard'
                          ? 'STANDARD • Custom Box Pro+'
                          : 'BASIC • Zvid Presets Included'}
                    </span>
                  </div>

                  {/* Font Family, Size, Max Words */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.4fr 1fr 0.8fr', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>Zvid Verified Font Family</label>
                      <select value={currentSubtitleSettings.fontFamily}
                        onChange={(e) => handleUpdateSubtitleSetting('fontFamily', e.target.value)}
                        style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '7px', padding: '6px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}>
                        {SUBTITLE_FONTS.map(f => (
                          <option key={f.id} value={f.family} style={{ background: '#18181b', color: '#fff' }}>{f.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>
                        <span>Font Size</span>
                        <span style={{ color: 'var(--text-primary)', fontWeight: 800 }}>{currentSubtitleSettings.fontSize}px</span>
                      </div>
                      <input type="range" min="48" max="110" step="2"
                        value={currentSubtitleSettings.fontSize}
                        onChange={(e) => handleUpdateSubtitleSetting('fontSize', parseInt(e.target.value))}
                        style={{ width: '100%', accentColor: '#f59e0b', cursor: 'pointer' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>Max Words/Line</label>
                      <select value={currentSubtitleSettings.maxWordsPerLine || 3}
                        onChange={(e) => handleUpdateSubtitleSetting('maxWordsPerLine', parseInt(e.target.value))}
                        style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '7px', padding: '6px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}>
                        {[1, 2, 3, 4, 5, 6].map(n => (
                          <option key={n} value={n} style={{ background: '#18181b', color: '#fff' }}>{n} word{n > 1 ? 's' : ''}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Bold / Italic / Case Transform Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <button type="button"
                      onClick={() => handleUpdateSubtitleSetting('bold', currentSubtitleSettings.bold === false)}
                      style={{
                        padding: '5px 11px', borderRadius: '7px', fontSize: '11px', fontWeight: 900, cursor: 'pointer',
                        background: currentSubtitleSettings.bold !== false ? 'rgba(245,158,11,0.2)' : 'var(--bg-input)',
                        border: `1px solid ${currentSubtitleSettings.bold !== false ? '#f59e0b' : 'var(--border-subtle)'}`,
                        color: currentSubtitleSettings.bold !== false ? '#fbbf24' : 'var(--text-muted)'
                      }}>
                      B Bold
                    </button>
                    <button type="button"
                      onClick={() => handleUpdateSubtitleSetting('italic', !currentSubtitleSettings.italic)}
                      style={{
                        padding: '5px 11px', borderRadius: '7px', fontSize: '11px', fontWeight: 700, fontStyle: 'italic', cursor: 'pointer',
                        background: currentSubtitleSettings.italic ? 'rgba(245,158,11,0.2)' : 'var(--bg-input)',
                        border: `1px solid ${currentSubtitleSettings.italic ? '#f59e0b' : 'var(--border-subtle)'}`,
                        color: currentSubtitleSettings.italic ? '#fbbf24' : 'var(--text-muted)'
                      }}>
                      I Italic
                    </button>
                    {[
                      { id: 'uppercase', label: 'UPPERCASE' },
                      { id: 'capitalize', label: 'Title Case' },
                      { id: 'none', label: 'Natural / Hindi' }
                    ].map(tr => {
                      const curT = currentSubtitleSettings.transform || (currentSubtitleSettings.allCaps ? 'uppercase' : 'none');
                      const isT = curT === tr.id;
                      return (
                        <button key={tr.id} type="button"
                          onClick={() => handleUpdateSubtitleSetting('transform', tr.id)}
                          style={{
                            padding: '5px 10px', borderRadius: '7px', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer',
                            background: isT ? 'rgba(99,102,241,0.2)' : 'var(--bg-input)',
                            border: `1px solid ${isT ? '#6366f1' : 'var(--border-subtle)'}`,
                            color: isT ? '#a5b4fc' : 'var(--text-muted)'
                          }}>
                          {tr.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Color Pickers + Optional Highlight / Box Clear Controls */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: '8px' }}>
                    <ColorPicker label="Active Word Color" value={currentSubtitleSettings.wordColor} onChange={(v) => handleUpdateSubtitleSetting('wordColor', v)} />
                    <ColorPicker label="Line Text Color" value={currentSubtitleSettings.lineColor} onChange={(v) => handleUpdateSubtitleSetting('lineColor', v)} />
                    <ColorPicker label="Stroke Outline" value={currentSubtitleSettings.outlineColor} onChange={(v) => handleUpdateSubtitleSetting('outlineColor', v)} />
                  </div>

                  {/* Optional Active-Word Highlight Pill & Container Box */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px', background: 'var(--bg-input)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-secondary)' }}>Active Word Pill Highlight</span>
                        {currentSubtitleSettings.activeWordBackground && (
                          <button type="button" onClick={() => handleUpdateSubtitleSetting('activeWordBackground', '')}
                            style={{ fontSize: '9.5px', color: '#f87171', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>Clear</button>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="color"
                          value={normalizeHex6(currentSubtitleSettings.activeWordBackground, '#16A34A')}
                          onChange={(e) => handleUpdateSubtitleSetting('activeWordBackground', e.target.value)}
                          style={{ width: 28, height: 24, border: 'none', borderRadius: 5, cursor: 'pointer', background: 'transparent' }} />
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {currentSubtitleSettings.activeWordBackground ? `On (${currentSubtitleSettings.activeWordBackground})` : 'Off (pick color to enable)'}
                        </span>
                      </div>
                      {currentSubtitleSettings.activeWordBackground && (
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: 'var(--text-muted)' }}>
                            <span>Pill Radius</span><span>{currentSubtitleSettings.activeWordRadius ?? 8}px</span>
                          </div>
                          <input type="range" min="0" max="24" step="1"
                            value={currentSubtitleSettings.activeWordRadius ?? 8}
                            onChange={(e) => handleUpdateSubtitleSetting('activeWordRadius', parseInt(e.target.value, 10))}
                            style={{ width: '100%', accentColor: '#10b981' }} />
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-secondary)' }}>Caption Box Background</span>
                        {currentSubtitleSettings.boxColor && (
                          <button type="button" onClick={() => handleUpdateSubtitleSetting('boxColor', '')}
                            style={{ fontSize: '9.5px', color: '#f87171', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>Clear</button>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="color"
                          value={normalizeHex6(currentSubtitleSettings.boxColor, '#000000')}
                          onChange={(e) => handleUpdateSubtitleSetting('boxColor', e.target.value)}
                          style={{ width: 28, height: 24, border: 'none', borderRadius: 5, cursor: 'pointer', background: 'transparent' }} />
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {currentSubtitleSettings.boxColor ? `Opacity ${Math.round((currentSubtitleSettings.backgroundOpacity ?? 0.72) * 100)}%` : 'Transparent'}
                        </span>
                      </div>
                      {currentSubtitleSettings.boxColor && (
                        <input type="range" min="0.1" max="1" step="0.05"
                          value={currentSubtitleSettings.backgroundOpacity ?? 0.72}
                          onChange={(e) => handleUpdateSubtitleSetting('backgroundOpacity', parseFloat(e.target.value))}
                          style={{ width: '100%', accentColor: '#f59e0b' }} />
                      )}
                    </div>
                  </div>

                  {/* Stroke Width */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', marginBottom: '3px' }}>
                      <span>Stroke Thickness</span>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{currentSubtitleSettings.outlineWidth}px</span>
                    </div>
                    <input type="range" min="0" max="20" step="1"
                      value={currentSubtitleSettings.outlineWidth}
                      onChange={(e) => handleUpdateSubtitleSetting('outlineWidth', parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: '#f59e0b', cursor: 'pointer' }} />
                  </div>

                  {/* Word Spacing Between Captions (Solved Zvid Tight Collision) */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)' }}>
                        Space Between Words (Zvid &amp; Simulator)
                      </label>
                      <span style={{ fontSize: '10px', fontWeight: 800, color: '#34d399' }}>
                        {getWordSpacingMeta(currentSubtitleSettings.wordSpacing).label}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '6px' }}>
                      {WORD_SPACING_OPTIONS.map((opt) => {
                        const isWs = normalizeWordSpacing(currentSubtitleSettings.wordSpacing) === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.desc}
                            onClick={() => handleUpdateSubtitleSetting('wordSpacing', opt.id)}
                            style={{
                              padding: '7px 8px', borderRadius: '8px', cursor: 'pointer', textAlign: 'left',
                              background: isWs ? 'rgba(16,185,129,0.16)' : 'var(--bg-input)',
                              border: `1.5px solid ${isWs ? '#10b981' : 'var(--border-subtle)'}`,
                              color: isWs ? '#34d399' : 'var(--text-secondary)',
                              display: 'flex', flexDirection: 'column', gap: '2px'
                            }}
                          >
                            <span style={{ fontSize: '11px', fontWeight: 800 }}>{opt.label}</span>
                            <span style={{ fontSize: '9px', opacity: 0.78 }}>{opt.badge}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 10-Position Zvid Alignment Matrix (9-Grid + Lower-Middle Shorts Safe) */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)' }}>4. Screen Position (Zvid Native · 10 Zones)</label>
                      <span style={{ fontSize: '10px', fontWeight: 800, color: normalizeSubtitlePosition(currentSubtitleSettings.position) === 'lower-middle' ? '#34d399' : '#fbbf24' }}>{normalizeSubtitlePosition(currentSubtitleSettings.position)}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                      {SUBTITLE_POSITIONS.map(pos => {
                        const isPos = normalizeSubtitlePosition(currentSubtitleSettings.position) === pos.value;
                        const isLowerMid = pos.id === 'lower-middle';
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => handleUpdateSubtitleSetting('position', pos.value)}
                            style={{
                              gridColumn: isLowerMid ? '1 / -1' : undefined,
                              padding: isLowerMid ? '8px 10px' : '7px 6px',
                              fontSize: '10px', fontWeight: 700, borderRadius: '7px', cursor: 'pointer',
                              background: isPos
                                ? (isLowerMid ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.22)')
                                : (isLowerMid ? 'rgba(16,185,129,0.06)' : 'var(--bg-input)'),
                              border: `1.5px solid ${isPos ? (isLowerMid ? '#10b981' : '#f59e0b') : (isLowerMid ? 'rgba(16,185,129,0.35)' : 'var(--border-subtle)')}`,
                              color: isPos ? (isLowerMid ? '#34d399' : '#fbbf24') : (isLowerMid ? '#6ee7b7' : 'var(--text-muted)'),
                              display: 'flex', alignItems: 'center', justifyContent: isLowerMid ? 'space-between' : 'center', gap: '4px'
                            }}
                          >
                            <span>{isLowerMid ? 'Lower-Middle Safe Zone (Zack D. Films)' : pos.id.replace('-', ' ')}</span>
                            {isLowerMid
                              ? <span style={{ fontSize: '8.5px', fontWeight: 800, padding: '1px 6px', borderRadius: '99px', background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>SHORTS SAFE</span>
                              : (pos.recommended && <span style={{ fontSize: '8px', color: '#34d399' }}>★</span>)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Render Button & Mobile Preview Toggle */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button type="button" onClick={handleRenderSubtitlePreview}
                    disabled={isSubtitleRendering}
                    style={{
                      background: isSubtitleRendering ? 'rgba(245,158,11,0.15)' : 'linear-gradient(135deg, #f59e0b, #d97706)',
                      padding: '11px 20px', borderRadius: '10px',
                      color: isSubtitleRendering ? '#f59e0b' : '#000',
                      fontSize: '13px', fontWeight: 900, border: 'none',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      gap: '8px', cursor: isSubtitleRendering ? 'not-allowed' : 'pointer',
                      boxShadow: isSubtitleRendering ? 'none' : '0 4px 14px rgba(245,158,11,0.3)',
                      transition: 'all 0.2s ease', marginTop: '4px',
                      touchAction: 'manipulation', minHeight: '44px'
                    }}>
                    {isSubtitleRendering ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} fill="#000" />}
                    <span>{isSubtitleRendering ? 'Rendering Live Subtitle Video...' : 'Render Live Subtitle Video Clip'}</span>
                  </button>

                  {isMobile && (
                    <button
                      type="button"
                      onClick={() => setMobileSubtitleMode('preview')}
                      style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        padding: '10px 16px',
                        color: '#f59e0b',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        touchAction: 'manipulation'
                      }}
                    >
                      <Film size={14} />
                      <span>Switch to Live Canvas Preview →</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Video / Live Preview Column */}
            {(!isMobile || mobileSubtitleMode === 'preview') && (
              <div style={{
                display: 'flex', flexDirection: 'column', gap: '12px',
                position: (!isMobile && !isTablet) ? 'sticky' : 'relative', top: '20px', alignSelf: 'start'
              }}>
                {isMobile && (
                  <button
                    type="button"
                    onClick={() => setMobileSubtitleMode('controls')}
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      padding: '8px 14px',
                      color: 'var(--text-muted)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      touchAction: 'manipulation',
                      alignSelf: 'flex-start'
                    }}
                  >
                    <span>← Back to Style Controls</span>
                  </button>
                )}

                <div style={{
                  background: 'linear-gradient(165deg, rgba(15,23,42,0.92), rgba(5,7,14,0.98))', borderRadius: '18px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
                  overflow: 'hidden', display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center',
                  minHeight: isMobile ? '340px' : '420px', position: 'relative', padding: isMobile ? '14px 10px' : '18px 14px'
                }}>
                  {isSubtitleRendering ? (
                    <div style={{ padding: '40px 20px', textAlign: 'center', color: '#fbbf24' }}>
                      <Loader2 size={34} className="animate-spin" style={{ margin: '0 auto 14px' }} />
                      <div style={{ fontSize: '14px', fontWeight: 800, marginBottom: '4px' }}>
                        {subtitleRenderStatus || 'Rendering with Zvid.io 1080×1920 Engine...'}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Synthesizing voice &amp; burning native Zvid kinetic animations
                      </div>
                    </div>
                  ) : (
                    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <SubtitleLivePreview
                        subtitleSettings={currentSubtitleSettings}
                        text={subtitleCustomText}
                        customFrameWidth={isMobile ? 226 : 272}
                        renderedVideoUrl={renderedSubtitleVideoUrl}
                        onClearRenderedVideo={() => setRenderedSubtitleVideoUrl(null)}
                        onBackdropChange={setSubtitleBackdropBg}
                        presetName={allSubtitlePresets.find(p => p.id === currentSubtitleSettings.presetId)?.name || ''}
                      />
                    </div>
                  )}
                </div>

                {subtitleRenderError && (
                  <div style={{
                    padding: '10px 14px', borderRadius: '10px',
                    background: 'rgba(239,68,68,0.1)', border: '1.5px solid rgba(239,68,68,0.3)',
                    color: '#f87171', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px'
                  }}>
                    <AlertTriangle size={14} />
                    <strong>Render Error:</strong> {subtitleRenderError}
                  </div>
                )}

                {/* Current Settings Summary */}
                <div style={{
                  background: 'var(--bg-card)', borderRadius: '12px',
                  padding: '12px', border: '1px solid var(--border-subtle)',
                  fontSize: '11px', color: 'var(--text-muted)'
                }}>
                  <div style={{ fontWeight: 700, marginBottom: '6px', color: 'var(--text-secondary)' }}>Current Settings:</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px' }}>
                    <span>Font: <strong style={{ color: 'var(--text-primary)' }}>{currentSubtitleSettings.fontFamily}</strong></span>
                    <span>Size: <strong style={{ color: 'var(--text-primary)' }}>{currentSubtitleSettings.fontSize}px</strong></span>
                    <span>Voice: <strong style={{ color: 'var(--text-primary)' }}>{voices.find(v => v.id === subtitleVoiceId)?.name || 'Adam'}</strong></span>
                    <span>Position: <strong style={{ color: 'var(--text-primary)' }}>{currentSubtitleSettings.position}</strong></span>
                    <span>All Caps: <strong style={{ color: 'var(--text-primary)' }}>{currentSubtitleSettings.allCaps ? 'Yes' : 'No'}</strong></span>
                    <span>Words/Line: <strong style={{ color: 'var(--text-primary)' }}>{currentSubtitleSettings.maxWordsPerLine || 3}</strong></span>
                    <span>Word Gap: <strong style={{ color: '#34d399' }}>{getWordSpacingMeta(currentSubtitleSettings.wordSpacing).label}</strong></span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ TAB 3: BACKGROUND MUSIC, BYOM & SHORTS REMIX ═════════════ */}
      {activeTab === 'music' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <style>{`
            @keyframes eqBarBounce { 0%, 100% { height: 28%; } 50% { height: 95%; } }
          `}</style>

          {/* Active Mix & Live Audition Strip */}
          {(() => {
            const activeTrack = musicTracks.find(m => m.id === selectedMusicId) || getMusicTrackById(selectedMusicId, musicTracks);
            const auditionTrack = playingMusicId ? musicTracks.find(m => m.id === playingMusicId) : null;
            const accentCol = activeTrack?.color || '#06b6d4';
            return (
              <div style={{
                background: `linear-gradient(135deg, ${accentCol}18 0%, rgba(15,23,42,0.88) 65%)`,
                border: `1.5px solid ${accentCol}45`,
                borderRadius: '14px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '11px',
                    background: `${accentCol}24`, border: `1px solid ${accentCol}55`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                  }}>
                    {playingMusicId ? (
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '16px' }}>
                        <span style={{ width: '3px', borderRadius: '2px', background: accentCol, animation: 'eqBarBounce 0.6s ease-in-out infinite' }} />
                        <span style={{ width: '3px', borderRadius: '2px', background: '#22d3ee', animation: 'eqBarBounce 0.45s ease-in-out infinite 0.15s' }} />
                        <span style={{ width: '3px', borderRadius: '2px', background: accentCol, animation: 'eqBarBounce 0.7s ease-in-out infinite 0.3s' }} />
                      </div>
                    ) : (
                      <Music size={18} color={accentCol} />
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: accentCol }}>
                      {auditionTrack ? `Now Auditioning: ${auditionTrack.name}` : (currentUploadMode === 'remix_ready' || selectedMusicId === 'none' ? 'Shorts Remix Ready · Voiceover Only' : 'Selected Mix Soundtrack')}
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {activeTrack?.name || 'No Background Music'}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span>{activeTrack?.moodLabel || activeTrack?.genre || 'Royalty-Free'}</span>
                      <span>•</span>
                      <span>Level: <strong style={{ color: '#22d3ee' }}>{Math.round(currentMusicVolume * 100)}%</strong> ({Math.round(currentMusicVolume * duckGain * 100)}% under speech)</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  {playingMusicId && (
                    <button type="button"
                      onClick={() => { if (musicAudioRef.current) musicAudioRef.current.pause(); setPlayingMusicId(null); }}
                      style={{
                        padding: '6px 11px', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.35)',
                        background: 'rgba(239,68,68,0.14)', color: '#fca5a5',
                        fontSize: '11px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px'
                      }}>
                      <Square size={10} fill="currentColor" /> Stop Audio
                    </button>
                  )}
                  <span style={{
                    padding: '4px 9px', borderRadius: '99px', fontSize: '10px', fontWeight: 800,
                    background: 'rgba(16,185,129,0.14)', color: '#34d399', border: '1px solid rgba(16,185,129,0.3)',
                    display: 'inline-flex', alignItems: 'center', gap: '4px'
                  }}>
                    <ShieldCheck size={12} /> 100% Content ID Free
                  </span>
                </div>
              </div>
            );
          })()}
          {/* Row A: Dual Workflow Cards — Upload Mode + Bring Your Own Music */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1fr 1.2fr',
            gap: '12px'
          }}>
            {/* Card 1: Standard Auto-BGM vs YouTube Shorts Remix Ready */}
            <div style={{
              background: 'var(--bg-card)', borderRadius: '14px',
              padding: '14px 16px', border: '1px solid var(--border-subtle)',
              display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Smartphone size={14} color="#f43f5e" />
                  YouTube Upload Audio Mode
                </span>
                <span style={{ fontSize: '9.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '99px', background: 'rgba(244,63,94,0.14)', color: '#fb7185' }}>
                  Optional Mode
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <button type="button" onClick={() => handleToggleUploadMode('standard')}
                  style={{
                    padding: '8px 10px', borderRadius: '9px', cursor: 'pointer', textAlign: 'left',
                    border: `1.5px solid ${currentUploadMode === 'standard' ? '#06b6d4' : 'var(--border-subtle)'}`,
                    background: currentUploadMode === 'standard' ? 'rgba(6,182,212,0.12)' : 'var(--bg-input)'
                  }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: currentUploadMode === 'standard' ? '#22d3ee' : 'var(--text-primary)' }}>
                    Full Auto BGM + Public
                  </div>
                  <div style={{ fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Baked BGM & immediate publish
                  </div>
                </button>
                <button type="button" onClick={() => handleToggleUploadMode('remix_ready')}
                  style={{
                    padding: '8px 10px', borderRadius: '9px', cursor: 'pointer', textAlign: 'left',
                    border: `1.5px solid ${currentUploadMode === 'remix_ready' ? '#f43f5e' : 'var(--border-subtle)'}`,
                    background: currentUploadMode === 'remix_ready' ? 'rgba(244,63,94,0.14)' : 'var(--bg-input)'
                  }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: currentUploadMode === 'remix_ready' ? '#fb7185' : 'var(--text-primary)' }}>
                    Shorts Remix Ready
                  </div>
                  <div style={{ fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Voiceover-only draft for YT Sound
                  </div>
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>Upload Privacy:</span>
                {['public', 'unlisted', 'private'].map(priv => (
                  <button key={priv} type="button"
                    onClick={() => {
                      touchedGroupsRef.current.add('publish');
                      setCurrentPrivacyStatus(priv);
                      if (typeof onPrivacyStatusChange === 'function') onPrivacyStatusChange(priv);
                    }}
                    style={{
                      padding: '3px 9px', borderRadius: '6px', fontSize: '10px', fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize',
                      background: currentPrivacyStatus === priv ? 'rgba(99,102,241,0.22)' : 'var(--bg-input)',
                      border: `1px solid ${currentPrivacyStatus === priv ? '#6366f1' : 'var(--border-subtle)'}`,
                      color: currentPrivacyStatus === priv ? '#a5b4fc' : 'var(--text-muted)'
                    }}>
                    {priv}
                  </button>
                ))}
              </div>
            </div>

            {/* Card 2: Bring Your Own Background Music (BYOM) */}
            <div style={{
              background: 'var(--bg-card)', borderRadius: '14px',
              padding: '14px 16px', border: '1px solid var(--border-subtle)',
              display: 'flex', flexDirection: 'column', gap: '8px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Upload size={14} color="#10b981" />
                  Bring Your Own Music (BYOM)
                </span>
                <span style={{ fontSize: '9.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '99px', background: 'rgba(16,185,129,0.12)', color: '#34d399' }}>
                  {capabilities?.r2Configured ? 'Cloudflare R2 (Up to 30MB)' : 'Direct Storage (Up to 4.2MB)'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.2fr 0.8fr', gap: '8px' }}>
                <input type="text" value={byomTitle} onChange={(e) => setByomTitle(e.target.value)}
                  placeholder="Optional track title (e.g. Dark Lo-Fi Beat)"
                  style={{
                    background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                    borderRadius: '8px', padding: '6px 10px', color: 'var(--text-primary)', fontSize: '11.5px', outline: 'none'
                  }} />
                <select value={byomMood} onChange={(e) => setByomMood(e.target.value)}
                  style={{
                    background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                    borderRadius: '8px', padding: '6px 10px', color: 'var(--text-primary)', fontSize: '11.5px', outline: 'none'
                  }}>
                  <option value="Custom Commercial" style={{ background: '#18181b' }}>Custom Commercial</option>
                  <option value="Epic & Cinematic" style={{ background: '#18181b' }}>Epic & Cinematic</option>
                  <option value="Dark & Mystery" style={{ background: '#18181b' }}>Dark & Mystery</option>
                  <option value="Chill & Lo-Fi" style={{ background: '#18181b' }}>Chill & Lo-Fi</option>
                  <option value="Upbeat Shorts" style={{ background: '#18181b' }}>Upbeat Shorts</option>
                </select>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '10.5px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={byomAttested} onChange={(e) => setByomAttested(e.target.checked)} />
                <span>I confirm I hold commercial usage rights or a CC0 license for this audio.</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <input ref={byomFileInputRef} type="file" accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleByomFileUpload(e.target.files?.[0])} />
                <button type="button"
                  onClick={() => {
                    if (!byomAttested) {
                      setByomError('Check the commercial rights confirmation box above first.');
                      return;
                    }
                    byomFileInputRef.current?.click();
                  }}
                  disabled={byomUploading}
                  style={{
                    padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: byomUploading ? 'not-allowed' : 'pointer',
                    background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff',
                    fontSize: '11.5px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px'
                  }}>
                  {byomUploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  <span>{byomUploading ? 'Uploading & Validating Audio...' : 'Upload Audio Track'}</span>
                </button>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>MP3, WAV, M4A, OGG — auto-loops cleanly in Zvid</span>
              </div>

              {byomError && <div style={{ fontSize: '10.5px', color: '#f87171', fontWeight: 600 }}>⚠️ {byomError}</div>}
              {byomSuccess && <div style={{ fontSize: '10.5px', color: '#34d399', fontWeight: 600 }}>✅ {byomSuccess}</div>}
            </div>
          </div>

          {/* Search, Mood Filter, Volume Controls */}
          <div style={{
            background: 'var(--bg-card)', borderRadius: '14px',
            padding: '14px 18px', border: '1px solid var(--border-subtle)',
            display: 'flex', flexDirection: 'column', gap: '12px'
          }}>
            {/* Search Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 0, display: 'flex', alignItems: 'center' }}>
                <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '12px' }} />
                <input type="text" value={musicSearchQuery}
                  onChange={(e) => setMusicSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearchMusic()}
                  placeholder="Search Openverse CC0, Freesound & Admin Vault (e.g. ambient, epic, dark)..."
                  style={{
                    width: '100%', background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)', borderRadius: '10px',
                    padding: '8px 12px 8px 34px', color: 'var(--text-primary)',
                    fontSize: '12px', outline: 'none'
                  }} />
              </div>
              <button type="button" onClick={handleSearchMusic} disabled={isSearchingMusic}
                style={{
                  background: 'rgba(6,182,212,0.15)', border: '1px solid rgba(6,182,212,0.3)',
                  borderRadius: '8px', padding: '8px 14px', color: '#06b6d4',
                  fontSize: '12px', fontWeight: 700, cursor: isSearchingMusic ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: '4px'
                }}>
                {isSearchingMusic ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                Search
              </button>
              <button type="button" onClick={handleResetMusicLibrary}
                style={{
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  borderRadius: '8px', padding: '8px 10px', color: 'var(--text-muted)',
                  fontSize: '11px', fontWeight: 600, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '4px'
                }}>
                <RefreshCw size={12} /> Reset
              </button>
            </div>

            {/* Mood Filter Chips with Live Counts */}
            <div
              className={isMobile ? 'rail' : undefined}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: isMobile ? 'nowrap' : 'wrap' }}
            >
              {(MUSIC_MOODS || []).map(mood => {
                const count = musicTracks.filter(t => matchesMusicMood(t, mood.id)).length;
                const active = musicMoodFilter === mood.id;
                return (
                  <button key={mood.id} type="button"
                    onClick={() => setMusicMoodFilter(mood.id)}
                    style={{
                      paddingTop: '5px', paddingBottom: '5px', paddingLeft: '10px', paddingRight: '9px',
                      borderRadius: '8px',
                      border: `1px solid ${active ? '#06b6d4' : 'var(--border-subtle)'}`,
                      background: active ? 'rgba(6,182,212,0.15)' : 'var(--bg-input)',
                      color: active ? '#22d3ee' : 'var(--text-muted)',
                      fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: '5px',
                      whiteSpace: 'nowrap',
                      boxShadow: active ? '0 0 12px rgba(6,182,212,0.18)' : 'none',
                      transition: 'all 0.14s ease'
                    }}>
                    <span>{mood.icon}</span>
                    <span>{mood.label}</span>
                    <span style={{
                      fontSize: '9.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '99px',
                      background: active ? 'rgba(34,211,238,0.22)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#67e8f9' : 'var(--text-muted)'
                    }}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Volume + Ducking Responsive Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '12px'
            }}>
              {/* Music Volume Sub-card */}
              <div style={{
                background: 'var(--bg-input)',
                borderRadius: '12px',
                padding: '12px 14px',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Volume2 size={14} color="#06b6d4" />
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>Master Music Volume</span>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#06b6d4', background: 'rgba(6,182,212,0.15)', padding: '2px 7px', borderRadius: '5px' }}>
                    {Math.round(currentMusicVolume * 100)}%
                  </span>
                </div>
                {isMobile ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleMusicVolumeChange(Math.max(0, +(currentMusicVolume - 0.05).toFixed(2)))}
                      style={{
                        width: '38px', height: '38px', borderRadius: '8px',
                        background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)', fontSize: '16px', fontWeight: 800,
                        cursor: 'pointer', touchAction: 'manipulation',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={currentMusicVolume}
                      onChange={(e) => handleMusicVolumeChange(e.target.value)}
                      style={{ flex: 1, accentColor: '#06b6d4', cursor: 'pointer', touchAction: 'pan-y' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleMusicVolumeChange(Math.min(1, +(currentMusicVolume + 0.05).toFixed(2)))}
                      style={{
                        width: '38px', height: '38px', borderRadius: '8px',
                        background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)', fontSize: '16px', fontWeight: 800,
                        cursor: 'pointer', touchAction: 'manipulation',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={currentMusicVolume}
                    onChange={(e) => handleMusicVolumeChange(e.target.value)}
                    style={{ width: '100%', accentColor: '#06b6d4', cursor: 'pointer' }}
                  />
                )}
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {[
                    { l: 'Mute', v: 0 },
                    { l: '10%', v: 0.10 },
                    { l: '20%', v: 0.20 },
                    { l: '35%', v: 0.35 },
                    { l: '50%', v: 0.50 }
                  ].map(p => (
                    <button
                      key={p.l}
                      type="button"
                      onClick={() => handleMusicVolumeChange(p.v)}
                      style={{
                        flex: '1 1 auto',
                        background: Math.abs(currentMusicVolume - p.v) < 0.03 ? 'rgba(6,182,212,0.25)' : 'var(--bg-card)',
                        border: `1px solid ${Math.abs(currentMusicVolume - p.v) < 0.03 ? '#06b6d4' : 'var(--border-subtle)'}`,
                        color: Math.abs(currentMusicVolume - p.v) < 0.03 ? '#06b6d4' : 'var(--text-muted)',
                        borderRadius: '5px', padding: '5px 8px', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer',
                        touchAction: 'manipulation', minHeight: isMobile ? '34px' : 'auto'
                      }}
                    >
                      {p.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto Voice-over Ducking Sub-card */}
              <div style={{
                background: 'var(--bg-input)',
                borderRadius: '12px',
                padding: '12px 14px',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Radio size={14} color="#06b6d4" />
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>Voice Ducking</span>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#06b6d4', background: 'rgba(6,182,212,0.15)', padding: '2px 7px', borderRadius: '5px' }}>
                    -{duckingLevel}dB ({Math.round(currentMusicVolume * duckGain * 100)}% under voice)
                  </span>
                </div>
                {isMobile ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleDuckingChange(Math.max(0, duckingLevel - 2))}
                      style={{
                        width: '38px', height: '38px', borderRadius: '8px',
                        background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)', fontSize: '16px', fontWeight: 800,
                        cursor: 'pointer', touchAction: 'manipulation',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="30"
                      step="2"
                      value={duckingLevel}
                      onChange={(e) => handleDuckingChange(e.target.value)}
                      title={`While a voiceover plays, music drops to ${Math.round(duckGain * 100)}% of its level`}
                      style={{ flex: 1, accentColor: '#06b6d4', cursor: 'pointer', touchAction: 'pan-y' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleDuckingChange(Math.min(30, duckingLevel + 2))}
                      style={{
                        width: '38px', height: '38px', borderRadius: '8px',
                        background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)', fontSize: '16px', fontWeight: 800,
                        cursor: 'pointer', touchAction: 'manipulation',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <input
                    type="range"
                    min="0"
                    max="30"
                    step="2"
                    value={duckingLevel}
                    onChange={(e) => handleDuckingChange(e.target.value)}
                    title={`While a voiceover plays, music drops to ${Math.round(duckGain * 100)}% of its level`}
                    style={{ width: '100%', accentColor: '#06b6d4', cursor: 'pointer' }}
                  />
                )}
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  Automatically softens music track whenever narration plays for studio clarity.
                </span>
                {/* Visual Audio Balance Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--text-muted)' }}>
                    <span>Under-Voice Output</span>
                    <span style={{ color: '#22d3ee', fontWeight: 700 }}>{Math.round(currentMusicVolume * duckGain * 100)}% vs 100% Voice</span>
                  </div>
                  <div style={{ height: '5px', borderRadius: '99px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden', position: 'relative' }}>
                    <div style={{ width: `${Math.min(100, Math.round(currentMusicVolume * 100))}%`, height: '100%', background: 'rgba(6,182,212,0.28)', position: 'absolute', left: 0, top: 0 }} />
                    <div style={{ width: `${Math.min(100, Math.round(currentMusicVolume * duckGain * 100))}%`, height: '100%', background: 'linear-gradient(90deg, #06b6d4, #10b981)', position: 'relative', transition: 'width 0.15s ease' }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Music Track Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(min(${isMobile ? 220 : 280}px, 100%), 1fr))`,
            gap: '10px'
          }}>
            {filteredMusic.map((track) => {
              const isSelected = selectedMusicId === track.id;
              const isPlayingThis = playingMusicId === track.id;

              if (isMobile) {
                return (
                  <div key={track.id}
                    onTouchStartCapture={handleTouchStartCapture}
                    onClick={(e) => {
                      if (isTouchScrollGesture(e)) return;
                      triggerSelectMusic(track.id, track.audioUrl || '');
                    }}
                    style={{
                      background: isSelected
                        ? `linear-gradient(155deg, ${(track.color || '#6366F1')}1a 0%, var(--bg-card-hover) 100%)`
                        : 'var(--bg-card)',
                      border: `1.5px solid ${isSelected ? (track.color || '#6366F1') : 'var(--border-subtle)'}`,
                      borderLeft: `4px solid ${track.color || '#6366F1'}`,
                      borderRadius: '12px', padding: '10px 12px', cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', gap: '6px',
                      boxShadow: isSelected ? `0 4px 16px ${(track.color || '#6366F1')}28` : 'none',
                      transition: 'all 0.15s ease',
                      touchAction: 'manipulation'
                    }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                        <button type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTogglePlayMusic(e, track);
                          }}
                          style={{
                            width: '40px', height: '40px', borderRadius: '10px',
                            background: isPlayingThis ? (track.color || '#6366F1') : 'var(--bg-input)',
                            color: isPlayingThis ? '#fff' : 'var(--text-primary)',
                            border: `1px solid ${isPlayingThis ? (track.color || '#6366F1') : 'var(--border-subtle)'}`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer', transition: 'all 0.15s ease', flexShrink: 0,
                            touchAction: 'manipulation'
                          }}>
                          {track.id === 'none' ? (
                            <Mic2 size={14} />
                          ) : isPlayingThis ? (
                            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '14px' }}>
                              <span style={{ width: '3px', borderRadius: '2px', background: '#fff', animation: 'eqBarBounce 0.6s ease-in-out infinite' }} />
                              <span style={{ width: '3px', borderRadius: '2px', background: '#fff', animation: 'eqBarBounce 0.45s ease-in-out infinite 0.15s' }} />
                              <span style={{ width: '3px', borderRadius: '2px', background: '#fff', animation: 'eqBarBounce 0.7s ease-in-out infinite 0.3s' }} />
                            </div>
                          ) : <Play size={14} fill="currentColor" />}
                        </button>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{
                            fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                          }}>
                            {track.name}
                          </div>
                          <div style={{
                            fontSize: '10.5px', color: 'var(--text-muted)',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                          }}>
                            {track.artist || 'BangAI Vault'} • {track.license || track.genre}
                          </div>
                        </div>
                      </div>

                      {track.source === 'byom' && (
                        <button type="button" onClick={(e) => handleDeleteByomTrack(e, track.id)}
                          title="Delete uploaded track"
                          style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.28)', color: '#f87171', borderRadius: '6px', padding: '4px 6px', cursor: 'pointer' }}>
                          <Trash2 size={11} />
                        </button>
                      )}

                      {/* Explicit Selection Indicator */}
                      <div style={{
                        padding: '3px 8px', borderRadius: '6px',
                        background: isSelected ? (track.color || '#6366F1') : 'var(--bg-input)',
                        color: isSelected ? '#fff' : 'var(--text-muted)',
                        border: `1px solid ${isSelected ? (track.color || '#6366F1') : 'var(--border-subtle)'}`,
                        fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '3px',
                        flexShrink: 0
                      }}>
                        {isSelected ? <><Check size={11} strokeWidth={3} /> Active</> : 'Select'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-muted)', paddingTop: '2px' }}>
                      <span>{track.moodLabel || track.mood}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span>{track.tempo || track.bpm || 'Studio'}</span>
                        <span>•</span>
                        <span>{track.duration || 'Custom'}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              {/* Desktop View Polished Music Cards */}
              return (
                <div key={track.id}
                  onClick={() => triggerSelectMusic(track.id, track.audioUrl || '')}
                  style={{
                    background: isSelected
                      ? `linear-gradient(155deg, ${(track.color || '#6366F1')}1a 0%, var(--bg-card-hover) 100%)`
                      : 'var(--bg-card)',
                    border: `1.5px solid ${isSelected ? (track.color || '#6366F1') : 'var(--border-subtle)'}`,
                    borderLeft: `4px solid ${track.color || '#6366F1'}`,
                    borderRadius: '14px', padding: '13px', cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', gap: '9px',
                    boxShadow: isSelected ? `0 8px 24px ${(track.color || '#6366F1')}24` : 'none',
                    transition: 'all 0.18s ease'
                  }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                      <button type="button" onClick={(e) => handleTogglePlayMusic(e, track)}
                        title={track.id === 'none' ? 'Select voiceover only' : (isPlayingThis ? 'Stop preview' : 'Play preview')}
                        style={{
                          width: '38px', height: '38px', borderRadius: '11px', flexShrink: 0,
                          background: isPlayingThis ? (track.color || '#6366F1') : 'var(--bg-input)',
                          color: isPlayingThis ? '#fff' : 'var(--text-primary)',
                          border: `1px solid ${isPlayingThis ? (track.color || '#6366F1') : 'var(--border-subtle)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer', transition: 'all 0.15s ease',
                          boxShadow: isPlayingThis ? `0 0 14px ${(track.color || '#6366F1')}66` : 'none'
                        }}>
                        {track.id === 'none' ? (
                          <Mic2 size={15} />
                        ) : isPlayingThis ? (
                          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '14px' }}>
                            <span style={{ width: '3px', borderRadius: '2px', background: '#fff', animation: 'eqBarBounce 0.6s ease-in-out infinite' }} />
                            <span style={{ width: '3px', borderRadius: '2px', background: '#fff', animation: 'eqBarBounce 0.45s ease-in-out infinite 0.15s' }} />
                            <span style={{ width: '3px', borderRadius: '2px', background: '#fff', animation: 'eqBarBounce 0.7s ease-in-out infinite 0.3s' }} />
                          </div>
                        ) : (
                          <Play size={14} fill="currentColor" />
                        )}
                      </button>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {track.name}
                        </div>
                        <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', marginTop: '2px' }}>
                          <span>{track.artist || 'BangAI Vault'}</span>
                          <span style={{
                            padding: '1px 6px', borderRadius: '99px', fontSize: '9px', fontWeight: 800,
                            background: track.source === 'byom' ? 'rgba(99,102,241,0.16)' : 'rgba(16,185,129,0.14)',
                            color: track.source === 'byom' ? '#a5b4fc' : '#34d399'
                          }}>
                            {track.source === 'byom' ? 'BYOM' : track.source === 'openverse_cc0' ? 'Openverse CC0' : track.source === 'admin_vault' ? 'Admin Vault' : track.id === 'none' ? 'Remix Ready' : 'Royalty-Free'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {track.source === 'byom' && (
                        <button type="button" onClick={(e) => handleDeleteByomTrack(e, track.id)}
                          title="Delete uploaded track"
                          style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.28)', color: '#f87171', borderRadius: '6px', padding: '4px 6px', cursor: 'pointer' }}>
                          <Trash2 size={12} />
                        </button>
                      )}
                      {isSelected ? (
                        <div style={{
                          padding: '3px 8px', borderRadius: '99px',
                          background: track.color || '#6366F1', color: '#fff',
                          fontSize: '9.5px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '3px'
                        }}>
                          <Check size={10} strokeWidth={3} /> Selected
                        </div>
                      ) : (
                        <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Use</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    <span>{track.moodLabel || track.mood}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ padding: '1px 6px', borderRadius: '5px', background: 'rgba(255,255,255,0.05)', fontSize: '9.5px', fontWeight: 700 }}>{track.tempo || track.bpm || 'Studio'}</span>
                      <span style={{ padding: '1px 6px', borderRadius: '5px', background: 'rgba(255,255,255,0.05)', fontSize: '9.5px', fontWeight: 700 }}>{track.duration || 'Custom'}</span>
                    </div>
                  </div>

                  {/* Tags */}
                  {track.tags && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                      {track.tags.slice(0, 4).map((tag, idx) => (
                        <span key={idx} style={{
                          fontSize: '9px', fontWeight: 700, padding: '2px 5px',
                          borderRadius: '4px', background: 'var(--bg-input)',
                          color: 'var(--text-muted)', border: '1px solid var(--border-subtle)'
                        }}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {filteredMusic.length === 0 && (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Music size={32} style={{ margin: '0 auto 10px', opacity: 0.3 }} />
              <div style={{ fontSize: '14px', fontWeight: 600 }}>No tracks match this mood</div>
              <div style={{ fontSize: '12px', marginTop: '4px' }}>Try another mood filter or search</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Color Picker Helper Component
function ColorPicker({ label, value, onChange }) {
  return (
    <div style={{ minWidth: '85px', flex: '1 1 85px' }}>
      <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '3px', fontWeight: 600 }}>{label}</label>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '6px',
        background: 'var(--bg-card)', padding: '3px 6px', borderRadius: '6px',
        border: '1px solid var(--border-subtle)'
      }}>
        <input type="color" value={value || '#FFFFFF'}
          onChange={(e) => onChange(e.target.value)}
          style={{
            width: '22px', height: '20px',
            border: 'none', borderRadius: '4px', background: 'transparent',
            cursor: 'pointer', padding: 0
          }} />
        <span style={{ fontSize: '10.5px', color: 'var(--text-primary)', fontFamily: 'monospace', fontWeight: 600 }}>{value || '#FFFFFF'}</span>
      </div>
    </div>
  );
}
