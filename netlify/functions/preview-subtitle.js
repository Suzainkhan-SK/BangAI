// Netlify Function: preview-subtitle
// POST /.netlify/functions/preview-subtitle
// GET  /.netlify/functions/preview-subtitle?project={id}
// Renders real MP4 subtitle previews natively using Zvid.io (/api/render/api-key) + JSON2Video TTS narration.

import crypto from 'crypto';
import { getDb } from './db.js';
import { extractUserFromAuthHeader } from './lib/auth.js';
import { withZvidRetry, withJson2VideoRetry, getZvidPool, getJson2VideoPool, JSON2VIDEO_KEYS } from './api-keys.js';
import { authorizeDesignPreview, findUserByIdentity, assertUserActive } from './lib/billing-engine.js';
import { resolveVoiceSpecAsync, prepareTtsText, stripAudioTags } from './lib/voice-tiers.js';
import { SUBTITLE_STYLES } from '../../src/data/subtitleStyles.js';
import { toZvidSubtitleSettings, detectSubtitleLanguage, normalizeHex6, normalizeSubtitlePosition } from '../../src/lib/json2videoSubtitles.js';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS'
};

function makeVoiceCacheKey(resolvedId, model, speed, text) {
  return crypto
    .createHash('sha256')
    .update(`${model}:${resolvedId}:${Number(speed || 1).toFixed(2)}:${text}`)
    .digest('hex');
}

async function resolveNarrationAudioUrl({ db, voiceId, elevenLabsVoiceId, text, voiceSpeed, voiceModel = null, enableAudioTags = true }) {
  const voiceSpec = await resolveVoiceSpecAsync(elevenLabsVoiceId || voiceId, null, voiceModel);
  const rawSpd = parseFloat(voiceSpeed);
  const speed = Number.isFinite(rawSpd) && rawSpd > 0 ? Math.min(Math.max(Number(rawSpd.toFixed(2)), 0.5), 4.0) : 1.15;
  const ttsText = prepareTtsText(text, { voiceModel: voiceSpec.model, enableAudioTags });
  const cacheKey = makeVoiceCacheKey(voiceSpec.resolvedId, voiceSpec.model, speed, ttsText);

  if (db) {
    const cached = await db.collection('voice_preview_cache').findOne({ _id: cacheKey }).catch(() => null);
    if (cached?.audioUrl) {
      return { url: cached.audioUrl, durationSec: Number(cached.durationSec || 0) || Math.max(3.5, Math.min(7, stripAudioTags(ttsText).split(/\s+/).length * 0.45)) };
    }
  }

  const estimatedSec = Math.max(4, Math.ceil((String(ttsText || '').length || 30) / (11 * Math.max(0.75, Math.min(2.5, speed || 1)))));
  try {
    const ttsRes = await withJson2VideoRetry(async (apiKey) => {
      const createRes = await fetch('https://api.json2video.com/v2/movies', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resolution: 'preview',
          quality: 'low',
          scenes: [
            {
              elements: [
                {
                  type: 'voice',
                  voice: voiceSpec.resolvedId,
                  model: voiceSpec.model,
                  text: ttsText,
                  speed
                }
              ]
            }
          ]
        }),
        signal: AbortSignal.timeout(8000)
      });
      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !createData.success || !createData.project) {
        const err = new Error(createData.message || createData.error || `HTTP ${createRes.status}`);
        err.status = createRes.status;
        throw err;
      }

      const projectId = createData.project;
      const start = Date.now();
      while (Date.now() - start < 7500) {
        await new Promise(r => setTimeout(r, 900));
        const st = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
          headers: { 'x-api-key': apiKey },
          signal: AbortSignal.timeout(5000)
        });
        const stJson = await st.json().catch(() => ({}));
        if (stJson?.movie?.status === 'done' && stJson?.movie?.url) {
          return {
            url: stJson.movie.url,
            durationSec: Number(stJson.movie.duration || 0) || Math.max(3.5, text.split(/\s+/).length * 0.45)
          };
        }
        if (stJson?.movie?.status === 'error') {
          const rErr = new Error(stJson.movie.message || 'TTS render failed');
          rErr.fatalRender = true;
          throw rErr;
        }
      }
      throw new Error('TTS fast window elapsed');
    }, 15, { minRequiredSec: estimatedSec });

    if (db && ttsRes?.url) {
      await db.collection('voice_preview_cache').updateOne(
        { _id: cacheKey },
        {
          $set: {
            _id: cacheKey,
            voiceId: voiceSpec.resolvedId,
            model: voiceSpec.model,
            speed,
            audioUrl: ttsRes.url,
            durationSec: ttsRes.durationSec,
            mimeType: 'video/mp4',
            updatedAt: new Date()
          }
        },
        { upsert: true }
      ).catch(() => {});
    }

    if (ttsRes?.url) return ttsRes;
  } catch (err) {
    console.warn('[preview-subtitle] Fast TTS fallback to studio bed:', err.message);
  }

  // Fallback to verified clean studio track if TTS timed out so Zvid preview never breaks
  return {
    url: 'https://bangai.netlify.app/music/corporate.mp3',
    durationSec: 4.5
  };
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }

  const db = await getDb().catch(() => null);
  const auth = await extractUserFromAuthHeader(event, db);
  if (!auth?.userId) {
    return {
      statusCode: 401,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to render subtitle previews.' })
    };
  }

  if (db) {
    const userDoc = await findUserByIdentity(db, { userId: auth.userId, email: auth.email });
    if (userDoc) {
      const activeCheck = assertUserActive(userDoc);
      if (!activeCheck.ok) {
        return {
          statusCode: activeCheck.statusCode || 403,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
        };
      }
    }
  }

  // ─── 1. GET: POLL ZVID (OR LEGACY JSON2VIDEO) PREVIEW STATUS ──────────────────
  if (event.httpMethod === 'GET') {
    try {
      const qs = event.queryStringParameters || {};
      const projectId = String(qs.project || '').trim();
      if (!projectId) {
        return {
          statusCode: 400,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: 'project parameter is required' })
        };
      }

      let previewDoc = null;
      if (db) {
        previewDoc = await db.collection('previews').findOne({ project: projectId });
      }

      const explicitEngine = String(qs.engine || '').toLowerCase().trim();
      const engine = explicitEngine === 'json2video' && previewDoc?.engine === 'json2video'
        ? 'json2video'
        : (previewDoc?.engine === 'json2video' && !explicitEngine ? 'json2video' : 'zvid');

      if (engine === 'zvid') {
        const zvidPool = await getZvidPool().catch(() => []);
        const candidates = [...new Set([previewDoc?.apiKey, ...zvidPool].filter(Boolean))];
        let jobData = null;
        let lastErr = '';

        for (const candidateKey of candidates) {
          try {
            const res = await fetch(`https://api.zvid.io/api/jobs/${encodeURIComponent(projectId)}`, {
              headers: { 'x-api-key': candidateKey },
              signal: AbortSignal.timeout(7000)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && (data.state || data.jobId || data.status)) {
              jobData = data;
              break;
            }
            lastErr = data.message || data.error || `HTTP ${res.status}`;
          } catch (e) {
            lastErr = e.message;
          }
        }

        if (!jobData) {
          return {
            statusCode: 404,
            headers: HEADERS,
            body: JSON.stringify({ success: false, error: `Subtitle preview status error: ${lastErr || 'Job not found'}` })
          };
        }

        const state = String(jobData.state || jobData.status || '').toLowerCase();
        const videoUrl = jobData.result?.url || jobData.url || jobData.videoUrl || jobData.outputUrl || null;
        if ((state === 'completed' || state === 'done') && videoUrl) {
          return {
            statusCode: 200,
            headers: HEADERS,
            body: JSON.stringify({
              success: true,
              engine: 'zvid',
              engineLabel: 'Zvid.io Native Kinetic Renderer (1080x1920)',
              status: 'done',
              videoUrl,
              duration: jobData.duration || jobData.result?.duration || null,
              width: 1080,
              height: 1920,
              project: projectId
            })
          };
        }

        if (state === 'failed' || state === 'error') {
          return {
            statusCode: 200,
            headers: HEADERS,
            body: JSON.stringify({
              success: false,
              engine: 'zvid',
              status: 'error',
              error: jobData.error || jobData.message || 'Zvid subtitle rendering failed'
            })
          };
        }

        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: true,
            engine: 'zvid',
            status: 'rendering',
            state: state || 'processing',
            progress: jobData.progress ?? null,
            project: projectId
          })
        };
      }

      // Legacy JSON2Video poll fallback for pre-upgrade preview IDs
      const j2vPool = await getJson2VideoPool().catch(() => JSON2VIDEO_KEYS);
      const candidates = [...new Set([previewDoc?.apiKey, ...j2vPool, ...JSON2VIDEO_KEYS].filter(Boolean))];
      let movie = null;
      for (const k of candidates.slice(0, 12)) {
        try {
          const r = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
            headers: { 'x-api-key': k },
            signal: AbortSignal.timeout(6000)
          });
          const d = await r.json().catch(() => ({}));
          if (r.ok && d?.movie) {
            movie = d.movie;
            break;
          }
        } catch (_) {}
      }

      if (!movie) {
        return { statusCode: 404, headers: HEADERS, body: JSON.stringify({ success: false, error: 'Preview project not found' }) };
      }
      if (movie.status === 'done' && movie.url) {
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({ success: true, engine: 'json2video', status: 'done', videoUrl: movie.url, duration: movie.duration, project: projectId })
        };
      }
      if (movie.status === 'error') {
        return { statusCode: 200, headers: HEADERS, body: JSON.stringify({ success: false, status: 'error', error: movie.message || 'Render failed' }) };
      }
      return { statusCode: 200, headers: HEADERS, body: JSON.stringify({ success: true, status: 'rendering', project: projectId }) };
    } catch (err) {
      console.error('[preview-subtitle GET] error:', err.message);
      return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ success: false, error: err.message }) };
    }
  }

  // ─── 2. POST: SUBMIT NATIVE ZVID.IO SUBTITLE VIDEO PREVIEW ──────────────────
  if (event.httpMethod === 'POST') {
    try {
      const { subtitleSettings: rawSubSettings, subtitleStyle, presetId, aspectRatio, text, voiceId, elevenLabsVoiceId, language, voiceSpeed, backgroundColor, voiceModel, model, enableAudioTags } = JSON.parse(event.body || '{}');

      const requestedPresetId = String(rawSubSettings?.presetId || subtitleStyle || presetId || '').trim();
      const matchedPreset = requestedPresetId ? (SUBTITLE_STYLES.find(s => s.id === requestedPresetId) || null) : null;
      const baseSubs = (rawSubSettings && typeof rawSubSettings === 'object' && !Array.isArray(rawSubSettings))
        ? (matchedPreset ? { ...matchedPreset, ...rawSubSettings } : { ...rawSubSettings })
        : (matchedPreset ? { ...matchedPreset } : null);

      if (!baseSubs) {
        return {
          statusCode: 400,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: 'subtitleSettings is required' })
        };
      }
      const subtitleSettings = {
        ...baseSubs,
        ...(baseSubs.position !== undefined || baseSubs.Position !== undefined
          ? { position: normalizeSubtitlePosition(baseSubs.position ?? baseSubs.Position) }
          : {})
      };
      delete subtitleSettings.Position;

      const rawText = (text && String(text).trim())
        ? String(text).trim()
        : 'This one AI secret turns simple text into viral shorts.';
      const previewText = rawText.length > 220 ? rawText.slice(0, 220) : rawText;

      // Pre-flight check BEFORE calling upstream providers so errors don't consume user quota
      const preAuth = await authorizeDesignPreview(db, {
        userId: auth.userId,
        email: auth.email,
        kind: 'subtitle',
        text: previewText,
        subtitleSettings,
        dryRun: true
      });
      if (!preAuth.ok) {
        return {
          statusCode: preAuth.statusCode || 403,
          headers: HEADERS,
          body: JSON.stringify({
            success: false,
            error: preAuth.error || 'DESIGN_STUDIO_LIMIT',
            message: preAuth.message || 'Subtitle render limit reached for your plan.'
          })
        };
      }

      const spokenSubtitleText = stripAudioTags(previewText) || previewText;
      const detectedLang = language || detectSubtitleLanguage(spokenSubtitleText);
      const narration = await resolveNarrationAudioUrl({
        db,
        voiceId: voiceId || 'adam',
        elevenLabsVoiceId,
        text: previewText,
        voiceSpeed,
        voiceModel: voiceModel || model || null,
        enableAudioTags: enableAudioTags !== undefined ? enableAudioTags : true
      });

      const dur = Number(Math.max(3.5, Math.min(12.0, narration.durationSec || 4.5)).toFixed(2));
      const zvidSubtitle = toZvidSubtitleSettings(subtitleSettings, spokenSubtitleText, dur, detectedLang, aspectRatio || subtitleSettings.aspectRatio || '9:16');
      const safeBg = normalizeHex6(backgroundColor, '#0F172A').slice(0, 7);

      const isVideoContainer = /\.mp4(?:$|\?)/i.test(narration.url);
      const zvidInnerPayload = {
        name: `bangai-sub-${Date.now()}`,
        duration: dur,
        resolution: 'youtube-short',
        frameRate: 30,
        backgroundColor: safeBg,
        outputFormat: 'mp4',
        // Keep narration audio stream intact with opacity:0 so JSON2Video's blank 360p video track doesn't paint black over studio backgroundColor
        visuals: isVideoContainer
          ? [{ type: 'VIDEO', src: narration.url, volume: 1.0, opacity: 0, enterBegin: 0, exitEnd: dur }]
          : [],
        audios: isVideoContainer
          ? []
          : [{ src: narration.url, volume: 1.0, enter: 0, exit: dur }],
        subtitle: zvidSubtitle
      };

      const zvidSubmit = await withZvidRetry(async (apiKey) => {
        const res = await fetch('https://api.zvid.io/api/render/api-key', {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ payload: zvidInnerPayload }),
          signal: AbortSignal.timeout(12000)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.jobId) {
          const detailMsg = Array.isArray(data.details) && data.details[0]?.message
            ? ` (${data.details[0].field || ''}: ${data.details[0].message})`
            : '';
          const err = new Error((data.message || data.error || `Zvid HTTP ${res.status}`) + detailMsg);
          err.status = res.status;
          throw err;
        }
        return { jobId: data.jobId, apiKey };
      }, 4);

      // Commit subtitle preview daily usage now that Zvid job was accepted
      const committed = await authorizeDesignPreview(db, {
        userId: auth.userId,
        email: auth.email,
        kind: 'subtitle',
        text: previewText,
        subtitleSettings,
        requestId: zvidSubmit.jobId,
        dryRun: false
      }).catch(() => null);

      if (db) {
        await db.collection('previews').updateOne(
          { project: zvidSubmit.jobId },
          {
            $set: {
              project: zvidSubmit.jobId,
              engine: 'zvid',
              apiKey: zvidSubmit.apiKey,
              userId: auth.userId,
              email: auth.email,
              createdAt: new Date()
            }
          },
          { upsert: true }
        ).catch(() => {});
      }

      return {
        statusCode: 200,
        headers: HEADERS,
        body: JSON.stringify({
          success: true,
          engine: 'zvid',
          engineLabel: 'Zvid.io Native Kinetic Renderer (1080x1920)',
          status: 'rendering',
          project: zvidSubmit.jobId,
          billing: committed?.billing || preAuth.billing || null
        })
      };
    } catch (err) {
      console.error('[preview-subtitle POST] Error:', err.message);
      return {
        statusCode: 500,
        headers: HEADERS,
        body: JSON.stringify({
          success: false,
          error: err.message || 'Failed to initialize Zvid subtitle preview'
        })
      };
    }
  }

  return { statusCode: 405, headers: HEADERS, body: JSON.stringify({ error: 'Method Not Allowed' }) };
};
