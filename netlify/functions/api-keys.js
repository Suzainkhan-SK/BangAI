import { getDb } from './db.js';

// Direct JSON2Video keys are managed live in MongoDB (api_keys._id = "json2video_keys") via Admin Vault.
// Kept empty intentionally so expired legacy keys never poison key rotation when DB pool refreshes.
const JSON2VIDEO_KEYS = [];

// Direct ElevenLabs API keys have been retired in favor of JSON2Video unified voices.
const ELEVENLABS_KEYS = [];

// Live pools synced with MongoDB api_keys collection (populated cleanly by refreshKeyPools)
let activeJson2VideoPool = [];
let activeZvidPool = [];
let hasPaidJ2VKeyFlag = false;
let lastPoolFetchTime = 0;
const POOL_TTL_MS = 60 * 1000;

// Per-container health quarantine & balance cache so exhausted / 0s / suspended / low-credit keys are skipped cleanly
const quarantinedKeys = new Map(); // key -> { until: number, reason: string }
const j2vMetaMap = new Map(); // key -> { seconds, planId, planName, paid }
const QUARANTINE_MS = 10 * 60 * 1000;
const DEPLETED_QUARANTINE_MS = 30 * 60 * 1000;

let j2vCursor = 0;
let zvidCursor = 0;

function extractKeyStrings(doc) {
  const raw = [...(doc?.pool || []), ...(doc?.keys || [])];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const k = typeof item === 'string' ? item : item?.key;
    if (k && typeof k === 'string' && k.trim() && !seen.has(k.trim())) {
      seen.add(k.trim());
      out.push(k.trim());
    }
  }
  return out;
}

export function quarantineKey(apiKey, reason = 'rate_or_quota', ttlMs = QUARANTINE_MS) {
  if (!apiKey) return;
  quarantinedKeys.set(apiKey, { until: Date.now() + ttlMs, reason });
}

export function clearQuarantine(apiKey = null) {
  if (apiKey) quarantinedKeys.delete(apiKey);
  else quarantinedKeys.clear();
}

function filterHealthyKeys(pool) {
  const now = Date.now();
  const healthy = [];
  for (const k of pool) {
    const q = quarantinedKeys.get(k);
    if (!q || q.until <= now) {
      if (q) quarantinedKeys.delete(k);
      healthy.push(k);
    }
  }
  return healthy.length > 0 ? healthy : [...pool];
}

function parseRemainingCreditsFromError(err) {
  const status = err?.status || err?.statusCode || 0;
  const msg = String(err?.message || '');
  const m = msg.match(/needs?\s+\d+\s+credits?\s+and\s+has\s+(\d+)/i);
  if (m) return Math.max(0, Number(m[1]));
  if (
    [401, 402, 403].includes(status) ||
    /out of credits|account_suspended|no time left|expired|api key.*not associated|invalid api key|0 credits/i.test(msg)
  ) {
    return 0;
  }
  return null;
}

function getKeyTierScore(meta) {
  const sec = meta?.seconds;
  if (sec != null && Number(sec) <= 0) return -1;
  const isPaid = Boolean(meta?.paid || Number(meta?.planId || 0) > 0);
  if (isPaid && (sec == null || Number(sec) >= 5)) return 3;
  if (sec != null && Number(sec) >= 20) return 2;
  if (sec == null || Number(sec) >= 5) return 1;
  return 0; // 1s–4s keys: last resort before 0s
}

function sortJson2VideoPool(keys) {
  return [...keys].sort((a, b) => {
    const ma = j2vMetaMap.get(a);
    const mb = j2vMetaMap.get(b);
    const ta = getKeyTierScore(ma);
    const tb = getKeyTierScore(mb);
    if (tb !== ta) return tb - ta;
    const sa = ma?.seconds != null ? Number(ma.seconds) : 15;
    const sb = mb?.seconds != null ? Number(mb.seconds) : 15;
    return sb - sa;
  });
}

function getCandidateSeconds(key) {
  const m = j2vMetaMap.get(key);
  return m?.seconds != null ? Number(m.seconds) : null;
}

function filterHealthyJson2VideoKeys(pool, minRequiredSec = 0) {
  const now = Date.now();
  const nonQuarantined = [];
  for (const k of pool) {
    const q = quarantinedKeys.get(k);
    if (q && q.until > now) continue;
    if (q) quarantinedKeys.delete(k);
    const sec = getCandidateSeconds(k);
    if (sec !== null && sec <= 0) continue; // skip known 0s keys
    nonQuarantined.push(k);
  }
  const base = nonQuarantined.length > 0 ? nonQuarantined : filterHealthyKeys(pool);
  if (minRequiredSec > 0) {
    const sufficient = base.filter(k => {
      const sec = getCandidateSeconds(k);
      return sec === null || sec >= minRequiredSec;
    });
    const shortKnown = base.filter(k => {
      const sec = getCandidateSeconds(k);
      return sec !== null && sec > 0 && sec < minRequiredSec;
    });
    if (sufficient.length > 0) return [...sufficient, ...shortKnown];
  }
  return base;
}

export async function markJson2VideoKeyDepleted(apiKey, errOrMessage = '', { persist = true } = {}) {
  if (!apiKey) return;
  const errObj = typeof errOrMessage === 'string' ? { message: errOrMessage } : (errOrMessage || {});
  const parsedRemaining = parseRemainingCreditsFromError(errObj);
  const prevMeta = j2vMetaMap.get(apiKey) || { key: apiKey, planId: 0, planName: 'Free' };
  const nextSeconds = parsedRemaining !== null ? parsedRemaining : 0;

  j2vMetaMap.set(apiKey, { ...prevMeta, key: apiKey, seconds: nextSeconds });
  activeJson2VideoPool = sortJson2VideoPool(activeJson2VideoPool);

  const ttlMs = nextSeconds <= 4 ? DEPLETED_QUARANTINE_MS : 3 * 60 * 1000;
  quarantineKey(apiKey, String(errObj.message || `quota_${nextSeconds}s`).slice(0, 80), ttlMs);

  if (!persist) return;
  try {
    const db = await getDb();
    if (!db) return;
    const upd = await db.collection('api_keys').updateOne(
      { _id: 'json2video_keys', 'keyMeta.key': apiKey },
      {
        $set: {
          'keyMeta.$.seconds': nextSeconds,
          'keyMeta.$.lastRuntimeCheck': new Date(),
          updatedAt: new Date()
        }
      }
    );
    if (!upd?.matchedCount) {
      await db.collection('api_keys').updateOne(
        { _id: 'json2video_keys' },
        {
          $push: { keyMeta: { key: apiKey, seconds: nextSeconds, planId: prevMeta.planId || 0, planName: prevMeta.planName || 'Free', lastRuntimeCheck: new Date() } },
          $set: { updatedAt: new Date() }
        }
      );
    }
  } catch (dbErr) {
    console.warn('[api-keys.js] Failed persisting key quota demotion:', dbErr.message);
  }
}

export async function refreshKeyPools(force = false) {
  const now = Date.now();
  if (!force && now - lastPoolFetchTime < POOL_TTL_MS && activeJson2VideoPool.length > 0 && activeZvidPool.length > 0) return;

  try {
    const db = await getDb();
    if (!db) return;

    const [j2vDoc, zvidDoc] = await Promise.all([
      db.collection('api_keys').findOne({ _id: 'json2video_keys' }),
      db.collection('api_keys').findOne({ _id: 'zvid_keys' })
    ]);

    const j2vKeys = extractKeyStrings(j2vDoc);
    if (j2vKeys.length > 0) {
      for (const m of (j2vDoc?.keyMeta || [])) {
        if (!m?.key) continue;
        const existing = j2vMetaMap.get(m.key);
        const dbSec = m?.seconds != null ? Number(m.seconds) : null;
        // Keep freshest lower in-memory quota if it was just demoted in this container within TTL
        const finalSec = (existing?.seconds != null && dbSec != null && existing.seconds < dbSec && quarantinedKeys.has(m.key))
          ? existing.seconds
          : dbSec;
        j2vMetaMap.set(m.key, { ...m, seconds: finalSec });
      }
      activeJson2VideoPool = sortJson2VideoPool(j2vKeys);
      hasPaidJ2VKeyFlag = Boolean(
        j2vDoc?.hasPaidKey ||
        [...j2vMetaMap.values()].some(m => (Boolean(m?.paid) || Number(m?.planId || 0) > 0) && (m?.seconds == null || Number(m.seconds) >= 5))
      );
    }

    const zvidKeys = extractKeyStrings(zvidDoc);
    if (zvidKeys.length > 0) {
      activeZvidPool = zvidKeys;
    }

    lastPoolFetchTime = now;
  } catch (err) {
    console.warn('[api-keys.js] Dynamic key pool read notice:', err.message);
  }
}

export async function getJson2VideoPool() {
  await refreshKeyPools();
  return [...activeJson2VideoPool];
}

export async function getZvidPool() {
  await refreshKeyPools();
  return [...activeZvidPool];
}

export async function hasPaidJson2VideoKey() {
  await refreshKeyPools();
  return hasPaidJ2VKeyFlag;
}

export function getJson2VideoKey() {
  const candidates = filterHealthyKeys(activeJson2VideoPool);
  const idx = j2vCursor % candidates.length;
  j2vCursor = (j2vCursor + 1) % Math.max(candidates.length, 1);
  return candidates[idx];
}

export function getJamendoClientId() {
  return process.env.JAMENDO_CLIENT_ID || '';
}

export function getFreesoundApiKey() {
  return process.env.FREESOUND_API_KEY || '';
}

function isKeyExhaustedOrBlocked(err) {
  const status = err?.status || err?.statusCode || 0;
  const msg = String(err?.message || '').toLowerCase();
  if ([401, 402, 403, 429].includes(status)) return true;
  return /quota|credit|exhaust|limit|insufficient|doesn['’]t have enough|not enough|suspended|unauthorized|forbidden|credit_wall|no time left|expired|not associated with any account|invalid api key/.test(msg);
}

/**
 * Execute an async JSON2Video call with automatic key rotation, quota demotion & quarantine across the live MongoDB pool.
 */
export async function withJson2VideoRetry(apiCallFn, maxRetries = 20, options = {}) {
  const minRequiredSec = Number(options?.minRequiredSec || 0);
  await refreshKeyPools(activeJson2VideoPool.length === 0);
  const candidates = filterHealthyJson2VideoKeys(activeJson2VideoPool, minRequiredSec);
  if (candidates.length === 0) {
    throw new Error('No healthy JSON2Video API keys available in pool (json2video_keys).');
  }
  // Spread concurrent load only across the top healthy keys so we never intentionally pick a low-balance key first
  const highPoolCount = candidates.filter(k => {
    const sec = getCandidateSeconds(k);
    return sec === null ? false : sec >= Math.max(minRequiredSec, 30);
  }).length;
  const rotateWindow = highPoolCount > 1 ? Math.min(highPoolCount, 6) : Math.min(candidates.length, 2);
  const startOffset = candidates.length > 1 ? (j2vCursor++ % rotateWindow) : 0;
  const rotated = [...candidates.slice(startOffset), ...candidates.slice(0, startOffset)];
  const attempts = Math.min(Math.max(maxRetries, 1), rotated.length);

  let lastError = null;
  for (let i = 0; i < attempts; i++) {
    const apiKey = rotated[i];
    try {
      const result = await apiCallFn(apiKey, i);
      return result;
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      const status = err?.status || err?.statusCode || 0;
      const quotaBlocked = isKeyExhaustedOrBlocked(err);
      const shouldRotate = quotaBlocked || Boolean(err?.fatalRender) || status >= 500 || /timeout|aborted|fetch failed/i.test(msg);

      if (quotaBlocked) {
        await markJson2VideoKeyDepleted(apiKey, err, { persist: true }).catch(() => {});
      }
      if (!shouldRotate) {
        throw err;
      }
      console.warn(`[JSON2Video] Key attempt ${i + 1}/${attempts} failed (${msg.slice(0, 120)}), rotating...`);
    }
  }
  throw lastError || new Error('All JSON2Video API keys exhausted or busy.');
}

/**
 * Execute a Zvid.io API call with automatic key rotation across active zvid_keys in MongoDB.
 */
export async function withZvidRetry(apiCallFn, maxRetries = 4) {
  await refreshKeyPools();
  if (activeZvidPool.length === 0) {
    throw new Error('No Zvid API keys configured in Admin Key Vault (zvid_keys).');
  }
  const candidates = filterHealthyKeys(activeZvidPool);
  const startOffset = candidates.length > 1 ? (zvidCursor++ % candidates.length) : 0;
  const rotated = [...candidates.slice(startOffset), ...candidates.slice(0, startOffset)];
  const attempts = Math.min(Math.max(maxRetries, 1), rotated.length);

  let lastError = null;
  for (let i = 0; i < attempts; i++) {
    const apiKey = rotated[i];
    try {
      return await apiCallFn(apiKey, i);
    } catch (err) {
      lastError = err;
      const msg = String(err?.message || '');
      if (isKeyExhaustedOrBlocked(err)) {
        quarantineKey(apiKey, `zvid:${msg.slice(0, 80)}`, 30 * 60 * 1000);
        console.warn(`[Zvid] Key attempt ${i + 1}/${attempts} quarantined (${msg.slice(0, 100)}), rotating...`);
        continue;
      }
      if (err?.status >= 500 || /timeout|fetch failed/i.test(msg)) {
        console.warn(`[Zvid] Transient error on attempt ${i + 1}/${attempts}, retrying next key...`);
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('All Zvid API keys unavailable or exhausted.');
}

/**
 * Legacy helper kept only to avoid import failures; ElevenLabs direct calls are retired.
 */
export async function withElevenLabsRetry() {
  const err = new Error('Direct ElevenLabs API is retired. Use JSON2Video voice synthesis.');
  err.status = 410;
  throw err;
}

/**
 * Create a JSON2Video movie job using automatic key rotation.
 */
export async function json2videoCreateMovie(moviePayload) {
  return withJson2VideoRetry(async (apiKey) => {
    const res = await fetch('https://api.json2video.com/v2/movies', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey
      },
      body: JSON.stringify(moviePayload),
      signal: AbortSignal.timeout(15000)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      const msg = data.message || data.error || `JSON2Video HTTP ${res.status}`;
      const error = new Error(msg);
      error.status = res.status;
      throw error;
    }

    return { project: data.project, apiKey, data };
  }, 8);
}

/**
 * Poll a JSON2Video project until completion or error.
 */
export async function json2videoPollUntilDone(projectId, apiKey, pollIntervalMs = 2000, maxPollMs = 120000) {
  const start = Date.now();
  while (Date.now() - start < maxPollMs) {
    await new Promise(r => setTimeout(r, pollIntervalMs));
    const res = await fetch(`https://api.json2video.com/v2/movies?project=${encodeURIComponent(projectId)}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(10000)
    });
    const data = await res.json().catch(() => ({}));
    const movie = data.movie || {};
    if (movie.status === 'done' && movie.url) {
      return { status: 'done', url: movie.url, duration: movie.duration, movie };
    }
    if (movie.status === 'error') {
      throw new Error(movie.message || 'JSON2Video render error');
    }
  }
  return { status: 'processing', projectId };
}

export { JSON2VIDEO_KEYS, ELEVENLABS_KEYS, isKeyExhaustedOrBlocked };
