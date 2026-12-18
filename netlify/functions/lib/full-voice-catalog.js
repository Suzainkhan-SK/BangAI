// Shared full-catalog voice loader, deduplicator, filter/pagination engine & preview resolver
// Powers MCP list_voices, GET /api/v1/voices, GET /api/v1/voices/:id/preview,
// bangai://catalog/voices MCP resource, and /.netlify/functions/list-voices.

import fs from 'node:fs';
import path from 'node:path';
import {
  CORE_HERO_VOICES,
  FEATURED_HINDI_VOICES,
  FEATURED_KANNADA_VOICES,
  getAdminCustomVoices,
  DEFAULT_VOICE_MODEL,
  VOICE_MODEL_CATALOG,
  isAzureVoiceId
} from './voice-tiers.js';
import { sanitizeVendorBrand } from './bang-api-brand.js';

const DEFAULT_PUBLIC_ORIGIN = 'https://bangai.netlify.app';
const CATALOG_CACHE_TTL_MS = 60 * 1000;

let cachedFullRawEntries = null;
let lastFullAttemptAt = 0;
let inflightRawLoad = null;

let cachedMergedCatalog = null;
let lastMergedAt = 0;

/**
 * Normalizes any raw voice entry into the canonical white-label Bang AI voice shape.
 * Upstream raw preview URLs (if external) are tracked separately so public API JSON never exposes third-party domains.
 */
function normalizeUnifiedVoice(v, tierDefault = 'pro', sourceType = 'json2video', previewMap = null) {
  if (!v || typeof v !== 'object') return null;
  const voiceId = String(v.voice_id || v.voiceId || v.id || '').trim();
  if (!voiceId) return null;

  const isAzure = v.provider === 'azure' || v.source === 'azure' || isAzureVoiceId(voiceId);
  const provider = isAzure ? 'azure' : 'studio';
  const tier = String(v.tier || v.labels?.tier || tierDefault || 'pro').toLowerCase().trim();
  const slug = String(v.slug || v.id || voiceId).trim();
  const rawPreview = String(v.preview_url || v.previewUrl || '').trim();
  const hasThirdPartyDomain = /elevenlabs|eleven-public-prod|json2video/i.test(rawPreview);
  const safeName = sanitizeVendorBrand(String(v.name || voiceId));
  const language = String(v.language || v.labels?.language || 'English').trim() || 'English';
  const rawDesc = String(v.description || v.labels?.description || `${safeName} (${language})`).trim();

  if (previewMap && rawPreview) {
    previewMap.set(voiceId.toLowerCase(), rawPreview);
    if (slug) previewMap.set(slug.toLowerCase(), rawPreview);
  }

  return {
    voiceId,
    slug,
    name: safeName,
    provider,
    defaultVoiceModel: provider === 'azure' ? 'azure' : DEFAULT_VOICE_MODEL,
    supportsAudioTags: provider !== 'azure',
    tier,
    freeAllowed: v.freeAllowed !== false && tier !== 'vip',
    category: String(v.category || 'general').trim() || 'general',
    gender: String(v.gender || v.labels?.gender || 'unknown').trim() || 'unknown',
    language,
    accent: String(v.accent || v.labels?.accent || 'Standard').trim() || 'Standard',
    age: String(v.age || v.labels?.age || 'adult').trim() || 'adult',
    flag: String(v.flag || '').trim() || undefined,
    description: sanitizeVendorBrand(rawDesc),
    useCase: String(v.use_case || v.useCase || v.labels?.use_case || 'Shorts Narration').trim(),
    popularity: Number.isFinite(Number(v.popularity)) ? Number(v.popularity) : 0,
    source: sourceType,
    previewEndpoint: `/api/v1/voices/${encodeURIComponent(voiceId)}/preview`,
    ...(rawPreview && !hasThirdPartyDomain ? { previewUrl: rawPreview } : {})
  };
}

/**
 * Strips secondary verbose fields for large-page / full-catalog queries so responses stay fast and well under 6 MB.
 */
export function toCompactVoice(v) {
  return {
    voiceId: v.voiceId,
    ...(v.slug && v.slug !== v.voiceId ? { slug: v.slug } : {}),
    name: v.name,
    provider: v.provider,
    tier: v.tier,
    ...(v.freeAllowed === false ? { freeAllowed: false } : {}),
    gender: v.gender,
    language: v.language,
    accent: v.accent
  };
}

function parseRawVoicePayload(parsed) {
  return Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.voices) ? parsed.voices : []);
}

/**
 * Loads the complete 23,858+ json2videoVoices.json catalog from local filesystem (dev/tests/bundled)
 * or falls back to the deployed static CDN asset when running in a Netlify Lambda zip.
 * Never caches empty arrays on transient failure.
 */
export async function loadFullJson2VideoCatalogAsync({ origin = DEFAULT_PUBLIC_ORIGIN } = {}) {
  if (Array.isArray(cachedFullRawEntries) && cachedFullRawEntries.length > 0) {
    return cachedFullRawEntries;
  }
  if (inflightRawLoad) {
    return inflightRawLoad;
  }
  // Brief cooldown after transient CDN errors to avoid hammering if offline
  if (lastFullAttemptAt && (Date.now() - lastFullAttemptAt < 10000)) {
    return [];
  }

  inflightRawLoad = (async () => {
    lastFullAttemptAt = Date.now();
    const localCandidates = [];
    try {
      localCandidates.push(new URL('../../../public/data/json2videoVoices.json', import.meta.url));
      localCandidates.push(new URL('../../../dist/data/json2videoVoices.json', import.meta.url));
    } catch {}
    try {
      localCandidates.push(path.resolve(process.cwd(), 'public/data/json2videoVoices.json'));
      localCandidates.push(path.resolve(process.cwd(), 'dist/data/json2videoVoices.json'));
    } catch {}

    for (const candidate of localCandidates) {
      try {
        if (fs.existsSync(candidate)) {
          const raw = fs.readFileSync(candidate, 'utf8');
          const list = parseRawVoicePayload(JSON.parse(raw));
          if (list.length > 0) {
            cachedFullRawEntries = list;
            return list;
          }
        }
      } catch {}
    }

    const cleanOrigin = String(origin || '').replace(/\/$/, '');
    const envOrigin = String(process.env.URL || process.env.DEPLOY_PRIME_URL || '').replace(/\/$/, '');
    const remoteUrls = [...new Set([
      cleanOrigin && /^https?:\/\//i.test(cleanOrigin) && !/localhost|127\.0\.0\.1/i.test(cleanOrigin)
        ? `${cleanOrigin}/data/json2videoVoices.json`
        : '',
      envOrigin && /^https?:\/\//i.test(envOrigin)
        ? `${envOrigin}/data/json2videoVoices.json`
        : '',
      `${DEFAULT_PUBLIC_ORIGIN}/data/json2videoVoices.json`
    ].filter(Boolean))];

    for (const remoteUrl of remoteUrls) {
      try {
        const res = await fetch(remoteUrl, { signal: AbortSignal.timeout(12000) });
        if (!res.ok) continue;
        const parsed = await res.json();
        const list = parseRawVoicePayload(parsed);
        if (list.length > 0) {
          cachedFullRawEntries = list;
          return list;
        }
      } catch {}
    }

    return [];
  })();

  try {
    return await inflightRawLoad;
  } finally {
    inflightRawLoad = null;
  }
}

function buildCatalogSummary(voices) {
  const langMap = new Map();
  const providerCounts = { azure: 0, studio: 0 };
  const tierCounts = { free: 0, starter: 0, pro: 0, vip: 0 };
  const categorySet = new Set();

  for (const v of voices) {
    const lang = v.language || 'English';
    langMap.set(lang, (langMap.get(lang) || 0) + 1);
    if (v.provider === 'azure') providerCounts.azure += 1;
    else providerCounts.studio += 1;
    const t = tierCounts[v.tier] !== undefined ? v.tier : 'pro';
    tierCounts[t] += 1;
    if (v.category) categorySet.add(v.category);
  }

  const languages = Array.from(langMap.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));

  return {
    totalAvailable: voices.length,
    languageCount: languages.length,
    languages,
    providers: providerCounts,
    tiers: tierCounts,
    categories: Array.from(categorySet)
  };
}

/**
 * Returns the complete unified website voice catalog:
 *   Admin Custom Voices -> Core Hero Voices -> Featured Hindi Voices -> Full 23.8K Catalog,
 * excluding any voice IDs disabled in Admin Design Studio settings.
 */
export async function getUnifiedWebsiteVoicesAsync({ origin = DEFAULT_PUBLIC_ORIGIN, db = null, forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedMergedCatalog && cachedMergedCatalog.voices.length > 50 && (now - lastMergedAt < CATALOG_CACHE_TTL_MS)) {
    return cachedMergedCatalog;
  }

  const [customVoices, fullRaw, designSettingsDoc] = await Promise.all([
    getAdminCustomVoices(forceRefresh).catch(() => []),
    loadFullJson2VideoCatalogAsync({ origin }).catch(() => []),
    db && typeof db.collection === 'function'
      ? db.collection('platform_settings').findOne({ _id: 'design_studio' }).catch(() => null)
      : Promise.resolve(null)
  ]);

  const disabledSet = new Set(
    (Array.isArray(designSettingsDoc?.disabledVoiceIds) ? designSettingsDoc.disabledVoiceIds : [])
      .map(id => String(id || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const merged = [];
  const seenKeys = new Set();
  const previewUrlMap = new Map();

  const pushGroup = (items, defaultTier, sourceType) => {
    for (const raw of items || []) {
      const norm = normalizeUnifiedVoice(raw, defaultTier, sourceType, previewUrlMap);
      if (!norm) continue;
      const idKey = norm.voiceId.toLowerCase();
      const slugKey = norm.slug.toLowerCase();
      if (disabledSet.has(idKey) || disabledSet.has(slugKey)) continue;
      if (seenKeys.has(idKey) || (slugKey && seenKeys.has(slugKey))) continue;
      seenKeys.add(idKey);
      if (slugKey) seenKeys.add(slugKey);
      merged.push(norm);
    }
  };

  pushGroup(customVoices, 'starter', 'admin_vault');
  pushGroup(CORE_HERO_VOICES, 'free', 'curated');
  pushGroup(FEATURED_HINDI_VOICES, 'starter', 'curated');
  pushGroup(FEATURED_KANNADA_VOICES, 'starter', 'curated');
  pushGroup(fullRaw, 'pro', 'json2video');

  const summary = buildCatalogSummary(merged);
  const result = { voices: merged, summary, previewUrlMap };
  if (merged.length > 50) {
    cachedMergedCatalog = result;
    lastMergedAt = now;
  }
  return result;
}

/**
 * Resolves cached/static upstream preview audio URL for any voice in the unified catalog.
 */
export async function resolveVoicePreviewSourceAsync({ voiceId, origin = DEFAULT_PUBLIC_ORIGIN, db = null } = {}) {
  const key = String(voiceId || '').trim().toLowerCase();
  if (!key) return null;
  const { voices, previewUrlMap } = await getUnifiedWebsiteVoicesAsync({ origin, db });
  const matchedVoice = voices.find(v => v.voiceId.toLowerCase() === key || v.slug.toLowerCase() === key) || null;
  const previewUrl =
    previewUrlMap.get(key) ||
    (matchedVoice ? previewUrlMap.get(matchedVoice.voiceId.toLowerCase()) : '') ||
    matchedVoice?.previewUrl ||
    '';
  return { voice: matchedVoice, previewUrl };
}

/**
 * Filters and paginates the complete website voice catalog cleanly.
 * Automatically projects compact items when limit > 500 to stay safely below Lambda 6 MB payload caps.
 */
export function queryUnifiedVoices({ voices = [], summary = null, query = {} } = {}) {
  const g = String(query.gender || '').toLowerCase().trim();
  const a = String(query.accent || '').toLowerCase().trim();
  const l = String(query.language || '').toLowerCase().trim();
  const p = String(query.provider || '').toLowerCase().trim();
  const t = String(query.tier || '').toLowerCase().trim();
  const c = String(query.category || '').toLowerCase().trim();
  const q = String(query.q || query.query || '').toLowerCase().trim();
  const freeRaw = query.freeAllowed !== undefined ? String(query.freeAllowed).toLowerCase().trim() : '';
  const allFlag = String(query.all || '').toLowerCase() === 'true';
  const compactRequested = ['true', '1', 'yes'].includes(String(query.compact || '').toLowerCase().trim());

  let filtered = Array.isArray(voices) ? voices : [];
  if (g && g !== 'all') filtered = filtered.filter(v => String(v.gender || '').toLowerCase() === g);
  if (a && a !== 'all') filtered = filtered.filter(v => String(v.accent || '').toLowerCase().includes(a));
  if (l && l !== 'all') filtered = filtered.filter(v => String(v.language || '').toLowerCase().includes(l));
  if (p && p !== 'all') {
    const pNorm = p === 'elevenlabs' ? 'studio' : p;
    filtered = filtered.filter(v => String(v.provider || '').toLowerCase() === pNorm || String(v.provider || '').toLowerCase() === p);
  }
  if (t && t !== 'all') filtered = filtered.filter(v => String(v.tier || '').toLowerCase() === t);
  if (c && c !== 'all') filtered = filtered.filter(v => String(v.category || '').toLowerCase().includes(c));
  if (freeRaw === 'true' || freeRaw === 'false') {
    const wantFree = freeRaw === 'true';
    filtered = filtered.filter(v => Boolean(v.freeAllowed) === wantFree);
  }
  if (q) {
    filtered = filtered.filter(v =>
      String(v.name || '').toLowerCase().includes(q) ||
      String(v.description || '').toLowerCase().includes(q) ||
      String(v.language || '').toLowerCase().includes(q) ||
      String(v.accent || '').toLowerCase().includes(q) ||
      String(v.category || '').toLowerCase().includes(q) ||
      String(v.useCase || '').toLowerCase().includes(q) ||
      String(v.voiceId || '').toLowerCase().includes(q) ||
      String(v.slug || '').toLowerCase().includes(q)
    );
  }

  const maxAllowedLimit = compactRequested ? 25000 : 2000;
  const rawLimit = Number(query.limit);
  const defaultLimit = allFlag ? 500 : 100;
  const requestedLimit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.max(1, Math.min(25000, Math.floor(rawLimit)))
    : defaultLimit;

  const rawOffset = Number(query.offset);
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

  const useCompact = compactRequested || requestedLimit > 500 || (allFlag && !Number.isFinite(rawLimit));
  const autoCompacted = !compactRequested && useCompact;
  const limit = useCompact ? requestedLimit : Math.min(maxAllowedLimit, requestedLimit);

  const totalMatched = filtered.length;
  const rawSlice = filtered.slice(offset, offset + limit);
  const resultVoices = useCompact ? rawSlice.map(toCompactVoice) : rawSlice;

  const hasMore = offset + rawSlice.length < totalMatched;
  const nextOffset = hasMore ? offset + rawSlice.length : null;
  const resolvedSummary = summary || buildCatalogSummary(voices);

  return {
    total: resultVoices.length,
    totalAvailable: resolvedSummary.totalAvailable,
    totalMatched,
    offset,
    limit,
    hasMore,
    nextOffset,
    compact: useCompact,
    autoCompacted,
    catalogSummary: {
      totalAvailable: resolvedSummary.totalAvailable,
      languageCount: resolvedSummary.languageCount,
      providers: resolvedSummary.providers,
      tiers: resolvedSummary.tiers,
      languages: resolvedSummary.languages
    },
    defaultVoiceModel: DEFAULT_VOICE_MODEL,
    voiceModels: VOICE_MODEL_CATALOG,
    voices: resultVoices
  };
}
