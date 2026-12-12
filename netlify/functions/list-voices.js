import { CORE_HERO_VOICES, FEATURED_HINDI_VOICES, getAdminCustomVoices, VOICE_MODEL_CATALOG, DEFAULT_VOICE_MODEL } from './lib/voice-tiers.js';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'public, max-age=300'
};

function normalizeVoiceItem(v, tierDefault = 'free') {
  const tier = v.tier || tierDefault;
  const provider = v.provider === 'azure' ? 'azure' : 'elevenlabs';
  return {
    voice_id: v.id,
    id: v.slug || v.id,
    slug: v.slug || v.id,
    elevenLabsId: provider === 'elevenlabs' ? v.id : '',
    defaultVoiceModel: provider === 'azure' ? 'azure' : DEFAULT_VOICE_MODEL,
    supportsAudioTags: provider !== 'azure',
    name: v.name,
    category: v.category || 'general',
    tier,
    provider,
    source: 'json2video',
    freeAllowed: v.freeAllowed !== false && tier !== 'vip',
    gender: v.gender || 'Universal',
    language: v.language || 'English',
    accent: v.accent || 'Standard',
    use_case: v.useCase || 'Shorts Narration',
    badge: v.badge || '',
    flag: v.flag || '🌍 Multilingual',
    description: v.description || `${v.name} (${provider === 'azure' ? 'Azure Neural HD' : 'JSON2Video Studio'})`,
    preview_url: v.previewUrl || null,
    labels: {
      accent: v.accent || 'Standard',
      gender: String(v.gender || 'neutral').toLowerCase(),
      language: v.language || 'English',
      use_case: v.useCase || 'narration',
      tier
    }
  };
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }

  try {
    const customVoices = await getAdminCustomVoices();
    const seenIds = new Set();
    const merged = [];

    for (const cv of customVoices) {
      const item = normalizeVoiceItem(cv, cv.tier || 'starter');
      if (!seenIds.has(item.voice_id)) {
        seenIds.add(item.voice_id);
        merged.push(item);
      }
    }

    for (const v of CORE_HERO_VOICES) {
      const item = normalizeVoiceItem(v, 'free');
      if (!seenIds.has(item.voice_id)) {
        seenIds.add(item.voice_id);
        merged.push(item);
      }
    }

    for (const v of FEATURED_HINDI_VOICES) {
      const item = normalizeVoiceItem(v, v.tier || 'starter');
      if (!seenIds.has(item.voice_id)) {
        seenIds.add(item.voice_id);
        merged.push(item);
      }
    }

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        voices: merged,
        count: merged.length,
        defaultVoiceModel: DEFAULT_VOICE_MODEL,
        voiceModels: VOICE_MODEL_CATALOG,
        source: 'json2video_unified',
        liveCatalogueNote: 'Full 23,800+ JSON2Video Azure & ElevenLabs catalog available at /data/json2videoVoices.json'
      })
    };
  } catch (err) {
    console.error('[list-voices] Error:', err.message);
    return {
      statusCode: 500,
      headers: HEADERS,
      body: JSON.stringify({ error: 'Failed to load voices catalog', voices: [] })
    };
  }
};
