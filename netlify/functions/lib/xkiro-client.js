/**
 * Shared xKiro LLM API Client & Admin KeyVault Rotation Engine
 * Reads active keys dynamically from MongoDB (`api_keys._id = 'xkiro_keys'`),
 * managed in the Admin Panel Key Vault, with round-robin key rotation,
 * automatic key failover, secondary backup pool recovery, and model cascade.
 */

import { getDb } from '../db.js';

export const XKIRO_BASE_URL = (process.env.XKIRO_BASE_URL || 'https://api.xkiro.com/v1').replace(/\/+$/, '');
export const XKIRO_DEFAULT_MODEL = process.env.XKIRO_DEFAULT_MODEL || 'qwen/qwen3.8-max:free';
export const XKIRO_FAST_MODEL = process.env.XKIRO_FAST_MODEL || 'cohere/command-a';
export const XKIRO_FALLBACK_MODELS = [
  'cohere/command-a',
  'qwen/qwen3.5-omni-flash:free',
  'qwen/qwen3.8-max:free',
  'qwen/qwen3.8-max-preview:free',
  'cohere/command-r-08-2024'
];

const ENV_AND_DEFAULT_KEYS = [
  process.env.XKIRO_API_KEY_1 || '',
  process.env.XKIRO_API_KEY_2 || '',
  process.env.XKIRO_API_KEY_3 || '',
  'sk-xt-450bf12af511af1eceb44dd398886c93a08b8bc52341e623',
  'sk-xt-e2786f0d32f17f1a0211ec5f1333c45379691ec0d6f9c954'
].map(k => String(k || '').trim()).filter(Boolean);

/** Mask an API key for safe telemetry and logging. */
export function maskXkiroKey(key) {
  const s = String(key || '').trim();
  if (!s) return '***';
  if (s.length <= 14) return `${s.slice(0, 4)}...`;
  return `${s.slice(0, 10)}...${s.slice(-4)}`;
}

const POOL_CACHE_TTL_MS = 5 * 1000;
const KEY_COOLDOWN_MS = 45 * 1000;
let cachedPoolState = null;
let cachedPoolFetchedAt = 0;
let localRotationCursor = -1;
const keyCooldownUntil = new Map();

/** Clear cached xKiro key pool (used after admin edits or in tests). */
export function clearXkiroPoolCache() {
  cachedPoolState = null;
  cachedPoolFetchedAt = 0;
  localRotationCursor = -1;
  keyCooldownUntil.clear();
}

function normalizeKeyEntries(doc) {
  if (!doc || typeof doc !== 'object') return [];
  const rawList = Array.isArray(doc.keys) && doc.keys.length > 0
    ? doc.keys
    : (Array.isArray(doc.pool) ? doc.pool : []);

  const normalized = [];
  const seen = new Set();

  for (const item of rawList) {
    const key = (typeof item === 'string' ? item : item?.key || '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const status = typeof item === 'object' ? String(item.status || 'active').toLowerCase().trim() : 'active';
    const disabled = typeof item === 'object' && (
      item.disabled === true ||
      item.enabled === false ||
      status === 'disabled' ||
      status === 'revoked'
    );
    const degraded = status === 'invalid' || status === 'exhausted';

    normalized.push({ key, status, disabled, degraded });
  }

  return normalized;
}

/**
 * Load xKiro API key pool from Admin Panel (`api_keys._id = 'xkiro_keys'`)
 * with failover fallback to `primary_llm_keys` and environment defaults.
 */
export async function loadXkiroKeyPool(db = null, { forceFresh = false } = {}) {
  const now = Date.now();
  if (!forceFresh && cachedPoolState && (now - cachedPoolFetchedAt < POOL_CACHE_TTL_MS)) {
    return cachedPoolState;
  }

  let resolvedDb = db;
  if (!resolvedDb || typeof resolvedDb.collection !== 'function') {
    resolvedDb = await getDb().catch(() => null);
  }

  let xkiroDoc = null;
  let primaryLlmDoc = null;

  if (resolvedDb && typeof resolvedDb.collection === 'function') {
    try {
      const keysCol = resolvedDb.collection('api_keys');
      [xkiroDoc, primaryLlmDoc] = await Promise.all([
        keysCol.findOne({ _id: 'xkiro_keys' }).catch(() => null),
        keysCol.findOne({ _id: 'primary_llm_keys' }).catch(() => null)
      ]);
    } catch (err) {
      console.warn('[xkiro-client] MongoDB api_keys lookup failed:', err.message);
    }
  }

  const xkiroEntries = normalizeKeyEntries(xkiroDoc);
  const healthyAdminKeys = xkiroEntries.filter(e => !e.disabled && !e.degraded).map(e => e.key);
  const degradedAdminKeys = xkiroEntries.filter(e => !e.disabled && e.degraded).map(e => e.key);

  let primaryKeys = healthyAdminKeys.length > 0 ? healthyAdminKeys : degradedAdminKeys;
  const seenPrimary = new Set(primaryKeys);

  const backupCandidates = [];
  const pushBackup = (k) => {
    const cleaned = String(k || '').trim();
    if (!cleaned || seenPrimary.has(cleaned) || backupCandidates.includes(cleaned)) return;
    backupCandidates.push(cleaned);
  };

  for (const k of degradedAdminKeys) pushBackup(k);
  for (const entry of normalizeKeyEntries(primaryLlmDoc)) {
    if (!entry.disabled) pushBackup(entry.key);
  }
  for (const envKey of ENV_AND_DEFAULT_KEYS) pushBackup(envKey);

  let source = 'admin_xkiro_keys';
  if (primaryKeys.length === 0) {
    primaryKeys = backupCandidates.splice(0, backupCandidates.length);
    source = 'fallback_pool';
  }

  const dbCursorRaw = Number(xkiroDoc?.activeKeyIndex);
  const dbActiveKeyIndex = Number.isFinite(dbCursorRaw) && dbCursorRaw >= 0 ? dbCursorRaw : 0;

  if (localRotationCursor < 0) {
    localRotationCursor = dbActiveKeyIndex;
  }

  cachedPoolState = {
    primaryKeys,
    backupKeys: backupCandidates,
    activeKeyIndex: dbActiveKeyIndex,
    source
  };
  cachedPoolFetchedAt = now;

  return cachedPoolState;
}

/** Probe an xKiro API key via GET /v1/usage for real-time Admin KeyVault status. */
export async function probeXkiroKey(apiKey) {
  const res = await fetch(`${XKIRO_BASE_URL}/usage`, {
    method: 'GET',
    headers: { 'Authorization': `Bearer ${String(apiKey || '').trim()}` }
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return {
      status: res.status === 429 ? 'rate_limited' : 'invalid',
      balance: 0,
      max: 1000000,
      unit: 'tokens',
      details: `HTTP ${res.status}: ${errText.slice(0, 90) || 'xKiro key check failed'}`
    };
  }

  const j = await res.json().catch(() => ({}));
  const freeTokens = Number(j.free_tokens?.remaining ?? 0) + Number(j.free_tokens?.bonus_remaining ?? 0);
  const dailyLimit = Math.max(1000000, Number(j.free_tokens?.limit_per_day || 1000000));
  const walletUsd = parseFloat(j.wallet?.available_usd ?? j.wallet?.balance_usd ?? 0) || 0;
  const userName = j.user?.name || 'xKiro Active';

  if (walletUsd > 0) {
    return {
      status: 'active',
      balance: walletUsd,
      max: Math.max(20, walletUsd),
      unit: 'USD',
      details: `${userName} • $${walletUsd.toFixed(2)} USD + ${freeTokens.toLocaleString()} free tokens`
    };
  }

  return {
    status: freeTokens > 50000 ? 'active' : (freeTokens > 0 ? 'low' : 'exhausted'),
    balance: freeTokens,
    max: dailyLimit,
    unit: 'tokens',
    details: `${userName} • ${freeTokens.toLocaleString()} / ${dailyLimit.toLocaleString()} free tokens remaining`
  };
}

function normalizeChatMessages(messages) {
  const list = Array.isArray(messages) ? messages : [];
  const normalized = [];

  for (const m of list) {
    if (!m || (!m.content && !m.text)) continue;
    const role = m.role === 'user' || m.role === 'system' ? m.role : 'assistant';
    if (Array.isArray(m.content)) {
      if (m.content.length > 0) normalized.push({ role, content: m.content });
      continue;
    }
    const text = typeof m.content === 'string'
      ? m.content
      : (typeof m.text === 'string' ? m.text : JSON.stringify(m.content || m.text || ''));
    if (text.trim()) {
      normalized.push({ role, content: text });
    }
  }

  return normalized.length > 0 ? normalized : [{ role: 'user', content: 'Generate response' }];
}

async function persistActiveKeyIndex(db, poolLength, nextIdx) {
  if (!db || typeof db.collection !== 'function' || poolLength <= 1) return;
  try {
    await db.collection('api_keys').updateOne(
      { _id: 'xkiro_keys' },
      { $set: { activeKeyIndex: nextIdx } }
    );
    if (cachedPoolState) {
      cachedPoolState.activeKeyIndex = nextIdx;
    }
  } catch {
    // Non-fatal: in-memory cursor still rotates cleanly
  }
}

async function attemptSingleXkiroCall(apiKey, payload, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${XKIRO_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, status: res.status, error: new Error(`HTTP ${res.status}: ${errText.slice(0, 140)}`) };
    }

    const json = await res.json();
    const msg = json.choices?.[0]?.message;
    const content = msg?.content?.trim() || '';
    if (!content) {
      return { ok: false, status: 502, error: new Error('Empty completion content from xKiro API') };
    }

    return {
      ok: true,
      content,
      reasoningContent: msg?.reasoning_content ? msg.reasoning_content.trim() : null,
      webSearch: json.web_search || null,
      usage: json.usage || null,
      modelUsed: json.model || payload.model
    };
  } catch (err) {
    const msg = err?.name === 'AbortError' ? `Request timed out after ${timeoutMs}ms` : (err?.message || 'Network error');
    return { ok: false, status: 0, error: new Error(msg) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Execute an xKiro Chat Completions call using Admin Panel key rotation (`xkiro_keys`)
 * with failover across keys and automatic fallback models.
 */
export async function callXkiroChat(options = {}) {
  const {
    db = null,
    systemPrompt = '',
    messages = [],
    model = XKIRO_DEFAULT_MODEL,
    maxTokens = 4096,
    temperature,
    timeoutMs = 8500,
    jsonMode = false,
    webSearch = false,
    reasoning = false,
    isFallback = false,
    allowBackupPool = true,
    forceFreshKeys = false
  } = options;

  let resolvedDb = db;
  if (!resolvedDb || typeof resolvedDb.collection !== 'function') {
    resolvedDb = await getDb().catch(() => null);
  }

  const poolState = await loadXkiroKeyPool(resolvedDb, { forceFresh: forceFreshKeys });
  const primaryPool = poolState.primaryKeys || [];
  const backupPool = allowBackupPool ? (poolState.backupKeys || []) : [];

  if (primaryPool.length === 0 && backupPool.length === 0) {
    throw new Error('No xKiro API keys configured in Admin Key Vault.');
  }

  const normalizedMessages = normalizeChatMessages(messages);
  const payloadMessages = systemPrompt
    ? [{ role: 'system', content: systemPrompt }, ...normalizedMessages]
    : normalizedMessages;

  const payload = {
    model,
    messages: payloadMessages,
    max_tokens: maxTokens,
    temperature: temperature ?? (reasoning ? 0.3 : 0.7)
  };

  if (reasoning) {
    payload.reasoning_effort = 'high';
    payload.thinking = { type: 'enabled', budget_tokens: 4096 };
  } else {
    payload.reasoning_effort = 'off';
  }

  if (webSearch) {
    payload.web_search = { enable: true, count: 5 };
  }

  if (jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  // Build ordered key attempt sequence: healthy primary vault keys (round-robin),
  // then recently cooled-down vault keys, then secondary backup keys.
  const now = Date.now();
  const startIndex = primaryPool.length > 0 ? (localRotationCursor % primaryPool.length) : 0;
  const healthyPrimaryQueue = [];
  const cooledPrimaryQueue = [];

  for (let i = 0; i < primaryPool.length; i++) {
    const slotIdx = (startIndex + i) % primaryPool.length;
    const key = primaryPool[slotIdx];
    const cooldownExp = keyCooldownUntil.get(key) || 0;
    const item = { key, slotIdx, isBackup: false };
    if (cooldownExp > now) {
      cooledPrimaryQueue.push(item);
    } else {
      healthyPrimaryQueue.push(item);
    }
  }

  const attemptQueue = [...healthyPrimaryQueue, ...cooledPrimaryQueue];
  for (let j = 0; j < backupPool.length; j++) {
    attemptQueue.push({ key: backupPool[j], slotIdx: j, isBackup: true });
  }

  let lastError = null;
  let allModelNotFound = true;

  for (const entry of attemptQueue) {
    const res = await attemptSingleXkiroCall(entry.key, payload, timeoutMs);
    if (res.ok) {
      keyCooldownUntil.delete(entry.key);
      if (!entry.isBackup && primaryPool.length > 0) {
        const nextIdx = (entry.slotIdx + 1) % primaryPool.length;
        localRotationCursor = nextIdx;
        await persistActiveKeyIndex(resolvedDb, primaryPool.length, nextIdx);
      }

      return {
        content: res.content,
        reasoningContent: res.reasoningContent,
        webSearch: res.webSearch,
        usage: res.usage,
        modelUsed: res.modelUsed,
        keySlot: entry.isBackup ? `backup-${entry.slotIdx + 1}` : entry.slotIdx + 1,
        poolSize: entry.isBackup ? backupPool.length : primaryPool.length,
        keyMasked: maskXkiroKey(entry.key),
        keySource: entry.isBackup ? 'backup_pool' : poolState.source
      };
    }

    lastError = res.error;
    if (res.status !== 404) {
      allModelNotFound = false;
      keyCooldownUntil.set(entry.key, Date.now() + KEY_COOLDOWN_MS);
    }
    console.warn(`[xkiro-client] ${entry.isBackup ? 'Backup' : 'Vault'} key ${maskXkiroKey(entry.key)} failed (${model}): ${res.error.message}`);

    // If model is strictly retired/404 across platform, no need to burn every remaining key before falling back
    if (res.status === 404 && !isFallback) {
      break;
    }
  }

  // Cascade to verified high-availability fallback models if primary model failed
  if (!isFallback) {
    const nextFallback = XKIRO_FALLBACK_MODELS.find(m => m !== model) || XKIRO_FALLBACK_MODELS[0];
    console.warn(`[xkiro-client] Model ${model} failed (${allModelNotFound ? '404' : lastError?.message}); cascading to ${nextFallback}...`);
    return callXkiroChat({
      ...options,
      db: resolvedDb,
      model: nextFallback,
      isFallback: true,
      timeoutMs: Math.min(timeoutMs, 5500),
      forceFreshKeys: false
    });
  }

  throw new Error(`All xKiro keys failed: ${lastError ? lastError.message : 'Unknown error'}`);
}
