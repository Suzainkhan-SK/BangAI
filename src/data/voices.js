// Unified Voice Catalog — 100% Powered by JSON2Video (657 Microsoft Azure Neural + 23,200+ ElevenLabs Studio Voices)
import voiceCatalogMeta from './voiceCatalogMeta.json';

const CAT_COLORS = {
  viral: '#6366F1',
  storytelling: '#8B5CF6',
  conversational: '#10B981',
  educational: '#06B6D4',
  entertainment: '#EC4899',
  characters: '#F97316'
};

const totalCatalog = voiceCatalogMeta?.stats?.total || 23858;
const azureTotal = voiceCatalogMeta?.stats?.azure || 657;
const elTotal = voiceCatalogMeta?.stats?.elevenlabs || 23201;

// Full JSON2Video `voice` element speed range (0.50x to 4.00x, pitch preserved)
export const VOICE_SPEED_MIN = 0.50;
export const VOICE_SPEED_MAX = 4.00;
export const VOICE_SPEED_DEFAULT = 1.10;
export const VOICE_SPEED_STEP = 0.05;

// Canonical JSON2Video Studio Voice Models (elevenlabs-v4 default + Expressive Audio Tags)
export const DEFAULT_VOICE_MODEL = 'elevenlabs-v4';
export const ELEVENLABS_VOICE_MODELS = [
  'elevenlabs-v4',
  'elevenlabs-v3',
  'elevenlabs-flash-v2-5',
  'elevenlabs-v2'
];
export const ALL_VOICE_MODELS = [...ELEVENLABS_VOICE_MODELS, 'azure'];
export const AUDIO_TAG_CAPABLE_MODELS = new Set(['elevenlabs-v4', 'elevenlabs-v3']);

export const VOICE_MODEL_OPTIONS = [
  {
    id: 'elevenlabs-v4',
    label: 'ElevenLabs v4',
    shortLabel: 'EL v4',
    badge: 'Flagship • Audio Tags',
    desc: 'Latest 74-language expressive AI narration engine supporting inline Audio Tags ([whispering], [tense], [excited]).',
    supportsAudioTags: true
  },
  {
    id: 'elevenlabs-v3',
    label: 'ElevenLabs v3',
    shortLabel: 'EL v3',
    badge: 'Expressive + Tags',
    desc: 'High-emotion Studio voice engine with inline Audio Tags and expressive dramatic timing.',
    supportsAudioTags: true
  },
  {
    id: 'elevenlabs-flash-v2-5',
    label: 'ElevenLabs Flash v2.5',
    shortLabel: 'Flash v2.5',
    badge: 'Ultra-Fast',
    desc: 'Low-latency synthesis optimized for fast previews and high-volume runs (audio tags stripped).',
    supportsAudioTags: false
  },
  {
    id: 'elevenlabs-v2',
    label: 'ElevenLabs Multilingual v2',
    shortLabel: 'EL v2',
    badge: 'Legacy',
    desc: 'Classic Multilingual v2 voice model without inline audio tag direction.',
    supportsAudioTags: false
  },
  {
    id: 'azure',
    label: 'Microsoft Azure Neural',
    shortLabel: 'Azure Neural',
    badge: 'Auto for *Neural',
    desc: 'Free-tier Microsoft Azure Neural HD voices (automatically engaged when a Neural voice is chosen).',
    supportsAudioTags: false,
    azureOnly: true
  }
];

export const EXPRESSIVE_AUDIO_TAG_PRESETS = [
  { tag: '[whispering]', label: 'Whispering', sample: '[whispering] Nobody was supposed to open that locked door at midnight.' },
  { tag: '[tense]', label: 'Tense', sample: '[tense] Three seconds left on the timer—every wire looks the same.' },
  { tag: '[excited]', label: 'Excited', sample: '[excited] Wait until you see what happens inside this 3D simulation!' },
  { tag: '[sighs]', label: 'Sighs', sample: '[sighs] We warned them before they crossed the bridge.' },
  { tag: '[dramatic]', label: 'Dramatic', sample: '[dramatic] Then everything on Earth stopped spinning for one second.' },
  { tag: '[chuckles]', label: 'Chuckles', sample: '[chuckles] Turns out the ancient map was upside down the whole time.' }
];

const AZURE_VOICE_NAME_RE = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i;

export function resolveVoiceModelClient(requestedModel = null, voiceIdOrProvider = null) {
  const hint = String(voiceIdOrProvider || '').trim();
  if (hint.toLowerCase() === 'azure' || AZURE_VOICE_NAME_RE.test(hint)) {
    return 'azure';
  }
  const raw = String(requestedModel || '').trim().toLowerCase();
  if (!raw || raw === 'elevenlabs' || raw === 'studio' || raw === 'v4' || raw === 'eleven_v4') {
    return DEFAULT_VOICE_MODEL;
  }
  if (raw === 'v3' || raw === 'eleven_v3') return 'elevenlabs-v3';
  if (raw === 'flash' || raw === 'eleven_flash_v2_5') return 'elevenlabs-flash-v2-5';
  if (raw === 'v2' || raw === 'eleven_multilingual_v2') return 'elevenlabs-v2';
  if (ELEVENLABS_VOICE_MODELS.includes(raw)) return raw;
  return DEFAULT_VOICE_MODEL;
}

export function supportsVoiceAudioTags(voiceModel = DEFAULT_VOICE_MODEL, voiceIdOrProvider = null) {
  const m = resolveVoiceModelClient(voiceModel, voiceIdOrProvider);
  return AUDIO_TAG_CAPABLE_MODELS.has(m);
}

export function stripVoiceAudioTags(text = '') {
  return String(text || '')
    .replace(/\[[^\[\]\r\n]{1,40}\]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
}

export function getVoiceModelMeta(modelId = DEFAULT_VOICE_MODEL) {
  const clean = String(modelId || '').trim().toLowerCase();
  return VOICE_MODEL_OPTIONS.find(m => m.id === clean) || VOICE_MODEL_OPTIONS[0];
}

export const VOICE_SPEED_PRESETS = [
  { val: 0.75, label: '0.75x', tag: 'Slow' },
  { val: 1.00, label: '1.00x', tag: 'Natural' },
  { val: 1.10, label: '1.10x', tag: 'Calibrated' },
  { val: 1.20, label: '1.20x', tag: 'Dynamic' },
  { val: 1.35, label: '1.35x', tag: 'Viral' },
  { val: 1.50, label: '1.50x', tag: 'Fast' },
  { val: 2.00, label: '2.00x', tag: 'Rapid' },
  { val: 3.00, label: '3.00x', tag: 'Turbo' }
];

export function clampVoiceSpeed(val, fallback = VOICE_SPEED_DEFAULT) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(VOICE_SPEED_MIN, Math.min(VOICE_SPEED_MAX, Number(num.toFixed(2))));
}

export const VOICE_PROVIDERS = [
  { id: 'all',        label: 'All Voices',                 icon: '🌐', count: totalCatalog },
  { id: 'free_tier',  label: 'Free Tier (Azure + Core)',   icon: '⚡', count: voiceCatalogMeta?.stats?.tiers?.free || 679 },
  { id: 'azure',      label: 'Microsoft Azure Neural',     icon: '☁️', count: azureTotal },
  { id: 'elevenlabs', label: 'ElevenLabs Studio (J2V)',    icon: '💎', count: elTotal }
];

export const VOICE_TIERS = [
  { id: 'all',     label: 'All Plans' },
  { id: 'free',    label: 'Free (679+)' },
  { id: 'starter', label: 'Starter (3,000+)' },
  { id: 'pro',     label: 'Creator Pro (23,800+)' }
];

export const VOICE_CATEGORIES = [
  { id: 'all',            label: 'All Voices',      icon: '🎙️' },
  { id: 'viral',          label: 'Viral Shorts',    icon: '🔥' },
  { id: 'storytelling',   label: 'Storytelling',    icon: '📖' },
  { id: 'conversational', label: 'Conversational',  icon: '💬' },
  { id: 'educational',    label: 'Educational',     icon: '📚' },
  { id: 'entertainment',  label: 'Entertainment',   icon: '📺' },
  { id: 'characters',     label: 'Characters',      icon: '🎭' },
];

export const VOICE_LANGUAGES = [
  { id: 'all', label: 'All Languages', flag: '🌍', count: voiceCatalogMeta?.stats?.freeAllowedTrue || totalCatalog },
  ...((voiceCatalogMeta?.languages || []).slice(0, 45))
];

export const VOICE_ACCENTS = [
  { id: 'all',        label: 'All Accents',  flag: '🌍' },
  { id: 'american',   label: 'American',     flag: '🇺🇸' },
  { id: 'british',    label: 'British',      flag: '🇬🇧' },
  { id: 'indian',     label: 'Indian / Hindi', flag: '🇮🇳' },
  { id: 'australian', label: 'Australian',   flag: '🇦🇺' },
  { id: 'german',     label: 'German',       flag: '🇩🇪' },
  { id: 'spanish',    label: 'Spanish',      flag: '🇪🇸' },
  { id: 'french',     label: 'French',       flag: '🇫🇷' },
  { id: 'italian',    label: 'Italian',      flag: '🇮🇹' },
  { id: 'japanese',   label: 'Japanese',     flag: '🇯🇵' },
  { id: 'korean',     label: 'Korean',       flag: '🇰🇷' },
  { id: 'arabic',     label: 'Arabic',       flag: '🇸🇦' },
  { id: 'turkish',    label: 'Turkish',      flag: '🇹🇷' },
  { id: 'swedish',    label: 'Swedish',      flag: '🇸🇪' },
];

export function decodeVoiceName(str = '') {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export let JSON2VIDEO_VOICES = [];
export let ADMIN_CUSTOM_VOICES = [];
let loadPromise = null;

export function setAdminCustomVoices(list = []) {
  ADMIN_CUSTOM_VOICES = Array.isArray(list) ? list : [];
  ADMIN_CUSTOM_VOICES.forEach(v => {
    if (v?.id) VOICE_LOOKUP_MAP.set(String(v.id).toLowerCase(), v);
    if (v?.elevenLabsId) VOICE_LOOKUP_MAP.set(String(v.elevenLabsId).toLowerCase(), v);
  });
}

export async function loadJson2VideoVoices() {
  if (JSON2VIDEO_VOICES.length > 0) return JSON2VIDEO_VOICES;
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const res = await fetch('/data/json2videoVoices.json');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            JSON2VIDEO_VOICES = data.map(v => ({
              ...v,
              name: decodeVoiceName(v.name),
              color: v.color || CAT_COLORS[v.category] || '#6366F1',
              source: 'json2video',
              provider: v.provider || 'elevenlabs',
              elevenLabsId: v.elevenLabsId || (v.provider !== 'azure' ? v.id : '')
            }));
            JSON2VIDEO_VOICES.forEach(v => {
              if (v.id) VOICE_LOOKUP_MAP.set(String(v.id).toLowerCase(), v);
              if (v.elevenLabsId) VOICE_LOOKUP_MAP.set(String(v.elevenLabsId).toLowerCase(), v);
            });
          }
        }
      } catch (err) {
        console.warn('[Voices] Failed to lazy-load JSON2Video voices catalog:', err.message);
      }
      return JSON2VIDEO_VOICES;
    })();
  }
  return loadPromise;
}

export const VOICES = [
  // ─── 🔥 VIRAL SHORTS ─────────────────────────────────────────────
  {
    id: 'adam',
    name: 'Adam',
    elevenLabsId: 'pNInz6obpgDQGcFmaJgB',
    badge: '🔥 Trending',
    tag: 'Dominant & Firm',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'viral',
    tone: 'Dark, commanding, gravitas, intense',
    sampleText: 'Deep in the Bermuda Triangle, five planes vanished into thin air without a single trace.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/pNInz6obpgDQGcFmaJgB/2dd3e72c-4b37-4115-82c4-4e21a9b4e6b0.mp3',
    stability: 0.75,
    clarity: 0.85,
    bestFor: ['Mystery', 'Horror', 'Space', 'War Stories', 'Social Media'],
    color: '#6366F1'
  },
  {
    id: 'laura',
    name: 'Laura',
    elevenLabsId: 'FGY2WhTYpPnrIDTdsKH5',
    badge: '🔥 Viral',
    tag: 'Enthusiast & Quirky',
    gender: 'Female',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Young',
    category: 'viral',
    tone: 'Bright, energetic, quirky, enthusiastic',
    sampleText: 'You won\'t believe what scientists just discovered hiding under Antarctica\'s ice sheets!',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/FGY2WhTYpPnrIDTdsKH5/67341759-ad0b-45ef-8fd3-4e2f1ad513f8.mp3',
    stability: 0.65,
    clarity: 0.82,
    bestFor: ['Trending Facts', 'Social Media', 'Explainers', 'Pop Culture'],
    color: '#F43F5E'
  },
  {
    id: 'liam',
    name: 'Liam',
    elevenLabsId: 'TX3LPaxmHKxFdv7VOQHJ',
    badge: '🔥 Creator',
    tag: 'Energetic Creator',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Young',
    category: 'viral',
    tone: 'Fast, energetic, confident, creator-optimized',
    sampleText: 'Three things you need to know about AI that nobody is talking about right now.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/TX3LPaxmHKxFdv7VOQHJ/63148f96-95c2-4d72-a9c9-2acff3620211.mp3',
    stability: 0.7,
    clarity: 0.85,
    bestFor: ['Tech', 'AI', 'Startups', 'Social Media', 'Listicles'],
    color: '#10B981'
  },
  {
    id: 'brian',
    name: 'Brian',
    elevenLabsId: 'nPczCjzI2devNBz1zQrb',
    badge: '🔥 Deep',
    tag: 'Deep & Comforting',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'viral',
    tone: 'Deep, warm, smooth, trustworthy',
    sampleText: 'The last thing he saw before waking up in the hospital was a blinding white light.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/nPczCjzI2devNBz1zQrb/8b350437-7df9-4e72-9cc0-448e6a62b742.mp3',
    stability: 0.78,
    clarity: 0.88,
    bestFor: ['Dark Stories', 'True Crime', 'Viral Shorts', 'Narration'],
    color: '#1E40AF'
  },

  // ─── 📖 STORYTELLING ──────────────────────────────────────────────
  {
    id: 'george',
    name: 'George',
    elevenLabsId: 'JBFqnCBsd6RMkjVDRZzb',
    badge: '📖 Classic',
    tag: 'Warm Storyteller',
    gender: 'Male',
    accent: 'british',
    flag: '🇬🇧 British',
    age: 'Middle-Aged',
    category: 'storytelling',
    tone: 'Warm, authoritative, narrative, profound',
    sampleText: 'Two thousand years ago, two different civilizations clashed in an epic war of elements.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/JBFqnCBsd6RMkjVDRZzb/e6206d1a-0721-4787-aafb-06a6e705cac5.mp3',
    stability: 0.85,
    clarity: 0.92,
    bestFor: ['Ancient History', 'Mythology', 'Documentaries', 'Nature'],
    color: '#8B5CF6'
  },
  {
    id: 'daniel',
    name: 'Daniel',
    elevenLabsId: 'onwK4e9ZLuTAKqWW03F9',
    badge: '📖 Broadcaster',
    tag: 'Steady Broadcaster',
    gender: 'Male',
    accent: 'british',
    flag: '🇬🇧 British',
    age: 'Middle-Aged',
    category: 'storytelling',
    tone: 'Authoritative, calm, measured, professional',
    sampleText: 'On October 9th, 2024, Ratan Tata woke up not knowing it would be his final day on Earth.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/onwK4e9ZLuTAKqWW03F9/7eee0236-1a72-4b86-b303-5dcadc007571.mp3',
    stability: 0.8,
    clarity: 0.9,
    bestFor: ['Biographies', 'History', 'News', 'Documentaries'],
    color: '#3B82F6'
  },
  {
    id: 'lily',
    name: 'Lily',
    elevenLabsId: 'pFZP5JQG7iQjIQuC4Bku',
    badge: '📖 Actress',
    tag: 'Velvety Actress',
    gender: 'Female',
    accent: 'british',
    flag: '🇬🇧 British',
    age: 'Middle-Aged',
    category: 'storytelling',
    tone: 'Velvety, dramatic, expressive, theatrical',
    sampleText: 'In a tiny village in England, an old woman discovered something that shook the entire world.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/pFZP5JQG7iQjIQuC4Bku/d10f7534-11f9-41b0-b7a0-1edc34a34a20.mp3',
    stability: 0.78,
    clarity: 0.88,
    bestFor: ['Fantasy', 'Fairy Tales', 'Drama', 'Audiobooks'],
    color: '#A855F7'
  },

  // ─── 💬 CONVERSATIONAL ────────────────────────────────────────────
  {
    id: 'roger',
    name: 'Roger',
    elevenLabsId: 'CwhRBWXzGAHq8TQ4Fs17',
    badge: '💬 Casual',
    tag: 'Laid-Back & Casual',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'conversational',
    tone: 'Relaxed, conversational, natural, easy-going',
    sampleText: 'So here\'s the thing about productivity that most people get completely wrong.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/CwhRBWXzGAHq8TQ4Fs17/e99c6b41-df21-4e6f-b182-4b79fdd1a13d.mp3',
    stability: 0.75,
    clarity: 0.85,
    bestFor: ['Podcasts', 'Vlogs', 'Commentary', 'Casual'],
    color: '#0EA5E9'
  },
  {
    id: 'charlie',
    name: 'Charlie',
    elevenLabsId: 'IKne3meq5aSn9XLyUdCD',
    badge: '💬 Aussie',
    tag: 'Deep & Confident',
    gender: 'Male',
    accent: 'australian',
    flag: '🇦🇺 Australian',
    age: 'Young',
    category: 'conversational',
    tone: 'Deep, confident, smooth, charming',
    sampleText: 'Hey! Look at me, I am a talking pineapple and today I am escaping the supermarket!',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/IKne3meq5aSn9XLyUdCD/102de6f2-22ed-43e0-a1f1-111fa75c5481.mp3',
    stability: 0.7,
    clarity: 0.85,
    bestFor: ['Comedy', 'Adventure', 'Casual', 'Travel'],
    color: '#F59E0B'
  },
  {
    id: 'river',
    name: 'River',
    elevenLabsId: 'SAz9YHcvj6GT2YYXdXww',
    badge: '💬 Neutral',
    tag: 'Relaxed & Neutral',
    gender: 'Non-Binary',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'conversational',
    tone: 'Balanced, calming, neutral, clear',
    sampleText: 'Here are five things about the universe that will completely change your perspective on life.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/SAz9YHcvj6GT2YYXdXww/fa98e3c3-2a58-4e2e-a794-354a2c4c26a7.mp3',
    stability: 0.8,
    clarity: 0.9,
    bestFor: ['Wellness', 'Meditation', 'Explainers', 'ASMR'],
    color: '#14B8A6'
  },
  {
    id: 'will',
    name: 'Will',
    elevenLabsId: 'bIHbv24MWmeRgasZH58o',
    badge: '💬 Optimist',
    tag: 'Relaxed Optimist',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Young',
    category: 'conversational',
    tone: 'Relaxed, warm, optimistic, friendly',
    sampleText: 'If you do these three things every morning, your productivity will skyrocket. Trust me.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/bIHbv24MWmeRgasZH58o/8caf8f5f-5e6f-4c2b-b25d-5765bac1e693.mp3',
    stability: 0.72,
    clarity: 0.85,
    bestFor: ['Motivation', 'Self-Help', 'Lifestyle', 'Vlogs'],
    color: '#22C55E'
  },
  {
    id: 'jessica',
    name: 'Jessica',
    elevenLabsId: 'cgSgspJ2msm6clMCkdW9',
    badge: '💬 Bright',
    tag: 'Playful & Bright',
    gender: 'Female',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Young',
    category: 'conversational',
    tone: 'Playful, bright, bubbly, conversational',
    sampleText: 'Okay wait, you need to hear this story. It literally changed how I see everything.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/cgSgspJ2msm6clMCkdW9/56a97bf8-b69b-448f-846c-c3571d5c8e1e.mp3',
    stability: 0.68,
    clarity: 0.88,
    bestFor: ['Gen-Z', 'Pop Culture', 'Gossip', 'Social Media'],
    color: '#F472B6'
  },
  {
    id: 'eric',
    name: 'Eric',
    elevenLabsId: 'cjVigY5qzO86Huf0OWal',
    badge: '💬 Smooth',
    tag: 'Smooth & Trustworthy',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'conversational',
    tone: 'Smooth, calm, trustworthy, professional',
    sampleText: 'The numbers don\'t lie. This company went from zero to a billion in eighteen months.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/cjVigY5qzO86Huf0OWal/4a6e0431-f4e5-4d27-a1f5-4c0b82be2a12.mp3',
    stability: 0.82,
    clarity: 0.9,
    bestFor: ['Business', 'Finance', 'Corporate', 'Explainers'],
    color: '#0EA5E9'
  },
  {
    id: 'chris',
    name: 'Chris',
    elevenLabsId: 'iP95p4xoKVk53GoZ742B',
    badge: '💬 Charming',
    tag: 'Charming & Charismatic',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'conversational',
    tone: 'Charming, smooth, charismatic, engaging',
    sampleText: 'Let me tell you about the most fascinating experiment in psychology you\'ve never heard of.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/iP95p4xoKVk53GoZ742B/22e5eb47-4178-4e31-adbe-0ebc05df3f18.mp3',
    stability: 0.75,
    clarity: 0.87,
    bestFor: ['Podcasts', 'Interviews', 'Commentary', 'Culture'],
    color: '#6366F1'
  },

  // ─── 📚 EDUCATIONAL ───────────────────────────────────────────────
  {
    id: 'alice',
    name: 'Alice',
    elevenLabsId: 'Xb7hH8MSUJpSbSDYk0k2',
    badge: '📚 Educator',
    tag: 'Clear Educator',
    gender: 'Female',
    accent: 'british',
    flag: '🇬🇧 British',
    age: 'Middle-Aged',
    category: 'educational',
    tone: 'Clear, confident, educational, precise',
    sampleText: 'The quantum realm operates by rules that seem to defy everything we know about reality.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/Xb7hH8MSUJpSbSDYk0k2/bd6b5e30-1ed5-429a-9dde-7af33e2d8901.mp3',
    stability: 0.82,
    clarity: 0.95,
    bestFor: ['Science', 'Educational', 'Technology', 'Explainers'],
    color: '#2563EB'
  },
  {
    id: 'matilda',
    name: 'Matilda',
    elevenLabsId: 'XrExE9yKIg1WjnnlVkGX',
    badge: '📚 Professional',
    tag: 'Warm Professional',
    gender: 'Female',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'educational',
    tone: 'Warm, professional, measured, knowledgeable',
    sampleText: 'Understanding compound interest is the single most important financial lesson of your life.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/XrExE9yKIg1WjnnlVkGX/b3c25faa-ddde-4e88-a04e-0dcab7a0e687.mp3',
    stability: 0.8,
    clarity: 0.92,
    bestFor: ['Finance', 'Educational', 'Courses', 'Corporate'],
    color: '#7C3AED'
  },
  {
    id: 'bella',
    name: 'Bella',
    elevenLabsId: 'hpp4J3VqNfWAUOO0d1Us',
    badge: '📚 Bright',
    tag: 'Professional & Bright',
    gender: 'Female',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'educational',
    tone: 'Bright, professional, clear, confident',
    sampleText: 'Today we\'re breaking down the five psychological triggers that make content go viral.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/hpp4J3VqNfWAUOO0d1Us/47569d6d-12ee-4b86-8e55-1c1c8a12ba3a.mp3',
    stability: 0.78,
    clarity: 0.9,
    bestFor: ['Marketing', 'Courses', 'Presentations', 'How-To'],
    color: '#EC4899'
  },

  // ─── 📺 ENTERTAINMENT ─────────────────────────────────────────────
  {
    id: 'sarah',
    name: 'Sarah',
    elevenLabsId: 'EXAVITQu4vr4xnSDxMaL',
    badge: '📺 Star',
    tag: 'Mature & Reassuring',
    gender: 'Female',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Young',
    category: 'entertainment',
    tone: 'Mature, reassuring, warm, engaging',
    sampleText: 'Imagine giving away every single rupee you own and leaving only courage for your future.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/EXAVITQu4vr4xnSDxMaL/04b22c97-8f9e-4b0a-b2a5-4e53e3f4b5a2.mp3',
    stability: 0.82,
    clarity: 0.95,
    bestFor: ['Emotional', 'Biographies', 'Culture', 'Entertainment TV'],
    color: '#F472B6'
  },
  {
    id: 'bill',
    name: 'Bill',
    elevenLabsId: 'pqHfZKP75CvOlQylNhV4',
    badge: '📺 Wise',
    tag: 'Wise & Mature',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Senior',
    category: 'entertainment',
    tone: 'Wise, gravelly, mature, authoritative',
    sampleText: 'After fifty years in this business, let me tell you the one truth nobody wants to admit.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/pqHfZKP75CvOlQylNhV4/d8eb548e-f8ec-41fd-9f6e-1c3e8cbb9e39.mp3',
    stability: 0.85,
    clarity: 0.82,
    bestFor: ['Advertisements', 'Narration', 'Legacy Stories', 'Wisdom'],
    color: '#64748B'
  },

  // ─── 🎭 CHARACTERS ────────────────────────────────────────────────
  {
    id: 'callum',
    name: 'Callum',
    elevenLabsId: 'N2lVS1w4EtoT3dr4eOWO',
    badge: '🎭 Trickster',
    tag: 'Husky Trickster',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Middle-Aged',
    category: 'characters',
    tone: 'Husky, mischievous, character-driven, animated',
    sampleText: 'The potion was bubbling, the clock was ticking, and the wizard had exactly one chance.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/N2lVS1w4EtoT3dr4eOWO/ac833bd8-ffda-4938-8c97-53ea5bf7fef8.mp3',
    stability: 0.65,
    clarity: 0.8,
    bestFor: ['Animation', 'Fantasy', 'Gaming', 'Characters'],
    color: '#F97316'
  },
  {
    id: 'harry',
    name: 'Harry',
    elevenLabsId: 'SOYHLrjzK2X1ezoPC6cr',
    badge: '🎭 Warrior',
    tag: 'Fierce Warrior',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 American',
    age: 'Young',
    category: 'characters',
    tone: 'Fierce, intense, aggressive, warrior-like',
    sampleText: 'The enemy fleet was approaching. We had exactly seventeen minutes to prepare for impact.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/SOYHLrjzK2X1ezoPC6cr/86c2e3cc-16b2-4a26-966a-67e6de3e7df0.mp3',
    stability: 0.7,
    clarity: 0.82,
    bestFor: ['War', 'Action', 'Military', 'Gaming'],
    color: '#DC2626'
  },

  // ─── 🇮🇳 CUSTOM INDIAN VOICES (Mapped to ElevenLabs voices) ──────
  {
    id: 'aarav',
    name: 'Aarav',
    elevenLabsId: 'TX3LPaxmHKxFdv7VOQHJ', // Maps to Liam (energetic young male)
    badge: '🇮🇳 Viral India',
    tag: 'Energetic Hinglish',
    gender: 'Male',
    accent: 'indian',
    flag: '🇮🇳 Indian',
    age: 'Young',
    category: 'viral',
    tone: 'Fast-paced, engaging, curious, modern',
    sampleText: 'Kya aapko pata hai ki duniya ka sabse bada mystery island asal mein gayab ho chuka hai?',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/TX3LPaxmHKxFdv7VOQHJ/63148f96-95c2-4d72-a9c9-2acff3620211.mp3',
    stability: 0.7,
    clarity: 0.85,
    bestFor: ['Trending Facts', 'Hinglish Shorts', 'Tech & AI', 'Money'],
    color: '#10B981'
  },
  {
    id: 'priya',
    name: 'Priya',
    elevenLabsId: 'EXAVITQu4vr4xnSDxMaL', // Maps to Sarah (warm, expressive female)
    badge: '🇮🇳 Modern',
    tag: 'Modern Indian',
    gender: 'Female',
    accent: 'indian',
    flag: '🇮🇳 Indian',
    age: 'Young',
    category: 'entertainment',
    tone: 'Expressive, clear, friendly, articulate',
    sampleText: 'Imagine giving away every single rupee you own and leaving only courage for your future.',
    previewUrl: 'https://storage.googleapis.com/eleven-public-prod/premade/voices/EXAVITQu4vr4xnSDxMaL/04b22c97-8f9e-4b0a-b2a5-4e53e3f4b5a2.mp3',
    stability: 0.82,
    clarity: 0.95,
    bestFor: ['Emotional', 'Educational', 'Mythology', 'Culture'],
    color: '#F472B6',
    tier: 'free',
    provider: 'elevenlabs',
    source: 'json2video',
    language: 'Hindi'
  },
  // ─── 🇮🇳 FEATURED HINDI STORYTELLERS & AZURE NEURAL HEROES ──────────────────
  {
    id: 'hi-IN-MadhurNeural',
    name: 'Madhur (Azure Neural HD)',
    elevenLabsId: '',
    badge: '🇮🇳 Free Neural HD',
    category: 'storytelling',
    tier: 'free',
    freeAllowed: true,
    provider: 'azure',
    gender: 'Male',
    accent: 'indian',
    flag: '🇮🇳 Hindi',
    tagline: 'Zero-Cost Crisp Microsoft Azure Hindi Male Narrator',
    description: 'Clean studio Hindi male narration included free on every BangAI plan.',
    sampleText: 'ये कहानी आपके रोंगटे खड़े कर देगी, इसे अंत तक ज़रूर सुनें।',
    color: '#F97316',
    source: 'json2video',
    language: 'Hindi'
  },
  {
    id: 'hi-IN-SwaraNeural',
    name: 'Swara (Azure Neural HD)',
    elevenLabsId: '',
    badge: '🇮🇳 Free Neural HD',
    category: 'storytelling',
    tier: 'free',
    freeAllowed: true,
    provider: 'azure',
    gender: 'Female',
    accent: 'indian',
    flag: '🇮🇳 Hindi',
    tagline: 'Expressive Zero-Cost Azure Hindi Female Storyteller',
    description: 'Warm, articulate Hindi female neural voice included on Free tier.',
    sampleText: 'क्या आप जानते हैं कि इतिहास का सबसे बड़ा रहस्य यहीं छुपा था?',
    color: '#EC4899',
    source: 'json2video',
    language: 'Hindi'
  },
  {
    id: 'en-US-AriaNeural',
    name: 'Aria (Azure Neural HD)',
    elevenLabsId: '',
    badge: '⚡ Free Neural HD',
    category: 'viral',
    tier: 'free',
    freeAllowed: true,
    provider: 'azure',
    gender: 'Female',
    accent: 'american',
    flag: '🇺🇸 English',
    tagline: 'Crisp Expressive US Female Studio Neural Voice',
    description: 'High-clarity Microsoft Azure neural narrator for viral English Shorts.',
    sampleText: 'Stop scrolling right now because nobody told you about this hidden feature.',
    color: '#6366F1',
    source: 'json2video',
    language: 'English'
  },
  {
    id: 'en-US-GuyNeural',
    name: 'Guy (Azure Neural HD)',
    elevenLabsId: '',
    badge: '⚡ Free Neural HD',
    category: 'conversational',
    tier: 'free',
    freeAllowed: true,
    provider: 'azure',
    gender: 'Male',
    accent: 'american',
    flag: '🇺🇸 English',
    tagline: 'Authoritative American News & Shorts Narrator',
    description: 'Natural US male Azure neural voice included free on all plans.',
    sampleText: 'Three breakthroughs changed artificial intelligence forever inside forty-eight hours.',
    color: '#10B981',
    source: 'json2video',
    language: 'English'
  },
  {
    id: 'MbS9nsh44HIwAcjGIOe2',
    elevenLabsId: 'MbS9nsh44HIwAcjGIOe2',
    name: 'Aaditya K (Hindi Deep)',
    badge: '🇮🇳 Starter Story',
    category: 'storytelling',
    tier: 'starter',
    freeAllowed: true,
    provider: 'elevenlabs',
    gender: 'Male',
    accent: 'indian',
    flag: '🇮🇳 Hindi',
    tagline: 'Deep Resonant Hindi Storyteller for Viral Islamic & Lore Shorts',
    description: 'Rich cinematic Hindi voice tuned for storytelling & suspense.',
    sampleText: 'रात के ठीक तीन बजे जब पूरा शहर सो रहा था, तब यह रहस्य सामने आया।',
    color: '#8B5CF6',
    source: 'json2video',
    language: 'Hindi'
  },
  {
    id: '4TtQOFdD5CTAMJR5jZen',
    elevenLabsId: '4TtQOFdD5CTAMJR5jZen',
    name: 'Aarush (Hindi Warm)',
    badge: '🇮🇳 Starter Creator',
    category: 'viral',
    tier: 'starter',
    freeAllowed: true,
    provider: 'elevenlabs',
    gender: 'Male',
    accent: 'indian',
    flag: '🇮🇳 Hindi',
    tagline: 'Energetic Modern Hindi & Hinglish Shorts Voice',
    description: 'Clean expressive delivery for Hindi reels, facts & motivation.',
    sampleText: 'आज के इस वीडियो में हम जानेंगे वह तीन आदतें जो आपकी ज़िंदगी बदल सकती हैं।',
    color: '#6366F1',
    source: 'json2video',
    language: 'Hindi'
  },
  {
    id: 'ZP395Tqu6ul3fSRx4wAj',
    elevenLabsId: 'ZP395Tqu6ul3fSRx4wAj',
    name: 'Bharadwaj - Deep, Immersive Narrator',
    badge: '🇮🇳 Kannada #1',
    category: 'storytelling',
    tier: 'free',
    freeAllowed: true,
    provider: 'elevenlabs',
    gender: 'Male',
    accent: 'indian',
    flag: '🇮🇳 Kannada',
    tagline: 'Deep Native Kannada Narrator for Survival & Science 3D Shorts',
    description: 'Authoritative, gripping Kannada studio narration ideal for survival simulations and science breakdowns.',
    sampleText: 'ಕಾರ್ ನೀರಲ್ಲಿ ಮುಳುಗಿದ್ರೆ ನೀವು ಹೇಗೆ ಬದುಕುಳಿಯುತ್ತೀರಾ?',
    color: '#10B981',
    source: 'json2video',
    language: 'Kannada'
  },
  {
    id: 'kn-IN-GaganNeural',
    elevenLabsId: '',
    name: 'Gagan (Kannada Neural HD)',
    badge: '🇮🇳 Kannada Free HD',
    category: 'storytelling',
    tier: 'free',
    freeAllowed: true,
    provider: 'azure',
    gender: 'Male',
    accent: 'indian',
    flag: '🇮🇳 Kannada',
    tagline: 'Clear Microsoft Azure Neural Male Kannada Narrator',
    description: 'Crisp zero-credit Azure Neural voice tuned for native Kannada explainer Shorts.',
    sampleText: 'ಕನ್ನಡದಲ್ಲಿ ವಿಜ್ಞಾನ ಮತ್ತು ಬದುಕುಳಿಯುವ ಕಥೆಗಳು.',
    color: '#059669',
    source: 'json2video',
    language: 'Kannada'
  },
  {
    id: 'kn-IN-SapnaNeural',
    elevenLabsId: '',
    name: 'Sapna (Kannada Neural HD)',
    badge: '🇮🇳 Kannada Free HD',
    category: 'storytelling',
    tier: 'free',
    freeAllowed: true,
    provider: 'azure',
    gender: 'Female',
    accent: 'indian',
    flag: '🇮🇳 Kannada',
    tagline: 'Clear Microsoft Azure Neural Female Kannada Narrator',
    description: 'Natural expressive Azure Neural female voice for Kannada storytelling.',
    sampleText: 'ಕನ್ನಡದಲ್ಲಿ ರೋಚಕ ವಿಜ್ಞಾನದ ಸತ್ಯಗಳು.',
    color: '#0D9488',
    source: 'json2video',
    language: 'Kannada'
  }
];

// Helper to get all voices cleanly deduplicated (Admin Custom -> Hero Core/Azure/Hindi -> Full 23.8K JSON2Video Library)
export function getAllVoices() {
  const seen = new Set();
  const out = [];
  const pushList = (arr, defaultTier = 'free', isHero = false) => {
    for (const v of arr || []) {
      if (!v || !v.id) continue;
      const canon = String(v.id).toLowerCase();
      if (seen.has(canon)) continue;
      seen.add(canon);
      out.push({
        ...v,
        tier: v.tier || defaultTier,
        isHero,
        freeAllowed: v.freeAllowed !== false && v.tier !== 'vip',
        provider: v.provider || (v.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(v.id) ? 'azure' : 'elevenlabs'),
        source: v.source || 'json2video',
        language: v.language || (v.accent === 'indian' ? 'Hindi' : 'English')
      });
    }
  };
  pushList(ADMIN_CUSTOM_VOICES, 'starter', true);
  pushList(VOICES, 'free', true);
  pushList(JSON2VIDEO_VOICES, 'pro', false);
  return out;
}

// Fast Map for instant ID lookup
const VOICE_LOOKUP_MAP = new Map();
VOICES.forEach(v => {
  VOICE_LOOKUP_MAP.set(v.id.toLowerCase(), v);
  if (v.elevenLabsId) VOICE_LOOKUP_MAP.set(v.elevenLabsId.toLowerCase(), v);
});

export function getVoiceById(id) {
  if (!id) return null;
  let query = String(id).trim();
  if (query.toLowerCase().startsWith('json2video:')) {
    const parts = query.split(':');
    if (parts[1]) query = parts[1].trim();
  }
  const key = query.toLowerCase();
  const hit = VOICE_LOOKUP_MAP.get(key) ||
    ADMIN_CUSTOM_VOICES.find(v => v.id?.toLowerCase() === key || v.elevenLabsId?.toLowerCase() === key) ||
    VOICES.find(v => v.id?.toLowerCase() === key || v.elevenLabsId?.toLowerCase() === key) ||
    JSON2VIDEO_VOICES.find(v => v.id?.toLowerCase() === key || v.elevenLabsId?.toLowerCase() === key) ||
    null;
  return hit ? { ...hit, name: decodeVoiceName(hit.name) } : null;
}

export function filterVoices({
  provider = 'all',
  tier = 'all',
  category = 'all',
  language = 'all',
  accent = 'all',
  gender = 'all',
  search = '',
  includeVip = false,
  limit = 50,
  offset = 0
} = {}) {
  const list = getAllVoices();
  const query = search.trim().toLowerCase();

  const filtered = list.filter(v => {
    if (!includeVip && (v.freeAllowed === false || v.tier === 'vip')) return false;
    if (provider === 'free_tier' && v.tier !== 'free') return false;
    if (provider === 'azure' && v.provider !== 'azure') return false;
    if (provider === 'elevenlabs' && v.provider !== 'elevenlabs') return false;
    if (provider === 'json2video' && v.isHero) return false;
    if (tier !== 'all' && v.tier !== tier) return false;
    if (category !== 'all' && v.category !== category) return false;
    if (gender !== 'all' && v.gender && v.gender.toLowerCase() !== gender.toLowerCase()) return false;
    if (language !== 'all') {
      const vLang = v.language || 'English';
      if (vLang.toLowerCase() !== language.toLowerCase()) return false;
    }
    if (accent !== 'all') {
      const vAcc = v.accent || '';
      if (!vAcc.toLowerCase().includes(accent.toLowerCase())) return false;
    }
    if (query) {
      const matchName = v.name && v.name.toLowerCase().includes(query);
      const matchId = v.id && v.id.toLowerCase().includes(query);
      const matchDesc = v.description && v.description.toLowerCase().includes(query);
      const matchTag = v.tag && v.tag.toLowerCase().includes(query);
      const matchLang = v.language && v.language.toLowerCase().includes(query);
      const matchBadge = v.badge && v.badge.toLowerCase().includes(query);
      if (!matchName && !matchId && !matchDesc && !matchTag && !matchLang && !matchBadge) return false;
    }
    return true;
  });

  return {
    total: filtered.length,
    voices: filtered.slice(offset, offset + limit),
    hasMore: offset + limit < filtered.length
  };
}

