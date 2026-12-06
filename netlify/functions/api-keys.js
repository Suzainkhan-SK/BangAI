import { getDb } from './db.js';

const JSON2VIDEO_KEYS = [
  '5RBJDXZfAjfT1CSJ6F18DlZ7hvACfw7hfCtEdC1p',
  'tA9Kml9h7e08F425E2l0d5N6n2d9k5n1s1v2M4a2',
  'i8s6k2N0b8f0Q5P2O4A4a9O5s9F8v8b2r7n2L9Q5',
  'k4f2J2y1m7b8V6M2G7A7P7j2Z2t6J5e4C3Q7I8M2',
  'M8x1o0S8Q9j3M3T4X9t1d3F0x1W5G3z1U0p0d8Z7',
  'x2e4z3A3F5H2R3P7A2y0U4T7P7O4R4U6v3d9y3O1',
  'u3f0b6K3D4E9c2x3T5V0N3T7a2e2U3G3X8Z5T6B9',
  'Z7f1x5z2O6c7R7R0Y8B5m2w3J3R4C4e4J3o0a6D9',
  'z1Z9t5W3K8c7T9X4O5Z1O7d8z7W5N9R2w4v7T6H4',
  'U6c8O8e7L6V8W4Y4H9C5w0L1y2k4V7R5Y3Q9D6J9',
  'X0v4d8C2X4X9d5H1T1W7D6E1C7G4W8v0c7Y4C4Z8',
  'f8Z1p4R4N9Z2b3X7K6E0V0H4b3Y3H7L1I2t9D4f9'
];

// Direct ElevenLabs API keys have been retired in favor of JSON2Video unified voices.
const ELEVENLABS_KEYS = [];

// Live pools synced with MongoDB api_keys collection (populated cleanly by refreshKeyPools)
let activeJson2VideoPool = [...JSON2VIDEO_KEYS];
let activeZvidPool = [];
let hasPaidJ2VKeyFlag = false;
let lastPoolFetchTime = 0;
const POOL_TTL_MS = 60 * 1000;

// Per-container health quarantine so exhausted / 0s / suspended keys are skipped automatically
const quarantinedKeys = new Map(); // key -> { until: number, reason: string }
const QUARANTINE_MS = 10 * 60 * 1000;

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

export async function refreshKeyPools(force = false) {
  const now = Date.now();
  if (!force && now - lastPoolFetchTime < POOL_TTL_MS && activeZvidPool.length > 0) return;

  try {
    const db = await getDb();
    if (!db) return;

    const [j2vDoc, zvidDoc] = await Promise.all([
      db.collection('api_keys').findOne({ _id: 'json2video_keys' }),
      db.collection('api_keys').findOne({ _id: 'zvid_keys' })
    ]);

    const j2vKeys = extractKeyStrings(j2vDoc);
    if (j2vKeys.length > 0) {
      // Order keys so high-balance/healthy keyMeta keys appear first, skipping <5s keys when metadata exists
      const metaMap = new Map((j2vDoc?.keyMeta || []).map(m => [m.key, m]));
      const ordered = [...j2vKeys].sort((a, b) => {
        const ma = metaMap.get(a);
        const mb = metaMap.get(b);
        const sa = ma?.seconds ?? 100;
        const sb = mb?.seconds ?? 100;
        return (Number(mb?.planId || 0) - Number(ma?.planId || 0)) || (sb - sa);
      });
      activeJson2VideoPool = ordered;
      hasPaidJ2VKeyFlag = Boolean(
        j2vDoc?.hasPaidKey ||
        (j2vDoc?.keyMeta || []).some(m => Number(m?.planId || 0) > 0)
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
  return /quota|credit|exhaust|limit|insufficient|suspended|unauthorized|forbidden|credit_wall|no time left|expired/.test(msg);
}

/**
 * Execute an async JSON2Video call with automatic key rotation & quarantine across the live MongoDB pool.
 */
export async function withJson2VideoRetry(apiCallFn, maxRetries = 8) {
  await refreshKeyPools();
  const candidates = filterHealthyKeys(activeJson2VideoPool);
  const startOffset = candidates.length > 1 ? (j2vCursor++ % Math.min(candidates.length, 5)) : 0;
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
      const shouldRotate = isKeyExhaustedOrBlocked(err) || status >= 500 || /timeout|aborted|fetch failed/i.test(msg);

      if (isKeyExhaustedOrBlocked(err)) {
        quarantineKey(apiKey, msg.slice(0, 80));
      }
      if (!shouldRotate) {
        throw err;
      }
      console.warn(`[JSON2Video] Key attempt ${i + 1}/${attempts} failed (${msg.slice(0, 100)}), rotating...`);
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

export { JSON2VIDEO_KEYS, ELEVENLABS_KEYS };
