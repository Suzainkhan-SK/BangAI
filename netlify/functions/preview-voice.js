// Netlify Function: preview-voice
// POST /.netlify/functions/preview-voice
// GET  /.netlify/functions/preview-voice?project={id}
// Dedicated dual-provider voice synthesizer:
// 1. ElevenLabs Native Voices -> Directly uses ElevenLabs API with ElevenLabs API Keys
// 2. JSON2Video Premium Voices -> Directly uses JSON2Video Voice Engine with JSON2Video API Keys

import { withElevenLabsRetry, withJson2VideoRetry, getJson2VideoKey, JSON2VIDEO_KEYS } from './api-keys.js';
import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
import { authorizeDesignPreview, findUserByIdentity, assertUserActive } from './lib/billing-engine.js';

// Native ElevenLabs Pre-Made Voice IDs supported directly on ElevenLabs keys
const NATIVE_ELEVENLABS_VOICE_IDS = new Set([
  'pNInz6obpgDQGcFmaJgB', // Adam
  'FGY2WhTYpPnrIDTdsKH5', // Laura
  'TX3LPaxmHKxFdv7VOQHJ', // Liam
  'cgSgspJ2msm6clMCkdW9', // Jessica
  '21m00Tcm4TlvDq8ikWAM', // Rachel
  'VR6AewLTigWG4xSOukaG', // Drew
  'EXAVITQu4vr4xnSDxMaL', // Sarah
  'CwhRBWXzGAHq8TQ4Fs17', // Roger
  'ErXwobaYiN019PkySvjV', // Antoni
  'N2lVS1w4EtoT3dr4eOWO', // Callum
  'XB0fDUnXU5powFXDhCwa', // Charlotte
  'IKne3meq5aSn9XLyUdCD', // Charlie
  'ZQe5CZNOzWyzPSCn5a3c', // James
  'bVMeCyTHy58xNoL34h3p', // Jeremy
  'iP95p4xoKVk53GoZ742B', // Chris
  'g5CIjZEefAph4nJUjvjv', // River
  'nPczCjzI2devNBz1zQrb', // Brian
  'onwK4e9ZLuTAKqWW03F9', // Daniel
  'Xb7hH8MSUJpSbSDYk0k2', // Alice
  'JBFqnCBsd6RMkjVDRZzb', // George
  'pqHfZKP75CvOlQylNhV4', // Bill
  'jsCqWAovK2LkecY7zXl4', // Freya
  'z9fAnlkpzviPz146aGWm'  // Glinda
]);

export const handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
  const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token || '';
  const authUser = verifyToken(bearerToken);
  if (!authUser) {
    return {
      statusCode: 401,
      headers,
      body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to preview voices in Design Studio.' })
    };
  }

  let db = null;
  try {
    db = await getDb();
    if (db && typeof db.collection === 'function') {
      const userDoc = await findUserByIdentity(db, {
        userId: authUser.userId || authUser.id,
        email: (authUser.email || '').toLowerCase()
      });
      if (userDoc) {
        const activeCheck = assertUserActive(userDoc);
        if (!activeCheck.ok) {
          return {
            statusCode: 403,
            headers,
            body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
          };
        }
      }
    }
  } catch (dbErr) {
    console.warn('[preview-voice] Auth DB check warning:', dbErr.message);
  }

  // ─── 1. GET: POLL JSON2VIDEO TTS PROJECT STATUS ──────────────────────
  if (event.httpMethod === 'GET') {
    try {
      const projectId = event.queryStringParameters?.project;
      const clientApiKey = event.queryStringParameters?.apiKey;
      if (!projectId) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ success: false, error: 'project parameter is required' })
        };
      }

      let apiKey = clientApiKey || null;
      if (!apiKey) {
        try {
          const db = await getDb();
          const doc = await db.collection('previews').findOne({ project: projectId });
          if (doc && doc.apiKey) apiKey = doc.apiKey;
        } catch (e) {}
      }

      let statusRes = null;
      if (apiKey) {
        statusRes = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
          headers: { 'x-api-key': apiKey }
        });
      } else {
        // Fallback: try each key in JSON2VIDEO_KEYS
        for (const candidateKey of JSON2VIDEO_KEYS) {
          try {
            const candidateRes = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
              headers: { 'x-api-key': candidateKey }
            });
            if (candidateRes.status !== 401 && candidateRes.status !== 403 && candidateRes.status !== 404) {
              const testData = await candidateRes.clone().json().catch(() => null);
              if (testData && testData.success !== false) {
                statusRes = candidateRes;
                apiKey = candidateKey;
                break;
              }
            }
          } catch (e) {}
        }
      }

      if (!statusRes) {
        return {
          statusCode: 404,
          headers,
          body: JSON.stringify({ success: false, error: 'Could not resolve matching API key for project' })
        };
      }

      const statusData = await statusRes.json();

      if (statusData.movie?.status === 'done' && statusData.movie?.url) {
        let base64Audio = null;
        try {
          const mediaRes = await fetch(statusData.movie.url);
          if (mediaRes.ok) {
            const arrayBuffer = await mediaRes.arrayBuffer();
            base64Audio = Buffer.from(arrayBuffer).toString('base64');
          }
        } catch (e) {}

        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            status: 'done',
            audioUrl: statusData.movie.url,
            audio: base64Audio,
            mimeType: 'video/mp4',
            duration: statusData.movie.duration,
            project: projectId
          })
        };
      }

      if (statusData.movie?.status === 'error') {
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: false,
            status: 'error',
            error: statusData.movie?.error || 'JSON2Video voice rendering failed'
          })
        };
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          status: 'rendering',
          project: projectId
        })
      };
    } catch (err) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ success: false, error: err.message })
      };
    }
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  // ─── 2. POST: SYNTHESIZE AUDIO ──────────────────────────────────────
  try {
    const { voiceId, text, speed, provider } = JSON.parse(event.body || '{}');

    if (!voiceId || !text) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'voiceId and text are required' })
      };
    }

    const rawTrimmedText = String(text).trim().substring(0, 3000);
    const parsedSpeed = Number(speed);
    const safeSpeed = isFinite(parsedSpeed) && parsedSpeed > 0 ? parsedSpeed : 1.10;
    const voiceSpeed = Math.min(Math.max(Number(safeSpeed.toFixed(2)), 1.10), 1.50);

    // Determine target provider
    const isNativeElevenLabs = provider === 'elevenlabs' || (provider !== 'json2video' && NATIVE_ELEVENLABS_VOICE_IDS.has(voiceId));
    const resolvedProvider = isNativeElevenLabs ? 'elevenlabs' : 'json2video';

    // Design Studio Entitlements, Char Limit, Voice Catalog Tier & Daily Preview Cap
    const designAuthz = await authorizeDesignPreview(db, {
      userId: authUser.userId || authUser.id,
      email: (authUser.email || '').toLowerCase(),
      kind: 'voice',
      text: rawTrimmedText,
      voiceId,
      provider: resolvedProvider
    });
    if (!designAuthz.ok) {
      return {
        statusCode: designAuthz.statusCode || 403,
        headers,
        body: JSON.stringify({
          success: false,
          error: designAuthz.error || 'DESIGN_STUDIO_LIMIT',
          message: designAuthz.message || 'Voice preview limit reached for your plan.'
        })
      };
    }

    const trimmedText = !designAuthz.shadowMode && designAuthz.maxPreviewChars
      ? rawTrimmedText.substring(0, designAuthz.maxPreviewChars)
      : rawTrimmedText;

    // ─── 1. ELEVENLABS NATIVE ENGINE (Uses ElevenLabs API Keys) ───────────
    if (isNativeElevenLabs) {
      try {
        const elevenLabsAudio = await withElevenLabsRetry(async (apiKey) => {
          const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
            method: 'POST',
            headers: {
              'xi-api-key': apiKey,
              'Content-Type': 'application/json',
              'Accept': 'audio/mpeg'
            },
            body: JSON.stringify({
              text: trimmedText,
              model_id: 'eleven_flash_v2_5',
              voice_settings: {
                stability: 0.5,
                similarity_boost: 0.75,
                style: 0.0,
                use_speaker_boost: true
              }
            })
          });

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(`ElevenLabs HTTP ${res.status}: ${errText}`);
          }

          const arrayBuffer = await res.arrayBuffer();
          return Buffer.from(arrayBuffer).toString('base64');
        }, 2);

        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            success: true,
            provider: 'elevenlabs',
            audio: elevenLabsAudio,
            mimeType: 'audio/mpeg',
            voiceId,
            textLength: trimmedText.length,
            billing: designAuthz.billing || null
          })
        };
      } catch (elevenLabsErr) {
        console.warn(`[preview-voice] ElevenLabs direct call failed: ${elevenLabsErr.message}. Falling back to JSON2Video keys...`);
      }
    }

    // ─── 2. JSON2VIDEO PREMIUM ENGINE (Uses JSON2Video API Keys) ─────────
    try {
      const json2VideoResult = await withJson2VideoRetry(async (apiKey) => {
        // Protect against JSON2Video 60-second plan allowance per movie
        const j2vText = trimmedText.length > 520 ? trimmedText.substring(0, 520) : trimmedText;

        const createRes = await fetch('https://api.json2video.com/v2/movies', {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            resolution: 'preview',
            quality: 'low',
            scenes: [
              {
                elements: [
                  {
                    type: 'voice',
                    voice: voiceId,
                    model: 'elevenlabs',
                    text: j2vText,
                    speed: voiceSpeed
                  }
                ]
              }
            ]
          })
        });

        const createData = await createRes.json();
        if (!createData.success || !createData.project) {
          throw new Error(createData.message || createData.error || 'Failed to submit voice render job to JSON2Video');
        }

        const projectId = createData.project;

        // Store mapping server-side
        try {
          const db = await getDb();
          await db.collection('previews').updateOne(
            { project: projectId },
            { $set: { project: projectId, apiKey, createdAt: new Date() } },
            { upsert: true }
          );
        } catch (e) {}

        const start = Date.now();
        let movieUrl = null;

        // Server-side short poll: max 2.0 seconds (safely under Netlify 10s execution limit)
        while (Date.now() - start < 2000) {
          await new Promise(r => setTimeout(r, 1000));
          const statusRes = await fetch(`https://api.json2video.com/v2/movies?project=${projectId}`, {
            headers: { 'x-api-key': apiKey }
          });
          const statusData = await statusRes.json();

          if (statusData.movie?.status === 'done' && statusData.movie?.url) {
            movieUrl = statusData.movie.url;
            break;
          }
          if (statusData.movie?.status === 'error') {
            throw new Error(`JSON2Video rendering failed: ${statusData.movie?.error || 'Unknown error'}`);
          }
        }

        if (!movieUrl) {
          // If not finished in 2.0s, return project for client polling
          return {
            status: 'rendering',
            project: projectId
          };
        }

        // Fetch rendered media to encode base64
        let base64Media = null;
        try {
          const mediaRes = await fetch(movieUrl);
          if (mediaRes.ok) {
            const arrayBuffer = await mediaRes.arrayBuffer();
            base64Media = Buffer.from(arrayBuffer).toString('base64');
          }
        } catch (e) {}

        return {
          status: 'done',
          audio: base64Media,
          audioUrl: movieUrl,
          mimeType: 'video/mp4'
        };
      }, 3);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          provider: 'json2video',
          status: json2VideoResult.status,
          project: json2VideoResult.project,
          audio: json2VideoResult.audio,
          audioUrl: json2VideoResult.audioUrl,
          mimeType: json2VideoResult.mimeType || 'video/mp4',
          voiceId,
          textLength: trimmedText.length,
          billing: designAuthz.billing || null
        })
      };

    } catch (j2vErr) {
      console.error('[preview-voice] JSON2Video generation failed:', j2vErr.message);
      throw new Error(`TTS synthesis failed: ${j2vErr.message}`);
    }

  } catch (err) {
    console.error('[preview-voice] Fatal Error:', err.message);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        success: false,
        error: err.message || 'Failed to generate voice preview'
      })
    };
  }
};
