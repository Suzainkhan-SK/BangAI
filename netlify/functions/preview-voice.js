// Netlify Function: preview-voice
// POST /.netlify/functions/preview-voice
// GET  /.netlify/functions/preview-voice?project={id}
// Unified JSON2Video voice synthesizer (Microsoft Azure Neural + ElevenLabs Library via JSON2Video)
// Includes server-side MongoDB caching, smart key rotation/quarantine, and zero-waste metering.

import crypto from 'crypto';
import { getDb } from './db.js';
import { extractUserFromAuthHeader } from './lib/auth.js';
import {
  withJson2VideoRetry,
  getJson2VideoPool,
  JSON2VIDEO_KEYS,
  markJson2VideoKeyDepleted,
  isKeyExhaustedOrBlocked
} from './api-keys.js';
import { authorizeDesignPreview, findUserByIdentity, assertUserActive } from './lib/billing-engine.js';
import { resolveVoiceSpecAsync, resolveVoiceModel, prepareTtsText, supportsAudioTags, DEFAULT_VOICE_MODEL } from './lib/voice-tiers.js';

const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_CACHE_BYTES = 1.4 * 1024 * 1024; // Keep Mongo cache lean (<1.4MB per sample)

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS'
};

function makeCacheKey({ resolvedId, model, speed, text }) {
  return crypto
    .createHash('sha256')
    .update(`${model}:${resolvedId}:${Number(speed || 1).toFixed(2)}:${text}`)
    .digest('hex');
}

function isTrustedSampleProxyUrl(raw = '') {
  const s = String(raw || '').trim();
  return s.startsWith('https://storage.googleapis.com/eleven-public-prod/') ||
    s.startsWith('https://cdn.json2video.com/');
}

function isTrustedStreamUrl(raw = '') {
  const s = String(raw || '').trim();
  return /^https:\/\/(?:[a-z0-9-]+\.)*json2video(?:-cdn\d*)?\.(?:com|s3\.amazonaws\.com)\//i.test(s) ||
    /^https:\/\/json2video-cdn\d+\.s3\.amazonaws\.com\//i.test(s);
}

async function fetchMediaAsBase64(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_CACHE_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_CACHE_BYTES) return null;
    return buf.toString('base64');
  } catch {
    return null;
  }
}

async function savePreviewCache(db, previewDoc, audioUrl, base64Audio) {
  if (!db || !previewDoc?.cacheKey) return;
  try {
    await db.collection('voice_preview_cache').updateOne(
      { _id: previewDoc.cacheKey },
      {
        $set: {
          _id: previewDoc.cacheKey,
          voiceId: previewDoc.voiceId || '',
          model: previewDoc.model || DEFAULT_VOICE_MODEL,
          speed: previewDoc.speed || 1.0,
          audioUrl: audioUrl || '',
          audioBase64: base64Audio || null,
          mimeType: 'audio/mp4',
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
  } catch (_) {}
}

async function commitBillingOnce(db, projectId, identity) {
  if (!db) return null;
  let userId = identity?.userId;
  let email = identity?.email;

  if (projectId) {
    const lock = await db.collection('previews').findOneAndUpdate(
      { project: projectId, billingCommitted: { $ne: true } },
      { $set: { billingCommitted: true, completedAt: new Date() } },
      { returnDocument: 'before' }
    );
    const prev = lock?.value !== undefined ? lock.value : lock;
    if (!prev) {
      return null; // Already billed for this projectId
    }
    userId = userId || prev.userId;
    email = email || prev.email;
  }

  if (!userId && !email) return null;
  const committed = await authorizeDesignPreview(db, {
    userId,
    email,
    kind: 'voice',
    voiceId: 'cached-commit',
    dryRun: false
  }).catch(() => null);

  return committed?.billing || null;
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }

  const db = await getDb().catch(() => null);
  const authPayload = await extractUserFromAuthHeader(event, db);
  if (!authPayload?.userId) {
    return {
      statusCode: 401,
      headers: HEADERS,
      body: JSON.stringify({ success: false, error: 'Authentication required to generate voice previews.' })
    };
  }

  if (db) {
    const userDoc = await findUserByIdentity(db, { userId: authPayload.userId, email: authPayload.email });
    if (userDoc) {
      const activeCheck = assertUserActive(userDoc);
      if (!activeCheck.ok) {
        return {
          statusCode: activeCheck.statusCode || 403,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: activeCheck.message })
        };
      }
    }
  }

  // ─── 1. GET: SAMPLE PROXY / STREAM PROXY / POLL JSON2VIDEO TTS PROJECT ───────
  if (event.httpMethod === 'GET') {
    try {
      const qs = event.queryStringParameters || {};

      // 1a) Same-origin CORS-safe sample proxy (fixes GCS text/plain, missing ACAO, and dead 404/401 URLs)
      if (qs.sampleUrl !== undefined || qs.sampleVoiceId !== undefined) {
        const rawSampleUrl = String(qs.sampleUrl || '').trim();
        const rawSampleVoiceId = String(qs.sampleVoiceId || '').trim();
        const resolvedVoice = rawSampleVoiceId ? await resolveVoiceSpecAsync(rawSampleVoiceId).catch(() => null) : null;
        const voiceLookupIds = [...new Set([rawSampleVoiceId, resolvedVoice?.resolvedId].filter(Boolean))];

        if (db && voiceLookupIds.length > 0) {
          const cachedSample = await db.collection('voice_preview_cache').findOne(
            { voiceId: { $in: voiceLookupIds }, audioBase64: { $type: 'string', $ne: '' } },
            { sort: { updatedAt: -1 } }
          ).catch(() => null);
          if (cachedSample?.audioBase64) {
            return {
              statusCode: 200,
              headers: HEADERS,
              body: JSON.stringify({
                success: true,
                cached: true,
                source: 'cache',
                mimeType: cachedSample.mimeType === 'audio/mpeg' ? 'audio/mpeg' : 'audio/mp4',
                audio: cachedSample.audioBase64,
                audioUrl: cachedSample.audioUrl || null
              })
            };
          }
        }

        if (rawSampleUrl && isTrustedSampleProxyUrl(rawSampleUrl)) {
          try {
            const upstream = await fetch(rawSampleUrl, { signal: AbortSignal.timeout(7000) });
            if (upstream.ok) {
              const ct = String(upstream.headers.get('content-type') || '').toLowerCase();
              const buf = Buffer.from(await upstream.arrayBuffer());
              const headAscii = buf.subarray(0, 64).toString('utf8').trimStart();
              const isErrorPayload = ct.includes('xml') || ct.includes('html') || ct.includes('json') ||
                headAscii.startsWith('<?xml') || headAscii.startsWith('<Error') || headAscii.startsWith('<html') || headAscii.startsWith('{');
              if (buf.length > 512 && buf.length <= MAX_CACHE_BYTES && !isErrorPayload) {
                const isMp4 = buf.subarray(4, 8).toString('ascii') === 'ftyp';
                const mimeType = isMp4 ? 'audio/mp4' : (ct.startsWith('audio/') ? ct.split(';')[0] : 'audio/mpeg');
                return {
                  statusCode: 200,
                  headers: HEADERS,
                  body: JSON.stringify({
                    success: true,
                    cached: false,
                    source: 'sample_proxy',
                    mimeType,
                    audio: buf.toString('base64')
                  })
                };
              }
            }
          } catch (_) {}
        }

        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: true,
            fallbackSynth: true,
            reason: 'Pre-recorded sample unavailable upstream; synthesize via Studio TTS.'
          })
        };
      }

      // 1b) Authenticated same-origin stream proxy for large (>1.4MB) JSON2Video S3 MP4 renders (bypasses S3 ACAO null)
      if (qs.stream) {
        const streamProjectId = String(qs.stream || '').trim();
        let targetUrl = '';
        if (db) {
          const pDoc = await db.collection('previews').findOne({ project: streamProjectId }).catch(() => null);
          if (pDoc?.audioUrl && isTrustedStreamUrl(pDoc.audioUrl)) targetUrl = pDoc.audioUrl;
          if (!targetUrl && pDoc?.cacheKey) {
            const cDoc = await db.collection('voice_preview_cache').findOne({ _id: pDoc.cacheKey }).catch(() => null);
            if (cDoc?.audioUrl && isTrustedStreamUrl(cDoc.audioUrl)) targetUrl = cDoc.audioUrl;
          }
        }
        if (!targetUrl) {
          return { statusCode: 404, headers: HEADERS, body: JSON.stringify({ success: false, error: 'Stream not found for project' }) };
        }
        const upstream = await fetch(targetUrl, { signal: AbortSignal.timeout(10000) });
        if (!upstream.ok) {
          return { statusCode: 502, headers: HEADERS, body: JSON.stringify({ success: false, error: `Upstream returned ${upstream.status}` }) };
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        return {
          statusCode: 200,
          isBase64Encoded: true,
          headers: {
            'Content-Type': 'audio/mp4',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Cache-Control': 'public, max-age=86400'
          },
          body: buf.toString('base64')
        };
      }

      const projectId = String(qs.project || '').trim();
      const clientApiKey = String(qs.apiKey || '').trim();
      if (!projectId) {
        return {
          statusCode: 400,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: 'project parameter is required' })
        };
      }

      let previewDoc = null;
      let storedKey = clientApiKey || '';
      if (db) {
        previewDoc = await db.collection('previews').findOne({ project: projectId });
        if (previewDoc?.apiKey) storedKey = previewDoc.apiKey;
      }

      // Build ordered key candidates: exact submission key first, then full live MongoDB pool
      const livePool = await getJson2VideoPool().catch(() => []);
      const candidates = [...new Set([storedKey, ...livePool, ...JSON2VIDEO_KEYS].filter(Boolean))];

      let statusData = null;
      let matchedKey = storedKey;
      for (const candidateKey of candidates.slice(0, 15)) {
        try {
          const r = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
            headers: { 'x-api-key': candidateKey },
            signal: AbortSignal.timeout(7000)
          });
          const d = await r.json().catch(() => ({}));
          if (r.ok && d?.movie) {
            statusData = d;
            matchedKey = candidateKey;
            break;
          }
        } catch (_) {}
      }

      if (!statusData?.movie) {
        return {
          statusCode: 404,
          headers: HEADERS,
          body: JSON.stringify({ success: false, error: 'Could not locate voice render job yet. Please retry.' })
        };
      }

      const movie = statusData.movie;
      if (movie.status === 'done' && movie.url) {
        const base64Audio = await fetchMediaAsBase64(movie.url);
        if (db && previewDoc) {
          await savePreviewCache(db, previewDoc, movie.url, base64Audio);
          await db.collection('previews').updateOne(
            { project: projectId },
            { $set: { audioUrl: movie.url, updatedAt: new Date() } }
          ).catch(() => {});
        }
        const billing = await commitBillingOnce(db, projectId, authPayload);

        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: true,
            status: 'done',
            provider: previewDoc?.model === 'azure' ? 'azure' : 'elevenlabs',
            voiceModel: resolveVoiceModel(previewDoc?.model, previewDoc?.voiceId),
            model: resolveVoiceModel(previewDoc?.model, previewDoc?.voiceId),
            audioUrl: movie.url,
            streamUrl: `/.netlify/functions/preview-voice?stream=${encodeURIComponent(projectId)}`,
            audio: base64Audio,
            mimeType: 'audio/mp4',
            project: projectId,
            billing
          })
        };
      }

      if (movie.status === 'error') {
        const providerErrMsg = movie.message || 'Voice preview rendering failed on provider.';
        if (isKeyExhaustedOrBlocked({ message: providerErrMsg })) {
          await markJson2VideoKeyDepleted(matchedKey || storedKey, providerErrMsg, { persist: true }).catch(() => {});

          if (previewDoc?.text && previewDoc?.voiceId && Number(previewDoc?.retryDepth || 0) < 3) {
            try {
              const estMinSec = Math.max(
                4,
                Math.ceil((String(previewDoc.text).length || 30) / (11 * Math.max(0.75, Math.min(2.5, Number(previewDoc.speed) || 1))))
              );
              const requeued = await withJson2VideoRetry(async (retryKey) => {
                const retryRes = await fetch('https://api.json2video.com/v2/movies', {
                  method: 'POST',
                  headers: { 'x-api-key': retryKey, 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    resolution: 'preview',
                    quality: 'low',
                    scenes: [
                      {
                        elements: [
                          {
                            type: 'voice',
                            voice: previewDoc.voiceId,
                            model: resolveVoiceModel(previewDoc.model, previewDoc.voiceId),
                            text: previewDoc.text,
                            speed: Number(previewDoc.speed) || 1.1
                          }
                        ]
                      }
                    ]
                  }),
                  signal: AbortSignal.timeout(10000)
                });
                const retryData = await retryRes.json().catch(() => ({}));
                if (!retryRes.ok || !retryData.success || !retryData.project) {
                  const rErr = new Error(retryData.message || retryData.error || `JSON2Video HTTP ${retryRes.status}`);
                  rErr.status = retryRes.status;
                  throw rErr;
                }
                return { project: retryData.project, apiKey: retryKey };
              }, 15, { minRequiredSec: estMinSec });

              if (requeued?.project) {
                if (db) {
                  await db.collection('previews').updateOne(
                    { project: requeued.project },
                    {
                      $set: {
                        project: requeued.project,
                        apiKey: requeued.apiKey,
                        cacheKey: previewDoc.cacheKey,
                        voiceId: previewDoc.voiceId,
                        model: previewDoc.model,
                        text: previewDoc.text,
                        speed: previewDoc.speed,
                        userId: previewDoc.userId,
                        email: previewDoc.email,
                        billingCommitted: false,
                        retryDepth: Number(previewDoc.retryDepth || 0) + 1,
                        retriedFrom: projectId,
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
                    status: 'running',
                    project: requeued.project,
                    replaceProject: requeued.project,
                    retriedFrom: projectId
                  })
                };
              }
            } catch (requeueErr) {
              console.warn('[preview-voice GET] Fallback requeue failed:', requeueErr.message);
            }
          }
        }
        return {
          statusCode: 200,
          headers: HEADERS,
          body: JSON.stringify({
            success: false,
            status: 'error',
            error: providerErrMsg,
            project: projectId
          })
        };
      }

      if (db && matchedKey && !previewDoc?.apiKey) {
        await db.collection('previews').updateOne(
          { project: projectId },
          { $set: { project: projectId, apiKey: matchedKey, updatedAt: new Date() } },
          { upsert: true }
        ).catch(() => {});
      }

      return {
        statusCode: 200,
        headers: HEADERS,
        body: JSON.stringify({
          success: true,
          status: movie.status || 'running',
          provider: previewDoc?.model === 'azure' ? 'azure' : 'elevenlabs',
          voiceModel: resolveVoiceModel(previewDoc?.model, previewDoc?.voiceId),
          model: resolveVoiceModel(previewDoc?.model, previewDoc?.voiceId),
          project: projectId
        })
      };
    } catch (err) {
      console.error('[preview-voice GET] error:', err.message);
      return {
        statusCode: 500,
        headers: HEADERS,
        body: JSON.stringify({ success: false, error: err.message })
      };
    }
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: HEADERS, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  // ─── 2. POST: SYNTHESIZE VIA JSON2VIDEO (CACHE-FIRST, ZERO DIRECT ELEVENLABS) ─
  try {
    const { voiceId, text, speed, provider, voiceModel, model, enableAudioTags } = JSON.parse(event.body || '{}');
    if (!voiceId || !text || !String(text).trim()) {
      return {
        statusCode: 400,
        headers: HEADERS,
        body: JSON.stringify({ success: false, error: 'voiceId and text are required' })
      };
    }

    const trimmedText = String(text).trim();
    const rawSpd = parseFloat(speed);
    const voiceSpeed = Number.isFinite(rawSpd) && rawSpd > 0 ? Math.min(Math.max(Number(rawSpd.toFixed(2)), 0.5), 4.0) : 1.0;
    const requestedModel = voiceModel || model || (provider && !['elevenlabs', 'studio'].includes(String(provider).toLowerCase()) ? provider : null);
    const voiceSpec = await resolveVoiceSpecAsync(voiceId, provider, requestedModel);
    const audioTagsEnabled = enableAudioTags !== undefined ? enableAudioTags : true;
    const preparedText = prepareTtsText(trimmedText, { voiceModel: voiceSpec.model, enableAudioTags: audioTagsEnabled }) || trimmedText;
    const j2vText = preparedText.length > 520 ? preparedText.slice(0, 520) : preparedText;

    // Step 2a: Pre-flight authorization (dryRun: tier + chars + daily cap check without deducting yet)
    const preAuth = await authorizeDesignPreview(db, {
      userId: authPayload.userId,
      email: authPayload.email,
      kind: 'voice',
      text: j2vText,
      voiceId: voiceSpec.resolvedId,
      provider: voiceSpec.provider,
      dryRun: true
    });

    if (!preAuth.ok) {
      return {
        statusCode: preAuth.statusCode || 403,
        headers: HEADERS,
        body: JSON.stringify({
          success: false,
          error: preAuth.message,
          errorCode: preAuth.error,
          feature: preAuth.feature
        })
      };
    }

    const cacheKey = makeCacheKey({
      resolvedId: voiceSpec.resolvedId,
      model: voiceSpec.model,
      speed: voiceSpeed,
      text: j2vText
    });

    // Step 2b: Instant MongoDB cache replay (<150ms, zero key burn, zero daily quota burn!)
    if (db) {
      const cached = await db.collection('voice_preview_cache').findOne({ _id: cacheKey }).catch(() => null);
      if (cached && cached.updatedAt && (Date.now() - new Date(cached.updatedAt).getTime() < CACHE_TTL_MS)) {
        if (cached.audioBase64 || cached.audioUrl) {
          return {
            statusCode: 200,
            headers: HEADERS,
            body: JSON.stringify({
              success: true,
              cached: true,
              status: 'done',
              provider: voiceSpec.provider,
              voiceModel: voiceSpec.model,
              model: voiceSpec.model,
              supportsAudioTags: supportsAudioTags(voiceSpec.model, audioTagsEnabled),
              voiceId: voiceSpec.resolvedId,
              tier: voiceSpec.tier,
              audio: cached.audioBase64 || null,
              audioUrl: cached.audioUrl || null,
              mimeType: cached.mimeType === 'audio/mpeg' ? 'audio/mpeg' : 'audio/mp4',
              billing: preAuth.billing || null
            })
          };
        }
      }
    }

    // Step 2c: Dispatch TTS render cleanly via smart JSON2Video key rotation (skipping depleted/short-quota keys)
    const estimatedVoiceSec = Math.max(
      4,
      Math.ceil((j2vText.length || 30) / (11 * Math.max(0.75, Math.min(2.5, voiceSpeed || 1))))
    );
    const json2VideoResult = await withJson2VideoRetry(async (apiKey) => {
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
                  voice: voiceSpec.resolvedId,
                  model: voiceSpec.model,
                  text: j2vText,
                  speed: voiceSpeed
                }
              ]
            }
          ]
        }),
        signal: AbortSignal.timeout(12000)
      });

      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !createData.success || !createData.project) {
        const msg = createData.message || createData.error || `JSON2Video HTTP ${createRes.status}`;
        const err = new Error(msg);
        err.status = createRes.status;
        throw err;
      }

      const projectId = createData.project;

      // Fast server-side poll up to 7.5s so short samples AND async insufficient-credit rejections resolve in one request!
      const start = Date.now();
      let movieUrl = null;
      while (Date.now() - start < 7500) {
        await new Promise(r => setTimeout(r, 900));
        try {
          const statusRes = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
            headers: { 'x-api-key': apiKey },
            signal: AbortSignal.timeout(6000)
          });
          const statusData = await statusRes.json().catch(() => ({}));
          if (statusData?.movie?.status === 'done' && statusData?.movie?.url) {
            movieUrl = statusData.movie.url;
            break;
          }
          if (statusData?.movie?.status === 'error') {
            const renderErr = new Error(statusData.movie.message || 'Voice synthesis failed during render');
            renderErr.fatalRender = true;
            throw renderErr;
          }
        } catch (pollErr) {
          if (pollErr?.fatalRender) throw pollErr;
        }
      }

      if (db) {
        await db.collection('previews').updateOne(
          { project: projectId },
          {
            $set: {
              project: projectId,
              apiKey,
              cacheKey,
              voiceId: voiceSpec.resolvedId,
              model: voiceSpec.model,
              text: j2vText,
              speed: voiceSpeed,
              userId: authPayload.userId,
              email: authPayload.email,
              billingCommitted: false,
              retryDepth: 0,
              createdAt: new Date(),
              ...(movieUrl ? { audioUrl: movieUrl, updatedAt: new Date() } : {})
            }
          },
          { upsert: true }
        ).catch(() => {});
      }

      if (!movieUrl) {
        return {
          status: 'processing',
          project: projectId
        };
      }

      const base64Audio = await fetchMediaAsBase64(movieUrl);
      if (db) {
        await savePreviewCache(db, { cacheKey, voiceId: voiceSpec.resolvedId, model: voiceSpec.model, speed: voiceSpeed }, movieUrl, base64Audio);
      }
      return {
        status: 'done',
        project: projectId,
        audio: base64Audio,
        audioUrl: movieUrl,
        streamUrl: `/.netlify/functions/preview-voice?stream=${encodeURIComponent(projectId)}`,
        mimeType: 'audio/mp4'
      };
    }, 25, { minRequiredSec: estimatedVoiceSec });

    let finalBilling = preAuth.billing || null;
    if (json2VideoResult.status === 'done') {
      const committedBilling = await commitBillingOnce(db, json2VideoResult.project, authPayload);
      if (committedBilling) finalBilling = committedBilling;
    }

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        success: true,
        provider: voiceSpec.provider,
        voiceModel: voiceSpec.model,
        model: voiceSpec.model,
        supportsAudioTags: supportsAudioTags(voiceSpec.model, audioTagsEnabled),
        voiceId: voiceSpec.resolvedId,
        tier: voiceSpec.tier,
        status: json2VideoResult.status,
        project: json2VideoResult.project,
        audio: json2VideoResult.audio || null,
        audioUrl: json2VideoResult.audioUrl || null,
        streamUrl: json2VideoResult.streamUrl || (json2VideoResult.project ? `/.netlify/functions/preview-voice?stream=${encodeURIComponent(json2VideoResult.project)}` : null),
        mimeType: json2VideoResult.mimeType || 'audio/mp4',
        billing: finalBilling
      })
    };
  } catch (err) {
    console.error('[preview-voice POST] error:', err.message);
    return {
      statusCode: 500,
      headers: HEADERS,
      body: JSON.stringify({
        success: false,
        error: err.message || 'Failed to generate voice preview'
      })
    };
  }
};
