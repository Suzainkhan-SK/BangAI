import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  CheckCircle2, 
  XCircle, 
  Sparkles, 
  Flame, 
  Layers, 
  Volume2, 
  Clock, 
  FileText, 
  Check, 
  ArrowRight,
  Loader2,
  Film,
  Wand2,
  ChevronDown,
  ChevronUp,
  Zap,
  Tag,
  AlertTriangle,
  RefreshCw,
  Sliders,
  CheckSquare,
  Square,
  Mic2,
  Type,
  Music,
  Play,
  Pause,
  RotateCcw,
  FastForward,
  Rewind,
  Palette,
  Timer,
  ExternalLink,
  Radio,
  SlidersHorizontal,
  Info
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import VoiceSpeedControl from '../Studio/VoiceSpeedControl';
import VoiceEngineControls from '../Studio/VoiceEngineControls';
import {
  VOICES,
  DEFAULT_VOICE_MODEL,
  resolveVoiceModelClient,
  JSON2VIDEO_VOICES, 
  VOICE_PROVIDERS, 
  VOICE_CATEGORIES, 
  VOICE_LANGUAGES, 
  VOICE_ACCENTS, 
  filterVoices,
  getAllVoices, 
  getVoiceById
} from '../../data/voices';
import { useVoiceCatalog } from '../../hooks/useVoiceCatalog';
import { useDesignStudioCatalog } from '../../hooks/useDesignStudioCatalog';
import { SUBTITLE_STYLES, SUBTITLE_FONTS, SUBTITLE_POSITIONS, SUBTITLE_ANIMATIONS, SLIDE_DIRECTIONS, resolveSubtitleConfig } from '../../data/subtitleStyles';
import SubtitleLivePreview from '../Studio/SubtitleLivePreview';
import { MUSIC_TRACKS, MUSIC_MOODS, DEFAULT_MUSIC_ID, resolveMusicId, getMusicTrackById, PLAYABLE_TRACK_COUNT } from '../../data/musicTracks';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import {
  ensureCamelCaseSubtitles,
  normalizeSubtitleStyle,
  normalizeSubtitlePosition,
  normalizeHex6,
  WORD_SPACING_OPTIONS,
  normalizeWordSpacing
} from '../../lib/json2videoSubtitles';
import { synthesizeVoicePreview, fetchVoiceSampleAudio, createPrimedAudio, playPrimedAudio } from '../../lib/voicePreview';
import { getAuthToken } from '../../utils/authClient';

// Canonical Preset Definitions for Story Brief (Stage 1)
const STORY_PRESETS = [
  {
    id: 'title_only',
    label: 'Refine Title Only',
    mode: 'title_only',
    icon: '🔥',
    canonicalPrompt: 'Refine only the suggestedTitle of the story brief. Do not change viralHook or storyBrief.'
  },
  {
    id: 'hook_only',
    label: 'Refine Hook Only',
    mode: 'hook_only',
    icon: '⚡',
    canonicalPrompt: 'Refine only the viralHook (3-second hook) for maximum curiosity and retention. Do not change suggestedTitle or storyBrief.'
  },
  {
    id: 'brief_only',
    label: 'Refine Story Brief Only',
    mode: 'brief_only',
    icon: '📝',
    canonicalPrompt: 'Refine only the 5-act narrative storyBrief. Maintain the suggestedTitle and viralHook.'
  },
  {
    id: 'emotional',
    label: 'Make It More Emotional',
    mode: 'tone_shift',
    icon: '❤️',
    canonicalPrompt: 'Adjust the tone of the story brief to be deeply emotional, heartfelt, and resonant.'
  },
  {
    id: 'dramatic',
    label: 'Make It More Dramatic',
    mode: 'tone_shift',
    icon: '🎭',
    canonicalPrompt: 'Inject high tension, intense drama, and suspense throughout the story brief.'
  },
  {
    id: 'funnier',
    label: 'Make It Funnier',
    mode: 'tone_shift',
    icon: '😂',
    canonicalPrompt: 'Adjust the tone of the story brief to be witty, entertaining, comedic, and humorous.'
  },
  {
    id: 'simplify_lang',
    label: 'Simplify The Language',
    mode: 'language_shift',
    icon: '🗣️',
    canonicalPrompt: 'Simplify the vocabulary and language structure of the story brief so it is easy to understand for everyone.'
  },
  {
    id: 'full_story',
    label: 'Full Refine',
    mode: 'full',
    icon: '✨',
    canonicalPrompt: 'Perform a complete creative polish across title, 3-second hook, and 5-act narrative brief for peak viral retention.'
  }
];

// Canonical Preset Definitions for Screenplay (Stage 2 - 5 Scenes)
const SCREENPLAY_PRESETS = [
  {
    id: 'voiceover_only',
    label: 'Refine Voiceover Text Only',
    mode: 'voiceover_only',
    icon: '🎙️',
    canonicalPrompt: 'Refine only the voiceoverText of all 5 scenes. Do not change any videoPrompt.'
  },
  {
    id: 'visuals_only',
    label: 'Refine Visual Prompts Only',
    mode: 'visuals_only',
    icon: '🎨',
    canonicalPrompt: 'Refine only the videoPrompt visual prompts for all 5 scenes. Do not change the voiceoverText.'
  },
  {
    id: 'length_fix',
    label: 'Fix Voiceover Length Only',
    mode: 'length_fix',
    icon: '📏',
    canonicalPrompt: 'Strictly adjust the voiceoverText length across all 5 scenes to hit exactly 260 to 270 characters per scene across all scenes.'
  },
  {
    id: 'cinematic_visuals',
    label: 'More Cinematic Visuals',
    mode: 'visual_polish',
    icon: '🎬',
    canonicalPrompt: 'Enhance the visualPrompts with 4K cinematic lighting, volumetric smoke, photorealistic camera angles, and dramatic color grading.'
  },
  {
    id: 'punchier_pace',
    label: 'Punchier Voiceover Pacing',
    mode: 'pace_boost',
    icon: '⚡',
    canonicalPrompt: 'Make the voiceover text faster, punchier, and full of high-energy pattern interrupts.'
  },
  {
    id: 'full_scenes',
    label: 'Full Polish (All 5 Scenes)',
    mode: 'full_screenplay',
    icon: '✨',
    canonicalPrompt: 'Perform a comprehensive polish of all 5 scenes: calibrated voiceover text (strictly 260-270 characters per scene) and ultra-detailed cinematic visual prompts.'
  }
];

const DURATION_OPTIONS = [
  { value: 5,  label: '5s' },
  { value: 10, label: '10s' },
  { value: 15, label: '15s (Scene Target)' },
  { value: 20, label: '20s' },
  { value: 30, label: '30s' }
];

export default function StoryApprovalCard({ 
  story, 
  scenes, 
  threadLanguage = 'English', 
  initialVoiceId = 'adam',
  initialVoiceModel = DEFAULT_VOICE_MODEL,
  initialEnableAudioTags = true,
  initialVoiceSpeed = 1.10,
  initialSubtitleSettings = null,
  initialMusicId = DEFAULT_MUSIC_ID,
  initialMusicVolume = 0.08,
  initialVoiceVolume = 1.0,
  initialPrivacyStatus = 'public',
  onApprove, 
  onReject, 
  onRefine,
  onVoiceChange,
  isSubmitting = false 
}) {
  // Inline styles beat CSS classes here, so layout switching happens in JS.
  const { isMobile, isTablet } = useBreakpoint();
  const { allMusicTracks, allSubtitlePresets } = useDesignStudioCatalog();
  const [approvedState, setApprovedState] = useState(null);
  const [showAllScenes, setShowAllScenes] = useState(true);
  const [isRefineOpen, setIsRefineOpen] = useState(false);
  const [refineText, setRefineText] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState(null);
  const [selectedScenes, setSelectedScenes] = useState([]); // [1, 2, 3, 4, 5] for scene-specific
  const [isRefining, setIsRefining] = useState(false);

  // Read Aloud / Pitch Audition State (Stage 1 Story Brief)
  const [isPitchPlaying, setIsPitchPlaying] = useState(false);
  const [isGeneratingPitch, setIsGeneratingPitch] = useState(false);

  // ─── AUDIOVISUAL CUSTOMIZATION STATE ─────────────────────────────
  const [liveVoices, setLiveVoices] = useState(getAllVoices);

  // 1. Voice ID
  const seedVoiceId = () => {
    return story?.finalSettings?.voiceId || story?.voiceId || initialVoiceId || 'adam';
  };
  const [selectedVoiceId, setSelectedVoiceId] = useState(seedVoiceId);
  const voiceTouchedRef = useRef(false);
  useEffect(() => {
    if (voiceTouchedRef.current) return;
    const next = seedVoiceId();
    if (next !== selectedVoiceId) setSelectedVoiceId(next);
  }, [story?.finalSettings?.voiceId, story?.voiceId, initialVoiceId]);

  // 2. Voice Speed
  const seedSpeed = () => {
    const raw = Number(
      story?.finalSettings?.voiceSpeed ?? story?.voiceSpeed ?? initialVoiceSpeed
    );
    return Number.isFinite(raw) && raw > 0 ? Math.max(0.5, Math.min(4, raw)) : 1.10;
  };
  const [voiceSpeed, setVoiceSpeed] = useState(seedSpeed);
  const speedTouchedRef = useRef(false);
  useEffect(() => {
    if (speedTouchedRef.current) return;
    const next = seedSpeed();
    if (next !== voiceSpeed) setVoiceSpeed(next);
  }, [story?.finalSettings?.voiceSpeed, story?.voiceSpeed, initialVoiceSpeed]);

  // 2b. Voice Engine Model & Expressive Audio Tags
  const seedVoiceModel = () => resolveVoiceModelClient(
    story?.finalSettings?.voiceModel || story?.voiceModel || initialVoiceModel || DEFAULT_VOICE_MODEL,
    'elevenlabs'
  );
  const [voiceModel, setVoiceModel] = useState(seedVoiceModel);
  const voiceModelTouchedRef = useRef(false);
  useEffect(() => {
    if (voiceModelTouchedRef.current) return;
    const next = seedVoiceModel();
    if (next !== voiceModel) setVoiceModel(next);
  }, [story?.finalSettings?.voiceModel, story?.voiceModel, initialVoiceModel]);

  const seedAudioTags = () => {
    const raw = story?.finalSettings?.enableAudioTags ?? story?.enableAudioTags ?? initialEnableAudioTags;
    return raw !== false && raw !== 'false';
  };
  const [enableAudioTags, setEnableAudioTags] = useState(seedAudioTags);
  const audioTagsTouchedRef = useRef(false);
  useEffect(() => {
    if (audioTagsTouchedRef.current) return;
    const next = seedAudioTags();
    if (next !== enableAudioTags) setEnableAudioTags(next);
  }, [story?.finalSettings?.enableAudioTags, story?.enableAudioTags, initialEnableAudioTags]);

  const [voiceProviderFilter, setVoiceProviderFilter] = useState('all');
  const [voiceCategoryFilter, setVoiceCategoryFilter] = useState('all');
  const [voiceLanguageFilter, setVoiceLanguageFilter] = useState('all');
  const [voiceGenderFilter, setVoiceGenderFilter] = useState('all');
  const [voiceSearchQuery, setVoiceSearchQuery] = useState('');
  const [visibleVoiceCount, setVisibleVoiceCount] = useState(30);

  const { ready } = useVoiceCatalog();
  useEffect(() => {
    if (ready) {
      setLiveVoices(getAllVoices());
    }
  }, [ready]);

  // 3. Subtitle Settings
  const seedSubtitleSettings = () => {
    const raw = story?.finalSettings?.subtitleSettings || story?.subtitleSettings || initialSubtitleSettings;
    return ensureCamelCaseSubtitles(raw) || {
      presetId: 'mrbeast-viral',
      animation: 'pop',
      style: 'pop',
      fontFamily: 'Poppins',
      fontSize: 78,
      wordColor: '#FFE600',
      lineColor: '#FFFFFF',
      outlineColor: '#000000',
      outlineWidth: 10,
      shadowColor: '#000000',
      shadowOffset: 0,
      boxColor: '',
      position: 'bottom-center',
      allCaps: true,
      maxWordsPerLine: 3,
      wordSpacing: 'normal'
    };
  };
  const [selectedSubtitleSettings, setSelectedSubtitleSettings] = useState(seedSubtitleSettings);
  const [subtitleBackdropBg, setSubtitleBackdropBg] = useState('#0F172A');
  const subtitleTouchedRef = useRef(false);
  useEffect(() => {
    if (subtitleTouchedRef.current) return;
    const next = seedSubtitleSettings();
    if (next !== selectedSubtitleSettings) setSelectedSubtitleSettings(next);
  }, [story?.finalSettings?.subtitleSettings, story?.subtitleSettings, initialSubtitleSettings]);

  // 4. Music ID
  const seedMusicId = () => {
    return resolveMusicId(story?.finalSettings?.musicId || story?.musicId || initialMusicId);
  };
  const [selectedMusicId, setSelectedMusicId] = useState(seedMusicId);
  const musicTouchedRef = useRef(false);
  useEffect(() => {
    if (musicTouchedRef.current) return;
    const next = seedMusicId();
    if (next !== selectedMusicId) setSelectedMusicId(next);
  }, [story?.finalSettings?.musicId, story?.musicId, initialMusicId]);

  // 5. Music Volume
  const seedMusicVolume = () => {
    const raw = story?.finalSettings?.musicVolume ?? story?.musicVolume ?? initialMusicVolume;
    const v = Number(raw);
    return isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08;
  };
  const [musicVolume, setMusicVolume] = useState(seedMusicVolume);
  const volumeTouchedRef = useRef(false);
  useEffect(() => {
    if (volumeTouchedRef.current) return;
    const next = seedMusicVolume();
    if (next !== musicVolume) setMusicVolume(next);
  }, [story?.finalSettings?.musicVolume, story?.musicVolume, initialMusicVolume]);

  // 5b. Voice Volume
  const seedVoiceVolume = () => {
    const raw = story?.finalSettings?.voiceVolume ?? story?.voiceVolume ?? initialVoiceVolume;
    const v = Number(raw);
    return isFinite(v) ? Math.max(0, Math.min(2.0, v)) : 1.0;
  };
  const [voiceVolume, setVoiceVolume] = useState(seedVoiceVolume);
  const voiceVolumeTouchedRef = useRef(false);
  useEffect(() => {
    if (voiceVolumeTouchedRef.current) return;
    const next = seedVoiceVolume();
    if (next !== voiceVolume) setVoiceVolume(next);
  }, [story?.finalSettings?.voiceVolume, story?.voiceVolume, initialVoiceVolume]);

  const [privacyStatus, setPrivacyStatus] = useState(() => story?.finalSettings?.privacyStatus || story?.privacyStatus || initialPrivacyStatus || 'public');
  const [duckingLevel, setDuckingLevel] = useState(18);
  const [musicMoodFilter, setMusicMoodFilter] = useState('all');

  const [activeMediaTab, setActiveMediaTab] = useState('voice'); // 'voice' | 'subtitles' | 'music'
  const [isMediaStudioOpen, setIsMediaStudioOpen] = useState(false);

  // Audio Playback states for Voice Previews
  const [playingVoiceSampleId, setPlayingVoiceSampleId] = useState(null);
  const [loadingVoiceSampleId, setLoadingVoiceSampleId] = useState(null);
  const [playingMusicId, setPlayingMusicId] = useState(null);

  // ─── 5-SCENE ADVANCED VOICE AUDITION & PLAYER STATE ──────────────
  const [sceneAudioMap, setSceneAudioMap] = useState({}); // { [cacheKey]: base64Audio }
  const [activePlayingIndex, setActivePlayingIndex] = useState(null); // null | 0..4 | 'all'
  const [isAudioPaused, setIsAudioPaused] = useState(false);
  const [generatingSceneIndex, setGeneratingSceneIndex] = useState(null);
  const [sceneCurrentTime, setSceneCurrentTime] = useState({}); // { [sceneIdx]: number }
  const [sceneDuration, setSceneDuration] = useState({}); // { [sceneIdx]: number }
  const [sceneTargetDuration, setSceneTargetDuration] = useState({ 0: 15, 1: 15, 2: 15, 3: 15, 4: 15 });
  const [masterTargetDuration, setMasterTargetDuration] = useState(75);

  // Master Audition State
  const [isPlayingAllScenes, setIsPlayingAllScenes] = useState(false);
  const [allScenesProgress, setAllScenesProgress] = useState(0);
  const [masterCurrentTime, setMasterCurrentTime] = useState(0);
  const [masterTotalDuration, setMasterTotalDuration] = useState(75);

  // Subtitle real preview states
  const [isSubtitleRendering, setIsSubtitleRendering] = useState(false);
  const [subtitlePreviewVideoUrl, setSubtitlePreviewVideoUrl] = useState(null);
  const [subtitlePreviewError, setSubtitlePreviewError] = useState(null);
  const [activeSubtitleWordIndex, setActiveSubtitleWordIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveSubtitleWordIndex(prev => (prev + 1) % 7);
    }, 450);
    return () => clearInterval(interval);
  }, []);

  const audioPlayerRef = useRef(null);
  const musicPlayerRef = useRef(null);
  const pitchPlaybackRunIdRef = useRef(0);

  useEffect(() => {
    setIsRefining(false);
  }, [story?.errorMessage, story?.storyBrief, story?.suggestedTitle, story?.scenes, isSubmitting]);

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      pitchPlaybackRunIdRef.current++;
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
      if (musicPlayerRef.current) musicPlayerRef.current.pause();
    };
  }, []);

  // Fetch live voices from ElevenLabs on mount
  useEffect(() => {
    fetch('/.netlify/functions/list-voices')
      .then(res => res.json())
      .then(data => {
        if (data.voices && Array.isArray(data.voices) && data.voices.length > 0) {
          const merged = data.voices.map(apiV => {
            const matchedStatic = VOICES.find(sv => 
              sv.elevenLabsId === apiV.voice_id || 
              sv.name.toLowerCase() === apiV.name.toLowerCase()
            );
            return {
              id: matchedStatic?.id || apiV.name.toLowerCase().replace(/[^a-z0-9]/g, '_'),
              name: apiV.name,
              elevenLabsId: apiV.voice_id,
              gender: matchedStatic?.gender || apiV.gender || 'Unknown',
              accent: matchedStatic?.accent || 'american',
              flag: matchedStatic?.flag || apiV.accent || '🌍',
              age: matchedStatic?.age || 'Middle-Aged',
              category: matchedStatic?.category || 'conversational',
              badge: matchedStatic?.badge || '',
              tag: matchedStatic?.tag || apiV.category || 'AI Voice',
              tone: matchedStatic?.tone || apiV.description || 'Clear & Expressive',
              previewUrl: apiV.preview_url || matchedStatic?.previewUrl || null,
              sampleText: matchedStatic?.sampleText || 'Experience the future of viral AI short-form content creation.',
              color: matchedStatic?.color || '#6366f1',
              bestFor: matchedStatic?.bestFor || ['Shorts', 'Reels', 'Storytelling']
            };
          });
          VOICES.forEach(sv => {
            if (!merged.find(m => m.elevenLabsId === sv.elevenLabsId && m.id === sv.id)) {
              merged.push(sv);
            }
          });
          setLiveVoices(merged);
        }
      })
      .catch(() => {});
  }, []);

  // Filtered voice catalog for Story Approval Card
  const filteredApprovalVoices = useMemo(() => {
    return filterVoices({
      provider: voiceProviderFilter,
      category: voiceCategoryFilter,
      language: voiceLanguageFilter,
      gender: voiceGenderFilter,
      search: voiceSearchQuery,
      limit: 25000
    }).voices || [];
  }, [liveVoices, voiceProviderFilter, voiceCategoryFilter, voiceLanguageFilter, voiceGenderFilter, voiceSearchQuery, ready]);

  useEffect(() => {
    setVisibleVoiceCount(30);
  }, [voiceProviderFilter, voiceCategoryFilter, voiceLanguageFilter, voiceGenderFilter, voiceSearchQuery]);

  // Selected Voice Object (dynamically resolves across Live, Native, and JSON2Video catalog)
  const selectedVoiceObj = useMemo(() => {
    return liveVoices.find(v => v.id === selectedVoiceId || v.elevenLabsId === selectedVoiceId) || 
           getVoiceById(selectedVoiceId) || 
           VOICES.find(v => v.id === selectedVoiceId || v.elevenLabsId === selectedVoiceId) || 
           VOICES[0];
  }, [selectedVoiceId, liveVoices]);

  // Selected Music Track Object (resolves dynamic BYOM, Admin Vault, and CDN tracks)
  const selectedMusicObj = useMemo(() => {
    return allMusicTracks.find(t => t.id === selectedMusicId) || getMusicTrackById(selectedMusicId, allMusicTracks);
  }, [selectedMusicId, allMusicTracks]);

  // Handle immediate voice change with audio reset and Dashboard sync
  const handleSelectVoice = (voice) => {
    pitchPlaybackRunIdRef.current++;
    if (audioPlayerRef.current) audioPlayerRef.current.pause();
    setActivePlayingIndex(null);
    setIsPlayingAllScenes(false);
    setIsPitchPlaying(false);
    setIsGeneratingPitch(false);
    voiceTouchedRef.current = true;
    const targetId = voice.elevenLabsId || voice.id;
    setSelectedVoiceId(targetId);
    if (typeof onVoiceChange === 'function') {
      onVoiceChange(targetId, voice);
    }
  };

  if (!story) return null;

  const displayScenes = (scenes && Array.isArray(scenes) && scenes.length > 0) 
    ? scenes 
    : (story.scenes && Array.isArray(story.scenes) ? story.scenes : null);

  // ── IN-PLACE EDITABLE SCENES STATE ───────────────────────────────
  const [localScenes, setLocalScenes] = useState(() => {
    return Array.isArray(displayScenes) ? displayScenes.map(s => ({ ...s })) : [];
  });

  // Sync when displayScenes updates from props or refinement results
  useEffect(() => {
    if (Array.isArray(displayScenes) && displayScenes.length > 0) {
      setLocalScenes(displayScenes.map(s => ({ ...s })));
    }
  }, [displayScenes]);

  const handleVoiceoverTextChange = (idx, newText) => {
    setLocalScenes(prev => {
      const next = [...prev];
      if (next[idx]) {
        next[idx] = {
          ...next[idx],
          voiceoverText: newText,
          voiceoverCharCount: newText.length
        };
      }
      return next;
    });
  };

  const effectiveScenes = localScenes && localScenes.length > 0 ? localScenes : displayScenes;
  const isFinalScenesStage = !!displayScenes;

  // Refinement result metadata
  const changeSummary = story.changeSummary || null;
  const changedFields = Array.isArray(story.changedFields) ? story.changedFields : [];
  const changedScenes = Array.isArray(story.changedScenes) ? story.changedScenes : [];
  const refineFailed = story.refineFailed === true;
  const failReason = story.failReason || null;
  const refineRound = story.refineRound || 1;
  const errorMessage = story.errorMessage || null;

  const isFieldChanged = (fieldName) => {
    return changedFields.includes(fieldName) || 
           (fieldName === 'title' && (changedFields.includes('suggestedTitle') || changedFields.includes('title'))) ||
           (fieldName === 'viralHook' && (changedFields.includes('viralHook') || changedFields.includes('hook'))) ||
           (fieldName === 'storyBrief' && (changedFields.includes('storyBrief') || changedFields.includes('brief')));
  };

  const isSceneChanged = (sceneNum) => {
    if (refineFailed) return false;
    const changedList = Array.isArray(changedScenes) ? changedScenes.map(Number) : [];
    if (changedList.length > 0) {
      return changedList.includes(Number(sceneNum));
    }
    return false;
  };

  const getLanguageBudget = () => {
    return { target: 265, optMin: 260, optMax: 270 };
  };

  const budget = getLanguageBudget(threadLanguage);
  const targetCharBudget = budget.target;

  // Character count color helper calibrated for 260-270 characters per scene
  const getCharCountBadgeStyle = (charCount) => {
    const isCharOpt = charCount >= budget.optMin && charCount <= budget.optMax;
    const accMin = 245;
    const accMax = 285;
    const isCharAcc = charCount >= accMin && charCount <= accMax;

    if (isCharOpt) {
      return {
        color: '#10b981',
        background: 'rgba(16, 185, 129, 0.12)',
        borderColor: 'rgba(16, 185, 129, 0.35)',
        status: `Optimal (${budget.optMin}–${budget.optMax} chars)`
      };
    } else if (isCharAcc) {
      return {
        color: '#f59e0b',
        background: 'rgba(245, 158, 11, 0.12)',
        borderColor: 'rgba(245, 158, 11, 0.35)',
        status: `Acceptable (${accMin}–${accMax} chars)`
      };
    } else {
      return {
        color: '#ef4444',
        background: 'rgba(239, 68, 68, 0.12)',
        borderColor: 'rgba(239, 68, 68, 0.35)',
        status: charCount < budget.optMin ? `Too Short (<${budget.optMin})` : `Too Long (>${budget.optMax})`
      };
    }
  };

  // ── REAL SCRIPT QA — measured from the actual script, not hardcoded ──
  // Every number shown in the header badge is derived from the scenes below.
  const qaScenes = Array.isArray(effectiveScenes) ? effectiveScenes : [];
  const qaCharCounts = qaScenes.map(s => String(s?.voiceoverText || '').length);
  const qaOnLength = qaCharCounts.filter(c => c >= budget.optMin && c <= budget.optMax).length;
  const qaTotalChars = qaCharCounts.reduce((a, b) => a + b, 0);
  const qaRuntime = qaScenes.reduce((sum, s) => sum + (Number(s?.duration) || 15), 0);
  // ~14.5 chars/second of narration at 1.0x, adjusted by the selected pacing.
  const qaSpokenEstimate = qaTotalChars
    ? Math.round((qaTotalChars / 14.5) / (Number(voiceSpeed) || 1))
    : 0;
  const qaScore = Number(story?.criticScore) || null;
  const qaLabel = qaScore
    ? `AI Critic Score ${qaScore}/100`
    : qaScenes.length
      ? `${qaOnLength}/${qaScenes.length} scenes on-length • ~${qaSpokenEstimate}s narration`
      : 'Story brief ready for review';
  const qaTone = qaScore
    ? (qaScore >= 90 ? 'good' : qaScore >= 75 ? 'warn' : 'bad')
    : qaScenes.length
      ? (qaOnLength === qaScenes.length ? 'good' : qaOnLength >= qaScenes.length - 1 ? 'warn' : 'bad')
      : 'neutral';
  const QA_TONES = {
    good:    { color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.32)' },
    warn:    { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.32)' },
    bad:     { color: '#ef4444', bg: 'rgba(239, 68, 68, 0.12)',  border: 'rgba(239, 68, 68, 0.32)' },
    neutral: { color: 'var(--text-secondary)', bg: 'var(--bg-input)', border: 'var(--border-subtle)' },
  };
  const qaStyle = QA_TONES[qaTone];

  // Format seconds to M:SS
  const formatTime = (seconds) => {    if (isNaN(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // ─── AUDIO PLAYBACK HANDLERS ─────────────────────────────────────
  const handlePlayVoiceSample = async (e, voice) => {
    e.stopPropagation();
    if (playingVoiceSampleId === voice.id || loadingVoiceSampleId === voice.id) {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      setPlayingVoiceSampleId(null);
      setLoadingVoiceSampleId(null);
      return;
    }

    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }

    const primed = createPrimedAudio();
    audioPlayerRef.current = primed;
    setLoadingVoiceSampleId(voice.id);

    try {
      const sampleSrc = await fetchVoiceSampleAudio(voice, {
        speed: Number(voiceSpeed) || 1.05,
        voiceModel,
        enableAudioTags
      });
      if (!sampleSrc) throw new Error('Sample audio unavailable');
      setLoadingVoiceSampleId(null);
      setPlayingVoiceSampleId(voice.id);
      playPrimedAudio(primed, sampleSrc, {
        onEnded: () => {
          setPlayingVoiceSampleId(null);
          audioPlayerRef.current = null;
        },
        onError: () => {
          setPlayingVoiceSampleId(null);
          audioPlayerRef.current = null;
        }
      });
    } catch (_) {
      setLoadingVoiceSampleId(null);
      setPlayingVoiceSampleId(null);
      try { primed.pause(); } catch (__) {}
    }
  };

// Splits long narration at natural sentence boundaries (Hindi Purna Viram '।', '.', '!', '?', or newline)
function splitPitchTextIntoChunks(text, maxChars = 480) {
  if (!text || text.length <= maxChars) return [text || ''];
  
  const chunks = [];
  let remaining = text;
  
  while (remaining.length > 0) {
    if (remaining.length <= maxChars) {
      chunks.push(remaining);
      break;
    }
    
    const searchSlice = remaining.substring(0, maxChars);
    let splitIndex = -1;
    
    const boundaries = ['।', '.', '!', '?', '\n'];
    for (const b of boundaries) {
      const idx = searchSlice.lastIndexOf(b);
      if (idx > splitIndex && idx > maxChars * 0.35) {
        splitIndex = idx + 1;
      }
    }
    
    if (splitIndex === -1) {
      const spaceIdx = searchSlice.lastIndexOf(' ');
      if (spaceIdx > maxChars * 0.35) {
        splitIndex = spaceIdx + 1;
      } else {
        splitIndex = maxChars;
      }
    }
    
    chunks.push(remaining.substring(0, splitIndex).trim());
    remaining = remaining.substring(splitIndex).trim();
  }
  
  return chunks.filter(c => c.length > 0);
}

  // ── Stage 1: Read Aloud / AI Voice Pitch Audition ───────────────
  const handleTogglePitchAudio = async () => {
    if (isPitchPlaying && audioPlayerRef.current) {
      pitchPlaybackRunIdRef.current++;
      audioPlayerRef.current.pause();
      setIsPitchPlaying(false);
      setIsGeneratingPitch(false);
      return;
    }
    if (audioPlayerRef.current) audioPlayerRef.current.pause();

    const runId = ++pitchPlaybackRunIdRef.current;

    const pitchText = (
      (story.viralHook || story.hook ? (story.viralHook || story.hook) + '. ' : '') +
      (story.storyBrief || story.brief || story.storySummary || story.corePlot || story.suggestedTitle || story.title || story.topic || '')
    ).trim().substring(0, 3000) || 
    (effectiveScenes?.[0]?.voiceoverText ? String(effectiveScenes[0].voiceoverText).substring(0, 3000) : '') ||
    'Experience the future of viral AI short-form content creation.';

    const chosenVoice = selectedVoiceObj;
    const isJ2V = chosenVoice.source === 'json2video';
    const voiceSpeedNum = (function() { const v = Number(voiceSpeed); return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10; })();

    // Check if full pitch is already in cache
    const fullCacheKey = `pitch_${chosenVoice.elevenLabsId || chosenVoice.id}_${voiceSpeed}_${pitchText.length}_${pitchText.substring(0, 40)}`;
    if (sceneAudioMap[fullCacheKey]) {
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
      const audio = createPrimedAudio();
      audioPlayerRef.current = audio;
      setIsPitchPlaying(true);
      playPrimedAudio(audio, sceneAudioMap[fullCacheKey], {
        volume: voiceVolume,
        onEnded: () => {
          if (pitchPlaybackRunIdRef.current === runId) setIsPitchPlaying(false);
        },
        onError: (e) => {
          console.warn('Cached pitch audio playback error:', e);
          if (pitchPlaybackRunIdRef.current === runId) setIsPitchPlaying(false);
        }
      });
      return;
    }

    // Prime the audio player synchronously during the user click gesture
    const primedAudio = createPrimedAudio();
    audioPlayerRef.current = primedAudio;
    setIsGeneratingPitch(true);

    try {
      // If using JSON2Video and text is longer than 450 chars (exceeds JSON2Video 60s plan limit),
      // chunk into sequential parts to read the entire story pitch without getting stopped!
      if (isJ2V && pitchText.length > 450) {
        const chunks = splitPitchTextIntoChunks(pitchText, 450);
        setIsPitchPlaying(true);

        const chunkPromises = {};
        const getChunkAudio = (idx) => {
          if (idx >= chunks.length) return Promise.resolve(null);
          const chunkText = chunks[idx];
          const chunkKey = `pitch_${chosenVoice.elevenLabsId || chosenVoice.id}_${voiceSpeed}_${chunkText.length}_${chunkText.substring(0, 40)}`;
          if (sceneAudioMap[chunkKey]) return Promise.resolve(sceneAudioMap[chunkKey]);

          if (!chunkPromises[idx]) {
            chunkPromises[idx] = synthesizeVoicePreview({
              voiceId: chosenVoice.provider === 'azure' ? chosenVoice.id : (chosenVoice.elevenLabsId || chosenVoice.id),
              text: chunkText,
              speed: voiceSpeedNum,
              provider: chosenVoice.provider || (chosenVoice.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(chosenVoice.id) ? 'azure' : 'elevenlabs'),
              voiceModel: chosenVoice.provider === 'azure' ? 'azure' : voiceModel,
              enableAudioTags
            }).then(src => {
              if (src) {
                setSceneAudioMap(prev => ({ ...prev, [chunkKey]: src }));
              }
              return src;
            }).catch(err => {
              console.warn(`Chunk ${idx} synthesis error:`, err);
              return null;
            });
          }
          return chunkPromises[idx];
        };

        // Immediately start prefetching chunk 0 and chunk 1
        getChunkAudio(0);
        if (chunks.length > 1) {
          getChunkAudio(1);
        }

        for (let i = 0; i < chunks.length; i++) {
          if (pitchPlaybackRunIdRef.current !== runId) break;

          const chunkKey = `pitch_${chosenVoice.elevenLabsId || chosenVoice.id}_${voiceSpeed}_${chunks[i].length}_${chunks[i].substring(0, 40)}`;
          let chunkSrc = sceneAudioMap[chunkKey];

          if (!chunkSrc) {
            setIsGeneratingPitch(true);
            chunkSrc = await getChunkAudio(i);
            setIsGeneratingPitch(false);
          }

          if (pitchPlaybackRunIdRef.current !== runId) break;

          // Prefetch next chunk in background while current chunk is about to play
          if (i + 1 < chunks.length) {
            getChunkAudio(i + 1);
          }

          if (chunkSrc) {
            await new Promise((resolve) => {
              const onFinish = () => {
                primedAudio.removeEventListener('ended', onFinish);
                primedAudio.removeEventListener('pause', onFinish);
                primedAudio.removeEventListener('error', onFinish);
                resolve();
              };
              primedAudio.addEventListener('ended', onFinish, { once: true });
              primedAudio.addEventListener('pause', onFinish, { once: true });
              primedAudio.addEventListener('error', onFinish, { once: true });

              playPrimedAudio(primedAudio, chunkSrc, {
                volume: voiceVolume,
                onError: () => onFinish()
              });
            });
          }
        }

        if (pitchPlaybackRunIdRef.current === runId) {
          setIsPitchPlaying(false);
          setIsGeneratingPitch(false);
        }
      } else {
        // ElevenLabs Native or single-chunk JSON2Video: synthesize full pitch in one call
        const audioSrc = await synthesizeVoicePreview({
          voiceId: chosenVoice.provider === 'azure' ? chosenVoice.id : (chosenVoice.elevenLabsId || chosenVoice.id),
          text: pitchText,
          speed: voiceSpeedNum,
          provider: chosenVoice.provider || (chosenVoice.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(chosenVoice.id) ? 'azure' : 'elevenlabs')
        });

        if (pitchPlaybackRunIdRef.current !== runId) return;

        if (audioSrc) {
          setSceneAudioMap(prev => ({ ...prev, [fullCacheKey]: audioSrc }));
          setIsPitchPlaying(true);
          playPrimedAudio(primedAudio, audioSrc, {
            volume: voiceVolume,
            onEnded: () => {
              if (pitchPlaybackRunIdRef.current === runId) setIsPitchPlaying(false);
            },
            onError: (e) => {
              console.warn('Pitch audition playback error:', e);
              if (pitchPlaybackRunIdRef.current === runId) setIsPitchPlaying(false);
            }
          });
        } else {
          primedAudio.pause();
          setIsPitchPlaying(false);
        }
      }
    } catch (err) {
      console.warn('Pitch audition error:', err);
      primedAudio.pause();
      if (pitchPlaybackRunIdRef.current === runId) {
        setIsPitchPlaying(false);
      }
    } finally {
      if (pitchPlaybackRunIdRef.current === runId) {
        setIsGeneratingPitch(false);
      }
    }
  };

  // Generate / Play Scene Audio with Scrubber Support
  const handleAuditionScene = async (sceneIndex, sceneText) => {
    const chosenVoice = selectedVoiceObj;
    const cacheKey = `${chosenVoice.elevenLabsId || chosenVoice.id}_${voiceSpeed}_${sceneIndex}_${sceneText}`;

    // If this scene is already playing, toggle pause/play
    if (activePlayingIndex === sceneIndex && audioPlayerRef.current) {
      if (audioPlayerRef.current.paused) {
        audioPlayerRef.current.play().catch(() => {});
        setIsAudioPaused(false);
      } else {
        audioPlayerRef.current.pause();
        setIsAudioPaused(true);
      }
      return;
    }

    // Stop current audio if playing something else
    if (audioPlayerRef.current) audioPlayerRef.current.pause();

    const startAudioPlayback = (audioSrc, existingAudio = null) => {
      const audio = existingAudio || createPrimedAudio();
      audioPlayerRef.current = audio;
      setActivePlayingIndex(sceneIndex);
      setIsAudioPaused(false);

      audio.onloadedmetadata = () => {
        setSceneDuration(prev => ({ ...prev, [sceneIndex]: audio.duration }));
      };

      playPrimedAudio(audio, audioSrc, {
        volume: voiceVolume,
        onTimeUpdate: () => {
          setSceneCurrentTime(prev => ({ ...prev, [sceneIndex]: audio.currentTime }));
        },
        onEnded: () => {
          setActivePlayingIndex(null);
          setIsAudioPaused(false);
          setSceneCurrentTime(prev => ({ ...prev, [sceneIndex]: 0 }));
        },
        onError: (err) => {
          console.warn('Scene playback error:', err);
          setActivePlayingIndex(null);
          setIsAudioPaused(false);
        }
      });
    };

    // Check Cache
    if (sceneAudioMap[cacheKey]) {
      const cached = sceneAudioMap[cacheKey];
      const audioSrc = typeof cached === 'string' && (cached.startsWith('http') || cached.startsWith('data:')) ? cached : `data:audio/mpeg;base64,${cached}`;
      startAudioPlayback(audioSrc, audioPlayerRef.current || createPrimedAudio());
      return;
    }

    // Prime the audio player synchronously during the user click gesture
    const primedAudio = createPrimedAudio();
    audioPlayerRef.current = primedAudio;

    // Synthesize via Dedicated Provider (ElevenLabs Native or JSON2Video Premium with polling)
    setGeneratingSceneIndex(sceneIndex);
    try {
      const voiceSpeedNum = (function() { const v = Number(voiceSpeed); return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10; })();
      const audioSrc = await synthesizeVoicePreview({
        voiceId: chosenVoice.provider === 'azure' ? chosenVoice.id : (chosenVoice.elevenLabsId || chosenVoice.id),
        text: sceneText,
        speed: voiceSpeedNum,
        provider: chosenVoice.provider || (chosenVoice.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(chosenVoice.id) ? 'azure' : 'elevenlabs')
      });

      if (audioSrc) {
        setSceneAudioMap(prev => ({ ...prev, [cacheKey]: audioSrc }));
        startAudioPlayback(audioSrc, primedAudio);
      } else {
        primedAudio.pause();
      }
    } catch (err) {
      console.warn('Scene TTS audition error:', err.message);
      primedAudio.pause();
    } finally {
      setGeneratingSceneIndex(null);
    }
  };

  // Seek / Scrub Audio
  const handleSeekScene = (sceneIndex, newTime) => {
    if (activePlayingIndex === sceneIndex && audioPlayerRef.current) {
      audioPlayerRef.current.currentTime = newTime;
      setSceneCurrentTime(prev => ({ ...prev, [sceneIndex]: newTime }));
    }
  };

  // Skip -5s or +5s
  const handleSkipScene = (sceneIndex, delta) => {
    if (activePlayingIndex === sceneIndex && audioPlayerRef.current) {
      const target = Math.max(0, Math.min(audioPlayerRef.current.duration || 15, audioPlayerRef.current.currentTime + delta));
      audioPlayerRef.current.currentTime = target;
      setSceneCurrentTime(prev => ({ ...prev, [sceneIndex]: target }));
    }
  };

  // Master 5-Scene Sequential Audition
  const handleAuditionAllScenes = async () => {
    const scenesToAudition = effectiveScenes && effectiveScenes.length > 0 ? effectiveScenes : displayScenes;
    if (!scenesToAudition || scenesToAudition.length === 0) return;
    if (isPlayingAllScenes) {
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
      setIsPlayingAllScenes(false);
      setActivePlayingIndex(null);
      return;
    }

    setIsPlayingAllScenes(true);
    const chosenVoice = selectedVoiceObj;
    const masterAudio = createPrimedAudio();
    audioPlayerRef.current = masterAudio;

    for (let i = 0; i < scenesToAudition.length; i++) {
      setAllScenesProgress(i + 1);
      setActivePlayingIndex(i);
      const text = scenesToAudition[i].voiceoverText;
      const cacheKey = `${chosenVoice.elevenLabsId || chosenVoice.id}_${voiceSpeed}_${i}_${text}`;

      let audioSrc = sceneAudioMap[cacheKey];
      if (!audioSrc) {
        setGeneratingSceneIndex(i);
        try {
          const voiceSpeedNum = (function() { const v = Number(voiceSpeed); return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10; })();
          audioSrc = await synthesizeVoicePreview({
            voiceId: chosenVoice.provider === 'azure' ? chosenVoice.id : (chosenVoice.elevenLabsId || chosenVoice.id),
            text: text,
            speed: voiceSpeedNum,
            provider: chosenVoice.provider || (chosenVoice.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(chosenVoice.id) ? 'azure' : 'elevenlabs')
          });
          if (audioSrc) {
            setSceneAudioMap(prev => ({ ...prev, [cacheKey]: audioSrc }));
          }
        } catch (e) {
          console.warn('Error synthesizing scene ' + (i + 1), e);
        } finally {
          setGeneratingSceneIndex(null);
        }
      }

      if (audioSrc) {
        await new Promise((resolve) => {
          playPrimedAudio(masterAudio, audioSrc, {
            volume: voiceVolume,
            onTimeUpdate: () => {
              setSceneCurrentTime(prev => ({ ...prev, [i]: masterAudio.currentTime }));
            },
            onEnded: () => resolve(),
            onError: (e) => {
              console.warn('Playback error for scene ' + (i + 1), e);
              resolve();
            }
          });
        });
      }
    }
    setIsPlayingAllScenes(false);
    setActivePlayingIndex(null);
    setAllScenesProgress(0);
  };

  // Play background music track
  const handlePlayMusic = (e, track) => {
    e.stopPropagation();
    if (playingMusicId === track.id) {
      if (musicPlayerRef.current) {
        musicPlayerRef.current.pause();
        musicPlayerRef.current = null;
      }
      setPlayingMusicId(null);
      return;
    }

    if (musicPlayerRef.current) musicPlayerRef.current.pause();

    // Pure voiceover track (No BGM)
    if (!track.audioUrl && !track.previewUrl) {
      if (musicPlayerRef.current) {
        musicPlayerRef.current.pause();
        musicPlayerRef.current = null;
      }
      setPlayingMusicId(null);
      setSelectedMusicId(track.id);
      return;
    }

    const audioUrl = track.previewUrl || track.audioUrl;
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.volume = (function () {
        const v = Number(musicVolume);
        return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.08;
      })();
      audio.crossOrigin = 'anonymous';
      musicPlayerRef.current = audio;
      setPlayingMusicId(track.id);
      audio.play().catch(() => setPlayingMusicId(null));
      audio.onended = () => setPlayingMusicId(null);
      audio.onerror = () => setPlayingMusicId(null);
    }
  };

  // Linear gain for the current ducking amount: gain = 10^(-dB/20).
  // -18 dB ≈ 12.6% of the un-ducked music amplitude.
  const duckGain = Math.pow(10, -Math.abs(Number(duckingLevel) || 0) / 20);
  const isVoiceAudible = isPlayingAllScenes || activePlayingIndex !== null;

  // Sync background music volume in real-time — and duck it under narration,
  // exactly like the render pipeline does, so the preview matches the export.
  useEffect(() => {
    if (musicPlayerRef.current) {
      const base = Math.max(0, Math.min(1, Number(musicVolume) || 0));
      musicPlayerRef.current.volume = isVoiceAudible ? base * duckGain : base;
    }
  }, [musicVolume, duckGain, isVoiceAudible]);

  // Sync voiceover player volume in real-time when slider moves
  useEffect(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.volume = Math.max(0, Math.min(1, Number(voiceVolume) || 0));
    }
  }, [voiceVolume]);

  // Render Real 1080x1920 Subtitle Clip natively via Zvid.io
  const handleRenderSubtitlePreview = async () => {
    setIsSubtitleRendering(true);
    setSubtitlePreviewError(null);
    setSubtitlePreviewVideoUrl(null);

    const sampleText = effectiveScenes && effectiveScenes[0]?.voiceoverText
      ? effectiveScenes[0].voiceoverText.substring(0, 140)
      : (story.viralHook || 'Watch how these Zvid subtitles boost retention by 300%!');

    const chosenVoice = selectedVoiceObj;
    const isAzureV = chosenVoice?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoice?.id || '');
    const authToken = getAuthToken();

    try {
      const res = await fetch('/.netlify/functions/preview-subtitle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          subtitleSettings: selectedSubtitleSettings,
          text: sampleText,
          voiceId: chosenVoice?.id || 'adam',
          elevenLabsVoiceId: isAzureV ? '' : (chosenVoice?.elevenLabsId || ''),
          voiceModel: isAzureV ? 'azure' : resolveVoiceModelClient(voiceModel, 'elevenlabs'),
          enableAudioTags,
          language: threadLanguage || '',
          voiceSpeed: Number(voiceSpeed) || 1.10,
          backgroundColor: subtitleBackdropBg || '#0F172A'
        })
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || data.error || 'Failed to initiate Zvid subtitle render');
      }

      if (data.videoUrl) {
        setSubtitlePreviewVideoUrl(data.videoUrl);
        return;
      }

      if (data.project) {
        const projectId = data.project;
        const start = Date.now();

        while (Date.now() - start < 150000) {
          await new Promise(r => setTimeout(r, 2200));
          const pollRes = await fetch(`/.netlify/functions/preview-subtitle?project=${encodeURIComponent(projectId)}&engine=zvid`, {
            headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined
          });
          const pollData = await pollRes.json();
          if (pollData.success && pollData.videoUrl) {
            setSubtitlePreviewVideoUrl(pollData.videoUrl);
            return;
          }
          if (pollData.status === 'error' || pollData.success === false) {
            throw new Error(pollData.error || 'Render failed on Zvid engine');
          }
        }
        throw new Error('Zvid subtitle render timed out after 150s. Please retry.');
      }
    } catch (err) {
      setSubtitlePreviewError(err.message || 'Error communicating with Zvid subtitle renderer');
    } finally {
      setIsSubtitleRendering(false);
    }
  };

  // Approve Story / Scenes with Audiovisual Settings
  const handleApprove = () => {
    audioEngine.playSfx('success');
    setApprovedState('approved');
    if (typeof onApprove === 'function') {
      const chosenVoice = selectedVoiceObj;
      const chosenMusic = selectedMusicObj;
      const scenesToForward = effectiveScenes && effectiveScenes.length > 0 ? effectiveScenes : displayScenes;
      const sampleText = scenesToForward && scenesToForward[0]?.voiceoverText ? scenesToForward[0].voiceoverText : (story.viralHook || '');
      const rawSubs = resolveSubtitleConfig(selectedSubtitleSettings, sampleText, threadLanguage);
      const cleanSubs = ensureCamelCaseSubtitles(rawSubs) || rawSubs;
      const isAzureV = chosenVoice?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoice?.id || selectedVoiceId || '');
      onApprove(story.approveUrl, {
        voiceId: selectedVoiceId,
        elevenLabsVoiceId: isAzureV ? '' : (chosenVoice?.elevenLabsId || chosenVoice?.id || selectedVoiceId),
        voiceModel: isAzureV ? 'azure' : resolveVoiceModelClient(voiceModel, 'elevenlabs'),
        enableAudioTags,
        voiceSpeed: (function () { const v = Number(voiceSpeed); return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10; })(),
        voiceVolume: (isFinite(Number(voiceVolume)) ? Math.max(0, Math.min(2.0, Number(voiceVolume))) : 1.0),
        subtitleSettings: cleanSubs,
        musicId: selectedMusicId,
        musicTrackUrl: chosenMusic?.audioUrl || '',
        musicVolume: (chosenMusic?.audioUrl || '') === '' ? 0 : (function () { const v = Number(musicVolume); return isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08; })(),
        privacyStatus: privacyStatus,
        visualStyle: story?.visualStyle || story?.visualStyleId || 'cinematic',
        language: threadLanguage,
        scenes: scenesToForward,
        editedScenes: scenesToForward
      });
    }
  };

  const handleCancel = () => {
    audioEngine.playSfx('click');
    setApprovedState('rejected');
    if (typeof onReject === 'function') {
      onReject(story.cancelUrl);
    }
  };

  const handleRefineSubmit = (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!refineText.trim() && !selectedPresetId) return;

    audioEngine.playSfx('shimmer');
    setIsRefining(true);

    const preset = (isFinalScenesStage ? SCREENPLAY_PRESETS : STORY_PRESETS).find(p => p.id === selectedPresetId);
    let promptToSend = refineText.trim();
    let modeToSend = preset ? preset.mode : (isFinalScenesStage ? 'free_screenplay' : 'free_story');

    if (preset && !promptToSend) {
      promptToSend = preset.canonicalPrompt;
    } else if (preset && promptToSend) {
      promptToSend = `${preset.canonicalPrompt}\nUser custom note: ${promptToSend}`;
    }

    const action = isFinalScenesStage ? 'REFINE_SCENES' : 'REFINE_STORY';

    if (typeof onRefine === 'function') {
      const chosenVoice = selectedVoiceObj;
      const chosenMusic = selectedMusicObj;
      const scenesToForward = effectiveScenes && effectiveScenes.length > 0 ? effectiveScenes : displayScenes;
      const sampleText = scenesToForward && scenesToForward[0]?.voiceoverText ? scenesToForward[0].voiceoverText : (story.viralHook || '');
      const rawSubs = resolveSubtitleConfig(selectedSubtitleSettings, sampleText, threadLanguage);
      const cleanSubs = ensureCamelCaseSubtitles(rawSubs) || rawSubs;

      onRefine({
        actionType: action,
        refinePrompt: promptToSend,
        refineMode: modeToSend,
        refineScenes: selectedScenes,
        refineRound: refineRound,
        approveUrl: story?.approveUrl || story?.resumeUrl,
        customSettings: {
          voiceId: selectedVoiceId,
          elevenLabsVoiceId: chosenVoice?.elevenLabsId || chosenVoice?.id || selectedVoiceId,
          voiceModel: (/^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(selectedVoiceId || '') || chosenVoice?.provider === 'azure') ? 'azure' : resolveVoiceModelClient(voiceModel, 'elevenlabs'),
          enableAudioTags,
          voiceSpeed: (function () { const v = Number(voiceSpeed); return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10; })(),
          voiceVolume: (isFinite(Number(voiceVolume)) ? Math.max(0, Math.min(2.0, Number(voiceVolume))) : 1.0),
          subtitleSettings: cleanSubs,
          musicId: selectedMusicId,
          musicTrackUrl: chosenMusic?.audioUrl || '',
          musicVolume: (chosenMusic?.audioUrl || '') === '' ? 0 : (function () { const v = Number(musicVolume); return isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08; })(),
          privacyStatus: privacyStatus,
          visualStyle: story?.visualStyle || story?.visualStyleId || 'cinematic',
          language: threadLanguage,
          scenes: scenesToForward,
          editedScenes: scenesToForward
        }
      });
    }
  };

  // Helper for duration status badge
  const getSceneDurationBadge = (sceneIdx) => {
    const actual = sceneDuration[sceneIdx];
    const target = sceneTargetDuration[sceneIdx] || 15;
    if (!actual) return null;
    const diff = actual - target;
    if (diff <= 0) {
      return { text: `${actual.toFixed(1)}s / ${target}s (Optimal Pace) ✅`, color: '#10b981' };
    } else if (diff <= 2) {
      return { text: `${actual.toFixed(1)}s / ${target}s (+${diff.toFixed(1)}s Pace) ⚠️`, color: '#f59e0b' };
    } else {
      return { text: `${actual.toFixed(1)}s / ${target}s (+${diff.toFixed(1)}s Over Limit) ❌`, color: '#ef4444' };
    }
  };

  return (
    <div className="saas-card" style={{
      background: 'var(--bg-card)',
      border: '1.5px solid var(--border-medium)',
      borderRadius: isMobile ? '18px' : '24px',
      paddingTop: isMobile ? '16px' : '24px',
      paddingBottom: isMobile ? '16px' : '24px',
      paddingLeft: isMobile ? '14px' : '24px',
      paddingRight: isMobile ? '14px' : '24px',
      boxShadow: 'var(--shadow-card)',
      marginBottom: isMobile ? '18px' : '28px',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {/* ─── 1. TOP HERO HEADER ─────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        borderBottom: '1px solid var(--border-subtle)',
        paddingBottom: '16px',
        marginBottom: '20px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: isFinalScenesStage
              ? 'linear-gradient(135deg, #06b6d4, #3b82f6)'
              : 'linear-gradient(135deg, #6366f1, #ec4899)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 0 16px rgba(99, 102, 241, 0.35)',
            flexShrink: 0
          }}>
            {isFinalScenesStage ? <Film size={20} /> : <Zap size={20} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{
                fontSize: '18px',
                fontWeight: 900,
                color: 'var(--text-primary)',
                letterSpacing: '-0.02em',
                margin: 0
              }}>
                {isFinalScenesStage ? `Stage 2: ${displayScenes?.length || 5}-Scene Screenplay Review` : 'Stage 1: Viral Story Pitch Review'}
              </h2>
              <span className={`badge ${isFinalScenesStage ? 'badge-cyan' : 'badge-brand'}`} style={{ fontSize: '11px', fontWeight: 800 }}>
                {isFinalScenesStage ? `🎬 ${(displayScenes?.length || 5) * 15}s Video Pipeline` : '⚡ 2-Stage Approval'}
              </span>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
              {isFinalScenesStage
                ? `Review ${displayScenes?.length || 5} cinematic scenes, audition voices with scrubber, fine-tune typography & select BGM.`
                : 'Review 3-second hook & story brief before generating screenplay.'}
            </p>
          </div>
        </div>

        {/* Badges / Platform metadata */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '5px',
            background: qaStyle.bg, border: `1px solid ${qaStyle.border}`,
            borderRadius: '99px', padding: '4px 10px', fontSize: '11.5px', fontWeight: 800, color: qaStyle.color
          }}
            title={qaScenes.length
              ? `Measured from this script: ${qaTotalChars} characters across ${qaScenes.length} scenes. Target is ${budget.optMin}–${budget.optMax} characters per scene (${threadLanguage} @ 1.10x).`
              : 'Review the hook and brief, then generate the screenplay.'}
          >
            <Flame size={13} />
            <span>{qaLabel}</span>
          </div>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '5px',
            background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
            borderRadius: '99px', padding: '4px 10px', fontSize: '11.5px', fontWeight: 700, color: 'var(--text-secondary)'
          }}>
            <Clock size={13} />
            <span>{isFinalScenesStage ? `${qaRuntime}s • ${qaScenes.length} Scene${qaScenes.length === 1 ? '' : 's'}` : '5-Act Story Brief'}</span>
          </div>
        </div>
      </div>

      {/* ─── 2. APPLIED AUDIOVISUAL CONFIGURATION PILL ───────────────── */}
      <div style={{
        background: 'var(--bg-input)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '14px',
        padding: '10px 14px',
        marginBottom: '20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <SlidersHorizontal size={13} color="var(--accent-primary)" />
            Applied Studio Settings:
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '12px' }}>
            <button
              type="button"
              onClick={() => { setActiveMediaTab('voice'); setIsMediaStudioOpen(true); }}
              title="Click to change Voice or Speed in Voice Matrix"
              style={{
                background: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent-primary)',
                padding: '4px 10px', borderRadius: '8px', fontWeight: 700, border: '1px solid rgba(99,102,241,0.3)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>🎙️ {selectedVoiceObj?.name} ({selectedVoiceObj?.flag || selectedVoiceObj?.language || 'Universal'})</span>
              <span style={{ fontSize: '10px', background: 'rgba(99,102,241,0.2)', padding: '1px 5px', borderRadius: '4px' }}>{voiceSpeed}x</span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveMediaTab('subtitles'); setIsMediaStudioOpen(true); }}
              title="Click to customize Subtitle Styles & Fonts"
              style={{
                background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b',
                padding: '4px 10px', borderRadius: '8px', fontWeight: 700, border: '1px solid rgba(245,158,11,0.3)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>✨ {SUBTITLE_STYLES.find(s => s.id === selectedSubtitleSettings.presetId)?.name || 'Viral Subs'} ({selectedSubtitleSettings.fontFamily})</span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveMediaTab('music'); setIsMediaStudioOpen(true); }}
              title="Click to change Background Music & Volume"
              style={{
                background: 'rgba(6, 182, 212, 0.12)', color: '#06b6d4',
                padding: '4px 10px', borderRadius: '8px', fontWeight: 700, border: '1px solid rgba(6,182,212,0.3)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>🎵 {selectedMusicObj?.name} ({Math.round(musicVolume * 100)}% vol)</span>
            </button>

            <div
              title={`Visual Style: ${story.visualStyle || story.visualStyleId || 'Cinematic Realistic'}`}
              style={{
                background: 'rgba(139, 92, 246, 0.12)', color: '#a78bfa',
                padding: '4px 10px', borderRadius: '8px', fontWeight: 700, border: '1px solid rgba(139, 92, 246, 0.3)',
                display: 'flex', alignItems: 'center', gap: '4px'
              }}
            >
              <span>🎨 {story.visualStyle || story.visualStyleId || 'Cinematic Realistic'}</span>
            </div>

            <div
              title={`Language: ${threadLanguage || 'English'}`}
              style={{
                background: 'rgba(16, 185, 129, 0.12)', color: '#10b981',
                padding: '4px 10px', borderRadius: '8px', fontWeight: 700, border: '1px solid rgba(16, 185, 129, 0.3)',
                display: 'flex', alignItems: 'center', gap: '4px'
              }}
            >
              <span>🌐 {threadLanguage || 'English'}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '3px', background: 'rgba(255, 255, 255, 0.04)', padding: '2px 4px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, paddingLeft: '4px' }}>YouTube:</span>
              {['public', 'unlisted', 'private'].map(p => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={privacyStatus === p}
                  aria-label={`Set YouTube privacy to ${p}`}
                  onClick={() => setPrivacyStatus(p)}
                  style={{
                    background: privacyStatus === p ? (p === 'public' ? 'rgba(16, 185, 129, 0.2)' : p === 'unlisted' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(139, 92, 246, 0.2)') : 'transparent',
                    color: privacyStatus === p ? (p === 'public' ? '#10b981' : p === 'unlisted' ? '#f59e0b' : '#a78bfa') : 'var(--text-muted)',
                    border: privacyStatus === p ? `1px solid ${p === 'public' ? 'rgba(16, 185, 129, 0.4)' : p === 'unlisted' ? 'rgba(245, 158, 11, 0.4)' : 'rgba(139, 92, 246, 0.4)'}` : '1px solid transparent',
                    padding: '2px 6px',
                    borderRadius: '6px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textTransform: 'capitalize'
                  }}
                >
                  {p === 'public' ? '🌐 Public' : p === 'unlisted' ? '🔗 Unlisted' : '🔒 Private'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsMediaStudioOpen(!isMediaStudioOpen)}
          style={{
            background: isMediaStudioOpen ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-card)',
            border: '1px solid var(--border-medium)',
            borderRadius: '8px',
            padding: '5px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            color: isMediaStudioOpen ? 'var(--accent-primary)' : 'var(--text-primary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            transition: 'all 0.15s ease'
          }}
        >
          <Sliders size={12} />
          <span>{isMediaStudioOpen ? 'Hide Studio Hub' : 'Customize Voice / Subs / BGM'}</span>
          {isMediaStudioOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* Refinement Notice or Applied Summary Banner */}
      {refineFailed && (
        <div style={{
          background: 'rgba(245, 158, 11, 0.12)',
          border: '1.5px solid rgba(245, 158, 11, 0.4)',
          borderRadius: '14px',
          padding: '14px 18px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
          color: '#fbbf24'
        }}>
          <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: 800, marginBottom: '3px' }}>
              ⚠️ Refinement Notice
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {failReason || 'The AI retained the existing scenes to maintain narrative continuity.'}
            </div>
          </div>
        </div>
      )}
      {!refineFailed && changeSummary && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1.5px solid rgba(16, 185, 129, 0.3)',
          borderRadius: '14px',
          padding: '12px 16px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          color: '#34d399'
        }}>
          <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
          <div style={{ fontSize: '12px', lineHeight: 1.4 }}>
            <strong>Refinement Applied (Round {refineRound}):</strong> {changeSummary}
          </div>
        </div>
      )}

      {/* ─── 3. INLINE AUDIOVISUAL STUDIO HUB (Expandable) ──────────── */}
      {isMediaStudioOpen && (
        <div style={{
          background: 'var(--bg-input)',
          border: '1.5px solid var(--border-medium)',
          borderRadius: '16px',
          padding: '16px',
          marginBottom: '24px',
          boxShadow: 'var(--shadow-glow)'
        }}>
          {/* Hub Tabs */}
          <div
            className={isMobile ? 'rail' : undefined}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px', marginBottom: '14px' }}
          >
            <button
              type="button"
              onClick={() => setActiveMediaTab('voice')}
              style={{
                paddingTop: '6px', paddingBottom: '6px', paddingLeft: '14px', paddingRight: '14px',
                borderRadius: '8px',
                border: `1.5px solid ${activeMediaTab === 'voice' ? '#10b981' : 'var(--border-subtle)'}`,
                background: activeMediaTab === 'voice' ? 'rgba(16,185,129,0.15)' : 'var(--bg-card)',
                color: activeMediaTab === 'voice' ? '#10b981' : 'var(--text-muted)',
                fontSize: '12px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
                whiteSpace: 'nowrap'
              }}
            >
              <Mic2 size={13} />
              <span>1. Voice Matrix ({liveVoices.length} Voices)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMediaTab('subtitles')}
              style={{
                paddingTop: '6px', paddingBottom: '6px', paddingLeft: '14px', paddingRight: '14px',
                borderRadius: '8px',
                border: `1.5px solid ${activeMediaTab === 'subtitles' ? '#f59e0b' : 'var(--border-subtle)'}`,
                background: activeMediaTab === 'subtitles' ? 'rgba(245,158,11,0.15)' : 'var(--bg-card)',
                color: activeMediaTab === 'subtitles' ? '#f59e0b' : 'var(--text-muted)',
                fontSize: '12px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
                whiteSpace: 'nowrap'
              }}
            >
              <Type size={13} />
              <span>2. Subtitle Styles</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMediaTab('music')}
              style={{
                paddingTop: '6px', paddingBottom: '6px', paddingLeft: '14px', paddingRight: '14px',
                borderRadius: '8px',
                border: `1px solid ${activeMediaTab === 'music' ? '#06b6d4' : 'var(--border-subtle)'}`,
                background: activeMediaTab === 'music' ? 'rgba(6,182,212,0.15)' : 'var(--bg-card)',
                color: activeMediaTab === 'music' ? '#06b6d4' : 'var(--text-muted)',
                fontSize: '12px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
                whiteSpace: 'nowrap'
              }}
            >
              <Music size={13} />
              <span>3. Background Music ({PLAYABLE_TRACK_COUNT} Tracks)</span>
            </button>
          </div>

          {/* TAB 1: VOICES */}
          {activeMediaTab === 'voice' && (
            <div>
              {/* Voiceover Speed & Engine Selector */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                <VoiceSpeedControl
                  value={voiceSpeed}
                  onChange={(val) => { speedTouchedRef.current = true; setVoiceSpeed(val); }}
                  compact={isMobile}
                  accentColor="#6366f1"
                />
                <VoiceEngineControls
                  voiceId={selectedVoiceId}
                  voiceModel={voiceModel}
                  onVoiceModelChange={(val) => { voiceModelTouchedRef.current = true; setVoiceModel(val); }}
                  enableAudioTags={enableAudioTags}
                  onEnableAudioTagsChange={(val) => { audioTagsTouchedRef.current = true; setEnableAudioTags(val); }}
                  compact={isMobile}
                  accentColor="#6366f1"
                />
              </div>

              {/* Provider Switcher Tabs */}
              <div
                className={isMobile ? 'rail' : undefined}
                style={{
                  display: isMobile ? 'flex' : 'grid',
                  gridTemplateColumns: isMobile ? undefined : 'repeat(4, 1fr)',
                  gap: '6px',
                  background: 'rgba(0, 0, 0, 0.3)',
                  padding: '4px',
                  borderRadius: '8px',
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
                      borderRadius: '6px',
                      paddingTop: '5px',
                      paddingBottom: '5px',
                      paddingLeft: '8px',
                      paddingRight: '8px',
                      fontSize: '11px',
                      fontWeight: voiceProviderFilter === p.id ? 800 : 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>{p.icon}</span>
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>

              {/* Search Bar & Language/Gender Filters */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.4fr 1fr', gap: '8px' }}>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={voiceSearchQuery}
                    onChange={e => setVoiceSearchQuery(e.target.value)}
                    placeholder={`Search ${filteredApprovalVoices.length.toLocaleString()} voices by name, accent, vibe...`}
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      padding: '6px 10px',
                      fontSize: '11px',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />
                  {voiceSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setVoiceSearchQuery('')}
                      style={{
                        position: 'absolute', right: '8px', background: 'transparent',
                        border: 'none', color: 'var(--text-muted)', cursor: 'pointer'
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>

                <select
                  value={voiceLanguageFilter}
                  onChange={e => setVoiceLanguageFilter(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    fontSize: '11px',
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
              </div>

              {/* Gender & Category Filter Chips */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', overflowX: 'auto', paddingBottom: '2px' }}>
                {['all', 'Female', 'Male'].map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setVoiceGenderFilter(g)}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '6px',
                      border: `1px solid ${voiceGenderFilter === g ? '#6366f1' : 'var(--border-subtle)'}`,
                      background: voiceGenderFilter === g ? 'rgba(99,102,241,0.2)' : 'var(--bg-card)',
                      color: voiceGenderFilter === g ? '#ffffff' : 'var(--text-muted)',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {g === 'all' ? 'All Genders' : (g === 'Female' ? '👩 Female' : '👨 Male')}
                  </button>
                ))}

                <div style={{ width: '1px', height: '14px', background: 'var(--border-subtle)', margin: '0 2px' }} />

                {VOICE_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setVoiceCategoryFilter(cat.id)}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '6px',
                      border: `1px solid ${voiceCategoryFilter === cat.id ? '#6366f1' : 'var(--border-subtle)'}`,
                      background: voiceCategoryFilter === cat.id ? 'rgba(99,102,241,0.2)' : 'var(--bg-card)',
                      color: voiceCategoryFilter === cat.id ? '#a5b4fc' : 'var(--text-muted)',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '3px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <span>{cat.icon}</span> {cat.label}
                  </button>
                ))}
              </div>

              {/* Voices Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fill, minmax(min(${isMobile ? 210 : 260}px, 100%), 1fr))`,
                gap: '8px',
                maxHeight: '260px',
                overflowY: 'auto',
                paddingRight: '4px'
              }}>
                {filteredApprovalVoices.slice(0, visibleVoiceCount).map(voice => {
                  const isSelected = selectedVoiceId === voice.id || selectedVoiceId === voice.elevenLabsId;
                  const isPlaying = playingVoiceSampleId === voice.id;
                  const cardColor = voice.color || '#6366f1';

                  return (
                    <div
                      key={voice.id}
                      onClick={() => { voiceTouchedRef.current = true; setSelectedVoiceId(voice.elevenLabsId || voice.id); }}
                      style={{
                        background: isSelected ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                        border: `1.5px solid ${isSelected ? cardColor : 'var(--border-subtle)'}`,
                        borderRadius: '10px',
                        padding: '10px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        boxShadow: isSelected ? `0 0 12px ${cardColor}30` : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                          <div style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '8px',
                            background: `${cardColor}20`,
                            color: cardColor,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 900,
                            fontSize: '12px',
                            flexShrink: 0
                          }}>
                            {voice.name ? voice.name[0] : 'V'}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                              <span style={{
                                fontWeight: 800,
                                fontSize: '13px',
                                color: 'var(--text-primary)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                              }}>
                                {voice.name}
                              </span>
                              {voice.provider === 'azure' ? (
                                <span style={{ fontSize: '8px', fontWeight: 800, color: '#22d3ee', background: 'rgba(6,182,212,0.15)', padding: '1px 4px', borderRadius: '4px', flexShrink: 0 }}>
                                  ☁️ Azure HD
                                </span>
                              ) : voice.tier === 'free' ? (
                                <span style={{ fontSize: '8px', fontWeight: 800, color: '#34d399', background: 'rgba(52,211,153,0.15)', padding: '1px 4px', borderRadius: '4px', flexShrink: 0 }}>
                                  ⚡ Free
                                </span>
                              ) : voice.tier === 'starter' ? (
                                <span style={{ fontSize: '8px', fontWeight: 800, color: '#a5b4fc', background: 'rgba(99,102,241,0.15)', padding: '1px 4px', borderRadius: '4px', flexShrink: 0 }}>
                                  🌟 Starter
                                </span>
                              ) : (
                                <span style={{ fontSize: '8px', fontWeight: 800, color: '#f59e0b', background: 'rgba(245,158,11,0.15)', padding: '1px 4px', borderRadius: '4px', flexShrink: 0 }}>
                                  💎 Pro
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {voice.flag || voice.language || 'English'} • {voice.gender || 'Universal'} {voice.accent ? `• ${voice.accent}` : ''}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={(e) => handlePlayVoiceSample(e, voice)}
                            style={{
                              background: isPlaying ? cardColor : 'var(--bg-input)',
                              color: isPlaying ? '#000' : 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '6px',
                              padding: '4px 8px',
                              fontSize: '10px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px'
                            }}
                          >
                            {loadingVoiceSampleId === voice.id ? <RefreshCw size={9} className="animate-spin" /> : (isPlaying ? <Square size={9} fill="#000" /> : <Play size={9} />)}
                            <span>{loadingVoiceSampleId === voice.id ? 'Wait' : (isPlaying ? 'Stop' : 'Sample')}</span>
                          </button>
                          {isSelected && (
                            <div style={{
                              width: '18px',
                              height: '18px',
                              borderRadius: '50%',
                              background: cardColor,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}>
                              <Check size={11} color="#000" strokeWidth={3} />
                            </div>
                          )}
                        </div>
                      </div>
                      {voice.tag && (
                        <div style={{ fontSize: '10px', color: cardColor, fontWeight: 600 }}>{voice.tag}</div>
                      )}
                    </div>
                  );
                })}

                {/* Load More Button */}
                {visibleVoiceCount < filteredApprovalVoices.length && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', paddingTop: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setVisibleVoiceCount(prev => prev + 50)}
                      style={{
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '8px',
                        padding: '8px 16px',
                        color: 'var(--accent-primary)',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      Load 50 More ({(filteredApprovalVoices.length - visibleVoiceCount).toLocaleString()} remaining)
                    </button>
                  </div>
                )}

                {filteredApprovalVoices.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '24px 10px', color: 'var(--text-muted)', fontSize: '12px' }}>
                    No voices found matching current filters.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: SUBTITLES */}
          {activeMediaTab === 'subtitles' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* 1. Authentic 9:16 Zvid Simulation & MP4 Preview */}
              <div style={{
                background: 'radial-gradient(ellipse at center, #111827 0%, #05070e 100%)',
                border: '1.5px solid var(--border-subtle)',
                borderRadius: '14px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px'
              }}>
                <SubtitleLivePreview
                  subtitleSettings={selectedSubtitleSettings}
                  text={(effectiveScenes && effectiveScenes[0]?.voiceoverText ? effectiveScenes[0].voiceoverText.substring(0, 120) : '') || story.viralHook || 'Watch how Zvid animated subtitles skyrocket retention!'}
                  customFrameWidth={isMobile ? 204 : 238}
                  renderedVideoUrl={subtitlePreviewVideoUrl}
                  onClearRenderedVideo={() => setSubtitlePreviewVideoUrl(null)}
                  onBackdropChange={setSubtitleBackdropBg}
                  presetName={(allSubtitlePresets?.length ? allSubtitlePresets : SUBTITLE_STYLES).find(p => p.id === selectedSubtitleSettings.presetId)?.name || ''}
                />
              </div>

              {/* Top YouTuber Preset Cards Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${isMobile ? 145 : 210}px, 100%), 1fr))`, gap: '10px' }}>
                {(allSubtitlePresets?.length ? allSubtitlePresets : SUBTITLE_STYLES).map(preset => {
                  const isActive = selectedSubtitleSettings.presetId === preset.id;
                  const pColor = preset.wordColor || preset.color || '#6366F1';
                  const pAnim = normalizeSubtitleStyle(preset.animation || preset.style);
                  return (
                    <div
                      key={preset.id}
                      onClick={() => {
                        subtitleTouchedRef.current = true;
                        setSelectedSubtitleSettings(prev => ({
                          ...prev,
                          presetId: preset.id,
                          animation: pAnim,
                          style: pAnim,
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
                          shadowColor: preset.shadowColor || '#000000',
                          shadowOffset: preset.shadowOffset ?? 0,
                          boxColor: preset.boxColor || '',
                          backgroundOpacity: preset.backgroundOpacity ?? (preset.boxColor ? 0.72 : 0),
                          backgroundPadding: preset.backgroundPadding ?? 12,
                          backgroundRadius: preset.backgroundRadius ?? 10,
                          position: normalizeSubtitlePosition(preset.position),
                          allCaps: preset.allCaps,
                          maxWordsPerLine: preset.maxWordsPerLine || 3,
                          wordSpacing: normalizeWordSpacing(preset.wordSpacing ?? prev.wordSpacing)
                        }));
                      }}
                      style={{
                        background: isActive ? `${pColor}14` : 'var(--bg-card)',
                        border: `1.5px solid ${isActive ? pColor : 'var(--border-subtle)'}`,
                        borderRadius: '12px', padding: '12px', cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', gap: '8px',
                        boxShadow: isActive ? `0 0 16px ${pColor}30` : 'none',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 900, color: pColor }}>★</span>
                          <div>
                            <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-primary)' }}>{preset.name}</div>
                            <div style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>Zvid • {pAnim.toUpperCase()}</div>
                          </div>
                        </div>
                        <span style={{
                          fontSize: '9px', fontWeight: 800, padding: '2px 6px', borderRadius: '6px',
                          background: `${pColor}25`, color: pColor
                        }}>
                          {preset.badge}
                        </span>
                      </div>

                      {/* Live Mini Preview */}
                      <div style={{
                        background: preset.previewBg || '#09090b', borderRadius: '8px', padding: '8px 10px',
                        textAlign: 'center', border: '1px solid rgba(255,255,255,0.08)'
                      }}>
                        <span style={{
                          fontFamily: `'${preset.fontFamily}', sans-serif`,
                          fontWeight: 900,
                          fontSize: '11px',
                          color: preset.wordColor,
                          textTransform: preset.allCaps ? 'uppercase' : 'none',
                          letterSpacing: '0.04em',
                          textShadow: `0 0 4px ${preset.outlineColor}, 0 2px 4px rgba(0,0,0,0.8)`,
                          background: preset.boxColor ? `${preset.boxColor}90` : 'transparent',
                          padding: preset.boxColor ? '2px 6px' : '0',
                          borderRadius: preset.boxColor ? '4px' : '0'
                        }}>
                          {preset.samplePreview || 'VIRAL CAPTIONS'}
                        </span>
                      </div>

                      <div style={{ fontSize: '9.5px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                        {preset.description}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Advanced Subtitle Customization */}
              <div style={{
                background: 'var(--bg-card)', borderRadius: '12px', padding: '14px',
                border: '1px solid var(--border-subtle)', display: 'grid',
                gridTemplateColumns: `repeat(auto-fit, minmax(min(${isMobile ? 130 : 150}px, 100%), 1fr))`, gap: '12px'
              }}>
                <div>
                  <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Font Family</label>
                  <select
                    value={selectedSubtitleSettings.fontFamily}
                    onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, fontFamily: e.target.value })); }}
                    style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '6px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}
                  >
                    {SUBTITLE_FONTS.map(f => (
                      <option key={f.id} value={f.family}>{f.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                    <span>Font Size</span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 800 }}>{selectedSubtitleSettings.fontSize}px</span>
                  </div>
                  <input
                    type="range" min="56" max="100" step="2"
                    value={selectedSubtitleSettings.fontSize}
                    onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, fontSize: parseInt(e.target.value) })); }}
                    style={{ width: '100%', accentColor: '#f59e0b', cursor: 'pointer' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Screen Position</label>
                  <select
                    value={selectedSubtitleSettings.position}
                    onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, position: e.target.value })); }}
                    style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '6px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}
                  >
                    {SUBTITLE_POSITIONS.map(p => (
                      <option key={p.id} value={p.value}>{p.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Active Word Color</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="color"
                      value={selectedSubtitleSettings.wordColor || '#FFE600'}
                      onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, wordColor: e.target.value })); }}
                      style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', cursor: 'pointer', background: 'transparent' }}
                    />
                    <input
                      type="text"
                      value={selectedSubtitleSettings.wordColor || '#FFE600'}
                      onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, wordColor: e.target.value })); }}
                      style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '5px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Base Text Color</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="color"
                      value={selectedSubtitleSettings.lineColor || '#FFFFFF'}
                      onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, lineColor: e.target.value })); }}
                      style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', cursor: 'pointer', background: 'transparent' }}
                    />
                    <input
                      type="text"
                      value={selectedSubtitleSettings.lineColor || '#FFFFFF'}
                      onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, lineColor: e.target.value })); }}
                      style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '5px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Word Spacing</label>
                  <select
                    value={normalizeWordSpacing(selectedSubtitleSettings.wordSpacing)}
                    onChange={e => { subtitleTouchedRef.current = true; setSelectedSubtitleSettings(prev => ({ ...prev, wordSpacing: e.target.value })); }}
                    style={{ width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '6px 8px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none' }}
                  >
                    {WORD_SPACING_OPTIONS.map(opt => (
                      <option key={opt.id} value={opt.id}>{opt.label} ({opt.badge})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Render Real Zvid Subtitle Preview Action */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleRenderSubtitlePreview}
                    disabled={isSubtitleRendering}
                    style={{
                      background: isSubtitleRendering ? 'rgba(245,158,11,0.1)' : 'linear-gradient(135deg, #f59e0b, #d97706)',
                      border: 'none', borderRadius: '8px', padding: '8px 16px',
                      color: isSubtitleRendering ? '#f59e0b' : '#000',
                      fontSize: '11.5px', fontWeight: 800, cursor: isSubtitleRendering ? 'not-allowed' : 'pointer',
                      display: 'flex', alignItems: 'center', gap: '6px'
                    }}
                  >
                    {isSubtitleRendering ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} fill="#000" />}
                    <span>{isSubtitleRendering ? 'Rendering Zvid 1080×1920 Preview...' : 'Render Live Zvid Subtitle Video'}</span>
                  </button>

                  {subtitlePreviewVideoUrl && (
                    <a
                      href={subtitlePreviewVideoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: '11px', color: '#34d399', display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'none', fontWeight: 700 }}
                    >
                      <span>✓ Zvid 1080×1920 MP4 Ready (Open Video)</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                {subtitlePreviewError && (
                  <div style={{ fontSize: '11px', color: '#f87171', fontWeight: 600 }}>
                    ⚠️ {subtitlePreviewError}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BACKGROUND MUSIC */}
          {activeMediaTab === 'music' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <style>{`@keyframes approvalEqBar { 0%, 100% { height: 28%; } 50% { height: 95%; } }`}</style>

              {/* Active Track Mix Pill + Volume Controls */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px',
                padding: '10px 12px', borderRadius: '11px',
                background: 'linear-gradient(135deg, rgba(6,182,212,0.12), rgba(15,23,42,0.7))',
                border: '1px solid rgba(6,182,212,0.28)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <Music size={15} color="#22d3ee" />
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Active BGM: <span style={{ color: '#22d3ee' }}>{selectedMusicObj?.name || 'Custom Music'}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Volume2 size={13} color="#06b6d4" />
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Volume:</span>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: '#06b6d4', background: 'rgba(6,182,212,0.15)', padding: '1px 6px', borderRadius: '4px' }}>
                      {Math.round(musicVolume * 100)}%
                    </span>
                    <input
                      type="range" min="0" max="1" step="0.01"
                      value={musicVolume}
                      onChange={e => { volumeTouchedRef.current = true; setMusicVolume(parseFloat(e.target.value)); }}
                      style={{ width: '90px', accentColor: '#06b6d4', cursor: 'pointer' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '3px' }}>
                    {[
                      { l: 'Mute', v: 0 },
                      { l: '10%', v: 0.10 },
                      { l: '20%', v: 0.20 },
                      { l: '35%', v: 0.35 }
                    ].map(p => (
                      <button
                        key={p.l}
                        type="button"
                        onClick={() => { volumeTouchedRef.current = true; setMusicVolume(p.v); }}
                        style={{
                          background: Math.abs(musicVolume - p.v) < 0.03 ? 'rgba(6,182,212,0.25)' : 'var(--bg-card)',
                          border: `1px solid ${Math.abs(musicVolume - p.v) < 0.03 ? '#06b6d4' : 'var(--border-subtle)'}`,
                          color: Math.abs(musicVolume - p.v) < 0.03 ? '#06b6d4' : 'var(--text-muted)',
                          borderRadius: '4px', padding: '1px 5px', fontSize: '9px', fontWeight: 700, cursor: 'pointer'
                        }}
                      >
                        {p.l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mood Filter Pills with Counts */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                {MUSIC_MOODS.map(mood => {
                  const matchCount = allMusicTracks.filter(t => {
                    if (mood.id === 'all') return true;
                    if (mood.id === 'byom') return t.source === 'byom' || t.category === 'byom';
                    if (mood.id === 'none') return t.id === 'none' || t.mood === 'none';
                    if (mood.id === 'cc0') return ['admin_vault', 'openverse_cc0', 'freesound_cc0', 'self-hosted'].includes(t.source) || Boolean(t.copyrightCleared);
                    return t.mood === mood.id || t.category === mood.id;
                  }).length;
                  const active = musicMoodFilter === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => setMusicMoodFilter(mood.id)}
                      style={{
                        padding: '4px 8px', borderRadius: '7px',
                        border: `1px solid ${active ? '#06b6d4' : 'var(--border-subtle)'}`,
                        background: active ? 'rgba(6,182,212,0.14)' : 'var(--bg-card)',
                        color: active ? '#22d3ee' : 'var(--text-muted)',
                        fontSize: '10.5px', fontWeight: 700, cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: '4px'
                      }}
                    >
                      <span>{mood.icon} {mood.label}</span>
                      <span style={{ fontSize: '9px', opacity: 0.78 }}>({matchCount})</span>
                    </button>
                  );
                })}
              </div>

              {/* Music Tracks Grid */}
              <div style={{
                display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${isMobile ? 200 : 250}px, 100%), 1fr))`,
                gap: '8px', maxHeight: '250px', overflowY: 'auto', paddingRight: '4px'
              }}>
                {allMusicTracks
                  .filter(t => {
                    if (musicMoodFilter === 'all') return true;
                    if (musicMoodFilter === 'byom') return t.source === 'byom' || t.category === 'byom';
                    if (musicMoodFilter === 'none') return t.id === 'none' || t.mood === 'none';
                    if (musicMoodFilter === 'cc0') return ['admin_vault', 'openverse_cc0', 'freesound_cc0', 'self-hosted'].includes(t.source) || Boolean(t.copyrightCleared);
                    return t.mood === musicMoodFilter || t.category === musicMoodFilter;
                  })
                  .map(track => {
                    const isSelected = selectedMusicId === track.id;
                    const isPlaying = playingMusicId === track.id;
                    const trackColor = track.color || '#6366F1';
                    return (
                      <div
                        key={track.id}
                        onClick={() => { musicTouchedRef.current = true; setSelectedMusicId(track.id); }}
                        style={{
                          background: isSelected ? `linear-gradient(145deg, ${trackColor}1c, var(--bg-card-hover))` : 'var(--bg-card)',
                          border: `1.5px solid ${isSelected ? trackColor : 'var(--border-subtle)'}`,
                          borderLeft: `4px solid ${trackColor}`,
                          borderRadius: '11px', padding: '10px 11px', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                          boxShadow: isSelected ? `0 4px 16px ${trackColor}28` : 'none',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                          <button
                            type="button"
                            onClick={(e) => handlePlayMusic(e, track)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '9px', flexShrink: 0,
                              background: isPlaying ? trackColor : 'var(--bg-input)',
                              color: isPlaying ? '#fff' : 'var(--text-primary)',
                              border: `1px solid ${isPlaying ? trackColor : 'var(--border-subtle)'}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              cursor: 'pointer'
                            }}
                          >
                            {isPlaying ? (
                              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '1.5px', height: '12px' }}>
                                <span style={{ width: '2.5px', background: '#fff', borderRadius: '1px', animation: 'approvalEqBar 0.6s ease-in-out infinite' }} />
                                <span style={{ width: '2.5px', background: '#fff', borderRadius: '1px', animation: 'approvalEqBar 0.45s ease-in-out infinite 0.15s' }} />
                                <span style={{ width: '2.5px', background: '#fff', borderRadius: '1px', animation: 'approvalEqBar 0.7s ease-in-out infinite 0.25s' }} />
                              </div>
                            ) : <Play size={11} fill="currentColor" />}
                          </button>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{track.name}</div>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span>{track.genre} • {track.duration}</span>
                              <span style={{ color: '#34d399', fontWeight: 700 }}>• {track.source === 'byom' ? 'BYOM' : 'CC0'}</span>
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <div style={{
                            width: '19px', height: '19px', borderRadius: '50%', flexShrink: 0,
                            background: track.color || '#6366F1', display: 'flex', alignItems: 'center', justifyContent: 'center'
                          }}>
                            <Check size={11} color="#fff" strokeWidth={3} />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── 4. STAGE 1: STORY PITCH BRIEF ──────────────────────────── */}
      {!displayScenes && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
          {/* Read Aloud Pitch Audio Bar */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(236, 72, 153, 0.12))',
            borderRadius: '16px',
            border: '1.5px solid rgba(99, 102, 241, 0.35)',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '38px', height: '38px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #6366f1, #ec4899)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
                flexShrink: 0
              }}>
                <Volume2 size={18} />
              </div>
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  🎙️ AI Voice Pitch Audition (Read Aloud)
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Audition the viral hook & story narrative in <strong>{selectedVoiceObj?.name}</strong>'s voice ({voiceSpeed}x speed)
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTogglePitchAudio}
              disabled={isGeneratingPitch}
              style={{
                background: isPitchPlaying
                  ? 'rgba(239, 68, 68, 0.2)'
                  : 'linear-gradient(135deg, #6366f1, #ec4899)',
                border: `1.5px solid ${isPitchPlaying ? '#ef4444' : 'transparent'}`,
                borderRadius: '10px',
                padding: '8px 16px',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 800,
                cursor: isGeneratingPitch ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(99,102,241,0.25)',
                transition: 'all 0.15s ease'
              }}
            >
              {isGeneratingPitch ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Synthesizing Voice Pitch...</span>
                </>
              ) : isPitchPlaying ? (
                <>
                  <Square size={13} fill="#fff" />
                  <span>Stop Pitch Audition</span>
                </>
              ) : (
                <>
                  <Play size={13} fill="#fff" />
                  <span>Audition Story Pitch</span>
                </>
              )}
            </button>
          </div>
          {/* Suggested Title */}
          {story.suggestedTitle && (
            <div style={{
              background: 'var(--bg-input)', borderRadius: '16px', padding: '16px',
              border: isFieldChanged('title') ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
              boxShadow: isFieldChanged('title') ? '0 0 14px rgba(16,185,129,0.25)' : 'none'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Tag size={12} color="var(--accent-primary)" />
                Suggested YouTube Short Title:
                {isFieldChanged('title') && <span style={{ color: '#10b981', marginLeft: '6px' }}>✓ Refined</span>}
              </div>
              <div style={{ fontSize: '16px', fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1.4 }}>
                "{story.suggestedTitle}"
              </div>
            </div>
          )}

          {/* 3-Second Pattern Interrupt Viral Hook */}
          {story.viralHook && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08), rgba(245, 158, 11, 0.08))',
              borderRadius: '16px', padding: '16px',
              border: isFieldChanged('viralHook') ? '1.5px solid #10b981' : '1.5px solid rgba(245, 158, 11, 0.35)'
            }}>
              <div style={{ fontSize: '11px', color: '#f59e0b', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Flame size={14} color="#ef4444" />
                3-Second Pattern Interrupt Hook:
                {isFieldChanged('viralHook') && <span style={{ color: '#10b981', marginLeft: '6px' }}>✓ Refined</span>}
              </div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.45 }}>
                "{story.viralHook}"
              </div>
            </div>
          )}

          {/* 5-Act Narrative Brief */}
          {story.storyBrief && (
            <div style={{
              background: 'var(--bg-input)', borderRadius: '16px', padding: '16px',
              border: isFieldChanged('storyBrief') ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
              boxShadow: isFieldChanged('storyBrief') ? '0 0 14px rgba(16,185,129,0.25)' : 'none'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FileText size={12} color="var(--accent-primary)" />
                5-Act Narrative Story Brief:
                {isFieldChanged('storyBrief') && <span style={{ color: '#10b981', marginLeft: '6px' }}>✓ Refined</span>}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
                {story.storyBrief}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── 5. STAGE 2: 5-SCENE MASTER SCREENPLAY ───────────────────── */}
      {displayScenes && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
          {/* Master Screenplay Audio Bar */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(6, 182, 212, 0.12))',
            borderRadius: '16px',
            border: '1.5px solid rgba(99, 102, 241, 0.35)',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '38px', height: '38px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff'
              }}>
                <Mic2 size={18} />
              </div>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Master {displayScenes.length}-Scene Voiceover Audition ({displayScenes.length * 15}s Total Narration)
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Synthesizes and auditions all {displayScenes.length} scenes back-to-back with <strong>{selectedVoiceObj?.name}</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {/* Target Duration for Master */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Timer size={13} color="var(--text-muted)" />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Target:</span>
                <select
                  value={masterTargetDuration}
                  onChange={e => setMasterTargetDuration(Number(e.target.value))}
                  style={{
                    background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                    borderRadius: '6px', padding: '3px 8px', color: 'var(--text-primary)',
                    fontSize: '11px', outline: 'none', cursor: 'pointer'
                  }}
                >
                  <option value={60}>60s</option>
                  <option value={75}>75s (Standard)</option>
                  <option value={90}>90s</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleAuditionAllScenes}
                style={{
                  background: isPlayingAllScenes ? 'rgba(239, 68, 68, 0.2)' : 'linear-gradient(135deg, #6366f1, #06b6d4)',
                  border: `1.5px solid ${isPlayingAllScenes ? '#ef4444' : 'transparent'}`,
                  borderRadius: '10px',
                  padding: '9px 18px',
                  color: '#fff',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 14px rgba(99,102,241,0.3)',
                  transition: 'all 0.2s ease'
                }}
              >
                {isPlayingAllScenes ? (
                  <>
                    <Square size={13} fill="#fff" />
                    <span>Stop Master Audition (Scene {allScenesProgress}/5)</span>
                  </>
                ) : (
                  <>
                    <Play size={13} fill="#fff" />
                    <span>Audition All 5 Scenes</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* ─── LIVE STUDIO AUDIO MIXER & VOLUME CONTROLLER ─── */}
          <div style={{
            background: 'var(--bg-input)',
            border: '1.5px solid var(--border-medium)',
            borderRadius: '16px',
            padding: '12px 18px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            boxShadow: 'var(--shadow-card)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                width: '30px', height: '30px', borderRadius: '8px',
                background: 'rgba(99, 102, 241, 0.15)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-primary)'
              }}>
                <SlidersHorizontal size={15} />
              </div>
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Live Studio Sound & Volume Controller
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  Drag sliders to boost or reduce voiceover & soundtrack levels in real-time
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              {/* 1. Voiceover Volume Control */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-card)', padding: '5px 10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <Mic2 size={13} color="var(--accent-primary)" />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Voice:</span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-primary)', background: 'rgba(99,102,241,0.15)', padding: '1px 5px', borderRadius: '4px' }}>
                  {Math.round(voiceVolume * 100)}%
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={voiceVolume}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setVoiceVolume(val);
                    audioEngine.setVoiceVolume(val);
                  }}
                  style={{ width: '80px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                />
                <div style={{ display: 'flex', gap: '2px' }}>
                  {[
                    { l: 'Mute', v: 0 },
                    { l: '50%', v: 0.5 },
                    { l: '100%', v: 1.0 }
                  ].map(p => (
                    <button
                      key={p.l}
                      type="button"
                      onClick={() => {
                        setVoiceVolume(p.v);
                        audioEngine.setVoiceVolume(p.v);
                      }}
                      style={{
                        background: Math.abs(voiceVolume - p.v) < 0.03 ? 'rgba(99,102,241,0.25)' : 'var(--bg-input)',
                        border: `1px solid ${Math.abs(voiceVolume - p.v) < 0.03 ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                        color: Math.abs(voiceVolume - p.v) < 0.03 ? 'var(--accent-primary)' : 'var(--text-muted)',
                        borderRadius: '4px', padding: '1px 4px', fontSize: '9px', fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      {p.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. BGM Music Volume Control */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-card)', padding: '5px 10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <Music size={13} color="#06b6d4" />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Music:</span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#06b6d4', background: 'rgba(6,182,212,0.15)', padding: '1px 5px', borderRadius: '4px' }}>
                  {Math.round(musicVolume * 100)}%
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={musicVolume}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setMusicVolume(val);
                    audioEngine.setBgmVolume(val);
                  }}
                  style={{ width: '80px', accentColor: '#06b6d4', cursor: 'pointer' }}
                />
                <div style={{ display: 'flex', gap: '2px' }}>
                  {[
                    { l: 'Mute', v: 0 },
                    { l: '12%', v: 0.12 },
                    { l: '25%', v: 0.25 }
                  ].map(p => (
                    <button
                      key={p.l}
                      type="button"
                      onClick={() => {
                        setMusicVolume(p.v);
                        audioEngine.setBgmVolume(p.v);
                      }}
                      style={{
                        background: Math.abs(musicVolume - p.v) < 0.03 ? 'rgba(6,182,212,0.25)' : 'var(--bg-input)',
                        border: `1px solid ${Math.abs(musicVolume - p.v) < 0.03 ? '#06b6d4' : 'var(--border-subtle)'}`,
                        color: Math.abs(musicVolume - p.v) < 0.03 ? '#06b6d4' : 'var(--text-muted)',
                        borderRadius: '4px', padding: '1px 4px', fontSize: '9px', fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      {p.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Voice-Over-Music Ducking (real: attenuates BGM while narration plays) */}
              <div
                title="Monitor how far the soundtrack drops under narration. Applies live to the preview players (gain = 10^(-dB/20)); the render mixes at -18 dB."
                style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-card)', padding: '5px 10px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}
              >
                <SlidersHorizontal size={13} color="#a78bfa" />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>Duck:</span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#a78bfa', background: 'rgba(167,139,250,0.15)', padding: '1px 5px', borderRadius: '4px' }}>
                  -{duckingLevel}dB
                </span>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="2"
                  value={duckingLevel}
                  onChange={e => {
                    const val = Math.max(0, Math.min(30, parseInt(e.target.value, 10) || 0));
                    setDuckingLevel(val);
                    audioEngine.setDuckingDb(val);
                  }}
                  style={{ width: '70px', accentColor: '#a78bfa', cursor: 'pointer' }}
                />
                <span
                  className="tnum"
                  style={{ fontSize: '9.5px', fontWeight: 700, color: isVoiceAudible ? '#a78bfa' : 'var(--text-muted)' }}
                >
                  → {Math.round(musicVolume * duckGain * 100)}% under voice
                </span>
              </div>
            </div>
          </div>

          {/* 5 Individual Scene Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {effectiveScenes.map((scene, idx) => {
              const sceneNum = idx + 1;
              const charCount = (scene.voiceoverText || '').length;
              const wordCount = (scene.voiceoverText || '').trim().split(/\s+/).filter(Boolean).length;
              const charBadge = getCharCountBadgeStyle(charCount, wordCount);
              const sceneChanged = isSceneChanged(sceneNum, scene);
              const isPlayingThisScene = activePlayingIndex === idx;
              const isGeneratingThis = generatingSceneIndex === idx;
              const durationBadge = getSceneDurationBadge(idx);
              const currentSec = sceneCurrentTime[idx] || 0;
              const totalSec = sceneDuration[idx] || 15;
              const chosenVoice = selectedVoiceObj;
              const cacheKey = `${chosenVoice.elevenLabsId || chosenVoice.id}_${voiceSpeed}_${idx}_${scene.voiceoverText}`;
              const isCached = !!sceneAudioMap[cacheKey];

              return (
                <div
                  key={idx}
                  style={{
                    background: sceneChanged ? 'rgba(16, 185, 129, 0.04)' : 'var(--bg-input)',
                    borderRadius: '18px',
                    padding: '18px',
                    border: sceneChanged ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                    boxShadow: sceneChanged ? '0 0 16px rgba(16, 185, 129, 0.2)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {/* Scene Card Header */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="badge badge-brand" style={{ fontSize: '11.5px', fontWeight: 800 }}>
                        Scene {sceneNum} of {effectiveScenes.length} • {scene.duration || 15}s
                      </span>
                      {sceneChanged && (
                        <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', fontSize: '10.5px' }}>
                          ✓ Scene {sceneNum} Refined
                        </span>
                      )}
                    </div>

                    {/* Character and Word Count UI with Language Calibration */}
                    <div
                      title={`Target: ~${budget.target} characters (${threadLanguage} @ 1.10x). Status: ${charBadge.status}`}
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: charBadge.color,
                        background: charBadge.background,
                        border: `1px solid ${charBadge.borderColor}`,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span>{charCount} / ~{budget.target} chars ({threadLanguage} @ 1.10x)</span>
                      <span style={{ fontSize: '9.5px', opacity: 0.85 }}>({charBadge.status})</span>
                    </div>
                  </div>

                  {/* In-Place Editable Voiceover Script */}
                  <div style={{
                    marginBottom: '12px',
                    padding: '12px 14px',
                    background: 'var(--bg-card)',
                    borderRadius: '14px',
                    border: '1px solid var(--border-subtle)',
                    transition: 'border-color 0.15s ease'
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '8px'
                    }}>
                      <div style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: 'var(--accent-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        textTransform: 'uppercase'
                      }}>
                        <Mic2 size={12} />
                        <span>Voiceover Script (In-Place Editable):</span>
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        ✍️ Edit text directly below to adjust wording & live pace
                      </div>
                    </div>

                    <textarea
                      value={scene.voiceoverText || ''}
                      onChange={(e) => handleVoiceoverTextChange(idx, e.target.value)}
                      rows={3}
                      placeholder="Enter voiceover script for this scene..."
                      style={{
                        width: '100%',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        lineHeight: 1.55,
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        outline: 'none',
                        resize: 'vertical',
                        fontFamily: 'inherit'
                      }}
                    />
                  </div>

                  {/* ── ADVANCED AUDIO PLAYER WITH SCRUBBER & DURATION TESTER ── */}
                  <div style={{
                    background: 'var(--bg-card)',
                    borderRadius: '14px',
                    padding: '12px 16px',
                    border: isPlayingThisScene ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    marginBottom: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      {/* Left: Playback Controls */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {/* Play / Pause Toggle Button */}
                        <button
                          type="button"
                          onClick={() => handleAuditionScene(idx, scene.voiceoverText)}
                          disabled={isGeneratingThis}
                          style={{
                            width: '36px', height: '36px', borderRadius: '10px',
                            background: isPlayingThisScene && !isAudioPaused
                              ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                              : 'var(--bg-input)',
                            border: '1.5px solid var(--border-medium)',
                            color: '#fff', cursor: isGeneratingThis ? 'not-allowed' : 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {isGeneratingThis ? (
                            <Loader2 size={15} className="animate-spin" color="var(--accent-primary)" />
                          ) : isPlayingThisScene && !isAudioPaused ? (
                            <Pause size={14} fill="#fff" />
                          ) : (
                            <Play size={14} fill="var(--accent-primary)" color="var(--accent-primary)" />
                          )}
                        </button>

                        {/* Rewind 5s */}
                        <button
                          type="button"
                          onClick={() => handleSkipScene(idx, -5)}
                          disabled={!isPlayingThisScene}
                          title="Rewind 5s"
                          style={{
                            background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                            borderRadius: '8px', padding: '6px 8px', color: 'var(--text-muted)',
                            cursor: isPlayingThisScene ? 'pointer' : 'default', display: 'flex', alignItems: 'center'
                          }}
                        >
                          <Rewind size={13} />
                        </button>

                        {/* Fast Forward 5s */}
                        <button
                          type="button"
                          onClick={() => handleSkipScene(idx, 5)}
                          disabled={!isPlayingThisScene}
                          title="Forward 5s"
                          style={{
                            background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                            borderRadius: '8px', padding: '6px 8px', color: 'var(--text-muted)',
                            cursor: isPlayingThisScene ? 'pointer' : 'default', display: 'flex', alignItems: 'center'
                          }}
                        >
                          <FastForward size={13} />
                        </button>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '4px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-primary)' }}>
                            🎙️ {selectedVoiceObj?.name}
                          </span>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                            ({selectedVoiceObj?.flag || selectedVoiceObj?.language || 'Universal'}) • {voiceSpeed}x
                          </span>
                          {isCached && (
                            <span style={{ fontSize: '10px', color: '#10b981', background: 'rgba(16,185,129,0.15)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                              ✓ Ready
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Target Duration Selector */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Timer size={12} color="var(--text-muted)" />
                          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Target:</span>
                          <select
                            value={sceneTargetDuration[idx] || 15}
                            onChange={e => {
                              const val = Number(e.target.value);
                              setSceneTargetDuration(prev => ({ ...prev, [idx]: val }));
                            }}
                            style={{
                              background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                              borderRadius: '6px', padding: '2px 6px', color: 'var(--text-primary)',
                              fontSize: '10.5px', outline: 'none', cursor: 'pointer'
                            }}
                          >
                            {DURATION_OPTIONS.map(opt => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </div>

                        {durationBadge && (
                          <div style={{
                            fontSize: '10.5px', fontWeight: 700, color: durationBadge.color,
                            padding: '2px 6px', borderRadius: '4px',
                            background: `${durationBadge.color}15`, border: `1px solid ${durationBadge.color}35`
                          }}>
                            {durationBadge.text}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Scrubber Progress Bar */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', minWidth: '32px', fontFamily: 'monospace' }}>
                        {formatTime(currentSec)}
                      </span>
                      <input
                        type="range"
                        min="0"
                        max={totalSec || 15}
                        step="0.1"
                        value={currentSec}
                        onChange={e => handleSeekScene(idx, parseFloat(e.target.value))}
                        style={{
                          flex: 1,
                          accentColor: 'var(--accent-primary)',
                          cursor: 'pointer'
                        }}
                      />
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', minWidth: '32px', fontFamily: 'monospace' }}>
                        {formatTime(totalSec)}
                      </span>
                    </div>
                  </div>

                  {/* Shot Description / Video Prompt */}
                  <div style={{
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                    background: 'var(--bg-card)',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    lineHeight: 1.5,
                    border: '1px solid var(--border-subtle)'
                  }}>
                    <strong style={{ color: 'var(--accent-cyan)', marginRight: '6px' }}>🎬 Shot Description / Video Prompt:</strong>
                    {scene.videoPrompt ? scene.videoPrompt : <span style={{ fontStyle: 'italic', opacity: 0.7 }}>— (no shot description returned)</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── 6. AI AGENT REFINEMENT PANEL (Doctor Presets + Free Text) ─ */}
      <div style={{
        marginBottom: '20px',
        borderRadius: '16px',
        border: '1px solid var(--border-subtle)',
        background: isRefineOpen ? 'var(--bg-input)' : 'transparent',
        overflow: 'hidden',
        transition: 'all 0.2s ease'
      }}>
        <button
          type="button"
          onClick={() => setIsRefineOpen(!isRefineOpen)}
          style={{
            width: '100%',
            padding: '12px 16px',
            background: 'transparent',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            color: 'var(--accent-rose)',
            fontSize: '13px',
            fontWeight: 800
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Wand2 size={15} />
            <span>
              {isFinalScenesStage ? '✍️ Refine 5-Scene Screenplay with AI Doctor' : '✍️ Refine Story Brief with AI Doctor'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {isRefineOpen ? 'Close Refine Panel' : 'Presets & Custom Refinement'}
            </span>
            {isRefineOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </div>
        </button>

        {isRefineOpen && (
          <form onSubmit={handleRefineSubmit} style={{ padding: '0 16px 16px 16px' }}>
            {/* Presets Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fit, minmax(min(${isMobile ? 140 : 180}px, 100%), 1fr))`,
              gap: '8px',
              marginBottom: '12px'
            }}>
              {(isFinalScenesStage ? SCREENPLAY_PRESETS : STORY_PRESETS).map(preset => {
                const isSelected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setSelectedPresetId(null);
                        setRefineText('');
                      } else {
                        setSelectedPresetId(preset.id);
                        setRefineText(preset.canonicalPrompt);
                      }
                    }}
                    style={{
                      background: isSelected ? 'rgba(236, 72, 153, 0.15)' : 'var(--bg-card)',
                      border: `1.5px solid ${isSelected ? '#ec4899' : 'var(--border-subtle)'}`,
                      borderRadius: '10px',
                      padding: '8px 10px',
                      color: isSelected ? '#ec4899' : 'var(--text-primary)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      textAlign: 'left'
                    }}
                  >
                    <span>{preset.icon}</span>
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Textarea */}
            <div style={{ position: 'relative', marginBottom: '12px' }}>
              <textarea
                value={refineText}
                onChange={e => setRefineText(e.target.value)}
                placeholder="Give specific creative direction to the AI Doctor (e.g. 'Make Scene 1 more mysterious and fix character count to calibrated 220')..."
                rows={3}
                style={{
                  width: '100%',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  lineHeight: 1.5,
                  outline: 'none',
                  resize: 'none'
                }}
              />
            </div>

            <button
              type="button"
              onClick={handleRefineSubmit}
              disabled={isRefining || (!refineText.trim() && !selectedPresetId)}
              style={{
                background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
                border: 'none',
                borderRadius: '10px',
                padding: '9px 18px',
                color: '#fff',
                fontSize: '12.5px',
                fontWeight: 800,
                cursor: (isRefining || (!refineText.trim() && !selectedPresetId)) ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              {isRefining ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              <span>{isRefining ? 'Bang AI Doctor Refining...' : 'Apply Refinements with AI Doctor'}</span>
            </button>
          </form>
        )}
      </div>

      {/* ─── 7. ACTION FOOTER ───────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexDirection: isMobile ? 'column-reverse' : 'row',
        flexWrap: 'wrap',
        gap: '12px',
        borderTop: '1px solid var(--border-subtle)',
        paddingTop: '18px'
      }}>
        <button
          type="button"
          onClick={handleCancel}
          disabled={isSubmitting || approvedState !== null}
          style={{
            background: 'transparent',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            paddingTop: '10px', paddingBottom: '10px', paddingLeft: '18px', paddingRight: '18px',
            color: 'var(--text-muted)',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: isMobile ? '100%' : 'auto',
            gap: '6px',
            transition: 'all 0.15s ease'
          }}
        >
          <XCircle size={15} />
          <span>Cancel & Start Over</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', width: isMobile ? '100%' : 'auto' }}>
          <button
            type="button"
            onClick={handleApprove}
            disabled={isSubmitting || approvedState !== null}
            style={{
              background: isFinalScenesStage
                ? 'linear-gradient(135deg, #10b981, #059669)'
                : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              border: 'none',
              borderRadius: '12px',
              paddingTop: '12px', paddingBottom: '12px',
              paddingLeft: isMobile ? '16px' : '24px',
              paddingRight: isMobile ? '16px' : '24px',
              color: '#fff',
              fontSize: isMobile ? '12.5px' : '13.5px',
              fontWeight: 900,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              width: isMobile ? '100%' : 'auto',
              gap: '8px',
              boxShadow: isFinalScenesStage
                ? '0 4px 20px rgba(16, 185, 129, 0.4)'
                : '0 4px 20px rgba(99, 102, 241, 0.4)',
              transition: 'all 0.2s ease'
            }}
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : isFinalScenesStage ? (
              <Film size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            <span>
              {isFinalScenesStage
                ? `🚀 Approve & Render ${(displayScenes?.length || 5) * 15}s Video (${selectedVoiceObj?.name || 'Chosen Voice'})`
                : `🎬 Approve Story Brief & Generate ${story?.totalScenes || 5} Scenes`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
