import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Play, Pause, Volume2, VolumeX, Download, Copy, Check, Sparkles, ExternalLink,
  CheckCircle2, Film, Mic2, Share2, ShieldCheck,
  RotateCcw, Award, Eye, EyeOff, Maximize2, X, Sliders, Music, Type, Clapperboard,
  Loader2, AlertTriangle, HelpCircle, RefreshCw, Image as ImageIcon, Clock, HardDrive, Radio
} from 'lucide-react';
import { VOICES, getVoiceById, decodeVoiceName } from '../../data/voices';
import { useVoiceCatalog } from '../../hooks/useVoiceCatalog';
import { MUSIC_TRACKS, getMusicTrackById } from '../../data/musicTracks';
import { SUBTITLE_STYLES } from '../../data/subtitleStyles';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { generateThumbnailPromptFromVideo, attachThumbnailToYoutubeVideo } from '../../services/thumbnailService';

function YoutubeIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  );
}

const TEMPLATE_NAME_MAP = {
  'islamic-stories-60s': 'Islamic Stories 60s [Hindi]',
  'islamic-stories-60s-cinema': 'Islamic Stories 60s — Film-Grade Cinema',
  'islamic-stories-hindi': 'Islamic Stories [Hindi]',
  'what-actually-happens': 'What Actually Happens [3D Simulation]',
  'could-you-survive': 'Could You Survive? [3D Tactical Survival]',
  'kannada-survival-science': 'Kannada Survival & Science [3D Simulation]',
  'kannada-epic-mythology': 'Kannada Epic Mythology & Puranas [3D Cinematic]',
  'world-mysteries': 'World Mysteries & Paranormal',
  'last-24-hours': 'Last 24 Hours [True Stories]',
  '3am-horror': '3-AM Horror & Paranormal',
  'time-travel-influencer': 'Time Travel Influencer',
  'family-micro-drama': 'Ghar Ki Kahani [Family Drama]'
};

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

function qualityTier(w, h) {
  const shortEdge = Math.min(w, h);
  if (shortEdge >= 2160) return '4K';
  if (shortEdge >= 1440) return '1440p';
  if (shortEdge >= 1080) return '1080p';
  if (shortEdge >= 720) return '720p';
  return `${shortEdge}p`;
}

function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function formatRenderDuration(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
  const sec = Math.floor((e - s) / 1000);
  if (sec < 5 || sec > 12 * 3600) return null;
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  if (m < 60) return `${m}m ${String(rem).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function extractYoutubeVideoId(rawIdOrUrl) {
  const s = String(rawIdOrUrl || '').trim();
  if (!s) return null;
  if (/^[A-Za-z0-9_-]{10,15}$/.test(s)) return s;
  const m = s.match(/(?:shorts\/|watch\?v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,15})/);
  return m ? m[1] : null;
}

function fmt(val, suffix = '', fallback = 'Standard') {
  if (val === undefined || val === null || val === '') return fallback;
  return `${val}${suffix}`;
}

export default function ResultThreadCard({
  shortData = {},
  voiceName,
  musicName,
  visualStyleName,
  onUploadYouTube,
  onRefine,
  onNavigate
}) {
  const { ready: voiceCatalogReady } = useVoiceCatalog();
  const [activeTab, setActiveTab] = useState('storyboard');
  const [isPlayingStream, setIsPlayingStream] = useState(false);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [copiedSEO, setCopiedSEO] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedYtUrl, setCopiedYtUrl] = useState(false);
  const [expandedScenes, setExpandedScenes] = useState({});
  const [videoExpanded, setVideoExpanded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [videoVolume, setVideoVolume] = useState(1.0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [videoMeta, setVideoMeta] = useState(null);
  const [thumbCrafting, setThumbCrafting] = useState(false);
  const [thumbError, setThumbError] = useState(null);
  const [thumbAttachingIdx, setThumbAttachingIdx] = useState(null);
  const [thumbAttachedIdx, setThumbAttachedIdx] = useState(null);
  const [thumbAttachFeedback, setThumbAttachFeedback] = useState(null);

  const videoRef = useRef(null);
  const modalVideoRef = useRef(null);
  const { isMobile, isTablet } = useBreakpoint();

  // Sync volume & playback rate when opening/closing Cinema Fullscreen modal
  useEffect(() => {
    const activeEl = videoExpanded ? modalVideoRef.current : videoRef.current;
    if (activeEl) {
      activeEl.volume = videoVolume;
      activeEl.muted = videoVolume === 0;
      activeEl.playbackRate = playbackRate;
    }
    if (videoExpanded && videoRef.current) {
      videoRef.current.pause();
    }
  }, [videoExpanded, videoVolume, playbackRate]);

  // Escape closes Fullscreen Cinema Modal & locks body scroll
  useEffect(() => {
    if (!videoExpanded) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setVideoExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [videoExpanded]);

  const handleVideoVolumeChange = (newVol) => {
    const v = Math.max(0, Math.min(1, parseFloat(newVol) || 0));
    setVideoVolume(v);
    if (videoRef.current) {
      videoRef.current.volume = v;
      videoRef.current.muted = v === 0;
    }
    if (modalVideoRef.current) {
      modalVideoRef.current.volume = v;
      modalVideoRef.current.muted = v === 0;
    }
  };

  const handlePlaybackRateChange = (rate) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
    if (modalVideoRef.current) modalVideoRef.current.playbackRate = rate;
  };

  const handleLoadedMetadata = (e) => {
    const el = e.currentTarget;
    if (!el) return;
    setVideoMeta({
      width: el.videoWidth || 0,
      height: el.videoHeight || 0,
      duration: Number.isFinite(el.duration) ? el.duration : 0
    });
  };

  // ── 1. Single Truthful Resolution Layer ─────────────────────────────
  const resolved = useMemo(() => {
    const fs = shortData.finalSettings && typeof shortData.finalSettings === 'object' ? shortData.finalSettings : {};
    const st = shortData.story && typeof shortData.story === 'object' ? shortData.story : {};
    const stFs = st.finalSettings && typeof st.finalSettings === 'object' ? st.finalSettings : {};

    const pick = (...vals) => {
      for (const v of vals) {
        if (v !== undefined && v !== null && v !== '') return v;
      }
      return null;
    };

    const voiceId = pick(fs.voiceId, stFs.voiceId, shortData.voiceId, st.voiceId);
    const elevenLabsVoiceId = pick(fs.elevenLabsVoiceId, stFs.elevenLabsVoiceId, shortData.elevenLabsVoiceId, st.elevenLabsVoiceId);
    const rawVoiceName = pick(fs.voiceName, stFs.voiceName, shortData.voiceName, st.voiceName, voiceName);
    const voiceSpeed = pick(fs.voiceSpeed, stFs.voiceSpeed, shortData.voiceSpeed, st.voiceSpeed);
    const voiceModel = pick(fs.voiceModel, stFs.voiceModel, shortData.voiceModel, st.voiceModel);
    const enableAudioTagsRaw = pick(fs.enableAudioTags, stFs.enableAudioTags, shortData.enableAudioTags, st.enableAudioTags);
    const enableAudioTags = enableAudioTagsRaw === null || enableAudioTagsRaw === undefined ? null : (enableAudioTagsRaw !== false && enableAudioTagsRaw !== 'false');
    const visualStyle = pick(visualStyleName, fs.visualStyle, stFs.visualStyle, shortData.visualStyle, shortData.visualStyleId, st.visualStyle);
    const language = pick(fs.language, stFs.language, shortData.language, st.language);
    const musicId = pick(fs.musicId, stFs.musicId, shortData.musicId, st.musicId);
    const musicTrackUrl = pick(fs.musicTrackUrl, stFs.musicTrackUrl, shortData.musicTrackUrl, st.musicTrackUrl);
    const musicVolume = pick(fs.musicVolume, stFs.musicVolume, shortData.musicVolume, st.musicVolume);
    const privacyStatus = pick(shortData.privacyStatus, fs.privacyStatus, stFs.privacyStatus, st.privacyStatus);
    const subtitleSettings = fs.subtitleSettings || stFs.subtitleSettings || shortData.subtitleSettings || st.subtitleSettings || null;

    const chosenVoice = (elevenLabsVoiceId ? getVoiceById(elevenLabsVoiceId) : null) ||
      (voiceId ? getVoiceById(voiceId) : null) ||
      VOICES.find(v => (voiceId && v.id === voiceId) || (elevenLabsVoiceId && v.elevenLabsId === elevenLabsVoiceId)) ||
      null;
    const chosenMusic = getMusicTrackById(musicId) || (musicId && musicId !== 'none' ? { id: musicId, name: musicName || musicId } : null);
    const chosenSubtitlePreset = (subtitleSettings && typeof subtitleSettings === 'object')
      ? (SUBTITLE_STYLES.find(s => s.id === subtitleSettings.presetId || s.id === subtitleSettings.style || s.style === subtitleSettings.style) || null)
      : null;

    const rawTid = String(shortData.threadId || shortData.id || '');
    const inferredTplId = pick(shortData.templateId, st.templateId) ||
      (rawTid.startsWith('thread-template-')
        ? Object.keys(TEMPLATE_NAME_MAP).find(k => rawTid.includes(k)) || null
        : null);
    const pipelineName = pick(shortData.templateName, st.templateName) ||
      (inferredTplId ? (TEMPLATE_NAME_MAP[inferredTplId] || inferredTplId) : 'Bang AI Director');

    const isNativeDialogueTpl = inferredTplId === 'time-travel-influencer' || inferredTplId === 'family-micro-drama';
    const voiceDisplayName = chosenVoice?.name
      ? decodeVoiceName(chosenVoice.name)
      : (rawVoiceName
          ? decodeVoiceName(rawVoiceName)
          : (elevenLabsVoiceId || voiceId
              ? String(elevenLabsVoiceId || voiceId)
              : (isNativeDialogueTpl ? 'Native In-Video Dialogue' : 'Not reported')));

    const channelId = pick(
      shortData.channelId,
      shortData.targetChannelId,
      shortData.userYouTubeChannelId,
      fs.channelId,
      stFs.channelId,
      st.channelId,
      st.userYouTubeChannelId
    );
    const channelTitle = pick(
      shortData.channelTitle,
      shortData.targetChannelTitle,
      st.channelTitle,
      st.userYouTubeChannelTitle
    );

    const ytProcessingStatus = pick(shortData.ytProcessingStatus, st.ytProcessingStatus);
    const ytUploadStatus = pick(shortData.ytUploadStatus, st.ytUploadStatus);
    let uploadStatus = pick(shortData.uploadStatus, st.uploadStatus) || (shortData.youtubeUrl ? 'UPLOADED' : 'PENDING');
    if (uploadStatus === 'PROCESSING' && (ytProcessingStatus === 'succeeded' || ytUploadStatus === 'processed')) {
      uploadStatus = 'UPLOADED';
    }

    const bytesUploaded = pick(shortData.bytesUploaded, st.bytesUploaded);
    const createdAt = shortData.createdAt || null;
    const completedAt = pick(shortData.storyTimestamp, st.timestamp, shortData.updatedAt);

    const rawThumbs = pick(shortData.thumbnail_urls, shortData.thumbnailUrls, st.thumbnail_urls, st.thumbnailUrls);
    const primaryThumb = pick(shortData.thumbnail_url, shortData.thumbnailUrl, st.thumbnail_url, st.thumbnailUrl);
    const thumbnailUrls = Array.isArray(rawThumbs) && rawThumbs.length > 0
      ? rawThumbs.filter(Boolean)
      : (primaryThumb ? [primaryThumb] : []);
    const themeId = pick(shortData.theme_id, st.theme_id);
    const whisperAligned = pick(shortData.whisper_aligned, st.whisper_aligned);
    const hinglishTitle = pick(shortData.hinglish_title, st.hinglish_title);
    const quranOrHadithRef = pick(shortData.quran_or_hadith_ref, st.quran_or_hadith_ref);
    const hookLine1 = pick(shortData.hook_line1, st.hook_line1);
    const hookLine2 = pick(shortData.hook_line2, st.hook_line2);

    return {
      voiceId,
      elevenLabsVoiceId,
      voiceSpeed,
      voiceModel,
      enableAudioTags,
      voiceDisplayName,
      visualStyle,
      language,
      musicId,
      musicTrackUrl,
      musicVolume,
      privacyStatus,
      subtitleSettings,
      chosenVoice,
      chosenMusic,
      chosenSubtitlePreset,
      scenesSource: shortData.scenesSource || st.scenesSource || null,
      criticScore: shortData.criticScore !== undefined ? shortData.criticScore : (st.criticScore ?? null),
      criticVerdict: shortData.criticVerdict || st.criticVerdict || null,
      uploadStatus,
      ytProcessingStatus,
      uploadError: shortData.uploadError || st.uploadError || null,
      templateId: inferredTplId,
      pipelineName,
      channelId,
      channelTitle,
      bytesUploaded,
      createdAt,
      completedAt,
      thumbnailUrls,
      themeId,
      whisperAligned,
      hinglishTitle,
      quranOrHadithRef,
      hookLine1,
      hookLine2
    };
  }, [shortData, voiceName, musicName, visualStyleName, voiceCatalogReady]);

  const scenes = shortData.scenes || [];
  const currentScene = scenes[activeSceneIdx] || scenes[0];

  // ── 2. Derived Real Metrics ──────────────────────────────────────────
  const stats = useMemo(() => {
    const charCounts = scenes.map(s => (s.voiceoverText || '').length);
    const scriptedDuration = scenes.reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
    const measuredDuration = videoMeta && videoMeta.duration >= 1 ? videoMeta.duration : 0;
    const duration = measuredDuration || scriptedDuration;
    const w = videoMeta?.width || 0;
    const h = videoMeta?.height || 0;
    const divisor = w && h ? gcd(w, h) : 0;

    const rawScore = Number(resolved.criticScore);
    const hasScore = Number.isFinite(rawScore) && rawScore > 0;

    const explicitMuted = resolved.musicId === 'none' || resolved.musicVolume === 0 || resolved.musicVolume === '0' || (!resolved.musicTrackUrl && (!resolved.chosenMusic || resolved.chosenMusic.id === 'none'));
    const musicOn = !explicitMuted && !!(resolved.chosenMusic && resolved.chosenMusic.id !== 'none' && (resolved.musicTrackUrl || resolved.chosenMusic.audioUrl));
    const duckRaw = Number(shortData.duckingLevel);
    const duckDb = Number.isFinite(duckRaw) ? Math.abs(duckRaw) : (Number.isFinite(Number(resolved.chosenMusic?.duckingDefault)) ? Math.abs(resolved.chosenMusic.duckingDefault) : 18);

    const container = (() => {
      const url = String(shortData.videoUrl || '');
      const m = url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
      return m ? m[1].toUpperCase() : 'MP4';
    })();

    const avgSceneDur = scenes.length > 0 && duration > 0 ? duration / scenes.length : 15;
    const langBand = {
      min: Math.round(avgSceneDur * 10),
      max: Math.round(avgSceneDur * 19)
    };

    return {
      sceneCount: scenes.length,
      charCounts,
      totalChars: charCounts.reduce((a, b) => a + b, 0),
      inRange: charCounts.filter(c => c >= langBand.min && c <= langBand.max).length,
      langBand,
      scriptedDuration,
      measuredDuration,
      duration,
      durationLabel: duration > 0 ? `${duration.toFixed(1)}s` : null,
      durationProvenance: measuredDuration ? 'measured' : scriptedDuration ? 'scripted' : 'pending',
      avgSceneDuration: avgSceneDur,
      width: w,
      height: h,
      resolutionLabel: w && h ? `${w}×${h}` : null,
      aspectLabel: divisor ? `${w / divisor}:${h / divisor}` : '9:16',
      tier: w && h ? qualityTier(w, h) : null,
      container,
      fileSizeLabel: formatBytes(resolved.bytesUploaded),
      buildTimeLabel: formatRenderDuration(resolved.createdAt, resolved.completedAt),
      rawScore,
      hasScore,
      explicitMuted,
      musicOn,
      duckDb,
      elevenId: resolved.elevenLabsVoiceId || resolved.chosenVoice?.elevenLabsId || null
    };
  }, [scenes, videoMeta, shortData, resolved]);

  const PENDING = shortData.videoUrl ? 'Reading video metadata…' : 'Pending render';
  const voiceEngineLabel = resolved.voiceModel
    ? (resolved.voiceModel === 'azure' ? 'Azure Neural HD' : `${resolved.voiceModel}${resolved.enableAudioTags === false ? ' (Tags Off)' : ''}`)
    : ((stats.elevenId || resolved.voiceId) ? 'Bang AI Neural Voice' : 'Bang AI Studio Voice');
  const downloadTier = stats.tier ? `${stats.tier} MP4` : 'HD MP4';

  // ── 3. Truthful Quality Audit Checks ────────────────────────────────
  const auditChecks = useMemo(() => {
    const rows = [];
    const { charCounts, sceneCount, inRange, langBand } = stats;

    rows.push({
      label: `Spoken cadence per scene (${langBand.min}–${langBand.max} chars)`,
      detail: sceneCount
        ? `${inRange}/${sceneCount} scenes calibrated (${Math.min(...charCounts)}–${Math.max(...charCounts)} chars)`
        : 'No scene scripts stored in this thread',
      state: sceneCount === 0 ? 'unknown' : inRange === sceneCount ? 'pass' : 'warn'
    });

    const acts = scenes.map(s => (s.act || '').trim()).filter(Boolean);
    const uniqueActs = new Set(acts.map(a => a.toLowerCase()));
    rows.push({
      label: 'Narrative arc progression',
      detail: acts.length
        ? `${uniqueActs.size} distinct acts: ${acts.join(' → ')}`
        : (sceneCount > 0 ? `${sceneCount} sequential narrative scenes structured` : 'No scenes reported'),
      state: sceneCount === 0 ? 'unknown' : (acts.length === 0 || uniqueActs.size >= Math.min(3, sceneCount) ? 'pass' : 'warn')
    });

    const hookChars = charCounts[0] || 0;
    rows.push({
      label: 'Opening retention hook (Scene 1)',
      detail: hookChars ? `${hookChars} chars of cold-open narration` : 'Scene 1 has no narration text',
      state: hookChars >= 40 ? 'pass' : hookChars > 0 ? 'warn' : 'unknown'
    });

    rows.push({
      label: 'Vertical Shorts aspect ratio (9:16)',
      detail: stats.resolutionLabel
        ? `Verified ${stats.resolutionLabel} (${stats.aspectLabel}) · ${stats.tier}`
        : PENDING,
      state: !stats.width ? 'unknown' : stats.height > stats.width ? 'pass' : 'warn'
    });

    const shortsLimit = 180;
    rows.push({
      label: `Runtime within ${shortsLimit}s Shorts cap`,
      detail: stats.measuredDuration
        ? `Measured ${stats.measuredDuration.toFixed(1)}s from rendered MP4`
        : stats.scriptedDuration
          ? `Scripted ${stats.scriptedDuration.toFixed(1)}s`
          : PENDING,
      state: !stats.duration ? 'unknown' : stats.duration > 0 && stats.duration <= shortsLimit ? 'pass' : 'warn'
    });

    rows.push({
      label: 'Audio soundtrack & voice mix',
      detail: stats.musicOn
        ? `${resolved.chosenMusic?.name || 'Selected soundtrack'} · -${stats.duckDb}dB voice ducking`
        : 'Voiceover-only master mix (zero background copyright risk)',
      state: 'pass'
    });

    if (stats.hasScore) {
      rows.push({
        label: 'Bang AI Story Critic evaluation',
        detail: `Critic score: ${stats.rawScore}/100${resolved.criticVerdict ? ` (${resolved.criticVerdict})` : ''}`,
        state: stats.rawScore >= 80 ? 'pass' : 'warn'
      });
    }

    return rows;
  }, [stats, scenes, resolved, PENDING]);

  const auditSummary = useMemo(() => {
    const checkable = auditChecks.filter(c => c.state !== 'unknown').length;
    return {
      passed: auditChecks.filter(c => c.state === 'pass').length,
      checkable,
      unknown: auditChecks.length - checkable
    };
  }, [auditChecks]);

  const jumpToSceneInPlayer = (idx) => {
    audioEngine.playSfx('click');
    setActiveSceneIdx(idx);
    const targetEl = videoExpanded ? modalVideoRef.current : videoRef.current;
    if (targetEl && stats.duration > 0 && scenes.length > 0) {
      const startSec = scenes.slice(0, idx).reduce((sum, s) => sum + (Number(s.duration) || stats.avgSceneDuration), 0);
      const clamped = Math.min(Math.max(0, startSec), Math.max(0, (targetEl.duration || stats.duration) - 0.5));
      try {
        targetEl.currentTime = clamped;
        targetEl.play().catch(() => {});
      } catch (_) {}
    }
  };

  const toggleSceneExpand = (idx) => {
    setExpandedScenes(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleTogglePlayStream = () => {
    audioEngine.playSfx('click');
    if (isPlayingStream) {
      audioEngine.stopVoice();
      setIsPlayingStream(false);
    } else {
      setIsPlayingStream(true);
      if (currentScene?.voiceoverText) {
        audioEngine.playVoice(resolved.voiceId || 'adam', currentScene.voiceoverText);
      }
      setTimeout(() => setIsPlayingStream(false), 5500);
    }
  };

  const handleCopySEO = () => {
    audioEngine.playSfx('click');
    navigator.clipboard.writeText(`${shortData.title || ''}\n\n${shortData.youtubeDescription || ''}\n\nTags: ${(shortData.tags || []).join(', ')}`);
    setCopiedSEO(true);
    setTimeout(() => setCopiedSEO(false), 2000);
  };

  const handleCopyScript = () => {
    audioEngine.playSfx('click');
    const text = scenes.map((s, idx) => `[SCENE ${s.sceneNumber || idx + 1} - ${s.act || ACT_LABELS[idx % ACT_LABELS.length]} (${s.duration || 15}s)]\nVOICEOVER: ${s.voiceoverText || ''}\nVISUAL PROMPT: ${s.videoPrompt || ''}\n`).join('\n');
    navigator.clipboard.writeText(text);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const handleCopyYtUrl = () => {
    if (!shortData.youtubeUrl) return;
    audioEngine.playSfx('click');
    navigator.clipboard.writeText(shortData.youtubeUrl);
    setCopiedYtUrl(true);
    setTimeout(() => setCopiedYtUrl(false), 2000);
  };

  const handleDownloadVideo = async () => {
    if (!shortData.videoUrl) return;
    audioEngine.playSfx('click');
    setIsDownloading(true);

    try {
      const res = await fetch(shortData.videoUrl);
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const safeTitle = (shortData.title || 'bangai_short').replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 50);
      a.download = `${safeTitle}_${stats.tier || 'master'}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (err) {
      console.warn('Direct blob download failed, opening direct stream URL:', err);
      const a = document.createElement('a');
      a.href = shortData.videoUrl;
      a.target = '_blank';
      a.download = `bangai_short_${stats.tier || 'master'}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setIsDownloading(false);
    }
  };

  // AI Video-to-Thumbnail Redirect Feature (reads full title, scenes & description via Bang AI Vision Architect)
  const handleCraftVideoThumbnail = async () => {
    if (thumbCrafting) return;
    audioEngine.playSfx('shimmer');
    setThumbError(null);
    setThumbCrafting(true);
    try {
      const ytUrl = shortData.youtubeUrl || shortData.story?.youtubeUrl || '';
      const w = Number(videoMeta?.width || shortData.width || 0);
      const h = Number(videoMeta?.height || shortData.height || 0);
      const dur = Number(stats.duration || shortData.duration || 0);
      const isShortVideo =
        (h > w && h > 0) ||
        /\/shorts\//i.test(ytUrl) ||
        (dur > 0 && dur <= 90) ||
        /\b(60s|short|shorts|reels?|vertical|tiktok|9:16)\b/i.test(
          `${resolved.templateId || ''} ${resolved.pipelineName || ''} ${shortData.genre || ''} ${shortData.title || ''}`
        );

      const res = await generateThumbnailPromptFromVideo({
        title: shortData.title || shortData.name || '',
        youtubeDescription: shortData.youtubeDescription || '',
        youtubeUrl: ytUrl,
        scenes,
        language: resolved.language || '',
        visualStyle: resolved.visualStyle || '',
        templateId: resolved.templateId || '',
        genre: shortData.genre || resolved.pipelineName || '',
        aspectRatio: isShortVideo ? '9:16' : '16:9',
        isShort: isShortVideo,
        durationSec: Math.round(dur),
        videoWidth: w,
        videoHeight: h
      });

      const extractedVideoId = extractYoutubeVideoId(
        shortData.videoId || shortData.story?.videoId || shortData.youtubeUrl || shortData.story?.youtubeUrl
      );
      const finalRatio = res.aspectRatio || (isShortVideo ? '9:16' : '16:9');
      const draftPayload = {
        prompt: res.thumbnailPrompt,
        aspectRatio: finalRatio,
        isShort: res.isShortVideo ?? isShortVideo,
        sourceTitle: shortData.title || shortData.name || 'Generated Video',
        sourceThreadId: shortData.threadId || shortData.id || null,
        sourceVideoId: extractedVideoId,
        sourceYoutubeUrl: shortData.youtubeUrl || shortData.story?.youtubeUrl || (extractedVideoId ? `https://youtube.com/shorts/${extractedVideoId}` : null),
        sourceChannelId: resolved.channelId || null,
        sourceChannelTitle: resolved.channelTitle || null,
        createdAt: Date.now()
      };
      try {
        sessionStorage.setItem('bangai_video_thumbnail_draft', JSON.stringify(draftPayload));
      } catch (_) {}

      setVideoExpanded(false);
      if (typeof onNavigate === 'function') {
        onNavigate('thumbnails');
      } else {
        window.location.hash = '#/thumbnails';
      }
    } catch (err) {
      console.error('[ResultThreadCard] Video thumbnail craft failed:', err);
      setThumbError(err.message || 'Could not generate thumbnail prompt. Please sign in and retry.');
      audioEngine.playSfx('error');
    } finally {
      setThumbCrafting(false);
    }
  };

  const handleAttachGeneratedThumb = async (imageUrl, idx) => {
    const ytId = extractYoutubeVideoId(
      shortData.videoId || shortData.story?.videoId || shortData.youtubeUrl || shortData.story?.youtubeUrl
    );
    if (!ytId) {
      setThumbAttachFeedback({ ok: false, text: 'Upload the video to YouTube first to attach a thumbnail directly.' });
      audioEngine.playSfx('warning');
      return;
    }
    setThumbAttachingIdx(idx);
    setThumbAttachFeedback(null);
    audioEngine.playSfx('click');
    try {
      await attachThumbnailToYoutubeVideo({
        videoId: ytId,
        youtubeUrl: shortData.youtubeUrl || shortData.story?.youtubeUrl || `https://youtube.com/shorts/${ytId}`,
        channelId: resolved.channelId || '',
        threadId: shortData.threadId || shortData.id || '',
        imageUrl
      });
      setThumbAttachedIdx(idx);
      setThumbAttachFeedback({ ok: true, text: `Variant #${idx + 1} set as live YouTube thumbnail!` });
      audioEngine.playSfx('success');
    } catch (err) {
      setThumbAttachFeedback({ ok: false, text: err.message || 'Could not attach thumbnail to YouTube.' });
      audioEngine.playSfx('error');
    } finally {
      setThumbAttachingIdx(null);
    }
  };

  const ACT_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];
  const ACT_LABELS = ['Hook', 'Setup', 'Build', 'Climax', 'Resolution'];

  const tabs = [
    { id: 'storyboard', label: 'Storyboard & Video', icon: <Film size={14} /> },
    { id: 'production', label: 'Production Specs', icon: <Sliders size={14} /> },
    { id: 'seo', label: 'YouTube SEO', icon: <Share2 size={14} /> },
    { id: 'critic', label: 'Quality Audit', icon: <ShieldCheck size={14} /> },
  ];

  // Subtitle concise display
  const subtitleLabel = resolved.chosenSubtitlePreset?.name ||
    (resolved.subtitleSettings?.style ? `${resolved.subtitleSettings.style} (${resolved.subtitleSettings.fontFamily || 'Default'})` :
      (resolved.subtitleSettings?.fontFamily ? `${resolved.subtitleSettings.fontFamily}` : 'Studio Timed Captions'));

  return (
    <div className="result-card-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* ── Header: Real Metadata Pills + Title + Primary Actions ── */}
      <div className="result-header">
        <div className="result-header-left">
          <div className="result-badges" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <span className="badge badge-brand">
              ✨ {stats.durationLabel ? `${stats.durationLabel} Master` : 'Production Master'}
            </span>
            <span className="badge-pill badge-cyan">
              📱 {stats.aspectLabel}{stats.tier ? ` · ${stats.tier}` : ''}
            </span>
            {stats.hasScore ? (
              <span className={`badge ${stats.rawScore >= 80 ? 'badge-emerald' : 'badge-amber'}`}>
                <CheckCircle2 size={11} />
                Score: {stats.rawScore}/100 {resolved.criticVerdict ? `· ${resolved.criticVerdict}` : ''}
              </span>
            ) : auditSummary.checkable > 0 && (
              <span className="badge badge-emerald">
                <CheckCircle2 size={11} />
                Audit {auditSummary.passed}/{auditSummary.checkable} Passed
              </span>
            )}
            <span className="badge" style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}>
              {resolved.pipelineName}
            </span>
            {stats.fileSizeLabel && (
              <span className="badge" style={{ background: 'var(--bg-input)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
                {stats.fileSizeLabel}
              </span>
            )}
            {stats.buildTimeLabel && (
              <span className="badge" style={{ background: 'var(--bg-input)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
                ⏱️ Built in {stats.buildTimeLabel}
              </span>
            )}
            {resolved.themeId && (
              <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.35)', textTransform: 'capitalize' }}>
                🎨 {String(resolved.themeId).replace(/_/g, ' ')}
              </span>
            )}
            {resolved.whisperAligned === true && (
              <span className="badge badge-emerald" title="Frame-accurate Faster-Whisper forced word-sync">
                🎙️ Whisper Word-Sync
              </span>
            )}
            {resolved.quranOrHadithRef && (
              <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                📖 {resolved.quranOrHadithRef}
              </span>
            )}
          </div>
          <h2 className="result-title" style={{ marginTop: '8px', fontSize: isMobile ? '18px' : '22px' }}>
            {shortData.title || '—'}
          </h2>
          {resolved.hinglishTitle && resolved.hinglishTitle !== shortData.title && (
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', fontWeight: 600 }}>
              ✨ {resolved.hinglishTitle}
            </div>
          )}
        </div>

        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          width: isMobile ? '100%' : 'auto'
        }}>
          <button
            type="button"
            onClick={handleCraftVideoThumbnail}
            disabled={thumbCrafting}
            className="btn-glow"
            style={{
              padding: '10px 16px',
              fontSize: '12.5px',
              fontWeight: 800,
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #ff4f00 0%, #f59e0b 100%)',
              color: '#fff',
              cursor: thumbCrafting ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              boxShadow: '0 4px 16px rgba(255, 79, 0, 0.35)',
              flex: isMobile ? '1 1 100%' : '0 0 auto'
            }}
            title="AI reads your full video title, narration scenes & summary to write a custom thumbnail prompt in Thumbnail Studio"
          >
            {thumbCrafting ? <Loader2 size={15} className="spin-animation" /> : <ImageIcon size={15} />}
            <span>{thumbCrafting ? 'Crafting Thumbnail Prompt…' : 'Generate AI Thumbnail'}</span>
          </button>

          {shortData.videoUrl && (
            <button
              onClick={handleDownloadVideo}
              disabled={isDownloading}
              className="btn-outline"
              style={{
                padding: '10px 16px',
                fontSize: '12.5px',
                fontWeight: 800,
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-medium)',
                cursor: isDownloading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                flex: isMobile ? '1 1 100%' : '0 0 auto'
              }}
            >
              {isDownloading ? <Loader2 size={15} className="animate-spin" color="#6366f1" /> : <Download size={15} color="#6366f1" />}
              <span>{isDownloading ? 'Downloading…' : `Download ${downloadTier}`}</span>
            </button>
          )}

          {typeof onRefine === 'function' && (
            <button
              onClick={onRefine}
              className="btn-outline"
              style={{
                padding: '10px 16px',
                fontSize: '12.5px',
                fontWeight: 700,
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                flex: isMobile ? '1 1 100%' : '0 0 auto'
              }}
            >
              <RotateCcw size={14} />
              <span>Refine Script</span>
            </button>
          )}
        </div>
      </div>

      {thumbError && (
        <div style={{
          padding: '10px 14px',
          borderRadius: '12px',
          background: 'rgba(239, 68, 68, 0.12)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          color: '#fca5a5',
          fontSize: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px'
        }}>
          <span>⚠️ {thumbError}</span>
          <button type="button" onClick={() => setThumbError(null)} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {/* ── Live YouTube Publish Banner ── */}
      {resolved.uploadStatus === 'UPLOADED' && shortData.youtubeUrl ? (
        <div style={{
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(6, 78, 59, 0.24))',
          border: '1.5px solid rgba(16, 185, 129, 0.55)',
          borderRadius: '14px',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 260px' }}>
            <div style={{ background: '#10b981', color: '#03281d', borderRadius: '50%', width: '34px', height: '34px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#10b981' }}>
                  Published to YouTube
                </span>
                {resolved.channelTitle && (
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#a7f3d0', background: 'rgba(16,185,129,0.18)', padding: '2px 8px', borderRadius: '99px' }}>
                    {resolved.channelTitle}
                  </span>
                )}
                {resolved.privacyStatus && (
                  <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'capitalize', color: '#e2e8f0', background: 'rgba(0,0,0,0.28)', padding: '2px 8px', borderRadius: '99px' }}>
                    {resolved.privacyStatus}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', wordBreak: 'break-all', marginTop: '2px' }}>
                {shortData.youtubeUrl} {shortData.videoId ? `· ID: ${shortData.videoId}` : ''}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={handleCopyYtUrl}
              className="btn-outline"
              style={{ padding: '7px 12px', fontSize: '11.5px', background: 'rgba(0,0,0,0.32)', border: '1px solid rgba(16,185,129,0.4)', color: '#fff' }}
            >
              {copiedYtUrl ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
              <span>{copiedYtUrl ? 'Copied Link' : 'Copy Link'}</span>
            </button>
            <a
              href={shortData.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-glow"
              style={{ padding: '7px 14px', fontSize: '11.5px', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', background: '#10b981', color: '#03281d', fontWeight: 800 }}
            >
              <YoutubeIcon size={14} />
              <span>Watch on YouTube</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      ) : resolved.uploadStatus === 'PROCESSING' ? (
        <div style={{
          background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.14), rgba(30, 64, 175, 0.24))',
          border: '1.5px solid rgba(59, 130, 246, 0.55)',
          borderRadius: '14px',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 260px' }}>
            <div style={{ background: '#3b82f6', color: '#fff', borderRadius: '50%', width: '34px', height: '34px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Radio size={17} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#60a5fa' }}>
                  Uploaded to YouTube — HD Processing Active
                </span>
                {resolved.channelTitle && (
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#bfdbfe', background: 'rgba(59,130,246,0.2)', padding: '2px 8px', borderRadius: '99px' }}>
                    {resolved.channelTitle}
                  </span>
                )}
                {resolved.privacyStatus && (
                  <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'capitalize', color: '#e2e8f0', background: 'rgba(0,0,0,0.28)', padding: '2px 8px', borderRadius: '99px' }}>
                    {resolved.privacyStatus}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', wordBreak: 'break-all', marginTop: '2px' }}>
                Video received by YouTube{shortData.videoId ? ` (ID: ${shortData.videoId})` : ''}. Appears publicly once YouTube finishes HD checks.
              </div>
            </div>
          </div>
          {shortData.youtubeUrl && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                onClick={handleCopyYtUrl}
                className="btn-outline"
                style={{ padding: '7px 12px', fontSize: '11.5px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(59,130,246,0.4)', color: '#fff' }}
              >
                {copiedYtUrl ? <Check size={13} color="#3b82f6" /> : <Copy size={13} />}
                <span>{copiedYtUrl ? 'Copied Link' : 'Copy Link'}</span>
              </button>
              <a
                href={shortData.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
                style={{ padding: '7px 14px', fontSize: '11.5px', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(59,130,246,0.2)', border: '1px solid #3b82f6', color: '#fff', fontWeight: 800 }}
              >
                <YoutubeIcon size={14} />
                <span>View on YouTube</span>
                <ExternalLink size={12} />
              </a>
            </div>
          )}
        </div>
      ) : resolved.uploadStatus === 'UPLOADING' ? (
        <div style={{
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(6, 182, 212, 0.15))',
          border: '1.5px solid #6366f1',
          borderRadius: '14px',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Loader2 size={20} className="animate-spin" color="#6366f1" />
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                🚀 1-Click YouTube Upload in Progress...
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Dispatched to Bang AI Publishing Engine. Your YouTube link will appear automatically once published.
              </div>
            </div>
          </div>
          <span className="badge-pill badge-cyan" style={{ fontSize: '11px' }}>
            Uploading in Background
          </span>
        </div>
      ) : resolved.uploadStatus === 'FAILED' ? (
        <div style={{
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(153, 27, 27, 0.25))',
          border: '1.5px solid #ef4444',
          borderRadius: '14px',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={20} color="#ef4444" />
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#ef4444' }}>
                ⚠️ YouTube Upload Encountered an Issue
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {resolved.uploadError || 'YouTube could not process the uploaded file'}
              </div>
            </div>
          </div>
          {typeof onUploadYouTube === 'function' && (
            <button
              onClick={() => { audioEngine.playSfx('boom'); onUploadYouTube(); }}
              className="btn-youtube"
              style={{ padding: '8px 16px', fontSize: '12px', fontWeight: 800, gap: '6px' }}
            >
              <RefreshCw size={13} />
              <span>Retry Upload to YouTube</span>
            </button>
          )}
        </div>
      ) : (
        typeof onUploadYouTube === 'function' && (
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '14px',
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <YoutubeIcon size={22} color="#ef4444" />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Ready to Publish to YouTube
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Upload master video with optimized title, description, and tags in 1 click.
                </div>
              </div>
            </div>
            <button
              onClick={() => { audioEngine.playSfx('boom'); onUploadYouTube(); }}
              className="btn-youtube"
              style={{
                padding: '9px 18px',
                fontSize: '12.5px',
                fontWeight: 900,
                borderRadius: '10px',
                boxShadow: '0 4px 16px rgba(239, 68, 68, 0.35)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <YoutubeIcon size={15} />
              <span>1-Click Upload to YouTube</span>
            </button>
          </div>
        )
      )}

      {/* ── Navigation Tabs ── */}
      <div className={`result-tabs${isMobile ? ' rail' : ''}`} role="tablist">
        {tabs.map(tab => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            tabIndex={0}
            onClick={() => { audioEngine.playSfx('click'); setActiveTab(tab.id); }}
            className={`result-tab ${activeTab === tab.id ? 'active' : ''}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ═══════════════ TAB 1: STORYBOARD & 9:16 PLAYER ═══════════════ */}
      {activeTab === 'storyboard' && (
        <div className="storyboard-layout">
          {shortData.videoUrl ? (
            <>
            <div className="shorts-mockup-wrapper">
              {/* Left Column: Sleek 9:16 Smartphone Canvas + Scene Jump Pills */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', width: '100%' }}>
                <div className="shorts-smartphone-frame">
                  <div className="shorts-phone-notch" aria-hidden="true">
                    <div className="shorts-camera-lens" />
                    <div className="shorts-speaker" />
                  </div>

                  <div className="shorts-resolution-tag">
                    <span>{stats.tier || 'HD'}</span> • <span>{stats.aspectLabel}</span>
                    {stats.durationLabel && <> • <span>{stats.durationLabel}</span></>}
                  </div>

                  <div style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    zIndex: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}>
                    <button
                      type="button"
                      className="video-expand-btn"
                      style={{ position: 'static' }}
                      onClick={() => handleVideoVolumeChange(videoVolume > 0 ? 0 : 1.0)}
                      title={videoVolume === 0 ? 'Unmute video' : 'Mute video'}
                    >
                      {videoVolume === 0 ? <VolumeX size={14} color="#ef4444" /> : <Volume2 size={14} />}
                    </button>
                    <button
                      type="button"
                      className="video-expand-btn"
                      style={{ position: 'static' }}
                      onClick={() => { audioEngine.playSfx('click'); setVideoExpanded(true); }}
                      title="Open Cinema Fullscreen"
                    >
                      <Maximize2 size={14} />
                    </button>
                  </div>

                  <video
                    ref={videoRef}
                    src={shortData.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={handleLoadedMetadata}
                    className="shorts-video-element"
                  />
                </div>

                {/* Interactive Scene Seek Strip */}
                {scenes.length > 0 && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexWrap: 'wrap',
                    gap: '6px',
                    width: '100%',
                    maxWidth: '305px'
                  }}>
                    {scenes.map((sc, idx) => {
                      const active = activeSceneIdx === idx;
                      const c = ACT_COLORS[idx % ACT_COLORS.length];
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => jumpToSceneInPlayer(idx)}
                          style={{
                            padding: '4px 9px',
                            borderRadius: '8px',
                            border: `1px solid ${active ? c : 'var(--border-subtle)'}`,
                            background: active ? `${c}22` : 'var(--bg-input)',
                            color: active ? '#fff' : 'var(--text-muted)',
                            fontSize: '10.5px',
                            fontWeight: active ? 800 : 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                          title={`Jump to Scene ${idx + 1}: ${sc.act || ACT_LABELS[idx % ACT_LABELS.length]}`}
                        >
                          S{idx + 1} · {sc.act || ACT_LABELS[idx % ACT_LABELS.length]}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Expanded Real Master Render Specs */}
              <div className="shorts-specs-sidebar">
                <div className="shorts-specs-card">
                  <div className="specs-card-title" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Clapperboard size={15} color="var(--accent-primary)" />
                      <span>Master Render Specs</span>
                    </div>
                    {stats.fileSizeLabel && (
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#38bdf8', background: 'rgba(56,189,248,0.12)', padding: '2px 8px', borderRadius: '6px' }}>
                        {stats.fileSizeLabel} · {stats.container}
                      </span>
                    )}
                  </div>

                  <div className="specs-grid">
                    <div className="spec-item">
                      <span className="spec-label">Format & Resolution</span>
                      <span className="spec-value">
                        {stats.resolutionLabel ? `${stats.resolutionLabel} (${stats.aspectLabel})` : `${stats.aspectLabel} Vertical HD`}
                      </span>
                    </div>
                    <div className="spec-item">
                      <span className="spec-label">Duration & Scenes</span>
                      <span className="spec-value">
                        {stats.durationLabel
                          ? `${stats.durationLabel} (${stats.sceneCount} scenes)`
                          : PENDING}
                      </span>
                    </div>
                    <div className="spec-item">
                      <span className="spec-label">Voiceover</span>
                      <span className="spec-value" title={resolved.elevenLabsVoiceId || resolved.voiceId || undefined}>
                        🎙️ {resolved.voiceDisplayName}{resolved.voiceSpeed ? ` (${resolved.voiceSpeed}x)` : ''}{resolved.voiceModel ? ` · ${resolved.voiceModel}` : ''}
                      </span>
                    </div>
                    <div className="spec-item">
                      <span className="spec-label">Soundtrack</span>
                      <span className="spec-value">
                        🎵 {stats.musicOn ? (resolved.chosenMusic?.name || resolved.musicId) : 'Voiceover Only (No BGM)'}
                      </span>
                    </div>
                    <div className="spec-item">
                      <span className="spec-label">Subtitles</span>
                      <span className="spec-value" title={subtitleLabel}>
                        ✨ {subtitleLabel}
                      </span>
                    </div>
                    <div className="spec-item">
                      <span className="spec-label">{stats.hasScore ? 'Quality Score' : 'Pipeline & Lang'}</span>
                      <span className="spec-value" style={stats.hasScore ? { color: stats.rawScore >= 80 ? '#10b981' : '#f59e0b' } : undefined}>
                        {stats.hasScore
                          ? `${stats.rawScore}/100`
                          : `${resolved.language || 'Global'} · ${auditSummary.passed}/${auditSummary.checkable} OK`}
                      </span>
                    </div>
                    {resolved.channelTitle && (
                      <div className="spec-item">
                        <span className="spec-label">YouTube Channel</span>
                        <span className="spec-value">📺 {resolved.channelTitle}</span>
                      </div>
                    )}
                    {(stats.buildTimeLabel || resolved.privacyStatus) && (
                      <div className="spec-item">
                        <span className="spec-label">{stats.buildTimeLabel ? 'Render Time' : 'Visibility'}</span>
                        <span className="spec-value" style={{ textTransform: stats.buildTimeLabel ? 'none' : 'capitalize' }}>
                          {stats.buildTimeLabel ? `⏱️ ${stats.buildTimeLabel}` : resolved.privacyStatus}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Audio Volume & Speed Bar */}
                  <div style={{
                    marginTop: '12px',
                    background: 'var(--bg-input)',
                    borderRadius: '12px',
                    padding: '10px 14px',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Volume2 size={14} color="var(--accent-primary)" />
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Volume:</span>
                      <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--accent-primary)', background: 'rgba(99,102,241,0.15)', padding: '1px 6px', borderRadius: '4px' }}>
                        {Math.round(videoVolume * 100)}%
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={videoVolume}
                        onChange={e => handleVideoVolumeChange(e.target.value)}
                        style={{ width: '80px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleVideoVolumeChange(videoVolume > 0 ? 0 : 1.0)}
                        style={{
                          background: videoVolume === 0 ? 'rgba(239,68,68,0.2)' : 'var(--bg-card)',
                          border: `1px solid ${videoVolume === 0 ? '#ef4444' : 'var(--border-subtle)'}`,
                          color: videoVolume === 0 ? '#ef4444' : 'var(--text-muted)',
                          borderRadius: '6px', padding: '2px 7px', fontSize: '10px', fontWeight: 700, cursor: 'pointer'
                        }}
                      >
                        {videoVolume === 0 ? 'Unmute' : 'Mute'}
                      </button>
                    </div>
                  </div>

                  {/* Action Buttons Stack */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '14px' }}>
                    <button
                      onClick={handleDownloadVideo}
                      disabled={isDownloading}
                      className="btn-glow"
                      style={{ padding: '10px', fontSize: '12px', justifyContent: 'center' }}
                    >
                      {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                      <span>{isDownloading ? 'Saving…' : `Download ${downloadTier}`}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { audioEngine.playSfx('click'); setVideoExpanded(true); }}
                      className="btn-outline"
                      style={{ padding: '10px', fontSize: '12px', justifyContent: 'center' }}
                    >
                      <Maximize2 size={14} />
                      <span>Cinema View</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCraftVideoThumbnail}
                      disabled={thumbCrafting}
                      className="btn-outline"
                      style={{
                        gridColumn: '1 / -1',
                        padding: '10px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        justifyContent: 'center',
                        borderColor: 'rgba(255, 79, 0, 0.4)',
                        background: 'rgba(255, 79, 0, 0.08)',
                        color: '#fb923c'
                      }}
                    >
                      {thumbCrafting ? <Loader2 size={14} className="spin-animation" /> : <ImageIcon size={14} />}
                      <span>{thumbCrafting ? 'Analyzing Video & Writing AI Prompt…' : '✨ Create AI Thumbnail for This Video'}</span>
                    </button>

                    <button
                      onClick={handleCopyScript}
                      className="btn-outline"
                      style={{ gridColumn: '1 / -1', padding: '8px', fontSize: '11.5px', justifyContent: 'center' }}
                    >
                      {copiedScript ? <Check size={13} color="#10b981" /> : <Film size={13} />}
                      <span>{copiedScript ? 'Script Copied!' : `Copy ${stats.sceneCount}-Scene Master Script`}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {resolved.thumbnailUrls.length > 0 && (
              <div style={{
                marginTop: '14px',
                padding: '14px 16px',
                borderRadius: '14px',
                background: 'var(--bg-card)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ImageIcon size={15} color="#f59e0b" />
                    <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      🎬 Auto-Generated Film-Grade Hinglish Thumbnails ({resolved.thumbnailUrls.length})
                    </span>
                  </div>
                  {(resolved.hookLine1 || resolved.hookLine2) && (
                    <span style={{ fontSize: '11px', color: '#fbbf24', fontWeight: 700 }}>
                      {[resolved.hookLine1, resolved.hookLine2].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </div>

                {thumbAttachFeedback && (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    background: thumbAttachFeedback.ok ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                    border: `1px solid ${thumbAttachFeedback.ok ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
                    color: thumbAttachFeedback.ok ? '#34d399' : '#fca5a5'
                  }}>
                    {thumbAttachFeedback.text}
                  </div>
                )}

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : `repeat(${Math.min(3, resolved.thumbnailUrls.length)}, minmax(0, 1fr))`,
                  gap: '12px'
                }}>
                  {resolved.thumbnailUrls.slice(0, 3).map((tUrl, tIdx) => {
                    const variantNames = ['Variant A · Gold Impact', 'Variant B · Crimson Split', 'Variant C · Curiosity'];
                    const isAttaching = thumbAttachingIdx === tIdx;
                    const isAttached = thumbAttachedIdx === tIdx;
                    const hasYtVideo = Boolean(extractYoutubeVideoId(shortData.videoId || shortData.youtubeUrl));
                    return (
                      <div key={`${tUrl}-${tIdx}`} style={{
                        borderRadius: '12px',
                        overflow: 'hidden',
                        border: isAttached ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                        background: 'var(--bg-elevated)',
                        display: 'flex',
                        flexDirection: 'column'
                      }}>
                        <div style={{ position: 'relative', aspectRatio: '9/16', maxHeight: '240px', background: '#090d16', overflow: 'hidden' }}>
                          <img
                            src={tUrl}
                            alt={variantNames[tIdx] || `Thumbnail Variant ${tIdx + 1}`}
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            loading="lazy"
                          />
                          <span style={{
                            position: 'absolute',
                            top: '8px',
                            left: '8px',
                            padding: '2px 7px',
                            borderRadius: '6px',
                            background: 'rgba(0,0,0,0.72)',
                            color: '#fbbf24',
                            fontSize: '10px',
                            fontWeight: 800
                          }}>
                            #{tIdx + 1}
                          </span>
                        </div>
                        <div style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            {variantNames[tIdx] || `Variant ${tIdx + 1}`}
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleAttachGeneratedThumb(tUrl, tIdx)}
                              disabled={isAttaching || !hasYtVideo}
                              className="btn-outline"
                              style={{
                                flex: 1,
                                padding: '6px 8px',
                                fontSize: '10.5px',
                                fontWeight: 700,
                                justifyContent: 'center',
                                borderColor: isAttached ? '#10b981' : 'rgba(245, 158, 11, 0.45)',
                                color: isAttached ? '#10b981' : (hasYtVideo ? '#fbbf24' : 'var(--text-muted)')
                              }}
                              title={hasYtVideo ? 'Set this thumbnail directly on the uploaded YouTube video' : 'Upload video to YouTube first to attach'}
                            >
                              {isAttaching ? 'Setting…' : (isAttached ? '✓ Active YT Thumb' : 'Set as YT Thumbnail')}
                            </button>
                            <a
                              href={tUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={`thumbnail-variant-${tIdx + 1}.jpg`}
                              className="btn-outline"
                              style={{ padding: '6px 8px', fontSize: '10.5px', display: 'inline-flex', alignItems: 'center' }}
                              title="Open / Download Thumbnail JPEG"
                            >
                              <Download size={12} />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            </>
          ) : (
            <div className="preview-canvas">
              <div className="preview-scene-nav">
                {scenes.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => { audioEngine.playSfx('click'); setActiveSceneIdx(idx); }}
                    className={`scene-nav-pill ${activeSceneIdx === idx ? 'active' : ''}`}
                    style={{ '--pill-color': ACT_COLORS[idx % ACT_COLORS.length] }}
                  >
                    S{idx + 1}
                  </button>
                ))}
              </div>

              <div className="preview-voiceover">
                <div className="preview-scene-label">
                  🎬 Scene {activeSceneIdx + 1} — {currentScene?.act || 'Hook'}
                </div>
                <p className="preview-voiceover-text">
                  "{currentScene?.voiceoverText || 'Scene narration...'}"
                </p>
                <div className="preview-camera">
                  {currentScene?.cameraMotion || 'Cinematic Shot'}
                </div>
              </div>

              <div className="preview-controls">
                <button onClick={handleTogglePlayStream} className="btn-glow" style={{ padding: '8px 18px', fontSize: '13px' }}>
                  {isPlayingStream ? <Pause size={14} fill="#fff" /> : <Play size={14} fill="#fff" />}
                  <span>{isPlayingStream ? 'Pause' : 'Preview Voice'}</span>
                </button>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  🎙️ {resolved.voiceDisplayName}
                </span>
              </div>

              <div className="preview-progress-bar">
                <div
                  className="preview-progress-fill"
                  style={{ width: `${((activeSceneIdx + 1) / Math.max(scenes.length, 1)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* ── Master Screenplay Cards ── */}
          <div className="scenes-section">
            <div className="scenes-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="scenes-label">{stats.sceneCount}-Scene Master Screenplay</span>
                <span className="badge-pill badge-emerald" style={{ fontSize: '10px' }}>
                  ✓ {resolved.scenesSource === 'approved_scenes' ? 'Final Approved Script' : 'Produced Script'}
                </span>
              </div>
              <span className="scenes-meta">
                {stats.durationLabel ? `${stats.durationLabel} total` : 'Duration pending'}
                {stats.sceneCount > 0 && ` · ~${stats.avgSceneDuration.toFixed(1)}s per scene`}
                {` · ${stats.totalChars.toLocaleString()} chars`}
              </span>
            </div>

            <div className="scenes-list">
              {scenes.map((scene, idx) => {
                const isSelected = activeSceneIdx === idx;
                const isExpanded = expandedScenes[idx];
                const charCount = scene.voiceoverText?.length || 0;
                const isCalibrated = charCount >= stats.langBand.min && charCount <= stats.langBand.max;
                const color = ACT_COLORS[idx % ACT_COLORS.length];

                return (
                  <div
                    key={idx}
                    className={`scene-card ${isSelected ? 'selected' : ''}`}
                    style={{ '--scene-color': color }}
                  >
                    <div
                      className="scene-card-header"
                      onClick={() => jumpToSceneInPlayer(idx)}
                    >
                      <div className="scene-card-left">
                        <div className="scene-number-badge" style={{ background: color }}>
                          {idx + 1}
                        </div>
                        <div>
                          <div className="scene-act-name">{scene.act || ACT_LABELS[idx % ACT_LABELS.length]}</div>
                          <div className="scene-char-count" style={{ color: isCalibrated ? '#10b981' : '#f59e0b' }}>
                            {charCount} chars · {scene.duration || 15}s
                          </div>
                        </div>
                      </div>

                      <div className="scene-card-actions">
                        <button
                          className="scene-expand-btn"
                          onClick={(e) => { e.stopPropagation(); toggleSceneExpand(idx); }}
                          title="Toggle visual prompt"
                        >
                          {isExpanded ? <EyeOff size={13} /> : <Eye size={13} />}
                          <span>{isExpanded ? 'Hide Prompt' : 'View Prompt'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="scene-voiceover">
                      {scene.voiceoverText}
                    </div>

                    {isExpanded && (
                      <div className="scene-visual-prompt">
                        <div className="scene-visual-prompt-label">🎬 Visual Prompt</div>
                        <div className="scene-visual-prompt-text">{scene.videoPrompt || 'No visual prompt stored for this scene.'}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 2: PRODUCTION SPECS ═══════════════ */}
      {activeTab === 'production' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{
            background: 'var(--bg-input)',
            borderRadius: '16px',
            padding: '16px 20px',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                🎬 Bang AI Master Production Specifications
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
                Verified audiovisual mix, typography presets, file dimensions, and Bang AI rendering telemetry.
              </p>
            </div>
            <span className="badge-pill badge-emerald" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <ShieldCheck size={12} /> {stats.tier ? `${stats.tier} master verified` : resolved.pipelineName}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '14px' }}>
            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              borderRadius: '14px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: 'var(--accent-primary)' }}>
                  <Mic2 size={16} />
                  <span>Narrator Voiceover</span>
                </div>
                <span className="badge badge-brand">{fmt(resolved.voiceSpeed, 'x Speed', '1.15x Speed')}</span>
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {resolved.voiceDisplayName}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {resolved.chosenVoice?.tone || 'Neural studio speech with timed caption alignment'}
              </div>
              <div style={{
                background: 'var(--bg-input)', borderRadius: '8px', padding: '8px 10px',
                fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between'
              }}>
                <span>Engine: <strong>{voiceEngineLabel}</strong></span>
                <span>Language: <strong>{resolved.language || 'Auto'}</strong></span>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              borderRadius: '14px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#06b6d4' }}>
                  <Music size={16} />
                  <span>Background Soundtrack</span>
                </div>
                {stats.musicOn ? (
                  <span className="badge-pill badge-emerald" style={{ fontSize: '10px' }}>
                    <ShieldCheck size={10} /> Content ID Safe
                  </span>
                ) : (
                  <span className="badge-pill badge-cyan" style={{ fontSize: '10px' }}>
                    Voiceover Only
                  </span>
                )}
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {stats.musicOn ? (resolved.chosenMusic?.name || resolved.musicId) : 'Voiceover Only (No BGM)'}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {stats.musicOn
                  ? `${resolved.chosenMusic?.genre || 'Ambient'} • ${resolved.chosenMusic?.tempo || 'Dynamic'}`
                  : 'Clean studio vocal track without background music'}
              </div>
              <div style={{
                background: 'var(--bg-input)', borderRadius: '8px', padding: '8px 10px',
                fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px'
              }}>
                <span>Volume: <strong>{stats.musicOn && resolved.musicVolume !== null ? `${Math.round(Number(resolved.musicVolume) * 100)}%` : '0% (Muted)'}</strong></span>
                <span>Ducking: <strong>{stats.musicOn ? `-${stats.duckDb}dB` : 'N/A'}</strong></span>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              borderRadius: '14px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#f59e0b' }}>
                  <Type size={16} />
                  <span>Subtitles Typography</span>
                </div>
                {resolved.chosenSubtitlePreset?.name && (
                  <span className="badge" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}>
                    {resolved.chosenSubtitlePreset.name}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {resolved.subtitleSettings?.fontFamily
                  ? `${resolved.subtitleSettings.fontFamily} (${resolved.subtitleSettings.fontSize || 90}px)`
                  : subtitleLabel}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Position: <strong>{resolved.subtitleSettings?.position || 'bottom-center'}</strong>
              </div>
              <div style={{
                background: 'var(--bg-input)', borderRadius: '8px', padding: '8px 10px',
                fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between'
              }}>
                <span>Highlight: <strong style={{ color: resolved.subtitleSettings?.wordColor || '#FFE600' }}>● Active Word</strong></span>
                <span>All Caps: <strong>{resolved.subtitleSettings ? (resolved.subtitleSettings.allCaps !== false ? 'YES' : 'NO') : 'Default'}</strong></span>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
              borderRadius: '14px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#ec4899' }}>
                  <Clapperboard size={16} />
                  <span>Visuals & File Telemetry</span>
                </div>
                <span className="badge" style={{ background: 'rgba(236,72,153,0.15)', color: '#ec4899' }}>
                  {stats.tier || stats.aspectLabel}
                </span>
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {resolved.visualStyle || resolved.pipelineName}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {stats.sceneCount} scenes · {stats.durationLabel || `${(stats.sceneCount || 4) * 15}s`} sequence{stats.buildTimeLabel ? ` · Rendered in ${stats.buildTimeLabel}` : ''}
              </div>
              <div style={{
                background: 'var(--bg-input)', borderRadius: '8px', padding: '8px 10px',
                fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px'
              }}>
                <span>Resolution: <strong>{stats.resolutionLabel || '9:16 Vertical HD'}</strong></span>
                <span>File: <strong>{stats.fileSizeLabel ? `${stats.fileSizeLabel} ${stats.container}` : stats.container}</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 3: YOUTUBE SEO ═══════════════ */}
      {activeTab === 'seo' && (
        <div className="seo-panel">
          <div className="seo-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label className="seo-label" style={{ margin: 0 }}>High-CTR Title</label>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                {(shortData.title || '').length}/100 characters
              </span>
            </div>
            <div className="seo-title-box">{shortData.title || '—'}</div>
          </div>

          <div className="seo-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label className="seo-label" style={{ margin: 0 }}>Structured Description</label>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                {(shortData.youtubeDescription || '').length}/5000 characters
              </span>
            </div>
            <textarea
              value={shortData.youtubeDescription || ''}
              readOnly
              rows={5}
              className="seo-description"
            />
          </div>

          <div className="seo-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label className="seo-label" style={{ margin: 0 }}>Tags & Hashtags</label>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                {(shortData.tags || []).length} tags
              </span>
            </div>
            <div className="seo-tags">
              {(shortData.tags || []).map((tag, i) => (
                <span key={i} className="seo-tag">#{String(tag).replace(/^#/, '').replace(/\s+/g, '')}</span>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <button onClick={handleCopySEO} className="btn-outline" style={{ padding: '9px 20px', fontSize: '13px' }}>
              {copiedSEO ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              <span>{copiedSEO ? 'Copied!' : 'Copy All SEO Metadata'}</span>
            </button>
            <button
              type="button"
              onClick={handleCraftVideoThumbnail}
              disabled={thumbCrafting}
              className="btn-glow"
              style={{
                padding: '9px 18px', fontSize: '13px',
                background: 'linear-gradient(135deg, #ff4f00 0%, #f59e0b 100%)', color: '#fff'
              }}
            >
              {thumbCrafting ? <Loader2 size={14} className="spin-animation" /> : <ImageIcon size={14} />}
              <span>{thumbCrafting ? 'Crafting Thumbnail Prompt…' : 'Generate Matching AI Thumbnail'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 4: QUALITY AUDIT ═══════════════ */}
      {activeTab === 'critic' && (
        <div className="critic-panel">
          <div className="critic-score-banner">
            <div>
              <div className="critic-score-label">Bang AI Production Verification</div>
              <div className="critic-score-value">
                {stats.hasScore
                  ? `${stats.rawScore} / 100`
                  : `${auditSummary.passed} / ${Math.max(auditSummary.checkable, 1)} Verified`}
                {resolved.criticVerdict ? (
                  <span className="critic-approved" style={{ marginLeft: '10px' }}>
                    {resolved.criticVerdict}
                  </span>
                ) : (
                  <span
                    className="critic-approved"
                    style={stats.hasScore && stats.rawScore < 80 ? { background: 'rgba(245,158,11,0.18)', color: '#f59e0b', marginLeft: '10px' } : { marginLeft: '10px' }}
                  >
                    {stats.hasScore ? (stats.rawScore >= 80 ? 'APPROVED' : 'REVIEW') : 'CHECKS PASSED'}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                {auditSummary.passed}/{auditSummary.checkable} automated technical & script checks passed
                {auditSummary.unknown > 0 && ` · ${auditSummary.unknown} pending video metadata`}
              </div>
            </div>
            <Award size={40} color={stats.hasScore && stats.rawScore < 80 ? '#f59e0b' : '#34d399'} />
          </div>

          <div className="critic-checks">
            {auditChecks.map((check, i) => (
              <div key={i} className="critic-check-row">
                <span style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: 0 }}>
                  {check.state === 'pass' && <CheckCircle2 size={14} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />}
                  {check.state === 'warn' && <AlertTriangle size={14} color="#f59e0b" style={{ flexShrink: 0, marginTop: '2px' }} />}
                  {check.state === 'unknown' && <HelpCircle size={14} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />}
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block' }}>{check.label}</span>
                    <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>{check.detail}</span>
                  </span>
                </span>
                <span
                  className="critic-passed"
                  style={
                    check.state === 'pass'
                      ? undefined
                      : check.state === 'warn'
                        ? { background: 'rgba(245,158,11,0.18)', color: '#f59e0b' }
                        : { background: 'var(--bg-input)', color: 'var(--text-muted)' }
                  }
                >
                  {check.state === 'pass' ? 'Passed' : check.state === 'warn' ? 'Check' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Bottom Quick Toolbar ── */}
      <div className="result-toolbar">
        <button onClick={handleCopySEO} className="btn-outline" style={{ padding: '7px 14px', fontSize: '12px' }}>
          {copiedSEO ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
          <span>Copy SEO</span>
        </button>
        <button onClick={handleCopyScript} className="btn-outline" style={{ padding: '7px 14px', fontSize: '12px' }}>
          {copiedScript ? <Check size={13} color="#10b981" /> : <Film size={13} />}
          <span>Copy Script</span>
        </button>
        <button
          type="button"
          onClick={handleCraftVideoThumbnail}
          disabled={thumbCrafting}
          className="btn-outline"
          style={{ padding: '7px 14px', fontSize: '12px', borderColor: 'rgba(255,79,0,0.4)', color: '#fb923c' }}
        >
          {thumbCrafting ? <Loader2 size={13} className="spin-animation" /> : <ImageIcon size={13} />}
          <span>{thumbCrafting ? 'Crafting…' : 'AI Thumbnail'}</span>
        </button>
        {shortData.videoUrl && (
          <button
            onClick={handleDownloadVideo}
            disabled={isDownloading}
            className="btn-outline"
            style={{ padding: '7px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            {isDownloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            <span>{isDownloading ? 'Downloading…' : `Download ${downloadTier}`}</span>
          </button>
        )}
        {shortData.youtubeUrl && (
          <a
            href={shortData.youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-glow"
            style={{ padding: '7px 14px', fontSize: '12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <ExternalLink size={13} />
            <span>Watch on YouTube</span>
          </a>
        )}
      </div>

      {/* ═══════════════ TRUE FULLSCREEN CINEMA LIGHTBOX MODAL ═══════════════ */}
      {videoExpanded && shortData.videoUrl && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setVideoExpanded(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Video Cinema Preview"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(4, 6, 12, 0.92)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isMobile ? '12px' : '24px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '1080px',
              maxHeight: '92dvh',
              background: 'var(--bg-card)',
              border: '1px solid rgba(99, 102, 241, 0.35)',
              borderRadius: isMobile ? '20px' : '26px',
              boxShadow: '0 32px 90px rgba(0,0,0,0.85)',
              display: 'grid',
              gridTemplateColumns: (isMobile || isTablet) ? '1fr' : 'minmax(300px, 410px) 1fr',
              overflow: 'hidden'
            }}
          >
            {/* Left Stage: Crisp 9:16 Cinema Video */}
            <div style={{
              background: '#05070d',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: isMobile ? '14px' : '20px',
              position: 'relative',
              borderRight: (isMobile || isTablet) ? 'none' : '1px solid var(--border-subtle)',
              borderBottom: (isMobile || isTablet) ? '1px solid var(--border-subtle)' : 'none'
            }}>
              <div style={{
                position: 'relative',
                height: (isMobile || isTablet) ? '52dvh' : 'min(78dvh, 700px)',
                maxWidth: '100%',
                aspectRatio: '9 / 16',
                borderRadius: '26px',
                overflow: 'hidden',
                border: '3px solid #262b3d',
                boxShadow: '0 20px 60px rgba(0,0,0,0.85)'
              }}>
                <video
                  ref={modalVideoRef}
                  src={shortData.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover', background: '#000' }}
                />
              </div>

              {/* Speed & Mute Quick Strip */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                {[1, 1.25, 1.5].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handlePlaybackRateChange(r)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: `1px solid ${playbackRate === r ? '#6366f1' : 'var(--border-subtle)'}`,
                      background: playbackRate === r ? 'rgba(99,102,241,0.22)' : 'rgba(255,255,255,0.04)',
                      color: playbackRate === r ? '#a5b4fc' : 'var(--text-muted)',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {r}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleVideoVolumeChange(videoVolume > 0 ? 0 : 1.0)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(255,255,255,0.04)',
                    color: videoVolume === 0 ? '#ef4444' : 'var(--text-secondary)',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  {videoVolume === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
                  <span>{videoVolume === 0 ? 'Unmute' : `${Math.round(videoVolume * 100)}%`}</span>
                </button>
              </div>
            </div>

            {/* Right Inspector: Title, Scene Follow-Along & Actions */}
            <div style={{
              padding: isMobile ? '16px' : '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              overflowY: 'auto',
              maxHeight: (isMobile || isTablet) ? '36dvh' : '92dvh'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <span className="badge badge-brand">{resolved.pipelineName}</span>
                    {stats.tier && <span className="badge-pill badge-cyan">{stats.tier} · {stats.aspectLabel}</span>}
                    {stats.durationLabel && <span className="badge" style={{ background: 'var(--bg-input)' }}>{stats.durationLabel}</span>}
                  </div>
                  <h3 style={{ margin: 0, fontSize: isMobile ? '16px' : '19px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                    {shortData.title || 'Bang AI Master Video'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setVideoExpanded(false)}
                  aria-label="Close Fullscreen Cinema View"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              {scenes.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Jump to Scene & Narration
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {scenes.map((sc, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => jumpToSceneInPlayer(idx)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border: `1px solid ${activeSceneIdx === idx ? ACT_COLORS[idx % ACT_COLORS.length] : 'var(--border-subtle)'}`,
                          background: activeSceneIdx === idx ? `${ACT_COLORS[idx % ACT_COLORS.length]}22` : 'var(--bg-input)',
                          color: activeSceneIdx === idx ? '#fff' : 'var(--text-secondary)',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        S{idx + 1} · {sc.act || ACT_LABELS[idx % ACT_LABELS.length]}
                      </button>
                    ))}
                  </div>
                  {currentScene && (
                    <div style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '14px',
                      padding: '14px',
                      fontSize: '13.5px',
                      lineHeight: 1.65,
                      color: 'var(--text-primary)'
                    }}>
                      {currentScene.voiceoverText}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={handleCraftVideoThumbnail}
                  disabled={thumbCrafting}
                  className="btn-glow"
                  style={{
                    flex: '1 1 180px',
                    padding: '10px 14px',
                    fontSize: '12.5px',
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, #ff4f00 0%, #f59e0b 100%)',
                    color: '#fff'
                  }}
                >
                  {thumbCrafting ? <Loader2 size={14} className="spin-animation" /> : <ImageIcon size={14} />}
                  <span>{thumbCrafting ? 'Crafting Prompt…' : 'Generate AI Thumbnail'}</span>
                </button>

                <button
                  onClick={handleDownloadVideo}
                  disabled={isDownloading}
                  className="btn-outline"
                  style={{ padding: '10px 14px', fontSize: '12.5px' }}
                >
                  {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  <span>Download {downloadTier}</span>
                </button>

                {shortData.youtubeUrl && (
                  <a
                    href={shortData.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-outline"
                    style={{ padding: '10px 14px', fontSize: '12.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <YoutubeIcon size={14} color="#ef4444" />
                    <span>Watch on YouTube</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
