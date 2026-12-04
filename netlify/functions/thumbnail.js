// Netlify Serverless Function: thumbnail
// Path: /.netlify/functions/thumbnail
// Multi-Provider Vision & Thumbnail Generation Proxy with Universal Provider & Endpoint Engine
// Supports any custom provider (OpenAI-compatible, Kie-compatible, Fal queue, Replicate, custom HTTP)
// Key rotation, automatic multi-provider failover, and real-time MongoDB activity logging

import crypto from 'node:crypto';
import { getDb } from './db.js';
import { verifyToken, getFreshGoogleToken } from './google-oauth.js';
import {
  getBillingConfig,
  findUserByIdentity,
  assertUserActive,
  authorizeThumbnailGeneration,
  authorizeYoutubeThumbnailAttach,
  atomicReserveCredits,
  atomicRefundCredits,
  settleThumbnailJob,
  getPlanMeta,
  resolveUserPlanId,
  getUserCreditBuckets
} from './lib/billing-engine.js';
import { callXkiroChat, XKIRO_FAST_MODEL } from './lib/xkiro-client.js';

function hashApiKey(key) {
  return crypto.createHash('sha256').update(String(key || '')).digest('hex').slice(0, 12);
}

function pickKeyByHash(keys, keyHash) {
  if (!keyHash || !Array.isArray(keys)) return null;
  for (const item of keys) {
    const raw = typeof item === 'string' ? item.trim() : (item?.key || '');
    if (raw && hashApiKey(raw) === keyHash) return raw;
  }
  return null;
}

async function buildFreshUserBilling(db, cfg, userId, email) {
  if (!db) return null;
  const freshUserDoc = await findUserByIdentity(db, { userId, email });
  if (!freshUserDoc) return null;
  const planId = resolveUserPlanId(freshUserDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const buckets = getUserCreditBuckets(freshUserDoc);
  return {
    planId,
    plan: planMeta.name,
    credits: buckets.totalCredits,
    creditsRemaining: buckets.totalCredits,
    subscriptionCredits: buckets.subscriptionCredits,
    topupCredits: buckets.topupCredits
  };
}

async function authenticateThumbnailRequest(event, db, corsHeaders, body = {}) {
  const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearer || body.token || '';
  const verifiedUser = verifyToken(token);
  if (!verifiedUser) {
    return {
      ok: false,
      response: {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to use AI Thumbnail Studio.' })
      }
    };
  }
  const userId = String(verifiedUser.userId || verifiedUser.id || '');
  const userEmail = String(verifiedUser.email || '').toLowerCase();
  const userDoc = db ? await findUserByIdentity(db, { userId, email: userEmail }) : null;
  if (!userDoc) {
    return {
      ok: false,
      response: {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'USER_NOT_FOUND', message: 'Account not found. Please sign in again.' })
      }
    };
  }
  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) {
    return {
      ok: false,
      response: {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
      }
    };
  }
  return {
    ok: true,
    verifiedUser,
    userDoc,
    userId: userDoc.id || String(userDoc._id),
    userEmail: String(userDoc.email || userEmail).toLowerCase()
  };
}

async function recordAndBuildSyncResponse(db, corsHeaders, {
  providerUsed,
  model,
  resolvedModel,
  maskedKey,
  durationMs,
  imgUrl,
  promptSnippet,
  auth,
  authz,
  logType = 'GENERATION_SUCCESS'
}) {
  const syncTaskId = `sync:${providerUsed}:${Date.now()}:${crypto.randomBytes(3).toString('hex')}`;
  await logThumbnailActivity({
    type: logType,
    provider: providerUsed,
    model: resolvedModel,
    keyMasked: maskedKey,
    durationMs,
    resultUrl: imgUrl,
    ...(promptSnippet ? { promptSnippet } : {})
  });
  if (db) {
    await db.collection('thumbnail_jobs').insertOne({
      taskId: syncTaskId,
      userId: auth.userId,
      userEmail: auth.userEmail,
      creditTxRef: authz.referenceId,
      creditCost: authz.creditCost,
      charged: authz.charged,
      modelId: model,
      resolvedModel,
      providerUsed,
      resolution: authz.resolution,
      status: 'completed',
      settled: true,
      resultUrl: imgUrl,
      createdAt: new Date(),
      settledAt: new Date()
    }).catch(() => {});
  }
  return {
    statusCode: 200,
    headers: corsHeaders,
    body: JSON.stringify({
      success: true,
      taskId: syncTaskId,
      providerUsed,
      keyUsed: 'secure_vault',
      modelId: resolvedModel,
      state: 'success',
      resultUrl: imgUrl,
      creditCost: authz.creditCost,
      charged: authz.charged,
      billing: authz.billing || null
    })
  };
}

const KIE_BASE_API_URL = 'https://api.kie.ai/api/v1/jobs';
const CDN_UPLOAD_URL = 'https://kieai.redpandaai.co/api/file-base64-upload';

// Cached configurations and keys in memory
let cachedConfig = null;
let lastConfigFetchTime = 0;
let cachedKeyDoc = null;
let lastKeyFetchTime = 0;
const CACHE_TTL_MS = 5 * 1000; // Refresh from DB every 5 seconds

// Per-provider rotation index tracking
const providerKeyIndices = {
  'kie.ai': 0,
  'fal.ai': 0,
  'replicate': 0,
  'together': 0,
  'openai': 0
};

// Hardcoded fallback Kie.ai keys for offline/disconnected resilience
const FALLBACK_KIE_KEYS = [
  '05ac939d323c2500f085f9b9ba235e85',
  'e69cdf52c51effcfebfeb44e508c8e40',
  'bb19f8a8b94e785f7f8cf7955ed165a6',
  'a12309554b342ed9d3d5577d4079cae0',
  '2157c9fa712b2064b7a781139c8122d0'
];

// Complete built-in default provider definitions with exact endpoints
const DEFAULT_PROVIDER_CONFIGS = {
  'kie.ai': {
    id: 'kie.ai',
    name: 'Kie.ai Vision Engine',
    icon: '⚡',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.kie.ai/api/v1/jobs/createTask',
    generateMethod: 'POST',
    payloadFormat: 'kie',
    defaultModel: 'gpt-image/2.5-flare',
    responseTaskIdPath: 'data.taskId',
    pollUrlTemplate: 'https://api.kie.ai/api/v1/jobs/recordInfo?taskId={{taskId}}',
    pollStatusPath: 'data.state',
    pollSuccessValue: 'SUCCESS',
    pollResultUrlPath: 'data.resultUrl',
    balanceUrl: 'https://api.kie.ai/api/v1/chat/credit',
    balanceMethod: 'GET',
    balanceValuePath: 'data',
    balanceUnit: 'Credits'
  },
  'together': {
    id: 'together',
    name: 'Together AI',
    icon: '🧠',
    mode: 'sync',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.together.xyz/v1/images/generations',
    generateMethod: 'POST',
    payloadFormat: 'openai',
    defaultModel: 'black-forest-labs/FLUX.1-schnell-Free',
    responseImageUrlPath: 'data[0].url',
    balanceUrl: 'https://api.together.xyz/v1/models',
    balanceMethod: 'GET'
  },
  'openai': {
    id: 'openai',
    name: 'OpenAI / Custom Compatible',
    icon: '🌐',
    mode: 'sync',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.openai.com/v1/images/generations',
    generateMethod: 'POST',
    payloadFormat: 'openai',
    defaultModel: 'dall-e-3',
    responseImageUrlPath: 'data[0].url',
    balanceUrl: 'https://api.openai.com/v1/models',
    balanceMethod: 'GET'
  },
  'fal.ai': {
    id: 'fal.ai',
    name: 'Fal.ai Fast Vision',
    icon: '🚀',
    mode: 'async',
    authHeaderType: 'Key',
    generateUrl: 'https://queue.fal.run/{{model}}',
    generateMethod: 'POST',
    payloadFormat: 'fal',
    defaultModel: 'fal-ai/flux/schnell',
    responseTaskIdPath: 'request_id',
    pollUrlTemplate: 'https://queue.fal.run/{{model}}/requests/{{taskId}}/status',
    pollStatusPath: 'status',
    pollSuccessValue: 'COMPLETED',
    pollResultUrlPath: 'images[0].url',
    balanceUrl: 'https://rest.alpha.fal.ai/keys/current',
    balanceMethod: 'GET'
  },
  'replicate': {
    id: 'replicate',
    name: 'Replicate',
    icon: '🔄',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.replicate.com/v1/models/{{model}}/predictions',
    generateMethod: 'POST',
    payloadFormat: 'replicate',
    defaultModel: 'black-forest-labs/flux-schnell',
    responseTaskIdPath: 'id',
    pollUrlTemplate: 'https://api.replicate.com/v1/predictions/{{taskId}}',
    pollStatusPath: 'status',
    pollSuccessValue: 'succeeded',
    pollResultUrlPath: 'output[0]',
    balanceUrl: 'https://api.replicate.com/v1/account',
    balanceMethod: 'GET'
  }
};

// Log real-time activity events to MongoDB collection `thumbnail_logs`
async function logThumbnailActivity(entry) {
  try {
    const db = await getDb();
    if (!db) return;
    const logDoc = {
      ...entry,
      timestamp: new Date().toISOString()
    };
    await db.collection('thumbnail_logs').insertOne(logDoc);
    // Keep collection tidy (latest 300 logs)
    const count = await db.collection('thumbnail_logs').countDocuments();
    if (count > 350) {
      const oldest = await db.collection('thumbnail_logs').find().sort({ timestamp: 1 }).limit(count - 300).toArray();
      if (oldest.length > 0) {
        await db.collection('thumbnail_logs').deleteMany({ _id: { $in: oldest.map(o => o._id) } });
      }
    }
  } catch (err) {
    console.warn('[thumbnail.js] Activity log insert failed:', err.message);
  }
}

// Extract nested values from JSON response using dot and bracket notation (e.g. "data[0].url", "images[0].url")
function getValueByPath(obj, path) {
  if (!obj || !path) return undefined;
  const cleanPath = path.replace(/\[(\w+)\]/g, '.$1').replace(/^\./, '');
  const keys = cleanPath.split('.');
  let current = obj;
  for (const k of keys) {
    if (current == null) return undefined;
    current = current[k];
  }
  return current;
}

// Retrieve complete provider specification (combining custom configurations from DB and built-in defaults)
function getProviderDef(config, keyDoc, providerId) {
  if (config?.customProviders && config.customProviders[providerId]) {
    return {
      ...(DEFAULT_PROVIDER_CONFIGS[providerId] || DEFAULT_PROVIDER_CONFIGS['openai']),
      ...config.customProviders[providerId]
    };
  }
  if (keyDoc?.providers && keyDoc.providers[providerId]) {
    const kp = keyDoc.providers[providerId];
    if (kp.generateUrl || kp.baseUrl) {
      return {
        ...(DEFAULT_PROVIDER_CONFIGS[providerId] || DEFAULT_PROVIDER_CONFIGS['openai']),
        ...kp
      };
    }
  }
  return DEFAULT_PROVIDER_CONFIGS[providerId] || {
    id: providerId,
    name: providerId,
    icon: '🌐',
    mode: 'sync',
    authHeaderType: 'Bearer',
    generateUrl: `https://api.${providerId}.com/v1/images/generations`,
    generateMethod: 'POST',
    payloadFormat: 'openai',
    responseImageUrlPath: 'data[0].url'
  };
}

// Format authorization headers according to provider authentication type
function getAuthHeaders(providerDef, key) {
  const headers = {
    'Content-Type': 'application/json'
  };
  const authType = (providerDef.authHeaderType || 'Bearer').toLowerCase();
  if (authType === 'bearer') {
    headers['Authorization'] = `Bearer ${key}`;
  } else if (authType === 'key') {
    headers['Authorization'] = `Key ${key}`;
  } else if (authType === 'token') {
    headers['Authorization'] = `Token ${key}`;
  } else if (authType === 'x-api-key') {
    headers[providerDef.customHeaderName || 'x-api-key'] = key;
  } else if (authType === 'custom') {
    headers[providerDef.customHeaderName || 'Authorization'] = (providerDef.authPrefix || '') + key;
  } else {
    headers['Authorization'] = `Bearer ${key}`;
  }

  // Provider-specific required headers
  if (providerDef.id?.includes('topview') || providerDef.generateUrl?.includes('topview.ai')) {
    headers['Idempotency-Key'] = crypto.randomUUID();
  }

  return headers;
}

// Construct generation request payload based on provider format (OpenAI, Kie, Fal, Replicate, Wizzx, Topview, or Custom Template)
function buildRequestPayload(providerDef, { model, prompt, aspectRatio, resolution, width, height, numSteps, imageUrl }) {
  const format = providerDef.payloadFormat || 'openai';
  const provId = providerDef.id || '';
  const isWizzx = provId.includes('wizzx') || providerDef.generateUrl?.includes('wizzx.ai');
  const isTopview = provId.includes('topview') || providerDef.generateUrl?.includes('topview.ai');

  // Dedicated clean handling for Wizzx AI
  if (isWizzx) {
    const wizzxPayload = {
      prompt,
      aspect_ratio: aspectRatio || '16:9',
      resolution: resolution || '2K'
    };
    if (imageUrl) {
      wizzxPayload.image_urls = Array.isArray(imageUrl) ? imageUrl : [imageUrl];
    }
    return wizzxPayload;
  }

  // Dedicated clean handling for TopView AI
  if (isTopview) {
    const topviewPayload = {
      prompt,
      aspect_ratio: aspectRatio || '16:9'
    };
    if (imageUrl) {
      topviewPayload.images = Array.isArray(imageUrl) ? imageUrl : [imageUrl];
    }
    // Only ByteDance Seedream supports resolution; /edit and /text-to-image models reject resolution with 400!
    if (model && model.includes('seedream') && !model.includes('edit')) {
      topviewPayload.resolution = resolution || '2K';
    }
    return topviewPayload;
  }

  if (format === 'custom' && providerDef.customPayloadTemplate) {
    let tpl = providerDef.customPayloadTemplate;
    if (typeof tpl === 'object') {
      try {
        tpl = JSON.stringify(tpl);
      } catch {
        tpl = '';
      }
    }
    if (typeof tpl === 'string' && tpl.trim()) {
      // Normalize ${...} to {{...}}
      tpl = tpl
        .replace(/\$\{(?:prompt)\}/gi, '{{prompt}}')
        .replace(/\$\{(?:model|modelId)\}/gi, '{{model}}')
        .replace(/\$\{(?:aspect_ratio|aspectRatio|ratio)\}/gi, '{{aspect_ratio}}')
        .replace(/\$\{(?:resolution)\}/gi, '{{resolution}}')
        .replace(/\$\{(?:seed)\}/gi, '{{seed}}');

      tpl = tpl.replace(/\{\{prompt\}\}/g, JSON.stringify(prompt || '').slice(1, -1));
      tpl = tpl.replace(/\{\{model\}\}/g, model || '');
      tpl = tpl.replace(/\{\{aspectRatio\}\}/gi, aspectRatio || '16:9');
      tpl = tpl.replace(/\{\{aspect_ratio\}\}/gi, aspectRatio || '16:9');
      tpl = tpl.replace(/\{\{ratio\}\}/gi, aspectRatio || '16:9');
      tpl = tpl.replace(/\{\{resolution\}\}/gi, resolution || '2K');
      tpl = tpl.replace(/\{\{version\}\}/gi, 'flare');
      tpl = tpl.replace(/\{\{image_urls\}\}/gi, imageUrl ? JSON.stringify(Array.isArray(imageUrl) ? imageUrl : [imageUrl]) : '[]');
      tpl = tpl.replace(/\{\{images\}\}/gi, imageUrl ? JSON.stringify(Array.isArray(imageUrl) ? imageUrl : [imageUrl]) : '[]');
      tpl = tpl.replace(/\{\{imageUrl\}\}/gi, imageUrl || '');
      tpl = tpl.replace(/\{\{image_url\}\}/gi, imageUrl || '');
      tpl = tpl.replace(/\{\{width\}\}/g, String(width || 1024));
      tpl = tpl.replace(/\{\{height\}\}/g, String(height || 768));
      tpl = tpl.replace(/\{\{seed\}\}/g, String(Math.floor(Math.random() * 999999)));
      // Remove any leftover mustache tags
      tpl = tpl.replace(/"\{\{[^}]+\}\}"/g, 'null').replace(/\{\{[^}]+\}\}/g, '""');
      try {
        return JSON.parse(tpl);
      } catch (err) {
        console.warn('[thumbnail.js] Custom template parse failed, falling back:', err.message);
      }
    }
  }

  if (format === 'kie') {
    const kieInput = {
      prompt,
      aspect_ratio: aspectRatio || '16:9'
    };
    if (resolution) kieInput.resolution = resolution;
    if (imageUrl) {
      kieInput.image_urls = Array.isArray(imageUrl) ? imageUrl : [imageUrl];
    }
    return {
      model,
      input: kieInput
    };
  }

  if (format === 'fal') {
    let falSize = 'landscape_16_9';
    if (aspectRatio === '9:16') falSize = 'portrait_16_9';
    else if (aspectRatio === '1:1') falSize = 'square_hd';
    else if (aspectRatio === '4:3') falSize = 'landscape_4_3';

    const falPayload = {
      prompt,
      image_size: falSize,
      num_inference_steps: numSteps || 4
    };
    if (imageUrl) {
      falPayload.image_url = imageUrl;
      falPayload.image = imageUrl;
    }
    return falPayload;
  }

  if (format === 'replicate') {
    const repInput = {
      prompt,
      aspect_ratio: aspectRatio || '16:9'
    };
    if (imageUrl) {
      repInput.image = imageUrl;
      repInput.input_image = imageUrl;
    }
    return {
      input: repInput
    };
  }

  // Default: OpenAI / Together compatible
  let size = '1024x1024';
  if (aspectRatio === '9:16') size = '1024x1792';
  else if (aspectRatio === '16:9') size = '1792x1024';

  return {
    model: model || providerDef.defaultModel || 'dall-e-3',
    prompt,
    n: 1,
    size
  };
}

async function getThumbnailConfig(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && cachedConfig && (now - lastConfigFetchTime < CACHE_TTL_MS)) {
    return cachedConfig;
  }

  try {
    const db = await getDb();
    if (db) {
      const doc = await db.collection('system_config').findOne({ _id: 'thumbnail_configuration' });
      if (doc) {
        cachedConfig = doc;
        lastConfigFetchTime = now;
        return cachedConfig;
      }
    }
  } catch (err) {
    console.warn('[thumbnail.js] MongoDB thumbnail_configuration read failed:', err.message);
  }

  // Default configuration if DB empty
  cachedConfig = {
    activeProvider: 'kie.ai',
    providerRotationEnabled: true,
    fallbackChain: ['kie.ai', 'fal.ai', 'replicate', 'together', 'openai'],
    systemPrompt: '',
    systemPromptEnabled: false,
    negativePrompt: '--no watermark, no blur, no low resolution, no deformed faces',
    defaultAspectRatio: '16:9',
    defaultResolution: '2K',
    customProviders: DEFAULT_PROVIDER_CONFIGS
  };
  lastConfigFetchTime = now;
  return cachedConfig;
}

async function getKeyDoc(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && cachedKeyDoc && (now - lastKeyFetchTime < CACHE_TTL_MS)) {
    return cachedKeyDoc;
  }

  try {
    const db = await getDb();
    if (db) {
      const doc = await db.collection('api_keys').findOne({ _id: 'thumbnail_keys' });
      if (doc) {
        cachedKeyDoc = doc;
        lastKeyFetchTime = now;
        return cachedKeyDoc;
      }
    }
  } catch (err) {
    console.warn('[thumbnail.js] MongoDB thumbnail_keys read failed:', err.message);
  }

  // Fallback check Netlify Environment Variable
  const envKeys = process.env.THUMBNAIL_API_KEYS;
  const envPool = envKeys ? envKeys.split(',').map(k => k.trim()).filter(Boolean) : FALLBACK_KIE_KEYS;

  cachedKeyDoc = {
    _id: 'thumbnail_keys',
    pool: envPool,
    providers: {
      'kie.ai': { keys: envPool, enabled: true },
      'fal.ai': { keys: [], enabled: true },
      'replicate': { keys: [], enabled: true },
      'together': { keys: [], enabled: true },
      'openai': { keys: [], baseUrl: 'https://api.openai.com/v1', enabled: true }
    }
  };
  lastKeyFetchTime = now;
  return cachedKeyDoc;
}

function getProviderKeys(keyDoc, provider) {
  if (!keyDoc) return provider === 'kie.ai' ? FALLBACK_KIE_KEYS : [];

  const prov = keyDoc.providers?.[provider];
  if (prov && Array.isArray(prov.keys) && prov.keys.length > 0) {
    return prov.keys.filter(k => typeof k === 'string' ? k.trim() : k?.key);
  }

  if (provider === 'kie.ai') {
    if (Array.isArray(keyDoc.pool) && keyDoc.pool.length > 0) {
      return keyDoc.pool;
    }
    return FALLBACK_KIE_KEYS;
  }

  return [];
}

function getActiveKeyForProvider(keys, provider) {
  if (!keys || keys.length === 0) return null;
  const idx = (providerKeyIndices[provider] || 0) % keys.length;
  const k = keys[idx];
  return typeof k === 'string' ? k.trim() : (k?.key || '');
}

function rotateKeyForProvider(keys, provider) {
  if (keys && keys.length > 0) {
    providerKeyIndices[provider] = ((providerKeyIndices[provider] || 0) + 1) % keys.length;
    console.log(`[thumbnail.js] Rotated provider '${provider}' to key slot #${providerKeyIndices[provider] + 1}/${keys.length}`);
  }
}

// Cross-Provider Intelligent Failover Model Resolver:
// Maps a requested model from an exhausted provider to a matching native model on the fallback provider
function resolveFailoverModelForProvider(config, targetProvider, originalModelId, originalFoundModel) {
  const allModels = config.models || [];
  const provModels = allModels.filter(m => m.provider === targetProvider && m.enabled !== false);

  // 1. Explicit fallbackModelId
  if (originalFoundModel?.fallbackModelId) {
    const directMatch = provModels.find(m => m.id === originalFoundModel.fallbackModelId || m.providerModelId === originalFoundModel.fallbackModelId);
    if (directMatch) return directMatch.providerModelId || directMatch.id;
  }

  // 2. Family / Similarity Match (e.g. seedream, gpt, qwen, nano-banana, flux, wan, grok)
  const origName = (originalFoundModel?.name || originalModelId || '').toLowerCase();
  const origSlug = (originalFoundModel?.providerModelId || originalModelId || '').toLowerCase();
  const origType = originalFoundModel?.type || 'text-to-image';
  const families = ['seedream', 'gpt', 'qwen', 'nano-banana', 'banana', 'flux', 'wan', 'grok', 'imagen', 'dall-e'];

  for (const fam of families) {
    if (origName.includes(fam) || origSlug.includes(fam)) {
      // Priority 2A: Same family AND matching generation type (I2I -> I2I, T2I -> T2I)
      const familyAndTypeMatch = provModels.find(m => {
        const mName = (m.name || '').toLowerCase();
        const mId = (m.providerModelId || m.id || '').toLowerCase();
        return (mName.includes(fam) || mId.includes(fam)) && (m.type || 'text-to-image') === origType;
      });
      if (familyAndTypeMatch) {
        console.log(`[thumbnail.js] Intelligent Failover: Mapped '${originalModelId}' to similar family model '${familyAndTypeMatch.id}' (${familyAndTypeMatch.providerModelId}) [${origType}] on provider '${targetProvider}'`);
        return familyAndTypeMatch.providerModelId || familyAndTypeMatch.id;
      }

      // Priority 2B: Same family fallback
      const familyMatch = provModels.find(m => {
        const mName = (m.name || '').toLowerCase();
        const mId = (m.providerModelId || m.id || '').toLowerCase();
        return mName.includes(fam) || mId.includes(fam);
      });
      if (familyMatch) {
        console.log(`[thumbnail.js] Intelligent Failover: Mapped '${originalModelId}' to similar family model '${familyMatch.id}' (${familyMatch.providerModelId}) on provider '${targetProvider}'`);
        return familyMatch.providerModelId || familyMatch.id;
      }
    }
  }

  // 3. Match by Generation Type (text-to-image vs image-to-image)
  const sameTypeModel = provModels.find(m => (m.type || 'text-to-image') === origType);
  if (sameTypeModel) {
    console.log(`[thumbnail.js] Intelligent Failover: Mapped '${originalModelId}' to top ${origType} model '${sameTypeModel.id}' on provider '${targetProvider}'`);
    return sameTypeModel.providerModelId || sameTypeModel.id;
  }

  // 4. Provider's top model or defaultModel
  if (provModels.length > 0) {
    return provModels[0].providerModelId || provModels[0].id;
  }

  const provDef = config.customProviders?.[targetProvider] || DEFAULT_PROVIDER_CONFIGS[targetProvider];
  return provDef?.defaultModel || 'gpt-image-2.5';
}

export const handler = async (event, context) => {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: '' };
  }

  const action = event.queryStringParameters?.action || 'createTask';
  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      body = {};
    }
  }

  // ── ACTION 0: GET LIVE PUBLIC CONFIG (MODELS, PRESETS, ACTIVE PROVIDER) ──
  if (action === 'getConfig') {
    const forceFresh = Boolean(event.queryStringParameters?.t || event.queryStringParameters?.refresh);
    const config = await getThumbnailConfig(forceFresh);
    const db = await getDb().catch(() => null);
    const billingCfg = db ? await getBillingConfig(db).catch(() => null) : null;
    // Also resolve active provider name for frontend display
    const activeProvId = config.activeProvider || 'kie.ai';
    const builtInProviderNames = {
      'kie.ai': 'Kie.ai Vision Engine',
      'together': 'Together AI',
      'openai': 'OpenAI / Custom Compatible',
      'fal.ai': 'Fal.ai Fast Vision',
      'replicate': 'Replicate'
    };
    const customProvDef = config.customProviders?.[activeProvId];
    const activeProviderName = customProvDef?.name || builtInProviderNames[activeProvId] || activeProvId;
    const activeProviderIcon = customProvDef?.icon || (activeProvId === 'kie.ai' ? '⚡' : activeProvId === 'fal.ai' ? '🚀' : activeProvId === 'replicate' ? '🔄' : activeProvId === 'together' ? '🧠' : '🌐');

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        success: true,
        activeProvider: activeProvId,
        activeProviderName,
        activeProviderIcon,
        providerRotationEnabled: config.providerRotationEnabled ?? true,
        fallbackChain: config.fallbackChain || ['kie.ai', 'fal.ai', 'replicate', 'together', 'openai'],
        systemPrompt: config.systemPrompt || '',
        systemPromptEnabled: Boolean(config.systemPromptEnabled),
        negativePrompt: config.negativePrompt || '',
        defaultAspectRatio: config.defaultAspectRatio || '16:9',
        defaultResolution: config.defaultResolution || '2K',
        models: config.models || [],
        presets: config.presets || [],
        styles: config.styles || [],
        customProviders: config.customProviders || {},
        pricingConfig: {
          resolutionMultipliers: billingCfg?.features?.thumbnails?.resolutionMultipliers || { '1K': 1.0, '2K': 1.5, '4K': 2.25 },
          globalMultiplier: Number(billingCfg?.features?.thumbnails?.globalMultiplier ?? 1.0),
          globalPromoMultiplier: Number(billingCfg?.globalPromoMultiplier ?? 1.0),
          promptEnhancerCredits: Math.max(0, Number(billingCfg?.features?.thumbnails?.promptEnhancerCredits ?? 0)),
          youtubeAttachCredits: Math.max(0, Number(billingCfg?.features?.thumbnails?.youtubeAttachCredits ?? 2))
        }
      })
    };
  }

  // ── ACTION 1: CREATE THUMBNAIL TASK WITH MULTI-PROVIDER ROTATION & FAILOVER ──
  if (action === 'createTask') {
    const db = await getDb();
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const { model, input, provider: requestedProvider, resolution: topResolution } = body;
    if (!model || !input) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing model or input in request body' })
      };
    }

    const config = await getThumbnailConfig(true);
    const keyDoc = await getKeyDoc(true);

    // 1. System Prompt Conditioning:
    // By default no system prompt overrides unless explicitly enabled in admin panel
    let effectivePrompt = input.prompt || '';
    if (config.systemPromptEnabled && config.systemPrompt && config.systemPrompt.trim()) {
      const sp = config.systemPrompt.trim();
      effectivePrompt = `${sp}\n\n${effectivePrompt}`;
    }

    const effectiveImageUrl = input.imageUrl || input.image_url || input.image_urls?.[0] || input.images?.[0] || input.input_urls?.[0] || null;
    const effectiveInput = {
      ...input,
      prompt: effectivePrompt,
      imageUrl: effectiveImageUrl
    };

    // 2. Server-Side Pricing Authority, Tier Resolution Gating & Atomic Reservation
    const requestedModelObj = (config.models || []).find(m => m.id === model || m.providerModelId === model);
    const reqResolution = String(topResolution || input.resolution || config.defaultResolution || '2K').trim().toUpperCase();
    const isI2I = Boolean(
      effectiveImageUrl ||
      requestedModelObj?.type === 'image-to-image' ||
      String(model).includes('image-to-image') ||
      String(model).includes('image-edit')
    );
    const jobRefId = `thumb_${crypto.randomBytes(8).toString('hex')}`;
    const authz = await authorizeThumbnailGeneration(db, {
      userId: auth.userId,
      email: auth.userEmail,
      modelId: model,
      resolution: reqResolution,
      isI2I,
      thumbConfig: config,
      referenceId: jobRefId,
      source: 'thumbnail_studio',
      metadata: {
        provider: requestedProvider || requestedModelObj?.provider || config.activeProvider || 'kie.ai',
        aspectRatio: effectiveInput.aspect_ratio || '16:9'
      }
    });
    if (!authz.ok) {
      return {
        statusCode: authz.statusCode || 403,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: authz.error,
          message: authz.message,
          required: authz.required,
          available: authz.available,
          requiredPlan: authz.requiredPlan,
          maxResolution: authz.maxResolution
        })
      };
    }

    // 3. Resolve Provider Hierarchy & Failover Chain
    const modelExplicitProvider = requestedModelObj?.provider;
    const primaryProvider = requestedProvider || modelExplicitProvider || config.activeProvider || 'topview.ai';
    let providerChain = [primaryProvider];
    if (config.providerRotationEnabled) {
      const fallbackList = Array.isArray(config.fallbackChain) ? config.fallbackChain : ['topview.ai', 'wizzx.ai', 'kie.ai', 'fal.ai', 'replicate', 'together', 'openai'];
      for (const p of fallbackList) {
        if (!providerChain.includes(p)) {
          providerChain.push(p);
        }
      }
    }

    let lastError = null;
    try {

    // Loop through provider chain
    for (const currentProvider of providerChain) {
      const providerDef = getProviderDef(config, keyDoc, currentProvider);
      const keys = getProviderKeys(keyDoc, currentProvider);

      if (!keys || keys.length === 0) {
        await logThumbnailActivity({
          type: 'SKIP_PROVIDER_NO_KEYS',
          provider: currentProvider,
          model,
          promptSnippet: effectiveInput.prompt.slice(0, 80),
          message: `Provider '${currentProvider}' skipped: no active API keys found in vault.`
        });
        continue;
      }

      console.log(`[thumbnail.js] Attempting generation with provider '${currentProvider}' (${keys.length} keys in pool)...`);
      const maxKeyAttempts = keys.length;

      for (let attempt = 0; attempt < maxKeyAttempts; attempt++) {
        const key = getActiveKeyForProvider(keys, currentProvider);
        if (!key) break;
        const maskedKey = `${key.slice(0, 4)}...${key.slice(-4)}`;

        try {
          // Resolve provider-specific model slug & check for per-model endpoint override
          let resolvedModel = model;
          let modelEndpointOverride = null;
          let effectiveProviderDef = providerDef;

          if (requestedModelObj) {
            if (requestedModelObj.provider === currentProvider) {
              resolvedModel = requestedModelObj.providerModelId || requestedModelObj.id;
              if (requestedModelObj.endpointOverride?.enabled) {
                modelEndpointOverride = requestedModelObj.endpointOverride;
                console.log(`[thumbnail.js] Using per-model endpoint override for model '${model}'`);
              }
            } else {
              // Failover to secondary provider! Intelligently map to that provider's native matching model
              resolvedModel = resolveFailoverModelForProvider(config, currentProvider, model, requestedModelObj);
              console.log(`[thumbnail.js] Intelligent Failover: Provider '${currentProvider}' mapped model '${model}' -> '${resolvedModel}'`);
            }
          }
          if (!resolvedModel) {
            resolvedModel = model || providerDef.defaultModel || 'gpt-image-2.5';
          }

          // Topview AI model slug normalization
          if (currentProvider === 'topview.ai' || currentProvider === 'topview') {
            const isKnownTopviewSlug = (
              resolvedModel.startsWith('bytedance/seedream') ||
              resolvedModel.startsWith('black-forest-labs/') ||
              resolvedModel.startsWith('openai/') ||
              resolvedModel.startsWith('google/') ||
              resolvedModel.startsWith('kling/') ||
              resolvedModel.startsWith('midjourney/') ||
              resolvedModel.startsWith('minimax/') ||
              resolvedModel.startsWith('alibaba/')
            );
            if (!isKnownTopviewSlug) {
              if (resolvedModel.includes('5.5') || resolvedModel.includes('5-5')) resolvedModel = 'bytedance/seedream-v5.5';
              else if (resolvedModel.includes('4.5') || resolvedModel.includes('4-5')) resolvedModel = 'bytedance/seedream-v4.5';
              else if (resolvedModel.includes('4.0') || resolvedModel.includes('4-0') || resolvedModel.includes('4')) resolvedModel = 'bytedance/seedream-v4.0';
              else if (effectiveInput.imageUrl) resolvedModel = 'black-forest-labs/flux-kontext-pro/edit';
              else resolvedModel = 'bytedance/seedream-v5.0-pro';
            }
          }

          // Build generation URL:
          // 1. Per-model endpoint override wins
          // 2. Provider's generateUrl (with {{model}} interpolation)
          // 3. Provider's baseUrl + /images/generations fallback
          let targetUrl;
          let generateMethod = providerDef.generateMethod || 'POST';
          let overriddenPayloadDef = effectiveProviderDef;

          if (modelEndpointOverride) {
            targetUrl = modelEndpointOverride.generateUrl || providerDef.generateUrl || `${providerDef.baseUrl || 'https://api.openai.com/v1'}/images/generations`;
            if (modelEndpointOverride.generateMethod) generateMethod = modelEndpointOverride.generateMethod;
            // Build a merged providerDef for payload building
            overriddenPayloadDef = {
              ...providerDef,
              ...modelEndpointOverride,
              payloadFormat: modelEndpointOverride.payloadFormat || providerDef.payloadFormat,
              customPayloadTemplate: modelEndpointOverride.customPayloadTemplate || providerDef.customPayloadTemplate
            };
          } else {
            targetUrl = providerDef.generateUrl || `${providerDef.baseUrl || 'https://api.openai.com/v1'}/images/generations`;
          }

          // Support all standard model slug template variables: {{model}}, {{modelId}}, {modelId}, {model}
          // Preserve path slashes when interpolating model slug in URL path!
          const safeModelSlug = (resolvedModel || '').split('/').map(encodeURIComponent).join('/');
          targetUrl = targetUrl
            .replace(/\{\{model\}\}/g, safeModelSlug)
            .replace(/\{\{modelId\}\}/g, safeModelSlug)
            .replace(/\{modelId\}/g, safeModelSlug)
            .replace(/\{model\}/g, safeModelSlug);

          const payload = buildRequestPayload(overriddenPayloadDef, {
            model: resolvedModel,
            prompt: effectiveInput.prompt,
            aspectRatio: effectiveInput.aspect_ratio || '16:9',
            resolution: authz.resolution || effectiveInput.resolution || '2K',
            imageUrl: effectiveInput.imageUrl,
            width: effectiveInput.aspect_ratio === '9:16' ? 768 : 1024,
            height: effectiveInput.aspect_ratio === '9:16' ? 1024 : 768
          });

          const headers = getAuthHeaders(providerDef, key);
          const startTime = Date.now();

          await logThumbnailActivity({
            type: 'TASK_DISPATCH',
            provider: currentProvider,
            model: resolvedModel,
            keyMasked: maskedKey,
            targetUrl,
            promptSnippet: effectiveInput.prompt.slice(0, 80),
            aspectRatio: effectiveInput.aspect_ratio || '16:9',
            resolution: authz.resolution || effectiveInput.resolution || '2K'
          });

          const res = await fetch(targetUrl, {
            method: generateMethod,
            headers,
            body: JSON.stringify(payload)
          });

          // Check HTTP status for rate-limiting, authentication or credit errors: rotate key & retry!
          if (res.status === 401 || res.status === 402 || res.status === 429) {
            const errText = await res.text().catch(() => '');
            console.warn(`[thumbnail.js] Provider '${currentProvider}' returned HTTP ${res.status}, rotating key...`);
            await logThumbnailActivity({
              type: 'KEY_ROTATED_ON_ERROR',
              provider: currentProvider,
              keyMasked: maskedKey,
              httpStatus: res.status,
              error: errText.slice(0, 160)
            });
            rotateKeyForProvider(keys, currentProvider);
            continue;
          }

          const json = await res.json().catch(() => ({}));

          // Check Kie.ai specific code 402 or insufficient balance message
          if (json.code === 402 || (json.msg && /insufficient|balance|credit/i.test(json.msg))) {
            console.warn(`[thumbnail.js] Kie.ai key credit exhausted, rotating key...`);
            await logThumbnailActivity({
              type: 'KEY_CREDIT_EXHAUSTED',
              provider: currentProvider,
              keyMasked: maskedKey,
              error: json.msg || 'Insufficient balance'
            });
            rotateKeyForProvider(keys, currentProvider);
            continue;
          }

          if (!res.ok) {
            throw new Error(json.msg || json.error?.message || json.detail || `HTTP ${res.status}`);
          }

          const durationMs = Date.now() - startTime;

          // ── SYNC PROVIDER MODE (Returns direct image URL) ──
          if (providerDef.mode === 'sync') {
            const imgUrl = getValueByPath(json, providerDef.responseImageUrlPath || 'data[0].url') 
              || getValueByPath(json, 'output[0]') 
              || getValueByPath(json, 'images[0].url')
              || getValueByPath(json, 'url');

            if (!imgUrl) {
              throw new Error('Image URL not found at response path: ' + (providerDef.responseImageUrlPath || 'data[0].url'));
            }

            return recordAndBuildSyncResponse(db, corsHeaders, {
              providerUsed: currentProvider,
              model,
              resolvedModel,
              maskedKey,
              durationMs,
              imgUrl,
              promptSnippet: effectiveInput.prompt.slice(0, 80),
              auth,
              authz,
              logType: 'GENERATION_SUCCESS'
            });
          }

          // ── ASYNC PROVIDER MODE (Returns task ID for status polling) ──
          const taskId = (providerDef.responseTaskIdPath ? getValueByPath(json, providerDef.responseTaskIdPath) : null)
            || getValueByPath(json, 'data.task_id')
            || getValueByPath(json, 'data.taskId')
            || getValueByPath(json, 'task_id')
            || getValueByPath(json, 'taskId')
            || getValueByPath(json, 'id')
            || getValueByPath(json, 'data.id');

          if (!taskId) {
            // Fallback: check if direct image URL was returned anyway
            const directImgUrl = getValueByPath(json, providerDef.responseImageUrlPath || 'data[0].url') 
              || getValueByPath(json, 'output[0]') 
              || getValueByPath(json, 'images[0].url');
            if (directImgUrl) {
              return recordAndBuildSyncResponse(db, corsHeaders, {
                providerUsed: currentProvider,
                model,
                resolvedModel,
                maskedKey,
                durationMs,
                imgUrl: directImgUrl,
                auth,
                authz,
                logType: 'GENERATION_SUCCESS'
              });
            }
            const errDetail = json?.msg || json?.message || json?.error?.message || (typeof json?.error === 'string' ? json.error : null) || (json?.code && json.code !== 200 ? `Provider returned error code ${json.code}` : null);
            throw new Error(errDetail || ('Task ID not found in response path: ' + (providerDef.responseTaskIdPath || 'data.taskId')));
          }

          const fullTaskId = `${currentProvider}:${taskId}`;
          await logThumbnailActivity({
            type: 'TASK_CREATED_ASYNC',
            provider: currentProvider,
            model: resolvedModel,
            keyMasked: maskedKey,
            taskId: fullTaskId,
            durationMs
          });

          if (db) {
            await db.collection('thumbnail_jobs').insertOne({
              taskId: fullTaskId,
              userId: auth.userId,
              userEmail: auth.userEmail,
              creditTxRef: authz.referenceId || jobRefId,
              creditCost: authz.creditCost,
              charged: authz.charged,
              modelId: model,
              resolvedModel,
              providerUsed: currentProvider,
              keyHash: hashApiKey(key),
              resolution: authz.resolution,
              status: 'waiting',
              settled: false,
              createdAt: new Date()
            }).catch(() => {});
          }

          return {
            statusCode: 200,
            headers: corsHeaders,
            body: JSON.stringify({
              success: true,
              taskId: fullTaskId,
              providerUsed: currentProvider,
              keyUsed: 'secure_vault',
              modelId: resolvedModel,
              state: 'waiting',
              creditCost: authz.creditCost,
              charged: authz.charged,
              billing: authz.billing || null
            })
          };

        } catch (err) {
          lastError = err;
          console.warn(`[thumbnail.js] Provider '${currentProvider}' key attempt failed:`, err.message);
          await logThumbnailActivity({
            type: 'KEY_ATTEMPT_FAILED',
            provider: currentProvider,
            keyMasked: maskedKey,
            error: err.message
          });
          rotateKeyForProvider(keys, currentProvider);
        }
      }

      // All keys for currentProvider failed -> trigger Provider Failover
      console.warn(`[thumbnail.js] All keys for provider '${currentProvider}' exhausted. Initiating provider failover...`);
      await logThumbnailActivity({
        type: 'PROVIDER_FAILOVER',
        failedProvider: currentProvider,
        message: `All keys for provider '${currentProvider}' failed or exhausted. Failing over to next provider in priority chain.`
      });
    }

    // All providers exhausted -> automatically refund reserved Bang Credits
    const cfgForRefund = await getBillingConfig(db).catch(() => null);
    await atomicRefundCredits(db, {
      referenceId: authz.referenceId || jobRefId,
      userId: auth.userId,
      email: auth.userEmail,
      reason: `All thumbnail providers exhausted: ${lastError?.message || 'Unknown error'}`
    }).catch(() => {});
    const refundedBilling = await buildFreshUserBilling(db, cfgForRefund, auth.userId, auth.userEmail).catch(() => null);

    return {
      statusCode: 502,
      headers: corsHeaders,
      body: JSON.stringify({
        success: false,
        refunded: true,
        billing: refundedBilling,
        error: `All thumbnail generation providers and keys exhausted in failover chain: ${lastError?.message || 'Unknown error'}`
      })
    };
    } catch (unexpectedErr) {
      const cfgForRefund = await getBillingConfig(db).catch(() => null);
      await atomicRefundCredits(db, {
        referenceId: authz.referenceId || jobRefId,
        userId: auth.userId,
        email: auth.userEmail,
        reason: `Thumbnail dispatch error: ${unexpectedErr.message}`
      }).catch(() => {});
      const refundedBilling = await buildFreshUserBilling(db, cfgForRefund, auth.userId, auth.userEmail).catch(() => null);
      return {
        statusCode: 500,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          refunded: true,
          billing: refundedBilling,
          error: unexpectedErr.message
        })
      };
    }
  }

  // ── ACTION 2: POLL ASYNC TASK STATUS (UNIVERSAL FOR ANY PROVIDER) ──
  if (action === 'pollTask') {
    const db = await getDb();
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const rawTaskId = event.queryStringParameters?.taskId || body.taskId;
    if (!rawTaskId) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing taskId' })
      };
    }

    const jobDoc = db ? await db.collection('thumbnail_jobs').findOne({ taskId: String(rawTaskId) }).catch(() => null) : null;
    const isAdminUser = auth.verifiedUser?.role === 'admin' || auth.verifiedUser?.role === 'master_admin';
    if (jobDoc?.userId && jobDoc.userId !== auth.userId && !isAdminUser) {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'FORBIDDEN', message: 'You do not have permission to view this thumbnail job.' })
      };
    }

    // 1. Check for immediate sync tasks (fixed: resolves stored resultUrl for GET polling too)
    if (rawTaskId.startsWith('sync:') || rawTaskId.startsWith('tog:') || rawTaskId.startsWith('oai:')) {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          state: 'success',
          resultUrl: jobDoc?.resultUrl || body.resultUrl || null,
          creditCost: jobDoc?.creditCost ?? null
        })
      };
    }

    // 2. Parse provider from taskId: `${providerId}:${realTaskId}`
    const colonIdx = rawTaskId.indexOf(':');
    let providerId = 'kie.ai';
    let realTaskId = rawTaskId;

    if (colonIdx > 0) {
      providerId = rawTaskId.slice(0, colonIdx);
      realTaskId = rawTaskId.slice(colonIdx + 1);
    }

    const config = await getThumbnailConfig();
    const keyDoc = await getKeyDoc();
    const providerDef = getProviderDef(config, keyDoc, providerId);
    const keys = getProviderKeys(keyDoc, providerId);
    const key = (jobDoc?.keyHash && pickKeyByHash(keys, jobDoc.keyHash)) || getActiveKeyForProvider(keys, providerId);
    const resolvedModelSlug = body.modelId || jobDoc?.resolvedModel || providerDef.defaultModel || '';

    // 3. Construct Polling URL
    let pollUrl = providerDef.pollUrlTemplate || 'https://api.kie.ai/api/v1/jobs/recordInfo?taskId={{taskId}}';
    pollUrl = pollUrl
      .replace(/\{\{taskId\}\}/g, encodeURIComponent(realTaskId))
      .replace(/\{taskId\}/g, encodeURIComponent(realTaskId))
      .replace(/\{\{predictionId\}\}/g, encodeURIComponent(realTaskId))
      .replace(/\{predictionId\}/g, encodeURIComponent(realTaskId))
      .replace(/\{\{id\}\}/g, encodeURIComponent(realTaskId))
      .replace(/\{id\}/g, encodeURIComponent(realTaskId))
      .replace(/\{\{model\}\}/g, encodeURIComponent(resolvedModelSlug));

    const headers = getAuthHeaders(providerDef, key);

    try {
      const pollRes = await fetch(pollUrl, { headers });
      const pollJson = await pollRes.json().catch(() => ({}));

      // Extract status using configured path
      const statusVal = getValueByPath(pollJson, providerDef.pollStatusPath || 'data.state')
        || getValueByPath(pollJson, 'status')
        || getValueByPath(pollJson, 'state');

      const successTarget = providerDef.pollSuccessValue || 'SUCCESS';

      // Status Check: SUCCESS
      const isSuccess = String(statusVal).toUpperCase() === String(successTarget).toUpperCase() 
        || statusVal === 'success' || statusVal === 'succeeded'
        || statusVal === 'completed' || statusVal === 'COMPLETED'
        || statusVal === 'SUCCEEDED';

      if (isSuccess) {
        let resultUrl = getValueByPath(pollJson, providerDef.pollResultUrlPath || 'data.resultUrl')
          || getValueByPath(pollJson, 'data.outputs[0]')
          || getValueByPath(pollJson, 'data.output[0]')
          || getValueByPath(pollJson, 'outputs[0]')
          || getValueByPath(pollJson, 'output[0]')
          || getValueByPath(pollJson, 'data.result_urls[0]')
          || getValueByPath(pollJson, 'images[0].url')
          || getValueByPath(pollJson, 'data.url')
          || getValueByPath(pollJson, 'resultUrl');

        if (!resultUrl && Array.isArray(pollJson.data?.result_urls) && pollJson.data.result_urls.length > 0) {
          resultUrl = pollJson.data.result_urls[0];
        }
        if (Array.isArray(resultUrl)) {
          resultUrl = resultUrl[0];
        }

        // Kie.ai special fallback for stringified resultJson
        if (!resultUrl && pollJson.data?.resultJson) {
          try {
            const parsed = JSON.parse(pollJson.data.resultJson);
            resultUrl = parsed.resultUrls?.[0] || parsed.resultUrl || parsed.output?.[0] || parsed.images?.[0];
          } catch {
            resultUrl = pollJson.data.resultJson;
          }
        }

        // Fal.ai special fallback to request details endpoint
        if (!resultUrl && providerId === 'fal.ai') {
          const detailUrl = `https://queue.fal.run/${resolvedModelSlug || 'fal-ai/flux/schnell'}/requests/${realTaskId}`;
          const resDet = await fetch(detailUrl, { headers });
          const jsonDet = await resDet.json().catch(() => ({}));
          resultUrl = jsonDet.images?.[0]?.url;
        }

        await logThumbnailActivity({
          type: 'TASK_COMPLETED',
          provider: providerId,
          taskId: rawTaskId,
          resultUrl
        });

        await settleThumbnailJob(db, {
          taskId: rawTaskId,
          status: 'complete',
          resultUrl
        }).catch(() => {});

        return {
          statusCode: 200,
          headers: corsHeaders,
          body: JSON.stringify({
            success: true,
            state: 'success',
            resultUrl,
            taskData: pollJson
          })
        };
      }

      // Status Check: FAILED
      if (String(statusVal).toUpperCase() === 'FAILED' || String(statusVal).toUpperCase() === 'FAIL' || statusVal === 'failed') {
        const errMsg = pollJson.data?.error || pollJson.error?.message || pollJson.error || pollJson.msg || 'Generation task failed on provider';
        const settledFail = await settleThumbnailJob(db, {
          taskId: rawTaskId,
          status: 'failed',
          errorReason: errMsg
        }).catch(() => ({}));
        return {
          statusCode: 200,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            state: 'failed',
            error: errMsg,
            refunded: Boolean(settledFail?.refundedAmount),
            billing: settledFail?.billing || null
          })
        };
      }

      // Status Check: FAILURE
      if (String(statusVal).toLowerCase().includes('fail') || String(statusVal).toLowerCase().includes('error') || statusVal === 'canceled') {
        const failReason = pollJson.data?.failReason || pollJson.failReason || pollJson.error || 'Generation failed on provider';
        await logThumbnailActivity({
          type: 'TASK_FAILED',
          provider: providerId,
          taskId: rawTaskId,
          error: failReason
        });
        const settledFail = await settleThumbnailJob(db, {
          taskId: rawTaskId,
          status: 'failed',
          errorReason: failReason
        }).catch(() => ({}));
        return {
          statusCode: 200,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            state: 'fail',
            failReason,
            refunded: Boolean(settledFail?.refundedAmount),
            billing: settledFail?.billing || null
          })
        };
      }

      // Status Check: STILL PROCESSING
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          state: 'processing'
        })
      };

    } catch (err) {
      return {
        statusCode: 500,
        headers: corsHeaders,
        body: JSON.stringify({ error: err.message })
      };
    }
  }

  // ── ACTION 3: CDN UPLOAD (REFERENCE IMAGE) ─────────────────
  if (action === 'uploadImage') {
    const db = await getDb();
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const { base64Data, fileName = 'reference_image.png', uploadPath = 'images' } = body;
    if (!base64Data) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing base64Data' })
      };
    }

    const keyDoc = await getKeyDoc();
    const kieKeys = getProviderKeys(keyDoc, 'kie.ai');
    const key = getActiveKeyForProvider(kieKeys, 'kie.ai');

    try {
      const res = await fetch(CDN_UPLOAD_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`
        },
        body: JSON.stringify({ base64Data, fileName, uploadPath })
      });

      const json = await res.json();
      const downloadUrl = json?.data?.downloadUrl || json?.data?.url || json?.url;
      if (!res.ok || !downloadUrl) {
        return {
          statusCode: res.status || 500,
          headers: corsHeaders,
          body: JSON.stringify({ error: json.msg || 'CDN upload failed' })
        };
      }

      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, downloadUrl })
      };
    } catch (err) {
      return {
        statusCode: 500,
        headers: corsHeaders,
        body: JSON.stringify({ error: err.message })
      };
    }
  }

  // Shared xKiro Prompt Architect helper used by both enhancePrompt and generateFromVideo
  async function runThumbnailPromptArchitect({ db, auth, logType, systemPrompt, userInstruction, maxTokens = 280, timeoutMs = 8000, metadata = {} }) {
    const billingCfg = db ? await getBillingConfig(db).catch(() => null) : null;
    const configuredCredits = Math.max(0, Number(billingCfg?.features?.thumbnails?.promptEnhancerCredits ?? 0));
    const unlimited = Boolean(auth.userDoc?.unlimitedCredits);
    const refId = `thumb_arch_${crypto.randomBytes(8).toString('hex')}`;
    let creditReservation = null;

    if (db && configuredCredits > 0 && !unlimited) {
      creditReservation = await atomicReserveCredits(db, {
        userId: auth.userId,
        email: auth.userEmail,
        amount: configuredCredits,
        feature: 'thumbnail_prompt_enhance',
        referenceId: refId,
        source: 'thumbnail_studio',
        metadata
      });

      if (!creditReservation.ok) {
        return {
          ok: false,
          response: {
            statusCode: creditReservation.statusCode || 402,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: creditReservation.error || 'INSUFFICIENT_CREDITS',
              message: creditReservation.message || 'Not enough credits to run AI Prompt Architect.',
              required: creditReservation.required,
              available: creditReservation.available
            })
          }
        };
      }
    }

    const t0 = Date.now();
    try {
      const aiRes = await callXkiroChat({
        db,
        systemPrompt,
        messages: [{ role: 'user', content: userInstruction }],
        model: XKIRO_FAST_MODEL,
        maxTokens,
        temperature: 0.72,
        timeoutMs
      });

      let enhancedPrompt = String(aiRes.content || '')
        .replace(/^```(?:text|markdown|prompt)?\s*/i, '')
        .replace(/```$/i, '')
        .replace(/\*\*/g, '')
        .replace(/^(?:enhanced\s+)?(?:thumbnail\s+)?prompt\s*:?\s*/i, '')
        .trim();

      if (
        (enhancedPrompt.startsWith('"') && enhancedPrompt.endsWith('"')) ||
        (enhancedPrompt.startsWith("'") && enhancedPrompt.endsWith("'"))
      ) {
        enhancedPrompt = enhancedPrompt.slice(1, -1).trim();
      }

      if (!enhancedPrompt) {
        throw new Error('AI returned an empty thumbnail prompt.');
      }

      const durationMs = Date.now() - t0;
      await logThumbnailActivity({
        type: logType,
        provider: 'xkiro',
        model: aiRes.modelUsed,
        keyMasked: aiRes.keyMasked,
        durationMs,
        promptSnippet: enhancedPrompt.slice(0, 120)
      });

      const billing = db ? await buildFreshUserBilling(db, billingCfg, auth.userId, auth.userEmail) : null;

      return {
        ok: true,
        payload: {
          success: true,
          enhancedPrompt,
          thumbnailPrompt: enhancedPrompt,
          provider: 'xkiro',
          modelUsed: aiRes.modelUsed,
          keySlot: aiRes.keySlot,
          keySource: aiRes.keySource,
          durationMs,
          creditCost: creditReservation?.charged || 0,
          billing
        }
      };
    } catch (err) {
      if (db && creditReservation?.charged > 0) {
        await atomicRefundCredits(db, {
          userId: auth.userId,
          email: auth.userEmail,
          amount: creditReservation.charged,
          feature: 'thumbnail_prompt_enhance_refund',
          referenceId: `${refId}_refund`,
          source: 'thumbnail_studio',
          reason: err.message
        }).catch(() => {});
      }

      console.error(`[thumbnail.js] ${logType} failed:`, err.message);
      return {
        ok: false,
        response: {
          statusCode: 502,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'ENHANCE_FAILED',
            message: err.message || 'AI prompt generation failed. Please try again.'
          })
        }
      };
    }
  }

  // ── ACTION 4: AI PROMPT ENHANCE (xKiro API + Admin KeyVault Rotation) ──
  if (action === 'enhancePrompt') {
    const db = await getDb().catch(() => null);
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const rawPrompt = String(body.prompt || '').trim();
    const aspectRatio = String(body.aspectRatio || '16:9').trim();
    const generationMode = String(body.generationMode || 'all').trim();
    const styleId = String(body.styleId || 'viral-high-ctr').trim();
    const hasReferenceImage = Boolean(body.hasReferenceImage || generationMode === 'image-to-image');

    const thumbConfig = await getThumbnailConfig(false).catch(() => null);
    const formatHint = aspectRatio === '9:16'
      ? 'vertical 9:16 mobile YouTube Shorts thumbnail framing'
      : (aspectRatio === '1:1' ? '1:1 square high-impact cover framing' : `${aspectRatio} widescreen YouTube thumbnail framing`);

    const systemPrompt = [
      'You are Bang AI Thumbnail Architect, an elite YouTube High-CTR visual prompt engineer.',
      'Transform the user topic or rough draft into one cohesive, studio-grade image generation prompt optimized for high click-through rate.',
      'Rules:',
      '1. Match the input language strictly: write English prompts for English input; keep Hindi/Devanagari title text ONLY when the input itself is in Hindi or Hinglish (never invent Hindi words for English topics).',
      '2. Include shot framing, primary foreground subject expression/action, bold 2-4 word high-contrast hook typography, storytelling background depth, dramatic rim lighting, color separation, and crisp edge focus.',
      hasReferenceImage
        ? '3. Mode is Image-to-Image restyling: explicitly instruct the renderer to preserve the exact face, identity, and likeness of the person from the uploaded reference photo while transforming pose, lighting, background environment, and bold hook text.'
        : '3. Mode is Text-to-Image generation: describe expressive facial emotion, prop details, and sharp foreground-to-background separation.',
      '4. Plain text ONLY (single paragraph, 45 to 90 words, optionally ending with --no watermark, no blur). Never use markdown (** or *), bullet lists, quotation marks wrapping the whole response, or "Prompt:" labels.'
    ].join('\n');

    const adminDirection = (thumbConfig?.systemPromptEnabled && thumbConfig?.systemPrompt?.trim())
      ? `\nAdmin Visual Direction: ${thumbConfig.systemPrompt.trim()}`
      : '';

    const userInstruction = rawPrompt
      ? `Enhance this thumbnail prompt/topic for ${formatHint}${adminDirection}:\n\n${rawPrompt}`
      : (hasReferenceImage
          ? `Create an original ultra-high-CTR viral YouTube thumbnail prompt for ${formatHint} that transforms the uploaded reference person photo into a dramatic shock/mystery reveal scene${adminDirection}.`
          : `Create an original ultra-high-CTR viral YouTube thumbnail prompt for ${formatHint} featuring a dramatic mystery, tech, or challenge hook${adminDirection}.`);

    const res = await runThumbnailPromptArchitect({
      db,
      auth,
      logType: 'PROMPT_ENHANCED',
      systemPrompt,
      userInstruction,
      maxTokens: 280,
      timeoutMs: 7500,
      metadata: { styleId, aspectRatio, hasReferenceImage }
    });
    if (!res.ok) return res.response;
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify(res.payload) };
  }

  // ── ACTION 5: GENERATE THUMBNAIL PROMPT FROM FULL UPLOADED VIDEO ──
  if (action === 'generateFromVideo') {
    const db = await getDb().catch(() => null);
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const title = String(body.title || '').trim();
    const description = String(body.youtubeDescription || body.description || '').trim();
    const language = String(body.language || '').trim();
    const visualStyle = String(body.visualStyle || '').trim();
    const templateId = String(body.templateId || '').trim();
    const genre = String(body.genre || body.templateName || '').trim();
    const aspectRatio = String(body.aspectRatio || '16:9').trim();
    const scenes = Array.isArray(body.scenes) ? body.scenes.slice(0, 8) : [];

    if (!title && scenes.length === 0 && !description) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'MISSING_VIDEO_CONTEXT', message: 'Video title or script narration is required to craft a thumbnail prompt.' })
      };
    }

    const sceneDigest = scenes.map((s, idx) => {
      const act = s.act || `Scene ${s.sceneNumber || idx + 1}`;
      const vo = String(s.voiceoverText || '').trim();
      const vp = String(s.videoPrompt || '').trim();
      return `[${act}] Narration: ${vo}${vp ? ` | Visual: ${vp.slice(0, 180)}` : ''}`;
    }).join('\n');

    const fullTextForCheck = `${templateId} ${genre} ${title} ${description} ${sceneDigest}`.toLowerCase();
    const isSacredIslamic = /islamic|prophet|nabi|rasool|sahaba|hadith|quran|seerah|seerat|taif|ताइफ़|नबी|रसूल|पैग़ंबर|हज़रत|क़ुरआन|हदीस|इस्लाम|अल्लाह|luminous/.test(fullTextForCheck);

    const thumbConfig = await getThumbnailConfig(false).catch(() => null);
    const formatHint = aspectRatio === '9:16'
      ? 'vertical 9:16 mobile YouTube Shorts cover'
      : 'widescreen 16:9 YouTube high-CTR thumbnail';

    const systemPrompt = [
      'You are Bang AI Thumbnail Architect, an elite YouTube viral thumbnail director.',
      'Read the FULL uploaded video title, complete scene-by-scene narration, and summary carefully to design ONE unforgettable, scroll-stopping, high-CTR AI image generation prompt that captures the dramatic climax or emotional essence of this exact video.',
      'Rules:',
      '1. Synthesize the strongest concrete visual moment across the entire story (do NOT invent unrelated objects or generic clickbait tropes).',
      '2. Specify composition & camera angle, rich foreground subject vs storytelling background, expressive atmospheric lighting (dramatic rim light, god rays, high-contrast color separation), ultra-detailed photorealistic textures, and bold 2-4 word high-contrast hook typography suited to the video.',
      '3. Language rule: Describe visuals clearly in English for accurate image rendering. Keep any on-screen hook text crisp (2-4 words in Latin script or Hinglish/Roman-Hindi or clean English matching the story vibe unless Devanagari is minimal, because image generators render crisp short text best).',
      isSacredIslamic
        ? '4. CRITICAL SACRED RESPECT RULE: Because this story features a sacred Islamic prophet/figure, NEVER show or describe facial features of the Prophet or sacred figures. Depict sacred presence only via luminous radiant divine glow, reverent rear/distant silhouette in traditional desert robes misted in golden light, dramatic landscape architecture, and awe-inspiring atmosphere.'
        : '4. Focus on intense emotional storytelling and crisp single-frame visual clarity at small mobile thumbnail sizes.',
      '5. Output plain text ONLY (one rich 55-100 word prompt paragraph ending with "--no watermark, no blurry details, no cluttered text"). No markdown (** or *), no quotes, no bullet lists, and no labels.'
    ].join('\n');

    const adminDirection = (thumbConfig?.systemPromptEnabled && thumbConfig?.systemPrompt?.trim())
      ? `\nAdmin Visual Direction: ${thumbConfig.systemPrompt.trim()}`
      : '';

    const userInstruction = [
      `Target Format: ${formatHint}`,
      genre ? `Category / Template: ${genre}` : '',
      language ? `Language: ${language}` : '',
      visualStyle ? `Visual Style: ${visualStyle}` : '',
      title ? `Video Title: ${title}` : '',
      sceneDigest ? `\nFull Scene-by-Scene Narration & Visuals:\n${sceneDigest}` : '',
      description ? `\nVideo Summary / Description:\n${description.slice(0, 1200)}` : '',
      adminDirection,
      '\nCraft the single highest-CTR visual thumbnail prompt for this exact video:'
    ].filter(Boolean).join('\n');

    const res = await runThumbnailPromptArchitect({
      db,
      auth,
      logType: 'VIDEO_THUMBNAIL_PROMPT',
      systemPrompt,
      userInstruction,
      maxTokens: 320,
      timeoutMs: 9000,
      metadata: { title: title.slice(0, 80), templateId, aspectRatio, scenesCount: scenes.length }
    });
    if (!res.ok) return res.response;
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ...res.payload, aspectRatio }) };
  }

  // ── Helper: Extract YouTube video ID & SSRF guard for external thumbnail URLs ──
  function parseYoutubeVideoId(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^[A-Za-z0-9_-]{10,15}$/.test(s)) return s;
    const m = s.match(/(?:shorts\/|watch\?v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,15})/);
    return m ? m[1] : null;
  }

  function assertSafeHttpsImageUrl(rawUrl) {
    let parsed;
    try {
      parsed = new URL(String(rawUrl || '').trim());
    } catch {
      throw new Error('Invalid image URL format.');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('Only HTTPS image URLs are supported.');
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host) ||
      host === '[::1]' ||
      host === '0.0.0.0'
    ) {
      throw new Error('Disallowed image host.');
    }
    return parsed.toString();
  }

  // ── ACTION 6: LIST USER'S UPLOADED YOUTUBE VIDEOS FOR 1-CLICK THUMBNAIL ATTACH ──
  if (action === 'listUploadedVideos') {
    const db = await getDb().catch(() => null);
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const ownerClauses = [{ userId: auth.userId }];
    if (auth.userEmail) ownerClauses.push({ userEmail: auth.userEmail });

    const [threadDocs, genDocs] = db
      ? await Promise.all([
          db.collection('threads')
            .find({
              $and: [
                { $or: ownerClauses },
                { $or: [{ videoId: { $exists: true, $nin: [null, ''] } }, { youtubeUrl: { $regex: '^https?://', $options: 'i' } }] }
              ]
            })
            .sort({ updatedAt: -1, createdAt: -1 })
            .limit(40)
            .toArray()
            .catch(() => []),
          db.collection('template_generations')
            .find({
              $and: [
                { $or: ownerClauses },
                { $or: [{ videoId: { $exists: true, $nin: [null, ''] } }, { youtubeUrl: { $regex: '^https?://', $options: 'i' } }] }
              ]
            })
            .sort({ updatedAt: -1, createdAt: -1 })
            .limit(40)
            .toArray()
            .catch(() => [])
        ])
      : [[], []];

    const byVideoId = new Map();
    const ingestRow = (doc) => {
      const vid = parseYoutubeVideoId(doc?.videoId || doc?.story?.videoId || doc?.youtubeUrl || doc?.story?.youtubeUrl);
      if (!vid) return;
      const existing = byVideoId.get(vid);
      const createdAt = doc.updatedAt || doc.createdAt || null;
      const candidate = {
        videoId: vid,
        title: String(doc.title || doc.story?.title || doc.templateTitle || `YouTube Video (${vid})`).trim(),
        youtubeUrl: doc.youtubeUrl || doc.story?.youtubeUrl || `https://youtube.com/shorts/${vid}`,
        threadId: doc.threadId || existing?.threadId || null,
        channelId: doc.channelId || doc.story?.channelId || doc.story?.userYouTubeChannelId || existing?.channelId || null,
        channelTitle: doc.channelTitle || doc.story?.channelTitle || doc.story?.userYouTubeChannelTitle || existing?.channelTitle || null,
        templateName: doc.templateName || doc.templateTitle || existing?.templateName || null,
        customThumbnailUrl: doc.customThumbnailUrl || existing?.customThumbnailUrl || null,
        customThumbnailAttachedAt: doc.customThumbnailAttachedAt || existing?.customThumbnailAttachedAt || null,
        createdAt: existing?.createdAt || createdAt
      };
      if (!existing || (!existing.channelId && candidate.channelId)) {
        byVideoId.set(vid, candidate);
      }
    };

    threadDocs.forEach(ingestRow);
    genDocs.forEach(ingestRow);

    const safeChannels = (auth.userDoc?.youtubeChannels || []).map(ch => ({
      channelId: ch.channelId,
      channelTitle: ch.channelTitle || ch.title || 'YouTube Channel',
      isDefault: Boolean(ch.isDefault),
      needsReconnect: Boolean(ch.tokens?.needsReconnect || !ch.tokens?.refreshToken)
    }));

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        success: true,
        videos: Array.from(byVideoId.values()).slice(0, 25),
        channels: safeChannels
      })
    };
  }

  // ── ACTION 7: SAME-ORIGIN IMAGE PROXY FOR CLIENT-SIDE CANVAS JPEG <2MB PREP ──
  if (action === 'proxyImage') {
    const db = await getDb().catch(() => null);
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const rawUrl = event.queryStringParameters?.url || body.imageUrl || '';
    let safeUrl;
    try {
      safeUrl = assertSafeHttpsImageUrl(rawUrl);
    } catch (urlErr) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'INVALID_IMAGE_URL', message: urlErr.message })
      };
    }

    try {
      const imgRes = await fetch(safeUrl, { signal: AbortSignal.timeout(10000) });
      if (!imgRes.ok) {
        return {
          statusCode: 502,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'IMAGE_FETCH_FAILED', message: `Could not download image (${imgRes.status}).` })
        };
      }
      const ctype = String(imgRes.headers.get('content-type') || '').toLowerCase();
      if (!ctype.startsWith('image/')) {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'NOT_AN_IMAGE', message: 'Provided URL did not return an image.' })
        };
      }
      const arrBuf = await imgRes.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length > 5.2 * 1024 * 1024) {
        return {
          statusCode: 413,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'IMAGE_TOO_LARGE', message: 'Image exceeds proxy size limit (5.2 MB). Please try 1K/2K resolution.' })
        };
      }
      const cleanMime = ctype.split(';')[0].trim();
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          mimeType: cleanMime,
          dataUrl: `data:${cleanMime};base64,${buf.toString('base64')}`
        })
      };
    } catch (err) {
      return {
        statusCode: 502,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'PROXY_FAILED', message: err.message || 'Image proxy failed.' })
      };
    }
  }

  // ── ACTION 8: 1-CLICK ATTACH GENERATED THUMBNAIL TO UPLOADED YOUTUBE VIDEO (PAID FEATURE) ──
  if (action === 'attachToYoutubeVideo') {
    const db = await getDb().catch(() => null);
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const normalizedVideoId = parseYoutubeVideoId(body.videoId || body.youtubeUrl);
    if (!normalizedVideoId) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'INVALID_VIDEO_ID',
          message: 'Please select an uploaded Bang AI video or enter a valid YouTube video URL / ID.'
        })
      };
    }

    const MAX_YT_THUMB_BYTES = 2 * 1024 * 1024; // YouTube Data API v3 strict 2MB limit
    let imageBuffer = null;
    let mimeType = 'image/jpeg';

    if (body.jpegBase64 && typeof body.jpegBase64 === 'string') {
      const m = body.jpegBase64.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
      const rawB64 = m ? m[2] : body.jpegBase64;
      mimeType = m ? (m[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg') : 'image/jpeg';
      imageBuffer = Buffer.from(rawB64, 'base64');
    } else if (body.imageUrl) {
      let safeUrl;
      try {
        safeUrl = assertSafeHttpsImageUrl(body.imageUrl);
      } catch (urlErr) {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'INVALID_IMAGE_URL', message: urlErr.message })
        };
      }
      const imgRes = await fetch(safeUrl, { signal: AbortSignal.timeout(10000) }).catch(() => null);
      if (!imgRes || !imgRes.ok) {
        return {
          statusCode: 502,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'IMAGE_FETCH_FAILED', message: 'Failed to download generated thumbnail image for YouTube upload.' })
        };
      }
      const ct = String(imgRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (ct !== 'image/jpeg' && ct !== 'image/jpg' && ct !== 'image/png') {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'NEEDS_JPEG_CONVERSION',
            message: `Thumbnail image format (${ct || 'unknown'}) must be JPEG or PNG for YouTube. Please retry from Thumbnail Studio.`
          })
        };
      }
      mimeType = ct === 'image/png' ? 'image/png' : 'image/jpeg';
      imageBuffer = Buffer.from(await imgRes.arrayBuffer());
    } else {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'MISSING_IMAGE', message: 'Missing generated thumbnail image.' })
      };
    }

    if (!imageBuffer || imageBuffer.length < 100) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'EMPTY_IMAGE', message: 'Thumbnail image payload was empty or corrupted.' })
      };
    }

    if (imageBuffer.length > MAX_YT_THUMB_BYTES) {
      return {
        statusCode: 413,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'IMAGE_EXCEEDS_2MB',
          message: `Thumbnail image is ${(imageBuffer.length / (1024 * 1024)).toFixed(2)} MB, exceeding YouTube's 2 MB limit.`
        })
      };
    }

    const userChannels = auth.userDoc?.youtubeChannels || [];
    if (userChannels.length === 0) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'YOUTUBE_CHANNEL_NOT_CONNECTED',
          reconnectRequired: true,
          message: 'No YouTube channel is connected to your Bang AI account yet. Please connect your channel in Profile first.'
        })
      };
    }

    let requestedChannelId = String(body.channelId || '').trim();
    if (!requestedChannelId && db) {
      const linkedDoc = await db.collection('threads').findOne(
        body.threadId ? { threadId: String(body.threadId) } : { videoId: normalizedVideoId },
        { projection: { channelId: 1, 'story.userYouTubeChannelId': 1 } }
      ).catch(() => null);
      requestedChannelId = linkedDoc?.channelId || linkedDoc?.story?.userYouTubeChannelId || '';
    }

    let selectedChannel = (requestedChannelId && userChannels.find(c => c.channelId === requestedChannelId))
      || userChannels.find(c => c.isDefault)
      || userChannels[0];

    const attachRefId = `yt_thumb_${crypto.randomBytes(8).toString('hex')}`;
    const authz = await authorizeYoutubeThumbnailAttach(db, {
      userId: auth.userId,
      email: auth.userEmail,
      videoId: normalizedVideoId,
      channelId: selectedChannel?.channelId || '',
      referenceId: attachRefId
    });

    if (!authz.ok) {
      return {
        statusCode: authz.statusCode || 402,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: authz.error,
          feature: authz.feature,
          requiredPlan: authz.requiredPlan,
          required: authz.required,
          available: authz.available,
          message: authz.message
        })
      };
    }

    const refundOnAttachError = async (reason) => {
      if (db && authz.charged > 0) {
        await atomicRefundCredits(db, {
          userId: auth.userId,
          email: auth.userEmail,
          amount: authz.charged,
          feature: 'thumbnail_youtube_attach_refund',
          referenceId: `${authz.referenceId}_refund`,
          source: 'thumbnail_studio',
          reason
        }).catch(() => {});
      }
      const cfg = db ? await getBillingConfig(db).catch(() => null) : null;
      return db ? buildFreshUserBilling(db, cfg, auth.userId, auth.userEmail).catch(() => null) : null;
    };

    try {
      let ytAccessToken = selectedChannel?.tokens
        ? await getFreshGoogleToken(selectedChannel, 'youtubeChannels')
        : null;

      // If multiple channels exist and we weren't given an explicit channelId, resolve owner channel via videos.list
      if (ytAccessToken && userChannels.length > 1 && !requestedChannelId) {
        const metaRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${encodeURIComponent(normalizedVideoId)}`,
          { headers: { Authorization: `Bearer ${ytAccessToken}` }, signal: AbortSignal.timeout(4500) }
        ).catch(() => null);
        if (metaRes && metaRes.ok) {
          const metaJson = await metaRes.json().catch(() => null);
          const actualChId = metaJson?.items?.[0]?.snippet?.channelId;
          if (actualChId && actualChId !== selectedChannel.channelId) {
            const matchedOwner = userChannels.find(c => c.channelId === actualChId);
            if (matchedOwner?.tokens) {
              const ownerToken = await getFreshGoogleToken(matchedOwner, 'youtubeChannels');
              if (ownerToken) {
                selectedChannel = matchedOwner;
                ytAccessToken = ownerToken;
              }
            }
          }
        }
      }

      if (!ytAccessToken) {
        const freshBilling = await refundOnAttachError('YouTube OAuth token expired or missing');
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'YOUTUBE_RECONNECT_REQUIRED',
            reconnectRequired: true,
            refunded: authz.charged > 0,
            billing: freshBilling,
            message: `Google authorization for "${selectedChannel?.channelTitle || 'your YouTube channel'}" expired. Please reconnect your YouTube channel in Profile.`
          })
        };
      }

      const ytUploadRes = await fetch(
        `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(normalizedVideoId)}&uploadType=media`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ytAccessToken}`,
            'Content-Type': mimeType,
            'Content-Length': String(imageBuffer.length)
          },
          body: imageBuffer,
          signal: AbortSignal.timeout(15000)
        }
      );

      const ytPayload = await ytUploadRes.json().catch(() => ({}));
      if (!ytUploadRes.ok) {
        const reason = String(ytPayload?.error?.errors?.[0]?.reason || '').toLowerCase();
        const rawMsg = ytPayload?.error?.message || `YouTube returned status ${ytUploadRes.status}`;
        let friendlyMessage = `YouTube upload failed: ${rawMsg}`;
        let needsVerification = false;
        let reconnectRequired = false;

        if (ytUploadRes.status === 401 || reason === 'autherror') {
          reconnectRequired = true;
          friendlyMessage = 'Your YouTube authorization expired or needs custom-thumbnail permission. Please reconnect your YouTube channel in Profile.';
        } else if (ytUploadRes.status === 403 || reason === 'forbidden' || reason === 'youtubesignuprequired' || /custom thumbnail/i.test(rawMsg)) {
          needsVerification = true;
          friendlyMessage = 'YouTube requires Channel Phone Verification (YouTube Studio → Settings → Channel → Feature eligibility → Intermediate features) before custom thumbnails can be attached via API.';
        } else if (ytUploadRes.status === 404 || reason === 'videonotfound') {
          friendlyMessage = 'Video was not found under the connected YouTube channel. Please verify you selected the matching YouTube channel.';
        }

        const freshBilling = await refundOnAttachError(`YouTube API error (${ytUploadRes.status}): ${rawMsg}`);
        return {
          statusCode: ytUploadRes.status >= 400 && ytUploadRes.status < 500 ? ytUploadRes.status : 502,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'YOUTUBE_ATTACH_FAILED',
            reason: reason || null,
            needsVerification,
            reconnectRequired,
            refunded: authz.charged > 0,
            billing: freshBilling,
            message: `${friendlyMessage}${authz.charged > 0 ? ' Reserved credits were automatically refunded.' : ''}`
          })
        };
      }

      const now = new Date();
      if (db) {
        await Promise.all([
          db.collection('threads').updateMany(
            { videoId: normalizedVideoId },
            { $set: { customThumbnailUrl: body.imageUrl || null, customThumbnailAttachedAt: now } }
          ).catch(() => {}),
          db.collection('template_generations').updateMany(
            { videoId: normalizedVideoId },
            { $set: { customThumbnailUrl: body.imageUrl || null, customThumbnailAttachedAt: now } }
          ).catch(() => {}),
          db.collection('thumbnail_jobs').insertOne({
            taskId: authz.referenceId,
            userId: auth.userId,
            userEmail: auth.userEmail,
            creditTxRef: authz.referenceId,
            creditCost: authz.creditCost,
            charged: authz.charged,
            type: 'youtube_attach',
            videoId: normalizedVideoId,
            channelId: selectedChannel?.channelId || null,
            resultUrl: body.imageUrl || null,
            status: 'completed',
            settled: true,
            createdAt: now,
            settledAt: now
          }).catch(() => {})
        ]);
      }

      await logThumbnailActivity({
        type: 'YOUTUBE_THUMBNAIL_ATTACHED',
        provider: 'youtube',
        model: normalizedVideoId,
        durationMs: 0,
        resultUrl: body.imageUrl || `https://youtube.com/watch?v=${normalizedVideoId}`
      });

      const billingCfg = db ? await getBillingConfig(db).catch(() => null) : null;
      const freshBilling = db ? await buildFreshUserBilling(db, billingCfg, auth.userId, auth.userEmail).catch(() => authz.billing) : authz.billing;

      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          videoId: normalizedVideoId,
          youtubeUrl: body.youtubeUrl || `https://youtube.com/watch?v=${normalizedVideoId}`,
          channelId: selectedChannel?.channelId || null,
          channelTitle: selectedChannel?.channelTitle || selectedChannel?.title || null,
          thumbnails: ytPayload?.items?.[0] || ytPayload || null,
          creditCost: authz.creditCost,
          charged: authz.charged,
          billing: freshBilling,
          message: `Thumbnail attached to YouTube video (${normalizedVideoId})!`
        })
      };
    } catch (err) {
      const freshBilling = await refundOnAttachError(err.message || 'YouTube thumbnail attach exception');
      return {
        statusCode: 502,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'YOUTUBE_ATTACH_EXCEPTION',
          refunded: authz.charged > 0,
          billing: freshBilling,
          message: `${err.message || 'Failed to upload thumbnail to YouTube.'}${authz.charged > 0 ? ' Reserved credits were automatically refunded.' : ''}`
        })
      };
    }
  }

  return {
    statusCode: 400,
    headers: corsHeaders,
    body: JSON.stringify({ error: `Unknown action: ${action}` })
  };
};
