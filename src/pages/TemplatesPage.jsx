import React, { useState, useEffect, useRef } from 'react';
import {
  Zap, CheckCircle2, AlertCircle, AlertTriangle, Loader2,
  ChevronDown, ChevronUp, ChevronRight, Mic, Type, Play,
  Square, XCircle, ExternalLink, Cpu, Brain,
  Clapperboard, Mic2, Video, RefreshCw, Film, ArrowRight,
  Sliders, Search, X, Sparkles, Eye, ShieldCheck, Clock, Lock, ShieldAlert,
  Pause, Plus, Trash2, Calendar, ListOrdered, Share2, Check, Download,
  RotateCcw, Globe, Layers, Music
} from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import GenerationThinkingAnimation from '../components/Dashboard/GenerationThinkingAnimation';
import { audioEngine } from '../audio/audioEngine';
import { getAuthToken, openGoogleOAuthPopup, updateStoredUserBilling, verifySession } from '../utils/authClient';
import { fetchPublicBillingCatalog } from '../utils/billingCatalog';
import { VOICES, getVoiceById, DEFAULT_VOICE_MODEL, resolveVoiceModelClient } from '../data/voices';
import { MUSIC_TRACKS, getMusicTrackById } from '../data/musicTracks';
import { SUBTITLE_STYLES } from '../data/subtitleStyles';
import { useDesignStudioCatalog } from '../hooks/useDesignStudioCatalog';
import {
  useVideoSettings,
  resolveEffectiveTemplateSettings,
  resolveAllTemplateSettingsMap,
  getCustomizedTemplateIds
} from '../state/videoSettings';
import { useBreakpoint } from '../hooks/useMediaQuery';
import VoiceSpeedControl from '../components/Studio/VoiceSpeedControl';
import VoiceEngineControls from '../components/Studio/VoiceEngineControls';

const ACTIVE_TEMPLATE_IDS = [
  'world-mysteries',
  'last-24-hours',
  '3am-horror',
  'time-travel-influencer',
  'family-micro-drama',
  'islamic-stories-hindi',
  'islamic-stories-60s',
  'islamic-stories-60s-cinema',
  'what-actually-happens',
  'could-you-survive',
  'kannada-survival-science',
  'kannada-epic-mythology'
];

// O(1) static voice lookup map so card renders never allocate 23,858-element arrays per frame
const STATIC_VOICE_MAP = new Map();
VOICES.forEach((v) => {
  if (v?.id) STATIC_VOICE_MAP.set(String(v.id).toLowerCase(), v);
  if (v?.elevenLabsId) STATIC_VOICE_MAP.set(String(v.elevenLabsId).toLowerCase(), v);
});

function formatResetRemaining(nextResetTime, fallback = '24h') {
  if (!nextResetTime) return fallback;
  const diff = new Date(nextResetTime).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return 'Resetting now...';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${hrs}h ${mins}m ${secs}s`;
}

// Isolated 1-second timer components so ticking never re-renders the entire TemplatesPage tree
const DailyCooldownTicker = React.memo(function DailyCooldownTicker({
  nextResetTime,
  onExpired,
  prefix = '',
  suffix = '',
  compactFirstToken = false,
  fallback = 'Locked'
}) {
  const [text, setText] = useState(() => formatResetRemaining(nextResetTime, fallback));
  const expiredCalledRef = useRef(false);

  useEffect(() => {
    expiredCalledRef.current = false;
    if (!nextResetTime) {
      setText(fallback);
      return;
    }
    const tick = () => {
      const diff = new Date(nextResetTime).getTime() - Date.now();
      if (diff <= 0) {
        setText('Resetting now...');
        if (!expiredCalledRef.current && typeof onExpired === 'function') {
          expiredCalledRef.current = true;
          onExpired();
        }
        return;
      }
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setText(`${hrs}h ${mins}m ${secs}s`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [nextResetTime, fallback, onExpired]);

  const out = compactFirstToken && text ? String(text).split(' ')[0] : text;
  return <>{prefix}{out}{suffix}</>;
});

const RetryCooldownButton = React.memo(function RetryCooldownButton({ canRetryAt, onRetry }) {
  const [secsLeft, setSecsLeft] = useState(() => (
    canRetryAt ? Math.max(0, Math.floor((new Date(canRetryAt).getTime() - Date.now()) / 1000)) : 0
  ));

  useEffect(() => {
    if (!canRetryAt) {
      setSecsLeft(0);
      return;
    }
    const tick = () => {
      setSecsLeft(Math.max(0, Math.floor((new Date(canRetryAt).getTime() - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [canRetryAt]);

  if (secsLeft > 0) {
    return (
      <button
        type="button"
        disabled
        style={{
          padding: '10px 18px', borderRadius: '12px',
          background: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          color: 'var(--text-muted)', fontSize: '13px', fontWeight: 700,
          cursor: 'not-allowed', display: 'flex', alignItems: 'center', gap: '8px'
        }}
      >
        <Clock size={15} />
        <span>Retry in {Math.floor(secsLeft / 60)}:{String(secsLeft % 60).padStart(2, '0')}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      style={{
        padding: '10px 20px', borderRadius: '12px',
        background: 'linear-gradient(135deg, #ff4f00 0%, #ff8700 100%)',
        border: 'none', color: '#ffffff', fontSize: '13px', fontWeight: 800,
        cursor: 'pointer', boxShadow: '0 4px 18px rgba(255, 79, 0, 0.4)',
        display: 'flex', alignItems: 'center', gap: '8px',
        transition: 'transform 0.15s ease'
      }}
    >
      <RefreshCw size={15} />
      <span>Retry Video Generation</span>
    </button>
  );
});

const YouTubeIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" fill="#ef4444" />
    <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="#ffffff" />
  </svg>
);

// Full JSON2Video `voice` speed range (0.50x to 4.00x)
const SPEED_MIN = 0.50;
const SPEED_MAX = 4.00;
const SPEED_DEF = 1.10;
const SPEED_STEP = 0.05;

export const ACTIVE_TEMPLATES = [
  {
    id: 'world-mysteries',
    emoji: '🛸',
    title: 'World Mysteries & Paranormal',
    category: 'mysteries',
    label: 'World Mysteries',
    desc: 'Self-researches unrepeated paranormal mysteries, scripts 5 cinematic scenes, renders photorealistic AI video, and uploads directly to YouTube — zero manual review.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    demoImage: '/template-world-mysteries.jpg',
    videoTitle: "The Bermuda Triangle's Darkest Secret",
    specs: '1080p Ultra HD · 9:16 Vertical · 5 Scenes',
    color: '#6366f1',
    aiBrain: 'Bang AI Narrative Core',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc?si=a5xHNd5fSDyfAny9',
    youtubeId: 'r3LTM0G7BTc'
  },
  {
    id: 'last-24-hours',
    emoji: '⏳',
    title: 'Last 24 Hours [True Stories]',
    category: 'history',
    label: 'True Stories',
    desc: 'Counts down the poignant and dramatic final 24 hours of legendary figures, heroic sacrifices, and historic events with empathetic narration and emotional hooks.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    demoImage: '/template-last-24-hours.jpg',
    videoTitle: 'Princess Diana: The Final 24 Hours',
    specs: '1080p Ultra HD · 9:16 Vertical · 5 Scenes',
    color: '#f59e0b',
    aiBrain: 'Bang AI Narrative Core',
    youtubeUrl: 'https://youtube.com/shorts/1ySvtrgDTnE?si=pMbTnIisLg7ftrg-',
    youtubeId: '1ySvtrgDTnE'
  },
  {
    id: '3am-horror',
    emoji: '👻',
    title: '3-AM Horror & Paranormal',
    category: 'psychology',
    label: 'Horror & Paranormal',
    desc: 'Bone-chilling psychological terror and terrifying 3 AM encounters. Maximum camera movement, eerie suspense, and dark sound design crafted for viral retention.',
    tagline: '75s+ · 5 Scenes · 1080p',
    duration: '75s+',
    scenes: '5 Scenes',
    resolution: '1080p',
    demoImage: '/template-3am-horror.jpg',
    videoTitle: 'The Dyatlov Incident: 3 AM Anomaly',
    specs: '1080p Ultra HD · 9:16 Vertical · 5 Scenes',
    color: '#ef4444',
    aiBrain: 'Bang AI Narrative Core',
    youtubeUrl: 'https://youtube.com/shorts/vOb4jIQkAOY?si=bPQqp7MGmRkW00uF',
    youtubeId: 'vOb4jIQkAOY'
  },
  {
    id: 'time-travel-influencer',
    emoji: '⏳',
    title: 'Time Travel Influencer [Native Voice]',
    category: 'history',
    label: 'POV Vlogger',
    desc: 'High-energy Indian influencer traveling across historical eras, mythic ancient times, and future ages. Pure native in-video character speech with lip-sync and character retention.',
    tagline: '75s · 5 Scenes · 480p · Native Voice',
    duration: '75s',
    scenes: '5 Scenes',
    resolution: '480p',
    demoImage: '/template-time-travel.jpg',
    videoTitle: 'Influencer Lands in Harappa 2500 BC',
    specs: '480p 15s Direct Video · 9:16 Vertical · Native Hindi Dialogue · Character Retention',
    color: '#10b981',
    aiBrain: 'Bang AI Cinema Core',
    badge: '⚡ NATIVE HINDI VOICE',
    isNativeVoice: true,
    youtubeUrl: 'https://www.youtube.com/shorts/Xt0hPq-z7Dk',
    youtubeId: 'Xt0hPq-z7Dk'
  },
  {
    id: 'family-micro-drama',
    emoji: '🎭',
    title: 'Ghar Ki Kahani [Family Drama]',
    category: 'history',
    label: 'Serial Drama',
    desc: 'A serial family micro-drama set in Pune. Five characters, a locked steel tin box, and an elderly grandmother who was once a celebrated stage singer. Realistic live-action with native Hindi dialogue.',
    tagline: '75s · 5 Scenes · 480p · Serial Drama',
    duration: '75s',
    scenes: '5 Scenes',
    resolution: '480p',
    demoImage: '/template-ghar-ki-kahani.jpg',
    videoTitle: 'Ghar Ki Kahani: Ek Pune ka parivaar. Ek steel ki dibbi. Ek purani gayika.',
    specs: '480p 15s Direct Video · 9:16 Vertical · Native Hindi Dialogue · Character Retention',
    color: '#e11d48',
    aiBrain: 'Bang AI Cinema Core',
    badge: '🎭 SERIAL FAMILY DRAMA',
    isNativeVoice: true,
    isFamilyDrama: true,
    badges: ['Serial', 'Hinglish title', 'Devanagari dialogue', 'Native voice', '9:16', '480p'],
    sampleLine: 'Ek Pune ka parivaar. Ek steel ki dibbi. Ek purani gayika.',
    youtubeUrl: 'https://www.youtube.com/shorts/Xt0hPq-z7Dk',
    youtubeId: 'Xt0hPq-z7Dk'
  },
  {
    id: 'islamic-stories-hindi',
    emoji: '🕌',
    title: 'Islamic Stories [Hindi]',
    category: 'islamic',
    label: 'Islamic Stories',
    desc: 'Autonomous 5-scene Hindi Islamic storytelling for YouTube Shorts. Verified Quranic and Sahih Hadith sources, full honorifics, dynamic character lock with luminous sacred rules, and anti-repeat Google Sheet library integration.',
    tagline: '75s · 5 Scenes · 1080p · Islamic Stories',
    duration: '75s',
    scenes: '5 Scenes',
    resolution: '1080p',
    demoImage: '/template-islamic-stories.jpg',
    videoTitle: 'हज़रत सुलेमान अलैहिस्सलाम और चींटियों की वादी',
    specs: '75s Direct Video · 9:16 Vertical · Pure Hindi Dialogue · Character & Luminous Lock',
    color: '#059669',
    aiBrain: 'Bang AI Sacred Story Engine',
    badge: '🕌 ISLAMIC STORIES',
    isIslamicStories: true,
    badges: ['Pure Devanagari', 'Verified Sources', 'Luminous Sacred Rule', 'Character Lock', '9:16', '75s'],
    sampleLine: 'हज़रत सुलेमान अलैहिस्सलाम और चींटियों की वादी का अज़ीम वाक़िया',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc',
    youtubeId: 'r3LTM0G7BTc'
  },
  {
    id: 'islamic-stories-60s',
    emoji: '🕌',
    title: 'Islamic Stories 60s [Hindi]',
    category: 'islamic',
    label: 'Islamic Stories 60s',
    desc: 'Autonomous 4-scene Hindi Islamic storytelling for YouTube Shorts. 60 seconds, verified Quranic and Sahih Hadith sources, full honorifics, luminous sacred rule, anti-repeat library.',
    tagline: '60s · 4 Scenes · 1080p',
    duration: '60s',
    scenes: '4 Scenes',
    resolution: '1080p',
    demoImage: '/template-islamic-stories.jpg',
    videoTitle: '60s Verified Islamic Short (Devanagari Hindi)',
    specs: '60s · 4 Scenes · 1080p · 9:16 Vertical · Hindi',
    color: '#0d9488',
    aiBrain: 'Bang AI Sacred Story Engine',
    badge: '🕌 60S · 4 SCENES',
    isIslamicStories60s: true,
    badges: ['Pure Devanagari', 'Verified Sources', 'Luminous Sacred Rule', 'Anti-Repeat Library', '9:16', '60s · 4 Scenes'],
    sampleLine: 'क़ुरआन और सहीह हदीस पर मबनी 60 सेकंड का मुक़द्दस वाक़िया',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc',
    youtubeId: 'r3LTM0G7BTc'
  },
  {
    id: 'islamic-stories-60s-cinema',
    emoji: '🎬',
    title: 'Islamic Stories 60s — Film-Grade Cinema',
    category: 'islamic',
    label: 'Film-Grade Cinema',
    desc: 'Film-Grade Cinema v3.1 60s pipeline with Live-Action IMAX 65mm historical epic realism, Method 1 speed retiming (zero freeze frames), Part-1/Part-2 continuous Whisper captions, ambient Foley SFX, 4 dynamic lighting themes & 3 Hinglish thumbnails.',
    tagline: '60s · 4 Scenes · Cinema v3.1',
    duration: '60s',
    scenes: '4 Scenes',
    resolution: '480p / 720p',
    visualStyle: 'Live-Action IMAX 65mm Historical Epic Cinema (24fps)',
    demoImage: '/template-islamic-cinema.jpg',
    videoTitle: 'Film-Grade Sacred Short (IMAX 65mm + Whisper v3.1)',
    specs: '60s · 4 Scenes · Whisper v3.1 + Foley · 9:16 Vertical · Hindi',
    color: '#d97706',
    aiBrain: 'Bang AI Cinema Engine v3.1',
    badge: '🎬 FILM-GRADE v3.1',
    isIslamicStories60sCinema: true,
    badges: ['Character Lock', 'Whisper Sync', 'Foley SFX', '4 Dynamic Themes', '3 Hinglish Thumbs', '60s · 4 Scenes'],
    sampleLine: 'फ़िल्म-ग्रेड विज़ुअल और फ़ॉली साउंड के साथ 60 सेकंड का इस्लामी वाक़िया',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc',
    youtubeId: 'r3LTM0G7BTc'
  },
  {
    id: 'what-actually-happens',
    emoji: '🔬',
    title: 'What Actually Happens [3D Simulation]',
    category: 'scifi',
    label: '3D Simulation',
    desc: 'Autonomous 4-scene photorealistic 3D physics & biology simulation Shorts in English (Zack D. Films / Action Lab style) with 16 rapid physics cuts and an anti-repeat curated topic library.',
    tagline: '45s · 4 Scenes · 1080p',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    language: 'English',
    visualStyle: 'Photorealistic 3D Scientific Simulation',
    demoImage: '/template-what-actually-happens.jpg',
    videoTitle: 'How Snakes Replace Their Broken Fangs',
    specs: '45s · 4 Scenes · 16 Physics Cuts · 1080p · 9:16 Vertical · English',
    color: '#06b6d4',
    aiBrain: 'Bang AI Simulation Core',
    badge: '🔬 45S · ENGLISH 3D SIM',
    isWhatActuallyHappens: true,
    badges: ['English 3D Sim', '45s · 4 Scenes', '16 Physics Cuts', 'Random & Custom', '9:16', '1080p'],
    sampleLine: 'How Snakes Replace Their Broken Fangs — 3D cutaway sim',
    youtubeUrl: 'https://www.youtube.com/shorts/_diBDczz3fo',
    youtubeId: '_diBDczz3fo'
  },
  {
    id: 'could-you-survive',
    emoji: '🧭',
    title: 'Could You Survive? [3D Tactical Survival]',
    category: 'survival',
    label: 'Survival & 3D Simulation',
    desc: '4-scene 45s stylized 3D tactical survival simulation Shorts in English (8 cohesive shots) with Random Library (30 verified scenarios) & Custom Topic modes.',
    tagline: '45s · 4 Scenes · 1080p',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    language: 'English',
    visualStyle: 'Stylized 3D CGI Blender Animation (Tactical Survival)',
    demoImage: '/template-could-you-survive.jpg',
    videoTitle: 'Trapped in a Sinking Car Underwater — Tactical Survival',
    specs: '45s · 4 Scenes · 8 Cohesive Shots · 1080p · 9:16 Vertical · English',
    color: '#f97316',
    aiBrain: 'Bang AI Tactical Survival Core',
    badge: '🧭 45S · TACTICAL SURVIVAL',
    isCouldYouSurvive: true,
    badges: ['English 3D Sim', '45s · 4 Scenes', '8 Cohesive Shots', 'Random & Custom', '9:16', '1080p'],
    sampleLine: 'Trapped in a sinking car underwater — 3D tactical survival guide'
  },
  {
    id: 'kannada-survival-science',
    emoji: '🛡️',
    title: 'Kannada Survival & Science [3D Simulation]',
    category: 'survival',
    label: 'Survival & Science (Kannada)',
    desc: 'ನೀವು ಬದುಕುಳಿಯುತ್ತೀರಾ? / ನಿಜವಾಗಿ ಏನಾಗುತ್ತೆ? — 4-scene 45s stylized 3D CGI survival & science physics simulation Shorts in native Kannada (ಕನ್ನಡ) with Bharadwaj narration, Noto Sans Kannada Shorts-safe subtitles, and Random Library + Custom Topic modes.',
    tagline: '45s · 4 Scenes · 1080p',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    language: 'Kannada',
    visualStyle: 'Stylized 3D CGI Blender Animation (Kannada Survival & Science)',
    demoImage: '/template-kannada-survival-science.jpg',
    videoTitle: 'ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ನೀವು ಹೇಗೆ ಬದುಕುಳಿಯುತ್ತೀರಾ? — 3D Simulation',
    specs: '45s · 4 Scenes · 8 Cohesive Shots · 1080p · 9:16 Vertical · ಕನ್ನಡ Only',
    color: '#10b981',
    aiBrain: 'Bang AI Kannada Survival Core',
    badge: '🇮🇳 ಕನ್ನಡ · 45S · 3D CGI',
    isKannadaSurvivalScience: true,
    badges: ['ಕನ್ನಡ 3D Sim', '45s · 4 Scenes', '8 Cohesive Shots', 'Random & Custom', '9:16', '1080p'],
    sampleLine: 'ನೀವು ಬದುಕುಳಿಯುತ್ತೀರಾ? / ನಿಜವಾಗಿ ಏನಾಗುತ್ತೆ?'
  },
  {
    id: 'kannada-epic-mythology',
    emoji: '🔱',
    title: 'Kannada Epic Mythology & Puranas [3D Cinematic]',
    category: 'mythology',
    label: 'Mythology & Puranas (Kannada)',
    desc: 'ಮಹಾಭಾರತ ಮತ್ತು ಪುರಾಣ ರಹಸ್ಯ — 4-scene 45s epic cinematic 3D mythological CGI Shorts in native Kannada (ಕನ್ನಡ) covering Mahabharata, Ramayana, Shiva/Shakti, Dashavatara & Karnataka temple legends with Bharadwaj narration, Noto Sans Kannada Shorts-safe subtitles, and Random Library + Custom Topic modes.',
    tagline: '45s · 4 Scenes · 1080p',
    duration: '45s',
    scenes: '4 Scenes',
    resolution: '1080p',
    language: 'Kannada',
    visualStyle: 'Epic Cinematic 3D Mythological CGI (Mahabharata & Puranas)',
    demoImage: '/template-kannada-epic-mythology.jpg',
    videoTitle: 'ಮಹಾಭಾರತ ಮತ್ತು ಪುರಾಣ ರಹಸ್ಯ — Epic 3D Mythology',
    specs: '45s · 4 Scenes · 8 Cohesive Shots · 1080p · 9:16 Vertical · ಕನ್ನಡ Only',
    color: '#f59e0b',
    aiBrain: 'Bang AI Kannada Mythology Core',
    badge: '🇮🇳 ಕನ್ನಡ · 45S · MYTHOLOGY 3D',
    isKannadaEpicMythology: true,
    badges: ['ಕನ್ನಡ 3D CGI', '45s · 4 Scenes', '8 Cohesive Shots', 'Random & Custom', '9:16', '1080p'],
    sampleLine: 'ಮಹಾಭಾರತ ಮತ್ತು ಪುರಾಣ ರಹಸ್ಯ'
  }
];

export const GHAR_KI_KAHANI_CHARACTERS = [
  { id: 'DADI', name: 'Dadi', role: 'Grandmother (Ex-stage singer)', required: true, avatar: '👵' },
  { id: 'PAPA', name: 'Papa', role: 'Father', required: true, avatar: '👨' },
  { id: 'MUMMY', name: 'Mummy', role: 'Mother', required: true, avatar: '👩' },
  { id: 'DIDI', name: 'Didi', role: 'Elder Daughter', required: true, avatar: '👧' },
  { id: 'CHHOTA', name: 'Chhota', role: 'Younger Son', required: true, avatar: '👦' },
  { id: 'NEIGHBOUR', name: 'Neighbour', role: 'Nosy Neighbour', required: false, avatar: '👀' },
  { id: 'GUEST', name: 'Guest', role: 'Unexpected Visitor', required: false, avatar: '👤' }
];

export const UPCOMING_TEMPLATES = [
  { id: 'ancient-history', emoji: '🏛️', category: 'history', label: 'History & Lore', title: 'Ancient History & Lost Civilizations', desc: 'Deep-dives into forgotten dynasties, ancient monoliths, and lost technological wonders.', duration: '75s+', scenes: '5 Scenes' },
  { id: 'dark-psychology', emoji: '🧠', category: 'psychology', label: 'Dark Psychology', title: 'Dark Psychology & Human Behavior', desc: 'Reveals behavioral quirks, subconscious micro-signals, and persuasion breakdowns.', duration: '60s+', scenes: '4 Scenes' },
  { id: 'cosmic-space', emoji: '🌌', category: 'scifi', label: 'Space & Tech', title: 'Deep Space & Cosmic Wonders', desc: 'Explores black hole anomalies, quantum paradoxes, and deep cosmos discoveries.', duration: '75s+', scenes: '5 Scenes' },
  { id: 'mythical-heists', emoji: '💎', category: 'mysteries', label: 'World Mysteries', title: 'Legendary Heists & Unsolved Enigmas', desc: 'Fast-paced breakdowns of impossible vaults, art heists, and unexplained escapes.', duration: '75s+', scenes: '5 Scenes' }
];

export const CATEGORIES = [
  { id: 'all', label: 'All Templates' },
  { id: 'islamic', label: 'Islamic Stories' },
  { id: 'mysteries', label: 'World Mysteries' },
  { id: 'history', label: 'True Stories' },
  { id: 'psychology', label: 'Horror & Paranormal' },
  { id: 'scifi', label: 'Science & Tech' },
  { id: 'survival', label: 'Survival & 3D Sim' },
  { id: 'mythology', label: 'Mythology & Puranas' }
];

// Helper to normalize YouTube channel schema from API
const normalizeChannel = (c) => {
  if (!c) return null;
  const name = c.channelTitle || c.title || 'YouTube Channel';
  const avatar = c.avatarUrl || c.thumbnailUrl || '';
  return {
    ...c,
    title: name,
    channelTitle: name,
    avatarUrl: avatar,
    thumbnailUrl: avatar
  };
};

export default function TemplatesPage({
  user,
  routeQuery = {},
  currentRoutePath = 'templates',
  collapsed = false,
  onToggleCollapse,
  onNavigate
}) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customizingId, setCustomizingId] = useState(null); // id of template whose settings drawer is open
  const [previewTemplate, setPreviewTemplate] = useState(null); // template currently in preview modal
  const { isMobile, isTablet } = useBreakpoint();

  // Per-template custom topics map
  const [customTopics, setCustomTopics] = useState({
    'world-mysteries': '',
    'last-24-hours': '',
    '3am-horror': '',
    'time-travel-influencer': '',
    'family-micro-drama': ''
  });

  // Time Travel Influencer specific options (gender & character image url)
  const [influencerGender, setInfluencerGender] = useState('auto'); // 'auto' | 'female' | 'male'
  const [characterImageUrl, setCharacterImageUrl] = useState('');

  // Time Travel Influencer Section B: Story Mode, Series Mode, Character Mode
  const [storyMode, setStoryMode] = useState('library'); // 'library' | 'custom'
  const [seriesMode, setSeriesMode] = useState('new'); // 'new' | 'continue'
  const [selectedSeriesId, setSelectedSeriesId] = useState(null);
  const [eligibleSeries, setEligibleSeries] = useState([]);
  const [loadingSeries, setLoadingSeries] = useState(false);
  const [characterMode, setCharacterMode] = useState('random'); // 'channel' | 'upload' | 'random'
  const [saveChannelFaceCheckbox, setSaveChannelFaceCheckbox] = useState(false);

  // Ghar Ki Kahani (family-micro-drama) specific states
  const [castPhotos, setCastPhotos] = useState({
    DADI: null,
    PAPA: null,
    MUMMY: null,
    DIDI: null,
    CHHOTA: null,
    NEIGHBOUR: null,
    GUEST: null
  });
  const [castInputUrls, setCastInputUrls] = useState({
    DADI: '',
    PAPA: '',
    MUMMY: '',
    DIDI: '',
    CHHOTA: '',
    NEIGHBOUR: '',
    GUEST: ''
  });
  const [savingCastId, setSavingCastId] = useState(null);
  // Islamic Stories (islamic-stories-hindi) specific states
  const [islamicStoryMode, setIslamicStoryMode] = useState('random'); // 'random' | 'season' | 'series' | 'custom'
  const [islamicSeasonTag, setIslamicSeasonTag] = useState('ramadan');
  const [islamicSeriesId, setIslamicSeriesId] = useState('ISL-SER-001');
  const [islamicCustomTopic, setIslamicCustomTopic] = useState('');
  const [islamicCharImageUrl, setIslamicCharImageUrl] = useState('');

  // Islamic Stories 60s (islamic-stories-60s) isolated states — never affects 75s
  const [islamic60sStoryMode, setIslamic60sStoryMode] = useState('random'); // 'random' | 'series' | 'custom'
  const [islamic60sSeriesList, setIslamic60sSeriesList] = useState([]);
  const [islamic60sSeriesId, setIslamic60sSeriesId] = useState('');
  const [islamic60sSeasons, setIslamic60sSeasons] = useState([]);
  const [islamic60sSeasonTag, setIslamic60sSeasonTag] = useState('');
  const [islamic60sMetaLoading, setIslamic60sMetaLoading] = useState(false);
  const [islamic60sCustomTopic, setIslamic60sCustomTopic] = useState('');
  const [islamic60sCharImageUrl, setIslamic60sCharImageUrl] = useState('');

  // Islamic Stories 60s — Film-Grade Cinema (islamic-stories-60s-cinema) isolated states
  const [islamic60sCinemaStoryMode, setIslamic60sCinemaStoryMode] = useState('random');
  const [islamic60sCinemaSeriesId, setIslamic60sCinemaSeriesId] = useState('');
  const [islamic60sCinemaCustomTopic, setIslamic60sCinemaCustomTopic] = useState('');
  const [islamic60sCinemaCharImageUrl, setIslamic60sCinemaCharImageUrl] = useState('');
  const [islamic60sCinemaResolution, setIslamic60sCinemaResolution] = useState(''); // '' = inherit admin default ('480p'/'720p')

  // What Actually Happens (what-actually-happens) isolated states — Random & Custom only (no Series)
  const [wahStoryMode, setWahStoryMode] = useState('random'); // 'random' | 'custom'
  const [wahCustomTopic, setWahCustomTopic] = useState('');

  // Could You Survive (could-you-survive) isolated states — Random & Custom only (no Series)
  const [cysStoryMode, setCysStoryMode] = useState('random'); // 'random' | 'custom'
  const [cysCustomTopic, setCysCustomTopic] = useState('');

  // Kannada Survival & Science (kannada-survival-science) isolated states — Random & Custom only (no Series)
  const [kssStoryMode, setKssStoryMode] = useState('random'); // 'random' | 'custom'
  const [kssCustomTopic, setKssCustomTopic] = useState('');

  // Kannada Epic Mythology & Puranas (kannada-epic-mythology) isolated states — Random & Custom only (no Series)
  const [kemStoryMode, setKemStoryMode] = useState('random'); // 'random' | 'custom'
  const [kemCustomTopic, setKemCustomTopic] = useState('');

  const [episodeMode, setEpisodeMode] = useState('next'); // 'next' | 'custom'
  const [customEpisodeIdea, setCustomEpisodeIdea] = useState('');

  const [launchingId, setLaunchingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successInfo, setSuccessInfo] = useState(null);

  // Daily Quota & Governance State
  const [quotaStatus, setQuotaStatus] = useState({
    dailyLimit: 1,
    usedToday: 0,
    remaining: 1,
    isLimitReached: false,
    nextResetTime: null,
    resetCountdownMs: 0,
    enforceDailyLimit: true,
    maintenanceMode: false,
    maintenanceNotice: ''
  });
  const [loadingQuota, setLoadingQuota] = useState(true);
  const [showLimitModal, setShowLimitModal] = useState(false);

  // Generation & Cancel states
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingThreadId, setGeneratingThreadId] = useState(null);
  const [generatingTemplateId, setGeneratingTemplateId] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelNotice, setCancelNotice] = useState(null);
  const [failedExecutionInfo, setFailedExecutionInfo] = useState(null);
  const abortControllerRef = useRef(null);
  const launchInFlightRef = useRef(false);

  // Fetch current user quota from backend
  const fetchQuotaStatus = async () => {
    try {
      const token = getAuthToken() || '';
      const targetUid = user?.id || user?.userId || user?._id || user?.uid || '';
      const url = targetUid
        ? `/.netlify/functions/generate-template?userId=${encodeURIComponent(targetUid)}&_t=${Date.now()}`
        : `/.netlify/functions/generate-template?_t=${Date.now()}`;
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        setQuotaStatus(data);
      }
    } catch (err) {
      console.warn('[TemplatesPage] fetchQuotaStatus error:', err);
    } finally {
      setLoadingQuota(false);
    }
  };

  const [templateCreditCosts, setTemplateCreditCosts] = useState({});
  const [promoMultiplier, setPromoMultiplier] = useState(1);

  const getTemplateCreditCost = (tpl) => {
    if (!tpl) return 65;
    const tplId = tpl.id;
    const isNative = tplId === 'time-travel-influencer' || tplId === 'family-micro-drama' || !!tpl.isNativeVoice;
    const fallback = (tplId === 'islamic-stories-60s-cinema')
      ? 65
      : ((tplId === 'what-actually-happens' || tplId === 'could-you-survive' || tplId === 'kannada-survival-science' || tplId === 'kannada-epic-mythology')
        ? 50
        : (tplId === 'islamic-stories-60s' ? 60 : (tplId === 'islamic-stories-hindi' ? 70 : (isNative ? 45 : 65))));
    const raw = templateCreditCosts?.[tplId]?.credits ?? fallback;
    return Math.max(1, Math.round(Number(raw) * (promoMultiplier || 1)));
  };

  const fetchIslamic60sMeta = async (forceRefresh = false) => {
    setIslamic60sMetaLoading(true);
    try {
      const res = await fetch(`/.netlify/functions/generate-template?action=islamic-60s-meta${forceRefresh ? '&refresh=true' : ''}&_t=${Date.now()}`);
      if (res.ok) {
        const meta = await res.json();
        const sList = Array.isArray(meta?.series) ? meta.series : [];
        const seasonList = Array.isArray(meta?.seasons) ? meta.seasons : [];
        setIslamic60sSeriesList(sList);
        setIslamic60sSeasons(seasonList);
        if (sList.length > 0) {
          setIslamic60sSeriesId(prev => (prev && sList.some(s => s.seriesId === prev) ? prev : sList[0].seriesId));
          setIslamic60sCinemaSeriesId(prev => (prev && sList.some(s => s.seriesId === prev) ? prev : sList[0].seriesId));
        } else {
          setIslamic60sSeriesId('');
          setIslamic60sCinemaSeriesId('');
        }
        if (seasonList.length === 0 && islamic60sStoryMode === 'season') {
          setIslamic60sStoryMode('random');
        }
      }
    } catch (e) {
      console.warn('[TemplatesPage] fetchIslamic60sMeta error:', e);
    } finally {
      setIslamic60sMetaLoading(false);
    }
  };

  const userIdentityKey = user ? String(user.id || user._id || user.userId || user.email || '') : '';

  useEffect(() => {
    fetchQuotaStatus();
    fetchIslamic60sMeta(false);
    let cancelled = false;
    fetchPublicBillingCatalog().then((cat) => {
      if (cancelled || !cat) return;
      if (cat.features?.templates) setTemplateCreditCosts(cat.features.templates);
      if (typeof cat.globalPromoMultiplier === 'number') setPromoMultiplier(cat.globalPromoMultiplier);
    }).catch(() => { });
    return () => { cancelled = true; };
  }, [userIdentityKey]);

  // Connect to shared video settings + per-template override resolvers
  const {
    settings: videoSettings,
    updateSettings: updateVideoSettings,
    updateTemplateSettings,
    resetTemplateSettings,
    syncAllTemplatesToGlobal,
    flushSettingsSync
  } = useVideoSettings();
  const [voiceCatalogReady, setVoiceCatalogReady] = useState(false);
  const { allMusicTracks, allSubtitlePresets } = useDesignStudioCatalog();

  const resolveVoiceMeta = React.useCallback((cfg) => {
    const vid = cfg?.voiceId || 'adam';
    const elId = cfg?.elevenLabsVoiceId || '';
    const vKey = String(vid || '').toLowerCase();
    const elKey = String(elId || '').toLowerCase();
    const obj =
      (elKey && STATIC_VOICE_MAP.get(elKey)) ||
      (vKey && STATIC_VOICE_MAP.get(vKey)) ||
      (elId && getVoiceById(elId)) ||
      getVoiceById(vid) ||
      null;
    const displayName = obj?.name || (vid === 'adam' ? 'Adam' : (cfg?.voiceName || vid || 'Studio Voice'));
    const isCustomVoice = !(vKey && STATIC_VOICE_MAP.has(vKey));
    return { voiceId: vid, activeVoiceObj: obj, activeVoiceDisplayName: displayName, isCustomVoice };
  }, []);

  // Only background-load the 15MB full voice JSON when an active custom voice lacks its cached voiceName
  useEffect(() => {
    if (voiceCatalogReady) return;
    const allCfgs = [videoSettings, ...Object.values(videoSettings?.templateOverrides || {})];
    const needsCatalogName = allCfgs.some((c) => {
      if (!c?.voiceId) return false;
      const vk = String(c.voiceId).toLowerCase();
      return !STATIC_VOICE_MAP.has(vk) && !c.voiceName && !getVoiceById(c.voiceId);
    });
    if (!needsCatalogName) return;
    let cancelled = false;
    const loadBg = () => {
      import('../data/voices')
        .then((m) => m.loadJson2VideoVoices?.())
        .then(() => { if (!cancelled) setVoiceCatalogReady(true); })
        .catch(() => { });
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(loadBg, { timeout: 1500 });
      return () => { cancelled = true; window.cancelIdleCallback?.(id); };
    }
    const tid = setTimeout(loadBg, 300);
    return () => { cancelled = true; clearTimeout(tid); };
  }, [videoSettings, voiceCatalogReady]);

  const effectiveSettingsByTplId = React.useMemo(
    () => resolveAllTemplateSettingsMap(videoSettings, ACTIVE_TEMPLATE_IDS),
    [videoSettings]
  );

  const getTplEffective = React.useCallback(
    (tplId) => effectiveSettingsByTplId[tplId] || resolveEffectiveTemplateSettings(videoSettings, tplId),
    [effectiveSettingsByTplId, videoSettings]
  );

  const customizedTemplateIds = React.useMemo(
    () => getCustomizedTemplateIds(videoSettings),
    [videoSettings]
  );

  // Backward-compatible global summary vars for non-card areas
  const globalVoiceMeta = React.useMemo(() => resolveVoiceMeta(videoSettings), [videoSettings, voiceCatalogReady]);
  const voiceId = globalVoiceMeta.voiceId;
  const voiceSpeed = typeof videoSettings?.voiceSpeed === 'number'
    ? Math.max(SPEED_MIN, Math.min(SPEED_MAX, videoSettings.voiceSpeed))
    : SPEED_DEF;
  const activeVoiceObj = globalVoiceMeta.activeVoiceObj;
  const activeVoiceDisplayName = globalVoiceMeta.activeVoiceDisplayName;
  const isCustomVoice = globalVoiceMeta.isCustomVoice;

  const openTemplateInStudio = (studioTab = 'voices', templateId = null) => {
    audioEngine.playSfx('click');
    const cleanTab = ['voices', 'subtitles', 'music'].includes(studioTab) ? studioTab : 'voices';
    const params = new URLSearchParams();
    if (templateId) params.set('template', templateId);
    params.set('returnTo', 'templates');
    const targetRoute = `studio/${cleanTab}?${params.toString()}`;
    if (typeof onNavigate === 'function') onNavigate(targetRoute);
    else window.location.hash = `#/${targetRoute}`;
  };

  useEffect(() => {
    const hi = routeQuery?.highlight || routeQuery?.template;
    if (hi && ACTIVE_TEMPLATES.some(t => t.id === hi)) {
      setCustomizingId(hi);
    }
  }, [routeQuery?.highlight, routeQuery?.template]);

  // ── YouTube channels (initialized before buildDraftAutomation to avoid TDZ) ──
  const [channels, setChannels] = useState([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [showHeaderChannelMenu, setShowHeaderChannelMenu] = useState(false);
  const headerChannelMenuRef = useRef(null);

  useEffect(() => {
    if (!showHeaderChannelMenu) return;
    const handleOutside = (e) => {
      if (headerChannelMenuRef.current && !headerChannelMenuRef.current.contains(e.target)) {
        setShowHeaderChannelMenu(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setShowHeaderChannelMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showHeaderChannelMenu]);

  useEffect(() => {
    const fetchChannels = async () => {
      if (!user) { setLoadingChannels(false); return; }
      try {
        const token = getAuthToken();
        const res = await fetch('/.netlify/functions/google-oauth?action=channels', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        const data = await res.json();
        if (data && Array.isArray(data.channels)) {
          const norm = data.channels.map(normalizeChannel);
          setChannels(norm);
          const def = norm.find(c => c.isDefault) || norm[0];
          if (def?.channelId) {
            setSelectedChannelId(prev => (prev && norm.some(c => c.channelId === prev && c.channelId !== def.channelId) ? prev : def.channelId));
          }
        }
      } catch (err) {
        console.error('[TemplatesPage] Error loading channels:', err);
      } finally {
        setLoadingChannels(false);
      }
    };
    fetchChannels();
  }, [userIdentityKey]);

  const channelsById = React.useMemo(() => {
    const map = new Map();
    (channels || []).forEach((ch) => {
      if (ch?.channelId) map.set(ch.channelId, ch);
    });
    return map;
  }, [channels]);

  const selectedChannel = (selectedChannelId && channelsById.get(selectedChannelId))
    || channels.find(c => c.isDefault)
    || channels[0]
    || null;
  const isChannelTokenExpired = !!(selectedChannel && (selectedChannel.needsReconnect || selectedChannel.isTokenExpired));

  const getEffectiveChannelForTemplate = React.useCallback((tplId) => {
    const tplEff = getTplEffective(tplId);
    const hasCustomChan = Boolean(tplEff?.overrideGroups?.channel && tplEff?.selectedChannelId);
    const customCh = hasCustomChan ? (channelsById.get(tplEff.selectedChannelId) || null) : null;
    const resolvedCh = customCh || selectedChannel || channels.find(c => c.isDefault) || channels[0] || null;
    const isMissingCustomChannel = Boolean(hasCustomChan && !loadingChannels && !customCh && tplEff?.selectedChannelId);
    return {
      channel: resolvedCh,
      channelId: (customCh?.channelId || (hasCustomChan ? tplEff.selectedChannelId : '') || resolvedCh?.channelId || ''),
      channelTitle: (customCh?.channelTitle || customCh?.title || (hasCustomChan ? tplEff.channelTitle : '') || resolvedCh?.channelTitle || resolvedCh?.title || ''),
      isCustomChannel: hasCustomChan,
      isMissingCustomChannel,
      isTokenExpired: Boolean(resolvedCh && (resolvedCh.needsReconnect || resolvedCh.isTokenExpired))
    };
  }, [getTplEffective, channelsById, channels, selectedChannel, loadingChannels]);

  const timeTravelTargetChannel = getEffectiveChannelForTemplate('time-travel-influencer')?.channel || selectedChannel;
  const lastAutoPollSigRef = useRef('');

  // ── Multi-Automation 24-Hour Autopilot State & Handlers ──
  const detectedBrowserTz = (() => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'; } catch { return 'Asia/Kolkata'; }
  })();

  const buildDraftAutomation = (tplId = 'world-mysteries', overrides = {}) => {
    const tplObj = ACTIVE_TEMPLATES.find(t => t.id === tplId);
    const tplEff = getTplEffective(tplId);
    const effVoice = resolveVoiceMeta(tplEff);
    const defaultVoice = tplEff.voiceId || 'adam';
    const defaultElVoice = effVoice.activeVoiceObj?.elevenLabsId || tplEff.elevenLabsVoiceId || '';
    const defaultMusicId = tplEff.uploadMode === 'remix_ready' ? 'none' : (tplEff.musicId || 'none');
    const defaultMusicVol = defaultMusicId === 'none' ? 0 : (tplEff.musicVolume ?? 0.08);
    const tplChannelInfo = getEffectiveChannelForTemplate(tplId);
    const baseName = overrides.name || tplObj?.title || 'Daily Autopilot';
    const slotCount = Array.isArray(automationsListRef.current) ? automationsListRef.current.length : 0;
    const defaultName = (!overrides.name && slotCount > 0) ? `${baseName} #${slotCount + 1}` : baseName;
    const { id: _ignoredId, _id: _ignoredMongoId, ...safeOverrides } = overrides || {};
    return {
      name: defaultName,
      status: 'PAUSED',
      templateId: tplId,
      totalDays: 7,
      completedDays: 0,
      topic: '',
      upcomingTopics: [],
      scheduleTime: '09:00',
      timezone: detectedBrowserTz,
      intervalHours: 24,
      voiceId: defaultVoice,
      elevenLabsVoiceId: defaultElVoice,
      voiceName: effVoice.activeVoiceDisplayName || '',
      voiceModel: tplEff.effectiveVoiceModel || tplEff.voiceModel || DEFAULT_VOICE_MODEL,
      enableAudioTags: tplEff.enableAudioTags !== false,
      voiceSpeed: tplEff.voiceSpeed ?? 1.20,
      subtitleSettings: tplEff.subtitleSettings || null,
      subtitleStyle: tplEff.subtitleSettings?.presetId || 'mrbeast-viral',
      musicId: defaultMusicId,
      musicTrackUrl: defaultMusicId === 'none' ? '' : (tplEff.musicTrackUrl || ''),
      musicVolume: defaultMusicVol,
      uploadMode: tplEff.uploadMode || 'standard',
      privacyStatus: tplEff.privacyStatus || 'public',
      selectedChannelId: safeOverrides.selectedChannelId || tplChannelInfo.channelId || selectedChannel?.channelId || '',
      autoUploadToYouTube: true,
      // Islamic Stories
      islamicStoryMode: 'random',
      islamicSeasonTag: 'ramadan',
      islamicSeriesId: 'ISL-SER-001',
      islamicCustomTopic: '',
      islamicCharImageUrl: '',
      // Islamic Stories 60s
      islamic60sStoryMode: 'random',
      islamic60sSeriesId: islamic60sSeriesList[0]?.seriesId || '',
      islamic60sCustomTopic: '',
      islamic60sCharImageUrl: '',
      // Islamic Stories 60s — Film-Grade Cinema
      islamic60sCinemaStoryMode: 'random',
      islamic60sCinemaSeriesId: islamic60sSeriesList[0]?.seriesId || '',
      islamic60sCinemaCustomTopic: '',
      islamic60sCinemaCharImageUrl: '',
      // What Actually Happens
      whatActuallyHappensStoryMode: 'random',
      whatActuallyHappensCustomTopic: '',
      // Could You Survive
      couldYouSurviveStoryMode: 'random',
      couldYouSurviveCustomTopic: '',
      // Kannada Survival & Science
      kannadaSurvivalStoryMode: 'random',
      kannadaSurvivalCustomTopic: '',
      // Kannada Epic Mythology & Puranas
      kannadaEpicMythologyStoryMode: 'random',
      kannadaEpicMythologyCustomTopic: '',
      // Time Travel Influencer
      timeTravelStoryMode: 'library',
      timeTravelTopic: '',
      timeTravelSeriesMode: 'new',
      timeTravelSeriesId: '',
      timeTravelCharacterMode: 'random',
      timeTravelCharImageUrl: '',
      timeTravelGender: 'auto',
      // Ghar Ki Kahani (Family Drama)
      familyEpisodeMode: 'next',
      familyCustomTopic: '',
      familyCastPhotoUrl: '',
      nextRunAt: null,
      lastRunAt: null,
      topicsHistory: [],
      ...safeOverrides,
      id: null,
      _id: null
    };
  };

  const hydrateAutomationItem = (raw) => {
    const tplId = raw.templateId || 'world-mysteries';
    const tplEff = getTplEffective(tplId);

    // Each saved automation slot keeps its own explicit channel & studio choices;
    // templateOverrides / global Studio act strictly as fallbacks for unset fields.
    const resolvedVoiceId = raw.voiceId || tplEff.voiceId || 'adam';
    const resolvedElVoiceId = raw.voiceId
      ? (raw.elevenLabsVoiceId || '')
      : (tplEff.elevenLabsVoiceId || raw.elevenLabsVoiceId || '');
    const resolvedVoiceName = raw.voiceName || tplEff.voiceName || '';
    const isResAz = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(resolvedVoiceId || '');
    const resolvedVoiceModel = isResAz
      ? 'azure'
      : resolveVoiceModelClient(raw.voiceModel && raw.voiceModel !== 'azure' ? raw.voiceModel : (tplEff.voiceModel || DEFAULT_VOICE_MODEL), 'elevenlabs');
    const resolvedEnableAudioTags = raw.enableAudioTags !== undefined ? raw.enableAudioTags !== false : (tplEff.enableAudioTags !== false);
    const resolvedVoiceSpeed = raw.voiceSpeed !== undefined ? Number(raw.voiceSpeed) : (tplEff.voiceSpeed ?? 1.20);
    const resolvedSubSettings = raw.subtitleSettings || tplEff.subtitleSettings || null;
    const resolvedSubStyle = raw.subtitleStyle || resolvedSubSettings?.presetId || tplEff.subtitleSettings?.presetId || 'mrbeast-viral';
    const resolvedUploadMode = raw.uploadMode || tplEff.uploadMode || 'standard';
    const resolvedMusicId = raw.musicId !== undefined ? raw.musicId : (resolvedUploadMode === 'remix_ready' ? 'none' : (tplEff.musicId || 'none'));
    const resolvedMusicVol = resolvedMusicId === 'none'
      ? 0
      : (raw.musicVolume !== undefined ? Number(raw.musicVolume) : (tplEff.musicVolume ?? 0.08));
    const resolvedMusicUrl = resolvedMusicId === 'none'
      ? ''
      : (raw.musicTrackUrl ?? tplEff.musicTrackUrl ?? '');
    const resolvedPrivacy = raw.privacyStatus || tplEff.privacyStatus || 'public';
    const resolvedChannelId = raw.selectedChannelId || (tplEff.overrideGroups?.channel ? tplEff.selectedChannelId : '') || selectedChannel?.channelId || '';

    const tplObj = ACTIVE_TEMPLATES.find(t => t.id === tplId);
    return {
      ...raw,
      id: raw.id || (raw._id ? String(raw._id) : null),
      name: raw.name || tplObj?.title || 'Daily Autopilot',
      scheduleTime: raw.scheduleTime || '09:00',
      timezone: raw.timezone || detectedBrowserTz,
      topic: raw.topic || '',
      intervalHours: raw.intervalHours || 24,
      islamicStoryMode: raw.islamicStoryMode || 'random',
      islamicSeasonTag: raw.islamicSeasonTag || 'ramadan',
      islamicSeriesId: raw.islamicSeriesId || 'ISL-SER-001',
      islamicCustomTopic: raw.islamicCustomTopic || '',
      islamicCharImageUrl: raw.islamicCharImageUrl || '',
      islamic60sStoryMode: raw.islamic60sStoryMode || 'random',
      islamic60sSeriesId: raw.islamic60sSeriesId || islamic60sSeriesList[0]?.seriesId || '',
      islamic60sCustomTopic: raw.islamic60sCustomTopic || '',
      islamic60sCharImageUrl: raw.islamic60sCharImageUrl || '',
      islamic60sCinemaStoryMode: raw.islamic60sCinemaStoryMode || 'random',
      islamic60sCinemaSeriesId: raw.islamic60sCinemaSeriesId || islamic60sSeriesList[0]?.seriesId || '',
      islamic60sCinemaCustomTopic: raw.islamic60sCinemaCustomTopic || '',
      islamic60sCinemaCharImageUrl: raw.islamic60sCinemaCharImageUrl || '',
      whatActuallyHappensStoryMode: raw.whatActuallyHappensStoryMode === 'custom' ? 'custom' : 'random',
      whatActuallyHappensCustomTopic: raw.whatActuallyHappensCustomTopic || '',
      couldYouSurviveStoryMode: raw.couldYouSurviveStoryMode === 'custom' ? 'custom' : 'random',
      couldYouSurviveCustomTopic: raw.couldYouSurviveCustomTopic || '',
      kannadaSurvivalStoryMode: raw.kannadaSurvivalStoryMode === 'custom' ? 'custom' : 'random',
      kannadaSurvivalCustomTopic: raw.kannadaSurvivalCustomTopic || '',
      kannadaEpicMythologyStoryMode: raw.kannadaEpicMythologyStoryMode === 'custom' ? 'custom' : 'random',
      kannadaEpicMythologyCustomTopic: raw.kannadaEpicMythologyCustomTopic || '',
      timeTravelStoryMode: raw.timeTravelStoryMode || 'library',
      timeTravelTopic: raw.timeTravelTopic || '',
      timeTravelSeriesMode: raw.timeTravelSeriesMode || 'new',
      timeTravelSeriesId: raw.timeTravelSeriesId || '',
      timeTravelCharacterMode: raw.timeTravelCharacterMode || 'random',
      timeTravelCharImageUrl: raw.timeTravelCharImageUrl || '',
      timeTravelGender: raw.timeTravelGender || 'auto',
      familyEpisodeMode: raw.familyEpisodeMode || 'next',
      familyCustomTopic: raw.familyCustomTopic || '',
      familyCastPhotoUrl: raw.familyCastPhotoUrl || '',
      voiceId: resolvedVoiceId,
      elevenLabsVoiceId: resolvedElVoiceId,
      voiceName: resolvedVoiceName,
      voiceModel: resolvedVoiceModel,
      enableAudioTags: resolvedEnableAudioTags,
      voiceSpeed: resolvedVoiceSpeed,
      subtitleSettings: resolvedSubSettings,
      subtitleStyle: resolvedSubStyle,
      musicId: resolvedMusicId,
      musicTrackUrl: resolvedMusicUrl,
      musicVolume: resolvedMusicVol,
      uploadMode: resolvedUploadMode,
      privacyStatus: resolvedPrivacy,
      selectedChannelId: resolvedChannelId,
      quotaSync: raw.quotaSync || null,
      topicsHistory: Array.isArray(raw.topicsHistory) ? raw.topicsHistory : []
    };
  };

  const [showAutomateModal, setShowAutomateModal] = useState(false);
  const [automationsList, setAutomationsList] = useState([]);
  const automationsListRef = useRef([]);
  const quotaStatusRef = useRef(quotaStatus);
  const [activeAutomationId, setActiveAutomationId] = useState(null);
  const activeAutomationIdRef = useRef(null);
  const automationFetchSeqRef = useRef(0);
  const draftChannelTouchedRef = useRef(false);
  const setActiveAutomationSlot = (nextId) => {
    activeAutomationIdRef.current = nextId;
    setActiveAutomationId(nextId);
  };
  const computeAutoPollSig = (hydratedList, activeSlotsUsed, quota) => (
    (hydratedList || []).map(a => `${a.id}:${a.status}:${a.updatedAt}:${a.selectedChannelId || ''}:${a.completedDays}:${a.nextRunAt}:${a.topicsHistory?.length || 0}:${a.quotaSync?.status || ''}`).join('|')
    + `::${activeSlotsUsed ?? ''}:${quota?.usedToday ?? ''}:${quota?.isLimitReached ? 1 : 0}:${quota?.maintenanceMode ? 1 : 0}`
  );
  const [automationPlanMeta, setAutomationPlanMeta] = useState({
    maxActiveSlots: 1,
    activeSlotsUsed: 0,
    activeSlotsQuotaConflict: false,
    enforcementMode: 'shadow',
    planName: ''
  });
  const [automationConfig, setAutomationConfig] = useState(() => buildDraftAutomation());
  const [loadingAutomation, setLoadingAutomation] = useState(false);
  const [savingAutomation, setSavingAutomation] = useState(false);
  const [deletingAutomationId, setDeletingAutomationId] = useState(null);
  const [triggeringRunNow, setTriggeringRunNow] = useState(false);
  const [autoStatusMessage, setAutoStatusMessage] = useState('');

  // Fetch all user automations & reconcile recent upload/failure statuses
  const fetchAutomationConfig = async (preferId = null) => {
    if (!user) return;
    const isKeepPoll = preferId === '__keep__';
    const reqSeq = isKeepPoll ? automationFetchSeqRef.current : ++automationFetchSeqRef.current;
    if (!isKeepPoll) setLoadingAutomation(true);
    try {
      const token = getAuthToken() || '';
      const res = await fetch('/.netlify/functions/template-automation', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data.automations)
          ? data.automations
          : (data.automation && (data.automation._id || data.automation.id) ? [data.automation] : []);
        const hydratedList = rawList.map(hydrateAutomationItem);
        const pollSig = computeAutoPollSig(hydratedList, data.activeSlotsUsed, data.quota);
        if (isKeepPoll && pollSig === lastAutoPollSigRef.current) {
          return;
        }
        lastAutoPollSigRef.current = pollSig;
        setAutomationsList(hydratedList);
        setAutomationPlanMeta({
          maxActiveSlots: data.maxActiveSlots ?? 1,
          planMaxActiveSlots: data.planMaxActiveSlots ?? 1,
          activeSlotsUsed: data.activeSlotsUsed ?? hydratedList.filter(a => a.status === 'ACTIVE').length,
          activeSlotsQuotaConflict: Boolean(data.activeSlotsQuotaConflict),
          enforcementMode: data.enforcementMode || 'shadow',
          planName: data.planName || ''
        });

        const liveActiveId = activeAutomationIdRef.current;
        if (isKeepPoll) {
          // Silently sync live quotaSync, topicsHistory, nextRunAt without overriding modal form edits or New Draft
          if (liveActiveId !== '__new__') {
            setAutomationConfig(prev => {
              const curId = String(prev.id || prev._id || '');
              const liveItem = curId ? hydratedList.find(a => String(a.id || a._id) === curId) : null;
              if (!liveItem) return prev;
              return {
                ...prev,
                nextRunAt: liveItem.nextRunAt,
                lastRunAt: liveItem.lastRunAt,
                completedDays: liveItem.completedDays,
                topicsHistory: liveItem.topicsHistory,
                quotaDeferred: liveItem.quotaDeferred,
                maintenanceDeferred: liveItem.maintenanceDeferred,
                quotaSync: liveItem.quotaSync
              };
            });
          }
        } else if (reqSeq === automationFetchSeqRef.current && preferId !== '__new__' && liveActiveId !== '__new__') {
          const targetId = preferId || liveActiveId;
          const matched = (targetId && hydratedList.find(a => String(a.id || a._id) === String(targetId)))
            || hydratedList[0]
            || (data.automation ? hydrateAutomationItem(data.automation) : buildDraftAutomation());
          setActiveAutomationSlot(matched?.id || null);
          setAutomationConfig(matched);
        }

        if (data.quota) {
          setQuotaStatus(data.quota);
        }
        if (Array.isArray(data.channels) && data.channels.length > 0) {
          const norm = data.channels.map(normalizeChannel);
          setChannels(prev => (prev && prev.length > 0 ? prev : norm));
        }
      }
    } catch (e) {
      console.warn('[TemplatesPage] fetchAutomation error:', e);
    } finally {
      if (!isKeepPoll) setLoadingAutomation(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchAutomationConfig();
    }
  }, [userIdentityKey]);

  const handleSelectAutomationSlot = (item) => {
    audioEngine.playSfx('click');
    setAutoStatusMessage('');
    automationFetchSeqRef.current += 1;
    draftChannelTouchedRef.current = false;
    const h = hydrateAutomationItem(item);
    setActiveAutomationSlot(h.id || null);
    setAutomationConfig(h);
  };

  const handleStartNewAutomation = (tplId = 'world-mysteries', overrides = {}) => {
    audioEngine.playSfx('click');
    setAutoStatusMessage('');
    automationFetchSeqRef.current += 1;
    draftChannelTouchedRef.current = Boolean(overrides?.selectedChannelId);
    setActiveAutomationSlot('__new__');
    setAutomationConfig(buildDraftAutomation(tplId, overrides));
  };

  const openAutomateModalForTemplate = (tplId = null, cardOverrides = {}) => {
    audioEngine.playSfx('click');
    setAutoStatusMessage('');
    automationFetchSeqRef.current += 1;
    draftChannelTouchedRef.current = false;
    if (tplId) {
      const tplChan = getEffectiveChannelForTemplate(tplId);
      const existingForTpl = (
        (tplChan.isCustomChannel && tplChan.channelId
          ? automationsList.find(a => a.templateId === tplId && a.selectedChannelId === tplChan.channelId)
          : null)
        || automationsList.find(a => a.templateId === tplId)
      );
      if (existingForTpl) {
        const { name: _omitCardName, selectedChannelId: _omitCardChan, ...cardContentOverrides } = cardOverrides || {};
        const merged = hydrateAutomationItem({ ...existingForTpl, ...cardContentOverrides });
        setActiveAutomationSlot(merged.id || null);
        setAutomationConfig(merged);
        setShowAutomateModal(true);
        fetchAutomationConfig(merged.id || null);
        return;
      } else {
        setActiveAutomationSlot('__new__');
        setAutomationConfig(buildDraftAutomation(tplId, cardOverrides));
      }
    }
    setShowAutomateModal(true);
    const keepNew = tplId || activeAutomationIdRef.current === '__new__';
    fetchAutomationConfig(keepNew ? '__new__' : (activeAutomationIdRef.current || null));
  };

  useEffect(() => { automationsListRef.current = automationsList; }, [automationsList]);
  useEffect(() => { quotaStatusRef.current = quotaStatus; }, [quotaStatus]);

  // Background poller: processes due/unlocked schedules without recreating interval every state change
  useEffect(() => {
    if (!user) return;
    let tickCount = 0;
    const syncAll = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      tickCount += 1;
      const curAutos = automationsListRef.current || [];
      const curQuota = quotaStatusRef.current || {};
      const hasDueOrUnlocked = curAutos.some(
        a => a.status === 'ACTIVE' && (
          (a.nextRunAt && new Date(a.nextRunAt).getTime() <= Date.now() + 60000) ||
          ((a.quotaDeferred || a.maintenanceDeferred) && !curQuota?.isLimitReached && !curQuota?.maintenanceMode)
        )
      );
      if (hasDueOrUnlocked) {
        try {
          const token = getAuthToken() || '';
          const res = await fetch('/.netlify/functions/template-automation', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ action: 'process-due' })
          });
          if (res.ok) {
            fetchAutomationConfig(showAutomateModal ? '__keep__' : null);
            return;
          }
        } catch (_) { }
      }
      // Every 30s (2 ticks), silently refresh quota & schedule metadata when tab visible
      if (tickCount % 2 === 0) {
        fetchAutomationConfig(showAutomateModal ? '__keep__' : null);
      }
    };

    const interval = setInterval(syncAll, 15000);
    const onFocus = () => {
      fetchAutomationConfig(showAutomateModal ? '__keep__' : null);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [userIdentityKey, showAutomateModal]);

  const handleSaveAutomation = async (overrides = {}) => {
    setSavingAutomation(true);
    setAutoStatusMessage('');
    try {
      const token = getAuthToken() || '';
      const targetChId = automationTargetChannel?.channelId || automationConfig.selectedChannelId || selectedChannel?.channelId || '';
      const targetTplId = automationConfig.templateId || 'world-mysteries';
      const tplEff = resolveEffectiveTemplateSettings(videoSettings, targetTplId);
      const chosenVoiceId = overrides.voiceId || automationConfig.voiceId || tplEff.voiceId || 'adam';
      const effVoiceMeta = resolveVoiceMeta({ ...tplEff, voiceId: chosenVoiceId, elevenLabsVoiceId: overrides.elevenLabsVoiceId || automationConfig.elevenLabsVoiceId || tplEff.elevenLabsVoiceId });
      const chosenElVoiceId = overrides.elevenLabsVoiceId || automationConfig.elevenLabsVoiceId || effVoiceMeta.activeVoiceObj?.elevenLabsId || '';
      const isAutoChosenAz = effVoiceMeta.activeVoiceObj?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoiceId || '');
      const chosenVoiceModel = isAutoChosenAz
        ? 'azure'
        : resolveVoiceModelClient(overrides.voiceModel || automationConfig.voiceModel || tplEff.voiceModel || DEFAULT_VOICE_MODEL, 'elevenlabs');
      const chosenEnableAudioTags = overrides.enableAudioTags !== undefined
        ? overrides.enableAudioTags !== false
        : (automationConfig.enableAudioTags !== undefined ? automationConfig.enableAudioTags !== false : tplEff.enableAudioTags !== false);
      const chosenMusicId = overrides.musicId || automationConfig.musicId || tplEff.musicId || 'none';
      const isNoMusic = chosenMusicId === 'none';
      const chosenMusicVol = isNoMusic ? 0 : (overrides.musicVolume ?? automationConfig.musicVolume ?? tplEff.musicVolume ?? 0.08);
      const chosenMusicTrackUrl = isNoMusic ? '' : (overrides.musicTrackUrl || automationConfig.musicTrackUrl || tplEff.musicTrackUrl || '');
      const chosenSubSettings = overrides.subtitleSettings || automationConfig.subtitleSettings || tplEff.subtitleSettings || null;
      const chosenSubStyle = overrides.subtitleStyle || chosenSubSettings?.presetId || automationConfig.subtitleStyle || 'mrbeast-viral';
      const slotId = automationConfig.id || automationConfig._id || null;
      const isNewDraft = activeAutomationIdRef.current === '__new__' || activeAutomationId === '__new__' || !slotId;

      const {
        id: _omitId,
        _id: _omitMongoId,
        nextRunAt: _omitNextRun,
        lastRunAt: _omitLastRun,
        topicsHistory: _omitHist,
        ...safeAutoConfig
      } = automationConfig;

      const payload = {
        action: 'save',
        ...safeAutoConfig,
        ...overrides,
        automationId: isNewDraft ? undefined : slotId,
        createNew: isNewDraft,
        scheduleTime: automationConfig.scheduleTime || '09:00',
        timezone: automationConfig.timezone || detectedBrowserTz,
        selectedChannelId: targetChId,
        voiceId: chosenVoiceId,
        elevenLabsVoiceId: chosenElVoiceId,
        voiceName: effVoiceMeta.activeVoiceDisplayName || (chosenVoiceId === 'adam' ? 'Adam' : ''),
        voiceModel: chosenVoiceModel,
        enableAudioTags: chosenEnableAudioTags,
        subtitleSettings: chosenSubSettings,
        subtitleStyle: chosenSubStyle,
        musicId: chosenMusicId,
        musicTrackUrl: chosenMusicTrackUrl,
        musicVolume: chosenMusicVol,
        uploadMode: overrides.uploadMode || automationConfig.uploadMode || tplEff.uploadMode || 'standard',
        privacyStatus: overrides.privacyStatus || automationConfig.privacyStatus || tplEff.privacyStatus || 'public'
      };
      const res = await fetch('/.netlify/functions/template-automation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        automationFetchSeqRef.current += 1;
        draftChannelTouchedRef.current = false;
        const saved = hydrateAutomationItem(data.automation || { ...automationConfig, ...payload });
        setAutomationConfig(saved);
        setActiveAutomationSlot(saved.id || null);
        if (Array.isArray(data.automations)) {
          const nextHydrated = data.automations.map(hydrateAutomationItem);
          setAutomationsList(nextHydrated);
          lastAutoPollSigRef.current = computeAutoPollSig(nextHydrated, data.activeSlotsUsed, data.quota || quotaStatus);
        } else {
          fetchAutomationConfig(saved.id || null);
        }
        if (typeof data.activeSlotsUsed === 'number' || typeof data.maxActiveSlots === 'number') {
          setAutomationPlanMeta(prev => ({
            ...prev,
            ...(typeof data.activeSlotsUsed === 'number' ? { activeSlotsUsed: data.activeSlotsUsed } : {}),
            ...(typeof data.maxActiveSlots === 'number' ? { maxActiveSlots: data.maxActiveSlots } : {}),
            ...(typeof data.activeSlotsQuotaConflict === 'boolean' ? { activeSlotsQuotaConflict: data.activeSlotsQuotaConflict } : {})
          }));
        }
        if (data.quota) {
          setQuotaStatus(data.quota);
        }
        setAutoStatusMessage(data.message || '✅ Automation schedule saved!');
        audioEngine.playSfx('success');
      } else {
        setAutoStatusMessage(`❌ ${data.message || data.error || 'Failed to save schedule'}`);
      }
    } catch (err) {
      setAutoStatusMessage(`❌ Error: ${err.message}`);
    } finally {
      setSavingAutomation(false);
    }
  };

  const handleToggleAutomation = async (targetId = null) => {
    const resolvedId = targetId || automationConfig.id || automationConfig._id;
    if (!resolvedId || activeAutomationId === '__new__') {
      await handleSaveAutomation({ status: automationConfig.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' });
      return;
    }
    setSavingAutomation(true);
    setAutoStatusMessage('');
    try {
      const token = getAuthToken() || '';
      const res = await fetch('/.netlify/functions/template-automation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action: 'toggle', automationId: resolvedId })
      });
      const data = await res.json();
      if (data.success) {
        if (data.automation) {
          setAutomationConfig(hydrateAutomationItem(data.automation));
        } else {
          setAutomationConfig(prev => ({ ...prev, status: data.status }));
        }
        if (Array.isArray(data.automations)) {
          setAutomationsList(data.automations.map(hydrateAutomationItem));
        }
        if (typeof data.activeSlotsUsed === 'number') {
          setAutomationPlanMeta(prev => ({ ...prev, activeSlotsUsed: data.activeSlotsUsed }));
        }
        setAutoStatusMessage(data.message);
        audioEngine.playSfx('click');
      } else {
        setAutoStatusMessage(`❌ ${data.message || data.error || 'Failed to toggle status'}`);
      }
    } catch (err) {
      setAutoStatusMessage(`❌ Error: ${err.message}`);
    } finally {
      setSavingAutomation(false);
    }
  };

  const handleDeleteAutomation = async (targetId) => {
    if (!targetId) return;
    if (!window.confirm('Delete this scheduled automation and its local run log?')) return;
    setDeletingAutomationId(targetId);
    setAutoStatusMessage('');
    try {
      const token = getAuthToken() || '';
      const res = await fetch('/.netlify/functions/template-automation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action: 'delete', automationId: targetId })
      });
      const data = await res.json();
      if (data.success) {
        automationFetchSeqRef.current += 1;
        draftChannelTouchedRef.current = false;
        const nextList = Array.isArray(data.automations) ? data.automations.map(hydrateAutomationItem) : [];
        setAutomationsList(nextList);
        lastAutoPollSigRef.current = computeAutoPollSig(nextList, data.activeSlotsUsed, quotaStatus);
        if (nextList.length > 0) {
          setActiveAutomationSlot(nextList[0].id);
          setAutomationConfig(nextList[0]);
        } else {
          setActiveAutomationSlot('__new__');
          setAutomationConfig(buildDraftAutomation());
        }
        if (typeof data.activeSlotsUsed === 'number') {
          setAutomationPlanMeta(prev => ({ ...prev, activeSlotsUsed: data.activeSlotsUsed }));
        }
        setAutoStatusMessage('🗑️ Scheduled automation deleted.');
        audioEngine.playSfx('click');
      } else {
        setAutoStatusMessage(`❌ ${data.error || data.message || 'Delete failed'}`);
      }
    } catch (err) {
      setAutoStatusMessage(`❌ Error: ${err.message}`);
    } finally {
      setDeletingAutomationId(null);
    }
  };

  const handleTriggerRunNow = async () => {
    if (triggeringRunNow) return;
    if (quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin') {
      audioEngine.playSfx('warning');
      setShowLimitModal(true);
      setAutoStatusMessage(`❌ Daily limit reached (${quotaStatus.dailyLimit || 1} video per 24 hours). Next run available in ${formatResetRemaining(quotaStatus?.nextResetTime, 'a few hours')}.`);
      return;
    }
    setTriggeringRunNow(true);
    setAutoStatusMessage("⏳ Launching single video run & YouTube auto-upload now...");
    audioEngine.playSfx('shimmer');
    try {
      const token = getAuthToken() || '';
      const targetTplId = automationConfig.templateId || 'world-mysteries';
      const tplEff = resolveEffectiveTemplateSettings(videoSettings, targetTplId);
      const chosenVoiceId = automationConfig.voiceId || tplEff.voiceId || 'adam';
      const effVoiceMeta = resolveVoiceMeta({ ...tplEff, voiceId: chosenVoiceId, elevenLabsVoiceId: automationConfig.elevenLabsVoiceId || tplEff.elevenLabsVoiceId });
      const chosenElVoiceId = automationConfig.elevenLabsVoiceId || effVoiceMeta.activeVoiceObj?.elevenLabsId || '';
      const isRunChosenAz = effVoiceMeta.activeVoiceObj?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoiceId || '');
      const runVoiceModel = isRunChosenAz
        ? 'azure'
        : resolveVoiceModelClient(automationConfig.voiceModel || tplEff.voiceModel || DEFAULT_VOICE_MODEL, 'elevenlabs');
      const runEnableAudioTags = automationConfig.enableAudioTags !== undefined
        ? automationConfig.enableAudioTags !== false
        : (tplEff.enableAudioTags !== false);
      const runMusicId = automationConfig.musicId || tplEff.musicId || 'none';
      const isNoMusic = runMusicId === 'none';
      const runMusicVol = isNoMusic ? 0 : (automationConfig.musicVolume ?? tplEff.musicVolume ?? 0.08);
      const runMusicTrackUrl = isNoMusic ? '' : (automationConfig.musicTrackUrl || tplEff.musicTrackUrl || '');
      const runSubSettings = automationConfig.subtitleSettings || tplEff.subtitleSettings || null;
      const runSubStyle = runSubSettings?.presetId || automationConfig.subtitleStyle || 'mrbeast-viral';
      const isIslamic = automationConfig.templateId === 'islamic-stories-hindi';
      const isIslamic60s = automationConfig.templateId === 'islamic-stories-60s';
      const isIslamic60sCinema = automationConfig.templateId === 'islamic-stories-60s-cinema';
      const isTimeTravel = automationConfig.templateId === 'time-travel-influencer';
      const isFamilyDrama = automationConfig.templateId === 'family-micro-drama';
      const isWhatActuallyHappens = automationConfig.templateId === 'what-actually-happens';
      const isCouldYouSurvive = automationConfig.templateId === 'could-you-survive';
      const isKannadaSurvivalScience = automationConfig.templateId === 'kannada-survival-science';
      const isKannadaEpicMythology = automationConfig.templateId === 'kannada-epic-mythology';

      let runTopic = automationConfig.topic || '';
      if (isIslamic && automationConfig.islamicStoryMode === 'custom') {
        runTopic = automationConfig.islamicCustomTopic || automationConfig.topic || '';
      } else if (isIslamic60s && (automationConfig.islamic60sStoryMode || 'random') === 'custom') {
        runTopic = automationConfig.islamic60sCustomTopic || automationConfig.topic || '';
      } else if (isIslamic60sCinema && (automationConfig.islamic60sCinemaStoryMode || 'random') === 'custom') {
        runTopic = automationConfig.islamic60sCinemaCustomTopic || automationConfig.topic || '';
      } else if (isWhatActuallyHappens && automationConfig.whatActuallyHappensStoryMode === 'custom') {
        runTopic = automationConfig.whatActuallyHappensCustomTopic || automationConfig.topic || '';
      } else if (isCouldYouSurvive && automationConfig.couldYouSurviveStoryMode === 'custom') {
        runTopic = automationConfig.couldYouSurviveCustomTopic || automationConfig.topic || '';
      } else if (isKannadaSurvivalScience && automationConfig.kannadaSurvivalStoryMode === 'custom') {
        runTopic = automationConfig.kannadaSurvivalCustomTopic || automationConfig.topic || '';
      } else if (isKannadaEpicMythology && automationConfig.kannadaEpicMythologyStoryMode === 'custom') {
        runTopic = automationConfig.kannadaEpicMythologyCustomTopic || automationConfig.topic || '';
      } else if (isTimeTravel && automationConfig.timeTravelStoryMode === 'custom') {
        runTopic = automationConfig.timeTravelTopic || automationConfig.topic || '';
      } else if (isFamilyDrama && automationConfig.familyEpisodeMode === 'custom') {
        runTopic = automationConfig.familyCustomTopic || automationConfig.topic || '';
      }

      const slotId = (activeAutomationId && activeAutomationId !== '__new__') ? (automationConfig.id || automationConfig._id || activeAutomationId) : undefined;
      const res = await fetch('/.netlify/functions/template-automation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action: 'run-now',
          ...(slotId ? { automationId: slotId } : {}),
          name: automationConfig.name || undefined,
          scheduleTime: automationConfig.scheduleTime || '09:00',
          timezone: automationConfig.timezone || detectedBrowserTz,
          totalDays: automationConfig.totalDays,
          templateId: automationConfig.templateId,
          topic: runTopic,
          prompt: runTopic,
          intervalHours: automationConfig.intervalHours || 24,
          // Islamic Stories
          islamicStoryMode: automationConfig.islamicStoryMode || 'random',
          islamicSeasonTag: automationConfig.islamicSeasonTag || 'ramadan',
          islamicSeriesId: automationConfig.islamicSeriesId || 'ISL-SER-001',
          islamicCustomTopic: automationConfig.islamicCustomTopic || '',
          islamicCharImageUrl: automationConfig.islamicCharImageUrl || '',
          // Islamic Stories 60s
          islamic60sStoryMode: automationConfig.islamic60sStoryMode || 'random',
          islamic60sSeriesId: automationConfig.islamic60sSeriesId || islamic60sSeriesList[0]?.seriesId || '',
          islamic60sCustomTopic: automationConfig.islamic60sCustomTopic || '',
          islamic60sCharImageUrl: automationConfig.islamic60sCharImageUrl || '',
          // Islamic Stories 60s — Film-Grade Cinema
          islamic60sCinemaStoryMode: automationConfig.islamic60sCinemaStoryMode || 'random',
          islamic60sCinemaSeriesId: automationConfig.islamic60sCinemaSeriesId || islamic60sSeriesList[0]?.seriesId || '',
          islamic60sCinemaCustomTopic: automationConfig.islamic60sCinemaCustomTopic || '',
          islamic60sCinemaCharImageUrl: automationConfig.islamic60sCinemaCharImageUrl || '',
          // What Actually Happens
          whatActuallyHappensStoryMode: automationConfig.whatActuallyHappensStoryMode === 'custom' ? 'custom' : 'random',
          whatActuallyHappensCustomTopic: automationConfig.whatActuallyHappensCustomTopic || '',
          // Could You Survive
          couldYouSurviveStoryMode: automationConfig.couldYouSurviveStoryMode === 'custom' ? 'custom' : 'random',
          couldYouSurviveCustomTopic: automationConfig.couldYouSurviveCustomTopic || '',
          // Kannada Survival & Science
          kannadaSurvivalStoryMode: automationConfig.kannadaSurvivalStoryMode === 'custom' ? 'custom' : 'random',
          kannadaSurvivalCustomTopic: automationConfig.kannadaSurvivalCustomTopic || '',
          // Kannada Epic Mythology & Puranas
          kannadaEpicMythologyStoryMode: automationConfig.kannadaEpicMythologyStoryMode === 'custom' ? 'custom' : 'random',
          kannadaEpicMythologyCustomTopic: automationConfig.kannadaEpicMythologyCustomTopic || '',
          // Time Travel Influencer
          timeTravelStoryMode: automationConfig.timeTravelStoryMode || 'library',
          timeTravelTopic: automationConfig.timeTravelTopic || '',
          timeTravelSeriesMode: automationConfig.timeTravelSeriesMode || 'new',
          timeTravelSeriesId: automationConfig.timeTravelSeriesId || '',
          timeTravelCharacterMode: automationConfig.timeTravelCharacterMode || 'random',
          timeTravelCharImageUrl: automationConfig.timeTravelCharImageUrl || '',
          timeTravelGender: automationConfig.timeTravelGender || 'auto',
          // Ghar Ki Kahani
          familyEpisodeMode: automationConfig.familyEpisodeMode || 'next',
          familyCustomTopic: automationConfig.familyCustomTopic || '',
          familyCastPhotoUrl: automationConfig.familyCastPhotoUrl || '',
          voiceId: chosenVoiceId,
          elevenLabsVoiceId: chosenElVoiceId,
          voiceName: effVoiceMeta.activeVoiceDisplayName || (chosenVoiceId === 'adam' ? 'Adam' : ''),
          voiceModel: runVoiceModel,
          enableAudioTags: runEnableAudioTags,
          voiceSpeed: automationConfig.voiceSpeed || tplEff.voiceSpeed || 1.20,
          subtitleSettings: runSubSettings,
          subtitleStyle: runSubStyle,
          musicId: runMusicId,
          musicTrackUrl: runMusicTrackUrl,
          musicVolume: runMusicVol,
          uploadMode: automationConfig.uploadMode || tplEff.uploadMode || 'standard',
          privacyStatus: automationConfig.privacyStatus || tplEff.privacyStatus || 'public',
          selectedChannelId: automationTargetChannel?.channelId || selectedChannel?.channelId || automationConfig.selectedChannelId || '',
          autoUploadToYouTube: automationConfig.autoUploadToYouTube !== false
        })
      });

      if (res.status === 429) {
        const errData = await res.json().catch(() => ({}));
        audioEngine.playSfx('warning');
        setQuotaStatus(prev => ({
          ...prev,
          isLimitReached: true,
          remaining: 0,
          dailyLimit: errData.dailyLimit || prev?.dailyLimit || 1,
          usedToday: errData.usedToday || prev?.usedToday || 1,
          nextResetTime: errData.nextResetTime || prev?.nextResetTime,
          resetCountdownMs: errData.resetCountdownMs || prev?.resetCountdownMs
        }));
        setShowLimitModal(true);
        setAutoStatusMessage(`❌ Daily limit reached: You can generate up to ${errData.dailyLimit || 1} video per 24 hours.`);
        return;
      }

      const data = await res.json();
      if (data.billing) {
        updateStoredUserBilling(data.billing);
      }
      if (data.success) {
        setAutoStatusMessage(data.message || `🚀 Video dispatched! Rendering in progress.`);
        audioEngine.playSfx('success');
        if (data.automation) {
          automationFetchSeqRef.current += 1;
          const updated = hydrateAutomationItem(data.automation);
          setAutomationConfig(updated);
          setActiveAutomationSlot(updated.id || null);
        }
        if (Array.isArray(data.automations)) {
          const nextHydrated = data.automations.map(hydrateAutomationItem);
          setAutomationsList(nextHydrated);
          lastAutoPollSigRef.current = computeAutoPollSig(nextHydrated, automationPlanMeta.activeSlotsUsed, quotaStatus);
        } else {
          fetchAutomationConfig('__keep__');
        }
        fetchQuotaStatus();
      } else {
        setAutoStatusMessage(`❌ Run failed: ${data.message || data.error || 'Unknown error'}`);
      }
    } catch (err) {
      setAutoStatusMessage(`❌ Run failed: ${err.message}`);
    } finally {
      setTriggeringRunNow(false);
    }
  };

  const uid = user?.id || user?.userId || user?._id || '';
  const threadCacheKey = uid ? `shortsai_threads_${uid}` : 'shortsai_all_threads';

  const generatingTpl = ACTIVE_TEMPLATES.find(t => t.id === generatingTemplateId) || ACTIVE_TEMPLATES[0];
  const generatingTplEff = getTplEffective(generatingTpl?.id);
  const generatingVoiceMeta = resolveVoiceMeta(generatingTplEff);
  const generatingTplChannelInfo = getEffectiveChannelForTemplate(generatingTpl?.id);
  const generatingTplChannel = generatingTplChannelInfo.channel;

  // Per-template voice / speed / subtitle / music handlers (scoped strictly to THAT template!)
  const handleVoiceChange = (targetTemplateId, newVal) => {
    const cleanTplId = typeof targetTemplateId === 'string' ? targetTemplateId : 'world-mysteries';
    if (newVal === '__open_studio__') {
      openTemplateInStudio('voices', cleanTplId);
      return;
    }
    if (newVal === '__inherit__') {
      audioEngine.playSfx('click');
      resetTemplateSettings(cleanTplId, ['voice']);
      return;
    }
    audioEngine.playSfx('click');
    const matched = getVoiceById(newVal) || STATIC_VOICE_MAP.get(String(newVal || '').toLowerCase()) || null;
    const chosenId = matched?.id || newVal;
    const isAzure = matched?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenId || '');
    const chosenElId = isAzure ? '' : (matched?.elevenLabsId || (matched?.source === 'elevenlabs' ? matched.id : chosenId));
    if (typeof updateTemplateSettings === 'function') {
      updateTemplateSettings(cleanTplId, {
        voiceId: chosenId,
        elevenLabsVoiceId: chosenElId,
        voiceName: matched?.name || ''
      });
    }
  };

  const handleSpeedChange = (targetTemplateId, newVal) => {
    if (newVal === undefined) return;
    const cleanTplId = typeof targetTemplateId === 'string' ? targetTemplateId : 'world-mysteries';
    const clamped = Math.max(SPEED_MIN, Math.min(SPEED_MAX, Number(newVal) || SPEED_DEF));
    if (typeof updateTemplateSettings === 'function') {
      updateTemplateSettings(cleanTplId, { voiceSpeed: clamped });
    }
  };

  const handleTemplateSubtitlePresetChange = (targetTemplateId, presetId) => {
    if (presetId === '__open_studio__') {
      openTemplateInStudio('subtitles', targetTemplateId);
      return;
    }
    if (presetId === '__inherit__') {
      audioEngine.playSfx('click');
      resetTemplateSettings(targetTemplateId, ['subtitles']);
      return;
    }
    audioEngine.playSfx('click');
    const presets = (allSubtitlePresets && allSubtitlePresets.length > 0) ? allSubtitlePresets : SUBTITLE_STYLES;
    const presetObj = presets.find(p => p.id === presetId);
    if (!presetObj) return;
    const baseSub = videoSettings?.subtitleSettings || {};
    const nextSub = {
      ...baseSub,
      ...presetObj,
      presetId: presetObj.id,
      animation: presetObj.animation || presetObj.style || baseSub.animation || 'pop',
      style: presetObj.style || presetObj.animation || baseSub.style || 'pop'
    };
    updateTemplateSettings(targetTemplateId, { subtitleSettings: nextSub });
  };

  const handleTemplateMusicChange = (targetTemplateId, trackId) => {
    if (trackId === '__open_studio__') {
      openTemplateInStudio('music', targetTemplateId);
      return;
    }
    if (trackId === '__inherit__') {
      audioEngine.playSfx('click');
      resetTemplateSettings(targetTemplateId, ['music', 'publish']);
      return;
    }
    audioEngine.playSfx('click');
    const catalog = (allMusicTracks && allMusicTracks.length > 0) ? allMusicTracks : MUSIC_TRACKS;
    const track = getMusicTrackById(trackId, catalog) || catalog.find(m => m.id === trackId);
    const isNone = trackId === 'none';
    const tplEff = resolveEffectiveTemplateSettings(videoSettings, targetTemplateId);
    const vol = isNone ? 0 : (tplEff.musicVolume > 0 ? tplEff.musicVolume : (videoSettings?.musicVolume > 0 ? videoSettings.musicVolume : 0.08));
    updateTemplateSettings(targetTemplateId, {
      musicId: trackId,
      musicTrackUrl: isNone ? '' : (track?.audioUrl || track?.previewUrl || ''),
      musicVolume: vol,
      uploadMode: isNone ? 'remix_ready' : 'standard'
    });
  };

  const handleTemplateChannelChange = (targetTemplateId, nextChId) => {
    if (nextChId === '__connect__') {
      audioEngine.playSfx('shimmer');
      openGoogleOAuthPopup('templates');
      return;
    }
    if (!nextChId || nextChId === '__inherit__') {
      audioEngine.playSfx('click');
      if (typeof resetTemplateSettings === 'function') {
        resetTemplateSettings(targetTemplateId, ['channel']);
      }
      return;
    }
    audioEngine.playSfx('click');
    const ch = channelsById.get(nextChId) || channels.find(c => c.channelId === nextChId) || null;
    if (typeof updateTemplateSettings === 'function') {
      updateTemplateSettings(targetTemplateId, {
        selectedChannelId: nextChId,
        channelTitle: ch?.channelTitle || ch?.title || ''
      });
    }
  };

  const handleAutomateVoiceChange = (newVal) => {
    const tplId = automationConfig.templateId || 'world-mysteries';
    if (newVal === '__open_studio__') {
      setShowAutomateModal(false);
      openTemplateInStudio('voices', tplId);
      return;
    }
    audioEngine.playSfx('click');
    if (newVal === '__inherit__') {
      const tplEff = getTplEffective(tplId);
      const tMeta = resolveVoiceMeta(tplEff);
      const tObj = tMeta.activeVoiceObj;
      const tIsAz = tObj?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(tMeta.voiceId || '');
      const tElId = tIsAz ? '' : (tObj?.elevenLabsId || tplEff.elevenLabsVoiceId || tMeta.voiceId);
      setAutomationConfig(prev => ({
        ...prev,
        voiceId: tMeta.voiceId || 'adam',
        elevenLabsVoiceId: tElId,
        voiceName: tMeta.activeVoiceDisplayName || ''
      }));
      return;
    }
    const matched = getVoiceById(newVal) || STATIC_VOICE_MAP.get(String(newVal || '').toLowerCase()) || null;
    const chosenId = matched?.id || newVal;
    const isAzure = matched?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenId || '');
    const chosenElId = isAzure ? '' : (matched?.elevenLabsId || (matched?.source === 'elevenlabs' ? matched.id : chosenId));

    // Apply only to this automation schedule so other schedules using the same template stay independent
    setAutomationConfig(prev => ({
      ...prev,
      voiceId: chosenId,
      elevenLabsVoiceId: chosenElId,
      voiceName: matched?.name || ''
    }));
  };

  const handleAutomateSubtitlePresetChange = (presetId) => {
    const tplId = automationConfig.templateId || 'world-mysteries';
    if (presetId === '__open_studio__') {
      setShowAutomateModal(false);
      openTemplateInStudio('subtitles', tplId);
      return;
    }
    audioEngine.playSfx('click');
    if (presetId === '__inherit__') {
      const tplEff = getTplEffective(tplId);
      setAutomationConfig(prev => ({
        ...prev,
        subtitleSettings: tplEff.subtitleSettings || null,
        subtitleStyle: tplEff.subtitleSettings?.presetId || 'mrbeast-viral'
      }));
      return;
    }
    const presets = (allSubtitlePresets && allSubtitlePresets.length > 0) ? allSubtitlePresets : SUBTITLE_STYLES;
    const presetObj = presets.find(p => p.id === presetId);
    if (!presetObj) return;
    const baseSub = automationConfig.subtitleSettings || videoSettings?.subtitleSettings || {};
    const nextSub = {
      ...baseSub,
      ...presetObj,
      presetId: presetObj.id,
      animation: presetObj.animation || presetObj.style || baseSub.animation || 'pop',
      style: presetObj.style || presetObj.animation || baseSub.style || 'pop'
    };
    setAutomationConfig(prev => ({
      ...prev,
      subtitleSettings: nextSub,
      subtitleStyle: nextSub.presetId
    }));
  };

  const handleAutomateMusicChange = (trackId) => {
    const tplId = automationConfig.templateId || 'world-mysteries';
    if (trackId === '__open_studio__') {
      setShowAutomateModal(false);
      openTemplateInStudio('music', tplId);
      return;
    }
    audioEngine.playSfx('click');
    if (trackId === '__inherit__') {
      const tplEff = getTplEffective(tplId);
      const tIsNone = tplEff.uploadMode === 'remix_ready' || tplEff.musicId === 'none' || !tplEff.musicId;
      const tMId = tIsNone ? 'none' : tplEff.musicId;
      setAutomationConfig(prev => ({
        ...prev,
        musicId: tMId,
        musicTrackUrl: tIsNone ? '' : (tplEff.musicTrackUrl || ''),
        musicVolume: tIsNone ? 0 : (tplEff.musicVolume ?? 0.08),
        uploadMode: tplEff.uploadMode || (tIsNone ? 'remix_ready' : 'standard')
      }));
      return;
    }
    const catalog = (allMusicTracks && allMusicTracks.length > 0) ? allMusicTracks : MUSIC_TRACKS;
    const track = getMusicTrackById(trackId, catalog) || catalog.find(m => m.id === trackId);
    const isNone = trackId === 'none';
    const vol = isNone ? 0 : (automationConfig.musicVolume > 0 ? automationConfig.musicVolume : (videoSettings?.musicVolume > 0 ? videoSettings.musicVolume : 0.08));
    const trackUrl = isNone ? '' : (track?.audioUrl || track?.previewUrl || '');
    const nextUploadMode = isNone ? 'remix_ready' : 'standard';
    setAutomationConfig(prev => ({
      ...prev,
      musicId: trackId,
      musicTrackUrl: trackUrl,
      musicVolume: vol,
      uploadMode: nextUploadMode
    }));
  };

  const handleAutomateChannelChange = (chId) => {
    const tplId = automationConfig.templateId || 'world-mysteries';
    if (chId === '__connect__') {
      audioEngine.playSfx('shimmer');
      openGoogleOAuthPopup('templates');
      return;
    }
    audioEngine.playSfx('click');
    draftChannelTouchedRef.current = true;
    if (!chId || chId === '__inherit__') {
      const tplChan = getEffectiveChannelForTemplate(tplId);
      setAutomationConfig(prev => ({
        ...prev,
        selectedChannelId: tplChan.channelId || selectedChannel?.channelId || ''
      }));
      return;
    }
    // Strictly update THIS automation slot's channel; never mutate other automations or card overrides
    setAutomationConfig(prev => ({ ...prev, selectedChannelId: chId }));
  };

  const automationTplChan = getEffectiveChannelForTemplate(automationConfig.templateId || 'world-mysteries');
  const automationTargetChannel = (automationConfig.selectedChannelId && channelsById.get(automationConfig.selectedChannelId))
    || automationTplChan.channel
    || selectedChannel
    || channels.find(c => c.isDefault)
    || channels[0]
    || null;
  const isAutomationChannelExpired = !!(automationTargetChannel && (automationTargetChannel.needsReconnect || automationTargetChannel.isTokenExpired));
  const selectedAutomationTpl = ACTIVE_TEMPLATES.find(t => t.id === automationConfig.templateId) || ACTIVE_TEMPLATES[0];

  // Fetch eligible series for Time Travel Influencer Part 2 continuation from Section C
  useEffect(() => {
    const chId = timeTravelTargetChannel?.channelId || selectedChannel?.channelId || selectedChannelId;
    if (!chId || !user) {
      setEligibleSeries([]);
      return;
    }
    let isCancelled = false;
    setLoadingSeries(true);
    const fetchSeries = async () => {
      try {
        const token = getAuthToken() || '';
        const res = await fetch(`/.netlify/functions/template-series?channelId=${encodeURIComponent(chId)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data.series || []);
          if (!isCancelled) {
            setEligibleSeries(list);
            if (list.length > 0) {
              setSelectedSeriesId(prev => (prev && list.some(s => s.seriesId === prev) ? prev : list[0].seriesId));
            } else {
              setSelectedSeriesId(null);
              setSeriesMode('new');
            }
          }
        } else {
          if (!isCancelled) {
            setEligibleSeries([]);
            setSelectedSeriesId(null);
            setSeriesMode('new');
          }
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('[TemplatesPage] Failed to fetch eligible series:', err);
          setEligibleSeries([]);
        }
      } finally {
        if (!isCancelled) setLoadingSeries(false);
      }
    };
    fetchSeries();
    return () => { isCancelled = true; };
  }, [timeTravelTargetChannel?.channelId, selectedChannel?.channelId, selectedChannelId, user]);

  // Synchronize characterMode default when Time Travel target channel has/lacks a permanent face
  useEffect(() => {
    if (timeTravelTargetChannel?.characterImageUrl) {
      setCharacterMode(prev => (prev === 'upload' ? 'upload' : 'channel'));
    } else {
      setCharacterMode(prev => (prev === 'channel' ? 'random' : prev));
    }
  }, [timeTravelTargetChannel?.channelId, timeTravelTargetChannel?.characterImageUrl]);

  // Fetch Ghar Ki Kahani (GKK-001) cast photos from show_cast collection
  useEffect(() => {
    if (!user) return;
    let isCancelled = false;
    const fetchCast = async () => {
      try {
        const token = getAuthToken() || '';
        const res = await fetch('/.netlify/functions/show-cast?showId=GKK-001', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled && data.characters) {
            setCastPhotos(prev => ({ ...prev, ...data.characters }));
          }
        }
      } catch (err) {
        console.warn('[TemplatesPage] Failed to fetch show-cast:', err);
      }
    };
    fetchCast();
    return () => { isCancelled = true; };
  }, [user]);

  const handleSaveCastPhoto = async (characterId) => {
    const rawUrl = (castInputUrls[characterId] || '').trim();
    if (!rawUrl) {
      setErrorMsg('Please enter an image URL.');
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setErrorMsg('Image URL must use http: or https:');
        return;
      }
    } catch (e) {
      setErrorMsg('Please enter a valid, well-formed image URL.');
      return;
    }
    setSavingCastId(characterId);
    try {
      const token = getAuthToken() || '';
      const res = await fetch('/.netlify/functions/show-cast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({
          showId: 'GKK-001',
          characterId,
          imageUrl: rawUrl
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCastPhotos(prev => ({ ...prev, [characterId]: rawUrl }));
        setCastInputUrls(prev => ({ ...prev, [characterId]: '' }));
        audioEngine.playSfx('success');
      } else {
        setErrorMsg(data.error || 'Failed to save character photo.');
      }
    } catch (e) {
      setErrorMsg(e.message || 'Error saving photo.');
    } finally {
      setSavingCastId(null);
    }
  };

  const handleRemoveCastPhoto = async (characterId) => {
    setSavingCastId(characterId);
    try {
      const token = getAuthToken() || '';
      const res = await fetch('/.netlify/functions/show-cast', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({
          showId: 'GKK-001',
          characterId
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCastPhotos(prev => ({ ...prev, [characterId]: null }));
        audioEngine.playSfx('click');
      } else {
        setErrorMsg(data.error || 'Failed to remove character photo.');
      }
    } catch (e) {
      setErrorMsg(e.message || 'Error removing photo.');
    } finally {
      setSavingCastId(null);
    }
  };

  // Listen for OAuth completion from popup
  useEffect(() => {
    const handleAuthMessage = (event) => {
      if (event.data?.type === 'BANG_OAUTH_SUCCESS') {
        const token = getAuthToken();
        fetch('/.netlify/functions/google-oauth?action=channels', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        })
          .then(res => res.json())
          .then(data => {
            if (data && Array.isArray(data.channels)) {
              const norm = data.channels.map(normalizeChannel);
              setChannels(norm);
              const def = norm.find(c => c.isDefault) || norm[0];
              if (def?.channelId) {
                setSelectedChannelId(prev => (prev && norm.some(c => c.channelId === prev && c.channelId !== def.channelId) ? prev : def.channelId));
              }
              setErrorMsg(null);
            }
          })
          .catch(() => { });
        fetchAutomationConfig('__keep__');
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, []);

  // Cleanup abort controller on unmount
  useEffect(() => {
    return () => {
      launchInFlightRef.current = false;
      if (abortControllerRef.current) {
        try { abortControllerRef.current.abort(); } catch (e) { }
      }
    };
  }, []);

  // Poll generation status
  useEffect(() => {
    if (!isGenerating || !generatingThreadId) return;

    let timer;
    let stopped = false;
    const pollStatus = async () => {
      if (stopped) return;
      try {
        const res = await fetch(`/.netlify/functions/story-approval?threadId=${encodeURIComponent(generatingThreadId)}&_t=${Date.now()}`);
        if (res.ok && !stopped) {
          const data = await res.json();
          if (data.status === 'CANCELLED') {
            launchInFlightRef.current = false;
            setIsGenerating(false);
            setLaunchingId(null);
            setCancelNotice('Generation cancelled.');
            return;
          }
          if (data.status === 'FAILED' || data.status === 'RENDER_FAILED' || data.status === 'EXECUTION_TIMEOUT') {
            launchInFlightRef.current = false;
            setIsGenerating(false);
            setLaunchingId(null);
            audioEngine.playSfx('warning');

            const combinedErr = `${data.errorMessage || ''} ${data.detailedError || ''}`;
            const isNoUnused = /no unused (?:stories|simulation topics|survival scenarios?) left/i.test(combinedErr);
            const canRetryAt = isNoUnused
              ? null
              : (data.canRetryAt || new Date(Date.now() + (data.retryCooldownSeconds || 300) * 1000).toISOString());
            setFailedExecutionInfo({
              threadId: generatingThreadId,
              templateId: generatingTemplateId,
              isNoUnused,
              errorMessage: isNoUnused
                ? (generatingTemplateId === 'what-actually-happens'
                  ? 'No unused simulation topics left in library for this selection.'
                  : (generatingTemplateId === 'could-you-survive' || generatingTemplateId === 'kannada-survival-science'
                    ? 'No unused survival scenarios left in library for this selection.'
                    : 'No unused stories left for this selection.'))
                : (data.errorMessage || 'Our AI rendering engine encountered an unexpected hiccup. Your credit has been preserved.'),
              detailedError: data.detailedError || null,
              failedNode: data.failedNode || null,
              canRetryAt,
              topic: (customTopics[generatingTemplateId] || '').trim()
            });

            // Immediately re-fetch user quota & live credit balance so refunded credit reflects in Navbar
            fetchAutomationConfig('__keep__');
            fetchQuotaStatus();
            verifySession().then(u => u && updateStoredUserBilling(u)).catch(() => { });
            return;
          }
          if (data.status === 'COMPLETED' || data.videoUrl || data.story?.videoUrl) {
            launchInFlightRef.current = false;
            setIsGenerating(false);
            setLaunchingId(null);
            audioEngine.playSfx('boom');
            const vUrl = data.videoUrl || data.story?.videoUrl || '';
            const ytUrl = data.youtubeUrl || data.story?.youtubeUrl || (data.videoId ? `https://youtube.com/shorts/${data.videoId}` : '');
            const currentTpl = ACTIVE_TEMPLATES.find(t => t.id === generatingTemplateId) || ACTIVE_TEMPLATES[0];
            const currentCustomTopic = (customTopics[generatingTemplateId] || '').trim();
            const vidTitle = data.title || data.story?.title || currentCustomTopic || currentTpl.title;

            try {
              const stored = JSON.parse(localStorage.getItem(threadCacheKey) || '[]');
              const ytNotice = ytUrl ? `🎉 **Video Uploaded to YouTube!**\n\n📺 ${ytUrl}` : `🎉 **Video Render Complete!**`;
              const updated = stored.map(t => {
                if ((t.threadId || t.id) === generatingThreadId) {
                  const prevMsgs = Array.isArray(t.messages) ? t.messages : [];
                  const alreadyHasYt = ytUrl
                    ? prevMsgs.some(m => (m.youtubeUrl === ytUrl) || (m.content || '').includes(ytUrl))
                    : prevMsgs.some(m => (m.content || '').includes('Video Render Complete'));
                  return {
                    ...t,
                    status: 'COMPLETED',
                    uploadStatus: ytUrl ? (data.uploadStatus || 'PROCESSING') : (data.uploadStatus || 'PENDING'),
                    videoUrl: vUrl,
                    youtubeUrl: ytUrl,
                    videoId: data.videoId || data.story?.videoId || t.videoId || null,
                    bytesUploaded: data.bytesUploaded ?? t.bytesUploaded ?? null,
                    channelTitle: data.channelTitle || t.channelTitle || selectedChannel?.channelTitle || selectedChannel?.title || null,
                    privacyStatus: data.privacyStatus || t.privacyStatus || null,
                    templateId: generatingTemplateId,
                    templateName: currentTpl?.title || null,
                    finalSettings: data.finalSettings || t.finalSettings || null,
                    title: vidTitle,
                    scenes: data.scenes || data.story?.scenes || t.scenes,
                    youtubeDescription: data.youtubeDescription || data.story?.youtubeDescription || t.youtubeDescription,
                    tags: data.tags || data.story?.tags || t.tags,
                    messages: alreadyHasYt
                      ? prevMsgs
                      : [...prevMsgs, { role: 'assistant', youtubeUrl: ytUrl || null, content: ytNotice }]
                  };
                }
                return t;
              });
              localStorage.setItem(threadCacheKey, JSON.stringify(updated));
            } catch (e) {
              console.warn('[TemplatesPage] localStorage update error:', e);
            }

            setSuccessInfo({
              message: ytUrl ? '🎉 Video produced and uploaded to YouTube Shorts!' : '🎉 Video produced and rendered successfully!',
              threadId: generatingThreadId,
              videoUrl: vUrl,
              youtubeUrl: ytUrl,
              videoId: data.videoId || data.story?.videoId,
              title: vidTitle
            });
            return;
          }
        }
      } catch (err) {
        console.warn('[TemplatesPage] Polling warning:', err.message);
      }
      if (!stopped) {
        timer = setTimeout(pollStatus, 3500);
      }
    };

    timer = setTimeout(pollStatus, 3500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [isGenerating, generatingThreadId, generatingTemplateId, customTopics]);

  // ── Launch handler ──
  const handleLaunchTemplate = async (templateId, options = {}) => {
    if (launchInFlightRef.current || isGenerating || launchingId) {
      console.warn('[TemplatesPage] Duplicate launch blocked while generation is already active.');
      return;
    }
    audioEngine.playSfx('click');
    if (!user) { if (typeof onNavigate === 'function') onNavigate('login'); return; }

    const isRetry = !!options.isRetry;

    if (quotaStatus?.maintenanceMode) {
      audioEngine.playSfx('warning');
      setErrorMsg(`🛠️ Maintenance Notice: ${quotaStatus.maintenanceNotice || 'AI Template generation is currently paused for maintenance.'}`);
      return;
    }

    if (!isRetry && quotaStatus?.isLimitReached) {
      audioEngine.playSfx('warning');
      setShowLimitModal(true);
      return;
    }

    const launchChanInfo = getEffectiveChannelForTemplate(templateId);
    const launchChannel = launchChanInfo.channel;
    if (launchChanInfo.isTokenExpired) {
      audioEngine.playSfx('warning');
      setErrorMsg(`⚠️ YouTube Authorization Expired: The connection for "${launchChannel?.title || launchChannel?.channelTitle || 'your channel'}" has expired. Please click Reconnect before launching.`);
      return;
    }

    const targetTpl = ACTIVE_TEMPLATES.find(t => t.id === templateId) || ACTIVE_TEMPLATES[0];
    const targetTopic = (customTopics[templateId] || '').trim();
    if (templateId === 'islamic-stories-hindi' && islamicStoryMode === 'custom' && !islamicCustomTopic.trim()) {
      audioEngine.playSfx('warning');
      setErrorMsg('✍️ Please enter your custom Islamic episode topic before generating.');
      return;
    }
    if (templateId === 'islamic-stories-60s-cinema') {
      if (islamic60sCinemaStoryMode === 'custom' && !islamic60sCinemaCustomTopic.trim()) {
        audioEngine.playSfx('warning');
        setCustomizingId('islamic-stories-60s-cinema');
        setErrorMsg('✍️ Please enter your custom story topic for Film-Grade Cinema before generating.');
        return;
      }
      if (islamic60sCinemaStoryMode === 'series' && (!islamic60sCinemaSeriesId || islamic60sSeriesList.length === 0)) {
        audioEngine.playSfx('warning');
        setCustomizingId('islamic-stories-60s-cinema');
        setErrorMsg('📖 No 60s Multi-Part Series are available in the sheet yet. Choose Random Library or Custom Topic instead.');
        return;
      }
    }
    if (templateId === 'islamic-stories-60s') {
      if (islamic60sStoryMode === 'custom' && !islamic60sCustomTopic.trim()) {
        audioEngine.playSfx('warning');
        setCustomizingId('islamic-stories-60s');
        setErrorMsg('✍️ Please enter your custom 60s Islamic story topic before generating.');
        return;
      }
      if (islamic60sStoryMode === 'series' && (!islamic60sSeriesId || islamic60sSeriesList.length === 0)) {
        audioEngine.playSfx('warning');
        setCustomizingId('islamic-stories-60s');
        setErrorMsg('📖 No 60s Multi-Part Series are available in the sheet yet. Choose Random Library or Custom Topic instead.');
        return;
      }
    }
    if (templateId === 'what-actually-happens' && wahStoryMode === 'custom' && !wahCustomTopic.trim()) {
      audioEngine.playSfx('warning');
      setCustomizingId('what-actually-happens');
      setErrorMsg('✍️ Please enter your custom "What Actually Happens" simulation topic before generating.');
      return;
    }
    if (templateId === 'could-you-survive' && cysStoryMode === 'custom' && !cysCustomTopic.trim()) {
      audioEngine.playSfx('warning');
      setCustomizingId('could-you-survive');
      setErrorMsg('✍️ Please enter your custom "Could You Survive?" survival scenario before generating.');
      return;
    }
    if (templateId === 'kannada-survival-science' && kssStoryMode === 'custom' && !kssCustomTopic.trim()) {
      audioEngine.playSfx('warning');
      setCustomizingId('kannada-survival-science');
      setErrorMsg('✍️ Please enter your custom "Kannada Survival & Science" topic (e.g., ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ಏನು ಮಾಡಬೇಕು?) before generating.');
      return;
    }
    if (templateId === 'kannada-epic-mythology' && kemStoryMode === 'custom' && !kemCustomTopic.trim()) {
      audioEngine.playSfx('warning');
      setCustomizingId('kannada-epic-mythology');
      setErrorMsg('✍️ Please enter your custom "Kannada Epic Mythology & Puranas" topic (e.g., ಕರ್ಣನ ಕವಚ ಕುಂಡಲದ ರಹಸ್ಯ) before generating.');
      return;
    }
    const effectiveRunTopic = templateId === 'islamic-stories-hindi'
      ? (islamicStoryMode === 'custom' ? islamicCustomTopic.trim() : '')
      : (templateId === 'islamic-stories-60s'
        ? (islamic60sStoryMode === 'custom' ? islamic60sCustomTopic.trim() : '')
        : (templateId === 'islamic-stories-60s-cinema'
          ? (islamic60sCinemaStoryMode === 'custom' ? islamic60sCinemaCustomTopic.trim() : '')
          : (templateId === 'what-actually-happens'
            ? (wahStoryMode === 'custom' ? wahCustomTopic.trim() : '')
            : (templateId === 'could-you-survive'
              ? (cysStoryMode === 'custom' ? cysCustomTopic.trim() : '')
              : (templateId === 'kannada-survival-science'
                ? (kssStoryMode === 'custom' ? kssCustomTopic.trim() : '')
                : (templateId === 'kannada-epic-mythology'
                  ? (kemStoryMode === 'custom' ? kemCustomTopic.trim() : '')
                  : targetTopic))))));
    const newThreadId = `thread-template-${templateId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    launchInFlightRef.current = true;
    setLaunchingId(templateId);
    setIsGenerating(true);
    setGeneratingThreadId(newThreadId);
    setGeneratingTemplateId(templateId);
    setIsCancelling(false);
    setCancelNotice(null);
    setFailedExecutionInfo(null);
    setErrorMsg(null);
    setSuccessInfo(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const token = getAuthToken() || '';
      const effectiveSettings = resolveEffectiveTemplateSettings(videoSettings, templateId);
      const effectiveVoiceMeta = resolveVoiceMeta(effectiveSettings);
      const chosenVoiceId = effectiveVoiceMeta.activeVoiceObj?.id || effectiveSettings.voiceId || 'adam';
      const isChosenAzure = effectiveVoiceMeta.activeVoiceObj?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoiceId || '');
      const elevenLabsVoiceId = isChosenAzure
        ? ''
        : (effectiveVoiceMeta.activeVoiceObj?.elevenLabsId || effectiveSettings.elevenLabsVoiceId || (chosenVoiceId === 'adam' ? 'pNInz6obpgDQGcFmaJgB' : chosenVoiceId));
      const chosenVoiceModel = isChosenAzure
        ? 'azure'
        : resolveVoiceModelClient(effectiveSettings.effectiveVoiceModel || effectiveSettings.voiceModel || DEFAULT_VOICE_MODEL, 'elevenlabs');
      const chosenEnableAudioTags = effectiveSettings.enableAudioTags !== false;
      const clampedSpeed = Math.max(SPEED_MIN, Math.min(SPEED_MAX, Number(effectiveSettings.voiceSpeed ?? SPEED_DEF)));
      flushSettingsSync().catch(() => { });

      try {
        const provisional = {
          id: newThreadId,
          threadId: newThreadId,
          sessionId,
          templateId,
          channelId: launchChanInfo.channelId || selectedChannelId || null,
          channelTitle: launchChanInfo.channelTitle || launchChannel?.channelTitle || launchChannel?.title || null,
          finalSettings: {
            voiceId: chosenVoiceId,
            elevenLabsVoiceId,
            voiceName: effectiveVoiceMeta.activeVoiceDisplayName,
            voiceModel: chosenVoiceModel,
            enableAudioTags: chosenEnableAudioTags,
            voiceSpeed: clampedSpeed,
            language: targetTpl.language || 'Hindi'
          },
          title: effectiveRunTopic ? `${targetTpl.title}: ${effectiveRunTopic.slice(0, 80)}` : `${targetTpl.title} [1-Click]`,
          rawUserInput: effectiveRunTopic || `${targetTpl.title} (Autonomous Video)`,
          status: 'GENERATING',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: [
            {
              role: 'system',
              content: `1-Click Autonomous Generation started for template: ${targetTpl.title}.`
            }
          ]
        };
        const stored = JSON.parse(localStorage.getItem(threadCacheKey) || '[]');
        localStorage.setItem(threadCacheKey, JSON.stringify([provisional, ...stored.filter(t => (t.threadId || t.id) !== newThreadId)]));
      } catch (e) {
        console.warn('[TemplatesPage] localStorage write error:', e);
      }

      const chosenSubtitlePreset = effectiveSettings.subtitleSettings?.presetId || effectiveSettings.subtitleStyle || 'hormozi';
      const isNoMusic = effectiveSettings.uploadMode === 'remix_ready' || effectiveSettings.musicId === 'none' || !effectiveSettings.musicId;
      const chosenMusicId = isNoMusic ? 'none' : effectiveSettings.musicId;
      const chosenMusic = isNoMusic ? null : getMusicTrackById(chosenMusicId, allMusicTracks);
      const chosenMusicUrl = isNoMusic ? '' : (effectiveSettings.musicTrackUrl || chosenMusic?.audioUrl || '');
      const chosenMusicVol = isNoMusic ? 0 : (effectiveSettings.musicVolume ?? 0.08);
      const isTargetNativeVoice = targetTpl.id === 'time-travel-influencer' || !!targetTpl.isNativeVoice;
      const targetChannelToUse = launchChanInfo.channelId || selectedChannelId || undefined;

      // Section B: Compute exact payload fields for Time Travel Influencer
      const effectiveStoryMode = (storyMode === 'custom' && targetTopic) ? 'custom' : 'library';
      const effectiveSeriesMode = (seriesMode === 'continue' && selectedSeriesId) ? 'continue' : 'new';
      const effectiveSeriesId = effectiveSeriesMode === 'continue' ? selectedSeriesId : null;
      const effectiveCharacterMode = characterMode; // 'channel' | 'upload' | 'random'
      let resolvedCharUrl = '';
      if (effectiveCharacterMode === 'channel') {
        resolvedCharUrl = launchChannel?.characterImageUrl || '';
      } else if (effectiveCharacterMode === 'upload') {
        resolvedCharUrl = characterImageUrl.trim();
      } else {
        resolvedCharUrl = '';
      }
      const effectiveSaveChannelFace = Boolean(effectiveCharacterMode === 'upload' && saveChannelFaceCheckbox && resolvedCharUrl);
      const chName = launchChannel?.characterName || '';
      const chGender = launchChannel?.characterGender || '';

      let launchRequestBody;
      if (templateId === 'islamic-stories-60s-cinema') {
        const modeCinema = islamic60sCinemaStoryMode === 'series' ? 'series' : (islamic60sCinemaStoryMode === 'custom' ? 'custom' : 'random');
        const effectiveCinemaVoiceId = chosenVoiceId || 'MbS9nsh44HIwAcjGIOe2';
        const effectiveCinemaElId = elevenLabsVoiceId || effectiveCinemaVoiceId || 'MbS9nsh44HIwAcjGIOe2';
        launchRequestBody = {
          templateId: 'islamic-stories-60s-cinema',
          templateName: 'ZIKR-E-MOJIZA FILM-GRADE [4 Direct Video Scenes - 60s] - Webhook Based',
          showId: 'ISL-60-001',
          storyMode: modeCinema,
          seasonTag: '',
          ...(modeCinema === 'series' ? { seriesId: islamic60sCinemaSeriesId } : {}),
          ...(modeCinema === 'custom' ? { customEpisodeTopic: islamic60sCinemaCustomTopic.trim(), prompt: islamic60sCinemaCustomTopic.trim() } : {}),
          characterImages: islamic60sCinemaCharImageUrl.trim() ? { custom: islamic60sCinemaCharImageUrl.trim() } : {},
          ...(islamic60sCinemaResolution ? { videoResolution: islamic60sCinemaResolution } : {}),
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          privacyStatus: effectiveSettings.privacyStatus || 'private',
          aspectRatio: '9:16',
          language: 'Hindi',
          visualStyle: targetTpl.visualStyle || 'Historical Arab-Islamic Film-Grade Realism',
          voiceId: effectiveCinemaVoiceId,
          elevenLabsVoiceId: effectiveCinemaElId,
          voiceName: effectiveVoiceMeta.activeVoiceDisplayName || 'Aaditya K / Zurqan (Calm Deep)',
          voiceModel: chosenVoiceModel || 'elevenlabs-v4',
          enableAudioTags: Boolean(effectiveSettings.enableAudioTags === true),
          voiceSpeed: Math.max(SPEED_MIN, Math.min(SPEED_MAX, Number(effectiveSettings.voiceSpeed ?? 1.06))),
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          musicId: 'none',
          musicTrackUrl: '',
          musicVolume: 0,
          uploadMode: effectiveSettings.uploadMode || 'standard',
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset || 'none',
          isRetry
        };
      } else if (templateId === 'islamic-stories-60s') {
        const mode60 = (islamic60sStoryMode === 'season' && islamic60sSeasons.length === 0) ? 'random' : islamic60sStoryMode;

        launchRequestBody = {
          templateId: 'islamic-stories-60s',
          templateName: 'Islamic Stories 60s [Hindi]',
          showId: 'ISL-60-001',
          storyMode: mode60,
          seasonTag: '',
          ...(mode60 === 'series' ? { seriesId: islamic60sSeriesId } : {}),
          ...(mode60 === 'custom' ? { customEpisodeTopic: islamic60sCustomTopic.trim(), prompt: islamic60sCustomTopic.trim() } : {}),
          characterImages: islamic60sCharImageUrl.trim() ? { custom: islamic60sCharImageUrl.trim() } : {},
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          privacyStatus: effectiveSettings.privacyStatus || 'public',
          aspectRatio: '9:16',
          language: 'Hindi',
          visualStyle: targetTpl.visualStyle || 'Cinematic Realistic Historical',
          voiceId: chosenVoiceId,
          elevenLabsVoiceId,
          voiceName: effectiveVoiceMeta.activeVoiceDisplayName,
          voiceModel: chosenVoiceModel,
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: clampedSpeed,
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          musicId: chosenMusicId,
          musicTrackUrl: chosenMusicUrl,
          musicVolume: chosenMusicVol,
          uploadMode: effectiveSettings.uploadMode || 'standard',
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset,
          isRetry
        };
      } else if (templateId === 'what-actually-happens') {
        const modeWah = wahStoryMode === 'custom' ? 'custom' : 'random';
        const resolvedWahMusicId = isNoMusic ? 'none' : (effectiveSettings.musicId || 'synth');
        const resolvedWahMusic = isNoMusic ? null : getMusicTrackById(resolvedWahMusicId, allMusicTracks);
        const resolvedWahMusicUrl = isNoMusic ? '' : (effectiveSettings.musicTrackUrl || resolvedWahMusic?.audioUrl || '');

        launchRequestBody = {
          templateId: 'what-actually-happens',
          templateName: 'WHAT ACTUALLY HAPPENS [4 Direct Video Scenes - 45s] - Webhook Based',
          showId: 'WAH-001',
          storyMode: modeWah,
          ...(modeWah === 'custom' ? { customEpisodeTopic: wahCustomTopic.trim(), prompt: wahCustomTopic.trim() } : {}),
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          privacyStatus: effectiveSettings.privacyStatus || 'public',
          aspectRatio: '9:16',
          language: 'English',
          visualStyle: targetTpl.visualStyle || 'Photorealistic 3D Scientific Simulation',
          voiceId: chosenVoiceId,
          elevenLabsVoiceId,
          voiceName: effectiveVoiceMeta.activeVoiceDisplayName,
          voiceModel: chosenVoiceModel,
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: clampedSpeed,
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          musicId: resolvedWahMusicId,
          musicTrackUrl: resolvedWahMusicUrl,
          musicVolume: chosenMusicVol,
          uploadMode: effectiveSettings.uploadMode || 'standard',
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset,
          isRetry
        };
      } else if (templateId === 'could-you-survive') {
        const modeCys = cysStoryMode === 'custom' ? 'custom' : 'random';
        const resolvedCysMusicId = isNoMusic ? 'none' : (effectiveSettings.musicId || 'ambient');
        const resolvedCysMusic = isNoMusic ? null : getMusicTrackById(resolvedCysMusicId, allMusicTracks);
        const resolvedCysMusicUrl = isNoMusic ? '' : (effectiveSettings.musicTrackUrl || resolvedCysMusic?.audioUrl || '');

        launchRequestBody = {
          templateId: 'could-you-survive',
          templateName: 'COULD YOU SURVIVE [4 Direct Video Scenes - 45s] - Webhook Based',
          showId: 'CYS-001',
          storyMode: modeCys,
          ...(modeCys === 'custom' ? { customEpisodeTopic: cysCustomTopic.trim(), prompt: cysCustomTopic.trim() } : {}),
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          privacyStatus: effectiveSettings.privacyStatus || 'public',
          aspectRatio: '9:16',
          language: 'English',
          visualStyle: targetTpl.visualStyle || 'Stylized 3D CGI Blender Animation (Tactical Survival)',
          voiceId: chosenVoiceId,
          elevenLabsVoiceId,
          voiceName: effectiveVoiceMeta.activeVoiceDisplayName,
          voiceModel: chosenVoiceModel,
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: clampedSpeed,
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          musicId: resolvedCysMusicId,
          musicTrackUrl: resolvedCysMusicUrl,
          musicVolume: chosenMusicVol,
          uploadMode: effectiveSettings.uploadMode || 'standard',
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset,
          isRetry
        };
      } else if (templateId === 'kannada-survival-science') {
        const modeKss = kssStoryMode === 'custom' ? 'custom' : 'random';
        const resolvedKssMusicId = isNoMusic ? 'none' : (effectiveSettings.musicId || 'ambient');
        const resolvedKssMusic = isNoMusic ? null : getMusicTrackById(resolvedKssMusicId, allMusicTracks);
        const resolvedKssMusicUrl = isNoMusic ? '' : (effectiveSettings.musicTrackUrl || resolvedKssMusic?.audioUrl || '');

        launchRequestBody = {
          templateId: 'kannada-survival-science',
          templateName: 'KANNADA SURVIVAL & SCIENCE [4 Direct Video Scenes - 45s] - Webhook Based',
          showId: 'KSS-001',
          storyMode: modeKss,
          ...(modeKss === 'custom' ? { customEpisodeTopic: kssCustomTopic.trim(), prompt: kssCustomTopic.trim() } : {}),
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          privacyStatus: effectiveSettings.privacyStatus || 'public',
          aspectRatio: '9:16',
          language: 'Kannada',
          visualStyle: targetTpl.visualStyle || 'Stylized 3D CGI Blender Animation (Kannada Survival & Science)',
          voiceId: chosenVoiceId || 'ZP395Tqu6ul3fSRx4wAj',
          elevenLabsVoiceId: elevenLabsVoiceId || 'ZP395Tqu6ul3fSRx4wAj',
          voiceName: effectiveVoiceMeta.activeVoiceDisplayName || 'Bharadwaj',
          voiceModel: chosenVoiceModel || 'elevenlabs-v4',
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: clampedSpeed,
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          musicId: resolvedKssMusicId,
          musicTrackUrl: resolvedKssMusicUrl,
          musicVolume: isNoMusic ? 0 : (effectiveSettings.musicVolume ?? 0.09),
          uploadMode: effectiveSettings.uploadMode || 'standard',
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset || 'kannada-survival-pop',
          isRetry
        };
      } else if (templateId === 'kannada-epic-mythology') {
        const modeKem = kemStoryMode === 'custom' ? 'custom' : 'random';
        const resolvedKemMusicId = isNoMusic ? 'none' : (effectiveSettings.musicId || 'epic');
        const resolvedKemMusic = isNoMusic ? null : getMusicTrackById(resolvedKemMusicId, allMusicTracks);
        const resolvedKemMusicUrl = isNoMusic ? '' : (effectiveSettings.musicTrackUrl || resolvedKemMusic?.audioUrl || '');

        launchRequestBody = {
          templateId: 'kannada-epic-mythology',
          templateName: 'KANNADA EPIC MYTHOLOGY & PURANAS [4 Direct Video Scenes - 45s] - Webhook Based',
          showId: 'KEM-001',
          storyMode: modeKem,
          ...(modeKem === 'custom' ? { customEpisodeTopic: kemCustomTopic.trim(), prompt: kemCustomTopic.trim() } : {}),
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          privacyStatus: effectiveSettings.privacyStatus || 'public',
          aspectRatio: '9:16',
          language: 'Kannada',
          visualStyle: targetTpl.visualStyle || 'Epic Cinematic 3D Mythological CGI (Mahabharata & Puranas)',
          voiceId: chosenVoiceId || 'ZP395Tqu6ul3fSRx4wAj',
          elevenLabsVoiceId: elevenLabsVoiceId || (isChosenAzure ? '' : 'ZP395Tqu6ul3fSRx4wAj'),
          voiceName: effectiveVoiceMeta.activeVoiceDisplayName || 'Bharadwaj',
          voiceModel: chosenVoiceModel || 'elevenlabs-v4',
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: clampedSpeed,
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          musicId: resolvedKemMusicId,
          musicTrackUrl: resolvedKemMusicUrl,
          musicVolume: isNoMusic ? 0 : (effectiveSettings.musicVolume ?? 0.09),
          uploadMode: effectiveSettings.uploadMode || 'standard',
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset || 'kannada-survival-pop',
          isRetry
        };
      } else {
        launchRequestBody = {
          templateId,
          threadId: newThreadId,
          sessionId,
          selectedChannelId: targetChannelToUse,
          token,
          showId: templateId === 'family-micro-drama' ? 'GKK-001' : (templateId === 'islamic-stories-hindi' ? 'ISL-001' : undefined),
          storyMode: templateId === 'islamic-stories-hindi' ? islamicStoryMode : (templateId === 'time-travel-influencer' ? effectiveStoryMode : undefined),
          seasonTag: templateId === 'islamic-stories-hindi' && islamicStoryMode === 'season' ? islamicSeasonTag : undefined,
          characterImages: templateId === 'islamic-stories-hindi' && islamicCharImageUrl ? { custom: islamicCharImageUrl } : undefined,
          episodeMode: templateId === 'family-micro-drama' ? episodeMode : undefined,
          customEpisodeTopic: templateId === 'family-micro-drama' ? (episodeMode === 'custom' ? customEpisodeIdea.trim() : '') : (templateId === 'islamic-stories-hindi' ? (islamicStoryMode === 'custom' ? islamicCustomTopic.trim() : '') : undefined),
          prompt: templateId === 'family-micro-drama'
            ? (episodeMode === 'custom' ? customEpisodeIdea.trim() : '')
            : templateId === 'islamic-stories-hindi'
              ? (islamicStoryMode === 'custom' ? islamicCustomTopic.trim() : (islamicStoryMode === 'season' ? ("Season: " + islamicSeasonTag) : (islamicStoryMode === 'series' ? ("Series: " + islamicSeriesId) : 'Random Islamic Story')))
              : (isTargetNativeVoice ? (effectiveStoryMode === 'custom' ? targetTopic : '') : targetTopic),
          voiceId: isTargetNativeVoice ? '' : chosenVoiceId,
          elevenLabsVoiceId: isTargetNativeVoice ? '' : elevenLabsVoiceId,
          voiceName: isTargetNativeVoice ? '' : effectiveVoiceMeta.activeVoiceDisplayName,
          voiceModel: isTargetNativeVoice ? undefined : chosenVoiceModel,
          enableAudioTags: chosenEnableAudioTags,
          voiceSpeed: clampedSpeed,
          voiceVolume: effectiveSettings.voiceVolume ?? 1.0,
          subtitleSettings: effectiveSettings.subtitleSettings || null,
          subtitleStyle: chosenSubtitlePreset,
          musicId: chosenMusicId,
          musicTrackUrl: chosenMusicUrl,
          musicVolume: chosenMusicVol,
          uploadMode: effectiveSettings.uploadMode || 'standard',
          privacyStatus: effectiveSettings.privacyStatus || 'public',
          influencerGender: templateId === 'time-travel-influencer' ? influencerGender : undefined,
          characterImageUrl: templateId === 'time-travel-influencer' ? resolvedCharUrl : undefined,
          seriesMode: templateId === 'time-travel-influencer' ? effectiveSeriesMode : undefined,
          seriesId: templateId === 'islamic-stories-hindi' && islamicStoryMode === 'series' ? islamicSeriesId : (templateId === 'time-travel-influencer' ? effectiveSeriesId : undefined),
          characterMode: templateId === 'time-travel-influencer' ? effectiveCharacterMode : undefined,
          saveChannelFace: templateId === 'time-travel-influencer' ? effectiveSaveChannelFace : undefined,
          channelCharacterName: templateId === 'time-travel-influencer' ? chName : undefined,
          channelCharacterGender: templateId === 'time-travel-influencer' ? chGender : undefined,
          isRetry
        };
      }

      const res = await fetch('/.netlify/functions/generate-template', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': token ? `Bearer ${token}` : '' },
        body: JSON.stringify(launchRequestBody)
      });

      if (controller.signal.aborted) return;

      if (res.status === 429) {
        const errData = await res.json().catch(() => ({}));
        audioEngine.playSfx('warning');
        setQuotaStatus(prev => ({
          ...prev,
          isLimitReached: true,
          remaining: 0,
          nextResetTime: errData.nextResetTime || prev.nextResetTime,
          resetCountdownMs: errData.resetCountdownMs || prev.resetCountdownMs
        }));
        setShowLimitModal(true);
        launchInFlightRef.current = false;
        setIsGenerating(false);
        setLaunchingId(null);
        return;
      }

      if (res.status === 503) {
        const errData = await res.json().catch(() => ({}));
        audioEngine.playSfx('warning');
        setErrorMsg(errData.error || 'AI Template generation is currently in maintenance mode.');
        launchInFlightRef.current = false;
        setIsGenerating(false);
        setLaunchingId(null);
        return;
      }

      const data = await res.json();
      if (data.billing) {
        updateStoredUserBilling(data.billing);
      }
      if (!res.ok || !data.success) {
        const errText = data.message || data.errorMessage || data.error || 'Failed to dispatch template workflow';
        if (/no unused (?:stories|simulation topics|survival scenarios?) left/i.test(errText)) {
          audioEngine.playSfx('warning');
          setFailedExecutionInfo({
            threadId: newThreadId,
            templateId,
            isNoUnused: true,
            errorMessage: templateId === 'what-actually-happens'
              ? 'No unused simulation topics left in library for this selection.'
              : (templateId === 'could-you-survive' || templateId === 'kannada-survival-science'
                ? 'No unused survival scenarios left in library for this selection.'
                : 'No unused stories left for this selection.'),
            detailedError: errText,
            canRetryAt: null,
            topic: effectiveRunTopic
          });
          launchInFlightRef.current = false;
          setIsGenerating(false);
          setLaunchingId(null);
          return;
        }
        throw new Error(errText);
      }

      const resolvedThreadId = data.threadId || newThreadId;
      if (data.deduplicated && data.threadId && data.threadId !== newThreadId) {
        setGeneratingThreadId(data.threadId);
        try {
          const stored = JSON.parse(localStorage.getItem(threadCacheKey) || '[]');
          localStorage.setItem(threadCacheKey, JSON.stringify(stored.filter(t => (t.threadId || t.id) !== newThreadId)));
        } catch (_) {}
      }

      // Optimistically update quota and refresh from backend
      if (!data.deduplicated) {
        setQuotaStatus(prev => ({
          ...prev,
          usedToday: prev.usedToday + 1,
          remaining: Math.max(0, prev.remaining - 1),
          isLimitReached: (prev.remaining - 1) <= 0
        }));
      }
      fetchQuotaStatus();

      audioEngine.playSfx('success');
      setSuccessInfo({
        message: 'Autonomous pipeline dispatched! Producing video now...',
        threadId: resolvedThreadId
      });
    } catch (err) {
      if (err.name === 'AbortError' || controller.signal.aborted) {
        launchInFlightRef.current = false;
        console.log('[TemplatesPage] Generation request aborted.');
        return;
      }
      console.error('[TemplatesPage] Launch error:', err);
      audioEngine.playSfx('error');
      setErrorMsg(err.message || 'Something went wrong launching this template.');
      launchInFlightRef.current = false;
      setIsGenerating(false);
      setLaunchingId(null);
    }
  };

  // ── Cancel Handler ──
  const handleCancelTemplateGeneration = async () => {
    audioEngine.playSfx('click');
    setIsCancelling(true);

    if (abortControllerRef.current) {
      try { abortControllerRef.current.abort(); } catch (e) { }
    }

    const targetThreadId = generatingThreadId;

    if (targetThreadId) {
      try {
        const stored = JSON.parse(localStorage.getItem(threadCacheKey) || '[]');
        const updated = stored.map(t => {
          if ((t.threadId || t.id) === targetThreadId) {
            return {
              ...t,
              status: 'CANCELLED',
              errorMessage: 'Generation was cancelled by creator.',
              messages: [
                ...(t.messages || []),
                { role: 'assistant', content: '⏹️ Generation cancelled by creator from Templates.' }
              ]
            };
          }
          return t;
        });
        localStorage.setItem(threadCacheKey, JSON.stringify(updated));
      } catch (e) {
        console.warn('[TemplatesPage] Cancel localStorage error:', e);
      }
    }

    try {
      const token = getAuthToken();
      await fetch('/.netlify/functions/terminate-execution', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          threadId: targetThreadId,
          token,
          reason: 'Creator clicked Cancel Generation from Templates'
        })
      });
    } catch (e) {
      console.warn('[TemplatesPage] terminate-execution call error:', e.message);
    }

    launchInFlightRef.current = false;
    setIsGenerating(false);
    setLaunchingId(null);
    setIsCancelling(false);
    setSuccessInfo(null);
    setCancelNotice('Generation was successfully cancelled.');
    setTimeout(() => setCancelNotice(null), 5000);
  };

  // Weighted long-render step progression (~22m realistic pacing, 2h protection)
  const tplSceneText = generatingTpl.scenes || '5 Scenes';
  const tplDurationLabel = generatingTpl.tagline || `${generatingTpl.duration || '75s'} · ${tplSceneText} · ${generatingTpl.resolution || '1080p'}`;
  const templateSteps = [
    {
      icon: Cpu,
      color: generatingTpl.color,
      glow: `${generatingTpl.color}55`,
      durationMs: 18000,
      label: 'Bang AI Pipeline Dispatch & Library Sync',
      sub: `Initializing ${generatingTpl.label} production slot & anti-repeat guard`,
      logLines: [
        `Template → ${generatingTpl.title}`,
        `Session ID: ${generatingThreadId || 'studio-slot'}`,
        'Target Channel: ' + (generatingTplChannel?.channelTitle || generatingTplChannel?.title || generatingTplChannelInfo?.channelTitle || 'Connected Channel')
      ]
    },
    {
      icon: Brain,
      color: '#38bdf8',
      glow: 'rgba(56,189,248,0.35)',
      durationMs: 105000, // 1.75m
      label: `${generatingTpl.aiBrain}: Topic & Script Architect`,
      sub: `Selecting fresh story & writing ${tplSceneText.toLowerCase()} high-retention hooks`,
      logLines: [
        `Engine: ${generatingTpl.aiBrain}`,
        'Topic: ' + ((generatingTpl.id === 'what-actually-happens' && wahStoryMode === 'custom' && wahCustomTopic.trim())
          ? wahCustomTopic.trim()
          : (generatingTpl.id === 'could-you-survive' && cysStoryMode === 'custom' && cysCustomTopic.trim())
            ? cysCustomTopic.trim()
            : (generatingTpl.id === 'kannada-survival-science' && kssStoryMode === 'custom' && kssCustomTopic.trim())
              ? kssCustomTopic.trim()
              : (generatingTpl.id === 'kannada-epic-mythology' && kemStoryMode === 'custom' && kemCustomTopic.trim())
                ? kemCustomTopic.trim()
                : ((customTopics[generatingTpl.id] || '').trim() || `${generatingTpl.label} (Autonomous Selection)`)),
        'Verifying narrative accuracy & hook retention'
      ]
    },
    {
      icon: Clapperboard,
      color: '#f59e0b',
      glow: 'rgba(245,158,11,0.35)',
      durationMs: 195000, // 3.25m
      label: 'Multi-Act Screenplay & Visual Prompts',
      sub: `Scripting ${tplSceneText} with camera motion, lighting & quality audit`,
      logLines: [
        `Structure: ${tplSceneText} vertical short`,
        'Auditing spoken cadence & character continuity...',
        'Preparing visual scene prompts for HD synthesis'
      ]
    },
    {
      icon: Film,
      color: '#8b5cf6',
      glow: 'rgba(139,92,246,0.35)',
      durationMs: 480000, // 8m
      label: 'Parallel AI Video Scene Synthesis',
      sub: 'Generating high-definition vertical clips — main visual batch takes 8–18 mins',
      logLines: [
        `Rendering ${tplSceneText} in ${generatingTpl.resolution || '1080p'} vertical format...`,
        'Synchronizing cinematic camera motion & lighting',
        'Monitoring frame synthesis across Bang AI GPU nodes'
      ]
    },
    {
      icon: Mic2,
      color: '#ec4899',
      glow: 'rgba(236,72,153,0.35)',
      durationMs: 240000, // 4m
      label: 'Bang AI Studio Narration & Audio Mastering',
      sub: `Voice (${activeVoiceDisplayName} @ ${voiceSpeed.toFixed(2)}x) + dynamic audio balance`,
      logLines: [
        `Voice: ${activeVoiceDisplayName}${activeVoiceObj?.gender ? ` (${activeVoiceObj.gender})` : ''}`,
        `Pacing Speed: ${voiceSpeed.toFixed(2)}x`,
        'Mixing vocal clarity & background atmosphere'
      ]
    },
    {
      icon: Video,
      color: '#10b981',
      glow: 'rgba(16,185,129,0.35)',
      durationMs: 300000, // 5m
      label: 'Master HD Assembly & Direct Channel Publish',
      sub: 'Compositing captions, encoding master MP4 & delivering to YouTube',
      logLines: [
        `Master Output: ${generatingTpl.resolution || '1080p'} (9:16 Vertical)`,
        'Baking synchronized captions & final audio stem',
        'Finalizing upload & Bang AI Studio playback link'
      ]
    }
  ];

  // Memoized filtering & lookup structures so typing/ticks never rebuild card arrays needlessly
  const activeSubPresetsList = React.useMemo(
    () => (allSubtitlePresets && allSubtitlePresets.length > 0 ? allSubtitlePresets : SUBTITLE_STYLES),
    [allSubtitlePresets]
  );
  const activeMusicCatalogList = React.useMemo(
    () => (allMusicTracks && allMusicTracks.length > 0 ? allMusicTracks : MUSIC_TRACKS),
    [allMusicTracks]
  );
  const subPresetsById = React.useMemo(() => {
    const m = new Map();
    for (const p of activeSubPresetsList) if (p?.id) m.set(p.id, p);
    return m;
  }, [activeSubPresetsList]);
  const musicTracksById = React.useMemo(() => {
    const m = new Map();
    for (const t of activeMusicCatalogList) if (t?.id) m.set(t.id, t);
    return m;
  }, [activeMusicCatalogList]);

  const gkkCastStats = React.useMemo(() => {
    const missingCast = GHAR_KI_KAHANI_CHARACTERS.filter(c => c.required && !castPhotos[c.id]);
    const savedRequiredCount = GHAR_KI_KAHANI_CHARACTERS.filter(c => c.required && Boolean(castPhotos[c.id])).length;
    return { missingCast, hasRequiredGkkCast: missingCast.length === 0, savedRequiredCount };
  }, [castPhotos]);

  const filteredActive = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ACTIVE_TEMPLATES.filter(tpl => {
      if (activeCategory !== 'all' && tpl.category !== activeCategory) return false;
      if (!q) return true;
      return tpl.title.toLowerCase().includes(q) || tpl.desc.toLowerCase().includes(q) || tpl.label.toLowerCase().includes(q);
    });
  }, [activeCategory, searchQuery]);

  const filteredUpcoming = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return UPCOMING_TEMPLATES.filter(tpl => {
      if (activeCategory !== 'all' && tpl.category !== activeCategory) return false;
      if (!q) return true;
      return tpl.title.toLowerCase().includes(q) || tpl.desc.toLowerCase().includes(q) || tpl.label.toLowerCase().includes(q);
    });
  }, [activeCategory, searchQuery]);

  return (
    <AppShell user={user} currentRoutePath={currentRoutePath} onNavigate={onNavigate} collapsed={collapsed} onToggleCollapse={onToggleCollapse}>
      <div style={{
        flex: 1,
        width: '100%',
        height: isMobile ? 'auto' : '100%',
        minHeight: 0,
        backgroundColor: 'var(--bg-app)',
        color: 'var(--text-primary)',
        padding: isMobile ? '16px 12px 60px 12px' : '36px 32px 80px 32px',
        overflowY: isMobile ? 'visible' : 'auto',
        WebkitOverflowScrolling: 'touch'
      }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto' }}>

          {/* ── Top Header & Stats ── */}
          {/* ── Top Header & Stats ── */}
          <div style={{
            marginBottom: isMobile ? '20px' : '28px',
            background: isMobile ? 'var(--bg-card)' : 'transparent',
            border: isMobile ? '1px solid var(--border-subtle)' : 'none',
            borderRadius: isMobile ? '16px' : '0',
            padding: isMobile ? '14px 14px 16px 14px' : '0',
            boxShadow: isMobile ? '0 4px 20px rgba(0,0,0,0.12)' : 'none'
          }}>
            {/* Top Toolbar Row */}
            {isMobile ? (
              /* ── Mobile Toolbar Layout: Clean 2-Tier Stack ── */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                {/* Tier 1: System Status Badges */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '3px 9px', borderRadius: '99px',
                    background: 'var(--bg-pill)', border: '1px solid var(--border-subtle)',
                    fontSize: '10.5px', fontWeight: 700, color: 'var(--text-secondary)'
                  }}>
                    <Sparkles size={11} color="var(--accent-primary, #ff4f00)" />
                    45s–75s+ AI Pipelines
                  </span>
                  <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                    Engine Active
                  </span>
                </div>

                {/* Tier 2: User Action Chips (YouTube + Daily Quota side-by-side) */}
                {user && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {/* YouTube Chip */}
                    <div
                      ref={headerChannelMenuRef}
                      style={{
                        position: 'relative',
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '6px 10px', borderRadius: '10px',
                        background: 'var(--bg-input)',
                        border: showHeaderChannelMenu ? '1px solid var(--accent-primary, #ff4f00)' : '1px solid var(--border-subtle)',
                        fontSize: '11px', color: 'var(--text-secondary)', minWidth: 0
                      }}
                    >
                      <YouTubeIcon size={14} />
                      {loadingChannels ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>Loading...</span>
                      ) : channels.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playSfx('click');
                            if (channels.length > 0) setShowHeaderChannelMenu(prev => !prev);
                          }}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0, flex: 1,
                            background: 'none', border: 'none', padding: 0, cursor: 'pointer', outline: 'none'
                          }}
                        >
                          <span style={{
                            fontWeight: 600, color: 'var(--text-primary)',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            fontSize: '11px', flex: 1, textAlign: 'left'
                          }}>
                            {selectedChannel?.channelTitle || selectedChannel?.title || 'YouTube'}
                          </span>
                          {isChannelTokenExpired ? (
                            <span
                              onClick={(e) => { e.stopPropagation(); audioEngine.playSfx('shimmer'); openGoogleOAuthPopup('templates'); }}
                              style={{
                                background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)',
                                color: '#ef4444', padding: '1px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 700, cursor: 'pointer', flexShrink: 0
                              }}
                            >
                              Fix
                            </span>
                          ) : (
                            <ChevronDown size={12} style={{ color: 'var(--text-muted)', flexShrink: 0, transform: showHeaderChannelMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { audioEngine.playSfx('click'); if (typeof onNavigate === 'function') onNavigate('profile'); }}
                          style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent-primary, #ff4f00)', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          Connect YT
                        </button>
                      )}

                      {showHeaderChannelMenu && channels.length > 0 && (
                        <div style={{
                          position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 250,
                          width: '260px', maxWidth: '88vw',
                          background: 'var(--bg-card)', border: '1px solid var(--border-medium)',
                          borderRadius: '14px', padding: '6px',
                          boxShadow: '0 16px 38px rgba(0, 0, 0, 0.28)'
                        }}>
                          <div style={{ fontSize: '9.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', padding: '4px 8px 6px' }}>
                            Header Upload Channel
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', maxHeight: '220px', overflowY: 'auto' }}>
                            {channels.map(ch => {
                              const isSel = selectedChannel?.channelId === ch.channelId;
                              return (
                                <button
                                  key={ch.channelId}
                                  type="button"
                                  onClick={() => {
                                    audioEngine.playSfx('click');
                                    setSelectedChannelId(ch.channelId);
                                    setShowHeaderChannelMenu(false);
                                  }}
                                  style={{
                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                                    width: '100%', padding: '7px 8px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                                    background: isSel ? 'rgba(255, 79, 0, 0.1)' : 'transparent',
                                    color: 'var(--text-primary)', textAlign: 'left', outline: 'none'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                    {ch.avatarUrl ? (
                                      <img src={ch.avatarUrl} alt="" style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                                    ) : (
                                      <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        <YouTubeIcon size={12} />
                                      </div>
                                    )}
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontSize: '12px', fontWeight: isSel ? 700 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {ch.channelTitle || ch.title || 'YouTube Channel'}
                                      </div>
                                      {ch.isDefault && <div style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>Default</div>}
                                    </div>
                                  </div>
                                  {isSel && <Check size={14} color="var(--accent-primary, #ff4f00)" style={{ flexShrink: 0 }} />}
                                </button>
                              );
                            })}
                          </div>
                          <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '5px', paddingTop: '5px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderChannelMenu(false);
                                audioEngine.playSfx('shimmer');
                                openGoogleOAuthPopup('templates');
                              }}
                              style={{
                                width: '100%', padding: '6px 8px', borderRadius: '8px', border: 'none',
                                background: 'transparent', color: 'var(--accent-primary, #ff4f00)',
                                fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px'
                              }}
                            >
                              <Plus size={13} /> Connect YouTube Channel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Daily Quota Chip */}
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setShowLimitModal(true);
                      }}
                      title="Click to view 24-hour quota details & countdown"
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                        padding: '6px 10px', borderRadius: '10px',
                        background: quotaStatus.maintenanceMode
                          ? 'rgba(239, 68, 68, 0.12)'
                          : quotaStatus.isLimitReached
                            ? 'rgba(245, 158, 11, 0.12)'
                            : 'rgba(16, 185, 129, 0.12)',
                        border: `1px solid ${quotaStatus.maintenanceMode
                            ? 'rgba(239, 68, 68, 0.35)'
                            : quotaStatus.isLimitReached
                              ? 'rgba(245, 158, 11, 0.35)'
                              : 'rgba(16, 185, 129, 0.35)'
                          }`,
                        color: quotaStatus.maintenanceMode
                          ? '#ef4444'
                          : quotaStatus.isLimitReached
                            ? '#f59e0b'
                            : '#10b981',
                        fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                      }}
                    >
                      {quotaStatus.maintenanceMode ? (
                        <>
                          <AlertTriangle size={12} />
                          <span>Maintenance</span>
                        </>
                      ) : quotaStatus.isLimitReached ? (
                        <>
                          <Lock size={12} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} compactFirstToken fallback="Locked" />
                          </span>
                        </>
                      ) : (
                        <>
                          <Zap size={12} fill="#10b981" />
                          <span>{quotaStatus.remaining}/{quotaStatus.dailyLimit} Left</span>
                        </>
                      )}
                    </button>
                    {/* Automate Chip on Mobile */}
                    {(() => {
                      const activeAutos = automationsList.filter(a => a.status === 'ACTIVE');
                      const hasActiveAuto = activeAutos.length > 0;
                      return (
                        <button
                          type="button"
                          onClick={() => openAutomateModalForTemplate(null)}
                          style={{
                            gridColumn: '1 / -1',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '7px',
                            padding: '7px 12px',
                            borderRadius: '10px',
                            background: hasActiveAuto
                              ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(6, 182, 212, 0.14))'
                              : 'linear-gradient(135deg, rgba(255, 79, 0, 0.14), rgba(139, 92, 246, 0.12))',
                            border: hasActiveAuto
                              ? '1px solid rgba(16, 185, 129, 0.5)'
                              : '1px solid rgba(255, 79, 0, 0.35)',
                            color: hasActiveAuto ? '#10b981' : 'var(--text-primary)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          <span style={{
                            width: '6px', height: '6px', borderRadius: '50%',
                            background: hasActiveAuto ? '#10b981' : '#ff4f00'
                          }} />
                          <span>
                            ⚡ Automations: {hasActiveAuto ? `${activeAutos.length} Active` : (automationsList.length > 0 ? `${automationsList.length} Paused` : 'Schedule Videos')}
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                )}
              </div>
            ) : (
              /* ── Desktop Toolbar Layout: Clean Single-Row Alignment ── */
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                marginBottom: '16px',
                paddingBottom: '12px',
                borderBottom: '1px solid var(--border-subtle)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '4px 10px', borderRadius: '99px',
                    background: 'var(--bg-pill)', border: '1px solid var(--border-subtle)',
                    fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)'
                  }}>
                    <Sparkles size={11} color="var(--accent-primary, #ff4f00)" />
                    Autonomous Workflows
                  </span>
                  <span style={{
                    fontSize: '11px', fontWeight: 600, color: '#10b981',
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '4px 10px', borderRadius: '99px',
                    background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.22)'
                  }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                    Engine Online
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginLeft: 'auto' }}>
                  {/* Custom YouTube Channel Dropdown Popover in Header */}
                  {user && (
                    <div ref={headerChannelMenuRef} style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!loadingChannels && channels.length > 0) {
                            audioEngine.playSfx('click');
                            setShowHeaderChannelMenu(prev => !prev);
                          } else if (!loadingChannels && channels.length === 0) {
                            audioEngine.playSfx('shimmer');
                            openGoogleOAuthPopup('templates');
                          }
                        }}
                        title="Select Default Global YouTube Upload Channel"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '8px',
                          padding: '5px 11px 5px 10px', borderRadius: '99px',
                          background: 'var(--bg-card)',
                          border: `1px solid ${showHeaderChannelMenu ? 'rgba(255, 79, 0, 0.65)' : 'var(--border-subtle)'}`,
                          boxShadow: showHeaderChannelMenu
                            ? '0 0 0 3px rgba(255, 79, 0, 0.12), 0 4px 12px rgba(0, 0, 0, 0.08)'
                            : '0 1px 2px rgba(0, 0, 0, 0.04)',
                          fontSize: '12px', color: 'var(--text-primary)',
                          cursor: loadingChannels ? 'default' : 'pointer',
                          outline: 'none', transition: 'all 0.15s ease'
                        }}
                      >
                        {selectedChannel?.avatarUrl ? (
                          <img
                            src={selectedChannel.avatarUrl}
                            alt=""
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            style={{ width: '18px', height: '18px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                          />
                        ) : (
                          <YouTubeIcon size={15} />
                        )}

                        {loadingChannels ? (
                          <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>Loading YouTube...</span>
                        ) : channels.length > 0 ? (
                          <>
                            <span style={{ fontWeight: 700, maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {selectedChannel?.channelTitle || selectedChannel?.title || 'YouTube Connected'}
                              {selectedChannel?.isDefault ? ' (Default)' : ''}
                            </span>
                            {isChannelTokenExpired ? (
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  audioEngine.playSfx('shimmer');
                                  openGoogleOAuthPopup('templates');
                                }}
                                style={{
                                  background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)',
                                  color: '#ef4444', padding: '1px 7px', borderRadius: '99px', fontSize: '10px', fontWeight: 700, cursor: 'pointer'
                                }}
                              >
                                Reconnect
                              </span>
                            ) : (
                              <span
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '3px',
                                  fontSize: '10.5px', color: '#10b981', fontWeight: 700,
                                  padding: '1px 7px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.12)'
                                }}
                              >
                                ✓ Active
                              </span>
                            )}
                            <ChevronDown
                              size={13}
                              style={{
                                color: 'var(--text-muted)',
                                transition: 'transform 0.18s ease',
                                transform: showHeaderChannelMenu ? 'rotate(180deg)' : 'rotate(0deg)'
                              }}
                            />
                          </>
                        ) : (
                          <span style={{ color: 'var(--accent-primary, #ff4f00)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            Connect YouTube <ChevronRight size={12} />
                          </span>
                        )}
                      </button>

                      {showHeaderChannelMenu && channels.length > 0 && (
                        <div style={{
                          position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 250,
                          width: '305px', maxWidth: '90vw',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-medium)',
                          borderRadius: '14px',
                          padding: '8px',
                          boxShadow: '0 18px 44px rgba(0, 0, 0, 0.22)'
                        }}>
                          <div style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            padding: '4px 8px 6px', fontSize: '10px', fontWeight: 700,
                            color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em'
                          }}>
                            <span>Default Header Upload Channel</span>
                            <span>{channels.length} Connected</span>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', maxHeight: '240px', overflowY: 'auto' }}>
                            {channels.map((c) => {
                              const isSel = selectedChannel?.channelId === c.channelId;
                              const isExpired = c.needsReconnect || c.isTokenExpired || c.tokens?.needsReconnect;
                              return (
                                <button
                                  key={c.channelId}
                                  type="button"
                                  onClick={() => {
                                    audioEngine.playSfx('click');
                                    setSelectedChannelId(c.channelId);
                                    setShowHeaderChannelMenu(false);
                                  }}
                                  style={{
                                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                                    padding: '8px 10px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                                    background: isSel ? 'rgba(255, 79, 0, 0.09)' : 'transparent',
                                    color: 'var(--text-primary)', textAlign: 'left', outline: 'none',
                                    transition: 'background 0.14s ease'
                                  }}
                                  onMouseEnter={(e) => { if (!isSel) e.currentTarget.style.background = 'var(--bg-elevated)'; }}
                                  onMouseLeave={(e) => { if (!isSel) e.currentTarget.style.background = 'transparent'; }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                                    {c.avatarUrl ? (
                                      <img
                                        src={c.avatarUrl}
                                        alt={c.channelTitle || c.title || 'Channel'}
                                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                        style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: isSel ? '1.5px solid var(--accent-primary, #ff4f00)' : '1px solid var(--border-subtle)' }}
                                      />
                                    ) : (
                                      <div style={{
                                        width: '28px', height: '28px', borderRadius: '50%',
                                        background: 'rgba(239, 68, 68, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                      }}>
                                        <YouTubeIcon size={13} />
                                      </div>
                                    )}
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                        <span style={{
                                          fontSize: '12.5px', fontWeight: isSel ? 700 : 600,
                                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                                        }}>
                                          {c.channelTitle || c.title || 'YouTube Channel'}
                                        </span>
                                        {c.isDefault && (
                                          <span style={{
                                            fontSize: '9px', fontWeight: 700, padding: '1px 5px', borderRadius: '99px',
                                            background: 'var(--bg-elevated)', color: 'var(--text-muted)', flexShrink: 0
                                          }}>
                                            Default
                                          </span>
                                        )}
                                      </div>
                                      {c.customUrl && (
                                        <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                          {c.customUrl}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {isExpired ? (
                                    <span
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setShowHeaderChannelMenu(false);
                                        audioEngine.playSfx('shimmer');
                                        openGoogleOAuthPopup('templates');
                                      }}
                                      style={{
                                        padding: '2px 7px', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.12)',
                                        color: '#ef4444', fontSize: '10px', fontWeight: 700, flexShrink: 0
                                      }}
                                    >
                                      Reconnect
                                    </span>
                                  ) : isSel ? (
                                    <div style={{
                                      width: '20px', height: '20px', borderRadius: '50%',
                                      background: 'rgba(255, 79, 0, 0.14)', color: 'var(--accent-primary, #ff4f00)',
                                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                    }}>
                                      <Check size={12} strokeWidth={3} />
                                    </div>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>

                          <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '6px', paddingTop: '6px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderChannelMenu(false);
                                audioEngine.playSfx('shimmer');
                                openGoogleOAuthPopup('templates');
                              }}
                              style={{
                                width: '100%', padding: '7px 10px', borderRadius: '9px', border: 'none',
                                background: 'transparent', color: 'var(--accent-primary, #ff4f00)',
                                fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255, 79, 0, 0.08)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <Plus size={13} /> Connect Another Channel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Daily Quota Badge */}
                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setShowLimitModal(true);
                      }}
                      title="Click to view 24-hour quota details & countdown"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '5px 12px', borderRadius: '99px',
                        background: quotaStatus.maintenanceMode
                          ? 'rgba(239, 68, 68, 0.12)'
                          : quotaStatus.isLimitReached
                            ? 'rgba(245, 158, 11, 0.12)'
                            : 'rgba(16, 185, 129, 0.12)',
                        border: `1px solid ${quotaStatus.maintenanceMode
                            ? 'rgba(239, 68, 68, 0.35)'
                            : quotaStatus.isLimitReached
                              ? 'rgba(245, 158, 11, 0.35)'
                              : 'rgba(16, 185, 129, 0.35)'
                          }`,
                        color: quotaStatus.maintenanceMode
                          ? '#ef4444'
                          : quotaStatus.isLimitReached
                            ? '#f59e0b'
                            : '#10b981',
                        fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      {quotaStatus.maintenanceMode ? (
                        <>
                          <AlertTriangle size={14} />
                          <span>Maintenance Active</span>
                        </>
                      ) : quotaStatus.isLimitReached ? (
                        <>
                          <Lock size={13} />
                          <span>
                            Daily Limit Reached (0/{quotaStatus.dailyLimit}) <DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} prefix="· Resets in " fallback="24h" />
                          </span>
                        </>
                      ) : (
                        <>
                          <Zap size={13} fill="#10b981" />
                          <span>Quota: {quotaStatus.remaining}/{quotaStatus.dailyLimit} Left</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* ⚡ Automate Section in Top Right Corner */}
                  {user && (() => {
                    const activeAutos = automationsList.filter(a => a.status === 'ACTIVE');
                    const hasActiveAuto = activeAutos.length > 0;
                    return (
                      <button
                        type="button"
                        onClick={() => openAutomateModalForTemplate(null)}
                        title="Manage Multiple Autonomous Video Schedules"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          padding: '5px 14px',
                          borderRadius: '99px',
                          background: hasActiveAuto
                            ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.18), rgba(6, 182, 212, 0.15))'
                            : 'linear-gradient(135deg, rgba(255, 79, 0, 0.14), rgba(139, 92, 246, 0.12))',
                          border: hasActiveAuto
                            ? '1px solid rgba(16, 185, 129, 0.5)'
                            : '1px solid rgba(255, 79, 0, 0.4)',
                          color: hasActiveAuto ? '#10b981' : 'var(--text-primary)',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          boxShadow: hasActiveAuto ? '0 0 14px rgba(16, 185, 129, 0.2)' : '0 1px 3px rgba(255, 79, 0, 0.1)',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <span style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: hasActiveAuto ? '#10b981' : '#ff4f00',
                          boxShadow: hasActiveAuto ? '0 0 8px #10b981' : 'none'
                        }} />
                        <span>⚡ Automate</span>
                        <span style={{
                          padding: '1px 7px',
                          borderRadius: '99px',
                          fontSize: '10px',
                          fontWeight: 800,
                          background: hasActiveAuto ? 'rgba(16,185,129,0.2)' : 'rgba(255,79,0,0.16)',
                          color: hasActiveAuto ? '#10b981' : '#ff4f00'
                        }}>
                          {hasActiveAuto
                            ? `${activeAutos.length} Active`
                            : (automationsList.length > 0 ? `${automationsList.length} Saved` : 'Schedule')}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h1 className="font-display" style={{
                  fontSize: isMobile ? '22px' : 'clamp(25px, 3vw, 32px)',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  letterSpacing: '-0.025em',
                  margin: '0 0 6px 0',
                  lineHeight: 1.2
                }}>
                  Autonomous AI Templates
                </h1>
                <p style={{
                  fontSize: isMobile ? '12.5px' : '13.5px',
                  color: 'var(--text-secondary)',
                  margin: 0,
                  lineHeight: 1.55,
                  maxWidth: '680px'
                }}>
                  Instant 1-click video creation. Researches unrepeated stories, crafts high-retention screenplays, renders 1080p AI scenes, and publishes directly to YouTube Shorts.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '4px 10px', borderRadius: '99px',
                  background: 'rgba(245, 158, 11, 0.09)', border: '1px solid rgba(245, 158, 11, 0.25)',
                  color: '#d97706', fontSize: '11px', fontWeight: 700
                }}>
                  🇮🇳 7 Hindi Pipelines
                </span>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '4px 10px', borderRadius: '99px',
                  background: 'rgba(6, 182, 212, 0.1)', border: '1px solid rgba(6, 182, 212, 0.28)',
                  color: '#0891b2', fontSize: '11px', fontWeight: 700
                }}>
                  🇺🇸 2 English 3D Sims
                </span>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '4px 10px', borderRadius: '99px',
                  background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.28)',
                  color: '#059669', fontSize: '11px', fontWeight: 700
                }}>
                  🔱 2 ಕನ್ನಡ 3D Sims
                </span>
              </div>
            </div>

            {/* Maintenance Mode Banner */}
            {quotaStatus.maintenanceMode && (
              <div style={{
                marginTop: '12px', padding: isMobile ? '12px' : '12px 16px', borderRadius: '12px',
                background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)',
                color: '#ef4444', fontSize: isMobile ? '12px' : '13px', display: 'flex', alignItems: 'flex-start', gap: '10px'
              }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>Platform Maintenance:</strong> {quotaStatus.maintenanceNotice || 'AI Template generation is temporarily paused by the administrator for scheduled system updates.'}
                </div>
              </div>
            )}

            {/* Daily Limit Cooldown Banner */}
            {quotaStatus.isLimitReached && !quotaStatus.maintenanceMode && (
              <div style={{
                marginTop: '12px', padding: isMobile ? '12px' : '12px 16px', borderRadius: '12px',
                background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)',
                color: '#f59e0b', fontSize: isMobile ? '12px' : '13px',
                display: 'flex', flexDirection: isMobile ? 'column' : 'row',
                alignItems: isMobile ? 'stretch' : 'center',
                justifyContent: 'space-between', gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <Clock size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>24-Hour Cooldown Active:</strong> Limit of {quotaStatus.dailyLimit} video{quotaStatus.dailyLimit > 1 ? 's' : ''} reached today. Next unlocks in <strong><DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} fallback="24 hours" /></strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLimitModal(true)}
                  style={{
                    background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.35)',
                    color: '#f59e0b', padding: isMobile ? '8px 12px' : '4px 10px', borderRadius: '6px',
                    fontSize: isMobile ? '11.5px' : '11px', fontWeight: 700, cursor: 'pointer',
                    textAlign: 'center', width: isMobile ? '100%' : 'auto'
                  }}
                >
                  View Details
                </button>
              </div>
            )}
          </div>

          {/* ── Search & Filter Controls ── */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: '10px', marginBottom: isMobile ? '14px' : '16px',
            padding: isMobile ? '10px 12px' : '10px 14px', borderRadius: '14px',
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)'
          }}>
            {/* Category pills */}
            <div
              className={isMobile ? 'rail' : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                flexWrap: isMobile ? 'nowrap' : 'wrap',
                overflowX: isMobile ? 'auto' : 'visible',
                width: isMobile ? '100%' : 'auto',
                paddingBottom: isMobile ? '4px' : '0'
              }}
            >
              {CATEGORIES.map(cat => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => { audioEngine.playSfx('click'); setActiveCategory(cat.id); }}
                    style={{
                      padding: '6px 13px', borderRadius: '99px', cursor: 'pointer',
                      border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                      background: active ? 'var(--text-primary)' : 'var(--bg-input)',
                      color: active ? 'var(--bg-app)' : 'var(--text-secondary)',
                      fontSize: '12px', fontWeight: active ? 700 : 600, transition: 'all 0.15s ease',
                      whiteSpace: 'nowrap', flexShrink: 0
                    }}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', width: isMobile ? '100%' : 'auto', minWidth: isMobile ? '100%' : '220px', flex: isMobile ? '1 1 100%' : '0 1 280px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search templates or topics..."
                style={{
                  width: '100%', padding: '7px 28px 7px 30px', borderRadius: '8px',
                  border: '1px solid var(--border-subtle)', background: 'var(--bg-input)',
                  color: 'var(--text-primary)', fontSize: '12.5px', outline: 'none',
                  boxSizing: 'border-box', transition: 'border-color 0.15s ease'
                }}
                onFocus={e => e.target.style.borderColor = 'var(--accent-primary, #ff4f00)'}
                onBlur={e => e.target.style.borderColor = 'var(--border-subtle)'}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center'
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* ── Design Studio Profile & Multi-Template Sync Bar ── */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px',
            marginBottom: isMobile ? '18px' : '24px',
            padding: isMobile ? '10px 12px' : '10px 16px',
            borderRadius: '12px',
            background: 'var(--bg-elevated)',
            border: customizedTemplateIds.length > 0 ? '1px solid rgba(99, 102, 241, 0.35)' : '1px solid var(--border-subtle)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <Globe size={14} color={customizedTemplateIds.length > 0 ? '#818cf8' : '#10b981'} />
              <span>
                <strong style={{ color: 'var(--text-primary)' }}>Global Studio Default:</strong>{' '}
                {activeVoiceDisplayName} ({voiceSpeed.toFixed(2)}x) · {((allSubtitlePresets || SUBTITLE_STYLES).find(s => s.id === (videoSettings?.subtitleSettings?.presetId || 'mrbeast-viral'))?.name || 'Viral Pop')} · {videoSettings?.uploadMode === 'remix_ready' || videoSettings?.musicId === 'none' ? 'No BGM' : (getMusicTrackById(videoSettings?.musicId, allMusicTracks)?.name || videoSettings?.musicId || 'Studio BGM')}
              </span>
              {customizedTemplateIds.length > 0 ? (
                <span style={{
                  fontSize: '10.5px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px',
                  background: 'rgba(99, 102, 241, 0.14)', color: '#818cf8', border: '1px solid rgba(99, 102, 241, 0.3)'
                }}>
                  {customizedTemplateIds.length} customized per-template
                </span>
              ) : (
                <span style={{
                  fontSize: '10.5px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px',
                  background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.28)'
                }}>
                  All 10 templates synced
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {customizedTemplateIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('success');
                    syncAllTemplatesToGlobal();
                  }}
                  style={{
                    padding: '5px 11px', borderRadius: '8px', cursor: 'pointer',
                    background: 'rgba(99, 102, 241, 0.14)', border: '1px solid rgba(99, 102, 241, 0.35)',
                    color: '#818cf8', fontSize: '11.5px', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '5px'
                  }}
                >
                  <Layers size={12} />
                  <span>Sync All Templates to Global</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openTemplateInStudio('voices', null)}
                style={{
                  padding: '5px 11px', borderRadius: '8px', cursor: 'pointer',
                  background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)', fontSize: '11.5px', fontWeight: 600,
                  display: 'inline-flex', alignItems: 'center', gap: '5px'
                }}
              >
                <Sparkles size={12} color="#10b981" />
                <span>Global Design Studio ↗</span>
              </button>
            </div>
          </div>

          {/* ── Alerts ── */}
          {cancelNotice && (
            <div style={{
              marginBottom: '24px', padding: '12px 16px', borderRadius: '12px',
              background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
              color: '#ef4444', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <XCircle size={16} />
                <span>{cancelNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setCancelNotice(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '12px', padding: '2px 6px' }}
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMsg && (
            <div style={{
              marginBottom: '24px', padding: '12px 16px', borderRadius: '12px',
              background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
              color: '#ef4444', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={16} />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '12px' }}
              >
                Dismiss
              </button>
            </div>
          )}

          {successInfo && (
            <div style={{
              marginBottom: '28px', padding: '16px 20px', borderRadius: '14px',
              background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)',
              color: '#10b981', fontSize: '13.5px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CheckCircle2 size={18} />
                <span style={{ fontWeight: 700 }}>{successInfo.message}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {successInfo.youtubeUrl && (
                  <a
                    href={successInfo.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)',
                      color: '#ef4444', padding: '6px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none'
                    }}
                  >
                    <YouTubeIcon size={14} />
                    <span>Watch Short</span>
                    <ExternalLink size={12} />
                  </a>
                )}
                {successInfo.videoUrl && (
                  <a
                    href={successInfo.videoUrl}
                    download="viral-short.mp4"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.4)',
                      color: '#10b981', padding: '6px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, textDecoration: 'none'
                    }}
                  >
                    <span>Download MP4</span>
                  </a>
                )}
                {successInfo.threadId && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      if (typeof onNavigate === 'function') onNavigate(`dashboard/t/${successInfo.threadId}`);
                      else if (typeof onNavigate === 'function') onNavigate('dashboard');
                    }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      background: 'var(--accent-primary, #ff4f00)', border: 'none',
                      color: '#ffffff', padding: '6px 14px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    <span>Open in Studio</span>
                    <ExternalLink size={12} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ═══ LIVE GENERATION ANIMATION ═══ */}
          {isGenerating && (
            <div style={{ marginBottom: '36px' }}>
              <GenerationThinkingAnimation
                prompt={(customTopics[generatingTpl.id] || '').trim() || `${generatingTpl.title} (Autonomous Short)`}
                steps={templateSteps}
                meta={{
                  voiceName: generatingVoiceMeta.activeVoiceDisplayName,
                  voiceSpeed: Number(generatingTplEff.voiceSpeed ?? SPEED_DEF).toFixed(2),
                  channelTitle: generatingTplChannel?.channelTitle || generatingTplChannel?.title || generatingTplChannelInfo?.channelTitle || null,
                  formatLabel: tplDurationLabel,
                  storyMode: generatingTpl.label
                }}
                title={`Autonomous Pipeline: ${generatingTpl.title}`}
                subtitle={`${generatingTpl.aiBrain} · ${generatingVoiceMeta.activeVoiceDisplayName} voice (${Number(generatingTplEff.voiceSpeed ?? SPEED_DEF).toFixed(2)}x) · Bang AI Cloud`}
                badgeText="Bang AI Template"
                model={generatingTpl.aiBrain}
                onCancel={handleCancelTemplateGeneration}
                isCancelling={isCancelling}
                extraActions={
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      if (generatingThreadId && typeof onNavigate === 'function') {
                        onNavigate(`dashboard/t/${generatingThreadId}`);
                      } else if (typeof onNavigate === 'function') {
                        onNavigate('dashboard');
                      }
                    }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      background: 'var(--bg-card)', border: '1px solid var(--border-medium)',
                      color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 600,
                      padding: '6px 12px', borderRadius: '99px', cursor: 'pointer'
                    }}
                  >
                    <span>Open in Studio</span>
                    <ExternalLink size={12} />
                  </button>
                }
              />
            </div>
          )}

          {/* ═══ FRIENDLY ERROR & 5-MINUTE RECOVERY BANNER ═══ */}
          {!isGenerating && failedExecutionInfo && (
            <div style={{
              marginBottom: '36px',
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.09) 0%, rgba(245, 158, 11, 0.07) 100%)',
              border: '1.5px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '20px',
              padding: '24px 28px',
              boxShadow: '0 12px 36px rgba(239, 68, 68, 0.12)',
              position: 'relative',
              overflow: 'hidden'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1, minWidth: '280px' }}>
                  <div style={{
                    width: '44px', height: '44px', borderRadius: '12px',
                    background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#ef4444', flexShrink: 0
                  }}>
                    <AlertTriangle size={24} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <h4 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
                        {failedExecutionInfo.isNoUnused ? 'Library Stories Exhausted for This Selection' : 'Generation Encountered an Issue'}
                      </h4>
                      <span style={{
                        background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.35)',
                        color: '#22c55e', fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px',
                        display: 'inline-flex', alignItems: 'center', gap: '4px'
                      }}>
                        <span>🛡️</span>
                        <span>Credit 100% Preserved</span>
                      </span>
                    </div>
                    <p style={{ margin: '0 0 10px 0', fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {failedExecutionInfo.isNoUnused
                        ? (failedExecutionInfo.templateId === 'what-actually-happens'
                          ? 'No unused simulation topics left in the library for your account. Switch to Custom Topic to write your own scenario.'
                          : (failedExecutionInfo.templateId === 'could-you-survive' || failedExecutionInfo.templateId === 'kannada-survival-science'
                            ? 'No unused survival scenarios left in the library for your account. Switch to Custom Topic to write your own scenario.'
                            : (failedExecutionInfo.templateId === 'kannada-epic-mythology'
                              ? 'No unused Kannada Epic Mythology topics left in the library for your account. Switch to Custom Topic to write your own mythology episode.'
                              : 'No unused stories left for this selection. Switch to Custom Topic to write your own idea or Multi-Part Series to continue a storyline.')))
                        : (failedExecutionInfo.errorMessage || "Our AI rendering engine encountered an unexpected hiccup while processing your video. Don't worry — your credit has been 100% preserved and restored to your account.")}
                    </p>
                    {failedExecutionInfo.isNoUnused && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playSfx('click');
                            const tid = failedExecutionInfo.templateId || 'islamic-stories-60s';
                            if (tid === 'what-actually-happens') setWahStoryMode('custom');
                            else if (tid === 'could-you-survive') setCysStoryMode('custom');
                            else if (tid === 'kannada-survival-science') setKssStoryMode('custom');
                            else if (tid === 'kannada-epic-mythology') setKemStoryMode('custom');
                            else if (tid === 'islamic-stories-60s-cinema') setIslamic60sCinemaStoryMode('custom');
                            else if (tid === 'islamic-stories-60s') setIslamic60sStoryMode('custom');
                            else setIslamicStoryMode('custom');
                            setCustomizingId(tid);
                            setFailedExecutionInfo(null);
                          }}
                          style={{
                            padding: '7px 12px', borderRadius: '9px',
                            background: failedExecutionInfo.templateId === 'kannada-epic-mythology' ? 'rgba(245, 158, 11, 0.15)' : (failedExecutionInfo.templateId === 'kannada-survival-science' ? 'rgba(16, 185, 129, 0.15)' : (failedExecutionInfo.templateId === 'could-you-survive' ? 'rgba(249, 115, 22, 0.15)' : (failedExecutionInfo.templateId === 'what-actually-happens' ? 'rgba(6, 182, 212, 0.15)' : 'rgba(13, 148, 136, 0.15)'))),
                            border: failedExecutionInfo.templateId === 'kannada-epic-mythology' ? '1px solid rgba(245, 158, 11, 0.45)' : (failedExecutionInfo.templateId === 'kannada-survival-science' ? '1px solid rgba(16, 185, 129, 0.45)' : (failedExecutionInfo.templateId === 'could-you-survive' ? '1px solid rgba(249, 115, 22, 0.45)' : (failedExecutionInfo.templateId === 'what-actually-happens' ? '1px solid rgba(6, 182, 212, 0.45)' : '1px solid rgba(13, 148, 136, 0.45)'))),
                            color: failedExecutionInfo.templateId === 'kannada-epic-mythology' ? '#f59e0b' : (failedExecutionInfo.templateId === 'kannada-survival-science' ? '#10b981' : (failedExecutionInfo.templateId === 'could-you-survive' ? '#f97316' : (failedExecutionInfo.templateId === 'what-actually-happens' ? '#06b6d4' : '#14b8a6'))),
                            fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          ✍️ Try Custom Topic
                        </button>
                        {failedExecutionInfo.templateId !== 'what-actually-happens' && failedExecutionInfo.templateId !== 'could-you-survive' && failedExecutionInfo.templateId !== 'kannada-survival-science' && failedExecutionInfo.templateId !== 'kannada-epic-mythology' && (
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playSfx('click');
                              const tid = failedExecutionInfo.templateId || 'islamic-stories-60s';
                              if (tid === 'islamic-stories-60s-cinema') setIslamic60sCinemaStoryMode('series');
                              else if (tid === 'islamic-stories-60s') setIslamic60sStoryMode('series');
                              else setIslamicStoryMode('series');
                              setCustomizingId(tid);
                              setFailedExecutionInfo(null);
                            }}
                            style={{
                              padding: '7px 12px', borderRadius: '9px',
                              background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)',
                              color: 'var(--text-primary)', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                            }}
                          >
                            📖 Open Multi-Part Series
                          </button>
                        )}
                      </div>
                    )}
                    {failedExecutionInfo.topic && (
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        <strong>Topic:</strong> "{failedExecutionInfo.topic}"
                      </div>
                    )}
                    {failedExecutionInfo.failedNode && (
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', opacity: 0.8 }}>
                        Halted at step: <code style={{ background: 'rgba(0,0,0,0.2)', padding: '2px 6px', borderRadius: '4px' }}>{failedExecutionInfo.failedNode}</code>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action / Countdown Controls */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', minWidth: '180px' }}>
                  <RetryCooldownButton
                    canRetryAt={failedExecutionInfo.canRetryAt}
                    onRetry={() => {
                      audioEngine.playSfx('shimmer');
                      const tplId = failedExecutionInfo.templateId;
                      handleLaunchTemplate(tplId, { isRetry: true });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setFailedExecutionInfo(null)}
                    style={{
                      background: 'none', border: 'none', color: 'var(--text-muted)',
                      fontSize: '11.5px', cursor: 'pointer', padding: '4px 6px',
                      textDecoration: 'underline'
                    }}
                  >
                    Dismiss notice
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ═══ ACTIVE TEMPLATES CARD GALLERY ═══ */}
          <div style={{ marginBottom: '48px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
                Featured Production Pipelines ({filteredActive.length})
              </h2>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                1-Click Ready · Full Video Arc (75s+)
              </span>
            </div>

            {filteredActive.length === 0 ? (
              <div style={{
                padding: '48px 24px', textAlign: 'center', background: 'var(--bg-card)',
                borderRadius: '16px', border: '1px dashed var(--border-subtle)'
              }}>
                <p style={{ fontSize: '14px', color: 'var(--text-muted)', margin: '0 0 12px 0' }}>
                  No active templates found matching "{searchQuery}".
                </p>
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setActiveCategory('all'); }}
                  style={{
                    padding: '6px 16px', borderRadius: '8px', background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)', color: 'var(--text-primary)',
                    fontSize: '12.5px', fontWeight: 600, cursor: 'pointer'
                  }}
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(340px, 1fr))',
                gap: isMobile ? '16px' : '22px'
              }}>
                {filteredActive.map((tpl, tplIdx) => {
                  const isCurrentGenerating = isGenerating && generatingTemplateId === tpl.id;
                  const isCustomizing = customizingId === tpl.id;
                  const currentTopic = customTopics[tpl.id] || '';
                  const isTimeTravel = tpl.id === 'time-travel-influencer';
                  const isFamilyDrama = tpl.id === 'family-micro-drama';
                  const isIslamicStories = tpl.id === 'islamic-stories-hindi';
                  const isIslamicStories60s = tpl.id === 'islamic-stories-60s';
                  const isIslamicStories60sCinema = tpl.id === 'islamic-stories-60s-cinema';
                  const isWhatActuallyHappens = tpl.id === 'what-actually-happens' || !!tpl.isWhatActuallyHappens;
                const isCouldYouSurvive = tpl.id === 'could-you-survive' || !!tpl.isCouldYouSurvive;
                const isKannadaSurvivalScience = tpl.id === 'kannada-survival-science' || !!tpl.isKannadaSurvivalScience;
                const isKannadaEpicMythology = tpl.id === 'kannada-epic-mythology' || !!tpl.isKannadaEpicMythology;
                const isKannada45s = isKannadaSurvivalScience || isKannadaEpicMythology;
                const isSim45s = isWhatActuallyHappens || isCouldYouSurvive || isKannada45s;
                  const isNativeAudio = isTimeTravel || isFamilyDrama || !!tpl.isNativeVoice;
                  const { missingCast, hasRequiredGkkCast, savedRequiredCount } = gkkCastStats;
                  const isGkkBlocked = isFamilyDrama && !hasRequiredGkkCast;
                  const tplSettings = getTplEffective(tpl.id);
                  const tplChanInfo = getEffectiveChannelForTemplate(tpl.id);
                  const tplFooterCh = tplChanInfo.channel;
                  const tplVoiceMeta = resolveVoiceMeta(tplSettings);
                  const tplVoiceSpeed = Math.max(SPEED_MIN, Math.min(SPEED_MAX, Number(tplSettings.voiceSpeed ?? SPEED_DEF)));
                  const tplSubPresetsList = activeSubPresetsList;
                  const tplMusicCatalog = activeMusicCatalogList;
                  const tplSubPresetId = tplSettings.subtitleSettings?.presetId || 'mrbeast-viral';
                  const tplSubPresetObj = subPresetsById.get(tplSubPresetId) || tplSubPresetsList[0];
                  const tplMusicId = tplSettings.uploadMode === 'remix_ready' ? 'none' : (tplSettings.musicId || 'none');
                  const tplMusicObj = musicTracksById.get(tplMusicId) || getMusicTrackById(tplMusicId, tplMusicCatalog);

                  return (
                    <div
                      key={tpl.id}
                      className="saas-card tpl-card"
                      style={{
                        borderRadius: '18px',
                        border: isCurrentGenerating ? `1.5px solid ${tpl.color}` : '1px solid var(--border-subtle)',
                        background: 'var(--bg-card)',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: isCurrentGenerating ? `0 8px 30px ${tpl.color}25` : 'none',
                        position: 'relative'
                      }}
                    >
                      {/* ── Card Cover Header ── */}
                      <div
                        className="tpl-cover-wrap"
                        style={{
                          position: 'relative', width: '100%', height: '185px',
                          overflow: 'hidden', background: '#0a0d14', cursor: 'pointer'
                        }}
                        onClick={() => {
                          audioEngine.playSfx('click');
                          setPreviewTemplate(tpl);
                        }}
                      >
                        <img
                          src={tpl.demoImage}
                          alt={tpl.title}
                          loading={tplIdx < 2 ? 'eager' : 'lazy'}
                          decoding="async"
                          className="tpl-cover-img"
                        />
                        <div style={{
                          position: 'absolute', inset: 0,
                          background: 'linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.7) 100%)',
                          pointerEvents: 'none'
                        }} />

                        {/* Top Badges */}
                        <div style={{
                          position: 'absolute', top: '12px', left: '12px', right: '12px',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          pointerEvents: 'none'
                        }}>
                          <span
                            className="tpl-cover-badge"
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '5px',
                              color: '#ffffff',
                              padding: '3px 9px', borderRadius: '99px', fontSize: '11px', fontWeight: 700
                            }}>
                            <span>{tpl.emoji}</span>
                            <span>{tpl.label}</span>
                          </span>

                          <span
                            className="tpl-cover-badge"
                            style={{
                              color: '#ffffff',
                              padding: '3px 9px', borderRadius: '99px', fontSize: '11px', fontWeight: 600
                            }}>
                            {tpl.tagline}
                          </span>
                        </div>

                        {/* Centered Play overlay */}
                        <div
                          className="tpl-play-overlay"
                          style={{
                            position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                            width: '42px', height: '42px', borderRadius: '50%',
                            background: 'rgba(10,13,20,0.78)',
                            border: '1.5px solid rgba(255,255,255,0.28)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: '#ffffff'
                          }}
                        >
                          <Play size={16} fill="#ffffff" style={{ marginLeft: '2px' }} />
                        </div>

                        {/* Bottom overlay inside image: Sample angle */}
                        <div style={{
                          position: 'absolute', bottom: '10px', left: '12px', right: '12px',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                        }}>
                          <span style={{
                            fontSize: '11px', color: 'rgba(255,255,255,0.9)', fontWeight: 600,
                            textShadow: '0 1px 3px rgba(0,0,0,0.8)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                          }}>
                            Sample: {tpl.sampleLine || tpl.videoTitle}
                          </span>
                          <span style={{
                            fontSize: '10px', color: 'rgba(255,255,255,0.7)',
                            background: 'rgba(0,0,0,0.5)', padding: '1px 6px', borderRadius: '4px'
                          }}>
                            Preview 👁️
                          </span>
                        </div>
                      </div>

                      {/* ── Card Content ── */}
                      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
                        <div>
                          <h3 style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px 0', letterSpacing: '-0.01em' }}>
                            {tpl.title}
                          </h3>
                          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0, minHeight: '38px' }}>
                            {tpl.desc}
                          </p>
                          <div style={{
                            display: 'inline-flex', alignItems: 'center', gap: '5px',
                            marginTop: '6px', fontSize: '11px',
                            color: isKannadaEpicMythology ? '#f59e0b' : (isKannadaSurvivalScience ? '#10b981' : (isCouldYouSurvive ? '#f97316' : (isWhatActuallyHappens ? '#06b6d4' : '#f59e0b'))),
                            fontWeight: 600
                          }}>
                            <span>{isKannada45s ? '🇮🇳' : (isSim45s ? '🇺🇸' : '🇮🇳')}</span>
                            <span>{isKannadaEpicMythology ? 'Produces Pure Kannada (ಕನ್ನಡ Only) 3D epic mythology & Purana videos' : (isKannadaSurvivalScience ? 'Produces Pure Kannada (ಕನ್ನಡ Only) 3D survival & science videos' : (isCouldYouSurvive ? 'Produces English language 3D tactical survival videos' : (isWhatActuallyHappens ? 'Produces English language 3D simulation videos' : 'Produces Hindi language videos only')))}</span>
                          </div>

                          {/* Specific badges if declared */}
                          {Array.isArray(tpl.badges) && (
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' }}>
                              {tpl.badges.map((b, bi) => (
                                <span key={bi} style={{
                                  fontSize: '10px', fontWeight: 700, color: tpl.color || '#e11d48',
                                  background: `${tpl.color || '#e11d48'}15`, border: `1px solid ${tpl.color || '#e11d48'}30`,
                                  padding: '1px 6px', borderRadius: '4px'
                                }}>
                                  {b}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Spec Pills */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)',
                            background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                            padding: '3px 8px', borderRadius: '6px'
                          }}>
                            🧠 {tpl.aiBrain.split('&')[0].trim()}
                          </span>
                          {isNativeAudio ? (
                            <span style={{
                              fontSize: '11px', fontWeight: 700, color: tpl.color || '#10b981',
                              background: `${tpl.color || '#10b981'}15`, border: `1px solid ${tpl.color || '#10b981'}30`,
                              padding: '3px 8px', borderRadius: '6px'
                            }}>
                              🗣️ Native Character Voice
                            </span>
                          ) : (
                            <span style={{
                              fontSize: '11px', fontWeight: 600, color: tplSettings.overrideGroups?.voice || tplSettings.overrideGroups?.speed ? '#06b6d4' : 'var(--text-muted)',
                              background: tplSettings.overrideGroups?.voice || tplSettings.overrideGroups?.speed ? 'rgba(6, 182, 212, 0.1)' : 'var(--bg-input)',
                              border: tplSettings.overrideGroups?.voice || tplSettings.overrideGroups?.speed ? '1px solid rgba(6, 182, 212, 0.3)' : '1px solid var(--border-subtle)',
                              padding: '3px 8px', borderRadius: '6px'
                            }}>
                              🎙️ {tplVoiceMeta.activeVoiceDisplayName} ({tplVoiceSpeed.toFixed(2)}x)
                            </span>
                          )}
                          {tplSettings.hasOverride && (
                            <span style={{
                              fontSize: '10.5px', fontWeight: 700, color: '#818cf8',
                              background: 'rgba(99, 102, 241, 0.14)', border: '1px solid rgba(99, 102, 241, 0.35)',
                              padding: '2px 7px', borderRadius: '6px'
                            }}>
                              ★ Custom Studio
                            </span>
                          )}
                          <span style={{
                            fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)',
                            background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                            padding: '3px 8px', borderRadius: '6px'
                          }}>
                            📱 9:16 Shorts
                          </span>
                          <span style={{
                            fontSize: '11px', fontWeight: 600,
                            color: isKannadaEpicMythology ? '#f59e0b' : (isKannadaSurvivalScience ? '#10b981' : (isCouldYouSurvive ? '#f97316' : (isWhatActuallyHappens ? '#06b6d4' : '#f59e0b'))),
                            background: isKannadaEpicMythology ? 'rgba(245, 158, 11, 0.1)' : (isKannadaSurvivalScience ? 'rgba(16, 185, 129, 0.1)' : (isCouldYouSurvive ? 'rgba(249, 115, 22, 0.1)' : (isWhatActuallyHappens ? 'rgba(6, 182, 212, 0.1)' : 'rgba(245, 158, 11, 0.08)'))),
                            border: isKannadaEpicMythology ? '1px solid rgba(245, 158, 11, 0.3)' : (isKannadaSurvivalScience ? '1px solid rgba(16, 185, 129, 0.3)' : (isCouldYouSurvive ? '1px solid rgba(249, 115, 22, 0.3)' : (isWhatActuallyHappens ? '1px solid rgba(6, 182, 212, 0.3)' : '1px solid rgba(245, 158, 11, 0.25)'))),
                            padding: '3px 8px', borderRadius: '6px'
                          }}>
                            {isKannada45s ? '🇮🇳 ಕನ್ನಡ Only' : (isSim45s ? '🇺🇸 English Only' : '🇮🇳 Hindi Only')}
                          </span>
                        </div>

                        {/* ── Customization Accordion ── */}
                        <div style={{ marginTop: 'auto' }}>
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playSfx('click');
                              setCustomizingId(isCustomizing ? null : tpl.id);
                            }}
                            style={{
                              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              padding: '8px 12px', borderRadius: '10px',
                              background: isCustomizing ? 'var(--bg-elevated)' : 'var(--bg-input)',
                              border: '1px solid var(--border-subtle)',
                              color: isCustomizing ? 'var(--text-primary)' : 'var(--text-secondary)',
                              fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s ease'
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Sliders size={13} color="var(--accent-primary, #ff4f00)" />
                              <span>
                                {isCustomizing
                                  ? 'Hide Customization'
                                  : isFamilyDrama
                                    ? 'Customize Cast Photos & Episode'
                                    : isTimeTravel
                                      ? 'Customize Topic, Gender & Photo (Optional)'
                                      : (isIslamicStories || isIslamicStories60s || isIslamicStories60sCinema)
                                        ? 'Customize Story Mode, Voice & Photo (Optional)'
                                        : isSim45s
                                          ? 'Customize Mode (Random / Custom) & Topic'
                                          : 'Customize Topic, Voice & Speed'}
                              </span>
                            </span>
                            {isCustomizing ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>

                          {/* Expanded settings inside card */}
                          {isCustomizing && (
                            <div style={{
                              marginTop: '10px', padding: '12px', borderRadius: '12px',
                              background: 'var(--bg-elevated)', border: `1px solid ${tplSettings.hasOverride ? 'rgba(99, 102, 241, 0.4)' : 'var(--border-medium)'}`,
                              display: 'flex', flexDirection: 'column', gap: '10px'
                            }}>
                              {/* Per-Template vs Global Profile Header Bar */}
                              <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px',
                                padding: '6px 9px', borderRadius: '8px',
                                background: tplSettings.hasOverride ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-card)',
                                border: tplSettings.hasOverride ? '1px solid rgba(99, 102, 241, 0.28)' : '1px solid var(--border-subtle)'
                              }}>
                                <span style={{ fontSize: '10.5px', fontWeight: 700, color: tplSettings.hasOverride ? '#818cf8' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  {tplSettings.hasOverride ? (
                                    <>
                                      <span>🎯</span>
                                      <span>
                                        Custom for this template ({[
                                          tplSettings.overrideGroups?.channel && 'Channel',
                                          tplSettings.overrideGroups?.voice && 'Voice',
                                          tplSettings.overrideGroups?.voiceEngine && 'Voice Engine',
                                          tplSettings.overrideGroups?.speed && 'Speed',
                                          tplSettings.overrideGroups?.subtitles && 'Subtitles',
                                          tplSettings.overrideGroups?.music && 'Music',
                                          tplSettings.overrideGroups?.publish && 'Publish'
                                        ].filter(Boolean).join(', ') || 'Studio'})
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span>🌐</span>
                                      <span>Using Global Studio (edits apply to this template only)</span>
                                    </>
                                  )}
                                </span>
                                {tplSettings.hasOverride && (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        audioEngine.playSfx('success');
                                        const isNoneM = tplMusicId === 'none';
                                        syncAllTemplatesToGlobal({
                                          voiceId: tplVoiceMeta.voiceId,
                                          elevenLabsVoiceId: tplVoiceMeta.activeVoiceObj?.elevenLabsId || tplSettings.elevenLabsVoiceId || '',
                                          voiceName: tplVoiceMeta.activeVoiceDisplayName,
                                          voiceModel: tplSettings.voiceModel || DEFAULT_VOICE_MODEL,
                                          enableAudioTags: tplSettings.enableAudioTags !== false,
                                          voiceSpeed: tplVoiceSpeed,
                                          subtitleSettings: tplSettings.subtitleSettings,
                                          musicId: tplMusicId,
                                          musicTrackUrl: isNoneM ? '' : (tplSettings.musicTrackUrl || tplMusicObj?.audioUrl || ''),
                                          musicVolume: isNoneM ? 0 : (tplSettings.musicVolume ?? 0.08),
                                          uploadMode: tplSettings.uploadMode || 'standard',
                                          privacyStatus: tplSettings.privacyStatus || 'public'
                                        });
                                      }}
                                      style={{
                                        padding: '2px 7px', borderRadius: '5px', cursor: 'pointer',
                                        background: 'rgba(99, 102, 241, 0.18)', border: '1px solid rgba(99, 102, 241, 0.35)',
                                        color: '#a5b4fc', fontSize: '10px', fontWeight: 700
                                      }}
                                      title="Activate these exact settings across Global Studio & all 10 templates"
                                    >
                                      Apply to All
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        audioEngine.playSfx('click');
                                        resetTemplateSettings(tpl.id);
                                      }}
                                      style={{
                                        padding: '2px 7px', borderRadius: '5px', cursor: 'pointer',
                                        background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                                        color: 'var(--text-secondary)', fontSize: '10px', fontWeight: 700,
                                        display: 'inline-flex', alignItems: 'center', gap: '3px'
                                      }}
                                      title="Revert this template back to Global Design Studio defaults"
                                    >
                                      <RotateCcw size={10} /> Reset
                                    </button>
                                  </div>
                                )}
                              </div>
                              {/* Template-Only Destination YouTube Channel (Scoped to THIS Template Only) */}
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '6px' }}>
                                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase' }}>
                                    <span>📺</span> Upload Channel {tplChanInfo.isCustomChannel ? '· ★ Custom' : '· Header Default'}
                                  </label>
                                  {tplChanInfo.isCustomChannel && (
                                    <button
                                      type="button"
                                      onClick={() => handleTemplateChannelChange(tpl.id, '__inherit__')}
                                      style={{
                                        background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                        color: 'var(--accent-primary, #ff4f00)', fontSize: '10px', fontWeight: 700
                                      }}
                                    >
                                      Use Header Default
                                    </button>
                                  )}
                                </div>
                                <div style={{ position: 'relative' }}>
                                  <select
                                    value={tplChanInfo.isCustomChannel ? tplChanInfo.channelId : '__inherit__'}
                                    aria-label={`Upload YouTube channel for ${tpl.title}`}
                                    onChange={(e) => handleTemplateChannelChange(tpl.id, e.target.value)}
                                    style={{
                                      width: '100%', padding: '7px 28px 7px 10px', borderRadius: '7px',
                                      border: `1px solid ${tplChanInfo.isCustomChannel ? 'rgba(16, 185, 129, 0.45)' : 'var(--border-subtle)'}`,
                                      background: 'var(--bg-card)',
                                      color: 'var(--text-primary)', fontSize: '11.5px', fontWeight: 600,
                                      outline: 'none', cursor: 'pointer', appearance: 'none'
                                    }}
                                  >
                                    <option value="__inherit__">
                                      🌐 Inherit Global Header Channel ({selectedChannel?.channelTitle || selectedChannel?.title || 'Auto / Default'})
                                    </option>
                                    {tplChanInfo.isMissingCustomChannel && tplChanInfo.channelId && (
                                      <option value={tplChanInfo.channelId}>
                                        ⚠️ Saved Channel ({tplChanInfo.channelTitle || tplChanInfo.channelId})
                                      </option>
                                    )}
                                    {channels.length > 0 && (
                                      <optgroup label={`📺 Dedicated Channel for ${tpl.label} Only`}>
                                        {channels.map((ch) => {
                                          const chTitle = ch.channelTitle || ch.title || 'YouTube Channel';
                                          const chExpired = ch.needsReconnect || ch.isTokenExpired || ch.tokens?.needsReconnect;
                                          return (
                                            <option key={ch.channelId} value={ch.channelId}>
                                              📺 {chTitle}{ch.isDefault ? ' (Default)' : ''}{chExpired ? ' ⚠️ Reconnect' : ''}
                                            </option>
                                          );
                                        })}
                                      </optgroup>
                                    )}
                                    <option value="__connect__">➕ Connect New YouTube Channel...</option>
                                  </select>
                                  <ChevronDown size={13} style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                                </div>
                              </div>

                              {/* Custom Topic Input (For standard narration templates only) */}
                              {!isNativeAudio && !isIslamicStories && !isIslamicStories60s && !isIslamicStories60sCinema && !isSim45s && (
                                <div>
                                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px', textTransform: 'uppercase' }}>
                                    <Type size={11} /> Specific Topic (Optional)
                                  </label>
                                  <input
                                    type="text"
                                    value={currentTopic}
                                    onChange={e => setCustomTopics(prev => ({ ...prev, [tpl.id]: e.target.value }))}
                                    placeholder={`e.g. ${tpl.videoTitle} (or auto-researched)`}
                                    style={{
                                      width: '100%', padding: '7px 10px', borderRadius: '7px',
                                      border: '1px solid var(--border-subtle)', background: 'var(--bg-card)',
                                      color: 'var(--text-primary)', fontSize: '12px', outline: 'none',
                                      boxSizing: 'border-box'
                                    }}
                                  />
                                </div>
                              )}

                              {isIslamicStories && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  {/* 1. STORY MODE SELECTION */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>🕌</span> Story Mode
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                      {[
                                        { id: 'random', label: '🎲 Random Library', sub: '100 Curated Stories' },
                                        { id: 'season', label: '🌙 Festive Season', sub: 'Ramadan, Eid, Hajj...' },
                                        { id: 'series', label: '📖 Multi-Part Series', sub: '20-Part Epic Arcs' },
                                        { id: 'custom', label: '✍️ Custom Topic', sub: 'Your Own Episode Idea' }
                                      ].map(m => (
                                        <button
                                          key={m.id}
                                          type="button"
                                          onClick={() => {
                                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                                            setIslamicStoryMode(m.id);
                                          }}
                                          style={{
                                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                            background: islamicStoryMode === m.id ? 'rgba(5, 150, 105, 0.15)' : 'var(--bg-card)',
                                            border: islamicStoryMode === m.id ? '1.5px solid #059669' : '1px solid var(--border-subtle)',
                                            color: islamicStoryMode === m.id ? '#059669' : 'var(--text-secondary)',
                                            fontSize: '11px', fontWeight: islamicStoryMode === m.id ? 700 : 500,
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                            transition: 'all 0.15s ease'
                                          }}
                                        >
                                          <span>{m.label}</span>
                                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* 2. MODE SPECIFIC CONTROLS */}
                                  {islamicStoryMode === 'season' && (
                                    <div>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                                        🌙 Select Festive Season
                                      </label>
                                      <select
                                        value={islamicSeasonTag}
                                        onChange={e => setIslamicSeasonTag(e.target.value)}
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          border: '1px solid var(--border-subtle)', fontSize: '12px',
                                          outline: 'none'
                                        }}
                                      >
                                        <option value="ramadan">🌙 Ramadan (रमाज़ानुल मुबारक)</option>
                                        <option value="eid_ul_fitr">🎉 Eid-ul-Fitr (ईद-उल-फ़ित्र)</option>
                                        <option value="bakrid">🐑 Eid-ul-Adha / Bakrid (ईद-उल-अज़हा)</option>
                                        <option value="hajj">🕋 Hajj & Makkah (हज-ए-बैतुल्लाह)</option>
                                        <option value="laylatul_qadr">✨ Laylat-ul-Qadr (शब-ए-क़द्र)</option>
                                        <option value="eid_milad">🌹 Eid Milad-un-Nabi (ईद मिलादुन्नबी)</option>
                                        <option value="shab_e_barat">🤲 Shab-e-Barat (शब-ए-बरात)</option>
                                        <option value="muharram">🚩 Muharram & Ashura (मुहर्रम व आशूरा)</option>
                                      </select>
                                    </div>
                                  )}

                                  {islamicStoryMode === 'series' && (
                                    <div>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                                        📖 Select 20-Part Epic Series
                                      </label>
                                      <select
                                        value={islamicSeriesId}
                                        onChange={e => setIslamicSeriesId(e.target.value)}
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          border: '1px solid var(--border-subtle)', fontSize: '12px',
                                          outline: 'none'
                                        }}
                                      >
                                        <option value="ISL-SER-001">👑 Hazrat Yusuf AS (20 Parts) - हज़रत यूसुफ़ अलैहिस्सलाम</option>
                                        <option value="ISL-SER-002">🌊 Hazrat Musa AS (20 Parts) - हज़रत मूसा अलैहिस्सलाम</option>
                                        <option value="ISL-SER-003">🔥 Hazrat Ibrahim AS (20 Parts) - हज़रत इब्राहीम अलैहिस्सलाम</option>
                                        <option value="ISL-SER-004">🌹 Khwaja Gharib Nawaz (20 Parts) - ख़्वाजा मुईनुद्दीन चिश्ती</option>
                                        <option value="ISL-SER-005">🚩 Waqia-e-Karbala (20 Parts) - वाक़िया-ए-कर्बला</option>
                                      </select>
                                      <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                                        ⚡ BangAI automatically tracks your account progress and generates your next sequential part!
                                      </span>
                                    </div>
                                  )}

                                  {islamicStoryMode === 'custom' && (
                                    <div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                          ✍️ Custom Islamic Episode Topic
                                        </label>
                                        <span style={{ fontSize: '10px', color: islamicCustomTopic.length > 1400 ? '#ef4444' : 'var(--text-muted)', fontWeight: islamicCustomTopic.length > 1400 ? 700 : 400 }}>
                                          {islamicCustomTopic.length}/1500
                                        </span>
                                      </div>
                                      <textarea
                                        value={islamicCustomTopic}
                                        onChange={e => setIslamicCustomTopic(e.target.value.slice(0, 1500))}
                                        maxLength={1500}
                                        rows={4}
                                        placeholder="e.g. हज़रत यूनुस अलैहिस्सलाम और मछली के पेट में दुआ, या कोई मुक़द्दस वाक़िया..."
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          border: islamicCustomTopic.trim() ? '1.5px solid #059669' : '1px solid var(--border-subtle)',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          fontSize: '12px', outline: 'none', resize: 'vertical',
                                          boxSizing: 'border-box'
                                        }}
                                      />
                                    </div>
                                  )}

                                  {/* Optional Character Reference Image */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px', textTransform: 'uppercase' }}>
                                      <span>🖼️</span> Custom Character Photo (Optional)
                                    </label>
                                    <input
                                      type="text"
                                      value={islamicCharImageUrl}
                                      onChange={e => setIslamicCharImageUrl(e.target.value)}
                                      placeholder="https://example.com/character.jpg (optional)"
                                      style={{
                                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                                        background: 'var(--bg-card)', color: 'var(--text-primary)',
                                        border: '1px solid var(--border-subtle)', fontSize: '12px',
                                        boxSizing: 'border-box', outline: 'none'
                                      }}
                                    />
                                    <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '3px', display: 'block' }}>
                                      ✨ If left blank, character outfit & luminous sacred face rule are automatically resolved from the master 110-character library.
                                    </span>
                                  </div>

                                  <div style={{
                                    padding: '6px 8px', borderRadius: '6px',
                                    background: 'rgba(5, 150, 105, 0.08)', border: '1px solid rgba(5, 150, 105, 0.2)',
                                    fontSize: '10.5px', color: '#059669'
                                  }}>
                                    ✨ 100% Devanagari Hindi narration, authentic Quran & Sahih Hadith sources, and luminous white-light rule for sacred figures.
                                  </div>
                                </div>
                              )}

                              {isIslamicStories60s && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  {/* 1. STORY MODE SELECTION (Festive Season hidden until season stories exist) */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>🕌</span> Story Mode
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                      {[
                                        { id: 'random', label: '🎲 Random Library', sub: 'Anti-Repeat 60s Library' },
                                        { id: 'series', label: '📖 Multi-Part Series', sub: islamic60sSeriesList.length > 0 ? `${islamic60sSeriesList.length} Series` : '60s Series Sheet' },
                                        { id: 'custom', label: '✍️ Custom Topic', sub: 'Your Own Story Idea' },
                                        ...(islamic60sSeasons.length > 0 ? [{ id: 'season', label: '🌙 Festive Season', sub: 'Seasonal 60s Stories' }] : [])
                                      ].map(m => (
                                        <button
                                          key={m.id}
                                          type="button"
                                          onClick={() => {
                                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                                            setIslamic60sStoryMode(m.id);
                                          }}
                                          style={{
                                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                            background: islamic60sStoryMode === m.id ? 'rgba(13, 148, 136, 0.15)' : 'var(--bg-card)',
                                            border: islamic60sStoryMode === m.id ? '1.5px solid #0d9488' : '1px solid var(--border-subtle)',
                                            color: islamic60sStoryMode === m.id ? '#0d9488' : 'var(--text-secondary)',
                                            fontSize: '11px', fontWeight: islamic60sStoryMode === m.id ? 700 : 500,
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                            transition: 'all 0.15s ease'
                                          }}
                                        >
                                          <span>{m.label}</span>
                                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* 2. MODE SPECIFIC CONTROLS */}
                                  {islamic60sStoryMode === 'series' && (
                                    <div>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                          📖 Select 60s Multi-Part Series
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => fetchIslamic60sMeta(true)}
                                          style={{ background: 'none', border: 'none', color: '#0d9488', fontSize: '10px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                        >
                                          {islamic60sMetaLoading ? 'Refreshing...' : '↻ Refresh'}
                                        </button>
                                      </div>

                                      {islamic60sSeriesList.length === 0 ? (
                                        <div style={{
                                          padding: '9px 11px', borderRadius: '8px',
                                          background: 'var(--bg-card)', border: '1px dashed rgba(13, 148, 136, 0.35)',
                                          fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.45
                                        }}>
                                          No 60s series published in the Series sheet yet. They are being written now — switch to <strong>Random Library</strong> or <strong>Custom Topic</strong> in the meantime.
                                        </div>
                                      ) : (
                                        <>
                                          <select
                                            value={islamic60sSeriesId}
                                            onChange={e => setIslamic60sSeriesId(e.target.value)}
                                            style={{
                                              width: '100%', padding: '8px 10px', borderRadius: '8px',
                                              background: 'var(--bg-card)', color: 'var(--text-primary)',
                                              border: '1px solid var(--border-subtle)', fontSize: '12px', outline: 'none'
                                            }}
                                          >
                                            {islamic60sSeriesList.map(s => (
                                              <option key={s.seriesId} value={s.seriesId}>
                                                {s.title}{s.titleHi && s.titleHi !== s.title ? ` — ${s.titleHi}` : ''}{s.readyParts ? ` (${s.readyParts}${s.totalParts ? '/' + s.totalParts : ''} Parts Ready)` : (s.totalParts ? ` (${s.totalParts} Parts)` : '')}
                                              </option>
                                            ))}
                                          </select>
                                          <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                                            ⚡ Automatically picks your next sequential part in this 60s series!
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  )}

                                  {islamic60sStoryMode === 'season' && islamic60sSeasons.length > 0 && (
                                    <div>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                                        🌙 Select Festive Season
                                      </label>
                                      <select
                                        value={islamic60sSeasonTag || islamic60sSeasons[0]}
                                        onChange={e => setIslamic60sSeasonTag(e.target.value)}
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          border: '1px solid var(--border-subtle)', fontSize: '12px', outline: 'none'
                                        }}
                                      >
                                        {islamic60sSeasons.map(tag => (
                                          <option key={tag} value={tag}>{tag}</option>
                                        ))}
                                      </select>
                                    </div>
                                  )}

                                  {islamic60sStoryMode === 'custom' && (
                                    <div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                          ✍️ Custom 60s Episode Topic
                                        </label>
                                        <span style={{ fontSize: '10px', color: islamic60sCustomTopic.length > 1400 ? '#ef4444' : 'var(--text-muted)', fontWeight: islamic60sCustomTopic.length > 1400 ? 700 : 400 }}>
                                          {islamic60sCustomTopic.length}/1500
                                        </span>
                                      </div>
                                      <textarea
                                        value={islamic60sCustomTopic}
                                        onChange={e => setIslamic60sCustomTopic(e.target.value.slice(0, 1500))}
                                        maxLength={1500}
                                        rows={4}
                                        placeholder="e.g. हज़रत यूनुस अलैहिस्सलाम और मछली के पेट में दुआ, या कोई मुक़द्दस वाक़िया..."
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          border: islamic60sCustomTopic.trim() ? '1.5px solid #0d9488' : '1px solid var(--border-subtle)',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          fontSize: '12px', outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                                        }}
                                      />
                                    </div>
                                  )}

                                  {/* Optional Character Reference Image */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px', textTransform: 'uppercase' }}>
                                      <span>🖼️</span> Custom Character Photo (Optional)
                                    </label>
                                    <input
                                      type="text"
                                      value={islamic60sCharImageUrl}
                                      onChange={e => setIslamic60sCharImageUrl(e.target.value)}
                                      placeholder="https://example.com/character.jpg (optional)"
                                      style={{
                                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                                        background: 'var(--bg-card)', color: 'var(--text-primary)',
                                        border: '1px solid var(--border-subtle)', fontSize: '12px', boxSizing: 'border-box', outline: 'none'
                                      }}
                                    />
                                    <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '3px', display: 'block' }}>
                                      ✨ If left blank, character outfit &amp; luminous sacred face rule are automatically resolved from the library.
                                    </span>
                                  </div>

                                  <div style={{
                                    padding: '6px 8px', borderRadius: '6px',
                                    background: 'rgba(13, 148, 136, 0.08)', border: '1px solid rgba(13, 148, 136, 0.2)',
                                    fontSize: '10.5px', color: '#0d9488'
                                  }}>
                                    ✨ 100% Devanagari Hindi narration, authentic Quran &amp; Sahih Hadith sources, and luminous white-light rule for sacred figures.
                                  </div>
                                </div>
                              )}

                              {isIslamicStories60sCinema && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>🎬</span> Film-Grade Story Mode
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                                      {[
                                        { id: 'random', label: '🎲 Random', sub: '60s Sheet Library' },
                                        { id: 'series', label: '📖 Series', sub: islamic60sSeriesList.length > 0 ? `${islamic60sSeriesList.length} Series` : 'Series Sheet' },
                                        { id: 'custom', label: '✍️ Custom', sub: 'Your Idea' }
                                      ].map(m => (
                                        <button
                                          key={m.id}
                                          type="button"
                                          onClick={() => {
                                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                                            setIslamic60sCinemaStoryMode(m.id);
                                          }}
                                          style={{
                                            padding: '8px 8px', borderRadius: '8px', cursor: 'pointer',
                                            background: islamic60sCinemaStoryMode === m.id ? 'rgba(217, 119, 6, 0.16)' : 'var(--bg-card)',
                                            border: islamic60sCinemaStoryMode === m.id ? '1.5px solid #d97706' : '1px solid var(--border-subtle)',
                                            color: islamic60sCinemaStoryMode === m.id ? '#f59e0b' : 'var(--text-secondary)',
                                            fontSize: '11px', fontWeight: islamic60sCinemaStoryMode === m.id ? 700 : 500,
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                            transition: 'all 0.15s ease'
                                          }}
                                        >
                                          <span>{m.label}</span>
                                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {islamic60sCinemaStoryMode === 'series' && (
                                    <div>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                          📖 Select 60s Multi-Part Series
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => fetchIslamic60sMeta(true)}
                                          style={{ background: 'none', border: 'none', color: '#f59e0b', fontSize: '10px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                        >
                                          {islamic60sMetaLoading ? 'Refreshing...' : '↻ Refresh Sheet'}
                                        </button>
                                      </div>
                                      {islamic60sSeriesList.length === 0 ? (
                                        <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px dashed rgba(217, 119, 6, 0.4)', fontSize: '11px', color: 'var(--text-muted)' }}>
                                          No 60s series found yet. Choose Random Library or Custom Topic.
                                        </div>
                                      ) : (
                                        <select
                                          value={islamic60sCinemaSeriesId}
                                          onChange={e => setIslamic60sCinemaSeriesId(e.target.value)}
                                          style={{
                                            width: '100%', padding: '7px 10px', borderRadius: '8px',
                                            background: 'var(--bg-card)', color: 'var(--text-primary)',
                                            border: '1px solid var(--border-subtle)', fontSize: '12px', outline: 'none'
                                          }}
                                        >
                                          {islamic60sSeriesList.map(s => (
                                            <option key={s.seriesId} value={s.seriesId}>
                                              {s.title} ({s.readyParts ?? s.totalParts ?? 0}/{s.totalParts ?? '?'} Parts)
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                    </div>
                                  )}

                                  {islamic60sCinemaStoryMode === 'custom' && (
                                    <div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                          ✍️ Custom Cinema Episode Topic
                                        </label>
                                        <span style={{ fontSize: '10px', color: islamic60sCinemaCustomTopic.length > 1400 ? '#ef4444' : 'var(--text-muted)' }}>
                                          {islamic60sCinemaCustomTopic.length}/1500
                                        </span>
                                      </div>
                                      <textarea
                                        value={islamic60sCinemaCustomTopic}
                                        onChange={e => setIslamic60sCinemaCustomTopic(e.target.value.slice(0, 1500))}
                                        maxLength={1500}
                                        rows={3}
                                        placeholder="e.g. हज़रत मूसा अलैहिस्सलाम और फ़िरऔन के जादूगर, या कोई मुक़द्दस वाक़िया..."
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          border: islamic60sCinemaCustomTopic.trim() ? '1.5px solid #d97706' : '1px solid var(--border-subtle)',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          fontSize: '12px', outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                                        }}
                                      />
                                    </div>
                                  )}

                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                    <div>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                                        🎞️ Source Clip Res
                                      </label>
                                      <select
                                        value={islamic60sCinemaResolution}
                                        onChange={e => setIslamic60sCinemaResolution(e.target.value)}
                                        style={{
                                          width: '100%', padding: '7px 8px', borderRadius: '8px',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          border: '1px solid var(--border-subtle)', fontSize: '11.5px', outline: 'none'
                                        }}
                                      >
                                        <option value="">Admin Default (480p / 720p)</option>
                                        <option value="480p">480p Fast (Recommended)</option>
                                        <option value="720p">720p HD Detail</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                                        🖼️ Character Anchor (Opt)
                                      </label>
                                      <input
                                        type="text"
                                        value={islamic60sCinemaCharImageUrl}
                                        onChange={e => setIslamic60sCinemaCharImageUrl(e.target.value)}
                                        placeholder="https://... (optional)"
                                        style={{
                                          width: '100%', padding: '7px 8px', borderRadius: '8px',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          border: '1px solid var(--border-subtle)', fontSize: '11.5px', boxSizing: 'border-box', outline: 'none'
                                        }}
                                      />
                                    </div>
                                  </div>

                                  <div style={{
                                    padding: '6px 8px', borderRadius: '6px',
                                    background: 'rgba(217, 119, 6, 0.08)', border: '1px solid rgba(217, 119, 6, 0.25)',
                                    fontSize: '10.5px', color: '#fbbf24'
                                  }}>
                                    🎬 Film-Grade v2.0: Auto-locks character portraits per scene, Whisper word-sync karaoke, Foley ambient SFX, private YouTube default &amp; 3 Hinglish thumbnails.
                                  </div>
                                </div>
                              )}

                              {isSim45s && (() => {
                                const simCfg = isKannadaEpicMythology ? {
                                  accent: '#f59e0b',
                                  bg: 'rgba(245, 158, 11, 0.15)',
                                  footerBg: 'rgba(245, 158, 11, 0.08)',
                                  footerBorder: 'rgba(245, 158, 11, 0.22)',
                                  emoji: '🔱',
                                  modeLabel: 'Kannada Mythology Mode (Random or Custom)',
                                  randomSub: 'Anti-Repeat Purana Library',
                                  customSub: 'Any Purana / Temple Legend',
                                  topicLabel: '✍️ Custom Topic (ಕನ್ನಡ or English → Pure ಕನ್ನಡ Output)',
                                  placeholder: 'e.g., "ಕರ್ಣನ ಕವಚ ಕುಂಡಲದ ರಹಸ್ಯ", "ಬರ್ಬರೀಕನ ಮೂರು ಬಾಣಗಳ ಶಕ್ತಿ", "ಗೋಕರ್ಣದ ಆತ್ಮಲಿಂಗದ ಕಥೆ"',
                                  footerText: '🔱 Pure ಕನ್ನಡ 45s epic 3D mythological CGI across 4 scenes (8 shots · Noto Sans Kannada) · 50 Credits.',
                                  mode: kemStoryMode,
                                  setMode: setKemStoryMode,
                                  topic: kemCustomTopic,
                                  setTopic: setKemCustomTopic
                                } : isKannadaSurvivalScience ? {
                                  accent: '#10b981',
                                  bg: 'rgba(16, 185, 129, 0.15)',
                                  footerBg: 'rgba(16, 185, 129, 0.08)',
                                  footerBorder: 'rgba(16, 185, 129, 0.22)',
                                  emoji: '🛡️',
                                  modeLabel: 'Kannada Simulation Mode (Random or Custom)',
                                  randomSub: 'Anti-Repeat Kannada Library',
                                  customSub: 'Any Survival / Science Topic',
                                  topicLabel: '✍️ Custom Topic (ಕನ್ನಡ or English → Pure ಕನ್ನಡ Output)',
                                  placeholder: 'e.g., "ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ಏನು ಮಾಡಬೇಕು?" or "What happens if an elevator cable snaps?"',
                                  footerText: '🛡️ Pure ಕನ್ನಡ 45s 3D survival & science across 4 scenes (8 shots · Noto Sans Kannada) · 50 Credits.',
                                  mode: kssStoryMode,
                                  setMode: setKssStoryMode,
                                  topic: kssCustomTopic,
                                  setTopic: setKssCustomTopic
                                } : isCouldYouSurvive ? {
                                  accent: '#f97316',
                                  bg: 'rgba(249, 115, 22, 0.15)',
                                  footerBg: 'rgba(249, 115, 22, 0.08)',
                                  footerBorder: 'rgba(249, 115, 22, 0.22)',
                                  emoji: '🧭',
                                  modeLabel: 'Survival Scenario Mode (Random or Custom)',
                                  randomSub: '30 Verified Scenarios',
                                  customSub: 'Any Survival Scenario',
                                  topicLabel: '✍️ Custom Survival Scenario (English)',
                                  placeholder: 'e.g., Trapped in a sinking car underwater or caught in an ocean rip current',
                                  footerText: '🧭 English 45s 3D tactical survival across 4 scenes (8 cohesive shots) · 50 Credits.',
                                  mode: cysStoryMode,
                                  setMode: setCysStoryMode,
                                  topic: cysCustomTopic,
                                  setTopic: setCysCustomTopic
                                } : {
                                  accent: '#06b6d4',
                                  bg: 'rgba(6, 182, 212, 0.15)',
                                  footerBg: 'rgba(6, 182, 212, 0.08)',
                                  footerBorder: 'rgba(6, 182, 212, 0.22)',
                                  emoji: '🔬',
                                  modeLabel: 'Simulation Mode (Random or Custom)',
                                  randomSub: 'Anti-Repeat Sim Sheet',
                                  customSub: 'Any "What If" Scenario',
                                  topicLabel: '✍️ Custom 3D Simulation Topic (English)',
                                  placeholder: 'e.g. What actually happens if you hold a teaspoon of neutron star inside a kitchen, or if Earth stopped spinning for 1 second...',
                                  footerText: '🔬 English 45s 3D physics & biology simulation across 4 scenes (16 rapid cuts) · 50 Credits.',
                                  mode: wahStoryMode,
                                  setMode: setWahStoryMode,
                                  topic: wahCustomTopic,
                                  setTopic: setWahCustomTopic
                                };
                                return (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>{simCfg.emoji}</span> {simCfg.modeLabel}
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                      {[
                                        { id: 'random', label: '🎲 Random Library', sub: simCfg.randomSub },
                                        { id: 'custom', label: '✍️ Custom Topic', sub: simCfg.customSub }
                                      ].map(m => (
                                        <button
                                          key={m.id}
                                          type="button"
                                          onClick={() => {
                                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                                            simCfg.setMode(m.id);
                                          }}
                                          style={{
                                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                            background: simCfg.mode === m.id ? simCfg.bg : 'var(--bg-card)',
                                            border: simCfg.mode === m.id ? `1.5px solid ${simCfg.accent}` : '1px solid var(--border-subtle)',
                                            color: simCfg.mode === m.id ? simCfg.accent : 'var(--text-secondary)',
                                            fontSize: '11px', fontWeight: simCfg.mode === m.id ? 700 : 500,
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                            transition: 'all 0.15s ease'
                                          }}
                                        >
                                          <span>{m.label}</span>
                                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {simCfg.mode === 'custom' && (
                                    <div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                        <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                          {simCfg.topicLabel}
                                        </label>
                                        <span style={{ fontSize: '10px', color: simCfg.topic.length > 1400 ? '#ef4444' : 'var(--text-muted)', fontWeight: simCfg.topic.length > 1400 ? 700 : 400 }}>
                                          {simCfg.topic.length}/1500
                                        </span>
                                      </div>
                                      <textarea
                                        value={simCfg.topic}
                                        onChange={e => simCfg.setTopic(e.target.value.slice(0, 1500))}
                                        maxLength={1500}
                                        rows={3}
                                        placeholder={simCfg.placeholder}
                                        style={{
                                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                                          border: simCfg.topic.trim() ? `1.5px solid ${simCfg.accent}` : '1px solid var(--border-subtle)',
                                          background: 'var(--bg-card)', color: 'var(--text-primary)',
                                          fontSize: '12px', outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                                        }}
                                      />
                                    </div>
                                  )}

                                  <div style={{
                                    padding: '6px 8px', borderRadius: '6px',
                                    background: simCfg.footerBg, border: `1px solid ${simCfg.footerBorder}`,
                                    fontSize: '10.5px', color: simCfg.accent
                                  }}>
                                    {simCfg.footerText}
                                  </div>
                                </div>
                                );
                              })()}

                              {isTimeTravel && (
                                <>
                                  {/* 1. STORY MODE */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>📖</span> Story Mode
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setStoryMode('library');
                                        }}
                                        style={{
                                          padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                          background: storyMode === 'library' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: storyMode === 'library' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: storyMode === 'library' ? '#10b981' : 'var(--text-secondary)',
                                          fontSize: '11.5px', fontWeight: storyMode === 'library' ? 700 : 500,
                                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>🎲</span>
                                        <span>Random from library</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setStoryMode('custom');
                                        }}
                                        style={{
                                          padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                          background: storyMode === 'custom' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: storyMode === 'custom' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: storyMode === 'custom' ? '#10b981' : 'var(--text-secondary)',
                                          fontSize: '11.5px', fontWeight: storyMode === 'custom' ? 700 : 500,
                                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>✍️</span>
                                        <span>My own topic</span>
                                      </button>
                                    </div>

                                    {storyMode === 'custom' ? (
                                      <div style={{ marginTop: '8px' }}>
                                        <input
                                          type="text"
                                          value={currentTopic}
                                          onChange={e => setCustomTopics(prev => ({ ...prev, [tpl.id]: e.target.value }))}
                                          placeholder="e.g. Stepping out of a mall elevator into dinosaur era, or saving Emperor Akbar from a tiger"
                                          style={{
                                            width: '100%', padding: '7px 10px', borderRadius: '7px',
                                            border: currentTopic.trim() ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                            background: 'var(--bg-card)',
                                            color: 'var(--text-primary)', fontSize: '12px', outline: 'none',
                                            boxSizing: 'border-box'
                                          }}
                                        />
                                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                                          {currentTopic.trim() ? '✅ Custom topic will be scripted with native Hindi dialogue.' : '💡 If left empty, mode automatically defaults to library.'}
                                        </span>
                                      </div>
                                    ) : (
                                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '5px', display: 'block', lineHeight: 1.4 }}>
                                        💡 Auto-travels to a completely fresh, unrepeated viral adventure every time.
                                      </span>
                                    )}
                                  </div>

                                  {/* 2. SERIES MODE */}
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase' }}>
                                        <span>🎬</span> Series Mode
                                      </label>
                                      {loadingSeries && (
                                        <span style={{ fontSize: '10px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                          <Loader2 size={11} className="spin" /> Checking series...
                                        </span>
                                      )}
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setSeriesMode('new');
                                        }}
                                        style={{
                                          padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                          background: seriesMode === 'new' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: seriesMode === 'new' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: seriesMode === 'new' ? '#10b981' : 'var(--text-secondary)',
                                          fontSize: '11.5px', fontWeight: seriesMode === 'new' ? 700 : 500,
                                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>✨</span>
                                        <span>New story</span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={eligibleSeries.length === 0}
                                        onClick={() => {
                                          if (eligibleSeries.length > 0) {
                                            audioEngine.playSfx('click');
                                            setSeriesMode('continue');
                                            if (!selectedSeriesId) {
                                              setSelectedSeriesId(eligibleSeries[0].seriesId);
                                            }
                                          }
                                        }}
                                        style={{
                                          padding: '8px 10px', borderRadius: '8px',
                                          cursor: eligibleSeries.length === 0 ? 'not-allowed' : 'pointer',
                                          background: seriesMode === 'continue' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: seriesMode === 'continue' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: seriesMode === 'continue' ? '#10b981' : (eligibleSeries.length === 0 ? 'var(--text-muted)' : 'var(--text-secondary)'),
                                          opacity: eligibleSeries.length === 0 ? 0.6 : 1,
                                          fontSize: '11.5px', fontWeight: seriesMode === 'continue' ? 700 : 500,
                                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>⏳</span>
                                        <span>Continue a series</span>
                                        {eligibleSeries.length > 0 && (
                                          <span style={{ background: '#10b981', color: '#ffffff', borderRadius: '99px', fontSize: '10px', padding: '1px 6px', fontWeight: 700 }}>
                                            {eligibleSeries.length}
                                          </span>
                                        )}
                                      </button>
                                    </div>

                                    {eligibleSeries.length === 0 ? (
                                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '5px', display: 'block' }}>
                                        No series ready for Part 2 on this channel
                                      </span>
                                    ) : seriesMode === 'continue' ? (
                                      <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                                          Select series to produce Part 2:
                                        </span>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                                          {eligibleSeries.map(s => {
                                            const isSel = selectedSeriesId === s.seriesId;
                                            return (
                                              <div
                                                key={s.seriesId}
                                                onClick={() => {
                                                  audioEngine.playSfx('click');
                                                  setSelectedSeriesId(s.seriesId);
                                                }}
                                                style={{
                                                  padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                                  background: isSel ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-card)',
                                                  border: isSel ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
                                                  transition: 'all 0.15s ease'
                                                }}
                                              >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                                                  {s.characterImageUrl && (
                                                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0, border: '1px solid var(--border-subtle)' }}>
                                                      <img
                                                        src={s.characterImageUrl}
                                                        alt="Character"
                                                        onError={e => { e.currentTarget.style.display = 'none'; }}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                      />
                                                    </div>
                                                  )}
                                                  <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div style={{ fontSize: '11.5px', fontWeight: isSel ? 700 : 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                      {s.title}
                                                    </div>
                                                    <div style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>
                                                      ID: {s.seriesId} {s.part1CompletedAt ? `· ${new Date(s.part1CompletedAt).toLocaleDateString()}` : ''}
                                                    </div>
                                                  </div>
                                                </div>
                                                <span style={{
                                                  fontSize: '10px', fontWeight: 700, color: '#10b981',
                                                  background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)',
                                                  padding: '2px 6px', borderRadius: '4px', flexShrink: 0
                                                }}>
                                                  Part 2 ready
                                                </span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ) : null}
                                  </div>

                                  {/* 3. CHARACTER MODE */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>👤</span> Character Mode
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                                      {/* Option 1: Use channel face */}
                                      <button
                                        type="button"
                                        disabled={!timeTravelTargetChannel?.characterImageUrl}
                                        onClick={() => {
                                          if (timeTravelTargetChannel?.characterImageUrl) {
                                            audioEngine.playSfx('click');
                                            setCharacterMode('channel');
                                          }
                                        }}
                                        style={{
                                          padding: '7px 8px', borderRadius: '8px',
                                          cursor: !timeTravelTargetChannel?.characterImageUrl ? 'not-allowed' : 'pointer',
                                          background: characterMode === 'channel' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: characterMode === 'channel' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: characterMode === 'channel' ? '#10b981' : (!timeTravelTargetChannel?.characterImageUrl ? 'var(--text-muted)' : 'var(--text-secondary)'),
                                          opacity: !timeTravelTargetChannel?.characterImageUrl ? 0.5 : 1,
                                          fontSize: '11px', fontWeight: characterMode === 'channel' ? 700 : 500,
                                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>⭐</span>
                                        <span>Use channel face</span>
                                      </button>

                                      {/* Option 2: Upload photo */}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setCharacterMode('upload');
                                        }}
                                        style={{
                                          padding: '7px 8px', borderRadius: '8px', cursor: 'pointer',
                                          background: characterMode === 'upload' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: characterMode === 'upload' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: characterMode === 'upload' ? '#10b981' : 'var(--text-secondary)',
                                          fontSize: '11px', fontWeight: characterMode === 'upload' ? 700 : 500,
                                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>📸</span>
                                        <span>Upload photo</span>
                                      </button>

                                      {/* Option 3: Random new character */}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setCharacterMode('random');
                                        }}
                                        style={{
                                          padding: '7px 8px', borderRadius: '8px', cursor: 'pointer',
                                          background: characterMode === 'random' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                          border: characterMode === 'random' ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                          color: characterMode === 'random' ? '#10b981' : 'var(--text-secondary)',
                                          fontSize: '11px', fontWeight: characterMode === 'random' ? 700 : 500,
                                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>✨</span>
                                        <span>Random new</span>
                                      </button>
                                    </div>

                                    {/* Details based on character mode */}
                                    {characterMode === 'channel' && timeTravelTargetChannel?.characterImageUrl && (
                                      <div style={{
                                        marginTop: '8px', padding: '8px 10px', borderRadius: '8px',
                                        background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)',
                                        display: 'flex', alignItems: 'center', gap: '10px'
                                      }}>
                                        <div style={{ width: '36px', height: '36px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #10b981', flexShrink: 0 }}>
                                          <img
                                            src={timeTravelTargetChannel.characterImageUrl}
                                            alt={timeTravelTargetChannel.characterName || 'Channel Face'}
                                            onError={e => { e.currentTarget.style.display = 'none'; }}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                          />
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                          <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                            {timeTravelTargetChannel.characterName || 'Saved Channel Face'}
                                          </div>
                                          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                            Permanent actor for {timeTravelTargetChannel.channelTitle || timeTravelTargetChannel.title}
                                            {timeTravelTargetChannel.characterGender ? ` · ${timeTravelTargetChannel.characterGender}` : ''}
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {characterMode === 'upload' && (
                                      <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                          <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                                            Character Photo URL:
                                          </span>
                                          {characterImageUrl.trim() && (
                                            <button
                                              type="button"
                                              onClick={() => setCharacterImageUrl('')}
                                              style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '10px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                            >
                                              ✕ Clear
                                            </button>
                                          )}
                                        </div>
                                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                          <input
                                            type="url"
                                            value={characterImageUrl}
                                            onChange={e => setCharacterImageUrl(e.target.value)}
                                            placeholder="https://i.ibb.co/...jpg (direct image URL)"
                                            style={{
                                              flex: 1, padding: '7px 10px', borderRadius: '7px',
                                              border: characterImageUrl.trim() ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                              background: 'var(--bg-card)',
                                              color: 'var(--text-primary)', fontSize: '12px', outline: 'none',
                                              boxSizing: 'border-box'
                                            }}
                                          />
                                          {characterImageUrl.trim() && (
                                            <div style={{ width: '32px', height: '32px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #10b981', flexShrink: 0 }}>
                                              <img
                                                src={characterImageUrl.trim()}
                                                alt="Preview"
                                                onError={e => { e.currentTarget.style.display = 'none'; }}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                              />
                                            </div>
                                          )}
                                        </div>

                                        {/* Checkbox: Also save this photo as my channel face */}
                                        <div
                                          onClick={() => setSaveChannelFaceCheckbox(prev => !prev)}
                                          style={{
                                            display: 'flex', alignItems: 'center', gap: '7px', marginTop: '4px', cursor: 'pointer', userSelect: 'none'
                                          }}
                                        >
                                          <div style={{
                                            width: '16px', height: '16px', borderRadius: '4px',
                                            border: saveChannelFaceCheckbox ? '1.5px solid #10b981' : '1.5px solid var(--border-medium)',
                                            background: saveChannelFaceCheckbox ? '#10b981' : 'var(--bg-card)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s ease'
                                          }}>
                                            {saveChannelFaceCheckbox && <Check size={12} color="#ffffff" strokeWidth={3} />}
                                          </div>
                                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: saveChannelFaceCheckbox ? 600 : 400 }}>
                                            Also save this photo as my channel face
                                          </span>
                                        </div>

                                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                          Host your photo for free on <a href="https://imgbb.com" target="_blank" rel="noopener noreferrer" style={{ color: '#10b981', fontWeight: 700, textDecoration: 'underline' }}>ImgBB ↗</a> and paste direct link.
                                        </span>
                                      </div>
                                    )}

                                    {characterMode === 'random' && (
                                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '5px', display: 'block' }}>
                                        🎲 AI will invent and cast a fresh new character for this adventure.
                                      </span>
                                    )}
                                  </div>

                                  {/* 4. GENDER SELECTION (preserved as before) */}
                                  <div>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>👤</span> Character Gender (Optional)
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                                      {[
                                        { id: 'auto', label: 'Auto / Balanced', icon: '✨' },
                                        { id: 'female', label: 'Female (Cute Girl)', icon: '👩' },
                                        { id: 'male', label: 'Male (Handsome Guy)', icon: '👨' }
                                      ].map(g => {
                                        const isSel = influencerGender === g.id;
                                        return (
                                          <button
                                            key={g.id}
                                            type="button"
                                            onClick={() => setInfluencerGender(g.id)}
                                            style={{
                                              padding: '6px 8px', borderRadius: '8px', cursor: 'pointer',
                                              background: isSel ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-card)',
                                              border: isSel ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                                              color: isSel ? '#10b981' : 'var(--text-secondary)',
                                              fontSize: '11px', fontWeight: isSel ? 700 : 500,
                                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                                              transition: 'all 0.15s ease'
                                            }}
                                          >
                                            <span>{g.icon}</span>
                                            <span>{g.label}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                                      Auto balances between high-retention female vloggers and charismatic male creators.
                                    </span>
                                  </div>

                                  <div style={{
                                    padding: '6px 8px', borderRadius: '6px',
                                    background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)',
                                    fontSize: '10.5px', color: '#10b981'
                                  }}>
                                    🗣️ Native character speech runs directly in-scene. Customize this template&apos;s subtitles &amp; BGM below or inherit Global Studio.
                                  </div>
                                </>
                              )}

                              {isFamilyDrama && (
                                <>
                                  {/* 1. CAST PHOTOS PANEL */}
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase' }}>
                                        <span>🎭</span> Cast Reference Photos
                                      </label>
                                      <span style={{
                                        fontSize: '10px', fontWeight: 700,
                                        padding: '1px 6px', borderRadius: '4px',
                                        background: hasRequiredGkkCast ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                                        color: hasRequiredGkkCast ? '#10b981' : '#f59e0b',
                                        border: hasRequiredGkkCast ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)'
                                      }}>
                                        {hasRequiredGkkCast ? '✓ 5 of 5 Required Saved' : `${savedRequiredCount} of 5 Required`}
                                      </span>
                                    </div>

                                    <p style={{ fontSize: '10.5px', color: 'var(--text-muted)', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                                      Upload photo URLs for the Pune family members. The 5 required characters must be saved to enable generation.
                                    </p>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                      {GHAR_KI_KAHANI_CHARACTERS.map(char => {
                                        const savedUrl = castPhotos[char.id];
                                        const isSaving = savingCastId === char.id;
                                        const inputVal = castInputUrls[char.id] || '';

                                        return (
                                          <div
                                            key={char.id}
                                            style={{
                                              padding: '8px 10px',
                                              borderRadius: '8px',
                                              background: savedUrl ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-card)',
                                              border: savedUrl ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid var(--border-subtle)',
                                              display: 'flex',
                                              flexDirection: 'column',
                                              gap: '6px'
                                            }}
                                          >
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <span style={{ fontSize: '14px' }}>{char.avatar}</span>
                                                <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                  {char.name}
                                                </span>
                                                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                                                  ({char.role})
                                                </span>
                                              </div>
                                              <span style={{
                                                fontSize: '9.5px', fontWeight: 700,
                                                padding: '1px 5px', borderRadius: '3px',
                                                background: char.required
                                                  ? (savedUrl ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)')
                                                  : 'rgba(148, 163, 184, 0.15)',
                                                color: char.required
                                                  ? (savedUrl ? '#10b981' : '#ef4444')
                                                  : 'var(--text-muted)'
                                              }}>
                                                {char.required ? (savedUrl ? '✓ Saved' : 'Required') : (savedUrl ? '✓ Saved' : 'Optional')}
                                              </span>
                                            </div>

                                            {savedUrl ? (
                                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                                                  <div style={{ width: '32px', height: '32px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #10b981', flexShrink: 0 }}>
                                                    <img
                                                      src={savedUrl}
                                                      alt={char.name}
                                                      onError={e => { e.currentTarget.style.display = 'none'; }}
                                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    />
                                                  </div>
                                                  <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {savedUrl}
                                                  </span>
                                                </div>
                                                <button
                                                  type="button"
                                                  disabled={isSaving}
                                                  onClick={() => handleRemoveCastPhoto(char.id)}
                                                  style={{
                                                    background: 'none', border: 'none',
                                                    color: '#ef4444', fontSize: '10px', fontWeight: 700,
                                                    cursor: isSaving ? 'not-allowed' : 'pointer', padding: '3px 6px',
                                                    borderRadius: '4px'
                                                  }}
                                                >
                                                  {isSaving ? '...' : '✕ Remove'}
                                                </button>
                                              </div>
                                            ) : (
                                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                                <input
                                                  type="url"
                                                  value={inputVal}
                                                  onChange={e => setCastInputUrls(prev => ({ ...prev, [char.id]: e.target.value }))}
                                                  placeholder="https://i.ibb.co/...jpg (direct image link)"
                                                  style={{
                                                    flex: 1, padding: '6px 9px', borderRadius: '6px',
                                                    border: '1px solid var(--border-subtle)', background: 'var(--bg-card)',
                                                    color: 'var(--text-primary)', fontSize: '11px', outline: 'none',
                                                    boxSizing: 'border-box'
                                                  }}
                                                />
                                                <button
                                                  type="button"
                                                  disabled={isSaving || !inputVal.trim()}
                                                  onClick={() => handleSaveCastPhoto(char.id)}
                                                  style={{
                                                    padding: '6px 12px', borderRadius: '6px', border: 'none',
                                                    background: inputVal.trim() ? '#e11d48' : 'var(--bg-input)',
                                                    color: inputVal.trim() ? '#ffffff' : 'var(--text-muted)',
                                                    fontSize: '11px', fontWeight: 700,
                                                    cursor: (isSaving || !inputVal.trim()) ? 'not-allowed' : 'pointer',
                                                    display: 'flex', alignItems: 'center', gap: '4px',
                                                    flexShrink: 0
                                                  }}
                                                >
                                                  {isSaving ? '...' : 'Save'}
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>

                                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '6px', display: 'block' }}>
                                      Host photos free on <a href="https://imgbb.com" target="_blank" rel="noopener noreferrer" style={{ color: '#e11d48', fontWeight: 700, textDecoration: 'underline' }}>ImgBB ↗</a> and paste direct link.
                                    </span>
                                  </div>

                                  {/* 2. EPISODE CHOICE PANEL */}
                                  <div style={{ marginTop: '8px' }}>
                                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                                      <span>🎬</span> Episode Choice
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setEpisodeMode('next');
                                        }}
                                        style={{
                                          padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                          background: episodeMode === 'next' ? 'rgba(225, 29, 72, 0.15)' : 'var(--bg-card)',
                                          border: episodeMode === 'next' ? '1.5px solid #e11d48' : '1px solid var(--border-subtle)',
                                          color: episodeMode === 'next' ? '#e11d48' : 'var(--text-secondary)',
                                          fontSize: '11.5px', fontWeight: episodeMode === 'next' ? 700 : 500,
                                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>📅 Next in Season</span>
                                        <span style={{ fontSize: '9.5px', opacity: 0.8 }}>Sequential Season 1 arc</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioEngine.playSfx('click');
                                          setEpisodeMode('custom');
                                        }}
                                        style={{
                                          padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                                          background: episodeMode === 'custom' ? 'rgba(225, 29, 72, 0.15)' : 'var(--bg-card)',
                                          border: episodeMode === 'custom' ? '1.5px solid #e11d48' : '1px solid var(--border-subtle)',
                                          color: episodeMode === 'custom' ? '#e11d48' : 'var(--text-secondary)',
                                          fontSize: '11.5px', fontWeight: episodeMode === 'custom' ? 700 : 500,
                                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                                          transition: 'all 0.15s ease'
                                        }}
                                      >
                                        <span>✍️ My Own Episode Idea</span>
                                        <span style={{ fontSize: '9.5px', opacity: 0.8 }}>Custom scenario (max 300)</span>
                                      </button>
                                    </div>

                                    {episodeMode === 'custom' ? (
                                      <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                          <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                                            Write your episode scenario:
                                          </span>
                                          <span style={{ fontSize: '10px', color: customEpisodeIdea.length > 280 ? '#ef4444' : 'var(--text-muted)', fontWeight: 600 }}>
                                            {customEpisodeIdea.length}/300
                                          </span>
                                        </div>
                                        <textarea
                                          value={customEpisodeIdea}
                                          onChange={e => setCustomEpisodeIdea(e.target.value.slice(0, 300))}
                                          maxLength={300}
                                          rows={3}
                                          placeholder="e.g. Chhota finds an old brass key hidden inside Dadi's harmonium that matches the lock on the steel tin box..."
                                          style={{
                                            width: '100%', padding: '8px 10px', borderRadius: '8px',
                                            border: customEpisodeIdea.trim() ? '1.5px solid #e11d48' : '1px solid var(--border-subtle)',
                                            background: 'var(--bg-card)', color: 'var(--text-primary)',
                                            fontSize: '12px', outline: 'none', resize: 'vertical',
                                            boxSizing: 'border-box'
                                          }}
                                        />

                                        {/* Content rules notice */}
                                        <div style={{
                                          padding: '7px 10px', borderRadius: '7px',
                                          background: 'rgba(245, 158, 11, 0.08)',
                                          border: '1px solid rgba(245, 158, 11, 0.25)',
                                          fontSize: '10px', color: '#f59e0b', lineHeight: 1.4
                                        }}>
                                          ⚠️ <strong>Content Rules:</strong> The idea must follow the content rules: no real people, brands, or news; no violence against children or women as entertainment; no religious mockery; no sexual content.
                                        </div>
                                      </div>
                                    ) : (
                                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '5px', display: 'block', lineHeight: 1.4 }}>
                                        💡 Autonomously follows the show bible Season 1 episode progression for the Pune family and the mysterious locked steel tin box.
                                      </span>
                                    )}
                                  </div>

                                  <div style={{
                                    padding: '6px 8px', borderRadius: '6px',
                                    background: 'rgba(225, 29, 72, 0.08)', border: '1px solid rgba(225, 29, 72, 0.2)',
                                    fontSize: '10.5px', color: '#e11d48'
                                  }}>
                                    🗣️ Cast characters speak natively in-scene. Customize Ghar Ki Kahani&apos;s subtitles &amp; BGM below or inherit Global Studio.
                                  </div>
                                </>
                              )}

                              {!isNativeAudio && (
                                <>
                                  {/* Voice selector (Per-Template Scoped) */}
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '6px' }}>
                                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase' }}>
                                        <Mic size={11} /> Voice {tplSettings.overrideGroups?.voice ? '· ★ Custom' : '· Global'}
                                      </label>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        {tplVoiceMeta.isCustomVoice && (
                                          <span style={{ fontSize: '9px', fontWeight: 700, color: '#f59e0b', background: 'rgba(245,158,11,0.12)', padding: '1px 5px', borderRadius: '4px' }}>
                                            Studio Selected
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => openTemplateInStudio('voices', tpl.id)}
                                          style={{
                                            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                            color: 'var(--accent-primary, #ff4f00)', fontSize: '10px', fontWeight: 700
                                          }}
                                        >
                                          Full Library ↗
                                        </button>
                                      </div>
                                    </div>
                                    <div style={{ position: 'relative' }}>
                                      <select
                                        value={tplVoiceMeta.activeVoiceObj?.id || tplVoiceMeta.voiceId}
                                        aria-label="Narration voice"
                                        onChange={(e) => handleVoiceChange(tpl.id, e.target.value)}
                                        style={{
                                          width: '100%', padding: '7px 28px 7px 10px', borderRadius: '7px',
                                          border: `1px solid ${tplSettings.overrideGroups?.voice ? 'rgba(99, 102, 241, 0.45)' : 'var(--border-subtle)'}`,
                                          background: 'var(--bg-card)',
                                          color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600,
                                          outline: 'none', cursor: 'pointer', appearance: 'none'
                                        }}
                                      >
                                        {tplSettings.overrideGroups?.voice && (
                                          <option value="__inherit__">
                                            🌐 Use Global Studio ({activeVoiceDisplayName})
                                          </option>
                                        )}
                                        {tplVoiceMeta.isCustomVoice && tplVoiceMeta.activeVoiceObj && (
                                          <option value={tplVoiceMeta.activeVoiceObj.id}>
                                            💎 {tplVoiceMeta.activeVoiceObj.name} ({tplVoiceMeta.activeVoiceObj.flag || tplVoiceMeta.activeVoiceObj.language || 'Premium'})
                                          </option>
                                        )}
                                        {tplVoiceMeta.isCustomVoice && !tplVoiceMeta.activeVoiceObj && tplVoiceMeta.voiceId && (
                                          <option value={tplVoiceMeta.voiceId}>
                                            💎 {tplVoiceMeta.activeVoiceDisplayName} (Bang AI Pro)
                                          </option>
                                        )}
                                        <optgroup label="⚡ Bang AI Studio Voices">
                                          {VOICES.map((v) => (
                                            <option key={v.id} value={v.id}>
                                              🎙️ {v.name} ({v.flag || v.gender || 'Universal'})
                                            </option>
                                          ))}
                                        </optgroup>
                                        <optgroup label={`🌐 Full Voice Library (Applies Only to ${tpl.label})`}>
                                          <option value="__open_studio__">🌐 Browse 23,800+ Voices in Studio for this Template...</option>
                                        </optgroup>
                                      </select>
                                      <ChevronDown size={13} style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                                    </div>
                                  </div>

                                  {/* Full JSON2Video Speed Control (Per-Template Scoped) */}
                                  <VoiceSpeedControl
                                    value={tplVoiceSpeed}
                                    onChange={(val) => handleSpeedChange(tpl.id, val)}
                                    compact
                                    accentColor="#ff4f00"
                                    label={`Narration Speed ${tplSettings.overrideGroups?.speed ? '· ★ Custom' : '· Global'}`}
                                  />

                                  {/* Voice Engine (elevenlabs-v4 default) + Expressive Audio Tags (Per-Template Scoped) */}
                                  <VoiceEngineControls
                                    voiceId={tplVoiceMeta.activeVoiceObj?.id || tplVoiceMeta.voiceId}
                                    voiceModel={tplSettings.voiceModel || DEFAULT_VOICE_MODEL}
                                    onVoiceModelChange={(val) => {
                                      audioEngine.playSfx('click');
                                      updateTemplateSettings(tpl.id, { voiceModel: val });
                                    }}
                                    enableAudioTags={tplSettings.enableAudioTags !== false}
                                    onEnableAudioTagsChange={(val) => {
                                      audioEngine.playSfx('click');
                                      updateTemplateSettings(tpl.id, { enableAudioTags: val });
                                    }}
                                    compact
                                    accentColor="#ff4f00"
                                    title={`Voice Engine & Audio Tags ${tplSettings.overrideGroups?.voiceEngine ? '· ★ Custom' : '· Global'}`}
                                  />
                                </>
                              )}

                              {/* Per-Template Subtitles & Background Music Controls (Available on ALL Templates) */}
                              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '8px', paddingTop: '2px' }}>
                                {/* Subtitle Preset Selector */}
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '4px' }}>
                                    <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase' }}>
                                      <Type size={10} /> Subtitles {tplSettings.overrideGroups?.subtitles ? '· ★' : ''}
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => openTemplateInStudio('subtitles', tpl.id)}
                                      style={{
                                        background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                        color: 'var(--accent-primary, #ff4f00)', fontSize: '10px', fontWeight: 700
                                      }}
                                    >
                                      Studio ↗
                                    </button>
                                  </div>
                                  <div style={{ position: 'relative' }}>
                                    <select
                                      value={tplSubPresetId}
                                      aria-label="Template subtitle style"
                                      onChange={(e) => handleTemplateSubtitlePresetChange(tpl.id, e.target.value)}
                                      style={{
                                        width: '100%', padding: '6px 24px 6px 8px', borderRadius: '7px',
                                        border: `1px solid ${tplSettings.overrideGroups?.subtitles ? 'rgba(245, 158, 11, 0.45)' : 'var(--border-subtle)'}`,
                                        background: 'var(--bg-card)', color: 'var(--text-primary)',
                                        fontSize: '11.5px', fontWeight: 600, outline: 'none', cursor: 'pointer', appearance: 'none'
                                      }}
                                    >
                                      {tplSettings.overrideGroups?.subtitles && (
                                        <option value="__inherit__">🌐 Use Global Studio Subtitles</option>
                                      )}
                                      {tplSubPresetsList.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                      ))}
                                      {!tplSubPresetsList.some(p => p.id === tplSubPresetId) && (
                                        <option value={tplSubPresetId}>{tplSubPresetObj?.name || tplSubPresetId}</option>
                                      )}
                                      <option value="__open_studio__">🎨 Customize in Subtitle Studio...</option>
                                    </select>
                                    <ChevronDown size={12} style={{ position: 'absolute', right: '7px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                                  </div>
                                </div>

                                {/* Background Music Selector */}
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '4px' }}>
                                    <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase' }}>
                                      <Music size={10} /> Music {tplSettings.overrideGroups?.music ? '· ★' : ''}
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => openTemplateInStudio('music', tpl.id)}
                                      style={{
                                        background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                        color: 'var(--accent-primary, #ff4f00)', fontSize: '10px', fontWeight: 700
                                      }}
                                    >
                                      Vault ↗
                                    </button>
                                  </div>
                                  <div style={{ position: 'relative' }}>
                                    <select
                                      value={tplMusicId}
                                      aria-label="Template background music"
                                      onChange={(e) => handleTemplateMusicChange(tpl.id, e.target.value)}
                                      style={{
                                        width: '100%', padding: '6px 24px 6px 8px', borderRadius: '7px',
                                        border: `1px solid ${tplSettings.overrideGroups?.music ? 'rgba(6, 182, 212, 0.45)' : 'var(--border-subtle)'}`,
                                        background: 'var(--bg-card)', color: 'var(--text-primary)',
                                        fontSize: '11.5px', fontWeight: 600, outline: 'none', cursor: 'pointer', appearance: 'none'
                                      }}
                                    >
                                      {tplSettings.overrideGroups?.music && (
                                        <option value="__inherit__">🌐 Use Global Studio Music</option>
                                      )}
                                      {tplMusicCatalog.map((m) => (
                                        <option key={m.id} value={m.id}>{m.id === 'none' ? '🎙️ No Music (Voice Only)' : `🎵 ${m.name}`}</option>
                                      ))}
                                      {!tplMusicCatalog.some(m => m.id === tplMusicId) && (
                                        <option value={tplMusicId}>🎵 {tplMusicObj?.name || tplMusicId}</option>
                                      )}
                                      <option value="__open_studio__">🎵 Browse Full Music Vault...</option>
                                    </select>
                                    <ChevronDown size={12} style={{ position: 'absolute', right: '7px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* ── Card Footer Actions ── */}
                      <div style={{
                        padding: '14px 20px 18px 20px',
                        borderTop: '1px solid var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px'
                      }}>
                        {/* Auto-upload target indicator */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', minWidth: 0 }}>
                            <YouTubeIcon size={14} />
                            {(tplFooterCh?.channelTitle || tplFooterCh?.title || tplChanInfo.channelTitle) ? (
                              <span style={{ fontWeight: 600, color: 'var(--text-primary)', maxWidth: '155px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {tplFooterCh?.channelTitle || tplFooterCh?.title || tplChanInfo.channelTitle}
                              </span>
                            ) : (
                              <span>Direct to YouTube Shorts</span>
                            )}
                            {tplChanInfo.isCustomChannel && (
                              <span style={{
                                fontSize: '9px', fontWeight: 700, color: '#10b981',
                                background: 'rgba(16, 185, 129, 0.14)', border: '1px solid rgba(16, 185, 129, 0.35)',
                                padding: '1px 5px', borderRadius: '4px', flexShrink: 0
                              }}>
                                ★ Template
                              </span>
                            )}
                          </div>
                          {tplChanInfo.isTokenExpired && (
                            <button
                              type="button"
                              onClick={() => { audioEngine.playSfx('shimmer'); openGoogleOAuthPopup('templates'); }}
                              style={{
                                background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)',
                                color: '#ef4444', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700, cursor: 'pointer', flexShrink: 0
                              }}
                            >
                              ⚡ Reconnect
                            </button>
                          )}
                        </div>

                        {/* Cast requirement banner for Ghar Ki Kahani */}
                        {isGkkBlocked && (
                          <div style={{
                            padding: '6px 10px', borderRadius: '7px',
                            background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)',
                            fontSize: '11px', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px'
                          }}>
                            <span>⚠️</span>
                            <span>Missing required cast photos ({missingCast.map(c => c.name).join(', ')}). Expand customization above to save.</span>
                          </div>
                        )}

                        {/* Action Buttons */}
                        {isCurrentGenerating ? (
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={handleCancelTemplateGeneration}
                              disabled={isCancelling}
                              style={{
                                flex: 1, padding: '9px 14px', borderRadius: '10px',
                                border: '1.5px solid rgba(239, 68, 68, 0.6)',
                                background: 'rgba(239, 68, 68, 0.15)',
                                color: '#ef4444', fontSize: '12.5px', fontWeight: 700,
                                cursor: isCancelling ? 'not-allowed' : 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                              }}
                            >
                              {isCancelling ? (
                                <><Loader2 size={13} className="animate-spin" /><span>Cancelling...</span></>
                              ) : (
                                <><Square size={12} fill="#ef4444" /><span>Cancel Generation</span></>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playSfx('click');
                                if (generatingThreadId && typeof onNavigate === 'function') {
                                  onNavigate(`dashboard/t/${generatingThreadId}`);
                                } else if (typeof onNavigate === 'function') {
                                  onNavigate('dashboard');
                                }
                              }}
                              style={{
                                padding: '9px 12px', borderRadius: '10px',
                                border: '1px solid var(--border-medium)', background: 'var(--bg-input)',
                                color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600, cursor: 'pointer'
                              }}
                              title="Open in Studio"
                            >
                              <ExternalLink size={13} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '8px' }}>
                            {quotaStatus.maintenanceMode ? (
                              <button
                                disabled
                                style={{
                                  flex: 1, padding: '10px 16px', borderRadius: '10px', border: 'none',
                                  cursor: 'not-allowed',
                                  fontSize: '13px', fontWeight: 700, color: '#94a3b8',
                                  background: 'var(--bg-input)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px',
                                  opacity: 0.7
                                }}
                              >
                                <AlertTriangle size={14} />
                                <span>Maintenance Active</span>
                              </button>
                            ) : (Array.isArray(quotaStatus?.disabledTemplates) && quotaStatus.disabledTemplates.includes(tpl.id) && user?.role !== 'admin' && user?.role !== 'master_admin') ? (
                              <button
                                disabled
                                style={{
                                  flex: 1, padding: '10px 16px', borderRadius: '10px', border: '1px solid rgba(245, 158, 11, 0.35)',
                                  cursor: 'not-allowed',
                                  fontSize: '13px', fontWeight: 700, color: '#f59e0b',
                                  background: 'rgba(245, 158, 11, 0.1)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px',
                                  opacity: 0.85
                                }}
                                title="This template pipeline has been temporarily paused by Admin."
                              >
                                <Pause size={14} />
                                <span>Paused by Admin</span>
                              </button>
                            ) : quotaStatus.isLimitReached ? (
                              <button
                                type="button"
                                onClick={() => {
                                  audioEngine.playSfx('warning');
                                  setShowLimitModal(true);
                                }}
                                style={{
                                  flex: 1, padding: '10px 14px', borderRadius: '10px',
                                  border: '1px solid rgba(245, 158, 11, 0.35)',
                                  cursor: 'pointer',
                                  fontSize: '12.5px', fontWeight: 700,
                                  color: '#f59e0b',
                                  background: 'rgba(245, 158, 11, 0.1)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                }}
                              >
                                <Lock size={14} />
                                <span>Daily Limit Reached (<DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} fallback="Locked" />)</span>
                              </button>
                            ) : isGkkBlocked ? (
                              <button
                                type="button"
                                disabled
                                style={{
                                  flex: 1, padding: '10px 14px', borderRadius: '10px',
                                  border: '1px solid rgba(245, 158, 11, 0.4)',
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  color: '#f59e0b', fontSize: '12px', fontWeight: 700,
                                  cursor: 'not-allowed',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                                }}
                                title={`Missing required cast photos: ${missingCast.map(c => c.name).join(', ')}. Expand customization above to save.`}
                              >
                                <Lock size={13} />
                                <span>Save 5 Required Cast First ({missingCast.length} left)</span>
                              </button>
                            ) : (
                              <button
                                disabled={isGenerating || Boolean(launchingId)}
                                onClick={() => handleLaunchTemplate(tpl.id)}
                                className="btn-glow"
                                style={{
                                  flex: 1, padding: '10px 16px', borderRadius: '10px', border: 'none',
                                  cursor: (isGenerating || Boolean(launchingId)) ? 'not-allowed' : 'pointer',
                                  fontSize: '13px', fontWeight: 700, color: '#ffffff',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px',
                                  opacity: (isGenerating && !isCurrentGenerating) ? 0.6 : 1
                                }}
                              >
                                {launchingId === tpl.id ? (
                                  <><Loader2 size={14} className="animate-spin" /><span>Dispatching...</span></>
                                ) : (
                                  <><Zap size={14} fill="#ffffff" /><span>1-Click Generate · {getTemplateCreditCost(tpl)} Cr</span></>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playSfx('click');
                                setPreviewTemplate(tpl);
                              }}
                              style={{
                                padding: '10px 12px', borderRadius: '10px',
                                border: '1px solid var(--border-subtle)', background: 'var(--bg-input)',
                                color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                              }}
                              title="Preview Template Mockup"
                            >
                              <Eye size={14} />
                            </button>

                            {user && (
                              <button
                                type="button"
                                onClick={() => {
                                  openAutomateModalForTemplate(tpl.id, {
                                    name: tpl.title,
                                    ...(tplChanInfo.isCustomChannel && tplChanInfo.channelId ? { selectedChannelId: tplChanInfo.channelId } : {}),
                                    ...(tpl.id === 'islamic-stories-hindi' ? {
                                      islamicStoryMode: islamicStoryMode || 'random',
                                      islamicSeasonTag: islamicSeasonTag || 'ramadan',
                                      islamicSeriesId: islamicSeriesId || 'ISL-SER-001',
                                      islamicCustomTopic: islamicCustomTopic || '',
                                      islamicCharImageUrl: islamicCharImageUrl || ''
                                    } : {}),
                                    ...(tpl.id === 'islamic-stories-60s' ? {
                                      islamic60sStoryMode: islamic60sStoryMode || 'random',
                                      islamic60sSeriesId: islamic60sSeriesId || islamic60sSeriesList[0]?.seriesId || '',
                                      islamic60sCustomTopic: islamic60sCustomTopic || '',
                                      islamic60sCharImageUrl: islamic60sCharImageUrl || ''
                                    } : {}),
                                    ...(tpl.id === 'islamic-stories-60s-cinema' ? {
                                      islamic60sCinemaStoryMode: islamic60sCinemaStoryMode || 'random',
                                      islamic60sCinemaSeriesId: islamic60sCinemaSeriesId || islamic60sSeriesList[0]?.seriesId || '',
                                      islamic60sCinemaCustomTopic: islamic60sCinemaCustomTopic || '',
                                      islamic60sCinemaCharImageUrl: islamic60sCinemaCharImageUrl || '',
                                      privacyStatus: tplSettings.privacyStatus || 'private'
                                    } : {}),
                                    ...(tpl.id === 'what-actually-happens' ? {
                                      whatActuallyHappensStoryMode: wahStoryMode === 'custom' ? 'custom' : 'random',
                                      whatActuallyHappensCustomTopic: wahCustomTopic || ''
                                    } : {}),
                                    ...(tpl.id === 'could-you-survive' ? {
                                      couldYouSurviveStoryMode: cysStoryMode === 'custom' ? 'custom' : 'random',
                                      couldYouSurviveCustomTopic: cysCustomTopic || ''
                                    } : {}),
                                    ...(tpl.id === 'kannada-survival-science' ? {
                                      kannadaSurvivalStoryMode: kssStoryMode === 'custom' ? 'custom' : 'random',
                                      kannadaSurvivalCustomTopic: kssCustomTopic || ''
                                    } : {}),
                                    ...(tpl.id === 'kannada-epic-mythology' ? {
                                      kannadaEpicMythologyStoryMode: kemStoryMode === 'custom' ? 'custom' : 'random',
                                      kannadaEpicMythologyCustomTopic: kemCustomTopic || ''
                                    } : {})
                                  });
                                }}
                                style={{
                                  padding: '10px 12px', borderRadius: '10px',
                                  border: tpl.id === 'islamic-stories-hindi' ? '1px solid rgba(5, 150, 105, 0.4)' : (tpl.id === 'islamic-stories-60s' ? '1px solid rgba(13, 148, 136, 0.4)' : (tpl.id === 'islamic-stories-60s-cinema' ? '1px solid rgba(217, 119, 6, 0.45)' : (tpl.id === 'what-actually-happens' ? '1px solid rgba(6, 182, 212, 0.4)' : (tpl.id === 'could-you-survive' ? '1px solid rgba(249, 115, 22, 0.4)' : (tpl.id === 'kannada-survival-science' ? '1px solid rgba(16, 185, 129, 0.4)' : (tpl.id === 'kannada-epic-mythology' ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid rgba(255, 79, 0, 0.35)')))))),
                                  background: tpl.id === 'islamic-stories-hindi' ? 'rgba(5, 150, 105, 0.1)' : (tpl.id === 'islamic-stories-60s' ? 'rgba(13, 148, 136, 0.1)' : (tpl.id === 'islamic-stories-60s-cinema' ? 'rgba(217, 119, 6, 0.12)' : (tpl.id === 'what-actually-happens' ? 'rgba(6, 182, 212, 0.1)' : (tpl.id === 'could-you-survive' ? 'rgba(249, 115, 22, 0.1)' : (tpl.id === 'kannada-survival-science' ? 'rgba(16, 185, 129, 0.1)' : (tpl.id === 'kannada-epic-mythology' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(255, 79, 0, 0.08)')))))),
                                  color: tpl.id === 'islamic-stories-hindi' ? '#059669' : (tpl.id === 'islamic-stories-60s' ? '#0d9488' : (tpl.id === 'islamic-stories-60s-cinema' ? '#f59e0b' : (tpl.id === 'what-actually-happens' ? '#06b6d4' : (tpl.id === 'could-you-survive' ? '#f97316' : (tpl.id === 'kannada-survival-science' ? '#10b981' : (tpl.id === 'kannada-epic-mythology' ? '#f59e0b' : 'var(--accent-primary, #ff4f00)')))))),
                                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px'
                                }}
                                title={`Automate 24h Autopilot for ${tpl.title}`}
                              >
                                <Zap size={13} />
                                <span style={{ fontSize: '11px', fontWeight: 700 }}>24h</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ═══ UPCOMING TEMPLATES GALLERY ═══ */}
          <div>
            <div style={{ marginBottom: '16px' }}>
              <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                Upcoming Autonomous Niches ({filteredUpcoming.length})
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                High-converting niche templates queued for cloud pipeline release.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(270px, 100%), 1fr))', gap: '16px' }}>
              {filteredUpcoming.map(tpl => (
                <div
                  key={tpl.id}
                  className="saas-card"
                  style={{
                    padding: '20px', borderRadius: '16px',
                    border: '1px solid var(--border-subtle)', background: 'var(--bg-card)',
                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <span style={{
                        fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)',
                        background: 'var(--bg-pill)', border: '1px solid var(--border-subtle)',
                        padding: '2px 8px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px'
                      }}>
                        <span>{tpl.emoji}</span>
                        <span>{tpl.label}</span>
                      </span>
                      <span style={{
                        fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)',
                        background: 'var(--bg-input)', padding: '2px 8px', borderRadius: '99px'
                      }}>
                        Coming Soon
                      </span>
                    </div>

                    <h4 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px 0' }}>
                      {tpl.title}
                    </h4>
                    <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                      {tpl.desc}
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      {tpl.duration} · {tpl.scenes}
                    </span>
                    <button
                      disabled
                      style={{
                        padding: '4px 10px', borderRadius: '6px', background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)', color: 'var(--text-muted)',
                        fontSize: '11px', fontWeight: 600, cursor: 'not-allowed'
                      }}
                    >
                      Queued
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* ═══ LIGHTWEIGHT PREVIEW MODAL ═══ */}
      {previewTemplate && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(5, 8, 15, 0.84)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            className="saas-card"
            style={{
              position: 'relative', width: '100%', maxWidth: '640px',
              borderRadius: '20px', background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.5)', overflow: 'hidden',
              display: 'flex', flexDirection: 'column'
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{
              padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>{previewTemplate.emoji}</span>
                <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {previewTemplate.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                style={{
                  background: 'none', border: 'none', color: 'var(--text-muted)',
                  cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body: Phone mockup + specs */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : '230px minmax(0, 1fr)',
              gap: isMobile ? '16px' : '24px',
              padding: isMobile ? '16px' : '24px',
              alignItems: 'center'
            }}>
              {/* Vertical Phone Screen */}
              <div style={{
                width: isMobile ? '200px' : '230px',
                height: isMobile ? '355px' : '408px',
                borderRadius: '24px',
                border: '3px solid var(--border-medium)', background: '#000',
                overflow: 'hidden', position: 'relative', margin: '0 auto',
                boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
                display: 'flex', flexDirection: 'column'
              }}>
                {previewTemplate.youtubeId ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${previewTemplate.youtubeId}?autoplay=1&modestbranding=1&rel=0&playsinline=1`}
                    title={previewTemplate.videoTitle || previewTemplate.title}
                    style={{
                      width: '100%',
                      height: '100%',
                      border: 'none',
                      display: 'block'
                    }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <>
                    <img
                      src={previewTemplate.demoImage}
                      alt={previewTemplate.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    <div style={{
                      position: 'absolute', bottom: 0, left: 0, right: 0,
                      padding: '10px 8px', background: 'linear-gradient(transparent, rgba(0,0,0,0.9))'
                    }}>
                      <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#fff', marginBottom: '2px', lineHeight: 1.3 }}>
                        {previewTemplate.videoTitle}
                      </div>
                      <div style={{ fontSize: '7.5px', color: 'rgba(255,255,255,0.7)' }}>
                        {previewTemplate.specs}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Right column specs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <span style={{
                    fontSize: '11px', fontWeight: 700, color: previewTemplate.color,
                    background: `${previewTemplate.color}18`, padding: '2px 8px', borderRadius: '6px',
                    display: 'inline-block', marginBottom: '6px'
                  }}>
                    {previewTemplate.label} · {previewTemplate.duration || '75s+'} Short Arc
                  </span>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
                    {previewTemplate.desc}
                  </p>
                </div>

                <div style={{
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  borderRadius: '10px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px'
                }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    <strong>Screenplay:</strong> {previewTemplate.scenes || '5 Scenes'}, cinematic pacing (Hook → Build → Climax)
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    <strong>AI Engine:</strong> {previewTemplate.aiBrain}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    <strong>Format:</strong> 1080×1920 (9:16) with Dynamic Captions
                  </div>
                  <div style={{ fontSize: '11px', color: previewTemplate.language === 'English' ? '#06b6d4' : '#f59e0b', fontWeight: 600 }}>
                    <strong>Language:</strong> {previewTemplate.language === 'English' ? '🇺🇸 English language videos only' : '🇮🇳 Hindi language videos only'}
                  </div>
                </div>

                {previewTemplate.youtubeUrl && (
                  <a
                    href={previewTemplate.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      fontSize: '13px',
                      fontWeight: 700,
                      color: '#ffffff',
                      background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.95), rgba(220, 38, 38, 0.95))',
                      boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)',
                      textDecoration: 'none',
                      transition: 'all 0.2s ease',
                      width: '100%'
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.boxShadow = '0 6px 20px rgba(239, 68, 68, 0.5)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 4px 14px rgba(239, 68, 68, 0.35)';
                    }}
                  >
                    <YouTubeIcon size={18} />
                    <span>Watch Full Sample on YouTube</span>
                    <ExternalLink size={13} style={{ marginLeft: 'auto' }} />
                  </a>
                )}

                <div style={{ display: 'flex', gap: '10px', marginTop: '2px' }}>
                  {quotaStatus.maintenanceMode ? (
                    <button
                      type="button"
                      disabled
                      style={{
                        flex: 1, padding: '10px 16px', borderRadius: '10px', border: 'none',
                        color: '#94a3b8', background: 'var(--bg-input)', fontSize: '13px', fontWeight: 700, cursor: 'not-allowed',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                      }}
                    >
                      <AlertTriangle size={14} />
                      <span>Maintenance Active</span>
                    </button>
                  ) : quotaStatus.isLimitReached ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewTemplate(null);
                        audioEngine.playSfx('warning');
                        setShowLimitModal(true);
                      }}
                      style={{
                        flex: 1, padding: '10px 16px', borderRadius: '10px',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)',
                        fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                      }}
                    >
                      <Lock size={14} />
                      <span>Daily Limit Reached (<DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} fallback="Locked" />)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isGenerating || Boolean(launchingId)}
                      onClick={() => {
                        setPreviewTemplate(null);
                        handleLaunchTemplate(previewTemplate.id);
                      }}
                      className="btn-glow"
                      style={{
                        flex: 1, padding: '10px 16px', borderRadius: '10px', border: 'none',
                        color: '#ffffff', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                      }}
                    >
                      <Zap size={14} fill="#ffffff" />
                      <span>Launch Template · {getTemplateCreditCost(previewTemplate)} Cr</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ DAILY LIMIT DETAILS MODAL ═══ */}
      {showLimitModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(5, 8, 15, 0.86)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            width: '100%', maxWidth: '480px',
            background: 'var(--bg-card)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            borderRadius: '20px',
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7), 0 0 35px rgba(245, 158, 11, 0.15)',
            padding: '28px',
            display: 'flex', flexDirection: 'column', gap: '20px'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '44px', height: '44px', borderRadius: '12px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#f59e0b'
                }}>
                  <Lock size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Daily Generation Quota
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                    24-Hour Pipeline Allocation Policy
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLimitModal(false)}
                style={{
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-muted)', width: '32px', height: '32px', borderRadius: '50%',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Quota details text */}
            <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              Each creator can generate <strong style={{ color: 'var(--text-primary)' }}>{quotaStatus.dailyLimit} AI template video{quotaStatus.dailyLimit > 1 ? 's' : ''}</strong> per 24 hours. This rule preserves GPU rendering clusters, studio voice synthesis, and guarantees cinematic 1080p quality for all creators without server congestion.
            </p>

            {/* Countdown Display Box */}
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-medium)',
              borderRadius: '14px',
              padding: '16px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                {quotaStatus.isLimitReached ? 'Next Available Video Unlocks In' : 'Current 24h Quota Status'}
              </div>
              <div style={{
                fontFamily: 'monospace',
                fontSize: '28px',
                fontWeight: 800,
                color: quotaStatus.isLimitReached ? '#f59e0b' : '#10b981',
                letterSpacing: '0.05em',
                textShadow: quotaStatus.isLimitReached ? '0 0 16px rgba(245, 158, 11, 0.4)' : '0 0 16px rgba(16, 185, 129, 0.4)'
              }}>
                {quotaStatus.isLimitReached ? <DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} fallback="24h 00m 00s" /> : `${quotaStatus.remaining} / ${quotaStatus.dailyLimit} Available`}
              </div>
              {quotaStatus.nextResetTime && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '6px' }}>
                  Exact Reset Time: <strong>{new Date(quotaStatus.nextResetTime).toLocaleDateString([], { month: 'short', day: 'numeric' })} at {new Date(quotaStatus.nextResetTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
                </div>
              )}
            </div>

            {/* Info bullet points */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: 'var(--text-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={14} color="#10b981" />
                <span>All previously rendered videos remain permanently saved in your studio library.</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={14} color="#6366f1" />
                <span>Admin limits can be adjusted or reset anytime by platform administrators.</span>
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowLimitModal(false);
                  if (typeof onNavigate === 'function') onNavigate('dashboard');
                }}
                style={{
                  flex: 1, padding: '11px 16px', borderRadius: '10px',
                  background: 'var(--accent-primary, #ff4f00)', border: 'none',
                  color: '#ffffff', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <span>Open Studio Dashboard</span>
                <ExternalLink size={13} />
              </button>
              <button
                type="button"
                onClick={() => setShowLimitModal(false)}
                style={{
                  padding: '11px 18px', borderRadius: '10px',
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ ⚡ AUTONOMOUS MULTI-SCHEDULE VIDEO AUTOPILOT MODAL ═══ */}
      {showAutomateModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 99999,
          background: 'rgba(5, 8, 15, 0.88)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: isMobile ? '12px' : '24px'
        }}>
          <div style={{
            width: '100%', maxWidth: '680px', maxHeight: '90vh',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '20px',
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)',
            padding: isMobile ? '18px 16px' : '24px 24px',
            display: 'flex', flexDirection: 'column', gap: '16px',
            overflowY: 'auto'
          }}>
            {/* Multi-Automation Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '10px',
                  background: 'rgba(255, 79, 0, 0.1)',
                  border: '1px solid rgba(255, 79, 0, 0.25)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--accent-primary, #ff4f00)',
                  flexShrink: 0
                }}>
                  <Zap size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Scheduled Automations
                    </h2>
                    <span style={{
                      padding: '2px 8px', borderRadius: '99px',
                      background: automationPlanMeta.activeSlotsUsed >= (automationPlanMeta.maxActiveSlots || 1)
                        ? 'rgba(245, 158, 11, 0.15)'
                        : 'rgba(16, 185, 129, 0.15)',
                      color: automationPlanMeta.activeSlotsUsed >= (automationPlanMeta.maxActiveSlots || 1)
                        ? '#f59e0b'
                        : '#10b981',
                      fontSize: '10.5px', fontWeight: 700
                    }}>
                      {automationPlanMeta.activeSlotsUsed || 0}/{automationPlanMeta.maxActiveSlots || 1} Active
                    </span>
                  </div>
                  <p style={{ margin: '1px 0 0', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Run multiple independent AI templates daily at exact trigger times.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
                <button
                  type="button"
                  onClick={() => handleStartNewAutomation(automationConfig.templateId || 'world-mysteries')}
                  style={{
                    padding: '6px 11px', borderRadius: '9px',
                    background: 'rgba(255, 79, 0, 0.12)',
                    border: '1px solid rgba(255, 79, 0, 0.35)',
                    color: 'var(--accent-primary, #ff4f00)',
                    fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '5px'
                  }}
                >
                  <Plus size={13} />
                  <span>New Schedule</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAutomateModal(false)}
                  style={{
                    background: 'transparent', border: 'none',
                    color: 'var(--text-muted)', width: '28px', height: '28px', borderRadius: '8px',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Saved Automations Slot Switcher */}
            {(automationsList.length > 0 || activeAutomationId === '__new__') && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap',
                padding: '8px 10px', borderRadius: '12px',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)'
              }}>
                {automationsList.map(item => {
                  const itemId = String(item.id || item._id || '');
                  const currentId = String(automationConfig.id || automationConfig._id || activeAutomationId || '');
                  const isSel = activeAutomationId !== '__new__' && itemId && itemId === currentId;
                  const tplMeta = ACTIVE_TEMPLATES.find(t => t.id === item.templateId);
                  const slotCh = item.selectedChannelId ? channelsById.get(item.selectedChannelId) : null;
                  const slotChTitle = slotCh?.channelTitle || slotCh?.title || '';
                  const isAct = item.status === 'ACTIVE';
                  return (
                    <button
                      key={itemId || item.name}
                      type="button"
                      onClick={() => handleSelectAutomationSlot(item)}
                      style={{
                        padding: '5px 10px', borderRadius: '8px', cursor: 'pointer',
                        background: isSel ? 'rgba(255, 79, 0, 0.14)' : 'var(--bg-card)',
                        border: isSel ? '1.5px solid var(--accent-primary, #ff4f00)' : '1px solid var(--border-subtle)',
                        color: isSel ? 'var(--text-primary)' : 'var(--text-secondary)',
                        fontSize: '11px', fontWeight: isSel ? 700 : 500,
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        maxWidth: '330px'
                      }}
                    >
                      <span style={{
                        width: '7px', height: '7px', borderRadius: '50%', flexShrink: 0,
                        background: isAct ? '#10b981' : 'var(--text-muted)'
                      }} />
                      <span>{tplMeta?.emoji || '⚡'}</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '130px' }}>
                        {item.name || tplMeta?.title || 'Schedule'}
                      </span>
                      {slotChTitle && (
                        <span style={{
                          fontSize: '9.5px', fontWeight: 600, padding: '1px 6px', borderRadius: '99px',
                          background: 'rgba(16, 185, 129, 0.12)', color: '#10b981',
                          maxWidth: '115px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0
                        }}>
                          📺 {slotChTitle}
                        </span>
                      )}
                      <span style={{
                        fontSize: '10px', fontWeight: 700, padding: '1px 5px', borderRadius: '5px',
                        background: 'var(--bg-elevated)', color: 'var(--text-muted)', flexShrink: 0
                      }}>
                        {item.scheduleTime || '09:00'}
                      </span>
                      {item.quotaSync?.quotaBlocked && (
                        <span title={item.quotaSync.quotaBlockReason} style={{ fontSize: '10px', flexShrink: 0 }}>⏳</span>
                      )}
                    </button>
                  );
                })}
                {activeAutomationId === '__new__' && (
                  <span style={{
                    padding: '5px 10px', borderRadius: '8px',
                    background: 'rgba(255, 79, 0, 0.14)',
                    border: '1.5px dashed var(--accent-primary, #ff4f00)',
                    color: 'var(--accent-primary, #ff4f00)',
                    fontSize: '11px', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '5px'
                  }}>
                    <Plus size={11} />
                    <span>
                      New Draft ({automationConfig.scheduleTime || '09:00'})
                      {automationTargetChannel?.channelTitle ? ` · ${automationTargetChannel.channelTitle}` : ''}
                    </span>
                  </span>
                )}
              </div>
            )}

            {/* Status Toast Message */}
            {autoStatusMessage && (
              <div style={{
                padding: '8px 12px', borderRadius: '10px',
                background: autoStatusMessage.startsWith('❌') ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                border: `1px solid ${autoStatusMessage.startsWith('❌') ? 'rgba(239, 68, 68, 0.25)' : 'rgba(16, 185, 129, 0.25)'}`,
                color: autoStatusMessage.startsWith('❌') ? '#ef4444' : '#10b981',
                fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px'
              }}>
                <span>{autoStatusMessage.startsWith('❌') ? '⚠️' : '⚡'}</span>
                <span>{autoStatusMessage}</span>
              </div>
            )}

            {/* Daily Generation Quota Notice Banner */}
            {quotaStatus?.isLimitReached && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: '10px',
                padding: '9px 12px',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                fontSize: '11px', color: '#ef4444'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={13} />
                  <span>
                    <strong>24-Hour Daily Limit Enforced:</strong> {quotaStatus.usedToday || 1}/{quotaStatus.dailyLimit || 1} video generated.
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>
                    <DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} prefix="Reset in " fallback="24h" />
                  </span>
                  <button
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setShowLimitModal(true); }}
                    style={{
                      background: 'none', border: 'none', color: '#ef4444',
                      textDecoration: 'underline', cursor: 'pointer', fontSize: '10.5px', fontWeight: 600, padding: 0
                    }}
                  >
                    Details
                  </button>
                </div>
              </div>
            )}

            {/* Schedule Identity, Quick Status & Slot Actions */}
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '12px 14px',
              display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '210px' }}>
                  <input
                    type="text"
                    value={automationConfig.name || ''}
                    onChange={e => setAutomationConfig(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Schedule Name (e.g. Morning Shorts)"
                    style={{
                      flex: 1, minWidth: '140px',
                      padding: '6px 10px', borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '12.5px', fontWeight: 700, outline: 'none'
                    }}
                  />
                  <span style={{
                    padding: '3px 8px', borderRadius: '99px', flexShrink: 0,
                    background: automationConfig.status === 'ACTIVE' ? 'rgba(16,185,129,0.15)' : 'rgba(156,163,175,0.15)',
                    color: automationConfig.status === 'ACTIVE' ? '#10b981' : 'var(--text-muted)',
                    fontSize: '10.5px', fontWeight: 700
                  }}>
                    {automationConfig.status === 'ACTIVE' ? '● Active' : '⏸ Paused'}
                  </span>
                </div>

                {Boolean(automationConfig.id || automationConfig._id) && activeAutomationId !== '__new__' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleAutomation()}
                      disabled={savingAutomation || Boolean(deletingAutomationId)}
                      title={automationConfig.status === 'ACTIVE' ? 'Pause this schedule without deleting it' : 'Resume this schedule at its configured daily time'}
                      style={{
                        padding: '6px 11px', borderRadius: '8px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)',
                        fontSize: '11.5px', fontWeight: 600, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '4px'
                      }}
                    >
                      {automationConfig.status === 'ACTIVE' ? <Pause size={12} /> : <Play size={12} />}
                      <span>{automationConfig.status === 'ACTIVE' ? 'Pause' : 'Resume'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteAutomation(automationConfig.id || automationConfig._id)}
                      disabled={savingAutomation || deletingAutomationId === (automationConfig.id || automationConfig._id)}
                      title="Delete this schedule"
                      style={{
                        padding: '6px 10px', borderRadius: '8px',
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: '#ef4444',
                        fontSize: '11.5px', fontWeight: 600, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '4px'
                      }}
                    >
                      {deletingAutomationId === (automationConfig.id || automationConfig._id)
                        ? <Loader2 size={12} className="animate-spin" />
                        : <Trash2 size={12} />}
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>

              <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <span style={{ fontWeight: 700, color: automationConfig.status === 'ACTIVE' ? (automationConfig.quotaSync?.quotaBlocked ? '#f59e0b' : '#10b981') : 'var(--text-muted)' }}>
                      {automationConfig.status === 'ACTIVE' ? (() => {
                        const effIso = automationConfig.quotaSync?.effectiveNextRunAt || automationConfig.nextRunAt;
                        if (!effIso) return `Scheduled daily at ${automationConfig.scheduleTime || '09:00'}`;
                        const diffMs = Math.max(0, new Date(effIso).getTime() - Date.now());
                        const hrs = Math.floor(diffMs / 3600000);
                        const mins = Math.floor((diffMs % 3600000) / 60000);
                        let formattedClock = '';
                        try {
                          formattedClock = new Intl.DateTimeFormat('en-US', {
                            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                            timeZone: automationConfig.timezone || detectedBrowserTz
                          }).format(new Date(effIso));
                        } catch (_) {
                          formattedClock = automationConfig.scheduleTime || '09:00';
                        }
                        if (automationConfig.quotaSync?.quotaBlocked) {
                          return `⏳ Effective trigger: ${formattedClock} (in ${hrs}h ${mins}m · after quota reset)`;
                        }
                        return `Next trigger: ${formattedClock} (in ${hrs}h ${mins}m)`;
                      })() : `Paused · Configured for ${automationConfig.scheduleTime || '09:00'} (${automationConfig.timezone || detectedBrowserTz})`}
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
                    Day {automationConfig.completedDays || 0} {automationConfig.totalDays > 0 ? `of ${automationConfig.totalDays}` : '(Ongoing)'}
                  </span>
                </div>

                {automationConfig.status === 'ACTIVE' && automationConfig.quotaSync?.quotaBlocked && (
                  <div style={{
                    padding: '6px 9px', borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.1)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    color: '#f59e0b', fontSize: '10.5px', fontWeight: 600, lineHeight: 1.35
                  }}>
                    {automationConfig.quotaSync.quotaBlockReason} Your clock stays anchored to {automationConfig.scheduleTime || '09:00'} ({automationConfig.timezone || detectedBrowserTz}).
                  </div>
                )}

                {automationPlanMeta.activeSlotsQuotaConflict && (
                  <div style={{
                    padding: '6px 9px', borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                    color: '#fbbf24', fontSize: '10.5px', lineHeight: 1.35
                  }}>
                    ⚠️ You have <strong>{automationPlanMeta.activeSlotsUsed}</strong> active schedules sharing a <strong>{quotaStatus?.dailyLimit || 1}/{quotaStatus?.limitWindow === 'calendar' ? 'day (UTC)' : '24h'}</strong> daily quota — slots will rotate automatically as quota unlocks.
                  </div>
                )}
              </div>
            </div>

            {/* Destination YouTube Channel Selection (Independent Per Schedule) */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <YouTubeIcon size={14} /> Destination YouTube Channel
                  <span style={{
                    fontSize: '9.5px', fontWeight: 700, textTransform: 'none', letterSpacing: 0,
                    padding: '1px 6px', borderRadius: '99px',
                    background: 'rgba(16, 185, 129, 0.12)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.3)'
                  }}>
                    {automationTargetChannel?.channelTitle || automationTargetChannel?.title
                      ? `📺 This Schedule: ${automationTargetChannel.channelTitle || automationTargetChannel.title}`
                      : 'Independent per Schedule'}
                  </span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {automationTargetChannel?.channelId && selectedChannel?.channelId && automationTargetChannel.channelId !== selectedChannel.channelId && (
                    <button
                      type="button"
                      onClick={() => handleAutomateChannelChange('__inherit__')}
                      style={{
                        background: 'none', border: 'none', color: 'var(--text-secondary)',
                        fontSize: '11px', fontWeight: 600, cursor: 'pointer', padding: 0
                      }}
                    >
                      Use Default Channel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); openGoogleOAuthPopup('templates'); }}
                    style={{
                      background: 'none', border: 'none', color: 'var(--accent-primary, #ff4f00)',
                      fontSize: '11px', fontWeight: 600, cursor: 'pointer', padding: 0,
                      display: 'inline-flex', alignItems: 'center', gap: '4px'
                    }}
                  >
                    + Connect Channel
                  </button>
                </div>
              </div>

              {channels.length === 0 ? (
                <div style={{
                  background: 'var(--bg-elevated)', border: '1px dashed var(--border-medium)',
                  borderRadius: '12px', padding: '14px', textAlign: 'center',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px'
                }}>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                    No YouTube channel connected yet.
                  </div>
                  <button
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); openGoogleOAuthPopup('templates'); }}
                    style={{
                      padding: '7px 16px', borderRadius: '8px',
                      background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: '#ef4444', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                      display: 'inline-flex', alignItems: 'center', gap: '6px'
                    }}
                  >
                    <YouTubeIcon size={14} /> Connect YouTube Channel
                  </button>
                </div>
              ) : (
                <div style={{
                  display: 'flex', flexDirection: 'column', gap: '6px',
                  maxHeight: '190px', overflowY: channels.length > 3 ? 'auto' : 'visible'
                }}>
                  {channels.map((ch) => {
                    const isSelected = (automationConfig.selectedChannelId === ch.channelId) || (!automationConfig.selectedChannelId && ch.channelId === automationTargetChannel?.channelId);
                    const isExpired = ch.needsReconnect || ch.isTokenExpired || ch.tokens?.needsReconnect;
                    return (
                      <div
                        key={ch.channelId}
                        onClick={() => handleAutomateChannelChange(ch.channelId)}
                        style={{
                          padding: '9px 12px', borderRadius: '10px', cursor: 'pointer',
                          background: isSelected ? 'rgba(255, 79, 0, 0.08)' : 'var(--bg-elevated)',
                          border: isSelected ? '1.5px solid var(--accent-primary, #ff4f00)' : '1px solid var(--border-subtle)',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          {/* Radio Dot */}
                          <div style={{
                            width: '16px', height: '16px', borderRadius: '50%',
                            border: isSelected ? '5px solid var(--accent-primary, #ff4f00)' : '2px solid var(--border-medium)',
                            background: isSelected ? '#ffffff' : 'transparent',
                            flexShrink: 0, transition: 'all 0.15s ease'
                          }} />

                          {ch.avatarUrl ? (
                            <img
                              src={ch.avatarUrl}
                              alt={ch.channelTitle || ch.title || 'Channel'}
                              style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            />
                          ) : (
                            <div style={{
                              width: '30px', height: '30px', borderRadius: '50%',
                              background: 'rgba(239, 68, 68, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              <YouTubeIcon size={14} />
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{
                                fontSize: '12.5px', fontWeight: isSelected ? 700 : 600,
                                color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                              }}>
                                {ch.channelTitle || ch.title || 'YouTube Channel'}
                              </span>
                              {ch.isDefault && (
                                <span style={{
                                  fontSize: '9px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px',
                                  background: 'var(--bg-pill)', color: 'var(--text-muted)'
                                }}>
                                  Default
                                </span>
                              )}
                            </div>
                            {ch.customUrl && (
                              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                {ch.customUrl}
                              </div>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                          {isExpired ? (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); audioEngine.playSfx('shimmer'); openGoogleOAuthPopup('templates'); }}
                              style={{
                                padding: '3px 8px', borderRadius: '6px',
                                background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)',
                                color: '#ef4444', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer'
                              }}
                            >
                              Reconnect
                            </button>
                          ) : isSelected ? (
                            <span style={{ fontSize: '11px', color: 'var(--accent-primary, #ff4f00)', fontWeight: 800 }}>
                              ✓ Active Target
                            </span>
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
                              Select
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Template Selection */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                Template
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(130px, 1fr))', gap: '8px' }}>
                {[
                  { id: 'world-mysteries', emoji: '🛸', title: 'World Mysteries' },
                  { id: 'last-24-hours', emoji: '⏳', title: 'Last 24 Hours' },
                  { id: '3am-horror', emoji: '👻', title: '3-AM Horror' },
                  { id: 'time-travel-influencer', emoji: '⏳', title: 'Time Travel' },
                  { id: 'family-micro-drama', emoji: '🎭', title: 'Ghar Ki Kahani' },
                  { id: 'islamic-stories-hindi', emoji: '🕌', title: 'Islamic Stories' },
                  { id: 'islamic-stories-60s', emoji: '🕌', title: 'Islamic Stories 60s' },
                  { id: 'islamic-stories-60s-cinema', emoji: '🎬', title: 'Islamic 60s Cinema' },
                  { id: 'what-actually-happens', emoji: '🔬', title: 'What Actually Happens' },
                  { id: 'could-you-survive', emoji: '🧭', title: 'Could You Survive?' },
                  { id: 'kannada-survival-science', emoji: '🛡️', title: 'Kannada Survival & Science' },
                  { id: 'kannada-epic-mythology', emoji: '🔱', title: 'Kannada Epic Mythology & Puranas' }
                ].map(t => {
                  const isSelected = automationConfig.templateId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setAutomationConfig(prev => {
                          if (prev.templateId === t.id) return prev;
                          const nextEff = getTplEffective(t.id);
                          const nextV = resolveVoiceMeta(nextEff);
                          const nextChan = getEffectiveChannelForTemplate(t.id);
                          const isNoM = nextEff.uploadMode === 'remix_ready' || nextEff.musicId === 'none';
                          const keepChosenChannel = (activeAutomationIdRef.current !== '__new__' && Boolean(prev.selectedChannelId))
                            || (draftChannelTouchedRef.current && Boolean(prev.selectedChannelId));
                          const slotIdx = Math.max(1, (automationsListRef.current?.length || 0) + 1);
                          const isAutoDefaultName = activeAutomationIdRef.current === '__new__'
                            && (!prev.name || ACTIVE_TEMPLATES.some(at => prev.name === at.title || prev.name.startsWith(`${at.title} #`)));
                          return {
                            ...prev,
                            ...(isAutoDefaultName ? { name: (automationsListRef.current?.length || 0) > 0 ? `${t.title} #${slotIdx}` : t.title } : {}),
                            templateId: t.id,
                            voiceId: nextEff.voiceId || 'adam',
                            elevenLabsVoiceId: nextV.activeVoiceObj?.elevenLabsId || nextEff.elevenLabsVoiceId || '',
                            voiceName: nextV.activeVoiceDisplayName || '',
                            voiceModel: nextEff.effectiveVoiceModel || nextEff.voiceModel || DEFAULT_VOICE_MODEL,
                            enableAudioTags: nextEff.enableAudioTags !== false,
                            voiceSpeed: nextEff.voiceSpeed ?? 1.20,
                            subtitleSettings: nextEff.subtitleSettings || null,
                            subtitleStyle: nextEff.subtitleSettings?.presetId || 'mrbeast-viral',
                            musicId: isNoM ? 'none' : (nextEff.musicId || 'none'),
                            musicTrackUrl: isNoM ? '' : (nextEff.musicTrackUrl || ''),
                            musicVolume: isNoM ? 0 : (nextEff.musicVolume ?? 0.08),
                            uploadMode: nextEff.uploadMode || 'standard',
                            privacyStatus: nextEff.privacyStatus || 'public',
                            selectedChannelId: keepChosenChannel ? prev.selectedChannelId : (nextChan.channelId || prev.selectedChannelId || selectedChannel?.channelId || '')
                          };
                        });
                      }}
                      style={{
                        padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                        background: isSelected ? (t.id === 'islamic-stories-hindi' ? 'rgba(5, 150, 105, 0.12)' : (t.id === 'islamic-stories-60s' ? 'rgba(13, 148, 136, 0.12)' : (t.id === 'islamic-stories-60s-cinema' ? 'rgba(217, 119, 6, 0.14)' : (t.id === 'what-actually-happens' ? 'rgba(6, 182, 212, 0.12)' : (t.id === 'could-you-survive' ? 'rgba(249, 115, 22, 0.12)' : (t.id === 'kannada-survival-science' ? 'rgba(16, 185, 129, 0.12)' : (t.id === 'kannada-epic-mythology' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 79, 0, 0.08)'))))))) : 'var(--bg-elevated)',
                        border: isSelected ? (t.id === 'islamic-stories-hindi' ? '1.5px solid #059669' : (t.id === 'islamic-stories-60s' ? '1.5px solid #0d9488' : (t.id === 'islamic-stories-60s-cinema' ? '1.5px solid #d97706' : (t.id === 'what-actually-happens' ? '1.5px solid #06b6d4' : (t.id === 'could-you-survive' ? '1.5px solid #f97316' : (t.id === 'kannada-survival-science' ? '1.5px solid #10b981' : (t.id === 'kannada-epic-mythology' ? '1.5px solid #f59e0b' : '1.5px solid var(--accent-primary, #ff4f00)'))))))) : '1px solid var(--border-subtle)',
                        color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                        textAlign: 'left', display: 'flex', alignItems: 'center', gap: '8px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{ fontSize: '18px' }}>{t.emoji}</span>
                      <span style={{ fontSize: '12px', fontWeight: isSelected ? 700 : 500 }}>{t.title}</span>
                    </button>
                  );
                })}
              </div>

              {/* Template Specs & Info Summary */}
              {selectedAutomationTpl && (
                <div style={{
                  marginTop: '8px', padding: '9px 12px', borderRadius: '10px',
                  background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)',
                  display: 'flex', flexDirection: 'column', gap: '6px'
                }}>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {selectedAutomationTpl.desc}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', padding: '2px 7px', borderRadius: '5px' }}>
                      🧠 {selectedAutomationTpl.aiBrain}
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', padding: '2px 7px', borderRadius: '5px' }}>
                      📱 {selectedAutomationTpl.specs}
                    </span>
                    <span style={{
                      fontSize: '10px', fontWeight: 600,
                      color: selectedAutomationTpl.id === 'kannada-epic-mythology' ? '#f59e0b' : (selectedAutomationTpl.id === 'kannada-survival-science' ? '#10b981' : (selectedAutomationTpl.id === 'could-you-survive' ? '#f97316' : (selectedAutomationTpl.id === 'what-actually-happens' ? '#06b6d4' : '#f59e0b'))),
                      background: selectedAutomationTpl.id === 'kannada-epic-mythology' ? 'rgba(245, 158, 11, 0.12)' : (selectedAutomationTpl.id === 'kannada-survival-science' ? 'rgba(16, 185, 129, 0.12)' : (selectedAutomationTpl.id === 'could-you-survive' ? 'rgba(249, 115, 22, 0.12)' : (selectedAutomationTpl.id === 'what-actually-happens' ? 'rgba(6, 182, 212, 0.12)' : 'rgba(245, 158, 11, 0.1)'))),
                      border: selectedAutomationTpl.id === 'kannada-epic-mythology' ? '1px solid rgba(245, 158, 11, 0.3)' : (selectedAutomationTpl.id === 'kannada-survival-science' ? '1px solid rgba(16, 185, 129, 0.3)' : (selectedAutomationTpl.id === 'could-you-survive' ? '1px solid rgba(249, 115, 22, 0.3)' : (selectedAutomationTpl.id === 'what-actually-happens' ? '1px solid rgba(6, 182, 212, 0.3)' : '1px solid rgba(245, 158, 11, 0.25)'))),
                      padding: '2px 7px', borderRadius: '5px'
                    }}>
                      {(selectedAutomationTpl.id === 'kannada-survival-science' || selectedAutomationTpl.id === 'kannada-epic-mythology') ? '🇮🇳 ಕನ್ನಡ Only' : ((selectedAutomationTpl.id === 'what-actually-happens' || selectedAutomationTpl.id === 'could-you-survive') ? '🇺🇸 English Only' : '🇮🇳 Hindi Only')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Template Specific Customization & Topic Section */}
            {(automationConfig.templateId === 'what-actually-happens' || automationConfig.templateId === 'could-you-survive' || automationConfig.templateId === 'kannada-survival-science' || automationConfig.templateId === 'kannada-epic-mythology') ? (() => {
              const isCysAuto = automationConfig.templateId === 'could-you-survive';
              const isKssAuto = automationConfig.templateId === 'kannada-survival-science';
              const isKemAuto = automationConfig.templateId === 'kannada-epic-mythology';
              const autoCfg = isKemAuto ? {
                accent: '#f59e0b',
                bg: 'rgba(245, 158, 11, 0.04)',
                border: 'rgba(245, 158, 11, 0.25)',
                pillBg: 'rgba(245, 158, 11, 0.12)',
                pillBorder: 'rgba(245, 158, 11, 0.3)',
                selBg: 'rgba(245, 158, 11, 0.15)',
                emoji: '🔱',
                langPill: 'ಕನ್ನಡ',
                heading: 'Kannada Epic Mythology & Puranas Autopilot Customizations',
                modeLabel: 'Kannada Mythology Mode (Random or Custom)',
                randomSub: 'Anti-Repeat Purana Library',
                customSub: 'Any Purana / Temple Legend',
                topicLabel: '✍️ Custom Topic (ಕನ್ನಡ or English → Pure ಕನ್ನಡ Output)',
                placeholder: 'e.g., "ಕರ್ಣನ ಕವಚ ಕುಂಡಲದ ರಹಸ್ಯ", "ಬರ್ಬರೀಕನ ಮೂರು ಬಾಣಗಳ ಶಕ್ತಿ", "ಗೋಕರ್ಣದ ಆತ್ಮಲಿಂಗದ ಕಥೆ"',
                modeKey: 'kannadaEpicMythologyStoryMode',
                topicKey: 'kannadaEpicMythologyCustomTopic'
              } : isKssAuto ? {
                accent: '#10b981',
                bg: 'rgba(16, 185, 129, 0.04)',
                border: 'rgba(16, 185, 129, 0.25)',
                pillBg: 'rgba(16, 185, 129, 0.12)',
                pillBorder: 'rgba(16, 185, 129, 0.3)',
                selBg: 'rgba(16, 185, 129, 0.15)',
                emoji: '🛡️',
                langPill: 'ಕನ್ನಡ',
                heading: 'Kannada Survival & Science Autopilot Customizations',
                modeLabel: 'Kannada Simulation Mode (Random or Custom)',
                randomSub: 'Anti-Repeat Kannada Library',
                customSub: 'Any Survival / Science Topic',
                topicLabel: '✍️ Custom Topic (ಕನ್ನಡ or English → Pure ಕನ್ನಡ Output)',
                placeholder: 'e.g., "ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ಏನು ಮಾಡಬೇಕು?" or "What happens if an elevator cable snaps?"',
                modeKey: 'kannadaSurvivalStoryMode',
                topicKey: 'kannadaSurvivalCustomTopic'
              } : isCysAuto ? {
                accent: '#f97316',
                bg: 'rgba(249, 115, 22, 0.04)',
                border: 'rgba(249, 115, 22, 0.25)',
                pillBg: 'rgba(249, 115, 22, 0.12)',
                pillBorder: 'rgba(249, 115, 22, 0.3)',
                selBg: 'rgba(249, 115, 22, 0.15)',
                emoji: '🧭',
                heading: 'Could You Survive? Autopilot Customizations',
                modeLabel: 'Survival Scenario Mode (Random or Custom)',
                randomSub: '30 Verified Scenarios',
                customSub: 'Custom Survival Scenario',
                topicLabel: '✍️ Custom Survival Scenario (English)',
                placeholder: 'e.g., Trapped in a sinking car underwater or caught in an ocean rip current',
                modeKey: 'couldYouSurviveStoryMode',
                topicKey: 'couldYouSurviveCustomTopic'
              } : {
                accent: '#06b6d4',
                bg: 'rgba(6, 182, 212, 0.04)',
                border: 'rgba(6, 182, 212, 0.25)',
                pillBg: 'rgba(6, 182, 212, 0.12)',
                pillBorder: 'rgba(6, 182, 212, 0.3)',
                selBg: 'rgba(6, 182, 212, 0.15)',
                emoji: '🔬',
                heading: 'What Actually Happens Autopilot Customizations',
                modeLabel: 'Simulation Mode (Random or Custom)',
                randomSub: 'Anti-Repeat Physics Library',
                customSub: 'Your Own Simulation Idea',
                topicLabel: '✍️ Custom Simulation Topic (English)',
                placeholder: "Enter custom 'What Actually Happens' topic in English...",
                modeKey: 'whatActuallyHappensStoryMode',
                topicKey: 'whatActuallyHappensCustomTopic'
              };
              const curAutoMode = automationConfig[autoCfg.modeKey] || 'random';
              const curAutoTopic = automationConfig[autoCfg.topicKey] || '';
              return (
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: autoCfg.bg, border: `1px solid ${autoCfg.border}`,
                display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: autoCfg.accent, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>{autoCfg.emoji}</span> {autoCfg.heading}
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: autoCfg.accent, background: autoCfg.pillBg, padding: '2px 8px', borderRadius: '99px', border: `1px solid ${autoCfg.pillBorder}` }}>
                    45s · 4 Scenes · {autoCfg.langPill || 'English'}
                  </span>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                    <span>{autoCfg.emoji}</span> {autoCfg.modeLabel}
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '6px' }}>
                    {[
                      { id: 'random', label: '🎲 Random Library', sub: autoCfg.randomSub },
                      { id: 'custom', label: '✍️ Custom Topic', sub: autoCfg.customSub }
                    ].map(m => {
                      const isModeSel = curAutoMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({ ...prev, [autoCfg.modeKey]: m.id }));
                          }}
                          style={{
                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: isModeSel ? autoCfg.selBg : 'var(--bg-elevated)',
                            border: isModeSel ? `1.5px solid ${autoCfg.accent}` : '1px solid var(--border-subtle)',
                            color: isModeSel ? autoCfg.accent : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isModeSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                            transition: 'all 0.15s ease', textAlign: 'center'
                          }}
                        >
                          <span>{m.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {curAutoMode === 'custom' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        {autoCfg.topicLabel}
                      </label>
                      <span style={{ fontSize: '10px', color: curAutoTopic.length > 1400 ? '#ef4444' : 'var(--text-muted)' }}>
                        {curAutoTopic.length}/1500
                      </span>
                    </div>
                    <textarea
                      value={curAutoTopic}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, [autoCfg.topicKey]: e.target.value.slice(0, 1500) }))}
                      maxLength={1500}
                      rows={3}
                      placeholder={autoCfg.placeholder}
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                        border: curAutoTopic.trim() ? `1.5px solid ${autoCfg.accent}` : '1px solid var(--border-medium)',
                        background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12px', outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                      }}
                    />
                  </div>
                )}
              </div>
              );
            })() : automationConfig.templateId === 'islamic-stories-60s-cinema' ? (
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: 'rgba(217, 119, 6, 0.05)', border: '1px solid rgba(217, 119, 6, 0.3)',
                display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🎬</span> Film-Grade Cinema Autopilot Customizations
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#fbbf24', background: 'rgba(217, 119, 6, 0.12)', padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(217, 119, 6, 0.3)' }}>
                    60s · Whisper + Character Lock
                  </span>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                    <span>🎬</span> Cinema Story Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'random', label: '🎲 Random Library', sub: 'Anti-Repeat 60s Library' },
                      { id: 'series', label: '📖 Multi-Part Series', sub: islamic60sSeriesList.length > 0 ? `${islamic60sSeriesList.length} 60s Series` : 'From 60s Series Sheet' },
                      { id: 'custom', label: '✍️ Custom Topic', sub: 'Your Own Story Idea' }
                    ].map(m => {
                      const isModeSel = (automationConfig.islamic60sCinemaStoryMode || 'random') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({
                              ...prev,
                              islamic60sCinemaStoryMode: m.id,
                              islamic60sCinemaSeriesId: m.id === 'series'
                                ? (prev.islamic60sCinemaSeriesId || islamic60sSeriesList[0]?.seriesId || '')
                                : prev.islamic60sCinemaSeriesId
                            }));
                          }}
                          style={{
                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: isModeSel ? 'rgba(217, 119, 6, 0.16)' : 'var(--bg-elevated)',
                            border: isModeSel ? '1.5px solid #d97706' : '1px solid var(--border-subtle)',
                            color: isModeSel ? '#f59e0b' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isModeSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                            transition: 'all 0.15s ease', textAlign: 'center'
                          }}
                        >
                          <span>{m.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {automationConfig.islamic60sCinemaStoryMode === 'series' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        📖 60s Multi-Part Series
                      </label>
                      <button
                        type="button"
                        onClick={() => fetchIslamic60sMeta(true)}
                        disabled={islamic60sMetaLoading}
                        style={{ background: 'transparent', border: 'none', color: '#f59e0b', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                      >
                        {islamic60sMetaLoading ? 'Refreshing...' : '↻ Refresh'}
                      </button>
                    </div>
                    {islamic60sSeriesList.length === 0 ? (
                      <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px dashed rgba(217, 119, 6, 0.4)', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        No 60s series found yet. Click Refresh once series are added.
                      </div>
                    ) : (
                      <select
                        value={automationConfig.islamic60sCinemaSeriesId || islamic60sSeriesList[0]?.seriesId || ''}
                        onChange={e => setAutomationConfig(prev => ({ ...prev, islamic60sCinemaSeriesId: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-medium)', fontSize: '12px', outline: 'none' }}
                      >
                        {islamic60sSeriesList.map(s => (
                          <option key={s.seriesId} value={s.seriesId}>
                            {s.title} ({s.readyParts ?? s.totalParts ?? 0}/{s.totalParts ?? '?'} Parts Ready)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {automationConfig.islamic60sCinemaStoryMode === 'custom' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        ✍️ Custom Cinema Episode Topic
                      </label>
                      <span style={{ fontSize: '10px', color: (automationConfig.islamic60sCinemaCustomTopic || '').length > 1400 ? '#ef4444' : 'var(--text-muted)' }}>
                        {(automationConfig.islamic60sCinemaCustomTopic || '').length}/1500
                      </span>
                    </div>
                    <textarea
                      value={automationConfig.islamic60sCinemaCustomTopic || ''}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, islamic60sCinemaCustomTopic: e.target.value.slice(0, 1500) }))}
                      maxLength={1500}
                      rows={3}
                      placeholder="Enter custom story idea for Film-Grade Cinema..."
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                        border: (automationConfig.islamic60sCinemaCustomTopic || '').trim() ? '1.5px solid #d97706' : '1px solid var(--border-medium)',
                        background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12px', outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                      }}
                    />
                  </div>
                )}

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                    🖼️ Custom Character Photo (Optional URL)
                  </label>
                  <input
                    type="text"
                    value={automationConfig.islamic60sCinemaCharImageUrl || ''}
                    onChange={e => setAutomationConfig(prev => ({ ...prev, islamic60sCinemaCharImageUrl: e.target.value }))}
                    placeholder="https://example.com/character.jpg (optional)"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-medium)', fontSize: '12px', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
            ) : automationConfig.templateId === 'islamic-stories-60s' ? (
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: 'rgba(13, 148, 136, 0.04)', border: '1px solid rgba(13, 148, 136, 0.25)',
                display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#14b8a6', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🕌</span> Islamic Stories 60s Autopilot Customizations
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#14b8a6', background: 'rgba(13, 148, 136, 0.12)', padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(13, 148, 136, 0.3)' }}>
                    60s · 4 Scenes · 1080p
                  </span>
                </div>

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                    <span>🕌</span> 60s Story Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'random', label: '🎲 Random Library', sub: 'Anti-Repeat 60s Library' },
                      { id: 'series', label: '📖 Multi-Part Series', sub: islamic60sSeriesList.length > 0 ? `${islamic60sSeriesList.length} 60s Series` : 'From 60s Series Sheet' },
                      { id: 'custom', label: '✍️ Custom Topic', sub: 'Your Own Story Idea' }
                    ].map(m => {
                      const isModeSel = (automationConfig.islamic60sStoryMode || 'random') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({
                              ...prev,
                              islamic60sStoryMode: m.id,
                              islamic60sSeriesId: m.id === 'series'
                                ? (prev.islamic60sSeriesId || islamic60sSeriesList[0]?.seriesId || '')
                                : prev.islamic60sSeriesId
                            }));
                          }}
                          style={{
                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: isModeSel ? 'rgba(13, 148, 136, 0.15)' : 'var(--bg-elevated)',
                            border: isModeSel ? '1.5px solid #0d9488' : '1px solid var(--border-subtle)',
                            color: isModeSel ? '#14b8a6' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isModeSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                            transition: 'all 0.15s ease', textAlign: 'center'
                          }}
                        >
                          <span>{m.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {automationConfig.islamic60sStoryMode === 'series' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        📖 60s Multi-Part Series
                      </label>
                      <button
                        type="button"
                        onClick={() => fetchIslamic60sMeta(true)}
                        disabled={islamic60sMetaLoading}
                        style={{
                          background: 'transparent', border: 'none', color: '#14b8a6',
                          fontSize: '10.5px', fontWeight: 700, cursor: 'pointer', padding: 0
                        }}
                      >
                        {islamic60sMetaLoading ? 'Refreshing...' : '↻ Refresh'}
                      </button>
                    </div>
                    {islamic60sSeriesList.length === 0 ? (
                      <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px dashed rgba(13, 148, 136, 0.4)', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        No 60s series found in the 60s Series tab yet. Click Refresh once series are added.
                      </div>
                    ) : (
                      <select
                        value={automationConfig.islamic60sSeriesId || islamic60sSeriesList[0]?.seriesId || ''}
                        onChange={e => setAutomationConfig(prev => ({ ...prev, islamic60sSeriesId: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-medium)', fontSize: '12px', outline: 'none' }}
                      >
                        {islamic60sSeriesList.map(s => (
                          <option key={s.seriesId} value={s.seriesId}>
                            {s.title} ({s.readyParts ?? s.totalParts ?? 0}/{s.totalParts ?? '?'} Parts Ready)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {automationConfig.islamic60sStoryMode === 'custom' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        ✍️ Custom 60s Episode Topic
                      </label>
                      <span style={{ fontSize: '10px', color: (automationConfig.islamic60sCustomTopic || '').length > 1400 ? '#ef4444' : 'var(--text-muted)' }}>
                        {(automationConfig.islamic60sCustomTopic || '').length}/1500
                      </span>
                    </div>
                    <textarea
                      value={automationConfig.islamic60sCustomTopic || ''}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, islamic60sCustomTopic: e.target.value.slice(0, 1500) }))}
                      maxLength={1500}
                      rows={3}
                      placeholder="Enter custom 60s Islamic story idea..."
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                        border: (automationConfig.islamic60sCustomTopic || '').trim() ? '1.5px solid #0d9488' : '1px solid var(--border-medium)',
                        background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12px', outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                      }}
                    />
                  </div>
                )}

                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                    🖼️ Custom Character Photo (Optional URL)
                  </label>
                  <input
                    type="text"
                    value={automationConfig.islamic60sCharImageUrl || ''}
                    onChange={e => setAutomationConfig(prev => ({ ...prev, islamic60sCharImageUrl: e.target.value }))}
                    placeholder="https://example.com/character.jpg (optional)"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', color: 'var(--text-primary)', border: '1px solid var(--border-medium)', fontSize: '12px', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
            ) : automationConfig.templateId === 'islamic-stories-hindi' ? (
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: 'rgba(5, 150, 105, 0.04)', border: '1px solid rgba(5, 150, 105, 0.25)',
                display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🕌</span> Islamic Stories Autopilot Customizations
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#059669', background: 'rgba(5, 150, 105, 0.12)', padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(5, 150, 105, 0.3)' }}>
                    Verified Hadith & Quran
                  </span>
                </div>

                {/* 1. STORY MODE SELECTION */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                    <span>🕌</span> Story Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'random', label: '🎲 Random Library', sub: '100 Curated Stories' },
                      { id: 'season', label: '🌙 Festive Season', sub: 'Ramadan, Eid, Hajj...' },
                      { id: 'series', label: '📖 Multi-Part Series', sub: '20-Part Epic Arcs' },
                      { id: 'custom', label: '✍️ Custom Topic', sub: 'Your Own Episode Idea' }
                    ].map(m => {
                      const isModeSel = (automationConfig.islamicStoryMode || 'random') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({ ...prev, islamicStoryMode: m.id }));
                          }}
                          style={{
                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: isModeSel ? 'rgba(5, 150, 105, 0.15)' : 'var(--bg-elevated)',
                            border: isModeSel ? '1.5px solid #059669' : '1px solid var(--border-subtle)',
                            color: isModeSel ? '#059669' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isModeSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                            transition: 'all 0.15s ease', textAlign: 'center'
                          }}
                        >
                          <span>{m.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. MODE SPECIFIC CONTROLS */}
                {automationConfig.islamicStoryMode === 'season' && (
                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                      🌙 Select Festive Season
                    </label>
                    <select
                      value={automationConfig.islamicSeasonTag || 'ramadan'}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, islamicSeasonTag: e.target.value }))}
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                        background: 'var(--bg-input)', color: 'var(--text-primary)',
                        border: '1px solid var(--border-medium)', fontSize: '12px',
                        outline: 'none'
                      }}
                    >
                      <option value="ramadan">🌙 Ramadan (रमाज़ानुल मुबारक)</option>
                      <option value="eid_ul_fitr">🎉 Eid-ul-Fitr (ईद-उल-फ़ित्र)</option>
                      <option value="bakrid">🐑 Eid-ul-Adha / Bakrid (ईद-उल-अज़हा)</option>
                      <option value="hajj">🕋 Hajj & Makkah (हज-ए-बैतुल्लाह)</option>
                      <option value="laylatul_qadr">✨ Laylat-ul-Qadr (शब-ए-क़द्र)</option>
                      <option value="eid_milad">🌹 Eid Milad-un-Nabi (ईद मिलादुन्नबी)</option>
                      <option value="shab_e_barat">🤲 Shab-e-Barat (शब-ए-बरात)</option>
                      <option value="muharram">🚩 Muharram & Ashura (मुहर्रम व आशूरा)</option>
                    </select>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      ✨ Every 24h run will autonomously generate a fresh festive story tailored to this Islamic season!
                    </span>
                  </div>
                )}

                {automationConfig.islamicStoryMode === 'series' && (
                  <div>
                    <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                      📖 Select 20-Part Epic Series
                    </label>
                    <select
                      value={automationConfig.islamicSeriesId || 'ISL-SER-001'}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, islamicSeriesId: e.target.value }))}
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                        background: 'var(--bg-input)', color: 'var(--text-primary)',
                        border: '1px solid var(--border-medium)', fontSize: '12px',
                        outline: 'none'
                      }}
                    >
                      <option value="ISL-SER-001">👑 Hazrat Yusuf AS (20 Parts) - हज़रत यूसुफ़ अलैहिस्सलाम</option>
                      <option value="ISL-SER-002">🌊 Hazrat Musa AS (20 Parts) - हज़रत मूसा अलैहिस्सलाम</option>
                      <option value="ISL-SER-003">🔥 Hazrat Ibrahim AS (20 Parts) - हज़रत इब्राहीम अलैहिस्सलाम</option>
                      <option value="ISL-SER-004">🌹 Khwaja Gharib Nawaz (20 Parts) - ख़्वाजा मुईनुद्दीन चिश्ती</option>
                      <option value="ISL-SER-005">🚩 Waqia-e-Karbala (20 Parts) - वाक़िया-ए-कर्बला</option>
                    </select>
                    <span style={{ fontSize: '10px', color: '#059669', marginTop: '4px', display: 'block', fontWeight: 600 }}>
                      ⚡ BangAI automatically tracks your account progress and generates each sequential episode on autopilot!
                    </span>
                  </div>
                )}

                {automationConfig.islamicStoryMode === 'custom' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        ✍️ Custom Islamic Episode Topic
                      </label>
                      <span style={{ fontSize: '10px', color: (automationConfig.islamicCustomTopic || '').length > 1400 ? '#ef4444' : 'var(--text-muted)', fontWeight: (automationConfig.islamicCustomTopic || '').length > 1400 ? 700 : 400 }}>
                        {(automationConfig.islamicCustomTopic || '').length}/1500
                      </span>
                    </div>
                    <textarea
                      value={automationConfig.islamicCustomTopic || ''}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, islamicCustomTopic: e.target.value.slice(0, 1500) }))}
                      maxLength={1500}
                      rows={4}
                      placeholder="e.g. हज़रत यूनुस अलैहिस्सलाम और मछली के पेट में दुआ, या कोई मुक़द्दस वाक़िया..."
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: '8px',
                        border: (automationConfig.islamicCustomTopic || '').trim() ? '1.5px solid #059669' : '1px solid var(--border-medium)',
                        background: 'var(--bg-input)', color: 'var(--text-primary)',
                        fontSize: '12px', outline: 'none', resize: 'vertical',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                )}

                {(!automationConfig.islamicStoryMode || automationConfig.islamicStoryMode === 'random') && (
                  <div style={{
                    padding: '8px 10px', borderRadius: '8px',
                    background: 'rgba(5, 150, 105, 0.08)', border: '1px solid rgba(5, 150, 105, 0.2)',
                    fontSize: '11px', color: '#059669', lineHeight: 1.4
                  }}>
                    🎲 <strong>Curated 100-Story Library:</strong> The 24h engine will automatically select a fresh, unrepeated verified Islamic story from your library on each daily autopilot cycle.
                  </div>
                )}

                {/* Optional Custom Character Photo */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px', textTransform: 'uppercase' }}>
                    <span>🖼️</span> Custom Character Photo (Optional)
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={automationConfig.islamicCharImageUrl || ''}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, islamicCharImageUrl: e.target.value }))}
                      placeholder="https://i.ibb.co/...jpg (optional direct image URL)"
                      style={{
                        flex: 1, padding: '8px 10px', borderRadius: '8px',
                        background: 'var(--bg-input)', color: 'var(--text-primary)',
                        border: (automationConfig.islamicCharImageUrl || '').trim() ? '1.5px solid #059669' : '1px solid var(--border-medium)',
                        fontSize: '12px', outline: 'none'
                      }}
                    />
                    {(automationConfig.islamicCharImageUrl || '').trim() && (
                      <div style={{ width: '32px', height: '32px', borderRadius: '6px', overflow: 'hidden', border: '1.5px solid #059669', flexShrink: 0 }}>
                        <img
                          src={automationConfig.islamicCharImageUrl.trim()}
                          alt="Preview"
                          onError={e => { e.currentTarget.style.display = 'none'; }}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '3px', display: 'block' }}>
                    ✨ If left blank, character outfit & luminous sacred face rule are automatically resolved from the master 110-character library.
                  </span>
                </div>

                <div style={{
                  padding: '6px 10px', borderRadius: '6px',
                  background: 'rgba(5, 150, 105, 0.08)', border: '1px solid rgba(5, 150, 105, 0.2)',
                  fontSize: '10.5px', color: '#059669', display: 'flex', alignItems: 'center', gap: '6px'
                }}>
                  <span>✨</span>
                  <span>100% Devanagari Hindi narration, authentic Quran & Sahih Hadith sources, and luminous white-light rule for sacred figures.</span>
                </div>
              </div>
            ) : automationConfig.templateId === 'time-travel-influencer' ? (
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: 'rgba(16, 185, 129, 0.04)', border: '1px solid rgba(16, 185, 129, 0.25)',
                display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>⏳</span> Time Travel Influencer Autopilot Customizations
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#10b981', background: 'rgba(16, 185, 129, 0.12)', padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                    Native Voice · Lip-Sync
                  </span>
                </div>

                {/* 1. STORY MODE */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                    <span>⏳</span> Story Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {[
                      { id: 'library', label: '🎲 Library Era', sub: 'Fresh Viral Era Every 24h' },
                      { id: 'custom', label: '✍️ Custom Era Idea', sub: 'Your Own Travel Prompt' }
                    ].map(m => {
                      const isModeSel = (automationConfig.timeTravelStoryMode || 'library') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({ ...prev, timeTravelStoryMode: m.id }));
                          }}
                          style={{
                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: isModeSel ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-elevated)',
                            border: isModeSel ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                            color: isModeSel ? '#10b981' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isModeSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                            transition: 'all 0.15s ease', textAlign: 'center'
                          }}
                        >
                          <span>{m.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                        </button>
                      );
                    })}
                  </div>

                  {automationConfig.timeTravelStoryMode === 'custom' ? (
                    <div style={{ marginTop: '8px' }}>
                      <input
                        type="text"
                        value={automationConfig.timeTravelTopic || ''}
                        onChange={e => setAutomationConfig(prev => ({ ...prev, timeTravelTopic: e.target.value }))}
                        placeholder="e.g. Stepping out of a mall elevator into dinosaur era, or saving Emperor Akbar from a tiger"
                        style={{
                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                          border: (automationConfig.timeTravelTopic || '').trim() ? '1.5px solid #10b981' : '1px solid var(--border-medium)',
                          background: 'var(--bg-input)', color: 'var(--text-primary)',
                          fontSize: '12px', outline: 'none', boxSizing: 'border-box'
                        }}
                      />
                    </div>
                  ) : (
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      💡 Autonomously travels to a completely fresh, unrepeated viral historical era or future timeline every 24h.
                    </span>
                  )}
                </div>

                {/* 2. SERIES MODE */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                    🎬 Series Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {[
                      { id: 'new', label: '✨ Standalone Stories', sub: 'Fresh Adventure Each Run' },
                      { id: 'continue', label: '⏳ Continuous Series', sub: 'Linked Multi-Episode Arc' }
                    ].map(s => {
                      const isSel = (automationConfig.timeTravelSeriesMode || 'new') === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setAutomationConfig(prev => ({ ...prev, timeTravelSeriesMode: s.id }))}
                          style={{
                            padding: '6px 8px', borderRadius: '8px', cursor: 'pointer',
                            background: isSel ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-elevated)',
                            border: isSel ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                            color: isSel ? '#10b981' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px'
                          }}
                        >
                          <span>{s.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{s.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. CHARACTER CASTING & PHOTO */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px', textTransform: 'uppercase' }}>
                    <span>👤</span> Character Reference Photo (Optional)
                  </label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={automationConfig.timeTravelCharImageUrl || ''}
                      onChange={e => setAutomationConfig(prev => ({ ...prev, timeTravelCharImageUrl: e.target.value }))}
                      placeholder="https://i.ibb.co/...jpg (optional direct image URL)"
                      style={{
                        flex: 1, padding: '8px 10px', borderRadius: '8px',
                        background: 'var(--bg-input)', color: 'var(--text-primary)',
                        border: (automationConfig.timeTravelCharImageUrl || '').trim() ? '1.5px solid #10b981' : '1px solid var(--border-medium)',
                        fontSize: '12px', outline: 'none'
                      }}
                    />
                    {(automationConfig.timeTravelCharImageUrl || '').trim() && (
                      <div style={{ width: '32px', height: '32px', borderRadius: '6px', overflow: 'hidden', border: '1.5px solid #10b981', flexShrink: 0 }}>
                        <img
                          src={automationConfig.timeTravelCharImageUrl.trim()}
                          alt="Preview"
                          onError={e => { e.currentTarget.style.display = 'none'; }}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. GENDER SELECTION */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                    👤 Influencer Gender
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                    {[
                      { id: 'auto', label: 'Auto / Balanced', icon: '✨' },
                      { id: 'female', label: 'Female (Cute Girl)', icon: '👩' },
                      { id: 'male', label: 'Male (Handsome Guy)', icon: '👨' }
                    ].map(g => {
                      const isSel = (automationConfig.timeTravelGender || 'auto') === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setAutomationConfig(prev => ({ ...prev, timeTravelGender: g.id }))}
                          style={{
                            padding: '6px 8px', borderRadius: '8px', cursor: 'pointer',
                            background: isSel ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-elevated)',
                            border: isSel ? '1.5px solid #10b981' : '1px solid var(--border-subtle)',
                            color: isSel ? '#10b981' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isSel ? 700 : 500,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
                          }}
                        >
                          <span>{g.icon}</span>
                          <span>{g.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{
                  padding: '6px 10px', borderRadius: '6px',
                  background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.2)',
                  fontSize: '10.5px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px'
                }}>
                  <span>⚡</span>
                  <span>Pure native in-video Hindi speech with character lock and realistic lip-sync across 15s AI cinema scenes.</span>
                </div>
              </div>
            ) : automationConfig.templateId === 'family-micro-drama' ? (
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: 'rgba(225, 29, 72, 0.04)', border: '1px solid rgba(225, 29, 72, 0.25)',
                display: 'flex', flexDirection: 'column', gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#e11d48', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🎭</span> Ghar Ki Kahani Autopilot Customizations
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, color: '#e11d48', background: 'rgba(225, 29, 72, 0.12)', padding: '2px 8px', borderRadius: '99px', border: '1px solid rgba(225, 29, 72, 0.3)' }}>
                    Serial Family Drama
                  </span>
                </div>

                {/* 1. EPISODE MODE */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px', textTransform: 'uppercase' }}>
                    <span>🎭</span> Episode Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {[
                      { id: 'next', label: '💡 Season 1 Progression', sub: 'Autonomous Story Bible' },
                      { id: 'custom', label: '✍️ Custom Episode Idea', sub: 'Your Own Scenario' }
                    ].map(m => {
                      const isModeSel = (automationConfig.familyEpisodeMode || 'next') === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (typeof audioEngine !== 'undefined') audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({ ...prev, familyEpisodeMode: m.id }));
                          }}
                          style={{
                            padding: '8px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: isModeSel ? 'rgba(225, 29, 72, 0.15)' : 'var(--bg-elevated)',
                            border: isModeSel ? '1.5px solid #e11d48' : '1px solid var(--border-subtle)',
                            color: isModeSel ? '#e11d48' : 'var(--text-secondary)',
                            fontSize: '11px', fontWeight: isModeSel ? 700 : 500,
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2px',
                            transition: 'all 0.15s ease', textAlign: 'center'
                          }}
                        >
                          <span>{m.label}</span>
                          <span style={{ fontSize: '9px', opacity: 0.8 }}>{m.sub}</span>
                        </button>
                      );
                    })}
                  </div>

                  {automationConfig.familyEpisodeMode === 'custom' ? (
                    <div style={{ marginTop: '8px' }}>
                      <textarea
                        value={automationConfig.familyCustomTopic || ''}
                        onChange={e => setAutomationConfig(prev => ({ ...prev, familyCustomTopic: e.target.value.slice(0, 300) }))}
                        maxLength={300}
                        rows={3}
                        placeholder="e.g. Chhota finds an old brass key hidden inside Dadi's harmonium that matches the lock on the steel tin box..."
                        style={{
                          width: '100%', padding: '8px 10px', borderRadius: '8px',
                          border: (automationConfig.familyCustomTopic || '').trim() ? '1.5px solid #e11d48' : '1px solid var(--border-medium)',
                          background: 'var(--bg-input)', color: 'var(--text-primary)',
                          fontSize: '12px', outline: 'none', resize: 'vertical',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                  ) : (
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      💡 Autonomously follows the show bible Season 1 episode progression for the Pune family and the mysterious locked steel tin box.
                    </span>
                  )}
                </div>

                {/* 2. OPTIONAL CAST PHOTO URL */}
                <div>
                  <label style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px', textTransform: 'uppercase' }}>
                    🖼️ Custom Family Photo Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={automationConfig.familyCastPhotoUrl || ''}
                    onChange={e => setAutomationConfig(prev => ({ ...prev, familyCastPhotoUrl: e.target.value }))}
                    placeholder="https://i.ibb.co/...jpg (optional direct image URL)"
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '8px',
                      background: 'var(--bg-input)', color: 'var(--text-primary)',
                      border: (automationConfig.familyCastPhotoUrl || '').trim() ? '1.5px solid #e11d48' : '1px solid var(--border-medium)',
                      fontSize: '12px', outline: 'none', boxSizing: 'border-box'
                    }}
                  />
                  <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', marginTop: '3px', display: 'block' }}>
                    ✨ If left blank, uses your saved Design Studio cast profile (Dadi, Papa, Mummy, Didi, Chhota).
                  </span>
                </div>

                <div style={{
                  padding: '6px 10px', borderRadius: '6px',
                  background: 'rgba(225, 29, 72, 0.08)', border: '1px solid rgba(225, 29, 72, 0.2)',
                  fontSize: '10.5px', color: '#e11d48', display: 'flex', alignItems: 'center', gap: '6px'
                }}>
                  <span>✨</span>
                  <span>100% Devanagari Hindi dialogue, authentic Pune setting, and continuous serialized drama narrative.</span>
                </div>
              </div>
            ) : (
              /* Specific Topic & Angle Selector (World Mysteries, Last 24 Hours, 3-AM Horror) */
              <div style={{
                padding: '14px', borderRadius: '12px',
                background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)',
                display: 'flex', flexDirection: 'column', gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Type size={12} /> Specific Topic / Focus Angle <span style={{ textTransform: 'none', fontWeight: 400, color: 'var(--text-muted)' }}>(Optional)</span>
                  </label>
                  {automationConfig.topic ? (
                    <button
                      type="button"
                      onClick={() => setAutomationConfig(prev => ({ ...prev, topic: '' }))}
                      style={{ background: 'none', border: 'none', color: 'var(--accent-primary, #ff4f00)', fontSize: '10.5px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                    >
                      Clear Topic
                    </button>
                  ) : (
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Auto-researched by AI</span>
                  )}
                </div>

                <input
                  type="text"
                  value={automationConfig.topic || ''}
                  onChange={(e) => setAutomationConfig(prev => ({ ...prev, topic: e.target.value }))}
                  placeholder={`e.g. ${selectedAutomationTpl?.videoTitle || 'Bermuda Triangle'} (or leave blank for autonomous AI research)`}
                  style={{
                    width: '100%', padding: '9px 12px', borderRadius: '8px',
                    background: 'var(--bg-input)', border: '1px solid var(--border-medium)',
                    color: 'var(--text-primary)', fontSize: '12px', outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />

                {/* Quick Topic Ideas */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>Quick Ideas:</span>
                  {(automationConfig.templateId === 'world-mysteries' ? [
                    'Bermuda Triangle Deep Trench', 'Voynich Manuscript Code', 'Area 51 S4 Hangar', 'Oak Island Money Pit'
                  ] : automationConfig.templateId === 'last-24-hours' ? [
                    'Princess Diana: Final 24 Hours', 'Titanic: The Last Night', 'Subhas Chandra Bose Final Flight', 'Julius Caesar: The Ides of March'
                  ] : [
                    'Dyatlov Pass 3 AM Anomaly', 'The Backrooms Level 0', 'Midnight Caller in Shimla Tunnel', 'Skinwalker Ranch 3 AM'
                  ]).map(idea => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setAutomationConfig(prev => ({ ...prev, topic: idea }))}
                      style={{
                        padding: '2px 7px', borderRadius: '5px',
                        background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)', fontSize: '10px', cursor: 'pointer'
                      }}
                    >
                      + {idea}
                    </button>
                  ))}
                </div>

                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  {automationConfig.topic
                    ? `AI will generate today's video specifically focused on "${automationConfig.topic}".`
                    : 'Leave blank to let the AI automatically brainstorm trending topics every day.'}
                </div>
              </div>
            )}

            {/* Daily Trigger Time & Timezone */}
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '12px 14px',
              display: 'flex', flexDirection: 'column', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Clock size={12} /> Daily Trigger Time &amp; Schedule
                </label>
                <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#10b981' }}>
                  Triggers once daily at {automationConfig.scheduleTime || '09:00'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1.25fr', gap: '10px' }}>
                <div>
                  <span style={{ display: 'block', fontSize: '10.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Trigger Time (24h Clock)
                  </span>
                  <input
                    type="time"
                    value={automationConfig.scheduleTime || '09:00'}
                    onChange={e => setAutomationConfig(prev => ({ ...prev, scheduleTime: e.target.value || '09:00' }))}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '12.5px', fontWeight: 700, outline: 'none'
                    }}
                  />
                </div>

                <div>
                  <span style={{ display: 'block', fontSize: '10.5px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Timezone
                  </span>
                  <select
                    value={automationConfig.timezone || detectedBrowserTz}
                    onChange={e => setAutomationConfig(prev => ({ ...prev, timezone: e.target.value }))}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '12px', fontWeight: 600, outline: 'none'
                    }}
                  >
                    {Array.from(new Set([
                      detectedBrowserTz,
                      automationConfig.timezone,
                      'Asia/Kolkata',
                      'Asia/Karachi',
                      'Asia/Dubai',
                      'Asia/Dhaka',
                      'Asia/Singapore',
                      'Europe/London',
                      'Europe/Berlin',
                      'America/New_York',
                      'America/Chicago',
                      'America/Los_Angeles',
                      'UTC'
                    ].filter(Boolean))).map(tz => (
                      <option key={tz} value={tz}>
                        {tz === detectedBrowserTz ? `${tz} (Local)` : tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', marginRight: '2px' }}>Presets:</span>
                {[
                  { time: '07:00', label: '07:00 AM' },
                  { time: '09:00', label: '09:00 AM' },
                  { time: '13:00', label: '01:00 PM' },
                  { time: '18:00', label: '06:00 PM' },
                  { time: '21:00', label: '09:00 PM' }
                ].map(p => {
                  const isTimeSel = (automationConfig.scheduleTime || '09:00') === p.time;
                  return (
                    <button
                      key={p.time}
                      type="button"
                      onClick={() => setAutomationConfig(prev => ({ ...prev, scheduleTime: p.time }))}
                      style={{
                        padding: '4px 9px', borderRadius: '7px', cursor: 'pointer',
                        background: isTimeSel ? 'rgba(255, 79, 0, 0.14)' : 'var(--bg-card)',
                        border: isTimeSel ? '1px solid var(--accent-primary, #ff4f00)' : '1px solid var(--border-subtle)',
                        color: isTimeSel ? 'var(--accent-primary, #ff4f00)' : 'var(--text-secondary)',
                        fontSize: '10.5px', fontWeight: isTimeSel ? 700 : 500
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                Scheduler checks every 15 min &amp; triggers cleanly at {automationConfig.scheduleTime || '09:00'} ({automationConfig.timezone || detectedBrowserTz}) without daily drift.
              </div>
            </div>

            {/* Duration (Pills) */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                Duration
              </label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { days: 3, label: '3 Days' },
                  { days: 7, label: '7 Days' },
                  { days: 14, label: '14 Days' },
                  { days: 30, label: '30 Days' },
                  { days: 0, label: 'Ongoing (∞)' }
                ].map(d => {
                  const isSelected = Number(automationConfig.totalDays) === d.days;
                  return (
                    <button
                      key={d.days}
                      type="button"
                      onClick={() => setAutomationConfig(prev => ({ ...prev, totalDays: d.days }))}
                      style={{
                        padding: '6px 12px', borderRadius: '8px',
                        background: isSelected ? 'var(--accent-primary, #ff4f00)' : 'var(--bg-elevated)',
                        border: isSelected ? '1px solid var(--accent-primary, #ff4f00)' : '1px solid var(--border-subtle)',
                        color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '11.5px', fontWeight: isSelected ? 700 : 500, cursor: 'pointer'
                      }}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Schedule Studio Settings (Isolated Per Automation Slot · One-Click Sync from Template Studio) */}
            {(() => {
              const autoTplId = automationConfig.templateId || 'world-mysteries';
              const autoTplSettings = getTplEffective(autoTplId);
              const isAutoNativeAudio = selectedAutomationTpl?.id === 'time-travel-influencer'
                || selectedAutomationTpl?.id === 'family-micro-drama'
                || !!selectedAutomationTpl?.isNativeVoice;
              const autoVoiceMeta = resolveVoiceMeta(automationConfig);
              const autoSubPresetId = automationConfig.subtitleSettings?.presetId || automationConfig.subtitleStyle || 'mrbeast-viral';
              const autoSubObj = subPresetsById.get(autoSubPresetId) || activeSubPresetsList[0];
              const autoMusicId = automationConfig.uploadMode === 'remix_ready' ? 'none' : (automationConfig.musicId || 'none');
              const autoMusicTrack = musicTracksById.get(autoMusicId) || getMusicTrackById(autoMusicId, activeMusicCatalogList);
              const autoOverrideLabels = [
                autoTplSettings.overrideGroups?.channel && 'Channel',
                autoTplSettings.overrideGroups?.voice && 'Voice',
                autoTplSettings.overrideGroups?.voiceEngine && 'Voice Engine',
                autoTplSettings.overrideGroups?.speed && 'Speed',
                autoTplSettings.overrideGroups?.subtitles && 'Subtitles',
                autoTplSettings.overrideGroups?.music && 'Music',
                autoTplSettings.overrideGroups?.publish && 'Publish'
              ].filter(Boolean);

              return (
                <div style={{
                  display: 'flex', flexDirection: 'column', gap: '12px',
                  padding: '12px 14px', borderRadius: '12px',
                  background: autoTplSettings.hasOverride ? 'rgba(99, 102, 241, 0.06)' : 'var(--bg-elevated)',
                  border: autoTplSettings.hasOverride ? '1px solid rgba(99, 102, 241, 0.3)' : '1px solid var(--border-subtle)'
                }}>
                  {/* Per-Schedule Scope Status Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: autoTplSettings.hasOverride ? '#818cf8' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span>{autoTplSettings.hasOverride ? '🎯' : '🌐'}</span>
                      <span>
                        {autoTplSettings.hasOverride
                          ? `${selectedAutomationTpl?.title || autoTplId} Studio Profile Active (${autoOverrideLabels.join(', ') || 'Custom'})`
                          : `Schedule Studio Settings · Scoped to This Schedule Only`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        const tEff = getTplEffective(autoTplId);
                        const tChan = getEffectiveChannelForTemplate(autoTplId);
                        const tIsNoM = tEff.uploadMode === 'remix_ready' || tEff.musicId === 'none' || !tEff.musicId;
                        const tMusicId = tIsNoM ? 'none' : tEff.musicId;
                        const tV = resolveVoiceMeta(tEff);
                        const tIsAz = tV.activeVoiceObj?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(tV.voiceId || '');
                        setAutomationConfig(prev => ({
                          ...prev,
                          voiceId: tV.voiceId || 'adam',
                          elevenLabsVoiceId: tIsAz ? '' : (tV.activeVoiceObj?.elevenLabsId || tEff.elevenLabsVoiceId || tV.voiceId),
                          voiceName: tV.activeVoiceDisplayName || '',
                          voiceModel: tEff.effectiveVoiceModel || tEff.voiceModel || DEFAULT_VOICE_MODEL,
                          enableAudioTags: tEff.enableAudioTags !== false,
                          voiceSpeed: tEff.voiceSpeed ?? 1.20,
                          subtitleSettings: tEff.subtitleSettings || null,
                          subtitleStyle: tEff.subtitleSettings?.presetId || 'mrbeast-viral',
                          musicId: tMusicId,
                          musicTrackUrl: tIsNoM ? '' : (tEff.musicTrackUrl || ''),
                          musicVolume: tIsNoM ? 0 : (tEff.musicVolume ?? 0.08),
                          uploadMode: tEff.uploadMode || (tIsNoM ? 'remix_ready' : 'standard'),
                          privacyStatus: tEff.privacyStatus || 'public',
                          selectedChannelId: tChan.channelId || prev.selectedChannelId || selectedChannel?.channelId || ''
                        }));
                        setAutoStatusMessage(`🔄 Loaded ${selectedAutomationTpl?.shortTitle || autoTplId}'s latest Studio & Channel profile into this schedule.`);
                      }}
                      style={{
                        padding: '3px 8px', borderRadius: '6px', cursor: 'pointer',
                        background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)', fontSize: '10.5px', fontWeight: 700,
                        display: 'inline-flex', alignItems: 'center', gap: '4px'
                      }}
                      title="Pull this template's current Card / Design Studio settings & dedicated channel into this schedule"
                    >
                      <RotateCcw size={11} /> Sync from Template Studio
                    </button>
                  </div>

                  {/* Voice & Speed OR Native In-Scene Speech Notice */}
                  {isAutoNativeAudio ? (
                    <div style={{
                      padding: '8px 10px', borderRadius: '8px',
                      background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)',
                      fontSize: '11px', color: '#10b981', fontWeight: 600
                    }}>
                      🗣️ Native Video Speech Active — characters speak directly in-scene for {selectedAutomationTpl?.title}. Subtitles, BGM, Privacy &amp; Channel below apply specifically to this template.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Mic size={12} /> Voice {autoTplSettings.overrideGroups?.voice ? '· ★ Custom' : '· Global'}
                          </label>
                          {autoVoiceMeta.isCustomVoice && (
                            <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#f59e0b', background: 'rgba(245,158,11,0.12)', padding: '1px 5px', borderRadius: '4px' }}>
                              💎 Studio Selected
                            </span>
                          )}
                        </div>

                        <div style={{ position: 'relative' }}>
                          <select
                            value={autoVoiceMeta.activeVoiceObj?.id || autoVoiceMeta.voiceId}
                            aria-label="Narration voice"
                            onChange={(e) => handleAutomateVoiceChange(e.target.value)}
                            style={{
                              width: '100%', padding: '8px 28px 8px 10px', borderRadius: '8px',
                              background: 'var(--bg-input)',
                              border: `1px solid ${autoTplSettings.overrideGroups?.voice ? 'rgba(99, 102, 241, 0.5)' : 'var(--border-medium)'}`,
                              color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600,
                              outline: 'none', cursor: 'pointer', appearance: 'none'
                            }}
                          >
                            {autoTplSettings.overrideGroups?.voice && (
                              <option value="__inherit__">
                                🌐 Use Global Studio ({activeVoiceDisplayName})
                              </option>
                            )}
                            {autoVoiceMeta.isCustomVoice && autoVoiceMeta.activeVoiceObj && (
                              <option value={autoVoiceMeta.activeVoiceObj.id}>
                                💎 {autoVoiceMeta.activeVoiceObj.name} ({autoVoiceMeta.activeVoiceObj.flag || autoVoiceMeta.activeVoiceObj.language || 'Bang AI Pro'})
                              </option>
                            )}
                            {autoVoiceMeta.isCustomVoice && !autoVoiceMeta.activeVoiceObj && autoVoiceMeta.voiceId && (
                              <option value={autoVoiceMeta.voiceId}>
                                💎 {autoVoiceMeta.activeVoiceDisplayName} (Bang AI Pro)
                              </option>
                            )}
                            <optgroup label="⚡ Bang AI Studio Voices">
                              {VOICES.map((v) => (
                                <option key={v.id} value={v.id}>
                                  🎙️ {v.name} ({v.flag || v.gender || 'Universal'})
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label={`🌐 Full Voice Library (${selectedAutomationTpl?.title || 'This Template'} Only)`}>
                              <option value="__open_studio__">
                                🌐 Browse &amp; Apply for This Template in Studio...
                              </option>
                            </optgroup>
                          </select>
                          <ChevronDown size={13} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                        </div>

                        <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                          <span>{autoVoiceMeta.activeVoiceDisplayName}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setShowAutomateModal(false);
                              openTemplateInStudio('voices', autoTplId);
                            }}
                            style={{
                              background: 'none', border: 'none', padding: 0,
                              color: 'var(--accent-primary, #ff4f00)', fontWeight: 600,
                              cursor: 'pointer', fontSize: '10.5px'
                            }}
                          >
                            Open Studio ↗
                          </button>
                        </div>
                      </div>

                      <VoiceSpeedControl
                        value={automationConfig.voiceSpeed || 1.20}
                        onChange={(val) => {
                          setAutomationConfig(prev => ({ ...prev, voiceSpeed: val }));
                        }}
                        compact
                        accentColor="#ff4f00"
                        label="Narration Speed"
                      />

                      <div style={{ gridColumn: isMobile ? 'auto' : '1 / -1' }}>
                        <VoiceEngineControls
                          voiceId={autoVoiceMeta.activeVoiceObj?.id || autoVoiceMeta.voiceId}
                          voiceModel={automationConfig.voiceModel || DEFAULT_VOICE_MODEL}
                          onVoiceModelChange={(val) => {
                            audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({ ...prev, voiceModel: val }));
                          }}
                          enableAudioTags={automationConfig.enableAudioTags !== false}
                          onEnableAudioTagsChange={(val) => {
                            audioEngine.playSfx('click');
                            setAutomationConfig(prev => ({ ...prev, enableAudioTags: val }));
                          }}
                          compact
                          accentColor="#ff4f00"
                        />
                      </div>
                    </div>
                  )}

                  {/* Per-Template Subtitles & Background Music Selectors */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Type size={12} /> Subtitles {autoTplSettings.overrideGroups?.subtitles ? '· ★ Custom' : '· Global'}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAutomateModal(false);
                            openTemplateInStudio('subtitles', autoTplId);
                          }}
                          style={{
                            background: 'none', border: 'none', padding: 0,
                            color: '#f59e0b', fontWeight: 600, cursor: 'pointer', fontSize: '10.5px'
                          }}
                        >
                          Subtitle Studio ↗
                        </button>
                      </div>
                      <div style={{ position: 'relative' }}>
                        <select
                          value={autoSubPresetId}
                          aria-label="Automation subtitle style"
                          onChange={(e) => handleAutomateSubtitlePresetChange(e.target.value)}
                          style={{
                            width: '100%', padding: '8px 28px 8px 10px', borderRadius: '8px',
                            background: 'var(--bg-input)',
                            border: `1px solid ${autoTplSettings.overrideGroups?.subtitles ? 'rgba(245, 158, 11, 0.5)' : 'var(--border-medium)'}`,
                            color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600,
                            outline: 'none', cursor: 'pointer', appearance: 'none'
                          }}
                        >
                          {autoTplSettings.overrideGroups?.subtitles && (
                            <option value="__inherit__">🌐 Use Global Studio Subtitles</option>
                          )}
                          {activeSubPresetsList.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                          {!activeSubPresetsList.some(p => p.id === autoSubPresetId) && (
                            <option value={autoSubPresetId}>{autoSubObj?.name || autoSubPresetId}</option>
                          )}
                          <option value="__open_studio__">🎨 Customize in Subtitle Studio...</option>
                        </select>
                        <ChevronDown size={13} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                      </div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Music size={12} /> Background Music {autoTplSettings.overrideGroups?.music ? '· ★ Custom' : '· Global'}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAutomateModal(false);
                            openTemplateInStudio('music', autoTplId);
                          }}
                          style={{
                            background: 'none', border: 'none', padding: 0,
                            color: 'var(--accent-primary, #ff4f00)', fontWeight: 600, cursor: 'pointer', fontSize: '10.5px'
                          }}
                        >
                          Music Vault ↗
                        </button>
                      </div>
                      <div style={{ position: 'relative' }}>
                        <select
                          value={autoMusicId}
                          aria-label="Automation background music"
                          onChange={(e) => handleAutomateMusicChange(e.target.value)}
                          style={{
                            width: '100%', padding: '8px 28px 8px 10px', borderRadius: '8px',
                            background: 'var(--bg-input)',
                            border: `1px solid ${autoTplSettings.overrideGroups?.music ? 'rgba(6, 182, 212, 0.5)' : 'var(--border-medium)'}`,
                            color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600,
                            outline: 'none', cursor: 'pointer', appearance: 'none'
                          }}
                        >
                          {autoTplSettings.overrideGroups?.music && (
                            <option value="__inherit__">🌐 Use Global Studio Music</option>
                          )}
                          {activeMusicCatalogList.map((m) => (
                            <option key={m.id} value={m.id}>{m.id === 'none' ? '🎙️ No Music (Voice Only)' : `🎵 ${m.name}`}</option>
                          ))}
                          {!activeMusicCatalogList.some(m => m.id === autoMusicId) && (
                            <option value={autoMusicId}>🎵 {autoMusicTrack?.name || autoMusicId}</option>
                          )}
                          <option value="__open_studio__">🎵 Browse Full Music Vault...</option>
                        </select>
                        <ChevronDown size={13} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
                      </div>
                    </div>
                  </div>

                  {/* BGM Volume & YouTube Privacy (Synced Per-Template) */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : (autoMusicId !== 'none' ? '1fr 1fr' : '1fr'),
                    gap: '12px',
                    alignItems: 'center'
                  }}>
                    {autoMusicId !== 'none' && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>
                          <span>🔊 BGM MIX VOLUME</span>
                          <span style={{ color: 'var(--text-primary)' }}>{(Number(automationConfig.musicVolume ?? 0.08) * 100).toFixed(0)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0.02"
                          max="0.35"
                          step="0.01"
                          value={automationConfig.musicVolume ?? 0.08}
                          onChange={(e) => {
                            const vol = Number(e.target.value);
                            setAutomationConfig(prev => ({ ...prev, musicVolume: vol }));
                          }}
                          style={{ width: '100%', accentColor: 'var(--accent-primary, #ff4f00)', cursor: 'pointer' }}
                        />
                      </div>
                    )}
                    <div>
                      <label style={{ display: 'block', fontSize: '10.5px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                        🔒 YouTube Upload Privacy
                      </label>
                      <select
                        value={automationConfig.privacyStatus || 'public'}
                        aria-label="YouTube upload privacy"
                        onChange={(e) => {
                          const priv = e.target.value;
                          audioEngine.playSfx('click');
                          setAutomationConfig(prev => ({ ...prev, privacyStatus: priv }));
                        }}
                        style={{
                          width: '100%', padding: '7px 10px', borderRadius: '8px',
                          background: 'var(--bg-input)', border: '1px solid var(--border-medium)',
                          color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600,
                          outline: 'none', cursor: 'pointer'
                        }}
                      >
                        <option value="public">🌍 Public (Immediate Publish)</option>
                        <option value="unlisted">🔗 Unlisted (Share by Link)</option>
                        <option value="private">🔒 Private (Only You)</option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Auto-Upload to YouTube Shorts Toggle */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 14px', borderRadius: '10px',
              background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <YouTubeIcon size={16} />
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Direct YouTube Shorts Auto-Publish
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    Automatically upload rendered videos to {automationTargetChannel?.channelTitle || automationTargetChannel?.title || selectedChannel?.channelTitle || 'your selected channel'}
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={automationConfig.autoUploadToYouTube !== false}
                onChange={(e) => setAutomationConfig(prev => ({ ...prev, autoUploadToYouTube: e.target.checked }))}
                style={{ width: '16px', height: '16px', accentColor: 'var(--accent-primary, #ff4f00)', cursor: 'pointer' }}
              />
            </div>


            {/* Execution History & Accurate Run Statuses */}
            {automationConfig.topicsHistory && automationConfig.topicsHistory.length > 0 && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Recent Runs &amp; Upload Status
                  </label>
                  <button
                    type="button"
                    onClick={() => fetchAutomationConfig(activeAutomationId)}
                    disabled={loadingAutomation}
                    style={{
                      background: 'transparent', border: 'none', color: 'var(--accent-primary, #ff4f00)',
                      fontSize: '10.5px', fontWeight: 700, cursor: 'pointer', padding: 0,
                      display: 'inline-flex', alignItems: 'center', gap: '4px'
                    }}
                  >
                    <RefreshCw size={10} className={loadingAutomation ? 'animate-spin' : ''} />
                    <span>{loadingAutomation ? 'Checking...' : 'Refresh Status'}</span>
                  </button>
                </div>
                <div style={{
                  maxHeight: '175px', overflowY: 'auto',
                  borderRadius: '10px', border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                    <tbody>
                      {automationConfig.topicsHistory.slice(-10).reverse().map((item, idx) => {
                        const st = String(item.status || '').toUpperCase();
                        const upSt = String(item.uploadStatus || '').toUpperCase();
                        const isUploadFailed = upSt === 'FAILED' || st === 'UPLOAD_FAILED';
                        const isTimeout = st === 'EXECUTION_TIMEOUT' || st === 'TIMEOUT';
                        const isFailed = !isUploadFailed && ['FAILED', 'RENDER_FAILED', 'ERROR'].includes(st);
                        const isCancelled = st === 'CANCELLED';
                        const isPending = ['GENERATING', 'STARTED', 'DISPATCHED', 'PROCESSING', 'UPLOAD_PENDING'].includes(st);
                        const isCompleted = st === 'COMPLETED' && !isUploadFailed && !isFailed && !isTimeout;
                        const dayColor = (isFailed || isUploadFailed)
                          ? '#ef4444'
                          : isTimeout
                            ? '#f59e0b'
                            : isPending
                              ? '#38bdf8'
                              : isCancelled
                                ? 'var(--text-muted)'
                                : '#10b981';

                        return (
                          <tr key={item.threadId || `${item.day}-${idx}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '7px 10px', fontWeight: 700, color: dayColor, whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                              Day {item.day}
                            </td>
                            <td style={{ padding: '7px 10px', color: 'var(--text-primary)', maxWidth: '280px' }}>
                              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>
                                {item.topic}
                              </div>
                              {(isFailed || isTimeout || isUploadFailed) && item.errorMessage && (
                                <div
                                  title={item.errorMessage}
                                  style={{
                                    fontSize: '10px', color: isTimeout ? '#f59e0b' : '#ef4444',
                                    marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                                  }}
                                >
                                  {item.errorMessage}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '7px 10px', textAlign: 'right', whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                              {item.youtubeUrl && !isFailed && !isTimeout && !isUploadFailed ? (
                                <a href={item.youtubeUrl} target="_blank" rel="noreferrer" style={{ color: '#ef4444', fontWeight: 700, textDecoration: 'none' }}>
                                  YouTube ↗
                                </a>
                              ) : isUploadFailed ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                  <span style={{ padding: '2px 6px', borderRadius: '5px', background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', fontSize: '10px', fontWeight: 700 }}>
                                    Upload Failed
                                  </span>
                                  {item.videoUrl && (
                                    <a href={item.videoUrl} target="_blank" rel="noreferrer" style={{ color: '#10b981', fontWeight: 700, textDecoration: 'none' }}>
                                      Video ↗
                                    </a>
                                  )}
                                </span>
                              ) : isFailed ? (
                                <span style={{ padding: '2px 6px', borderRadius: '5px', background: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', fontSize: '10px', fontWeight: 700 }}>
                                  Failed
                                </span>
                              ) : isTimeout ? (
                                <span style={{ padding: '2px 6px', borderRadius: '5px', background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', fontSize: '10px', fontWeight: 700 }}>
                                  Timed Out
                                </span>
                              ) : isCancelled ? (
                                <span style={{ padding: '2px 6px', borderRadius: '5px', background: 'rgba(156, 163, 175, 0.14)', color: 'var(--text-muted)', fontSize: '10px', fontWeight: 700 }}>
                                  Cancelled
                                </span>
                              ) : isPending ? (
                                <span style={{ padding: '2px 6px', borderRadius: '5px', background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8', fontSize: '10px', fontWeight: 700 }}>
                                  {upSt === 'UPLOAD_PENDING' ? 'Uploading...' : 'Generating...'}
                                </span>
                              ) : isCompleted && item.videoUrl ? (
                                <a href={item.videoUrl} target="_blank" rel="noreferrer" style={{ color: '#10b981', fontWeight: 700, textDecoration: 'none' }}>
                                  Video Ready ↗
                                </a>
                              ) : isCompleted ? (
                                <span style={{ color: '#10b981', fontWeight: 700 }}>Completed ✓</span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>{item.status || 'Unknown'}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Organized Action Footer: Schedule Activation vs Manual Run */}
            <div style={{
              marginTop: '4px', paddingTop: '12px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex', flexDirection: 'column', gap: '8px'
            }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleSaveAutomation({ status: 'ACTIVE' })}
                  disabled={savingAutomation || Boolean(deletingAutomationId)}
                  style={{
                    flex: 1, minWidth: '185px',
                    padding: '10px 16px', borderRadius: '10px',
                    background: 'var(--accent-primary, #ff4f00)',
                    border: 'none', color: '#ffffff',
                    fontSize: '12.5px', fontWeight: 700, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                  }}
                >
                  {savingAutomation ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
                  <span>
                    {automationConfig.status === 'ACTIVE' && activeAutomationId !== '__new__'
                      ? 'Save & Update Active Schedule'
                      : 'Save & Activate Schedule'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveAutomation({ status: 'PAUSED' })}
                  disabled={savingAutomation || Boolean(deletingAutomationId)}
                  style={{
                    padding: '10px 14px', borderRadius: '10px',
                    background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '5px'
                  }}
                >
                  <Pause size={12} />
                  <span>{automationConfig.status === 'ACTIVE' ? 'Save & Pause' : 'Save Draft'}</span>
                </button>
              </div>

              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: '8px', flexWrap: 'wrap',
                padding: '8px 10px', borderRadius: '10px',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)'
              }}>
                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                  Want to test immediately without waiting for {automationConfig.scheduleTime || '09:00'}?
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin') {
                        audioEngine.playSfx('warning');
                        setShowLimitModal(true);
                      } else {
                        handleTriggerRunNow();
                      }
                    }}
                    disabled={triggeringRunNow || savingAutomation}
                    title={quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin' ? `Daily Limit Reached (${quotaStatus.dailyLimit || 1} video per 24 hours)` : 'Save changes if any and trigger 1 immediate run right now'}
                    style={{
                      padding: '7px 12px', borderRadius: '8px',
                      background: quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin'
                        ? 'rgba(239, 68, 68, 0.14)'
                        : 'rgba(16, 185, 129, 0.14)',
                      border: quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin'
                        ? '1px solid rgba(239, 68, 68, 0.35)'
                        : '1px solid rgba(16, 185, 129, 0.35)',
                      color: quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin'
                        ? '#ef4444'
                        : '#10b981',
                      fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                      display: 'inline-flex', alignItems: 'center', gap: '5px'
                    }}
                  >
                    {triggeringRunNow ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin' ? (
                      <Clock size={12} />
                    ) : (
                      <Play size={12} />
                    )}
                    <span>
                      {triggeringRunNow
                        ? 'Triggering...'
                        : quotaStatus?.isLimitReached && user?.role !== 'admin' && user?.role !== 'master_admin'
                          ? <DailyCooldownTicker nextResetTime={quotaStatus.nextResetTime} onExpired={fetchQuotaStatus} prefix="Limit Reached (" suffix=")" fallback="24h" />
                          : 'Run Once Now'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAutomateModal(false)}
                    style={{
                      padding: '7px 12px', borderRadius: '8px',
                      background: 'transparent', border: '1px solid var(--border-subtle)',
                      color: 'var(--text-muted)',
                      fontSize: '11.5px', fontWeight: 500, cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
