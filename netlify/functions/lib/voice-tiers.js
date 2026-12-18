import fs from 'fs';
import { getDb } from '../db.js';

export const DEFAULT_VOICE_MODEL = 'elevenlabs-v4';
export const ELEVENLABS_VOICE_MODELS = [
  'elevenlabs-v4',
  'elevenlabs-v3',
  'elevenlabs-flash-v2-5',
  'elevenlabs-v2'
];
export const ALL_VOICE_MODELS = [...ELEVENLABS_VOICE_MODELS, 'azure'];
export const AUDIO_TAG_CAPABLE_MODELS = new Set(['elevenlabs-v4', 'elevenlabs-v3']);

export const VOICE_MODEL_CATALOG = [
  {
    id: 'elevenlabs-v4',
    label: 'ElevenLabs v4 (Expressive + Audio Tags)',
    shortLabel: 'ElevenLabs v4',
    provider: 'elevenlabs',
    supportsAudioTags: true,
    isDefault: true,
    description: 'Latest JSON2Video flagship voice model with inline emotional Audio Tags ([whispering], [tense], [excited], [sighs]).'
  },
  {
    id: 'elevenlabs-v3',
    label: 'ElevenLabs v3 (Expressive + Audio Tags)',
    shortLabel: 'ElevenLabs v3',
    provider: 'elevenlabs',
    supportsAudioTags: true,
    isDefault: false,
    description: 'Expressive multilingual synthesis with inline Audio Tag emotion cues.'
  },
  {
    id: 'elevenlabs-flash-v2-5',
    label: 'ElevenLabs Flash v2.5 (Ultra Fast)',
    shortLabel: 'Flash v2.5',
    provider: 'elevenlabs',
    supportsAudioTags: false,
    isDefault: false,
    description: 'Ultra-low latency voice synthesis (Audio Tags automatically stripped).'
  },
  {
    id: 'elevenlabs-v2',
    label: 'ElevenLabs Multilingual v2 (Classic)',
    shortLabel: 'Multilingual v2',
    provider: 'elevenlabs',
    supportsAudioTags: false,
    isDefault: false,
    description: 'Legacy multilingual model for backward compatibility (Audio Tags automatically stripped).'
  },
  {
    id: 'azure',
    label: 'Azure Neural HD (Auto for Neural Voices)',
    shortLabel: 'Azure Neural',
    provider: 'azure',
    supportsAudioTags: false,
    isDefault: false,
    description: 'Microsoft Azure Neural HD voices (automatically selected for Neural voice IDs).'
  }
];

export function parseAudioTagsFlag(val, fallback = true) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(s)) return false;
  if (['true', '1', 'yes', 'on'].includes(s)) return true;
  return fallback;
}

export function stripAudioTags(text) {
  return String(text || '')
    .replace(/\s*\[[a-zA-Z][a-zA-Z0-9\s,'\-]{0,42}\]\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?;:\u0964])/g, '$1')
    .trim();
}

export function resolveVoiceModel(requestedModel = null, voiceIdOrProvider = null) {
  const hint = String(voiceIdOrProvider || '').trim();
  const hintLower = hint.toLowerCase();
  if (hintLower === 'azure' || isAzureVoiceId(hint)) {
    return 'azure';
  }
  const req = String(requestedModel || '').trim().toLowerCase();
  if (ELEVENLABS_VOICE_MODELS.includes(req)) {
    return req;
  }
  return DEFAULT_VOICE_MODEL;
}

export function supportsAudioTags(voiceModel = DEFAULT_VOICE_MODEL, enableAudioTags = true) {
  const enabled = parseAudioTagsFlag(enableAudioTags, true);
  if (!enabled) return false;
  return AUDIO_TAG_CAPABLE_MODELS.has(String(voiceModel || '').trim().toLowerCase());
}

export function prepareTtsText(text, { voiceModel = DEFAULT_VOICE_MODEL, enableAudioTags = true } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  return supportsAudioTags(voiceModel, enableAudioTags) ? raw : stripAudioTags(raw);
}

export const CORE_HERO_VOICES = [
  { slug: 'adam', id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', provider: 'elevenlabs', category: 'viral', gender: 'Male', language: 'English', accent: 'American', badge: 'Trending', useCase: 'Viral Hooks & Narration', flag: '🇺🇸 English' },
  { slug: 'laura', id: 'FGY2WhTYpPnrIDTdsKH5', name: 'Laura', provider: 'elevenlabs', category: 'viral', gender: 'Female', language: 'English', accent: 'American', badge: 'Viral', useCase: 'Social Media & Stories', flag: '🇺🇸 English' },
  { slug: 'liam', id: 'TX3LPaxmHKxFdv7VOQHJ', name: 'Liam', provider: 'elevenlabs', category: 'viral', gender: 'Male', language: 'English', accent: 'American', badge: 'Creator', useCase: 'Fast Shorts Narration', flag: '🇺🇸 English' },
  { slug: 'brian', id: 'nPczCjzI2devNBz1zQrb', name: 'Brian', provider: 'elevenlabs', category: 'viral', gender: 'Male', language: 'English', accent: 'American', badge: 'Deep', useCase: 'Authority & Finance', flag: '🇺🇸 English' },
  { slug: 'george', id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'English', accent: 'British', badge: 'Classic', useCase: 'Documentary & Lore', flag: '🇬🇧 British' },
  { slug: 'daniel', id: 'onwK4e9ZLuTAKqWW03F9', name: 'Daniel', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'English', accent: 'British', badge: 'Broadcaster', useCase: 'News & Tech Facts', flag: '🇬🇧 British' },
  { slug: 'lily', id: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily', provider: 'elevenlabs', category: 'storytelling', gender: 'Female', language: 'English', accent: 'British', badge: 'Actress', useCase: 'Dramatic Storytelling', flag: '🇬🇧 British' },
  { slug: 'sarah', id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', provider: 'elevenlabs', category: 'entertainment', gender: 'Female', language: 'English', accent: 'American', badge: 'Warm', useCase: 'Lifestyle & Explainer', flag: '🇺🇸 English' },
  { slug: 'jessica', id: 'cgSgspJ2msm6clMCkdW9', name: 'Jessica', provider: 'elevenlabs', category: 'conversational', gender: 'Female', language: 'English', accent: 'American', badge: 'Bright', useCase: 'Casual & UGC', flag: '🇺🇸 English' },
  { slug: 'roger', id: 'CwhRBWXzGAHq8TQ4Fs17', name: 'Roger', provider: 'elevenlabs', category: 'conversational', gender: 'Male', language: 'English', accent: 'American', badge: 'Casual', useCase: 'Relatable Commentary', flag: '🇺🇸 English' },
  { slug: 'rachel', id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', provider: 'elevenlabs', category: 'conversational', gender: 'Female', language: 'English', accent: 'American', badge: 'Studio Classic', useCase: 'Clear Narration', flag: '🇺🇸 English' },
  { slug: 'charlie', id: 'IKne3meq5aSn9XLyUdCD', name: 'Charlie', provider: 'elevenlabs', category: 'conversational', gender: 'Male', language: 'English', accent: 'Australian', badge: 'Aussie', useCase: 'Friendly Conversational', flag: '🇦🇺 Aussie' },
  { slug: 'river', id: 'SAz9YHcvj6GT2YYXdXww', name: 'River', provider: 'elevenlabs', category: 'conversational', gender: 'Female', language: 'English', accent: 'American', badge: 'Neutral', useCase: 'Calm Narration', flag: '🇺🇸 English' },
  { slug: 'will', id: 'bIHbv24MWmeRgasZH58o', name: 'Will', provider: 'elevenlabs', category: 'conversational', gender: 'Male', language: 'English', accent: 'American', badge: 'Optimist', useCase: 'Motivational & Chill', flag: '🇺🇸 English' },
  { slug: 'eric', id: 'cjVigY5qzO86Huf0OWal', name: 'Eric', provider: 'elevenlabs', category: 'conversational', gender: 'Male', language: 'English', accent: 'American', badge: 'Smooth', useCase: 'Tutorial & Trustworthy', flag: '🇺🇸 English' },
  { slug: 'chris', id: 'iP95p4xoKVk53GoZ742B', name: 'Chris', provider: 'elevenlabs', category: 'conversational', gender: 'Male', language: 'English', accent: 'American', badge: 'Charming', useCase: 'Casual Stories', flag: '🇺🇸 English' },
  { slug: 'alice', id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice', provider: 'elevenlabs', category: 'educational', gender: 'Female', language: 'English', accent: 'British', badge: 'Educator', useCase: 'Science & Explainers', flag: '🇬🇧 British' },
  { slug: 'matilda', id: 'XrExE9yKIg1WjnnlVkGX', name: 'Matilda', provider: 'elevenlabs', category: 'educational', gender: 'Female', language: 'English', accent: 'American', badge: 'Professional', useCase: 'Course & How-To', flag: '🇺🇸 English' },
  { slug: 'bella', id: 'hpp4J3VqNfWAUOO0d1Us', name: 'Bella', provider: 'elevenlabs', category: 'educational', gender: 'Female', language: 'English', accent: 'American', badge: 'Bright', useCase: 'Soft & Engaging', flag: '🇺🇸 English' },
  { slug: 'bill', id: 'pqHfZKP75CvOlQylNhV4', name: 'Bill', provider: 'elevenlabs', category: 'entertainment', gender: 'Male', language: 'English', accent: 'American', badge: 'Wise', useCase: 'Wise Documentary', flag: '🇺🇸 English' },
  { slug: 'callum', id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum', provider: 'elevenlabs', category: 'characters', gender: 'Male', language: 'English', accent: 'Transatlantic', badge: 'Trickster', useCase: 'Mystery & Thriller', flag: '🎭 Character' },
  { slug: 'harry', id: 'SOYHLrjzK2X1ezoPC6cr', name: 'Harry', provider: 'elevenlabs', category: 'characters', gender: 'Male', language: 'English', accent: 'American', badge: 'Warrior', useCase: 'High-Stakes Action', flag: '🎭 Character' },
  // Popular Hindi / Multilingual shortcuts kept 100% backward-compatible
  { slug: 'aarav', id: 'TX3LPaxmHKxFdv7VOQHJ', name: 'Aarav', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Hindi / Multilingual', accent: 'Neutral', badge: 'Viral India', useCase: 'Hindi / Hinglish Shorts', flag: '🇮🇳 Multilingual' },
  { slug: 'priya', id: 'EXAVITQu4vr4xnSDxMaL', name: 'Priya', provider: 'elevenlabs', category: 'storytelling', gender: 'Female', language: 'Hindi / Multilingual', accent: 'Warm', badge: 'Modern India', useCase: 'Hindi / Hinglish Narration', flag: '🇮🇳 Multilingual' }
];

export const FEATURED_HINDI_VOICES = [
  { slug: 'aaditya', id: 'MbS9nsh44HIwAcjGIOe2', name: 'Aaditya K', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Hindi Deep', useCase: 'Islamic / Historical Stories', flag: '🇮🇳 Hindi' },
  { slug: 'aarush', id: '4TtQOFdD5CTAMJR5jZen', name: 'Aarush', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Hindi Warm', useCase: 'Viral Hindi Reels', flag: '🇮🇳 Hindi' },
  { slug: 'aahir', id: 'RKshBIkZ7DwU6YNPq5Jd', name: 'Aahir', provider: 'elevenlabs', category: 'conversational', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Hindi Clean', useCase: 'Fact Shorts & Explainers', flag: '🇮🇳 Hindi' },
  { slug: 'aaditya_kapur', id: 'DQuoFsZ3oda1diTerwpq', name: 'Aaditya Kapur', provider: 'elevenlabs', category: 'entertainment', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Bold Hindi', useCase: 'Dramatic Hooks', flag: '🇮🇳 Hindi' },
  { slug: 'gaurav', id: '3LeCGabFP6aWC1JfuN45', name: 'Gaurav P.', provider: 'elevenlabs', category: 'educational', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Educator', useCase: 'Finance & AI Hindi', flag: '🇮🇳 Hindi' },
  { slug: 'amitabh', id: '1tyCkDKmBd1gCvRcimhT', name: 'Amitabh', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Narrator', useCase: 'Calm Hindi Stories', flag: '🇮🇳 Hindi' },
  { slug: 'raghav', id: '4BoDaQ6aygOP6fpsUmJe', name: 'Raghav', provider: 'elevenlabs', category: 'viral', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Creator', useCase: 'YouTube Shorts Hindi', flag: '🇮🇳 Hindi' },
  { slug: 'viraj', id: 'K24eC7JpUgk8zMtQYrpV', name: 'Viraj', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Hindi', tier: 'starter', badge: 'Crisp Hindi', useCase: 'Documentary Hindi', flag: '🇮🇳 Hindi' },
  // Azure Native Hindi Neural (Free tier!)
  { slug: 'madhur', id: 'hi-IN-MadhurNeural', name: 'Madhur (Azure Neural)', provider: 'azure', category: 'storytelling', gender: 'Male', language: 'Hindi', tier: 'free', badge: 'HD Neural Free', useCase: 'Zero-Cost Hindi Narration', flag: '🇮🇳 Hindi' },
  { slug: 'swara', id: 'hi-IN-SwaraNeural', name: 'Swara (Azure Neural)', provider: 'azure', category: 'storytelling', gender: 'Female', language: 'Hindi', tier: 'free', badge: 'HD Neural Free', useCase: 'Expressive Hindi Female', flag: '🇮🇳 Hindi' },
  { slug: 'aria', id: 'en-US-AriaNeural', name: 'Aria (Azure Neural)', provider: 'azure', category: 'viral', gender: 'Female', language: 'English', tier: 'free', badge: 'HD Neural Free', useCase: 'American Crisp Neural', flag: '🇺🇸 English' },
  { slug: 'guy', id: 'en-US-GuyNeural', name: 'Guy (Azure Neural)', provider: 'azure', category: 'conversational', gender: 'Male', language: 'English', tier: 'free', badge: 'HD Neural Free', useCase: 'Broadcast & Shorts', flag: '🇺🇸 English' },
  { slug: 'jenny', id: 'en-US-JennyNeural', name: 'Jenny (Azure Neural)', provider: 'azure', category: 'educational', gender: 'Female', language: 'English', tier: 'free', badge: 'HD Neural Free', useCase: 'Studio Explainer', flag: '🇺🇸 English' }
];

const SLUG_TO_ID = new Map();
const ID_TO_HERO = new Map();
export const FEATURED_KANNADA_VOICES = [
  { slug: 'bharadwaj', id: 'ZP395Tqu6ul3fSRx4wAj', name: 'Bharadwaj - Deep, Immersive Narrator', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Kannada', tier: 'starter', freeAllowed: true, badge: 'Kannada #1', useCase: 'Survival & Science Shorts', flag: '🇮🇳 Kannada' },
  { slug: 'srivatsa', id: 'VNgMjEDVgZO0nCC0vVqY', name: 'Srivatsa - Engaging Infotainment Host', provider: 'elevenlabs', category: 'educational', gender: 'Male', language: 'Kannada', tier: 'pro', freeAllowed: true, badge: 'Kannada Pro', useCase: 'Infotainment & Explain', flag: '🇮🇳 Kannada' },
  { slug: 'sushant', id: 'dpt1m3zwZwMGSVaWVR5I', name: 'Sushant R - Bold & Energetic Anchor', provider: 'elevenlabs', category: 'viral', gender: 'Male', language: 'Kannada', tier: 'starter', freeAllowed: true, badge: 'Kannada Bold', useCase: 'Action & Hooks', flag: '🇮🇳 Kannada' },
  { slug: 'benne', id: '2Ck2ySzRG5oxO1flMkK0', name: 'Benne - Energetic Gen Z Reel Creator', provider: 'elevenlabs', category: 'viral', gender: 'Male', language: 'Kannada', tier: 'pro', freeAllowed: true, badge: 'Kannada Gen Z', useCase: 'Fast Reels', flag: '🇮🇳 Kannada' },
  { slug: 'srinatha', id: 'QnERnlMSVcCo1wktWlfs', name: 'Srinatha - Kannada Factual Documentary', provider: 'elevenlabs', category: 'storytelling', gender: 'Male', language: 'Kannada', tier: 'pro', freeAllowed: true, badge: 'Documentary', useCase: 'Science Documentary', flag: '🇮🇳 Kannada' },
  { slug: 'sapna', id: 'kn-IN-SapnaNeural', name: 'Sapna (Azure Neural)', provider: 'azure', category: 'storytelling', gender: 'Female', language: 'Kannada', tier: 'free', badge: 'HD Neural Free', useCase: 'Native Kannada Female', flag: '🇮🇳 Kannada' },
  { slug: 'gagan', id: 'kn-IN-GaganNeural', name: 'Gagan (Azure Neural)', provider: 'azure', category: 'storytelling', gender: 'Male', language: 'Kannada', tier: 'free', badge: 'HD Neural Free', useCase: 'Native Kannada Male', flag: '🇮🇳 Kannada' }
];
for (const v of [...CORE_HERO_VOICES, ...FEATURED_HINDI_VOICES, ...FEATURED_KANNADA_VOICES]) {
  SLUG_TO_ID.set(v.slug.toLowerCase(), v.id);
  SLUG_TO_ID.set(v.id, v.id);
  ID_TO_HERO.set(v.id, v);
  ID_TO_HERO.set(v.slug.toLowerCase(), v);
}

export const CORE_HERO_ID_SET = new Set([
  ...CORE_HERO_VOICES.map(v => v.id),
  'ZP395Tqu6ul3fSRx4wAj', 'kn-IN-SapnaNeural', 'kn-IN-GaganNeural'
]);
export const FEATURED_HINDI_ID_SET = new Set([
  ...FEATURED_HINDI_VOICES.filter(v => v.tier === 'starter').map(v => v.id),
  ...FEATURED_KANNADA_VOICES.filter(v => v.tier === 'starter').map(v => v.id)
]);

let tierSetsCache = null;
function loadTierIndex() {
  if (tierSetsCache) return tierSetsCache;
  let parsed = null;
  try {
    const raw = fs.readFileSync(new URL('./voice-tiers-index.json', import.meta.url), 'utf8');
    parsed = JSON.parse(raw);
  } catch (_) {
    parsed = null;
  }
  tierSetsCache = {
    syncedAt: parsed?.syncedAt || null,
    stats: parsed?.stats || null,
    coreHeroSet: new Set([...CORE_HERO_ID_SET, ...((parsed?.coreHeroIds) || [])]),
    starterSet: new Set([...FEATURED_HINDI_ID_SET, ...((parsed?.starterIds) || [])]),
    vipSet: new Set((parsed?.vipIds) || []),
    azureSet: new Set((parsed?.azureIds) || [])
  };
  return tierSetsCache;
}

export function reloadVoiceTiersIndex() {
  tierSetsCache = null;
  return loadTierIndex();
}

const AZURE_VOICE_RE = /^[a-z]{2,3}-[A-Z]{2,}(?:-[A-Za-z0-9]+)?Neural$/i;

export function isAzureVoiceId(voiceId, azureSet = null) {
  const id = String(voiceId || '').trim();
  if (!id) return false;
  if (AZURE_VOICE_RE.test(id)) return true;
  if (azureSet?.has(id)) return true;
  const hero = ID_TO_HERO.get(id) || ID_TO_HERO.get(id.toLowerCase());
  return hero?.provider === 'azure';
}

export function resolveCanonicalVoiceId(voiceId) {
  const raw = String(voiceId || '').trim();
  if (!raw) return 'pNInz6obpgDQGcFmaJgB'; // Adam default
  const bySlug = SLUG_TO_ID.get(raw.toLowerCase());
  if (bySlug) return bySlug;
  return raw;
}

export function resolveVoiceSpecSync(voiceId, explicitProvider = null, requestedModel = null) {
  const idx = loadTierIndex();
  const resolvedId = resolveCanonicalVoiceId(voiceId);
  const isAzure = explicitProvider === 'azure' || isAzureVoiceId(resolvedId, idx.azureSet);
  const provider = isAzure ? 'azure' : 'elevenlabs';
  const model = resolveVoiceModel(requestedModel, provider);

  let tier = 'pro';
  if (idx.vipSet.has(resolvedId)) {
    tier = 'vip';
  } else if (isAzure || idx.coreHeroSet.has(resolvedId) || idx.coreHeroSet.has(String(voiceId || '').trim().toLowerCase())) {
    tier = 'free';
  } else if (idx.starterSet.has(resolvedId)) {
    tier = 'starter';
  }

  return {
    rawId: String(voiceId || '').trim(),
    resolvedId,
    model,
    voiceModel: model,
    provider,
    elevenLabsId: provider === 'elevenlabs' ? resolvedId : '',
    supportsAudioTags: AUDIO_TAG_CAPABLE_MODELS.has(model),
    tier,
    freeAllowed: tier !== 'vip'
  };
}

let adminVoicesCache = { fetchedAt: 0, list: [] };
export async function getAdminCustomVoices(force = false) {
  if (!force && Date.now() - adminVoicesCache.fetchedAt < 60 * 1000) {
    return adminVoicesCache.list;
  }
  try {
    const db = await getDb();
    if (!db) return adminVoicesCache.list;
    const docs = await db.collection('design_studio_voices')
      .find({ enabled: { $ne: false } })
      .sort({ featured: -1, createdAt: -1 })
      .toArray();
    adminVoicesCache = { fetchedAt: Date.now(), list: docs };
    return docs;
  } catch {
    return adminVoicesCache.list;
  }
}

export async function resolveVoiceSpecAsync(voiceId, explicitProvider = null, requestedModel = null) {
  const base = resolveVoiceSpecSync(voiceId, explicitProvider, requestedModel);
  const customVoices = await getAdminCustomVoices();
  const custom = customVoices.find(
    v => v.id === base.resolvedId || v.id === base.rawId || v.slug === base.rawId?.toLowerCase()
  );
  if (custom) {
    const provider = (explicitProvider || custom.provider) === 'azure' || isAzureVoiceId(custom.id) ? 'azure' : 'elevenlabs';
    const model = resolveVoiceModel(requestedModel, provider);
    const tier = custom.tier || base.tier;
    return {
      ...base,
      resolvedId: custom.id || base.resolvedId,
      model,
      voiceModel: model,
      provider,
      elevenLabsId: provider === 'elevenlabs' ? (custom.id || base.resolvedId) : '',
      supportsAudioTags: AUDIO_TAG_CAPABLE_MODELS.has(model),
      tier,
      freeAllowed: tier !== 'vip' && custom.freeAllowed !== false
    };
  }
  return base;
}

export function clearVoiceTierCaches() {
  tierSetsCache = null;
  adminVoicesCache = { fetchedAt: 0, list: [] };
}
