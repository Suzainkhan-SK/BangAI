// Netlify Function: api-v1
// Public REST & MCP Entrypoint: /api/v1/* (plus /llms.txt, /openapi.json, /mcp via netlify.toml)
// Authenticates `bg_live_...` Developer API keys and session JWTs, enforces white-label Bang AI branding,
// supports Free Sandbox read/discovery + tiered creation scopes, sliding RPM limits, idempotency,
// transparent multi-engine vision failover, signed HMAC webhooks, and full Streamable HTTP MCP.

import fs from 'node:fs';
import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
import {
  DEFAULT_VOICE_MODEL,
  VOICE_MODEL_CATALOG,
  resolveVoiceSpecAsync,
  resolveVoiceModel,
  parseAudioTagsFlag
} from './lib/voice-tiers.js';
import {
  PLAN_ORDER,
  verifyApiPrincipal,
  authorizeApiScope,
  getUserCreditBuckets,
  getPlanEntitlements,
  deliverDeveloperWebhook,
  getUserUsageSummary,
  calculateServerThumbnailCost,
  getPlanMeta
} from './lib/billing-engine.js';
import {
  sanitizeVendorBrand,
  buildApiRateHeaders,
  sanitizeErrorPayload,
  buildPublicVisionCatalog,
  resolveVisionModelTarget,
  sanitizeTemplatesForApi,
  sanitizeVoicesForApi,
  sanitizePublicJobRecord,
  buildCleanModelSlug
} from './lib/bang-api-brand.js';
import { generateLlmsTxt, generateOpenApiSpec, generateDocsMarkdown } from './lib/bang-api-specs.js';
import { MCP_TOOLS, executeMcpToolCall, handleMcpHttpRequest } from './lib/mcp-server.js';
import {
  resolveTemplateExecutionSettings,
  sanitizeTemplateOverride,
  sanitizeUserSettingsPayload,
  sanitizeSubtitleSettingsObject
} from './lib/studio-settings.js';
import { handler as generateTemplateHandler } from './generate-template.js';
import { handler as generateStoryHandler } from './generate-story.js';
import { handler as approveStoryHandler } from './approve-story.js';
import { handler as uploadYoutubeHandler } from './upload-youtube.js';
import { handler as thumbnailHandler, getThumbnailConfig } from './thumbnail.js';
import { handler as stockStudioHandler } from './stock-studio-automation.js';
import {
  BANG_AI_MODELS,
  loadChatConfiguration,
  buildPublicModelsCatalog,
  buildPublicThinkingConfig,
  loadUserChatMemory,
  mutateUserChatMemory,
  runSyncChatRequest
} from './lib/chat-orchestrator.js';
import { handler as listVoicesHandler } from './list-voices.js';
import { handler as searchMusicHandler } from './search-music.js';
import { handler as uploadMusicHandler } from './upload-music.js';
import { handler as previewVoiceHandler } from './preview-voice.js';
import { handler as previewSubtitleHandler } from './preview-subtitle.js';
import {
  SUBTITLE_STYLES,
  SUBTITLE_FONTS,
  SUBTITLE_POSITIONS,
  SUBTITLE_ANIMATIONS,
  SLIDE_DIRECTIONS
} from '../../src/data/subtitleStyles.js';
import { normalizeSubtitleStyle, normalizeSubtitlePosition, normalizeHex6, WORD_SPACING_OPTIONS, normalizeWordSpacing } from '../../src/lib/json2videoSubtitles.js';

function resolveOrigin(event) {
  const proto = String(event.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(event.headers?.host || 'bangai.netlify.app').split(',')[0].trim();
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return 'https://bangai.netlify.app';
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

function resolveApiRoute(event) {
  const qp = event.queryStringParameters || {};
  let sub = String(qp.path || '').trim();
  if (!sub) {
    const rawPath = String(event.path || '');
    sub = rawPath
      .replace(/^\/\.netlify\/functions\/api-v1\/?/, '')
      .replace(/^\/api\/v1\/?/, '');
  }
  const clean = '/' + sub.replace(/^\/+|\/+$/g, '');
  return clean === '/' ? '/health' : clean;
}

const STATIC_ROUTES = {
  '/health': { methods: ['GET'], isPublic: true },
  '/llms.txt': { methods: ['GET'], isPublic: true },
  '/llms-full.txt': { methods: ['GET'], isPublic: true },
  '/openapi.json': { methods: ['GET'], isPublic: true },
  '/docs.md': { methods: ['GET'], isPublic: true },
  '/mcp': { methods: ['GET', 'POST'], isMcp: true },
  '/me': { methods: ['GET'], requiredScope: 'read' },
  '/usage': { methods: ['GET'], requiredScope: 'read' },
  '/user-preferences': { methods: ['GET', 'POST'], requiredScope: 'read' },
  '/assets/latest': { methods: ['GET'], requiredScope: 'read' },
  '/youtube/videos': { methods: ['GET'], requiredScope: 'read' },
  '/schedules': { methods: ['GET'], requiredScope: 'read' },
  '/models': { methods: ['GET'], requiredScope: 'read' },
  '/templates': { methods: ['GET'], requiredScope: 'read' },
  '/voices': { methods: ['GET'], requiredScope: 'read' },
  '/voices/preview': { methods: ['GET', 'POST'], requiredScope: 'read' },
  '/subtitles/presets': { methods: ['GET'], requiredScope: 'read' },
  '/subtitles/preview': { methods: ['GET', 'POST'], requiredScope: 'templates' },
  '/music': { methods: ['GET'], requiredScope: 'read' },
  '/channels': { methods: ['GET'], requiredScope: 'read' },
  '/credits/estimate': { methods: ['POST'], requiredScope: 'read' },
  '/templates/generate': { methods: ['POST'], requiredScope: 'templates' },
  '/videos/generate': { methods: ['POST'], requiredScope: 'video_director' },
  '/videos/approve': { methods: ['POST'], requiredScope: 'video_director' },
  '/videos/upload': { methods: ['POST'], requiredScope: ['templates', 'video_director'] },
  '/stock-studio/generate': { methods: ['POST'], requiredScope: 'stock_studio' },
  '/thumbnails/generate': { methods: ['POST'], requiredScope: 'thumbnails' },
  '/thumbnails/enhance-prompt': { methods: ['POST'], requiredScope: 'thumbnails' },
  '/thumbnails/craft-from-video': { methods: ['POST'], requiredScope: 'thumbnails' },
  '/thumbnails/attach': { methods: ['POST'], requiredScope: 'thumbnails' },
  '/media/upload': { methods: ['POST'], requiredScope: ['templates', 'thumbnails', 'video_director', 'stock_studio'] },
  '/music/upload': { methods: ['POST'], requiredScope: ['templates', 'video_director', 'stock_studio'] },
  '/chat/completions': { methods: ['POST'], requiredScope: 'chat' },
  '/chat/memory': { methods: ['GET', 'POST', 'DELETE'], requiredScope: 'read' },
  '/jobs': { methods: ['GET'], requiredScope: 'read' },
  '/webhooks/logs': { methods: ['GET'], requiredScope: 'read' },
  '/webhooks/test': { methods: ['POST'], requiredScope: 'read' }
};

function matchRouteSpec(route, method = 'GET') {
  if (STATIC_ROUTES[route]) {
    return { ...STATIC_ROUTES[route], routeKey: route };
  }
  const voicePreviewMatch = route.match(/^\/voices\/([^/]+)\/preview$/);
  if (voicePreviewMatch) {
    const reqMethod = String(method || 'GET').toUpperCase();
    return {
      methods: ['GET', 'POST'],
      isPublic: reqMethod === 'GET',
      requiredScope: 'read',
      dynamic: 'voice_preview',
      voiceId: decodeURIComponent(voicePreviewMatch[1])
    };
  }
  if (route.startsWith('/jobs/') || route.startsWith('/videos/')) {
    const idPart = decodeURIComponent(route.replace(/^\/(jobs|videos)\//, '')).trim();
    if (idPart && !idPart.includes('/')) {
      return {
        methods: route.startsWith('/jobs/') ? ['GET', 'DELETE'] : ['GET'],
        requiredScope: String(method).toUpperCase() === 'DELETE' ? 'jobs' : 'read',
        dynamic: 'job_item',
        jobId: idPart
      };
    }
  }
  return null;
}

async function delegateToHandler(fnHandler, { method = 'POST', query = {}, headers = {}, body = null, token }) {
  const syntheticEvent = {
    httpMethod: method,
    headers: {
      ...headers,
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    queryStringParameters: query,
    body: body ? JSON.stringify(body) : null
  };
  const res = await fnHandler(syntheticEvent, {});
  let parsed = {};
  try {
    parsed = res?.body ? JSON.parse(res.body) : {};
  } catch {
    parsed = { raw: sanitizeVendorBrand(String(res?.body || '')) };
  }
  return { statusCode: res?.statusCode || 500, parsed };
}

let cachedChatCatalogBuild = null;
let lastChatCatalogBuildAt = 0;

function getFallbackStaticChatModels() {
  const seen = new Set();
  const list = [];
  for (const [alias, meta] of Object.entries(BANG_AI_MODELS || {})) {
    if (seen.has(alias)) continue;
    seen.add(alias);
    list.push({
      id: alias,
      name: sanitizeVendorBrand(meta.name || alias),
      tag: sanitizeVendorBrand(meta.tag || ''),
      description: sanitizeVendorBrand(meta.desc || ''),
      maxTokens: Number(meta.maxTokens || 4096),
      supportsThinkingLevels: true,
      defaultThinkingLevel: alias === 'bang-ai-flash' ? 'low' : 'medium'
    });
  }
  return list;
}

async function getSanitizedChatCatalog(db = null) {
  const now = Date.now();
  if (cachedChatCatalogBuild && (now - lastChatCatalogBuildAt < CATALOG_CACHE_TTL_MS)) {
    return cachedChatCatalogBuild;
  }
  try {
    const resolvedDb = db || await getDb().catch(() => null);
    const chatCfg = await loadChatConfiguration(resolvedDb);
    const dynamicModels = buildPublicModelsCatalog(chatCfg).map(m => ({
      id: m.key,
      name: sanitizeVendorBrand(m.name || m.key),
      shortName: sanitizeVendorBrand(m.shortName || m.name || m.key),
      tag: sanitizeVendorBrand(m.tag || ''),
      badge: m.badge || '5.0',
      description: sanitizeVendorBrand(m.desc || ''),
      tier: m.tier || 'free',
      maxTokens: Number(m.maxTokens || 4096),
      supportsVision: Boolean(m.supportsVision),
      supportsReasoning: Boolean(m.supportsReasoning),
      supportsSearch: Boolean(m.supportsSearch),
      supportsThinkingLevels: m.supportsThinkingLevels !== false,
      defaultThinkingLevel: m.defaultThinkingLevel || 'medium'
    }));
    const thinkingConfig = buildPublicThinkingConfig(chatCfg);
    if (dynamicModels.length > 0) {
      cachedChatCatalogBuild = { chatModels: dynamicModels, thinkingConfig };
      lastChatCatalogBuildAt = now;
      return cachedChatCatalogBuild;
    }
  } catch (e) {}

  return {
    chatModels: getFallbackStaticChatModels(),
    thinkingConfig: {
      enabled: true,
      defaultLevel: 'medium',
      levels: [
        { key: 'low', label: 'Low', desc: 'Fast and efficient', maxTokens: 4096 },
        { key: 'medium', label: 'Medium', desc: 'Balanced depth', maxTokens: 8192 },
        { key: 'high', label: 'High', desc: 'Extra thorough', maxTokens: 16384 }
      ]
    }
  };
}

// High-speed warm caches (survive across serverless requests to eliminate redundant DB/HTTP latency)
const CATALOG_CACHE_TTL_MS = 60 * 1000;
let cachedVisionBuild = null;
let lastVisionBuildAt = 0;
let cachedVoicesBuild = null;
let lastVoicesBuildAt = 0;

let cachedFullVoicesBuild = null;

function loadFullVoicesCatalog() {
  if (cachedFullVoicesBuild) return cachedFullVoicesBuild;
  try {
    const raw = fs.readFileSync(new URL('../../public/data/json2videoVoices.json', import.meta.url), 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.voices) ? parsed.voices : []);
    cachedFullVoicesBuild = list.map(v => ({
      voiceId: String(v.voice_id || v.voiceId || v.id || '').trim(),
      slug: v.slug || v.id || '',
      name: sanitizeVendorBrand(v.name || v.id || ''),
      provider: v.provider === 'azure' ? 'azure' : 'studio',
      defaultVoiceModel: v.provider === 'azure' ? 'azure' : DEFAULT_VOICE_MODEL,
      supportsAudioTags: v.provider !== 'azure',
      tier: v.tier || 'pro',
      category: v.category || 'general',
      gender: v.gender || 'unknown',
      language: v.language || 'English',
      accent: v.accent || 'Standard',
      age: v.age || 'adult',
      description: sanitizeVendorBrand(v.description || `${v.name || v.id} (${v.language || 'Multilingual'})`),
      useCase: v.useCase || 'Shorts Narration',
      previewEndpoint: v.id ? `/api/v1/voices/${encodeURIComponent(v.id)}/preview` : null,
      synthesizeEndpoint: '/api/v1/voices/preview'
    }));
  } catch {
    cachedFullVoicesBuild = [];
  }
  return cachedFullVoicesBuild;
}

async function getVoicesListCached() {
  const now = Date.now();
  if (cachedVoicesBuild && (now - lastVoicesBuildAt < 300 * 1000)) {
    return cachedVoicesBuild;
  }
  const voicesOut = await delegateToHandler(listVoicesHandler, { method: 'GET' }).catch(() => ({ parsed: { voices: [] } }));
  cachedVoicesBuild = sanitizeVoicesForApi(voicesOut?.parsed?.voices || []);
  lastVoicesBuildAt = now;
  return cachedVoicesBuild;
}

async function getCatalogSnapshot(auth = null, { includeVoices = false } = {}) {
  const billingCfg = auth?.cfg || {};
  const planMeta = auth?.planMeta || getPlanMeta(billingCfg, 'free');
  const userDoc = auth?.userDoc || { planId: 'free' };
  const templates = sanitizeTemplatesForApi(billingCfg, planMeta, userDoc, PLAN_ORDER);
  const chatCat = await getSanitizedChatCatalog(auth?.db || null);
  const chatModels = chatCat.chatModels;

  const now = Date.now();
  const billingStamp = `${billingCfg?.updatedAt || ''}:${billingCfg?.globalPromoMultiplier ?? 1}`;
  let visionEntry = cachedVisionBuild;
  if (!visionEntry || visionEntry.billingStamp !== billingStamp || (now - lastVisionBuildAt >= CATALOG_CACHE_TTL_MS)) {
    const thumbConfig = await getThumbnailConfig(false).catch(() => ({ models: [], activeProvider: 'kovapi.com' }));
    const built = buildPublicVisionCatalog(
      thumbConfig?.models || [],
      billingCfg,
      thumbConfig?.activeProvider || 'kovapi.com'
    );
    visionEntry = { thumbConfig, visionModels: built.models, internalToPublic: built.internalToPublic, billingStamp };
    cachedVisionBuild = visionEntry;
    lastVisionBuildAt = now;
  }

  const voices = includeVoices ? await getVoicesListCached() : [];
  const subtitlePresets = SUBTITLE_STYLES.map(p => ({
    id: p.id,
    name: p.name,
    badge: p.badge,
    tier: p.tier,
    description: sanitizeVendorBrand(p.description || ''),
    animation: normalizeSubtitleStyle(p.animation || p.style),
    fontFamily: p.fontFamily,
    position: normalizeSubtitlePosition(p.position)
  }));
  return {
    thumbConfig: visionEntry.thumbConfig,
    templates,
    visionModels: visionEntry.visionModels,
    chatModels,
    thinkingConfig: chatCat.thinkingConfig,
    voices,
    subtitlePresets,
    internalToPublic: visionEntry.internalToPublic
  };
}

function normalizeUnifiedStatus(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'PROCESSING';
  if (s === 'COMPLETE' || s === 'COMPLETED' || s === 'SUCCESS' || s === 'SUCCEEDED' || s === 'UPLOADED') return 'COMPLETED';
  if (s === 'FAIL' || s === 'FAILED' || s === 'ERROR' || s === 'UPLOAD_FAILED' || s === 'RENDER_FAILED' || s === 'EXECUTION_TIMEOUT') return 'FAILED';
  if (s === 'CANCEL' || s === 'CANCELLED' || s === 'CANCELED') return 'CANCELLED';
  return s;
}

function toIsoSafe(val) {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

function sanitizeThreadScenes(rawScenes) {
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) return [];
  return rawScenes.map((sc, idx) => ({
    sceneNumber: Number(sc?.sceneNumber || sc?.scene || idx + 1),
    narration: sanitizeVendorBrand(String(sc?.narration || sc?.voiceover || sc?.script || sc?.text || '')).trim(),
    visualPrompt: sanitizeVendorBrand(String(sc?.visualPrompt || sc?.imagePrompt || sc?.videoPrompt || sc?.prompt || '')).trim(),
    durationSeconds: sc?.duration || sc?.durationSeconds || null
  }));
}

/**
 * Queries & merges ALL Bang AI user creations across Web Dashboard, Templates UI,
 * AI Video Director, Thumbnail Studio, Stock Studio, Scheduled Autopilot, and API/MCP in parallel.
 */
async function fetchUnifiedUserCreations(db, {
  userId,
  userEmail = '',
  limit = 30,
  type = 'all',
  status = '',
  source = '',
  q = ''
}) {
  if (!db || !userId) return [];
  const ownerClauses = [{ userId: String(userId) }];
  const cleanEmail = String(userEmail || '').toLowerCase().trim();
  if (cleanEmail) ownerClauses.push({ userEmail: cleanEmail });
  const ownerFilter = { $or: ownerClauses };
  const perColLimit = Math.min(220, Math.max(40, Number(limit || 30) * 2));

  const [apiJobs, threads, tplGens, thumbJobs, stockAutos, stockJobs] = await Promise.all([
    db.collection('api_jobs')
      .find(ownerFilter, {
        projection: {
          jobId: 1, type: 1, status: 1, threadId: 1, taskId: 1,
          videoUrl: 1, imageUrl: 1, youtubeUrl: 1, creditCost: 1,
          refunded: 1, errorMessage: 1, meta: 1, createdAt: 1, updatedAt: 1
        }
      })
      .sort({ createdAt: -1 })
      .limit(perColLimit)
      .toArray()
      .catch(() => []),
    db.collection('threads')
      .find(ownerFilter, {
        projection: {
          threadId: 1, templateId: 1, title: 1, prompt: 1, status: 1,
          videoUrl: 1, youtubeUrl: 1, videoId: 1, channelId: 1, channelTitle: 1,
          bytesUploaded: 1, uploadStatus: 1, ytProcessingStatus: 1, errorMessage: 1,
          createdAt: 1, updatedAt: 1
        }
      })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(perColLimit)
      .toArray()
      .catch(() => []),
    db.collection('template_generations')
      .find(ownerFilter, {
        projection: {
          threadId: 1, templateId: 1, templateTitle: 1, title: 1, prompt: 1,
          status: 1, videoUrl: 1, youtubeUrl: 1, videoId: 1, channelId: 1,
          channelTitle: 1, creditCost: 1, refunded: 1, errorMessage: 1,
          createdAt: 1, updatedAt: 1
        }
      })
      .sort({ createdAt: -1 })
      .limit(perColLimit)
      .toArray()
      .catch(() => []),
    db.collection('thumbnail_jobs')
      .find(ownerFilter, {
        projection: {
          _id: 1, taskId: 1, modelId: 1, requestedModelId: 1, resolvedModel: 1,
          resolution: 1, status: 1, resultUrl: 1, creditCost: 1, charged: 1,
          createdAt: 1, settledAt: 1, updatedAt: 1
        }
      })
      .sort({ createdAt: -1 })
      .limit(perColLimit)
      .toArray()
      .catch(() => []),
    db.collection('stock_studio_automations')
      .find(ownerFilter, {
        projection: {
          _id: 1, status: 1, creditMode: 1, lastTaskId: 1, lastTaskStatus: 1,
          lastVideoUrl: 1, lastYoutubeUrl: 1, completedTopics: { $slice: -25 },
          updatedAt: 1, createdAt: 1
        }
      })
      .limit(15)
      .toArray()
      .catch(() => []),
    db.collection('stock_studio_jobs')
      .find(ownerFilter, {
        projection: {
          _id: 1, taskId: 1, topic: 1, title: 1, status: 1,
          videoUrl: 1, youtubeUrl: 1, creditCost: 1, createdAt: 1, updatedAt: 1
        }
      })
      .sort({ createdAt: -1 })
      .limit(perColLimit)
      .toArray()
      .catch(() => [])
  ]);

  const byKey = new Map();
  const mergeRecord = (key, incoming) => {
    const existing = byKey.get(key) || {};
    const merged = { ...existing };
    for (const [k, v] of Object.entries(incoming)) {
      if (v !== undefined && v !== null && v !== '') {
        if (k === 'creditCost' && existing.creditCost != null && v == null) continue;
        if (k === 'id' && existing.jobId && !incoming.isApiPrimary) continue;
        merged[k] = v;
      }
    }
    if (!merged.createdAt) merged.createdAt = existing.createdAt || incoming.createdAt;
    const tOld = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
    const tNew = new Date(incoming.updatedAt || incoming.createdAt || 0).getTime();
    merged.updatedAt = (tNew >= tOld ? (incoming.updatedAt || incoming.createdAt) : (existing.updatedAt || existing.createdAt)) || null;
    if (merged.status === 'PROCESSING' && existing.status && existing.status !== 'PROCESSING') {
      merged.status = existing.status;
    }
    byKey.set(key, merged);
  };

  for (const job of apiJobs) {
    const k = job.threadId ? `th:${job.threadId}` : (job.taskId ? `tk:${job.taskId}` : `aj:${job.jobId}`);
    const norm = sanitizePublicJobRecord(job);
    const metaPrompt = job.meta?.topic || job.meta?.prompt || job.meta?.input?.prompt || '';
    mergeRecord(k, {
      ...norm,
      id: job.jobId,
      jobId: job.jobId,
      threadId: job.threadId || null,
      templateId: job.meta?.templateId || null,
      title: sanitizeVendorBrand(job.meta?.title || metaPrompt || ''),
      prompt: sanitizeVendorBrand(metaPrompt),
      source: job.meta?.source || 'api',
      isApiPrimary: true,
      createdAt: toIsoSafe(job.createdAt),
      updatedAt: toIsoSafe(job.updatedAt || job.createdAt)
    });
  }

  for (const tg of tplGens) {
    const k = tg.threadId ? `th:${tg.threadId}` : `tg:${tg._id}`;
    mergeRecord(k, {
      id: tg.threadId || String(tg._id),
      jobId: tg.threadId || String(tg._id),
      threadId: tg.threadId || null,
      type: 'template',
      source: 'web',
      templateId: tg.templateId || null,
      title: sanitizeVendorBrand(tg.title || tg.templateTitle || tg.prompt || tg.templateId || 'Autonomous Short'),
      prompt: sanitizeVendorBrand(tg.prompt || ''),
      status: normalizeUnifiedStatus(tg.status),
      videoUrl: tg.videoUrl || null,
      youtubeUrl: tg.youtubeUrl || null,
      youtubeVideoId: tg.videoId || null,
      channelId: tg.channelId || null,
      channelTitle: sanitizeVendorBrand(tg.channelTitle || '') || null,
      creditCost: tg.creditCost ?? null,
      refunded: Boolean(tg.refunded),
      errorMessage: tg.errorMessage ? sanitizeVendorBrand(tg.errorMessage) : null,
      createdAt: toIsoSafe(tg.createdAt),
      updatedAt: toIsoSafe(tg.updatedAt || tg.createdAt)
    });
  }

  for (const th of threads) {
    const k = th.threadId ? `th:${th.threadId}` : `th:${th._id}`;
    const derivedType = th.templateId ? 'template' : 'video_director';
    mergeRecord(k, {
      id: th.threadId || String(th._id),
      jobId: th.threadId || String(th._id),
      threadId: th.threadId || null,
      type: derivedType,
      source: 'web',
      templateId: th.templateId || null,
      title: sanitizeVendorBrand(th.title || th.prompt || 'Bang AI Video'),
      prompt: sanitizeVendorBrand(th.prompt || ''),
      status: normalizeUnifiedStatus(th.status),
      videoUrl: th.videoUrl || null,
      youtubeUrl: th.youtubeUrl || null,
      youtubeVideoId: th.videoId || null,
      channelId: th.channelId || null,
      channelTitle: sanitizeVendorBrand(th.channelTitle || '') || null,
      bytesUploaded: th.bytesUploaded || null,
      errorMessage: th.errorMessage ? sanitizeVendorBrand(th.errorMessage) : null,
      createdAt: toIsoSafe(th.createdAt),
      updatedAt: toIsoSafe(th.updatedAt || th.createdAt)
    });
  }

  for (const tj of thumbJobs) {
    const k = tj.taskId ? `tk:${tj.taskId}` : `tj:${tj._id}`;
    const rawModel = tj.requestedModelId || tj.modelId || tj.resolvedModel || '';
    const pubModel = rawModel ? (String(rawModel).startsWith('bang/') ? rawModel : buildCleanModelSlug({ id: rawModel })) : null;
    const opaqueId = `thumb_${tj._id}`;
    mergeRecord(k, {
      id: opaqueId,
      jobId: opaqueId,
      type: 'thumbnail',
      source: 'web',
      model: pubModel,
      resolution: tj.resolution || '1K',
      title: pubModel ? `Thumbnail (${pubModel} · ${tj.resolution || '1K'})` : 'AI Thumbnail',
      status: normalizeUnifiedStatus(tj.status),
      imageUrl: tj.resultUrl || null,
      creditCost: tj.charged ?? tj.creditCost ?? null,
      createdAt: toIsoSafe(tj.createdAt),
      updatedAt: toIsoSafe(tj.settledAt || tj.updatedAt || tj.createdAt)
    });
  }

  for (const sj of stockJobs) {
    const k = sj.taskId ? `tk:${sj.taskId}` : `sj:${sj._id}`;
    const safeId = sj.taskId && !/[:]/.test(String(sj.taskId)) ? sj.taskId : `stock_${sj._id}`;
    mergeRecord(k, {
      id: safeId,
      jobId: safeId,
      type: 'stock_studio',
      source: 'web',
      title: sanitizeVendorBrand(sj.title || sj.topic || 'Stock Studio Short'),
      prompt: sanitizeVendorBrand(sj.topic || ''),
      status: normalizeUnifiedStatus(sj.status),
      videoUrl: sj.videoUrl || null,
      youtubeUrl: sj.youtubeUrl || null,
      creditCost: sj.creditCost ?? null,
      createdAt: toIsoSafe(sj.createdAt),
      updatedAt: toIsoSafe(sj.updatedAt || sj.createdAt)
    });
  }

  for (const sa of stockAutos) {
    const topics = Array.isArray(sa.completedTopics) ? sa.completedTopics : [];
    for (const ct of topics) {
      if (!ct?.taskId && !ct?.videoUrl && !ct?.topic) continue;
      const k = ct.taskId ? `tk:${ct.taskId}` : `sa:${sa._id}:${ct.completedAt || ct.topic}`;
      mergeRecord(k, {
        id: ct.taskId || `stock_${sa._id}`,
        jobId: ct.taskId || `stock_${sa._id}`,
        type: 'stock_studio',
        source: 'autopilot',
        title: sanitizeVendorBrand(ct.title || ct.topic || 'Stock Studio Short'),
        prompt: sanitizeVendorBrand(ct.topic || ''),
        status: normalizeUnifiedStatus(ct.status || (ct.videoUrl ? 'COMPLETED' : 'PROCESSING')),
        videoUrl: ct.videoUrl || null,
        youtubeUrl: ct.youtubeUrl || null,
        creditCost: ct.creditCost ?? null,
        createdAt: toIsoSafe(ct.completedAt || sa.updatedAt),
        updatedAt: toIsoSafe(ct.completedAt || sa.updatedAt)
      });
    }
    if (sa.lastTaskId && !byKey.has(`tk:${sa.lastTaskId}`)) {
      mergeRecord(`tk:${sa.lastTaskId}`, {
        id: sa.lastTaskId,
        jobId: sa.lastTaskId,
        type: 'stock_studio',
        source: 'autopilot',
        title: 'Latest Stock Studio Render',
        status: normalizeUnifiedStatus(sa.lastTaskStatus),
        videoUrl: sa.lastVideoUrl || null,
        youtubeUrl: sa.lastYoutubeUrl || null,
        createdAt: toIsoSafe(sa.updatedAt),
        updatedAt: toIsoSafe(sa.updatedAt)
      });
    }
  }

  let items = Array.from(byKey.values());
  const typeNorm = String(type || 'all').toLowerCase().trim();
  if (typeNorm && typeNorm !== 'all') {
    if (typeNorm === 'video' || typeNorm === 'videos') {
      items = items.filter(x => ['template', 'video_director', 'stock_studio'].includes(x.type));
    } else {
      items = items.filter(x => x.type === typeNorm);
    }
  }
  const statusNorm = String(status || '').toUpperCase().trim();
  if (statusNorm) {
    items = items.filter(x => String(x.status || '').toUpperCase() === statusNorm);
  }
  const srcNorm = String(source || '').toLowerCase().trim();
  if (srcNorm) {
    items = items.filter(x => String(x.source || '').toLowerCase() === srcNorm);
  }
  const qNorm = String(q || '').toLowerCase().trim();
  if (qNorm) {
    items = items.filter(x =>
      `${x.title || ''} ${x.prompt || ''} ${x.templateId || ''} ${x.model || ''} ${x.channelTitle || ''}`
        .toLowerCase()
        .includes(qNorm)
    );
  }

  items.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
  return items.slice(0, limit);
}

async function recordApiJob(db, { userId, userEmail, type, externalRef = {}, webhookUrl = null, idempotencyKey = null, meta = {} }) {
  const jobId = `job_${crypto.randomBytes(8).toString('hex')}`;
  const nowIso = new Date().toISOString();
  const doc = {
    _id: jobId,
    jobId,
    userId: String(userId),
    userEmail: String(userEmail || '').toLowerCase(),
    type,
    status: externalRef.status || 'PROCESSING',
    threadId: externalRef.threadId || null,
    taskId: externalRef.taskId || null,
    videoUrl: externalRef.videoUrl || null,
    imageUrl: externalRef.imageUrl || null,
    youtubeUrl: externalRef.youtubeUrl || null,
    creditCost: externalRef.creditCost ?? null,
    webhookUrl: webhookUrl || null,
    ...(idempotencyKey ? { idempotencyKey: String(idempotencyKey) } : {}),
    meta,
    createdAt: new Date(),
    updatedAt: nowIso
  };
  await db.collection('api_jobs').insertOne(doc).catch(() => {});
  return jobId;
}

async function checkIdempotencyReplay(db, { userId, idempotencyKey, type, rateHeaders }) {
  if (!idempotencyKey || !db) return null;
  const existing = await db.collection('api_jobs').findOne({
    userId: String(userId),
    idempotencyKey: String(idempotencyKey),
    type,
    createdAt: { $gte: new Date(Date.now() - 86400000) }
  }).catch(() => null);

  if (!existing) return null;
  return {
    statusCode: 200,
    headers: { ...rateHeaders, 'X-Idempotency-Hit': 'true' },
    parsed: {
      success: true,
      idempotentHit: true,
      jobId: existing.jobId,
      threadId: existing.threadId || undefined,
      taskId: existing.taskId || undefined,
      status: existing.status,
      videoUrl: existing.videoUrl || undefined,
      resultUrl: existing.imageUrl || undefined,
      youtubeUrl: existing.youtubeUrl || undefined,
      creditCost: existing.creditCost ?? null,
      statusEndpoint: `/api/v1/jobs/${existing.jobId}`
    }
  };
}

/**
 * Executes any authenticated REST v1 route cleanly. Reused by both HTTP handler and MCP tools/call.
 */
async function executeAuthenticatedRoute({
  db,
  auth,
  method,
  route,
  routeSpec,
  query = {},
  body = {},
  headers = {},
  origin,
  requestId,
  rateHeaders
}) {
  const errResp = (statusCode, payload, retryable = false) => ({
    statusCode,
    headers: rateHeaders,
    parsed: sanitizeErrorPayload(payload, { requestId, retryable })
  });

  // ── 1) GET /api/v1/me ────────────────────────────────────────────────────
  if (method === 'GET' && route === '/me') {
    const buckets = getUserCreditBuckets(auth.userDoc);
    const entitlements = getPlanEntitlements(auth.userDoc, auth.cfg);
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        account: {
          id: auth.userId,
          email: auth.userEmail,
          name: auth.userDoc.name || '',
          planId: auth.planId,
          planName: auth.planMeta.name,
          unlimitedCredits: Boolean(auth.userDoc.unlimitedCredits)
        },
        credits: buckets,
        api: {
          enabled: Boolean(auth.planMeta.api?.enabled || auth.userDoc.unlimitedCredits),
          allowedScopes: auth.allowedScopes,
          rpmLimit: auth.rpmLimit,
          remainingRpmThisMinute: auth.remainingRpm,
          webhooksEnabled: Boolean(auth.planMeta.api?.webhooksEnabled || auth.userDoc.unlimitedCredits),
          keyScopes: auth.keyDoc?.scopes || auth.allowedScopes,
          mcpEndpoint: `${origin}/mcp`,
          openapiUrl: `${origin}/openapi.json`,
          llmsUrl: `${origin}/llms.txt`
        },
        entitlements
      }
    };
  }

  // ── 2) GET /api/v1/usage ─────────────────────────────────────────────────
  if (method === 'GET' && route === '/usage') {
    const summary = await getUserUsageSummary(db, { userId: auth.userId, email: auth.userEmail });
    if (!summary) return errResp(404, { error: 'USER_NOT_FOUND', message: 'User account not found.' });
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        plan: summary.plan,
        credits: summary.credits,
        usage: summary.usage,
        apiKeysCount: Array.isArray(summary.apiKeys) ? summary.apiKeys.filter(k => k.status === 'active').length : 0,
        recentTransactions: (summary.recentTransactions || []).map(tx => ({
          id: tx.id || tx._id || '',
          type: tx.type,
          feature: tx.feature,
          amount: tx.amount,
          balanceAfter: tx.balanceAfter,
          source: tx.source || 'web',
          createdAt: tx.createdAt
        }))
      }
    };
  }

  // ── 3) GET /api/v1/templates ─────────────────────────────────────────────
  if (method === 'GET' && route === '/templates') {
    const templates = sanitizeTemplatesForApi(auth.cfg, auth.planMeta, auth.userDoc, PLAN_ORDER);
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: { success: true, planId: auth.planId, total: templates.length, templates }
    };
  }

  // ── 4) GET /api/v1/models ────────────────────────────────────────────────
  if (method === 'GET' && route === '/models') {
    const snap = await getCatalogSnapshot(auth);
    const typeFilter = String(query.type || 'all').toLowerCase();
    const modeFilter = String(query.mode || 'all').toLowerCase();
    const resFilter = String(query.resolution || '').toUpperCase().trim();
    const familyFilter = String(query.family || '').toLowerCase().trim();
    const qFilter = String(query.q || query.query || '').toLowerCase().trim();
    const limit = Math.min(1000, Math.max(1, Number(query.limit || 250)));

    let visionModels = snap.visionModels;
    if (modeFilter && modeFilter !== 'all') {
      visionModels = visionModels.filter(m => m.mode === modeFilter);
    }
    if (resFilter && ['1K', '2K', '4K'].includes(resFilter)) {
      visionModels = visionModels.filter(m => m.supportedResolutions.includes(resFilter));
    }
    if (familyFilter) {
      visionModels = visionModels.filter(m => m.family.toLowerCase().includes(familyFilter));
    }
    if (qFilter) {
      visionModels = visionModels.filter(m => m.id.toLowerCase().includes(qFilter) || m.name.toLowerCase().includes(qFilter));
    }

    const chatModels = snap.chatModels;
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        ...(typeFilter !== 'chat' ? { totalVisionModels: visionModels.length, visionModels: visionModels.slice(0, limit) } : {}),
        ...(typeFilter !== 'vision' ? { totalChatModels: chatModels.length, chatModels, thinkingConfig: snap.thinkingConfig } : {}),
        ...(typeFilter === 'all' || typeFilter === 'voice' ? { defaultVoiceModel: DEFAULT_VOICE_MODEL, voiceModels: VOICE_MODEL_CATALOG } : {})
      }
    };
  }

  // ── 5) GET /api/v1/voices ────────────────────────────────────────────────
  if (method === 'GET' && route === '/voices') {
    const g = String(query.gender || '').toLowerCase().trim();
    const a = String(query.accent || '').toLowerCase().trim();
    const l = String(query.language || '').toLowerCase().trim();
    const p = String(query.provider || '').toLowerCase().trim();
    const t = String(query.tier || '').toLowerCase().trim();
    const q = String(query.q || query.query || '').toLowerCase().trim();
    const searchFull = String(query.all || '').toLowerCase() === 'true' || Boolean(l || p || t || q);
    const limit = Math.max(1, Math.min(200, Number(query.limit) || (searchFull ? 80 : 100)));

    const curated = await getVoicesListCached();
    let pool = curated;
    if (searchFull) {
      const full = loadFullVoicesCatalog();
      if (full.length > 0) {
        const seen = new Set(curated.map(v => v.voiceId));
        pool = [...curated];
        for (const fv of full) {
          if (fv.voiceId && !seen.has(fv.voiceId)) {
            seen.add(fv.voiceId);
            pool.push(fv);
          }
        }
      }
    }

    let voices = pool;
    if (g) voices = voices.filter(v => String(v.gender).toLowerCase() === g);
    if (a) voices = voices.filter(v => String(v.accent).toLowerCase().includes(a));
    if (l) voices = voices.filter(v => String(v.language || '').toLowerCase().includes(l));
    if (p) {
      const pNorm = p === 'elevenlabs' ? 'studio' : p;
      voices = voices.filter(v => String(v.provider || '').toLowerCase() === pNorm || String(v.provider || '').toLowerCase() === p);
    }
    if (t) voices = voices.filter(v => String(v.tier || '').toLowerCase() === t);
    if (q) {
      voices = voices.filter(v =>
        String(v.name || '').toLowerCase().includes(q) ||
        String(v.description || '').toLowerCase().includes(q) ||
        String(v.language || '').toLowerCase().includes(q) ||
        String(v.voiceId || '').toLowerCase().includes(q) ||
        String(v.slug || '').toLowerCase().includes(q)
      );
    }

    const totalMatched = voices.length;
    const sliced = voices.slice(0, limit);
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        total: sliced.length,
        totalAvailable: pool.length,
        totalMatched,
        defaultVoiceModel: DEFAULT_VOICE_MODEL,
        voiceModels: VOICE_MODEL_CATALOG,
        voices: sliced
      }
    };
  }

  // ── 5b) GET /api/v1/subtitles/presets ───────────────────────────────────
  if (method === 'GET' && route === '/subtitles/presets') {
    const [settingsDoc, customSubDocs] = await Promise.all([
      db.collection('platform_settings').findOne({ _id: 'design_studio' }).catch(() => null),
      db.collection('design_studio_subtitles').find({}).sort({ featured: -1, createdAt: -1 }).toArray().catch(() => [])
    ]);
    const disabledIds = new Set(Array.isArray(settingsDoc?.disabledSubtitleIds) ? settingsDoc.disabledSubtitleIds : []);
    const mergedMap = new Map();
    for (const p of SUBTITLE_STYLES) {
      mergedMap.set(p.id, { ...p, isCustom: false });
    }
    for (const c of customSubDocs) {
      if (c?.id) {
        mergedMap.set(c.id, { ...SUBTITLE_STYLES[0], ...c, isCustom: true });
      }
    }
    const presets = Array.from(mergedMap.values())
      .filter(p => !disabledIds.has(p.id))
      .map(p => ({
        id: p.id,
        name: sanitizeVendorBrand(p.name || p.id),
        badge: sanitizeVendorBrand(p.badge || ''),
        tier: p.tier || 'free',
        description: sanitizeVendorBrand(p.description || ''),
        animation: normalizeSubtitleStyle(p.animation || p.style),
        direction: p.direction || 'up',
        fontFamily: p.fontFamily || 'Poppins',
        fontSize: Number(p.fontSize || 76),
        wordColor: normalizeHex6(p.wordColor, '#FFE600'),
        lineColor: normalizeHex6(p.lineColor, '#FFFFFF'),
        outlineColor: normalizeHex6(p.outlineColor, '#000000'),
        outlineWidth: Number(p.outlineWidth ?? 8),
        boxColor: p.boxColor ? normalizeHex6(p.boxColor, '#000000') : '',
        backgroundOpacity: Number(p.backgroundOpacity ?? 0),
        activeWordBackground: p.activeWordBackground ? normalizeHex6(p.activeWordBackground, '#16A34A') : '',
        activeWordRadius: Number(p.activeWordRadius ?? 8),
        position: normalizeSubtitlePosition(p.position),
        allCaps: p.allCaps !== false,
        maxWordsPerLine: Number(p.maxWordsPerLine || 3),
        wordSpacing: normalizeWordSpacing(p.wordSpacing),
        isCustom: Boolean(p.isCustom)
      }));

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        total: presets.length,
        presets,
        animations: SUBTITLE_ANIMATIONS.map(a => ({ id: a.id, name: a.name, badge: a.badge, desc: sanitizeVendorBrand(a.desc || '') })),
        fonts: SUBTITLE_FONTS.map(f => ({ id: f.id, family: f.family, name: f.name, tag: f.tag, supportsDevanagari: f.supportsDevanagari })),
        positions: SUBTITLE_POSITIONS.map(p => ({ id: p.id, value: p.value, name: p.name, recommended: Boolean(p.recommended), shortsSafe: Boolean(p.shortsSafe) })),
        slideDirections: SLIDE_DIRECTIONS,
        wordSpacingOptions: WORD_SPACING_OPTIONS.map(o => ({ id: o.id, label: o.label, badge: o.badge, desc: o.desc }))
      }
    };
  }

  // ── 5c) POST / GET /api/v1/subtitles/preview ─────────────────────────────
  if (route === '/subtitles/preview') {
    if (method === 'GET') {
      const jobId = String(query.jobId || query.project || '').trim();
      if (!jobId) {
        return errResp(400, { error: 'MISSING_JOB_ID', message: 'Query parameter "jobId" is required.' });
      }
      const out = await delegateToHandler(previewSubtitleHandler, {
        method: 'GET',
        token: auth.internalToken,
        query: { project: jobId }
      });
      if (out.statusCode >= 400 || out.parsed?.success === false) {
        return errResp(out.statusCode || 400, out.parsed || { error: 'SUBTITLE_PREVIEW_FAILED' }, out.statusCode >= 500);
      }
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          jobId: out.parsed.project || jobId,
          engine: 'bang_kinetic_v2',
          status: out.parsed.status === 'done' ? 'COMPLETED' : 'PROCESSING',
          videoUrl: out.parsed.videoUrl || null,
          duration: out.parsed.duration || null,
          width: 1080,
          height: 1920
        }
      };
    }

    if (method === 'POST') {
      const requestedStyleId = String(body.subtitleSettings?.presetId || body.subtitleStyle || body.presetId || '').trim();
      const matchedPreset = requestedStyleId ? (SUBTITLE_STYLES.find(s => s.id === requestedStyleId) || null) : null;
      let resolvedSubSettings = (body.subtitleSettings && typeof body.subtitleSettings === 'object' && !Array.isArray(body.subtitleSettings))
        ? sanitizeSubtitleSettingsObject(matchedPreset ? { ...matchedPreset, ...body.subtitleSettings } : body.subtitleSettings)
        : null;
      if (!resolvedSubSettings) {
        const presetMatch = matchedPreset || SUBTITLE_STYLES[0];
        resolvedSubSettings = { ...presetMatch };
      }
      const voiceSpec = body.voiceId ? await resolveVoiceSpecAsync(body.voiceId).catch(() => null) : null;
      const out = await delegateToHandler(previewSubtitleHandler, {
        method: 'POST',
        token: auth.internalToken,
        body: {
          subtitleSettings: resolvedSubSettings,
          aspectRatio: body.aspectRatio || resolvedSubSettings?.aspectRatio || '9:16',
          text: String(body.text || body.sampleText || 'Watch how kinetic subtitles boost short-form viewer retention!').trim(),
          voiceId: body.voiceId || 'adam',
          elevenLabsVoiceId: voiceSpec?.provider === 'azure' ? '' : (voiceSpec?.resolvedId || body.elevenLabsVoiceId || ''),
          voiceModel: body.voiceModel || body.model || voiceSpec?.model || DEFAULT_VOICE_MODEL,
          enableAudioTags: body.enableAudioTags !== undefined ? parseAudioTagsFlag(body.enableAudioTags, true) : true,
          language: body.language || '',
          voiceSpeed: body.voiceSpeed || 1.1,
          backgroundColor: body.backgroundColor || '#0F172A'
        }
      });
      if (out.statusCode >= 400 || !out.parsed?.success) {
        return errResp(out.statusCode || 400, out.parsed || { error: 'SUBTITLE_PREVIEW_FAILED' }, out.statusCode >= 500);
      }
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          jobId: out.parsed.project || null,
          engine: 'bang_kinetic_v2',
          voiceModel: out.parsed.voiceModel || body.voiceModel || DEFAULT_VOICE_MODEL,
          status: out.parsed.videoUrl ? 'COMPLETED' : 'PROCESSING',
          videoUrl: out.parsed.videoUrl || null,
          statusEndpoint: out.parsed.project ? `/api/v1/subtitles/preview?jobId=${encodeURIComponent(out.parsed.project)}` : null,
          billing: out.parsed.billing || null
        }
      };
    }
  }

  // ── 5d) POST / GET /api/v1/voices/preview & POST /api/v1/voices/:id/preview
  if (route === '/voices/preview' || routeSpec?.dynamic === 'voice_preview') {
    const targetVoiceId = String(routeSpec?.voiceId || body.voiceId || query.voiceId || '').trim();
    if (method === 'GET') {
      const proj = String(query.project || query.jobId || '').trim();
      if (!proj) {
        return errResp(400, { error: 'MISSING_PROJECT', message: 'Query parameter "project" or "jobId" is required.' });
      }
      const out = await delegateToHandler(previewVoiceHandler, {
        method: 'GET',
        token: auth.internalToken,
        query: { project: proj }
      });
      if (out.statusCode >= 400 || out.parsed?.success === false) {
        return errResp(out.statusCode || 400, out.parsed || { error: 'VOICE_PREVIEW_FAILED' }, out.statusCode >= 500);
      }
      const includeBase64 = Boolean(query.includeBase64 === 'true');
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          jobId: out.parsed.project || proj,
          status: out.parsed.status === 'done' ? 'COMPLETED' : 'PROCESSING',
          voiceId: targetVoiceId || out.parsed.voiceId || null,
          voiceModel: out.parsed.voiceModel || out.parsed.model || null,
          audioUrl: out.parsed.audioUrl || null,
          streamUrl: out.parsed.streamUrl ? `${origin}${out.parsed.streamUrl}` : null,
          mimeType: out.parsed.mimeType || 'audio/mp4',
          ...(includeBase64 && out.parsed.audio ? { audioBase64: out.parsed.audio } : {}),
          billing: out.parsed.billing || null
        }
      };
    }

    if (method === 'POST') {
      if (!targetVoiceId) {
        return errResp(400, { error: 'MISSING_VOICE_ID', message: 'Field "voiceId" is required.' });
      }
      const text = String(body.text || 'Experience studio-grade AI voiceover narration powered by Bang AI.').trim();
      const out = await delegateToHandler(previewVoiceHandler, {
        method: 'POST',
        token: auth.internalToken,
        body: {
          voiceId: targetVoiceId,
          text,
          speed: body.speed || 1.05,
          provider: body.provider === 'studio' ? 'elevenlabs' : body.provider,
          ...(body.voiceModel || body.model ? { voiceModel: body.voiceModel || body.model } : {}),
          ...(body.enableAudioTags !== undefined ? { enableAudioTags: parseAudioTagsFlag(body.enableAudioTags, true) } : {})
        }
      });
      if (out.statusCode >= 400 || !out.parsed?.success) {
        return errResp(out.statusCode || 400, out.parsed || { error: 'VOICE_PREVIEW_FAILED' }, out.statusCode >= 500);
      }
      const includeBase64 = Boolean(body.includeBase64);
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          voiceId: out.parsed.voiceId || targetVoiceId,
          voiceModel: out.parsed.voiceModel || out.parsed.model || resolveVoiceModel(body.voiceModel || body.model, targetVoiceId),
          enableAudioTags: out.parsed.enableAudioTags !== false,
          tier: out.parsed.tier || 'starter',
          cached: Boolean(out.parsed.cached),
          jobId: out.parsed.project || null,
          status: (out.parsed.status === 'done' || out.parsed.audioUrl || out.parsed.audio) ? 'COMPLETED' : 'PROCESSING',
          audioUrl: out.parsed.audioUrl || null,
          streamUrl: out.parsed.streamUrl ? `${origin}${out.parsed.streamUrl}` : (out.parsed.project ? `${origin}/.netlify/functions/preview-voice?stream=${encodeURIComponent(out.parsed.project)}` : null),
          statusEndpoint: out.parsed.project ? `/api/v1/voices/preview?project=${encodeURIComponent(out.parsed.project)}` : null,
          mimeType: out.parsed.mimeType || 'audio/mp4',
          ...(includeBase64 && out.parsed.audio ? { audioBase64: out.parsed.audio } : {}),
          billing: out.parsed.billing || null
        }
      };
    }
  }

  // ── 6) GET /api/v1/music ─────────────────────────────────────────────────
  if (method === 'GET' && route === '/music') {
    const out = await delegateToHandler(searchMusicHandler, {
      method: 'GET',
      token: auth.internalToken,
      query: {
        q: String(query.q || query.query || ''),
        mood: String(query.mood || ''),
        source: String(query.source || 'all')
      }
    });
    const rawTracks = Array.isArray(out.parsed?.tracks) ? out.parsed.tracks : [];
    const tracks = rawTracks.map(t => ({
      id: t.id,
      name: sanitizeVendorBrand(t.name || t.id),
      artist: sanitizeVendorBrand(t.artist || 'Bang AI Audio'),
      genre: t.genre || 'Cinematic',
      mood: t.mood || '',
      tempo: t.tempo || '',
      duration: t.duration || 75,
      audioUrl: t.audioUrl || t.previewUrl || '',
      source: t.source || 'curated',
      license: t.license || 'Royalty-Free Studio',
      attribution: t.attribution || '',
      isByom: Boolean(t.isByom),
      tags: Array.isArray(t.tags) ? t.tags : []
    }));
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: { success: true, total: tracks.length, tracks }
    };
  }

  // ── 7) GET /api/v1/channels ──────────────────────────────────────────────
  if (method === 'GET' && route === '/channels') {
    const list = Array.isArray(auth.userDoc?.youtubeChannels) && auth.userDoc.youtubeChannels.length > 0
      ? auth.userDoc.youtubeChannels
      : (auth.userDoc?.youtubeChannel ? [auth.userDoc.youtubeChannel] : []);
    const channels = list.map((ch, idx) => ({
      channelId: ch.channelId || ch.id || '',
      title: ch.channelTitle || ch.title || 'Connected Channel',
      handle: ch.handle || ch.customUrl || null,
      thumbnailUrl: ch.thumbnailUrl || ch.avatar || null,
      isDefault: Boolean(ch.isDefault || idx === 0),
      defaultPrivacy: ch.defaultPrivacy || 'public',
      connectedAt: ch.connectedAt || null
    })).filter(c => c.channelId);

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: { success: true, total: channels.length, channels }
    };
  }

  // ── 8) POST /api/v1/credits/estimate ─────────────────────────────────────
  if (method === 'POST' && route === '/credits/estimate') {
    const type = String(body.type || '').trim().toLowerCase();
    const buckets = getUserCreditBuckets(auth.userDoc);
    const unlimited = Boolean(auth.userDoc?.unlimitedCredits);
    const mult = Math.max(0, Number(auth.cfg.globalPromoMultiplier ?? 1.0));
    let baseCredits = 0;
    let requiredScope = 'read';
    let detail = {};

    if (type === 'template') {
      requiredScope = 'templates';
      const templateId = String(body.templateId || 'world-mysteries').trim();
      const tpl = auth.cfg.features?.templates?.[templateId];
      if (!tpl) return errResp(400, { error: 'INVALID_TEMPLATE', message: `Unknown templateId '${templateId}'.` });
      baseCredits = Number(tpl.credits ?? 65);
      detail = { templateId, resolution: '1080p' };
    } else if (type === 'video_director') {
      requiredScope = 'video_director';
      const is4k = String(body.resolution || '').toUpperCase().includes('4K');
      baseCredits = is4k
        ? Number(auth.cfg.features?.director?.fourKCredits ?? 95)
        : Number(auth.cfg.features?.director?.baseCredits ?? 75);
      detail = { resolution: is4k ? '4K' : '1080p', stage1CancelRefundCredits: Number(auth.cfg.features?.director?.stage1CancelRefundCredits ?? 70) };
    } else if (type === 'thumbnail') {
      requiredScope = 'thumbnails';
      const thumbConfig = await getThumbnailConfig(false).catch(() => ({ models: [], activeProvider: 'kovapi.com' }));
      const resolved = resolveVisionModelTarget(body.model, thumbConfig.models || [], auth.cfg, thumbConfig.activeProvider);
      const reqRes = String(body.resolution || '2K').trim().toUpperCase();
      if (resolved.modelObj?.supportedResolutions?.length && !resolved.modelObj.supportedResolutions.includes(reqRes)) {
        return errResp(400, {
          error: 'UNSUPPORTED_MODEL_RESOLUTION',
          supportedResolutions: resolved.modelObj.supportedResolutions,
          message: `${resolved.publicModelId} supports ${resolved.modelObj.supportedResolutions.join(' / ')} resolution (requested ${reqRes}).`
        });
      }
      const calc = calculateServerThumbnailCost({ billingCfg: auth.cfg, thumbConfig, modelId: resolved.internalModelId, resolution: reqRes });
      baseCredits = calc.creditCost;
      detail = { model: resolved.publicModelId, resolution: calc.resolution };
    } else if (type === 'thumbnail_attach') {
      requiredScope = 'thumbnails';
      baseCredits = Number(auth.cfg.features?.thumbnails?.youtubeAttachCredits ?? 2);
      detail = { action: 'youtube_thumbnail_attach' };
    } else if (type === 'stock_studio') {
      requiredScope = 'stock_studio';
      const sg = auth.cfg.features?.stockStudio || {};
      const byokMode = String(body.creditMode || '').toLowerCase() === 'byok';
      baseCredits = byokMode
        ? Number(auth.planMeta.stockStudio?.byokFeePerRender ?? 2)
        : (body.paidVoice ? Number(sg.paidVoiceCredits ?? 22) : Number(sg.edgeTtsCredits ?? 12));
      detail = { creditMode: byokMode ? 'byok' : 'bang_credits', paidVoice: Boolean(body.paidVoice) };
    } else if (type === 'chat') {
      requiredScope = 'chat';
      const entitlements = getPlanEntitlements(auth.userDoc, auth.cfg);
      const freeLeft = entitlements.chat.remainingToday > 0;
      baseCredits = freeLeft ? 0 : Number(auth.planMeta.chat?.creditCostAfterLimit ?? 1);
      detail = { dailyRemainingBeforeOverflow: entitlements.chat.remainingToday };
    } else {
      return errResp(400, { error: 'INVALID_ESTIMATE_TYPE', message: 'Field "type" must be template, video_director, thumbnail, thumbnail_attach, stock_studio, or chat.' });
    }

    const creditCost = unlimited ? 0 : (baseCredits <= 0 ? 0 : Math.max(1, Math.round(baseCredits * mult)));
    const scopeCheck = authorizeApiScope({ planMeta: auth.planMeta, userDoc: auth.userDoc, keyDoc: auth.keyDoc, cfg: auth.cfg }, requiredScope);

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        type,
        creditCost,
        promoMultiplier: mult,
        balance: buckets.totalCredits,
        sufficient: unlimited || buckets.totalCredits >= creditCost,
        tierUnlocked: scopeCheck.ok,
        ...(scopeCheck.ok ? {} : { requiredPlan: scopeCheck.requiredPlan }),
        ...detail
      }
    };
  }

  // ── 9) POST /api/v1/templates/generate ───────────────────────────────────
  if (method === 'POST' && route === '/templates/generate') {
    const idemKey = headers['idempotency-key'] || headers['Idempotency-Key'] || body.idempotencyKey;
    const replay = await checkIdempotencyReplay(db, { userId: auth.userId, idempotencyKey: idemKey, type: 'template', rateHeaders });
    if (replay) return replay;

    const templateId = String(body.templateId || 'world-mysteries').trim();
    const topic = String(body.topic || body.prompt || '').trim();
    const isIslamicTemplate = templateId === 'islamic-stories-hindi' || templateId === 'islamic-stories-60s';
    const isWahTemplate = templateId === 'what-actually-happens';
    const isCysTemplate = templateId === 'could-you-survive';
    const isRandomCustomOnly = isWahTemplate || isCysTemplate;
    const rawRequestedMode = body.storyMode ? String(body.storyMode).trim().toLowerCase() : '';
    if (isRandomCustomOnly && (rawRequestedMode === 'series' || rawRequestedMode === 'season')) {
      return errResp(400, {
        error: 'INVALID_STORY_MODE',
        message: `Template "${templateId}" supports only "random" and "custom" modes (series/season modes are not available).`
      });
    }
    const resolvedStoryMode = isRandomCustomOnly
      ? (rawRequestedMode === 'custom' ? 'custom' : (rawRequestedMode === 'random' ? 'random' : (topic ? 'custom' : 'random')))
      : String(body.storyMode || (isIslamicTemplate ? 'random' : 'single')).trim();
    if (!topic && ((!isIslamicTemplate && !isRandomCustomOnly) || resolvedStoryMode === 'custom')) {
      return errResp(400, { error: 'MISSING_TOPIC', message: 'Field "topic" is required.' });
    }

    const tplVoiceSpec = body.voiceId || body.elevenLabsVoiceId
      ? await resolveVoiceSpecAsync(body.elevenLabsVoiceId || body.voiceId).catch(() => null)
      : null;

    const out = await delegateToHandler(generateTemplateHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        templateId,
        showId: isWahTemplate ? 'WAH-001' : (isCysTemplate ? 'CYS-001' : (templateId === 'islamic-stories-60s' ? 'ISL-60-001' : (body.showId || undefined))),
        topic,
        prompt: topic,
        customEpisodeTopic: String(body.customEpisodeTopic || topic).trim(),
        episodeMode: body.episodeMode || 'next',
        seasonTag: (templateId === 'islamic-stories-60s' || isRandomCustomOnly) ? '' : (body.seasonTag || ''),
        seriesId: isRandomCustomOnly ? null : (body.seriesId || null),
        characterMode: body.characterMode || (body.characterImageUrl ? 'upload' : 'random'),
        characterImageUrl: body.characterImageUrl || '',
        influencerGender: body.gender || body.influencerGender || 'auto',
        selectedChannelId: body.selectedChannelId || body.channelId || '',
        autoUploadToYouTube: Boolean(body.autoUploadToYouTube),
        ...(body.youtubePrivacy || body.privacyStatus ? { youtubePrivacy: body.youtubePrivacy || body.privacyStatus, privacyStatus: body.privacyStatus || body.youtubePrivacy } : {}),
        ...(body.uploadMode ? { uploadMode: body.uploadMode === 'remix_ready' ? 'remix_ready' : 'standard' } : {}),
        ...(body.voiceId ? { voiceId: body.voiceId } : {}),
        ...(tplVoiceSpec?.resolvedId ? { elevenLabsVoiceId: tplVoiceSpec.resolvedId, voiceProvider: tplVoiceSpec.provider } : (body.elevenLabsVoiceId ? { elevenLabsVoiceId: body.elevenLabsVoiceId } : {})),
        ...(body.voiceModel || body.model ? { voiceModel: resolveVoiceModel(body.voiceModel || body.model, tplVoiceSpec?.resolvedId || body.elevenLabsVoiceId || body.voiceId, tplVoiceSpec?.provider) } : {}),
        ...(body.enableAudioTags !== undefined ? { enableAudioTags: parseAudioTagsFlag(body.enableAudioTags, true) } : {}),
        ...(body.voiceSpeed !== undefined ? { voiceSpeed: body.voiceSpeed } : {}),
        ...(body.subtitleStyle ? { subtitleStyle: body.subtitleStyle } : {}),
        ...(body.subtitleSettings ? { subtitleSettings: sanitizeSubtitleSettingsObject(body.subtitleSettings) || body.subtitleSettings } : {}),
        ...(body.musicId ? { musicId: body.musicId } : {}),
        ...(body.musicTrackUrl ? { musicTrackUrl: body.musicTrackUrl } : {}),
        ...(body.musicVolume !== undefined ? { musicVolume: body.musicVolume } : {}),
        ...(body.musicDuration !== undefined ? { musicDuration: body.musicDuration } : {}),
        seriesMode: body.seriesMode || 'auto',
        storyMode: resolvedStoryMode
      }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    const jobId = await recordApiJob(db, {
      userId: auth.userId,
      userEmail: auth.userEmail,
      type: 'template',
      externalRef: { threadId: out.parsed.threadId, status: 'PROCESSING', creditCost: out.parsed.creditCost },
      webhookUrl: body.webhookUrl || null,
      idempotencyKey: idemKey || null,
      meta: { templateId, topic }
    });

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        jobId,
        threadId: out.parsed.threadId,
        templateId,
        status: 'PROCESSING',
        autoUploadToYouTube: Boolean(body.autoUploadToYouTube),
        creditCost: out.parsed.creditCost,
        billing: out.parsed.billing || null,
        statusEndpoint: `/api/v1/jobs/${jobId}`
      }
    };
  }

  // ── 10) POST /api/v1/videos/generate ─────────────────────────────────────
  if (method === 'POST' && route === '/videos/generate') {
    const idemKey = headers['idempotency-key'] || headers['Idempotency-Key'] || body.idempotencyKey;
    const replay = await checkIdempotencyReplay(db, { userId: auth.userId, idempotencyKey: idemKey, type: 'video_director', rateHeaders });
    if (replay) return replay;

    const prompt = String(body.prompt || body.topic || '').trim();
    if (!prompt) {
      return errResp(400, { error: 'MISSING_PROMPT', message: 'Field "prompt" is required.' });
    }

    const threadId = String(body.threadId || `api_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
    const out = await delegateToHandler(generateStoryHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        prompt,
        threadId,
        aspectRatio: body.aspectRatio || '9:16',
        resolution: body.resolution || '1080p',
        voiceId: body.voiceId || 'adam',
        elevenLabsVoiceId: body.elevenLabsVoiceId || body.voiceId || '',
        ...(body.voiceModel || body.model ? { voiceModel: body.voiceModel || body.model } : {}),
        ...(body.enableAudioTags !== undefined ? { enableAudioTags: parseAudioTagsFlag(body.enableAudioTags, true) } : {}),
        voiceSpeed: body.voiceSpeed,
        voiceVolume: body.voiceVolume,
        visualStyle: body.visualStyle || 'cinematic',
        subtitleStyle: body.subtitleStyle,
        subtitleSettings: sanitizeSubtitleSettingsObject(body.subtitleSettings) || body.subtitleSettings,
        musicId: body.musicId,
        musicTrackUrl: body.musicTrackUrl,
        musicVolume: body.musicVolume,
        ...(body.musicDuration !== undefined ? { musicDuration: body.musicDuration } : {}),
        uploadMode: body.uploadMode === 'remix_ready' ? 'remix_ready' : 'standard',
        privacyStatus: body.privacyStatus || body.youtubePrivacy || 'public',
        language: body.language || 'English',
        selectedChannelId: body.selectedChannelId || body.channelId || '',
        autoUploadToYouTube: Boolean(body.autoUploadToYouTube),
        autoApprove: Boolean(body.autoApprove)
      }
    });

    if (out.statusCode >= 400 || out.parsed.error) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    const resolvedThreadId = out.parsed.threadId || threadId;
    const jobId = await recordApiJob(db, {
      userId: auth.userId,
      userEmail: auth.userEmail,
      type: 'video_director',
      externalRef: { threadId: resolvedThreadId, status: 'GENERATING', creditCost: out.parsed.creditCost },
      webhookUrl: body.webhookUrl || null,
      idempotencyKey: idemKey || null,
      meta: { aspectRatio: body.aspectRatio || '9:16', resolution: body.resolution || '1080p', autoApprove: Boolean(body.autoApprove) }
    });

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        jobId,
        threadId: resolvedThreadId,
        status: 'GENERATING',
        creditCost: out.parsed.creditCost ?? null,
        billing: out.parsed.billing || null,
        statusEndpoint: `/api/v1/jobs/${jobId}`,
        approveEndpoint: '/api/v1/videos/approve'
      }
    };
  }

  // ── 11) POST /api/v1/videos/approve ──────────────────────────────────────
  if (method === 'POST' && route === '/videos/approve') {
    const threadId = String(body.threadId || '').trim();
    const jobLookupId = String(body.jobId || '').trim();
    let resolvedThreadId = threadId;
    if (!resolvedThreadId && jobLookupId) {
      const foundJob = await db.collection('api_jobs').findOne({ jobId: jobLookupId, userId: auth.userId }).catch(() => null);
      resolvedThreadId = foundJob?.threadId || '';
    }
    if (!resolvedThreadId) {
      return errResp(400, { error: 'MISSING_THREAD_ID', message: 'Field "threadId" (or Director "jobId") is required.' });
    }

    const action = String(body.action || 'APPROVE').toUpperCase().trim();
    if (!['APPROVE', 'APPROVE_SCENES', 'REFINE_STORY', 'REFINE_SCENES', 'CANCEL'].includes(action)) {
      return errResp(400, { error: 'INVALID_ACTION', message: 'Action must be APPROVE, APPROVE_SCENES, REFINE_STORY, REFINE_SCENES, or CANCEL.' });
    }

    const out = await delegateToHandler(approveStoryHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        threadId: resolvedThreadId,
        action,
        refinePrompt: body.refinePrompt || body.feedback || '',
        refineMode: body.refineMode || 'full',
        refineScenes: body.refineScenes || body.editedScenes || [],
        refineRound: body.refineRound || 1,
        voiceId: body.voiceId,
        elevenLabsVoiceId: body.elevenLabsVoiceId,
        ...(body.voiceModel || body.model ? { voiceModel: body.voiceModel || body.model } : {}),
        ...(body.enableAudioTags !== undefined ? { enableAudioTags: parseAudioTagsFlag(body.enableAudioTags, true) } : {}),
        voiceSpeed: body.voiceSpeed,
        musicId: body.musicId,
        musicTrackUrl: body.musicTrackUrl,
        ...(body.musicVolume !== undefined ? { musicVolume: body.musicVolume } : {}),
        ...(body.musicDuration !== undefined ? { musicDuration: body.musicDuration } : {}),
        subtitleStyle: body.subtitleStyle,
        subtitleSettings: sanitizeSubtitleSettingsObject(body.subtitleSettings) || body.subtitleSettings,
        uploadMode: body.uploadMode,
        privacyStatus: body.privacyStatus
      }
    });

    if (out.statusCode >= 400 || out.parsed.error) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    const nextStatus = action === 'CANCEL' ? 'CANCELLED' : (action === 'APPROVE_SCENES' ? 'RENDERING' : 'GENERATING');
    await db.collection('api_jobs').updateMany(
      { threadId: resolvedThreadId, userId: auth.userId },
      { $set: { status: nextStatus, updatedAt: new Date().toISOString() } }
    ).catch(() => {});

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        threadId: resolvedThreadId,
        action,
        status: nextStatus,
        refunded: Boolean(out.parsed.refunded || out.parsed.refundAmount),
        refundAmount: out.parsed.refundAmount ?? 0,
        message: sanitizeVendorBrand(out.parsed.message || `Director action '${action}' applied.`)
      }
    };
  }

  // ── 12) POST /api/v1/videos/upload ───────────────────────────────────────
  if (method === 'POST' && route === '/videos/upload') {
    let videoUrl = String(body.videoUrl || '').trim();
    const threadId = String(body.threadId || '').trim();
    if (!videoUrl && threadId) {
      const [td, tpl] = await Promise.all([
        db.collection('threads').findOne({ threadId, userId: auth.userId }).catch(() => null),
        db.collection('template_generations').findOne({ threadId, userId: auth.userId }).catch(() => null)
      ]);
      videoUrl = td?.videoUrl || tpl?.videoUrl || '';
    }
    if (!videoUrl) {
      return errResp(400, { error: 'MISSING_VIDEO_URL', message: 'Provide "videoUrl" or a completed "threadId".' });
    }

    const out = await delegateToHandler(uploadYoutubeHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        threadId: threadId || `api_yt_${crypto.randomBytes(4).toString('hex')}`,
        videoUrl,
        channelId: body.channelId || body.selectedChannelId || '',
        title: body.title || 'Viral YouTube Short',
        description: body.description || '',
        tags: Array.isArray(body.tags) ? body.tags : [],
        privacy: body.privacy || body.privacyStatus || 'public'
      }
    });

    if (out.statusCode >= 400 || out.parsed.error) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        threadId: threadId || null,
        status: 'UPLOADING',
        message: sanitizeVendorBrand(out.parsed.message || 'YouTube upload queued cleanly.')
      }
    };
  }

  // ── 13) POST /api/v1/stock-studio/generate ───────────────────────────────
  if (method === 'POST' && route === '/stock-studio/generate') {
    const idemKey = headers['idempotency-key'] || headers['Idempotency-Key'] || body.idempotencyKey;
    const replay = await checkIdempotencyReplay(db, { userId: auth.userId, idempotencyKey: idemKey, type: 'stock_studio', rateHeaders });
    if (replay) return replay;

    const topic = String(body.topic || body.prompt || '').trim();
    if (!topic) {
      return errResp(400, { error: 'MISSING_TOPIC', message: 'Field "topic" is required.' });
    }

    const mergedStockSettings = {
      ...(body.settings && typeof body.settings === 'object' ? body.settings : {}),
      ...(body.bgm_url || body.musicTrackUrl ? { bgm_url: body.bgm_url || body.musicTrackUrl, bgm_type: 'custom' } : {}),
      ...(body.musicId === 'none' || body.uploadMode === 'remix_ready' ? { bgm_type: 'none', bgm_url: '' } : {}),
      ...(body.subtitleSettings ? { subtitle_settings: sanitizeSubtitleSettingsObject(body.subtitleSettings) || body.subtitleSettings } : {}),
      ...(body.privacyStatus || body.youtubePrivacy ? { youtube_privacy: body.privacyStatus || body.youtubePrivacy } : {}),
      ...(body.uploadMode ? { uploadMode: body.uploadMode } : {})
    };

    const out = await delegateToHandler(stockStudioHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        action: 'run-now',
        transient: true,
        topic,
        creditMode: body.creditMode || 'bang_credits',
        settings: Object.keys(mergedStockSettings).length > 0 ? mergedStockSettings : undefined,
        selectedChannelId: body.selectedChannelId || body.channelId || '',
        autoUploadToYouTube: Boolean(body.autoUploadToYouTube)
      }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    const jobId = await recordApiJob(db, {
      userId: auth.userId,
      userEmail: auth.userEmail,
      type: 'stock_studio',
      externalRef: { taskId: out.parsed.taskId, status: 'PROCESSING', creditCost: out.parsed.creditCost },
      webhookUrl: body.webhookUrl || null,
      idempotencyKey: idemKey || null,
      meta: { topic, creditMode: out.parsed.creditMode }
    });

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        jobId,
        taskId: out.parsed.taskId,
        topic: out.parsed.topic || topic,
        creditMode: out.parsed.creditMode,
        creditCost: out.parsed.creditCost,
        billing: out.parsed.billing || null,
        statusEndpoint: `/api/v1/jobs/${jobId}`
      }
    };
  }

  // ── 14) POST /api/v1/thumbnails/generate ─────────────────────────────────
  if (method === 'POST' && route === '/thumbnails/generate') {
    const idemKey = headers['idempotency-key'] || headers['Idempotency-Key'] || body.idempotencyKey;
    const replay = await checkIdempotencyReplay(db, { userId: auth.userId, idempotencyKey: idemKey, type: 'thumbnail', rateHeaders });
    if (replay) return replay;

    const prompt = String(body.prompt || body.input?.prompt || '').trim();
    if (!prompt) {
      return errResp(400, { error: 'MISSING_PROMPT', message: 'Field "prompt" is required.' });
    }

    const thumbConfig = await getThumbnailConfig(false).catch(() => ({ models: [], activeProvider: 'kovapi.com' }));
    const resolved = resolveVisionModelTarget(
      body.model || 'bang/gpt-image-2.6-ext',
      thumbConfig.models || [],
      auth.cfg,
      thumbConfig.activeProvider
    );

    const resolution = String(body.resolution || body.input?.resolution || '2K').trim().toUpperCase();
    const aspectRatio = String(body.aspectRatio || body.input?.aspect_ratio || '16:9').trim();
    const imageUrl = body.imageUrl || body.input?.imageUrl || body.input?.image_urls?.[0] || null;
    const input = {
      ...(body.input || {}),
      prompt,
      aspect_ratio: aspectRatio,
      resolution,
      ...(imageUrl ? { imageUrl, image_urls: [imageUrl] } : {})
    };

    const out = await delegateToHandler(thumbnailHandler, {
      method: 'POST',
      query: { action: 'createTask' },
      token: auth.internalToken,
      body: { model: resolved.internalModelId, resolution, input }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    const jobId = await recordApiJob(db, {
      userId: auth.userId,
      userEmail: auth.userEmail,
      type: 'thumbnail',
      externalRef: {
        taskId: out.parsed.taskId,
        status: out.parsed.state === 'success' ? 'COMPLETED' : 'PROCESSING',
        imageUrl: out.parsed.resultUrl || null,
        creditCost: out.parsed.creditCost
      },
      webhookUrl: body.webhookUrl || null,
      idempotencyKey: idemKey || null,
      meta: {
        model: resolved.internalModelId,
        publicModel: resolved.publicModelId,
        resolution,
        aspectRatio,
        input,
        failedProviders: []
      }
    });

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        jobId,
        taskId: out.parsed.taskId,
        model: resolved.publicModelId,
        resolution,
        aspectRatio,
        status: out.parsed.state === 'success' ? 'COMPLETED' : 'PROCESSING',
        state: out.parsed.state,
        resultUrl: out.parsed.resultUrl || null,
        creditCost: out.parsed.creditCost,
        billing: out.parsed.billing || null,
        statusEndpoint: `/api/v1/jobs/${jobId}`
      }
    };
  }

  // ── 15) POST /api/v1/thumbnails/enhance-prompt ───────────────────────────
  if (method === 'POST' && route === '/thumbnails/enhance-prompt') {
    const prompt = String(body.prompt || '').trim();
    const out = await delegateToHandler(thumbnailHandler, {
      method: 'POST',
      query: { action: 'enhancePrompt' },
      token: auth.internalToken,
      body: {
        prompt,
        aspectRatio: body.aspectRatio || '16:9',
        generationMode: body.generationMode || 'all',
        styleId: body.styleId || 'auto',
        modelName: body.modelName || body.model || '',
        hasReferenceImage: Boolean(body.hasReferenceImage),
        ...(body.isShort !== undefined ? { isShort: Boolean(body.isShort) } : {})
      }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        enhancedPrompt: out.parsed.enhancedPrompt || out.parsed.thumbnailPrompt || '',
        aspectRatio: out.parsed.aspectRatio || body.aspectRatio || '16:9',
        styleId: body.styleId || 'auto',
        durationMs: out.parsed.durationMs || 0,
        creditCost: out.parsed.creditCost ?? 0,
        billing: out.parsed.billing || null
      }
    };
  }

  // ── 15B) POST /api/v1/thumbnails/craft-from-video ────────────────────────
  if (method === 'POST' && route === '/thumbnails/craft-from-video') {
    const title = String(body.title || '').trim();
    const scenes = Array.isArray(body.scenes) ? body.scenes : [];
    const youtubeDescription = String(body.youtubeDescription || body.description || '').trim();
    if (!title && scenes.length === 0 && !youtubeDescription) {
      return errResp(400, { error: 'MISSING_VIDEO_CONTEXT', message: 'Provide video "title", "scenes", or "description".' });
    }

    const out = await delegateToHandler(thumbnailHandler, {
      method: 'POST',
      query: { action: 'generateFromVideo' },
      token: auth.internalToken,
      body: {
        title,
        youtubeDescription,
        youtubeUrl: body.youtubeUrl || '',
        scenes,
        language: body.language || '',
        visualStyle: body.visualStyle || '',
        templateId: body.templateId || '',
        genre: body.genre || '',
        aspectRatio: body.aspectRatio || (body.isShort ? '9:16' : '16:9'),
        ...(body.isShort !== undefined ? { isShort: Boolean(body.isShort) } : {}),
        durationSec: Number(body.durationSec || 0),
        videoWidth: Number(body.videoWidth || 0),
        videoHeight: Number(body.videoHeight || 0)
      }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        thumbnailPrompt: out.parsed.thumbnailPrompt || out.parsed.enhancedPrompt || '',
        aspectRatio: out.parsed.aspectRatio || '16:9',
        isShortVideo: Boolean(out.parsed.isShortVideo),
        durationMs: out.parsed.durationMs || 0,
        creditCost: out.parsed.creditCost ?? 0,
        billing: out.parsed.billing || null
      }
    };
  }

  // ── 16) POST /api/v1/thumbnails/attach ───────────────────────────────────
  if (method === 'POST' && route === '/thumbnails/attach') {
    const out = await delegateToHandler(thumbnailHandler, {
      method: 'POST',
      query: { action: 'attachToYoutubeVideo' },
      token: auth.internalToken,
      body: {
        videoId: body.videoId,
        youtubeUrl: body.youtubeUrl,
        imageUrl: body.imageUrl,
        jpegBase64: body.jpegBase64,
        channelId: body.channelId || body.selectedChannelId
      }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        videoId: out.parsed.videoId,
        youtubeUrl: out.parsed.youtubeUrl,
        channelId: out.parsed.channelId,
        channelTitle: out.parsed.channelTitle,
        creditCost: out.parsed.creditCost ?? 0,
        billing: out.parsed.billing || null,
        message: sanitizeVendorBrand(out.parsed.message || 'Thumbnail attached cleanly.')
      }
    };
  }

  // ── 17) POST /api/v1/media/upload ────────────────────────────────────────
  if (method === 'POST' && route === '/media/upload') {
    if (!body.base64Data) {
      return errResp(400, { error: 'MISSING_IMAGE_DATA', message: 'Field "base64Data" (base64 encoded PNG/JPEG) is required.' });
    }
    const out = await delegateToHandler(thumbnailHandler, {
      method: 'POST',
      query: { action: 'uploadImage' },
      token: auth.internalToken,
      body: {
        base64Data: body.base64Data,
        fileName: body.fileName || 'reference.png',
        uploadPath: 'images'
      }
    });

    if (out.statusCode >= 400 || !out.parsed.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        assetUrl: out.parsed.downloadUrl,
        downloadUrl: out.parsed.downloadUrl,
        fileName: body.fileName || 'reference.png'
      }
    };
  }

  // ── 17b) POST /api/v1/music/upload ───────────────────────────────────────
  if (method === 'POST' && route === '/music/upload') {
    const out = await delegateToHandler(uploadMusicHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        action: body.action || 'upload',
        name: body.name || body.fileName || body.filename || 'Custom Background Track',
        filename: body.fileName || body.filename || body.name || 'track.mp3',
        fileName: body.fileName || body.filename || body.name || 'track.mp3',
        mimeType: body.mimeType || body.contentType || 'audio/mpeg',
        audioBase64: body.audioBase64 || body.base64Data || body.data || '',
        base64Data: body.base64Data || body.audioBase64 || body.data || '',
        fileSize: body.fileSize,
        durationSec: body.durationSec,
        attestedRights: body.attestedRights !== false && body.rightsAttested !== false,
        rightsAttested: body.attestedRights !== false && body.rightsAttested !== false,
        storageKey: body.storageKey,
        id: body.id
      }
    });

    if (out.statusCode >= 400 || !out.parsed?.success) {
      return errResp(out.statusCode || 400, out.parsed || { error: 'MUSIC_UPLOAD_FAILED' }, out.statusCode >= 500);
    }

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: out.parsed
    };
  }

  // ── 18) POST /api/v1/chat/completions ────────────────────────────────────
  if (method === 'POST' && route === '/chat/completions') {
    const msgText = String(body.message || (Array.isArray(body.messages) ? body.messages[body.messages.length - 1]?.content : '') || '').trim();
    const hasImages = Array.isArray(body.images) && body.images.length > 0;
    if (!msgText && !hasImages) {
      return errResp(400, { error: 'MISSING_MESSAGE', message: 'Field "message", "messages", or "images" is required.' });
    }

    const reqThreadId = body.threadId || body.sessionId || `api_chat_${crypto.randomBytes(6).toString('hex')}`;
    const out = await runSyncChatRequest(db, {
      userId: auth.userId,
      userEmail: auth.userEmail,
      defaultSource: 'api_v1',
      totalBudgetMs: 18000,
      mcpInvoker: (tName, tArgs) => invokeMcpToolDirectly({ db, auth, origin, toolName: tName, args: tArgs }),
      body: {
        message: msgText || 'Analyze the attached image(s) carefully.',
        messages: body.messages,
        images: body.images,
        model: body.model || 'bang-ai-auto',
        modelId: body.modelId || body.model || 'bang-ai-auto',
        thinkingLevel: body.thinkingLevel || null,
        reasoning: Boolean(body.reasoning),
        webSearch: Boolean(body.webSearch),
        maxTokens: body.maxTokens ? Number(body.maxTokens) : undefined,
        temperature: body.temperature !== undefined && body.temperature !== null ? Number(body.temperature) : undefined,
        responseFormat: body.responseFormat || body.response_format || undefined,
        sessionId: body.sessionId || reqThreadId,
        threadId: reqThreadId,
        turnId: body.turnId || `turn_${crypto.randomBytes(6).toString('hex')}`,
        source: 'api_v1'
      }
    });

    if (out.statusCode >= 400 || out.parsed.error) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }

    const r = out.parsed.routing || {};
    const sanitizedRouting = {
      key: r.key || body.model || 'bang-ai-auto',
      name: sanitizeVendorBrand(r.name || 'Bang AI 5.0'),
      thinkingLevel: r.thinkingLevel || body.thinkingLevel || 'medium',
      latencyMs: Number(r.latencyMs || 0),
      fallbackUsed: Boolean(r.fallbackUsed),
      reason: sanitizeVendorBrand(r.reason || '')
    };

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        reply: out.parsed.message || out.parsed.reply || out.parsed.response || out.parsed.content || '',
        reasoningContent: out.parsed.reasoningContent || null,
        webSearch: out.parsed.webSearch || null,
        toolsUsed: Array.isArray(out.parsed.toolsUsed) ? out.parsed.toolsUsed : [],
        launchCards: Array.isArray(out.parsed.launchCards) ? out.parsed.launchCards : [],
        followups: Array.isArray(out.parsed.followups) ? out.parsed.followups : [],
        model: sanitizedRouting.key,
        sessionId: out.parsed.sessionId || reqThreadId,
        memoryFactsCount: Number(out.parsed.memoryFactsCount || 0),
        routing: sanitizedRouting,
        billing: out.parsed.billing || null
      }
    };
  }

  // ── 18A) GET / POST / DELETE /api/v1/chat/memory ──────────────────────────
  if (route === '/chat/memory') {
    const reqAction = String(body.action || '').trim().toLowerCase();
    if (method === 'GET') {
      const mem = await loadUserChatMemory(db, { userId: auth.userId, userEmail: auth.userEmail });
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: { success: true, memory: mem }
      };
    }

    if (method === 'DELETE' || ['delete_fact', 'delete_recap', 'clear_all'].includes(reqAction)) {
      const delQuery = { action: 'memories' };
      if (reqAction === 'clear_all' || query.clear === 'all' || body.clear === 'all') delQuery.clear = 'all';
      else if (reqAction === 'delete_recap' || query.recapId || body.recapId || body.recapThreadId) delQuery.recapId = String(query.recapId || body.recapId || body.recapThreadId || body.threadId || '');
      else if (query.id || body.factId) delQuery.id = String(query.id || body.factId || '');
      else return errResp(400, { error: 'MISSING_MEMORY_TARGET', message: 'Provide factId, recapThreadId, or clear: "all".' });

      const memOut = await mutateUserChatMemory(db, {
        userId: auth.userId,
        userEmail: auth.userEmail,
        method: 'DELETE',
        query: delQuery,
        body
      });
      return { statusCode: 200, headers: rateHeaders, parsed: { success: true, memory: memOut.memory } };
    }

    if (method === 'POST') {
      const memOut = await mutateUserChatMemory(db, {
        userId: auth.userId,
        userEmail: auth.userEmail,
        method: 'POST',
        query,
        body: {
          ...(body.factId ? { factId: body.factId } : {}),
          ...((body.text || body.fact) ? { text: body.text || body.fact } : {}),
          ...(body.category ? { category: body.category } : {}),
          ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
          ...(body.customInstructions !== undefined ? { customInstructions: body.customInstructions } : {})
        }
      });
      return { statusCode: 200, headers: rateHeaders, parsed: { success: true, memory: memOut.memory } };
    }
  }

  // ── 18B) GET /api/v1/assets/latest (Instant Full-Account Snapshot) ───────
  if (method === 'GET' && route === '/assets/latest') {
    const ownerClauses = [{ userId: auth.userId }];
    if (auth.userEmail) ownerClauses.push({ userEmail: auth.userEmail });
    const ownerFilter = { $or: ownerClauses };

    const [recentAll, tplAutoActive, stockAuto, newestThreadDoc] = await Promise.all([
      fetchUnifiedUserCreations(db, { userId: auth.userId, userEmail: auth.userEmail, limit: 25 }),
      db.collection('template_automations').countDocuments({ ...ownerFilter, status: 'ACTIVE' }).catch(() => 0),
      db.collection('stock_studio_automations').findOne(ownerFilter, { projection: { status: 1 } }).catch(() => null),
      db.collection('threads').findOne(ownerFilter, { sort: { updatedAt: -1, createdAt: -1 }, projection: { threadId: 1, scenes: 1 } }).catch(() => null)
    ]);

    const recentVideos = recentAll.filter(x => ['template', 'video_director', 'stock_studio'].includes(x.type));
    const recentThumbnails = recentAll.filter(x => x.type === 'thumbnail');
    const latestVideo = recentVideos[0] || null;
    let latestVideoScenes = [];
    if (latestVideo?.threadId) {
      if (newestThreadDoc?.threadId === latestVideo.threadId && newestThreadDoc?.scenes) {
        latestVideoScenes = sanitizeThreadScenes(newestThreadDoc.scenes);
      } else if (newestThreadDoc?.threadId !== latestVideo.threadId) {
        const thDoc = await db.collection('threads').findOne(
          { threadId: latestVideo.threadId },
          { projection: { scenes: 1 } }
        ).catch(() => null);
        if (thDoc?.scenes) latestVideoScenes = sanitizeThreadScenes(thDoc.scenes);
      }
    }

    const buckets = getUserCreditBuckets(auth.userDoc);
    const channelsList = (Array.isArray(auth.userDoc?.youtubeChannels) && auth.userDoc.youtubeChannels.length > 0
      ? auth.userDoc.youtubeChannels
      : (auth.userDoc?.youtubeChannel ? [auth.userDoc.youtubeChannel] : [])
    ).map((ch, idx) => ({
      channelId: ch.channelId || ch.id || '',
      title: ch.channelTitle || ch.title || 'Connected Channel',
      handle: ch.handle || ch.customUrl || null,
      isDefault: Boolean(ch.isDefault || idx === 0)
    })).filter(c => c.channelId);

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        plan: { id: auth.planId, name: auth.planMeta.name },
        credits: buckets,
        latestVideo: latestVideo ? { ...latestVideo, ...(latestVideoScenes.length ? { scenes: latestVideoScenes } : {}) } : null,
        latestThumbnail: recentThumbnails[0] || null,
        recentVideos: recentVideos.slice(0, 6),
        recentThumbnails: recentThumbnails.slice(0, 6),
        totalRecentItems: recentAll.length,
        activeAutopilotCount: Number(tplAutoActive || 0) + (stockAuto?.status === 'ACTIVE' ? 1 : 0),
        connectedChannels: channelsList
      }
    };
  }

  // ── 18C) GET /api/v1/youtube/videos ──────────────────────────────────────
  if (method === 'GET' && route === '/youtube/videos') {
    const out = await delegateToHandler(thumbnailHandler, {
      method: 'GET',
      query: { action: 'listUploadedVideos' },
      token: auth.internalToken
    });
    if (out.statusCode >= 400 || !out.parsed?.success) {
      return errResp(out.statusCode, out.parsed, out.statusCode >= 500);
    }
    const videos = (Array.isArray(out.parsed.videos) ? out.parsed.videos : []).map(v => ({
      videoId: v.videoId,
      title: sanitizeVendorBrand(v.title || ''),
      youtubeUrl: v.youtubeUrl,
      threadId: v.threadId || null,
      channelId: v.channelId || null,
      channelTitle: sanitizeVendorBrand(v.channelTitle || '') || null,
      templateName: v.templateName ? sanitizeVendorBrand(v.templateName) : null,
      customThumbnailUrl: v.customThumbnailUrl || null,
      customThumbnailAttachedAt: v.customThumbnailAttachedAt || null,
      createdAt: v.createdAt || null
    }));
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        total: videos.length,
        videos,
        channels: out.parsed.channels || []
      }
    };
  }

  // ── 18D) GET /api/v1/schedules ───────────────────────────────────────────
  if (method === 'GET' && route === '/schedules') {
    const ownerClauses = [{ userId: auth.userId }];
    if (auth.userEmail) ownerClauses.push({ userEmail: auth.userEmail });
    const ownerFilter = { $or: ownerClauses };

    const [tplSchedules, stockAuto] = await Promise.all([
      db.collection('template_automations').find(ownerFilter).sort({ updatedAt: -1 }).limit(30).toArray().catch(() => []),
      db.collection('stock_studio_automations').findOne(ownerFilter).catch(() => null)
    ]);

    const templateSchedules = tplSchedules.map(s => ({
      id: String(s._id || ''),
      name: sanitizeVendorBrand(s.name || s.templateId || 'Template Schedule'),
      templateId: s.templateId || 'world-mysteries',
      status: s.status || 'PAUSED',
      scheduleTime: s.scheduleTime || null,
      timezone: s.timezone || 'UTC',
      intervalHours: s.intervalHours ?? 24,
      autoUploadToYouTube: Boolean(s.autoUploadToYouTube),
      selectedChannelId: s.selectedChannelId || null,
      completedDays: Number(s.completedDays || 0),
      totalDays: s.totalDays ?? null,
      nextRunAt: toIsoSafe(s.nextRunAt),
      lastRunAt: toIsoSafe(s.lastRunAt),
      quotaDeferred: Boolean(s.quotaDeferred),
      maintenanceDeferred: Boolean(s.maintenanceDeferred),
      recentRuns: Array.isArray(s.topicsHistory)
        ? s.topicsHistory.slice(-5).reverse().map(r => ({
            topic: sanitizeVendorBrand(r.topic || r.title || ''),
            status: normalizeUnifiedStatus(r.status),
            youtubeUrl: r.youtubeUrl || null,
            videoUrl: r.videoUrl || null,
            errorMessage: r.errorMessage ? sanitizeVendorBrand(r.errorMessage) : null,
            ranAt: r.ranAt || r.createdAt || null
          }))
        : []
    }));

    const stockStudioSchedule = stockAuto ? {
      id: String(stockAuto._id || ''),
      status: stockAuto.status || 'PAUSED',
      creditMode: stockAuto.creditMode || 'bang_credits',
      autoUploadToYouTube: Boolean(stockAuto.autoUploadToYouTube),
      selectedChannelId: stockAuto.selectedChannelId || null,
      totalRuns: Number(stockAuto.totalRuns || 0),
      upcomingTopicsCount: Array.isArray(stockAuto.upcomingTopics) ? stockAuto.upcomingTopics.length : 0,
      lastTaskStatus: normalizeUnifiedStatus(stockAuto.lastTaskStatus),
      lastVideoUrl: stockAuto.lastVideoUrl || null,
      lastYoutubeUrl: stockAuto.lastYoutubeUrl || null,
      updatedAt: toIsoSafe(stockAuto.updatedAt)
    } : null;

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        templateSchedulesCount: templateSchedules.length,
        templateSchedules,
        stockStudioSchedule
      }
    };
  }

  // ── 19) GET /api/v1/jobs (Unified Across Web Studio, Director, Stock Studio, Thumbnails, Autopilot & API/MCP) ──
  if (method === 'GET' && route === '/jobs') {
    const limit = Math.min(200, Math.max(1, Number(query.limit || 30)));
    const jobs = await fetchUnifiedUserCreations(db, {
      userId: auth.userId,
      userEmail: auth.userEmail,
      limit,
      type: query.type || 'all',
      status: query.status || '',
      source: query.source || '',
      q: query.q || query.query || ''
    });

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        total: jobs.length,
        sourcesIncluded: ['web_studio', 'templates', 'ai_director', 'thumbnail_studio', 'stock_studio', 'autopilot', 'api_and_mcp'],
        jobs
      }
    };
  }

  // ── 20) GET & DELETE /api/v1/jobs/:jobId ─────────────────────────────────
  if (routeSpec?.dynamic === 'job_item') {
    const lookupId = routeSpec.jobId;
    if (method === 'DELETE' && !auth.mcpMode) {
      const delScopeCheck = authorizeApiScope({ planMeta: auth.planMeta, userDoc: auth.userDoc, keyDoc: auth.keyDoc, cfg: auth.cfg }, 'jobs');
      if (!delScopeCheck.ok) {
        return errResp(delScopeCheck.statusCode || 403, delScopeCheck);
      }
    }

    let apiJob = await db.collection('api_jobs').findOne({
      $or: [{ jobId: lookupId }, { threadId: lookupId }, { taskId: lookupId }]
    });
    const isAdminRole = ['admin', 'master_admin'].includes(auth.userDoc?.role);
    if (apiJob && apiJob.userId !== auth.userId && !isAdminRole) {
      return errResp(403, { error: 'FORBIDDEN', message: 'You do not have access to this job.' });
    }

    // Cancellation route
    if (method === 'DELETE') {
      if (!apiJob && !lookupId) return errResp(404, { error: 'JOB_NOT_FOUND', message: 'Job not found.' });
      const targetThreadId = apiJob?.threadId || lookupId;

      if (apiJob?.type === 'video_director' || !apiJob || apiJob?.type === 'template') {
        const cancelOut = await delegateToHandler(approveStoryHandler, {
          method: 'POST',
          token: auth.internalToken,
          body: { threadId: targetThreadId, action: 'CANCEL' }
        });
        if (cancelOut.statusCode < 400 && cancelOut.parsed?.success) {
          if (apiJob) {
            await db.collection('api_jobs').updateOne(
              { _id: apiJob._id },
              { $set: { status: 'CANCELLED', refunded: Boolean(cancelOut.parsed.refundAmount), updatedAt: new Date().toISOString() } }
            ).catch(() => {});
          }
          return {
            statusCode: 200,
            headers: rateHeaders,
            parsed: {
              success: true,
              jobId: apiJob?.jobId || lookupId,
              status: 'CANCELLED',
              refunded: Boolean(cancelOut.parsed.refundAmount),
              refundAmount: cancelOut.parsed.refundAmount ?? 0
            }
          };
        }
      }

      if (apiJob) {
        if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(apiJob.status)) {
          return errResp(409, { error: 'JOB_ALREADY_FINALIZED', message: `Job is already ${apiJob.status} and cannot be cancelled.` });
        }
        await db.collection('api_jobs').updateOne(
          { _id: apiJob._id },
          { $set: { status: 'CANCELLED', updatedAt: new Date().toISOString() } }
        ).catch(() => {});
        return {
          statusCode: 200,
          headers: rateHeaders,
          parsed: { success: true, jobId: apiJob.jobId, status: 'CANCELLED' }
        };
      }

      return errResp(400, { error: 'CANCEL_NOT_AVAILABLE', message: 'This job is not in a cancellable waiting state.' });
    }

    // Check web-originated Thumbnail Jobs (`thumb_<ObjectId>` or raw `taskId`) when no `api_jobs` wrapper exists
    let directThumbDoc = null;
    if (!apiJob) {
      if (lookupId.startsWith('thumb_')) {
        const oidHex = lookupId.slice(6);
        if (ObjectId.isValid(oidHex)) {
          directThumbDoc = await db.collection('thumbnail_jobs').findOne({ _id: new ObjectId(oidHex) }).catch(() => null);
        }
      } else {
        directThumbDoc = await db.collection('thumbnail_jobs').findOne({ taskId: lookupId }).catch(() => null);
      }
      if (directThumbDoc) {
        const thumbOwnerId = String(directThumbDoc.userId || '');
        const thumbOwnerEmail = String(directThumbDoc.userEmail || '').toLowerCase();
        if (thumbOwnerId !== auth.userId && thumbOwnerEmail !== auth.userEmail && !isAdminRole) {
          return errResp(403, { error: 'FORBIDDEN', message: 'You do not have access to this thumbnail.' });
        }
        const rawM = directThumbDoc.requestedModelId || directThumbDoc.modelId || directThumbDoc.resolvedModel || 'gpt-image-2.6-ext';
        const pubModel = String(rawM).startsWith('bang/') ? rawM : buildCleanModelSlug({ id: rawM });
        let curStatus = normalizeUnifiedStatus(directThumbDoc.status);
        let curImg = directThumbDoc.resultUrl || null;
        if (curStatus === 'PROCESSING' && directThumbDoc.taskId) {
          const pollOut = await delegateToHandler(thumbnailHandler, {
            method: 'GET',
            query: { action: 'pollTask', taskId: directThumbDoc.taskId },
            token: auth.internalToken
          }).catch(() => null);
          if (pollOut?.parsed?.state === 'success') {
            curStatus = 'COMPLETED';
            curImg = pollOut.parsed.resultUrl || curImg;
          } else if (pollOut?.parsed?.state === 'failed' || pollOut?.parsed?.state === 'fail') {
            curStatus = 'FAILED';
          }
        }
        return {
          statusCode: 200,
          headers: rateHeaders,
          parsed: {
            success: true,
            jobId: `thumb_${directThumbDoc._id}`,
            type: 'thumbnail',
            source: 'web',
            model: pubModel,
            resolution: directThumbDoc.resolution || '1K',
            status: curStatus,
            imageUrl: curImg,
            creditCost: directThumbDoc.charged ?? directThumbDoc.creditCost ?? null,
            createdAt: toIsoSafe(directThumbDoc.createdAt),
            updatedAt: toIsoSafe(directThumbDoc.settledAt || directThumbDoc.updatedAt || directThumbDoc.createdAt)
          }
        };
      }
    }

    // Polling route for API Thumbnail Jobs with Transparent Multi-Engine Failover
    if (apiJob?.type === 'thumbnail' && apiJob.taskId) {
      const publicModel = apiJob.meta?.publicModel || buildCleanModelSlug({ id: apiJob.meta?.model || 'gpt-image-2.6-ext' });
      let failoverCount = Array.isArray(apiJob.meta?.failedProviders) ? apiJob.meta.failedProviders.length : 0;

      if (!['COMPLETED', 'FAILED', 'CANCELLED'].includes(apiJob.status)) {
        const pollOut = await delegateToHandler(thumbnailHandler, {
          method: 'GET',
          query: { action: 'pollTask', taskId: apiJob.taskId },
          token: auth.internalToken
        });

        if (pollOut.parsed?.state === 'success') {
          const transition = await db.collection('api_jobs').findOneAndUpdate(
            { _id: apiJob._id, status: { $nin: ['COMPLETED', 'FAILED', 'CANCELLED'] } },
            { $set: { status: 'COMPLETED', imageUrl: pollOut.parsed.resultUrl || null, updatedAt: new Date().toISOString() } },
            { returnDocument: 'before' }
          );
          apiJob.status = 'COMPLETED';
          apiJob.imageUrl = pollOut.parsed.resultUrl || null;
          if (transition) {
            await deliverDeveloperWebhook(db, {
              userId: apiJob.userId,
              email: apiJob.userEmail,
              eventName: 'job.completed',
              payload: { jobId: apiJob.jobId, type: 'thumbnail', status: 'COMPLETED', imageUrl: apiJob.imageUrl, model: publicModel },
              explicitWebhookUrl: apiJob.webhookUrl || null
            }).catch(() => {});
          }
        } else if (pollOut.parsed?.state === 'failed' || pollOut.parsed?.state === 'fail') {
          const failedProv = pollOut.parsed?.providerUsed;
          const prevFailed = Array.isArray(apiJob.meta?.failedProviders) ? [...apiJob.meta.failedProviders] : [];
          if (failedProv && !prevFailed.includes(failedProv)) prevFailed.push(failedProv);

          let failedOver = false;
          if (prevFailed.length < 4 && apiJob.meta?.model && apiJob.meta?.input) {
            const retryOut = await delegateToHandler(thumbnailHandler, {
              method: 'POST',
              query: { action: 'createTask' },
              token: auth.internalToken,
              body: {
                model: apiJob.meta.model,
                resolution: apiJob.meta.resolution || '2K',
                input: apiJob.meta.input,
                excludeProviders: prevFailed
              }
            });
            if (retryOut.statusCode < 400 && retryOut.parsed?.success && retryOut.parsed?.taskId) {
              failedOver = true;
              failoverCount = prevFailed.length;
              const nextStatus = retryOut.parsed.state === 'success' ? 'COMPLETED' : 'PROCESSING';
              const nextImg = retryOut.parsed.resultUrl || null;
              await db.collection('api_jobs').updateOne(
                { _id: apiJob._id },
                {
                  $set: {
                    taskId: retryOut.parsed.taskId,
                    status: nextStatus,
                    imageUrl: nextImg,
                    creditCost: retryOut.parsed.creditCost ?? apiJob.creditCost,
                    'meta.failedProviders': prevFailed,
                    updatedAt: new Date().toISOString()
                  }
                }
              ).catch(() => {});
              apiJob.taskId = retryOut.parsed.taskId;
              apiJob.status = nextStatus;
              apiJob.imageUrl = nextImg;
              if (nextStatus === 'COMPLETED') {
                await deliverDeveloperWebhook(db, {
                  userId: apiJob.userId,
                  email: apiJob.userEmail,
                  eventName: 'job.completed',
                  payload: { jobId: apiJob.jobId, type: 'thumbnail', status: 'COMPLETED', imageUrl: nextImg, model: publicModel },
                  explicitWebhookUrl: apiJob.webhookUrl || null
                }).catch(() => {});
              }
            }
          }

          if (!failedOver) {
            const cleanReason = sanitizeVendorBrand(pollOut.parsed?.error || pollOut.parsed?.failReason || 'Render failed and credits were automatically refunded.');
            const transition = await db.collection('api_jobs').findOneAndUpdate(
              { _id: apiJob._id, status: { $nin: ['COMPLETED', 'FAILED', 'CANCELLED'] } },
              { $set: { status: 'FAILED', errorMessage: cleanReason, refunded: Boolean(pollOut.parsed?.refunded ?? true), 'meta.failedProviders': prevFailed, updatedAt: new Date().toISOString() } },
              { returnDocument: 'before' }
            );
            apiJob.status = 'FAILED';
            apiJob.errorMessage = cleanReason;
            apiJob.refunded = Boolean(pollOut.parsed?.refunded ?? true);
            if (transition) {
              await deliverDeveloperWebhook(db, {
                userId: apiJob.userId,
                email: apiJob.userEmail,
                eventName: 'job.failed',
                payload: { jobId: apiJob.jobId, type: 'thumbnail', status: 'FAILED', refunded: apiJob.refunded, errorMessage: cleanReason },
                explicitWebhookUrl: apiJob.webhookUrl || null
              }).catch(() => {});
            }
          }
        }
      }

      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          jobId: apiJob.jobId,
          type: apiJob.type,
          model: publicModel,
          status: apiJob.status,
          imageUrl: apiJob.imageUrl || null,
          errorMessage: apiJob.errorMessage ? sanitizeVendorBrand(apiJob.errorMessage) : null,
          refunded: Boolean(apiJob.refunded),
          failoverCount,
          creditCost: apiJob.creditCost ?? null
        }
      };
    }

    // Stock Studio polling (API or Web/Autopilot taskId)
    let directStockAuto = null;
    let directStockJob = null;
    if (!apiJob && lookupId && !lookupId.startsWith('thread-') && !lookupId.startsWith('job_')) {
      [directStockJob, directStockAuto] = await Promise.all([
        db.collection('stock_studio_jobs').findOne({ taskId: lookupId }).catch(() => null),
        db.collection('stock_studio_automations').findOne({
          $or: [{ lastTaskId: lookupId }, { 'completedTopics.taskId': lookupId }]
        }).catch(() => null)
      ]);
    }

    if ((apiJob?.type === 'stock_studio' && apiJob.taskId) || directStockJob || directStockAuto) {
      const targetTaskId = apiJob?.taskId || lookupId;
      const stockOwner = apiJob?.userId || directStockJob?.userId || directStockAuto?.userId;
      if (stockOwner && String(stockOwner) !== auth.userId && !isAdminRole) {
        return errResp(403, { error: 'FORBIDDEN', message: 'You do not have access to this job.' });
      }
      if (apiJob && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(apiJob.status)) {
        await delegateToHandler(stockStudioHandler, {
          method: 'GET',
          query: { action: 'status' },
          token: auth.internalToken
        }).catch(() => {});
      }
      const [autoDoc, stkJob] = directStockAuto || directStockJob
        ? [directStockAuto, directStockJob]
        : await Promise.all([
            db.collection('stock_studio_automations').findOne({ userId: apiJob.userId }),
            db.collection('stock_studio_jobs').findOne({ taskId: targetTaskId })
          ]);
      const matchedTopic = autoDoc?.completedTopics?.find(ct => ct.taskId === targetTaskId) || null;
      const resolvedStatusRaw = matchedTopic?.status || stkJob?.status || (autoDoc?.lastTaskId === targetTaskId ? autoDoc?.lastTaskStatus : null) || apiJob?.status;
      const normStatus = String(resolvedStatusRaw || '').toUpperCase();
      const isDone = normStatus === 'COMPLETED' || normStatus === 'COMPLETE';
      const isFail = normStatus === 'FAILED';
      const videoUrl = matchedTopic?.videoUrl || stkJob?.videoUrl || (autoDoc?.lastTaskId === targetTaskId ? autoDoc?.lastVideoUrl : null) || null;
      const youtubeUrl = matchedTopic?.youtubeUrl || stkJob?.youtubeUrl || (autoDoc?.lastTaskId === targetTaskId ? autoDoc?.lastYoutubeUrl : null) || null;

      if (apiJob && (isDone || isFail) && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(apiJob.status)) {
        const finalStatus = isDone ? 'COMPLETED' : 'FAILED';
        const transition = await db.collection('api_jobs').findOneAndUpdate(
          { _id: apiJob._id, status: { $nin: ['COMPLETED', 'FAILED', 'CANCELLED'] } },
          { $set: { status: finalStatus, videoUrl, youtubeUrl, updatedAt: new Date().toISOString() } },
          { returnDocument: 'before' }
        );
        if (transition) {
          await deliverDeveloperWebhook(db, {
            userId: apiJob.userId,
            email: apiJob.userEmail,
            eventName: isDone ? 'job.completed' : 'job.failed',
            payload: { jobId: apiJob.jobId, type: 'stock_studio', status: finalStatus, videoUrl, youtubeUrl },
            explicitWebhookUrl: apiJob.webhookUrl || null
          }).catch(() => {});
        }
      }

      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          jobId: apiJob?.jobId || targetTaskId,
          type: 'stock_studio',
          title: sanitizeVendorBrand(matchedTopic?.title || matchedTopic?.topic || stkJob?.title || stkJob?.topic || '') || null,
          status: isDone ? 'COMPLETED' : (isFail ? 'FAILED' : (resolvedStatusRaw || 'PROCESSING')),
          videoUrl,
          youtubeUrl,
          creditCost: matchedTopic?.creditCost ?? stkJob?.creditCost ?? apiJob?.creditCost ?? null
        }
      };
    }

    // Template & AI Director thread lookup across threadId OR videoId (zero internal approveUrl exposure!)
    const targetThreadId = apiJob?.threadId || lookupId;
    const [threadDoc, tplDoc] = await Promise.all([
      db.collection('threads').findOne({ $or: [{ threadId: targetThreadId }, { videoId: targetThreadId }] }),
      db.collection('template_generations').findOne({ $or: [{ threadId: targetThreadId }, { videoId: targetThreadId }] })
    ]);
    const ownerId = threadDoc?.userId || tplDoc?.userId || apiJob?.userId;
    const ownerEmail = String(threadDoc?.userEmail || tplDoc?.userEmail || apiJob?.userEmail || '').toLowerCase();
    if (!threadDoc && !tplDoc && !apiJob) {
      return errResp(404, { error: 'JOB_NOT_FOUND', message: 'No job or video found with that ID.' });
    }
    if (ownerId && String(ownerId) !== auth.userId && (!ownerEmail || ownerEmail !== auth.userEmail) && !isAdminRole) {
      return errResp(403, { error: 'FORBIDDEN', message: 'You do not have access to this job.' });
    }

    const threadStatus = normalizeUnifiedStatus(threadDoc?.status || tplDoc?.status || apiJob?.status || 'PROCESSING');
    const needsApproval = ['READY_FOR_APPROVAL', 'SCENES_READY_FOR_APPROVAL'].includes(threadStatus);
    const resolvedThreadId = threadDoc?.threadId || tplDoc?.threadId || targetThreadId;
    const scenes = sanitizeThreadScenes(threadDoc?.scenes || threadDoc?.story?.scenes);
    const rawStoryText = typeof threadDoc?.story === 'string'
      ? threadDoc.story
      : (threadDoc?.story?.script || threadDoc?.story?.summary || '');

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        jobId: apiJob?.jobId || resolvedThreadId,
        threadId: resolvedThreadId,
        type: apiJob?.type || (tplDoc || threadDoc?.templateId ? 'template' : 'video_director'),
        source: apiJob?.meta?.source || (tplDoc || threadDoc ? 'web' : 'api'),
        templateId: threadDoc?.templateId || tplDoc?.templateId || apiJob?.meta?.templateId || null,
        status: threadStatus,
        title: sanitizeVendorBrand(threadDoc?.title || tplDoc?.title || tplDoc?.templateTitle || '') || null,
        prompt: sanitizeVendorBrand(threadDoc?.prompt || tplDoc?.prompt || apiJob?.meta?.topic || '') || null,
        videoUrl: threadDoc?.videoUrl || tplDoc?.videoUrl || apiJob?.videoUrl || null,
        youtubeUrl: threadDoc?.youtubeUrl || tplDoc?.youtubeUrl || apiJob?.youtubeUrl || null,
        youtubeVideoId: threadDoc?.videoId || tplDoc?.videoId || null,
        channelId: threadDoc?.channelId || tplDoc?.channelId || null,
        channelTitle: sanitizeVendorBrand(threadDoc?.channelTitle || tplDoc?.channelTitle || '') || null,
        bytesUploaded: threadDoc?.bytesUploaded || null,
        youtubeDescription: threadDoc?.youtubeDescription ? sanitizeVendorBrand(threadDoc.youtubeDescription) : null,
        tags: Array.isArray(threadDoc?.tags) ? threadDoc.tags : null,
        ...(rawStoryText ? { story: sanitizeVendorBrand(rawStoryText) } : {}),
        ...(scenes.length > 0 ? { scenes } : {}),
        refunded: Boolean(tplDoc?.refunded || apiJob?.refunded),
        errorMessage: (threadDoc?.errorMessage || tplDoc?.errorMessage || apiJob?.errorMessage)
          ? sanitizeVendorBrand(threadDoc?.errorMessage || tplDoc?.errorMessage || apiJob?.errorMessage)
          : null,
        creditCost: tplDoc?.creditCost ?? apiJob?.creditCost ?? null,
        ...(needsApproval ? {
          stageActionRequired: true,
          nextEndpoint: '/api/v1/videos/approve',
          availableActions: threadStatus === 'SCENES_READY_FOR_APPROVAL'
            ? ['APPROVE_SCENES', 'REFINE_SCENES', 'CANCEL']
            : ['APPROVE', 'REFINE_STORY', 'CANCEL']
        } : {}),
        createdAt: toIsoSafe(threadDoc?.createdAt || tplDoc?.createdAt || apiJob?.createdAt),
        updatedAt: toIsoSafe(threadDoc?.updatedAt || tplDoc?.updatedAt || apiJob?.updatedAt)
      }
    };
  }

  // ── 21) GET /api/v1/webhooks/logs ────────────────────────────────────────
  if (method === 'GET' && route === '/webhooks/logs') {
    const logs = await db.collection('webhook_deliveries')
      .find({ userId: auth.userId })
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray()
      .catch(() => []);
    const s = auth.userDoc.settings || {};
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        webhooksEnabled: Boolean(auth.planMeta.api?.webhooksEnabled || auth.userDoc.unlimitedCredits),
        webhookUrl: s.webhookUrl || '',
        webhookEvents: Array.isArray(s.webhookEvents) ? s.webhookEvents : ['job.completed', 'job.failed'],
        logs: logs.map(l => ({
          id: String(l._id || ''),
          event: l.event || '',
          targetUrl: l.targetUrl || '',
          statusCode: l.statusCode ?? 0,
          ok: Boolean(l.ok),
          latencyMs: l.latencyMs ?? 0,
          testMode: Boolean(l.testMode),
          createdAt: l.createdAt || null
        }))
      }
    };
  }

  // ── 22) POST /api/v1/webhooks/test ───────────────────────────────────────
  if (method === 'POST' && route === '/webhooks/test') {
    const delivery = await deliverDeveloperWebhook(db, {
      userId: auth.userId,
      email: auth.userEmail,
      eventName: 'bangai.webhook.test',
      payload: {
        message: 'Live Bang AI Cloud Event Webhook verification ping',
        userId: auth.userId,
        timestamp: new Date().toISOString()
      },
      explicitWebhookUrl: body.webhookUrl || null,
      overrideSecret: body.webhookSecret || null,
      testMode: true
    });
    if (!delivery.ok) {
      return errResp(delivery.statusCode || 400, delivery, false);
    }
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: { success: true, ...delivery }
    };
  }

  // ── 23) GET / POST /api/v1/user-preferences (Global + Per-Template Prefs) ───
  if (route === '/user-preferences') {
    if (method === 'GET') {
      const us = auth.userDoc.settings || {};
      const mp = auth.userDoc.mcpPreferences || {};
      const tplQuery = String(query.templateId || '').trim();
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          preferences: mp,
          studioDefaults: {
            voiceId: us.voiceId || mp.defaultVoiceId || 'adam',
            elevenLabsVoiceId: us.elevenLabsVoiceId || '',
            voiceModel: resolveVoiceModel(us.voiceModel || mp.defaultVoiceModel, us.elevenLabsVoiceId || us.voiceId || mp.defaultVoiceId || 'adam', us.voiceProvider),
            enableAudioTags: parseAudioTagsFlag(us.enableAudioTags ?? mp.defaultEnableAudioTags, true),
            voiceSpeed: us.voiceSpeed ?? mp.defaultVoiceSpeed ?? 1.10,
            musicId: us.musicId || mp.defaultMusicId || 'none',
            musicTrackUrl: us.musicTrackUrl || mp.defaultMusicTrackUrl || '',
            musicVolume: us.musicVolume ?? mp.defaultMusicVolume ?? 0.08,
            subtitleSettings: us.subtitleSettings || mp.defaultSubtitleSettings || null,
            uploadMode: us.uploadMode || mp.defaultUploadMode || 'standard',
            privacyStatus: us.privacyStatus || mp.defaultPrivacyStatus || 'public',
            templateOverrides: us.templateOverrides || mp.templateOverrides || {}
          },
          ...(tplQuery ? {
            effectiveForTemplate: resolveTemplateExecutionSettings({
              userDoc: auth.userDoc,
              templateId: tplQuery
            })
          } : {})
        }
      };
    }
    if (method === 'POST') {
      const currentMcp = auth.userDoc.mcpPreferences || {};
      const currentSettings = sanitizeUserSettingsPayload(auth.userDoc.settings || {});
      const nextMcp = { ...currentMcp };
      let nextSettings = { ...currentSettings };
      const targetTemplateId = String(body.templateId || '').trim();
      const syncAllToGlobal = Boolean(body.syncAllToGlobal);
      const resetTemplateToGlobal = Boolean(body.resetTemplateToGlobal);

      if (targetTemplateId && !syncAllToGlobal) {
        const nextOverrides = { ...(nextSettings.templateOverrides || {}) };
        if (resetTemplateToGlobal) {
          delete nextOverrides[targetTemplateId];
        } else {
          const nextOvChannel = body.resetChannelToGlobal
            ? null
            : (body.selectedChannelId !== undefined || body.channelId !== undefined || body.defaultChannelId !== undefined
              ? String(body.selectedChannelId ?? body.channelId ?? body.defaultChannelId ?? '').trim()
              : undefined);
          const ovRawSubs = body.subtitleSettings || body.defaultSubtitleSettings || null;
          const ovStyleStr = String(body.subtitleStyle || body.defaultSubtitleStyle || '').trim();
          const ovPresetObj = ovStyleStr ? (SUBTITLE_STYLES.find(s => s.id === ovStyleStr) || null) : null;
          const ovMergedSubs = (ovRawSubs || ovStyleStr)
            ? sanitizeSubtitleSettingsObject({
                ...(ovPresetObj || (nextOverrides[targetTemplateId]?.subtitleSettings || nextSettings.subtitleSettings || {})),
                ...(ovPresetObj ? { ...ovPresetObj } : {}),
                ...(ovRawSubs || {}),
                ...(ovStyleStr ? { presetId: ovStyleStr } : {})
              })
            : null;
          const ovPatch = {
            ...(nextOverrides[targetTemplateId] || {}),
            ...(body.voiceId || body.defaultVoiceId ? { voiceId: String(body.voiceId || body.defaultVoiceId).trim() } : {}),
            ...(body.elevenLabsVoiceId !== undefined ? { elevenLabsVoiceId: String(body.elevenLabsVoiceId || '').trim() } : {}),
            ...(body.voiceModel || body.defaultVoiceModel ? { voiceModel: resolveVoiceModel(body.voiceModel || body.defaultVoiceModel, body.elevenLabsVoiceId || body.voiceId || nextOverrides[targetTemplateId]?.voiceId || nextSettings.voiceId) } : {}),
            ...(body.enableAudioTags !== undefined || body.defaultEnableAudioTags !== undefined ? { enableAudioTags: parseAudioTagsFlag(body.enableAudioTags ?? body.defaultEnableAudioTags, true) } : {}),
            ...(body.voiceSpeed !== undefined || body.defaultVoiceSpeed !== undefined ? { voiceSpeed: body.voiceSpeed ?? body.defaultVoiceSpeed } : {}),
            ...(ovMergedSubs ? { subtitleSettings: ovMergedSubs } : {}),
            ...(body.musicId || body.defaultMusicId ? { musicId: String(body.musicId || body.defaultMusicId).trim() } : {}),
            ...(body.musicTrackUrl !== undefined || body.defaultMusicTrackUrl !== undefined ? { musicTrackUrl: String(body.musicTrackUrl ?? body.defaultMusicTrackUrl ?? '').trim() } : {}),
            ...(body.musicVolume !== undefined || body.defaultMusicVolume !== undefined ? { musicVolume: body.musicVolume ?? body.defaultMusicVolume } : {}),
            ...(body.uploadMode || body.defaultUploadMode ? { uploadMode: body.uploadMode || body.defaultUploadMode } : {}),
            ...(body.privacyStatus || body.defaultPrivacyStatus ? { privacyStatus: body.privacyStatus || body.defaultPrivacyStatus } : {}),
            ...(nextOvChannel ? { selectedChannelId: nextOvChannel } : {}),
            ...(body.channelTitle !== undefined && nextOvChannel ? { channelTitle: String(body.channelTitle || '').trim() } : {})
          };
          if (nextOvChannel === null || nextOvChannel === '') {
            delete ovPatch.selectedChannelId;
            delete ovPatch.channelTitle;
          }
          const cleanOv = sanitizeTemplateOverride(ovPatch, nextSettings);
          if (cleanOv) nextOverrides[targetTemplateId] = cleanOv;
          else delete nextOverrides[targetTemplateId];
        }
        nextSettings = sanitizeUserSettingsPayload({ ...nextSettings, templateOverrides: nextOverrides, updatedAt: new Date().toISOString() });
        nextMcp.templateOverrides = nextSettings.templateOverrides;
      } else {
        for (const field of [
          'preferredLanguage', 'niche', 'defaultTemplateId', 'defaultVoiceId',
          'defaultVisualStyle', 'defaultAspectRatio', 'defaultThumbnailResolution',
          'defaultSubtitleStyle', 'defaultMusicId', 'defaultMusicTrackUrl',
          'defaultUploadMode', 'defaultPrivacyStatus', 'defaultChannelId', 'notes'
        ]) {
          if (body[field] !== undefined) nextMcp[field] = String(body[field] ?? '').trim().slice(0, 500);
        }
        if (body.defaultMusicVolume !== undefined && Number.isFinite(Number(body.defaultMusicVolume))) {
          nextMcp.defaultMusicVolume = Math.max(0, Math.min(0.6, Number(body.defaultMusicVolume)));
        }
        if (body.defaultVoiceSpeed !== undefined && Number.isFinite(Number(body.defaultVoiceSpeed)) && Number(body.defaultVoiceSpeed) > 0) {
          nextMcp.defaultVoiceSpeed = Math.max(0.5, Math.min(4.0, Number(Number(body.defaultVoiceSpeed).toFixed(2))));
        }
        if (body.defaultVoiceModel !== undefined || body.voiceModel !== undefined) {
          nextMcp.defaultVoiceModel = resolveVoiceModel(body.defaultVoiceModel ?? body.voiceModel, body.defaultVoiceId || body.voiceId || nextMcp.defaultVoiceId || nextSettings.voiceId || 'adam');
        }
        if (body.defaultEnableAudioTags !== undefined || body.enableAudioTags !== undefined) {
          nextMcp.defaultEnableAudioTags = parseAudioTagsFlag(body.defaultEnableAudioTags ?? body.enableAudioTags, true);
        }
        if (body.defaultSubtitleSettings && typeof body.defaultSubtitleSettings === 'object') {
          nextMcp.defaultSubtitleSettings = sanitizeSubtitleSettingsObject(body.defaultSubtitleSettings) || body.defaultSubtitleSettings;
        }

        const globalSubPresetObj = nextMcp.defaultSubtitleStyle
          ? (SUBTITLE_STYLES.find(s => s.id === String(nextMcp.defaultSubtitleStyle).trim()) || null)
          : null;
        const globalSubHasExplicitObj = Boolean(body.defaultSubtitleSettings && typeof body.defaultSubtitleSettings === 'object');
        const globalPatchSubs = (nextMcp.defaultSubtitleSettings || nextMcp.defaultSubtitleStyle)
          ? sanitizeSubtitleSettingsObject({
              ...(globalSubPresetObj && !globalSubHasExplicitObj ? globalSubPresetObj : (nextSettings.subtitleSettings || globalSubPresetObj || {})),
              ...(nextMcp.defaultSubtitleSettings || {}),
              ...(nextMcp.defaultSubtitleStyle ? { presetId: nextMcp.defaultSubtitleStyle } : {})
            })
          : null;

        const globalPatch = {
          ...(body.defaultVoiceId || body.voiceId ? { voiceId: String(body.defaultVoiceId || body.voiceId).trim() } : {}),
          ...(body.elevenLabsVoiceId !== undefined ? { elevenLabsVoiceId: String(body.elevenLabsVoiceId || '').trim() } : {}),
          ...(nextMcp.defaultVoiceModel ? { voiceModel: nextMcp.defaultVoiceModel } : {}),
          ...(nextMcp.defaultEnableAudioTags !== undefined ? { enableAudioTags: nextMcp.defaultEnableAudioTags } : {}),
          ...(nextMcp.defaultVoiceSpeed !== undefined ? { voiceSpeed: nextMcp.defaultVoiceSpeed } : {}),
          ...(body.preferredLanguage ? { language: String(body.preferredLanguage).trim() } : {}),
          ...(body.defaultVisualStyle ? { visualStyle: String(body.defaultVisualStyle).trim() } : {}),
          ...(nextMcp.defaultMusicId ? { musicId: nextMcp.defaultMusicId } : {}),
          ...(body.defaultMusicTrackUrl !== undefined ? { musicTrackUrl: String(body.defaultMusicTrackUrl || '').trim() } : {}),
          ...(nextMcp.defaultMusicVolume !== undefined ? { musicVolume: nextMcp.defaultMusicVolume } : {}),
          ...(nextMcp.defaultUploadMode ? { uploadMode: nextMcp.defaultUploadMode } : {}),
          ...(nextMcp.defaultPrivacyStatus ? { privacyStatus: nextMcp.defaultPrivacyStatus } : {}),
          ...(globalPatchSubs ? { subtitleSettings: globalPatchSubs } : {}),
          ...(syncAllToGlobal ? { templateOverrides: {} } : {}),
          updatedAt: new Date().toISOString()
        };
        nextSettings = sanitizeUserSettingsPayload(globalPatch, nextSettings);
        if (syncAllToGlobal) nextMcp.templateOverrides = {};
      }

      nextMcp.updatedAt = new Date().toISOString();
      await db.collection('users').updateOne(
        { _id: auth.userDoc._id },
        { $set: { mcpPreferences: nextMcp, settings: nextSettings, updatedAt: nextMcp.updatedAt } }
      );
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: {
          success: true,
          preferences: nextMcp,
          templateOverrides: nextSettings.templateOverrides || {},
          message: syncAllToGlobal
            ? 'Synced Global Studio preferences across all templates.'
            : (targetTemplateId
              ? (resetTemplateToGlobal
                ? `Reset template "${targetTemplateId}" back to Global Studio defaults.`
                : `Saved custom Studio settings for template "${targetTemplateId}" only.`)
              : 'Creator preferences saved across all connected AI agents.')
        }
      };
    }
  }

  return errResp(404, { error: 'ENDPOINT_NOT_FOUND', message: `Unsupported route ${method} ${route}` });
}

export const handler = async (event) => {
  const requestId = `req_${crypto.randomBytes(8).toString('hex')}`;
  const baseCors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key, Idempotency-Key, Mcp-Session-Id',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: baseCors, body: '' };
  }

  const origin = resolveOrigin(event);
  const route = resolveApiRoute(event);
  const query = event.queryStringParameters || {};
  const spec = matchRouteSpec(route, event.httpMethod);

  if (!spec) {
    return {
      statusCode: 404,
      headers: buildApiRateHeaders(baseCors, { requestId }),
      body: JSON.stringify(sanitizeErrorPayload({
        error: 'ENDPOINT_NOT_FOUND',
        message: `Unknown route '${route}'. See ${origin}/openapi.json or ${origin}/docs.`
      }, { requestId }))
    };
  }

  if (!spec.methods.includes(event.httpMethod)) {
    return {
      statusCode: 405,
      headers: buildApiRateHeaders(baseCors, { requestId }),
      body: JSON.stringify(sanitizeErrorPayload({
        error: 'METHOD_NOT_ALLOWED',
        message: `Method ${event.httpMethod} not allowed on ${route}. Allowed: ${spec.methods.join(', ')}`
      }, { requestId }))
    };
  }

  // ── PUBLIC DISCOVERY & DOCS ROUTES (NO AUTH REQUIRED) ────────────────────
  if (spec.isPublic) {
    if (route === '/health') {
      return {
        statusCode: 200,
        headers: buildApiRateHeaders(baseCors, { requestId }),
        body: JSON.stringify({
          success: true,
          service: 'Bang AI REST API Gateway',
          version: '1.1.0',
          status: 'operational',
          mcpSupported: true,
          endpoints: {
            docs: `${origin}/docs`,
            developerHub: `${origin}/#/api`,
            llms: `${origin}/llms.txt`,
            llmsFull: `${origin}/llms-full.txt`,
            openapi: `${origin}/openapi.json`,
            mcp: `${origin}/mcp`,
            oauthDiscovery: `${origin}/.well-known/oauth-protected-resource`
          },
          timestamp: new Date().toISOString()
        })
      };
    }

    if (route === '/llms.txt') {
      return {
        statusCode: 200,
        headers: { ...baseCors, 'Content-Type': 'text/markdown; charset=utf-8', 'X-Request-Id': requestId },
        body: generateLlmsTxt(origin, { mcpTools: MCP_TOOLS })
      };
    }

    if (route === '/llms-full.txt') {
      const snap = await getCatalogSnapshot();
      return {
        statusCode: 200,
        headers: { ...baseCors, 'Content-Type': 'text/markdown; charset=utf-8', 'X-Request-Id': requestId },
        body: generateDocsMarkdown(origin, 'all', { ...snap, mcpTools: MCP_TOOLS })
      };
    }

    if (route === '/openapi.json') {
      const snap = await getCatalogSnapshot();
      return {
        statusCode: 200,
        headers: { ...baseCors, 'X-Request-Id': requestId },
        body: JSON.stringify(generateOpenApiSpec(origin, snap), null, 2)
      };
    }

    if (route === '/docs.md') {
      const snap = await getCatalogSnapshot();
      return {
        statusCode: 200,
        headers: { ...baseCors, 'Content-Type': 'text/markdown; charset=utf-8', 'X-Request-Id': requestId },
        body: generateDocsMarkdown(origin, query.section || 'all', { ...snap, mcpTools: MCP_TOOLS })
      };
    }

    // Dynamic white-label audio preview proxy (GET /api/v1/voices/:voiceId/preview)
    if (spec.dynamic === 'voice_preview') {
      const db = await getDb().catch(() => null);
      const curated = await getVoicesListCached().catch(() => []);
      const full = loadFullVoicesCatalog();
      const targetKey = String(spec.voiceId || '').toLowerCase();
      const rawVoice =
        curated.find(v => String(v.voiceId || '').toLowerCase() === targetKey || String(v.slug || '').toLowerCase() === targetKey) ||
        full.find(v => String(v.voiceId || '').toLowerCase() === targetKey || String(v.slug || '').toLowerCase() === targetKey) ||
        null;

      if (db) {
        const resolved = await resolveVoiceSpecAsync(spec.voiceId).catch(() => null);
        const lookupIds = [...new Set([spec.voiceId, resolved?.resolvedId, rawVoice?.voiceId].filter(Boolean))];
        const cached = lookupIds.length
          ? await db.collection('voice_preview_cache').findOne(
              { voiceId: { $in: lookupIds }, audioBase64: { $type: 'string', $ne: '' } },
              { sort: { updatedAt: -1 } }
            ).catch(() => null)
          : null;
        if (cached?.audioBase64) {
          return {
            statusCode: 200,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Content-Type': cached.mimeType === 'audio/mpeg' ? 'audio/mpeg' : 'audio/mp4',
              'Cache-Control': 'public, max-age=3600'
            },
            body: cached.audioBase64,
            isBase64Encoded: true
          };
        }
      }

      const safePreview = rawVoice?.previewUrl || rawVoice?.preview_url || '';
      if (safePreview && /^https:\/\/(?:cdn\.json2video\.com|storage\.googleapis\.com\/eleven-public-prod)\//i.test(safePreview)) {
        try {
          const audioRes = await fetch(safePreview, { signal: AbortSignal.timeout(8000) });
          if (audioRes.ok) {
            const ct = String(audioRes.headers.get('content-type') || '').toLowerCase();
            const buf = Buffer.from(await audioRes.arrayBuffer());
            const head = buf.subarray(0, 64).toString('utf8').trimStart();
            if (buf.length > 512 && !ct.includes('xml') && !ct.includes('json') && !head.startsWith('<')) {
              const isMp4 = buf.subarray(4, 8).toString('ascii') === 'ftyp';
              return {
                statusCode: 200,
                headers: {
                  'Access-Control-Allow-Origin': '*',
                  'Content-Type': isMp4 ? 'audio/mp4' : (ct.startsWith('audio/') ? ct.split(';')[0] : 'audio/mpeg'),
                  'Cache-Control': 'public, max-age=3600'
                },
                body: buf.toString('base64'),
                isBase64Encoded: true
              };
            }
          }
        } catch {}
      }

      return {
        statusCode: 404,
        headers: buildApiRateHeaders(baseCors, { requestId }),
        body: JSON.stringify(sanitizeErrorPayload({
          error: 'PREVIEW_NOT_FOUND',
          message: `Static sample unavailable for "${spec.voiceId}". Call POST /api/v1/voices/preview with Authorization Bearer token to synthesize a live sample.`
        }, { requestId }))
      };
    }
  }

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        headers: buildApiRateHeaders(baseCors, { requestId }),
        body: JSON.stringify(sanitizeErrorPayload({ error: 'INVALID_JSON', message: 'Request body must be valid JSON.' }, { requestId }))
      };
    }
  }

  const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKeyHeader = event.headers?.['x-api-key'] || event.headers?.['X-API-Key'] || '';
  const rawToken = apiKeyHeader || bearer || String(query.apiKey || query.token || '').trim();

  // ── MCP STREAMABLE HTTP ROUTE (/api/v1/mcp or /mcp) ──────────────────────
  if (spec.isMcp) {
    const acceptHdr = String(event.headers?.accept || event.headers?.Accept || '').toLowerCase();
    const wwwAuth = `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="mcp:read mcp:tools"`;

    if (event.httpMethod === 'GET' && !rawToken) {
      if (query.discover === '1') {
        return handleMcpHttpRequest(event, { rateHeaders: buildApiRateHeaders(baseCors, { requestId }), origin });
      }
      if (acceptHdr.includes('text/html')) {
        return { statusCode: 302, headers: { Location: `${origin}/docs/mcp-overview`, 'Cache-Control': 'no-store' }, body: '' };
      }
      return {
        statusCode: 401,
        headers: { ...buildApiRateHeaders(baseCors, { requestId }), 'WWW-Authenticate': wwwAuth },
        body: JSON.stringify(sanitizeErrorPayload({
          error: 'UNAUTHORIZED',
          message: `Authenticate via OAuth 2.1 (${origin}/.well-known/oauth-protected-resource) or pass Bearer bg_live_... API key.`
        }, { requestId }))
      };
    }

    if (!rawToken) {
      return {
        statusCode: 401,
        headers: { ...buildApiRateHeaders(baseCors, { requestId }), 'WWW-Authenticate': wwwAuth },
        body: JSON.stringify(sanitizeErrorPayload({
          error: 'UNAUTHORIZED',
          message: `Authenticate via OAuth 2.1 (${origin}/.well-known/oauth-protected-resource) or pass Bearer bg_live_... API key.`
        }, { requestId }))
      };
    }

    try {
      const MCP_LIGHTWEIGHT_METHODS = new Set([
        'initialize',
        'notifications/initialized',
        'notifications/cancelled',
        'ping',
        'tools/list',
        'resources/list',
        'prompts/list'
      ]);
      const isLightweightProtocol = event.httpMethod === 'POST' && (
        Array.isArray(body)
          ? body.every(m => MCP_LIGHTWEIGHT_METHODS.has(m?.method))
          : MCP_LIGHTWEIGHT_METHODS.has(body?.method)
      );

      const db = await getDb().catch(() => null);
      if (!db && !isLightweightProtocol) {
        return { statusCode: 503, headers: buildApiRateHeaders(baseCors, { requestId }), body: JSON.stringify(sanitizeErrorPayload({ error: 'DATABASE_UNAVAILABLE' }, { requestId, retryable: true })) };
      }

      const auth = await verifyApiPrincipal(db, {
        rawToken,
        verifyJwtFn: verifyToken,
        requiredScope: 'read',
        consumeRateLimit: !isLightweightProtocol,
        allowFreeReadOnly: true,
        mcpMode: true,
        useFastProtocolCache: isLightweightProtocol
      });
      if (!auth.ok) {
        return {
          statusCode: auth.statusCode || 401,
          headers: {
            ...buildApiRateHeaders(baseCors, { requestId }),
            ...((auth.statusCode || 401) === 401 ? { 'WWW-Authenticate': wwwAuth } : {})
          },
          body: JSON.stringify(sanitizeErrorPayload(auth, { requestId }))
        };
      }
      const rateHeaders = buildApiRateHeaders(baseCors, { rpmLimit: auth.rpmLimit, remainingRpm: auth.remainingRpm, requestId });

      return handleMcpHttpRequest(event, {
        db,
        auth,
        origin,
        rateHeaders,
        getCatalogSnapshot: (opts) => getCatalogSnapshot(auth, opts),
        invokeRoute: async ({ method, route: subRoute, query: subQuery = {}, body: subBody = {} }) => {
          const subSpec = matchRouteSpec(subRoute, method);
          if (!subSpec) return { statusCode: 404, parsed: sanitizeErrorPayload({ error: 'ENDPOINT_NOT_FOUND' }, { requestId }) };
          // MCP mode imposes zero artificial API-scope barriers — only real subscription entitlements & Bang Credits apply inside each handler
          return executeAuthenticatedRoute({
            db,
            auth,
            method,
            route: subRoute,
            routeSpec: subSpec,
            query: subQuery,
            body: subBody,
            headers: { 'x-bangai-source': 'mcp' },
            origin,
            requestId,
            rateHeaders
          });
        }
      });
    } catch (err) {
      return {
        statusCode: 500,
        headers: buildApiRateHeaders(baseCors, { requestId }),
        body: JSON.stringify(sanitizeErrorPayload({ error: 'MCP_SERVER_ERROR', message: err.message }, { requestId }))
      };
    }
  }

  // ── AUTHENTICATED REST API ROUTES ────────────────────────────────────────
  try {
    const db = await getDb();
    if (!db) {
      return {
        statusCode: 503,
        headers: buildApiRateHeaders(baseCors, { requestId }),
        body: JSON.stringify(sanitizeErrorPayload({ error: 'DATABASE_UNAVAILABLE', message: 'Database temporarily unavailable.' }, { requestId, retryable: true }))
      };
    }

    const auth = await verifyApiPrincipal(db, {
      rawToken,
      verifyJwtFn: verifyToken,
      requiredScope: spec.requiredScope,
      consumeRateLimit: true,
      allowFreeReadOnly: spec.requiredScope === 'read'
    });

    if (!auth.ok) {
      return {
        statusCode: auth.statusCode || 401,
        headers: {
          ...buildApiRateHeaders(baseCors, { requestId }),
          ...(auth.retryAfterSeconds ? { 'Retry-After': String(auth.retryAfterSeconds) } : {})
        },
        body: JSON.stringify(sanitizeErrorPayload(auth, { requestId, retryable: auth.statusCode === 429 }))
      };
    }

    const rateHeaders = buildApiRateHeaders(baseCors, { rpmLimit: auth.rpmLimit, remainingRpm: auth.remainingRpm, requestId });
    const result = await executeAuthenticatedRoute({
      db,
      auth,
      method: event.httpMethod,
      route,
      routeSpec: spec,
      query,
      body,
      headers: event.headers || {},
      origin,
      requestId,
      rateHeaders
    });

    return {
      statusCode: result.statusCode || 200,
      headers: result.headers || rateHeaders,
      body: JSON.stringify(result.parsed)
    };
  } catch (err) {
    console.error('[api-v1.js] Unhandled error:', err);
    return {
      statusCode: 500,
      headers: buildApiRateHeaders(baseCors, { requestId }),
      body: JSON.stringify(sanitizeErrorPayload({ error: 'INTERNAL_API_ERROR', message: err.message }, { requestId, retryable: true }))
    };
  }
};

/**
 * In-process direct MCP executor used by Chat Mode & Edge Tool Bridge (zero HTTP loopback latency).
 */
export async function invokeMcpToolDirectly({
  db = null,
  auth = null,
  rawToken = '',
  origin = 'https://bangai.netlify.app',
  toolName,
  args = {}
} = {}) {
  const cleanName = String(toolName || '').trim();
  if (cleanName === 'bang_ai_chat') {
    return { found: true, ok: false, statusCode: 400, payload: { success: false, error: 'RECURSIVE_CHAT_DISALLOWED', message: 'Already inside Bang AI Chat.' } };
  }
  const requestId = `chatmcp_${crypto.randomBytes(6).toString('hex')}`;
  const resolvedDb = db || await getDb().catch(() => null);
  let resolvedAuth = auth;
  if (!resolvedAuth) {
    if (!resolvedDb || !rawToken) {
      return { found: false, ok: false, statusCode: 401, payload: { success: false, error: 'UNAUTHORIZED', message: 'Authentication required to execute platform actions.' } };
    }
    resolvedAuth = await verifyApiPrincipal(resolvedDb, {
      rawToken,
      verifyJwtFn: verifyToken,
      requiredScope: 'read',
      consumeRateLimit: false,
      allowFreeReadOnly: true,
      mcpMode: true
    });
    if (!resolvedAuth?.ok) {
      return { found: false, ok: false, statusCode: resolvedAuth?.statusCode || 401, payload: resolvedAuth || { success: false, error: 'UNAUTHORIZED' } };
    }
  }

  const rateHeaders = { 'Content-Type': 'application/json' };
  const invokeRoute = async ({ method, route: subRoute, query: subQuery = {}, body: subBody = {} }) => {
    const subSpec = matchRouteSpec(subRoute, method);
    if (!subSpec) {
      return { statusCode: 404, parsed: { success: false, error: 'ENDPOINT_NOT_FOUND', message: `Unsupported route ${method} ${subRoute}` } };
    }
    return executeAuthenticatedRoute({
      db: resolvedDb,
      auth: resolvedAuth,
      method,
      route: subRoute,
      routeSpec: subSpec,
      query: subQuery,
      body: subBody,
      headers: { 'x-bangai-source': 'chat_mcp' },
      origin,
      requestId,
      rateHeaders
    });
  };

  return executeMcpToolCall({
    toolName: cleanName,
    args,
    auth: resolvedAuth,
    origin,
    getCatalogSnapshot: (opts) => getCatalogSnapshot(resolvedAuth, opts),
    invokeRoute
  });
}

export function createMcpTurnInvoker({ db = null, rawToken = '', origin = 'https://bangai.netlify.app', auth = null } = {}) {
  let cachedAuthPromise = auth ? Promise.resolve(auth) : null;
  const getAuth = async () => {
    if (cachedAuthPromise) return cachedAuthPromise;
    const resolvedDb = db || await getDb().catch(() => null);
    if (!resolvedDb || !rawToken) return null;
    cachedAuthPromise = verifyApiPrincipal(resolvedDb, {
      rawToken,
      verifyJwtFn: verifyToken,
      requiredScope: 'read',
      consumeRateLimit: false,
      allowFreeReadOnly: true,
      mcpMode: true
    }).catch(() => null);
    return cachedAuthPromise;
  };

  return async (toolName, args = {}) => {
    const resolvedAuth = await getAuth();
    return invokeMcpToolDirectly({
      db,
      auth: resolvedAuth && resolvedAuth.ok ? resolvedAuth : null,
      rawToken,
      origin,
      toolName,
      args
    });
  };
}
