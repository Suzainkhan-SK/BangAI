// Netlify Function: design-studio-catalog
// GET /.netlify/functions/design-studio-catalog
// Fast public + optional-auth endpoint returning dynamic Admin Music Vault tracks,
// user's personal BYOM tracks (if logged in), custom Admin Subtitle Presets,
// custom Admin Voices, voice catalog stats, and Storage/Freesound readiness flags.

import { getDb } from './db.js';
import { extractUserFromAuthHeader } from './lib/auth.js';
import { hasPaidJson2VideoKey, getFreesoundApiKey } from './api-keys.js';
import { getR2Config, MAX_BLOBS_UPLOAD_BYTES, MAX_R2_UPLOAD_BYTES } from './lib/r2-storage.js';
import { DEFAULT_VOICE_MODEL, VOICE_MODEL_CATALOG } from './lib/voice-tiers.js';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers: HEADERS, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const db = await getDb().catch(() => null);
    const auth = await extractUserFromAuthHeader(event, db).catch(() => null);
    const r2Cfg = getR2Config();
    const freesoundConfigured = Boolean(getFreesoundApiKey());
    const hasPaidVoiceKey = await hasPaidJson2VideoKey().catch(() => false);

    let adminMusic = [];
    let adminVoices = [];
    let adminSubtitles = [];
    let byomTracks = [];
    let settings = {
      defaultVoiceId: 'pNInz6obpgDQGcFmaJgB',
      defaultVoiceModel: DEFAULT_VOICE_MODEL,
      defaultEnableAudioTags: true,
      defaultVoiceSpeed: 1.10,
      defaultMusicId: 'mystery2',
      defaultSubtitlePresetId: 'viral-hormozi',
      defaultWordSpacing: 'normal',
      defaultMusicVolume: 0.25,
      byomEnabled: true,
      shortsRemixEnabled: true,
      cc0SearchEnabled: true,
      disabledMusicIds: [],
      disabledVoiceIds: [],
      disabledSubtitleIds: [],
      navbarMusic: {
        enabled: true,
        playOrder: 'shuffle',
        loopPlaylist: true,
        volume: 0.32,
        sourceMode: 'all_library',
        selectedTrackIds: []
      }
    };

    if (db) {
      const [musicDocs, voiceDocs, subtitleDocs, settingsDoc, userMusicDocs] = await Promise.all([
        db.collection('design_studio_music').find({ enabled: { $ne: false } }).sort({ featured: -1, createdAt: -1 }).toArray(),
        db.collection('design_studio_voices').find({ enabled: { $ne: false } }).sort({ featured: -1, createdAt: -1 }).toArray(),
        db.collection('design_studio_subtitles').find({ enabled: { $ne: false } }).sort({ featured: -1, createdAt: -1 }).toArray(),
        db.collection('platform_settings').findOne({ _id: 'design_studio' }),
        auth?.userId
          ? db.collection('user_music_tracks').find({ userId: String(auth.userId), status: 'ready' }).sort({ createdAt: -1 }).limit(100).toArray()
          : Promise.resolve([])
      ]);

      adminMusic = musicDocs.map(m => ({
        id: m.id,
        name: m.name,
        mood: m.mood || 'Commercial-Safe',
        category: m.category || 'viral',
        duration: m.duration || 'Custom',
        durationSec: m.durationSec || null,
        bpm: m.bpm || 'Studio',
        color: m.color || '#6366F1',
        useCase: m.useCase || 'YouTube Shorts & Reels',
        audioUrl: m.audioUrl,
        previewUrl: m.previewUrl || m.audioUrl,
        copyrightCleared: m.copyrightCleared !== false,
        license: m.license || 'CC0 / BangAI Licensed',
        featured: Boolean(m.featured),
        source: 'admin_vault'
      }));

      adminVoices = voiceDocs.map(v => {
        const prov = v.provider || 'elevenlabs';
        return {
          id: v.id,
          elevenLabsId: prov === 'elevenlabs' ? (v.elevenLabsId || v.id) : '',
          defaultVoiceModel: prov === 'azure' ? 'azure' : DEFAULT_VOICE_MODEL,
          supportsAudioTags: prov !== 'azure',
          name: v.name,
          provider: prov,
          category: v.category || 'storytelling',
          tier: v.tier || 'starter',
          freeAllowed: v.freeAllowed !== false && v.tier !== 'vip',
          gender: v.gender || 'Universal',
          language: v.language || 'English',
          accent: v.accent || 'Standard',
          badge: v.badge || 'Curated',
          useCase: v.useCase || 'YouTube Shorts',
          description: v.description || '',
          previewUrl: v.previewUrl || '',
          flag: v.flag || '🌍 Studio',
          color: v.color || '#6366F1',
          source: 'admin_vault'
        };
      });

      adminSubtitles = subtitleDocs;

      byomTracks = userMusicDocs.map(t => ({
        id: t.id,
        name: t.name,
        mood: t.mood || 'My Uploaded Track',
        category: 'byom',
        duration: t.duration || 'Custom',
        durationSec: t.durationSec || null,
        bpm: t.bpm || 'BYOM',
        color: '#10B981',
        useCase: 'Your Commercial / Custom Track',
        audioUrl: t.audioUrl,
        previewUrl: t.audioUrl,
        copyrightCleared: Boolean(t.copyrightCleared),
        source: 'byom',
        createdAt: t.createdAt
      }));

      if (settingsDoc) {
        const { _id, updatedAt, updatedBy, ...rest } = settingsDoc;
        settings = {
          ...settings,
          ...rest,
          navbarMusic: {
            ...settings.navbarMusic,
            ...(rest.navbarMusic && typeof rest.navbarMusic === 'object' ? rest.navbarMusic : {})
          }
        };
      }
    }

    return {
      statusCode: 200,
      headers: {
        ...HEADERS,
        'Cache-Control': auth?.userId ? 'private, max-age=15' : 'public, max-age=15, must-revalidate'
      },
      body: JSON.stringify({
        success: true,
        music: adminMusic,
        byomMusic: byomTracks,
        voices: adminVoices,
        subtitlePresets: adminSubtitles,
        voiceModels: VOICE_MODEL_CATALOG,
        settings,
        capabilities: {
          hasPaidVoiceKey,
          r2Configured: r2Cfg.configured,
          freesoundConfigured,
          maxUploadBytes: r2Cfg.configured ? MAX_R2_UPLOAD_BYTES : MAX_BLOBS_UPLOAD_BYTES
        }
      })
    };
  } catch (err) {
    console.error('[design-studio-catalog] error:', err.message);
    return {
      statusCode: 500,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: 'Failed to load Design Studio catalog' })
    };
  }
};
