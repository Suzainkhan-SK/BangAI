// Canonical AI Template profile metadata used by Design Studio scope selector,
// TemplatesPage per-template customization, and SettingsPage override management.

import { SUBTITLE_STYLES } from './subtitleStyles.js';

export const KANNADA_DEFAULT_SUBTITLE_SETTINGS = SUBTITLE_STYLES.find((s) => s.id === 'kannada-survival-pop') || {
  presetId: 'kannada-survival-pop',
  animation: 'pop',
  style: 'pop',
  fontFamily: 'Noto Sans Kannada',
  fontSize: 74,
  bold: true,
  italic: false,
  wordColor: '#FFE500',
  lineColor: '#FFFFFF',
  outlineColor: '#000000',
  outlineWidth: 9,
  position: 'lower-middle',
  allCaps: false,
  transform: 'none',
  maxWordsPerLine: 3,
  wordSpacing: 'normal'
};

export const TEMPLATE_PROFILES = [
  {
    id: 'world-mysteries',
    emoji: '🛸',
    title: 'World Mysteries & Paranormal',
    shortTitle: 'World Mysteries',
    color: '#6366f1',
    isNativeVoice: false,
    language: 'Hindi',
    defaultMusicId: 'mystery2',
    description: 'Deep paranormal storytelling with moody suspense pacing.'
  },
  {
    id: 'last-24-hours',
    emoji: '⏳',
    title: 'Last 24 Hours [True Stories]',
    shortTitle: 'Last 24 Hours',
    color: '#f59e0b',
    isNativeVoice: false,
    language: 'Hindi',
    defaultMusicId: 'cinematic',
    description: 'Poignant countdown of historic final 24-hour events.'
  },
  {
    id: '3am-horror',
    emoji: '👻',
    title: '3-AM Horror & Paranormal',
    shortTitle: '3-AM Horror',
    color: '#ef4444',
    isNativeVoice: false,
    language: 'Hindi',
    defaultMusicId: 'mystery2',
    description: 'Psychological horror & eerie 3 AM suspense Shorts.'
  },
  {
    id: 'time-travel-influencer',
    emoji: '⌛',
    title: 'Time Travel Influencer [Native Voice]',
    shortTitle: 'Time Travel',
    color: '#10b981',
    isNativeVoice: true,
    language: 'Hindi',
    defaultMusicId: 'action',
    description: 'Native in-video dialogue (voice is generated directly on camera; customize Subtitles & Music per template).'
  },
  {
    id: 'family-micro-drama',
    emoji: '🎭',
    title: 'Ghar Ki Kahani [Family Drama]',
    shortTitle: 'Ghar Ki Kahani',
    color: '#e11d48',
    isNativeVoice: true,
    language: 'Hindi',
    defaultMusicId: 'cinematic',
    description: 'Native in-video family dialogue (customize Subtitles, Background Music & Privacy per template).'
  },
  {
    id: 'islamic-stories-hindi',
    emoji: '🕌',
    title: 'Islamic Stories [Hindi]',
    shortTitle: 'Islamic Stories 75s',
    color: '#059669',
    isNativeVoice: false,
    language: 'Hindi',
    defaultMusicId: 'cinematic',
    description: '75s verified Quran & Sahih Hadith storytelling in Devanagari Hindi.'
  },
  {
    id: 'islamic-stories-60s',
    emoji: '🕌',
    title: 'Islamic Stories 60s [Hindi]',
    shortTitle: 'Islamic Stories 60s',
    color: '#0d9488',
    isNativeVoice: false,
    language: 'Hindi',
    defaultMusicId: 'cinematic',
    description: '60s 4-scene Hindi Islamic Short.'
  },
  {
    id: 'islamic-stories-60s-cinema',
    emoji: '🎬',
    title: 'Islamic Stories 60s — Film-Grade Cinema',
    shortTitle: 'Islamic 60s Cinema',
    color: '#d97706',
    isNativeVoice: false,
    preferTemplateDefaults: true,
    language: 'Hindi',
    defaultVoiceId: 'MbS9nsh44HIwAcjGIOe2',
    defaultVoiceName: 'Aaditya K / Zurqan (Calm Deep)',
    defaultVoiceModel: 'elevenlabs-v4',
    defaultVoiceSpeed: 1.06,
    defaultEnableAudioTags: false,
    defaultMusicId: 'none',
    defaultMusicVolume: 0,
    defaultSubtitleStyle: 'none',
    defaultPrivacyStatus: 'private',
    description: 'Film-Grade Cinema v2.0 60s Shorts with Character Lock, Whisper Sync, Foley SFX & 3 Hinglish Thumbnails.'
  },
  {
    id: 'what-actually-happens',
    emoji: '🔬',
    title: 'What Actually Happens [3D Simulation]',
    shortTitle: 'What Actually Happens',
    color: '#06b6d4',
    isNativeVoice: false,
    language: 'English',
    defaultMusicId: 'synth',
    description: 'English 45s 3D physics & biology simulation with 16 rapid cuts.'
  },
  {
    id: 'could-you-survive',
    emoji: '🧭',
    title: 'Could You Survive? [3D Tactical Survival]',
    shortTitle: 'Could You Survive?',
    color: '#f97316',
    isNativeVoice: false,
    language: 'English',
    defaultVoiceId: 'laTmoAT4stwoPzthxjZT',
    defaultVoiceModel: 'elevenlabs-v4',
    defaultVoiceSpeed: 1.10,
    defaultEnableAudioTags: false,
    defaultMusicId: 'ambient',
    defaultMusicVolume: 0.09,
    defaultSubtitleStyle: 'zack-d-clean',
    description: 'English 45s 4-scene 8-shot stylized 3D tactical survival simulation Shorts.'
  },
  {
    id: 'kannada-survival-science',
    emoji: '🛡️',
    title: 'Kannada Survival & Science [3D Simulation]',
    shortTitle: 'Kannada Survival & Science',
    color: '#10b981',
    isNativeVoice: false,
    preferTemplateDefaults: true,
    language: 'Kannada',
    defaultVoiceId: 'ZP395Tqu6ul3fSRx4wAj',
    defaultVoiceName: 'Bharadwaj - Deep, Immersive Narrator',
    defaultVoiceModel: 'elevenlabs-v4',
    defaultVoiceSpeed: 1.08,
    defaultEnableAudioTags: false,
    defaultMusicId: 'ambient',
    defaultMusicVolume: 0.09,
    defaultSubtitleStyle: 'kannada-survival-pop',
    defaultSubtitleSettings: {
      ...KANNADA_DEFAULT_SUBTITLE_SETTINGS,
      presetId: 'kannada-survival-pop'
    },
    description: 'Native Kannada (ಕನ್ನಡ) 45s 4-scene 3D CGI survival & physics simulation Shorts.'
  },
  {
    id: 'kannada-epic-mythology',
    emoji: '🔱',
    title: 'Kannada Epic Mythology & Puranas [3D Cinematic]',
    shortTitle: 'Kannada Epic Mythology',
    color: '#f59e0b',
    isNativeVoice: false,
    preferTemplateDefaults: true,
    language: 'Kannada',
    defaultVoiceId: 'ZP395Tqu6ul3fSRx4wAj',
    defaultVoiceName: 'Bharadwaj - Deep, Immersive Narrator',
    defaultVoiceModel: 'elevenlabs-v4',
    defaultVoiceSpeed: 1.08,
    defaultEnableAudioTags: false,
    defaultMusicId: 'epic',
    defaultMusicTrackUrl: 'https://bangai.netlify.app/music/epic.mp3',
    defaultMusicVolume: 0.09,
    defaultSubtitleStyle: 'kannada-survival-pop',
    defaultSubtitleSettings: {
      ...KANNADA_DEFAULT_SUBTITLE_SETTINGS,
      presetId: 'kannada-survival-pop'
    },
    description: 'Native Kannada (ಕನ್ನಡ) 45s 4-scene 8-shot Epic Cinematic 3D Mythological CGI Shorts.'
  }
];

export const TEMPLATE_PROFILE_MAP = Object.fromEntries(
  TEMPLATE_PROFILES.map((t) => [t.id, t])
);

export function getTemplateProfile(templateId) {
  return TEMPLATE_PROFILE_MAP[String(templateId || '').trim()] || null;
}
