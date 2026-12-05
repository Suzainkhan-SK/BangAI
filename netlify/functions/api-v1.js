// Netlify Function: api-v1
// Public REST & MCP Entrypoint: /api/v1/* (plus /llms.txt, /openapi.json, /mcp via netlify.toml)
// Authenticates `bg_live_...` Developer API keys and session JWTs, enforces white-label Bang AI branding,
// supports Free Sandbox read/discovery + tiered creation scopes, sliding RPM limits, idempotency,
// transparent multi-engine vision failover, signed HMAC webhooks, and full Streamable HTTP MCP.

import crypto from 'node:crypto';
import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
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
import { MCP_TOOLS, handleMcpHttpRequest } from './lib/mcp-server.js';
import { handler as generateTemplateHandler } from './generate-template.js';
import { handler as generateStoryHandler } from './generate-story.js';
import { handler as approveStoryHandler } from './approve-story.js';
import { handler as uploadYoutubeHandler } from './upload-youtube.js';
import { handler as thumbnailHandler, getThumbnailConfig } from './thumbnail.js';
import { handler as stockStudioHandler } from './stock-studio-automation.js';
import { handler as chatHandler, BANG_AI_MODELS } from './chat.js';
import { handler as listVoicesHandler } from './list-voices.js';
import { handler as searchMusicHandler } from './search-music.js';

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
  '/models': { methods: ['GET'], requiredScope: 'read' },
  '/templates': { methods: ['GET'], requiredScope: 'read' },
  '/voices': { methods: ['GET'], requiredScope: 'read' },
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
  '/thumbnails/attach': { methods: ['POST'], requiredScope: 'thumbnails' },
  '/media/upload': { methods: ['POST'], requiredScope: ['templates', 'thumbnails', 'video_director', 'stock_studio'] },
  '/chat/completions': { methods: ['POST'], requiredScope: 'chat' },
  '/jobs': { methods: ['GET'], requiredScope: 'read' },
  '/webhooks/logs': { methods: ['GET'], requiredScope: 'read' },
  '/webhooks/test': { methods: ['POST'], requiredScope: 'read' }
};

function matchRouteSpec(route) {
  if (STATIC_ROUTES[route]) {
    return { ...STATIC_ROUTES[route], routeKey: route };
  }
  const voicePreviewMatch = route.match(/^\/voices\/([^/]+)\/preview$/);
  if (voicePreviewMatch) {
    return {
      methods: ['GET'],
      isPublic: true,
      dynamic: 'voice_preview',
      voiceId: decodeURIComponent(voicePreviewMatch[1])
    };
  }
  if (route.startsWith('/jobs/') || route.startsWith('/videos/')) {
    const idPart = decodeURIComponent(route.replace(/^\/(jobs|videos)\//, '')).trim();
    if (idPart && !idPart.includes('/')) {
      return {
        methods: route.startsWith('/jobs/') ? ['GET', 'DELETE'] : ['GET'],
        requiredScope: 'jobs',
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

function getSanitizedChatModels() {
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
      maxTokens: Number(meta.maxTokens || 3000)
    });
  }
  return list;
}

async function getCatalogSnapshot(auth = null) {
  const [thumbConfig, voicesOut] = await Promise.all([
    getThumbnailConfig(false).catch(() => ({ models: [], activeProvider: 'kovapi.com' })),
    delegateToHandler(listVoicesHandler, { method: 'GET' }).catch(() => ({ parsed: { voices: [] } }))
  ]);

  const billingCfg = auth?.cfg || {};
  const planMeta = auth?.planMeta || getPlanMeta(billingCfg, 'free');
  const userDoc = auth?.userDoc || { planId: 'free' };

  const templates = sanitizeTemplatesForApi(billingCfg, planMeta, userDoc, PLAN_ORDER);
  const { models: visionModels, internalToPublic } = buildPublicVisionCatalog(
    thumbConfig?.models || [],
    billingCfg,
    thumbConfig?.activeProvider || 'kovapi.com'
  );
  const chatModels = getSanitizedChatModels();
  const voices = sanitizeVoicesForApi(voicesOut?.parsed?.voices || []);

  return { thumbConfig, templates, visionModels, chatModels, voices, internalToPublic };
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
    const limit = Math.min(300, Math.max(1, Number(query.limit || 200)));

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
        ...(typeFilter !== 'vision' ? { totalChatModels: chatModels.length, chatModels } : {})
      }
    };
  }

  // ── 5) GET /api/v1/voices ────────────────────────────────────────────────
  if (method === 'GET' && route === '/voices') {
    const out = await delegateToHandler(listVoicesHandler, { method: 'GET' });
    let voices = sanitizeVoicesForApi(out.parsed?.voices || []);
    const g = String(query.gender || '').toLowerCase().trim();
    const a = String(query.accent || '').toLowerCase().trim();
    const q = String(query.q || query.query || '').toLowerCase().trim();
    if (g) voices = voices.filter(v => String(v.gender).toLowerCase() === g);
    if (a) voices = voices.filter(v => String(v.accent).toLowerCase().includes(a));
    if (q) voices = voices.filter(v => v.name.toLowerCase().includes(q) || v.description.toLowerCase().includes(q) || v.voiceId.toLowerCase().includes(q));
    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: { success: true, total: voices.length, voices }
    };
  }

  // ── 6) GET /api/v1/music ─────────────────────────────────────────────────
  if (method === 'GET' && route === '/music') {
    const out = await delegateToHandler(searchMusicHandler, {
      method: 'GET',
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
    const resolvedStoryMode = String(body.storyMode || (isIslamicTemplate ? 'random' : 'single')).trim();
    if (!topic && (!isIslamicTemplate || resolvedStoryMode === 'custom')) {
      return errResp(400, { error: 'MISSING_TOPIC', message: 'Field "topic" is required.' });
    }

    const out = await delegateToHandler(generateTemplateHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        templateId,
        showId: templateId === 'islamic-stories-60s' ? 'ISL-60-001' : (body.showId || undefined),
        topic,
        prompt: topic,
        customEpisodeTopic: String(body.customEpisodeTopic || topic).trim(),
        episodeMode: body.episodeMode || 'next',
        seasonTag: templateId === 'islamic-stories-60s' ? '' : (body.seasonTag || ''),
        seriesId: body.seriesId || null,
        characterMode: body.characterMode || (body.characterImageUrl ? 'upload' : 'random'),
        characterImageUrl: body.characterImageUrl || '',
        influencerGender: body.gender || body.influencerGender || 'auto',
        selectedChannelId: body.selectedChannelId || body.channelId || '',
        autoUploadToYouTube: Boolean(body.autoUploadToYouTube),
        youtubePrivacy: body.youtubePrivacy || 'public',
        privacyStatus: body.privacyStatus || body.youtubePrivacy || 'public',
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
        voiceSpeed: body.voiceSpeed,
        voiceVolume: body.voiceVolume,
        visualStyle: body.visualStyle || 'cinematic',
        subtitleStyle: body.subtitleStyle,
        subtitleSettings: body.subtitleSettings,
        musicId: body.musicId,
        musicTrackUrl: body.musicTrackUrl,
        musicVolume: body.musicVolume,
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
        voiceSpeed: body.voiceSpeed,
        musicId: body.musicId,
        musicTrackUrl: body.musicTrackUrl,
        subtitleSettings: body.subtitleSettings,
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

    const out = await delegateToHandler(stockStudioHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        action: 'run-now',
        transient: true,
        topic,
        creditMode: body.creditMode || 'bang_credits',
        settings: body.settings || undefined,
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
        styleId: body.styleId || 'viral-high-ctr',
        hasReferenceImage: Boolean(body.hasReferenceImage)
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

  // ── 18) POST /api/v1/chat/completions ────────────────────────────────────
  if (method === 'POST' && route === '/chat/completions') {
    const msgText = String(body.message || (Array.isArray(body.messages) ? body.messages[body.messages.length - 1]?.content : '') || '').trim();
    if (!msgText) {
      return errResp(400, { error: 'MISSING_MESSAGE', message: 'Field "message" or "messages" is required.' });
    }

    const out = await delegateToHandler(chatHandler, {
      method: 'POST',
      token: auth.internalToken,
      body: {
        mode: 'CHAT',
        message: msgText,
        messages: body.messages,
        model: body.model || 'bang-ai-auto',
        modelId: body.modelId || body.model || 'bang-ai-auto',
        threadId: body.threadId || `api_chat_${crypto.randomBytes(6).toString('hex')}`,
        turnId: body.turnId || `turn_${crypto.randomBytes(6).toString('hex')}`,
        source: 'api_v1'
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
        reply: out.parsed.message || out.parsed.reply || out.parsed.response || out.parsed.content || '',
        model: body.model || out.parsed.model || 'bang-ai-auto',
        billing: out.parsed.billing || null
      }
    };
  }

  // ── 19) GET /api/v1/jobs ─────────────────────────────────────────────────
  if (method === 'GET' && route === '/jobs') {
    const limit = Math.min(50, Math.max(1, Number(query.limit || 25)));
    const q = { userId: auth.userId };
    if (query.status) q.status = String(query.status).toUpperCase().trim();
    if (query.type) q.type = String(query.type).trim();

    const docs = await db.collection('api_jobs')
      .find(q)
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray()
      .catch(() => []);

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        total: docs.length,
        jobs: docs.map(d => sanitizePublicJobRecord(d))
      }
    };
  }

  // ── 20) GET & DELETE /api/v1/jobs/:jobId ─────────────────────────────────
  if (routeSpec?.dynamic === 'job_item') {
    const lookupId = routeSpec.jobId;
    const apiJob = await db.collection('api_jobs').findOne({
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

    // Polling route for Thumbnail Jobs with Transparent Multi-Engine Failover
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

    // Stock Studio polling
    if (apiJob?.type === 'stock_studio' && apiJob.taskId) {
      if (!['COMPLETED', 'FAILED', 'CANCELLED'].includes(apiJob.status)) {
        await delegateToHandler(stockStudioHandler, {
          method: 'GET',
          query: { action: 'status' },
          token: auth.internalToken
        }).catch(() => {});
      }
      const [autoDoc, stkJob] = await Promise.all([
        db.collection('stock_studio_automations').findOne({ userId: apiJob.userId }),
        db.collection('stock_studio_jobs').findOne({ taskId: apiJob.taskId })
      ]);
      const matchedTopic = autoDoc?.completedTopics?.find(ct => ct.taskId === apiJob.taskId) || null;
      const resolvedStatusRaw = matchedTopic?.status || stkJob?.status || (autoDoc?.lastTaskId === apiJob.taskId ? autoDoc?.lastTaskStatus : null) || apiJob.status;
      const normStatus = String(resolvedStatusRaw || '').toUpperCase();
      const isDone = normStatus === 'COMPLETED' || normStatus === 'COMPLETE';
      const isFail = normStatus === 'FAILED';
      const videoUrl = matchedTopic?.videoUrl || (autoDoc?.lastTaskId === apiJob.taskId ? autoDoc?.lastVideoUrl : null) || null;
      const youtubeUrl = matchedTopic?.youtubeUrl || (autoDoc?.lastTaskId === apiJob.taskId ? autoDoc?.lastYoutubeUrl : null) || null;

      if ((isDone || isFail) && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(apiJob.status)) {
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
          jobId: apiJob.jobId,
          type: 'stock_studio',
          status: isDone ? 'COMPLETED' : (isFail ? 'FAILED' : (resolvedStatusRaw || 'PROCESSING')),
          videoUrl,
          youtubeUrl,
          creditCost: apiJob.creditCost ?? null
        }
      };
    }

    // Template & AI Director thread lookup (zero internal approveUrl exposure!)
    const targetThreadId = apiJob?.threadId || lookupId;
    const [threadDoc, tplDoc] = await Promise.all([
      db.collection('threads').findOne({ threadId: targetThreadId }),
      db.collection('template_generations').findOne({ threadId: targetThreadId })
    ]);
    const ownerId = threadDoc?.userId || tplDoc?.userId || apiJob?.userId;
    if (!threadDoc && !tplDoc && !apiJob) {
      return errResp(404, { error: 'JOB_NOT_FOUND', message: 'No job found with that ID.' });
    }
    if (ownerId && String(ownerId) !== auth.userId && !isAdminRole) {
      return errResp(403, { error: 'FORBIDDEN', message: 'You do not have access to this job.' });
    }

    const threadStatus = threadDoc?.status || tplDoc?.status || apiJob?.status || 'PROCESSING';
    const needsApproval = ['READY_FOR_APPROVAL', 'SCENES_READY_FOR_APPROVAL'].includes(String(threadStatus).toUpperCase());

    return {
      statusCode: 200,
      headers: rateHeaders,
      parsed: {
        success: true,
        jobId: apiJob?.jobId || lookupId,
        threadId: targetThreadId,
        type: apiJob?.type || (tplDoc ? 'template' : 'video_director'),
        status: threadStatus,
        title: sanitizeVendorBrand(threadDoc?.title || tplDoc?.title || '') || null,
        videoUrl: threadDoc?.videoUrl || tplDoc?.videoUrl || null,
        youtubeUrl: threadDoc?.youtubeUrl || tplDoc?.youtubeUrl || null,
        refunded: Boolean(tplDoc?.refunded),
        errorMessage: (threadDoc?.errorMessage || tplDoc?.errorMessage) ? sanitizeVendorBrand(threadDoc?.errorMessage || tplDoc?.errorMessage) : null,
        creditCost: tplDoc?.creditCost ?? apiJob?.creditCost ?? null,
        ...(needsApproval ? {
          stageActionRequired: true,
          nextEndpoint: '/api/v1/videos/approve',
          availableActions: threadStatus === 'SCENES_READY_FOR_APPROVAL'
            ? ['APPROVE_SCENES', 'REFINE_SCENES', 'CANCEL']
            : ['APPROVE', 'REFINE_STORY', 'CANCEL']
        } : {}),
        updatedAt: threadDoc?.updatedAt || tplDoc?.updatedAt || apiJob?.updatedAt || null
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

  // ── 23) GET / POST /api/v1/user-preferences (Persistent Creator Prefs) ───
  if (route === '/user-preferences') {
    if (method === 'GET') {
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: { success: true, preferences: auth.userDoc.mcpPreferences || {} }
      };
    }
    if (method === 'POST') {
      const current = auth.userDoc.mcpPreferences || {};
      const next = { ...current };
      for (const field of [
        'preferredLanguage', 'niche', 'defaultTemplateId', 'defaultVoiceId',
        'defaultVisualStyle', 'defaultAspectRatio', 'defaultThumbnailResolution',
        'defaultChannelId', 'notes'
      ]) {
        if (body[field] !== undefined) next[field] = String(body[field] ?? '').trim().slice(0, 500);
      }
      next.updatedAt = new Date().toISOString();
      await db.collection('users').updateOne(
        { _id: auth.userDoc._id },
        { $set: { mcpPreferences: next } }
      );
      return {
        statusCode: 200,
        headers: rateHeaders,
        parsed: { success: true, preferences: next, message: 'Creator preferences saved across all connected AI agents.' }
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
  const spec = matchRouteSpec(route);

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

    // Dynamic white-label audio preview proxy (/api/v1/voices/:voiceId/preview)
    if (spec.dynamic === 'voice_preview') {
      const voicesOut = await delegateToHandler(listVoicesHandler, { method: 'GET' }).catch(() => null);
      const rawVoice = (voicesOut?.parsed?.voices || []).find(v => String(v.voice_id) === spec.voiceId);
      const safePreview = rawVoice?.preview_url;
      if (!safePreview || !/^https:\/\//i.test(safePreview)) {
        return {
          statusCode: 404,
          headers: buildApiRateHeaders(baseCors, { requestId }),
          body: JSON.stringify(sanitizeErrorPayload({ error: 'PREVIEW_NOT_FOUND', message: 'Voice preview audio not found.' }, { requestId }))
        };
      }
      try {
        const audioRes = await fetch(safePreview, { signal: AbortSignal.timeout(8000) });
        if (!audioRes.ok) throw new Error('Audio stream unavailable');
        const buf = Buffer.from(await audioRes.arrayBuffer());
        return {
          statusCode: 200,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Content-Type': audioRes.headers.get('content-type') || 'audio/mpeg',
            'Cache-Control': 'public, max-age=3600'
          },
          body: buf.toString('base64'),
          isBase64Encoded: true
        };
      } catch {
        return {
          statusCode: 502,
          headers: buildApiRateHeaders(baseCors, { requestId }),
          body: JSON.stringify(sanitizeErrorPayload({ error: 'AUDIO_UNAVAILABLE', message: 'Voice preview stream temporarily unavailable.' }, { requestId, retryable: true }))
        };
      }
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
      const db = await getDb();
      if (!db) {
        return { statusCode: 503, headers: buildApiRateHeaders(baseCors, { requestId }), body: JSON.stringify(sanitizeErrorPayload({ error: 'DATABASE_UNAVAILABLE' }, { requestId, retryable: true })) };
      }
      const auth = await verifyApiPrincipal(db, {
        rawToken,
        verifyJwtFn: verifyToken,
        requiredScope: 'read',
        consumeRateLimit: true,
        allowFreeReadOnly: true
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
        auth,
        origin,
        rateHeaders,
        getCatalogSnapshot: () => getCatalogSnapshot(auth),
        invokeRoute: async ({ method, route: subRoute, query: subQuery = {}, body: subBody = {} }) => {
          const subSpec = matchRouteSpec(subRoute);
          if (!subSpec) return { statusCode: 404, parsed: sanitizeErrorPayload({ error: 'ENDPOINT_NOT_FOUND' }, { requestId }) };
          const sc = authorizeApiScope({ planMeta: auth.planMeta, userDoc: auth.userDoc, keyDoc: auth.keyDoc, cfg: auth.cfg }, subSpec.requiredScope);
          if (!sc.ok) {
            return { statusCode: sc.statusCode || 403, parsed: sanitizeErrorPayload(sc, { requestId }) };
          }
          return executeAuthenticatedRoute({
            db,
            auth,
            method,
            route: subRoute,
            routeSpec: subSpec,
            query: subQuery,
            body: subBody,
            headers: {},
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
