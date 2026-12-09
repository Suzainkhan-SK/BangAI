// Netlify Serverless Function: thumbnail
// Path: /.netlify/functions/thumbnail
// Multi-Provider Vision & Thumbnail Generation Proxy with Universal Provider & Endpoint Engine
// Supports KovAPI, reAPI, Kie.ai, Topview AI, Wizzx AI, FastRouter, NanoBanana, Renderful, BeatAPI, EvoLink, WaveSpeed, Crun, You.bot, OpenAI & custom HTTP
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
import { executeChatTurnSync } from './lib/chat-orchestrator.js';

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

// Default failover hierarchy (KovAPI primary, followed by fast/reliable multi-provider pool)
export const PROVIDER_FALLBACK_ORDER = [
  'kovapi.com',
  'reapi.ai',
  'kie.ai',
  'topview.ai',
  'wizzx.ai',
  'fastrouter.ai',
  'nanobananaapi.ai',
  'renderful.ai',
  'beatapi.io',
  'evolink.ai',
  'wavespeed.ai',
  'crun.ai',
  'you.bot',
  'openai'
];

// Per-provider rotation index tracking
const providerKeyIndices = {
  'kovapi.com': 0,
  'reapi.ai': 0,
  'kie.ai': 0,
  'topview.ai': 0,
  'wizzx.ai': 0,
  'fastrouter.ai': 0,
  'nanobananaapi.ai': 0,
  'renderful.ai': 0,
  'beatapi.io': 0,
  'evolink.ai': 0,
  'wavespeed.ai': 0,
  'crun.ai': 0,
  'you.bot': 0,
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

// Complete built-in default provider definitions with exact verified endpoints
export const DEFAULT_PROVIDER_CONFIGS = {
  'kovapi.com': {
    id: 'kovapi.com',
    name: 'KovAPI Vision',
    icon: '💎',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://kovapi.com/v1/images/generations',
    generateMethod: 'POST',
    payloadFormat: 'kovapi',
    defaultModel: 'gpt-image-2.6-ext',
    responseTaskIdPath: 'id',
    pollUrlTemplate: 'https://kovapi.com/v1/images/jobs/{{taskId}}',
    pollStatusPath: 'status',
    pollSuccessValue: 'succeeded',
    pollResultUrlPath: 'data[0].url',
    balanceUrl: 'https://kovapi.com/v1/usage',
    balanceMethod: 'GET',
    balanceValuePath: 'balance.usd',
    balanceUnit: 'USD',
    modelsListUrl: 'https://kovapi.com/v1/models'
  },
  'reapi.ai': {
    id: 'reapi.ai',
    name: 'reAPI Studio',
    icon: '🔷',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.reapi.ai/v1/images/generations',
    generateMethod: 'POST',
    payloadFormat: 'reapi',
    defaultModel: 'z-image',
    responseTaskIdPath: 'id',
    pollUrlTemplate: 'https://api.reapi.ai/v1/tasks/{{taskId}}',
    pollStatusPath: 'status',
    pollSuccessValue: 'completed',
    pollResultUrlPath: 'output.image_urls[0]',
    balanceUrl: 'https://api.reapi.ai/v1/balance',
    balanceMethod: 'GET',
    balanceValuePath: 'balance',
    balanceUnit: 'Credits'
  },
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
  'topview.ai': {
    id: 'topview.ai',
    name: 'Topview AI',
    icon: '😍',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.topview.ai/v1/task/submit/{{model}}',
    generateMethod: 'POST',
    payloadFormat: 'topview',
    defaultModel: 'bytedance/seedream-v5.0-pro',
    responseTaskIdPath: 'data.task_id',
    pollUrlTemplate: 'https://api.topview.ai/v1/task/{{taskId}}',
    pollStatusPath: 'data.status',
    pollSuccessValue: 'succeeded',
    pollResultUrlPath: 'data.result_urls[0]',
    balanceUrl: 'https://api.topview.ai/v1/credits/balance',
    balanceMethod: 'GET',
    balanceValuePath: 'data.balance',
    balanceUnit: 'Credits'
  },
  'wizzx.ai': {
    id: 'wizzx.ai',
    name: 'Wizzx AI',
    icon: '✨',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.wizzx.ai/api/v1/task/submit/{{model}}',
    generateMethod: 'POST',
    payloadFormat: 'wizzx',
    defaultModel: 'gpt-image-2.5',
    responseTaskIdPath: 'data.task_id',
    pollUrlTemplate: 'https://api.wizzx.ai/api/v1/task/{{taskId}}',
    pollStatusPath: 'data.status',
    pollSuccessValue: 'succeeded',
    pollResultUrlPath: 'data.result_urls[0]',
    balanceUrl: 'https://api.wizzx.ai/api/v1/credits/balance',
    balanceMethod: 'GET',
    balanceValuePath: 'data.balance',
    balanceUnit: 'Credits',
    modelsListUrl: 'https://api.wizzx.ai/pricing'
  },
  'fastrouter.ai': {
    id: 'fastrouter.ai',
    name: 'FastRouter Vision',
    icon: '⚡',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.fastrouter.ai/api/v1/images/generations',
    generateMethod: 'POST',
    payloadFormat: 'fastrouter',
    defaultModel: 'google/gemini-2.5-flash-image',
    responseTaskIdPath: 'taskId',
    responseImageUrlPath: 'data[0].url',
    pollUrlTemplate: 'https://api.fastrouter.ai/api/v1/images/{{taskId}}?model={{model}}',
    pollStatusPath: 'status',
    pollSuccessValue: 'completed',
    pollResultUrlPath: 'data[0].url',
    balanceUrl: 'https://api.fastrouter.ai/api/v1/chat/completions',
    balanceMethod: 'POST',
    balanceUnit: 'Status',
    modelsListUrl: 'https://api.fastrouter.ai/api/v1/models'
  },
  'nanobananaapi.ai': {
    id: 'nanobananaapi.ai',
    name: 'NanoBanana API',
    icon: '🍌',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.nanobananaapi.ai/api/v1/nanobanana/generate-2',
    generateMethod: 'POST',
    payloadFormat: 'nanobanana',
    defaultModel: 'nano-banana-2',
    responseTaskIdPath: 'data.taskId',
    pollUrlTemplate: 'https://api.nanobananaapi.ai/api/v1/nanobanana/record-info?taskId={{taskId}}',
    pollStatusPath: 'data.successFlag',
    pollSuccessValue: '1',
    pollResultUrlPath: 'data.response.resultImageUrl',
    balanceUrl: 'https://api.nanobananaapi.ai/api/v1/common/credit',
    balanceMethod: 'GET',
    balanceValuePath: 'data',
    balanceUnit: 'Credits'
  },
  'renderful.ai': {
    id: 'renderful.ai',
    name: 'Renderful AI',
    icon: '🎨',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.renderful.ai/api/v1/generations',
    generateMethod: 'POST',
    payloadFormat: 'renderful',
    defaultModel: 'z-image',
    responseTaskIdPath: 'id',
    pollUrlTemplate: 'https://api.renderful.ai/api/v1/generations/{{taskId}}',
    pollStatusPath: 'status',
    pollSuccessValue: 'completed',
    pollResultUrlPath: 'outputs[0]',
    balanceUrl: 'https://api.renderful.ai/api/v1/account/balance',
    balanceMethod: 'GET',
    balanceValuePath: 'balance_available',
    balanceUnit: 'USD',
    modelsListUrl: 'https://api.renderful.ai/api/v1/models'
  },
  'beatapi.io': {
    id: 'beatapi.io',
    name: 'BeatAPI Vision',
    icon: '🎵',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.beatapi.io/v1/images/tasks',
    generateMethod: 'POST',
    payloadFormat: 'beatapi',
    defaultModel: 'nano-banana-2',
    responseTaskIdPath: 'data.id',
    pollUrlTemplate: 'https://api.beatapi.io/v1/tasks/{{taskId}}',
    pollStatusPath: 'data.status',
    pollSuccessValue: 'succeeded',
    pollResultUrlPath: 'data.output.media[0].url',
    balanceUrl: 'https://api.beatapi.io/v1/usage',
    balanceMethod: 'GET',
    balanceValuePath: 'data.credit_balance',
    balanceUnit: 'USD',
    modelsListUrl: 'https://api.beatapi.io/v1/models'
  },
  'evolink.ai': {
    id: 'evolink.ai',
    name: 'EvoLink AI',
    icon: '🧬',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.evolink.ai/v1/images/generations',
    generateMethod: 'POST',
    payloadFormat: 'evolink',
    defaultModel: 'gpt-image-2.5-flare',
    responseTaskIdPath: 'id',
    pollUrlTemplate: 'https://api.evolink.ai/v1/tasks/{{taskId}}',
    pollStatusPath: 'status',
    pollSuccessValue: 'completed',
    pollResultUrlPath: 'results[0]',
    balanceUrl: 'https://api.evolink.ai/v1/credits',
    balanceMethod: 'GET',
    balanceValuePath: 'data.user.remaining_credits',
    balanceUnit: 'Credits'
  },
  'wavespeed.ai': {
    id: 'wavespeed.ai',
    name: 'WaveSpeed AI',
    icon: '🌊',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://api.wavespeed.ai/api/v3/{{model}}',
    generateMethod: 'POST',
    payloadFormat: 'wavespeed',
    defaultModel: 'bytedance/seedream-v5.0-lite',
    responseTaskIdPath: 'data.id',
    pollUrlTemplate: 'https://api.wavespeed.ai/api/v3/predictions/{{taskId}}/result',
    pollStatusPath: 'data.status',
    pollSuccessValue: 'completed',
    pollResultUrlPath: 'data.outputs[0]',
    balanceUrl: 'https://api.wavespeed.ai/api/v3/balance',
    balanceMethod: 'GET',
    balanceValuePath: 'data.balance',
    balanceUnit: 'USD',
    modelsListUrl: 'https://api.wavespeed.ai/api/v3/models'
  },
  'crun.ai': {
    id: 'crun.ai',
    name: 'Crun AI',
    icon: '⚡',
    mode: 'async',
    authHeaderType: 'x-api-key',
    customHeaderName: 'x-api-key',
    generateUrl: 'https://api.crun.ai/api/v1/client/job/CreateTask',
    generateMethod: 'POST',
    payloadFormat: 'crun',
    defaultModel: 'google/nano-banana-2',
    responseTaskIdPath: 'data.task_id',
    pollUrlTemplate: 'https://api.crun.ai/api/v1/client/job/TaskInfo?task_id={{taskId}}',
    pollStatusPath: 'data.status',
    pollSuccessValue: 'success',
    pollResultUrlPath: 'data.result.media_urls[0]',
    balanceUrl: 'https://api.crun.ai/api/v1/client/account/balance',
    balanceMethod: 'GET',
    balanceValuePath: 'data.balance',
    balanceUnit: 'Credits'
  },
  'you.bot': {
    id: 'you.bot',
    name: 'You.bot Vision',
    icon: '🤖',
    mode: 'async',
    authHeaderType: 'Bearer',
    generateUrl: 'https://you.bot/api/v1/generate',
    generateMethod: 'POST',
    payloadFormat: 'youbot',
    defaultModel: 'nano-banana-2',
    responseTaskIdPath: 'taskId',
    pollUrlTemplate: 'https://you.bot/api/v1/task/{{taskId}}?model={{model}}',
    pollStatusPath: 'state',
    pollSuccessValue: 'success',
    pollResultUrlPath: 'resultUrls[0]',
    balanceUrl: 'https://you.bot/api/v1/credits',
    balanceMethod: 'GET',
    balanceValuePath: 'credits',
    balanceUnit: 'Credits'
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
    balanceMethod: 'GET',
    balanceUnit: 'Models'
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
export function getValueByPath(obj, path) {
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
export function getProviderDef(config, keyDoc, providerId) {
  const builtin = DEFAULT_PROVIDER_CONFIGS[providerId] || DEFAULT_PROVIDER_CONFIGS['openai'];
  if (config?.customProviders && config.customProviders[providerId]) {
    return {
      ...builtin,
      ...config.customProviders[providerId]
    };
  }
  if (keyDoc?.providers && keyDoc.providers[providerId]) {
    const kp = keyDoc.providers[providerId];
    if (kp.generateUrl || kp.baseUrl) {
      return {
        ...builtin,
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
export function getAuthHeaders(providerDef, key) {
  const headers = {
    'Content-Type': 'application/json'
  };
  const authType = (providerDef?.authHeaderType || 'Bearer').toLowerCase();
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
  if (providerDef?.id?.includes('topview') || providerDef?.generateUrl?.includes('topview.ai')) {
    headers['Idempotency-Key'] = crypto.randomUUID();
  }

  return headers;
}

// Normalize requested resolution against model-specific supportedResolutions (order-aware: avoids dropping 4K straight to 1K if 2K exists)
function pickAllowedResolution(requestedRes, supportedList, fallbackRes = '1K') {
  const ORDER = ['1K', '2K', '4K'];
  const norm = String(requestedRes || fallbackRes || '1K').trim().toUpperCase();
  if (!Array.isArray(supportedList) || supportedList.length === 0) return norm;
  const allowed = supportedList.map(r => String(r || '').trim().toUpperCase()).filter(Boolean);
  if (allowed.includes(norm)) return norm;
  const reqIdx = ORDER.indexOf(norm);
  if (reqIdx >= 0) {
    for (let i = reqIdx - 1; i >= 0; i--) {
      if (allowed.includes(ORDER[i])) return ORDER[i];
    }
    for (let i = reqIdx + 1; i < ORDER.length; i++) {
      if (allowed.includes(ORDER[i])) return ORDER[i];
    }
  }
  return allowed[0];
}

// Upload base64 output (e.g., FastRouter sync b64_json) to Kie CDN for persistent HTTPS preview URL
async function uploadBase64OutputToCdn(b64Data, keyDoc) {
  if (!b64Data || typeof b64Data !== 'string') return null;
  const cleanB64 = b64Data.startsWith('data:') ? b64Data : `data:image/jpeg;base64,${b64Data}`;
  const kieKeys = getProviderKeys(keyDoc, 'kie.ai');
  const kieKey = getActiveKeyForProvider(kieKeys, 'kie.ai');
  if (kieKey) {
    try {
      const upRes = await fetch(CDN_UPLOAD_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${kieKey}`
        },
        body: JSON.stringify({
          base64Data: cleanB64,
          uploadPath: 'thumbnails',
          fileName: `thumb_${Date.now()}.jpg`
        }),
        signal: AbortSignal.timeout(12000)
      });
      const upJson = await upRes.json().catch(() => ({}));
      const cdnUrl = upJson.data?.downloadUrl || upJson.data?.url || upJson.url;
      if (upRes.ok && cdnUrl) return cdnUrl;
    } catch {}
  }
  return cleanB64;
}

// Extract direct image URL or base64 result across any synchronous provider shape
export async function resolveImageOutputToUrl(json, providerDef, keyDoc) {
  let raw = (providerDef?.responseImageUrlPath ? getValueByPath(json, providerDef.responseImageUrlPath) : null)
    || getValueByPath(json, 'data[0].url')
    || getValueByPath(json, 'output.image_urls[0]')
    || getValueByPath(json, 'output[0]')
    || getValueByPath(json, 'outputs[0]')
    || getValueByPath(json, 'images[0].url')
    || getValueByPath(json, 'resultUrls[0]')
    || getValueByPath(json, 'url');

  if (Array.isArray(raw)) raw = raw[0];
  if (raw && typeof raw === 'string') return raw;

  const b64 = getValueByPath(json, 'data[0].b64_json') || getValueByPath(json, 'b64_json');
  if (b64 && typeof b64 === 'string') {
    return await uploadBase64OutputToCdn(b64, keyDoc);
  }
  return null;
}

// Extract async task ID across any async provider response format
export function extractTaskIdFromResponse(json, providerDef) {
  return (providerDef?.responseTaskIdPath ? getValueByPath(json, providerDef.responseTaskIdPath) : null)
    || getValueByPath(json, 'data.task_id')
    || getValueByPath(json, 'data.taskId')
    || getValueByPath(json, 'task_id')
    || getValueByPath(json, 'taskId')
    || getValueByPath(json, 'id')
    || getValueByPath(json, 'data.id');
}

// Universal async polling parser (supports nullish numeric flags like NanoBanana successFlag=0)
export async function extractAsyncPollResult(pollJson, providerDef, keyDoc) {
  const primaryPath = providerDef?.pollStatusPath || 'data.state';
  const primaryVal = getValueByPath(pollJson, primaryPath);
  const statusVal = primaryVal !== undefined && primaryVal !== null
    ? primaryVal
    : (
      getValueByPath(pollJson, 'data.status')
      ?? getValueByPath(pollJson, 'status')
      ?? getValueByPath(pollJson, 'state')
      ?? getValueByPath(pollJson, 'data.successFlag')
    );

  const successTarget = providerDef?.pollSuccessValue ?? 'SUCCESS';
  const normStatus = String(statusVal ?? '').toUpperCase();
  const normTarget = String(successTarget).toUpperCase();

  // NanoBanana numeric successFlag: 0 = running, 1 = success, 2 = create failed, 3 = generate failed
  const isNanoBananaPoll = primaryPath === 'data.successFlag' || pollJson?.data?.successFlag !== undefined;
  const isSuccess = isNanoBananaPoll
    ? Number(statusVal) === 1
    : (normStatus === normTarget || ['SUCCESS', 'SUCCEEDED', 'COMPLETED'].includes(normStatus));

  if (isSuccess) {
    let resultUrl = (providerDef?.pollResultUrlPath ? getValueByPath(pollJson, providerDef.pollResultUrlPath) : null)
      || getValueByPath(pollJson, 'data[0].url')
      || getValueByPath(pollJson, 'data.outputs[0]')
      || getValueByPath(pollJson, 'data.output.media[0].url')
      || getValueByPath(pollJson, 'data.output.url')
      || getValueByPath(pollJson, 'data.output[0]')
      || getValueByPath(pollJson, 'outputs[0]')
      || getValueByPath(pollJson, 'output.image_urls[0]')
      || getValueByPath(pollJson, 'output[0]')
      || getValueByPath(pollJson, 'output')
      || getValueByPath(pollJson, 'results[0]')
      || getValueByPath(pollJson, 'result_data[0].url')
      || getValueByPath(pollJson, 'resultUrls[0]')
      || getValueByPath(pollJson, 'data.result_urls[0]')
      || getValueByPath(pollJson, 'data.result.media_urls[0]')
      || getValueByPath(pollJson, 'data.response.resultImageUrl')
      || getValueByPath(pollJson, 'data.info.resultImageUrl')
      || getValueByPath(pollJson, 'images[0].url')
      || getValueByPath(pollJson, 'data.resultUrl')
      || getValueByPath(pollJson, 'data.url')
      || getValueByPath(pollJson, 'resultUrl');

    if (Array.isArray(resultUrl)) resultUrl = resultUrl[0];

    // Kie.ai stringified resultJson
    if (!resultUrl && pollJson.data?.resultJson) {
      try {
        const parsed = JSON.parse(pollJson.data.resultJson);
        resultUrl = parsed.resultUrls?.[0] || parsed.resultUrl || parsed.output?.[0] || parsed.images?.[0];
      } catch {
        resultUrl = pollJson.data.resultJson;
      }
    }

    if (!resultUrl) {
      const b64 = getValueByPath(pollJson, 'data[0].b64_json') || getValueByPath(pollJson, 'b64_json');
      if (b64) resultUrl = await uploadBase64OutputToCdn(b64, keyDoc);
    }

    return { state: 'success', resultUrl };
  }

  const isFailed = isNanoBananaPoll
    ? (Number(statusVal) === 2 || Number(statusVal) === 3)
    : (normStatus.includes('FAIL') || normStatus.includes('ERROR') || ['CANCELLED', 'CANCELED', 'TIMEOUT', 'DELETED'].includes(normStatus));

  if (isFailed) {
    const errMsg = pollJson.data?.errorMessage
      || pollJson.data?.failReason
      || pollJson.failReason
      || pollJson.data?.error
      || pollJson.error?.message
      || (typeof pollJson.error === 'string' ? pollJson.error : null)
      || pollJson.msg
      || 'Generation failed on provider';
    return { state: 'failed', error: errMsg };
  }

  return { state: 'processing', statusVal };
}

// Construct generation request payload across all 14 built-in providers + custom mustache templates
export function buildRequestPayload(providerDef, { model, prompt, aspectRatio, resolution, width, height, imageUrl, modelObj }) {
  const format = (providerDef?.payloadFormat || '').toLowerCase();
  const provId = (providerDef?.id || '').toLowerCase();
  const genUrl = (providerDef?.generateUrl || '').toLowerCase();
  const imageArr = imageUrl ? (Array.isArray(imageUrl) ? imageUrl.filter(Boolean) : [imageUrl].filter(Boolean)) : [];
  const effectiveRes = pickAllowedResolution(resolution, modelObj?.supportedResolutions, '2K');
  const ratio = aspectRatio || '16:9';
  const modelId = model || providerDef?.defaultModel || 'gpt-image-2.6-ext';
  const lowerM = modelId.toLowerCase();

  // 1. Explicit per-provider or per-model Custom Mustache Template
  if (format === 'custom' && providerDef?.customPayloadTemplate) {
    let tpl = providerDef.customPayloadTemplate;
    if (typeof tpl === 'object') {
      try {
        tpl = JSON.stringify(tpl);
      } catch {
        tpl = '';
      }
    }
    if (typeof tpl === 'string' && tpl.trim()) {
      tpl = tpl
        .replace(/\$\{(?:prompt)\}/gi, '{{prompt}}')
        .replace(/\$\{(?:model|modelId)\}/gi, '{{model}}')
        .replace(/\$\{(?:aspect_ratio|aspectRatio|ratio)\}/gi, '{{aspect_ratio}}')
        .replace(/\$\{(?:resolution)\}/gi, '{{resolution}}')
        .replace(/\$\{(?:seed)\}/gi, '{{seed}}');

      const arrJson = JSON.stringify(imageArr);
      tpl = tpl.replace(/\{\{prompt\}\}/g, JSON.stringify(prompt || '').slice(1, -1));
      tpl = tpl.replace(/\{\{model\}\}/g, modelId);
      tpl = tpl.replace(/\{\{aspectRatio\}\}/g, ratio);
      tpl = tpl.replace(/\{\{aspect_ratio\}\}/g, ratio);
      tpl = tpl.replace(/\{\{ratio\}\}/g, ratio);
      tpl = tpl.replace(/\{\{resolution\}\}/g, effectiveRes);
      tpl = tpl.replace(/\{\{version\}\}/g, 'flare');
      tpl = tpl.replace(/\{\{image_urls\}\}/gi, arrJson);
      tpl = tpl.replace(/\{\{input_urls\}\}/gi, arrJson);
      tpl = tpl.replace(/\{\{image_input\}\}/gi, arrJson);
      tpl = tpl.replace(/\{\{img_urls\}\}/gi, arrJson);
      tpl = tpl.replace(/\{\{images\}\}/gi, arrJson);
      tpl = tpl.replace(/\{\{imageUrl\}\}/gi, imageArr[0] || '');
      tpl = tpl.replace(/\{\{image_url\}\}/gi, imageArr[0] || '');
      tpl = tpl.replace(/\{\{width\}\}/g, String(width || 1024));
      tpl = tpl.replace(/\{\{height\}\}/g, String(height || 768));
      tpl = tpl.replace(/\{\{seed\}\}/g, String(Math.floor(Math.random() * 999999)));
      tpl = tpl.replace(/"\{\{[^}]+\}\}"/g, 'null').replace(/\{\{[^}]+\}\}/g, '""');
      try {
        return JSON.parse(tpl);
      } catch (err) {
        console.warn('[thumbnail.js] Custom template parse failed, falling back:', err.message);
      }
    }
  }

  // 2. Wizzx AI
  if (format === 'wizzx' || provId.includes('wizzx') || genUrl.includes('wizzx.ai')) {
    return {
      prompt,
      aspect_ratio: ratio,
      resolution: effectiveRes,
      ...(imageArr.length ? { image_urls: imageArr } : {})
    };
  }

  // 3. Topview AI
  if (format === 'topview' || provId.includes('topview') || genUrl.includes('topview.ai')) {
    const topviewPayload = { prompt, aspect_ratio: ratio };
    if (imageArr.length) topviewPayload.images = imageArr;
    if (lowerM.includes('seedream') && !lowerM.includes('edit')) {
      topviewPayload.resolution = effectiveRes;
    }
    return topviewPayload;
  }

  // 4. KovAPI (Primary)
  if (format === 'kovapi' || provId.includes('kovapi') || genUrl.includes('kovapi.com')) {
    const kovPayload = {
      model: modelId,
      prompt,
      size: ratio
    };
    if (lowerM.endsWith('-ext') || lowerM.startsWith('nai-diffusion') || lowerM === 'nano-banana-2-lite') {
      kovPayload.resolution = '1K';
    } else if (lowerM === 'muse-image') {
      kovPayload.resolution = '2K';
    } else if (lowerM.includes('kling-image-4')) {
      kovPayload.resolution = lowerM.includes('long')
        ? (effectiveRes === '2K' ? '2K' : '1K')
        : (effectiveRes === '4K' ? '4K' : '2K');
    } else if (!modelObj?.omitResolution && !lowerM.includes('glm-image') && !lowerM.includes('z-image') && !lowerM.includes('midjourney')) {
      if (effectiveRes) kovPayload.resolution = effectiveRes;
    }
    if (imageArr.length > 0) {
      kovPayload.image = imageArr.length === 1 ? imageArr[0] : imageArr;
    }
    return kovPayload;
  }

  // 5. reAPI
  if (format === 'reapi' || provId.includes('reapi') || genUrl.includes('reapi.ai')) {
    if (lowerM.includes('seedream-5-0-pro') || lowerM.includes('seedream-5-5')) {
      const sdPayload = {
        model: modelId,
        prompt,
        aspect_ratio: ratio,
        size: effectiveRes === '2K' ? '2K' : '1K'
      };
      if (imageArr.length > 0) sdPayload.image_urls = imageArr;
      return sdPayload;
    }

    const rePayload = {
      model: modelId,
      prompt
    };
    if (modelObj?.useSize) {
      rePayload.size = ratio;
    } else {
      rePayload.aspect_ratio = ratio;
    }
    const isExactQwen2 = /(?:^|\/)qwen-image-2$/.test(lowerM);
    const skipRes = modelObj?.omitResolution || lowerM.includes('z-image') || isExactQwen2;
    if (effectiveRes && !skipRes) {
      if (lowerM.includes('flux-2-pro')) {
        rePayload.resolution = effectiveRes === '4K' ? '4MP' : (effectiveRes === '2K' ? '2MP' : '1MP');
      } else {
        rePayload.resolution = modelObj?.resLower ? effectiveRes.toLowerCase() : effectiveRes;
      }
    }
    if (imageArr.length > 0) rePayload.image_urls = imageArr;
    return rePayload;
  }

  // 6. NanoBanana API (/generate, /generate-2, /generate-pro)
  if (format === 'nanobanana' || provId.includes('nanobanana') || genUrl.includes('nanobananaapi.ai')) {
    const cbUrl = 'https://bangai.netlify.app/.netlify/functions/thumbnail';
    if (genUrl.endsWith('/generate') || lowerM === 'nanobanana-generate') {
      return {
        prompt,
        type: imageArr.length > 0 ? 'IMAGETOIAMGE' : 'TEXTTOIAMGE',
        numImages: 1,
        image_size: ratio,
        callBackUrl: cbUrl,
        ...(imageArr.length ? { imageUrls: imageArr } : {})
      };
    }
    if (genUrl.includes('generate-pro') || lowerM.includes('pro')) {
      return {
        prompt,
        aspectRatio: ratio,
        resolution: effectiveRes || '2K',
        imageUrls: imageArr,
        callBackUrl: cbUrl
      };
    }
    return {
      prompt,
      aspectRatio: ratio,
      resolution: effectiveRes === '4K' ? '4K' : (effectiveRes || '1K'),
      outputFormat: 'png',
      imageUrls: imageArr
    };
  }

  // 7. Renderful AI
  if (format === 'renderful' || provId.includes('renderful') || genUrl.includes('renderful.ai')) {
    const isI2I = imageArr.length > 0 || modelObj?.type === 'image-to-image';
    const rPayload = {
      type: isI2I ? 'image-to-image' : 'text-to-image',
      model: modelId,
      prompt,
      aspect_ratio: ratio
    };
    if (effectiveRes && !modelObj?.omitResolution) {
      if (lowerM.includes('seedream-5.0-lite')) {
        const px2k = {
          '16:9': '2848*1600', '9:16': '1600*2848', '1:1': '2048*2048',
          '4:3': '2304*1728', '3:4': '1728*2304'
        };
        const px4k = {
          '16:9': '4096*2304', '9:16': '2304*4096', '1:1': '3072*3072',
          '4:3': '3456*2592', '3:4': '2592*3456'
        };
        rPayload.resolution = (effectiveRes === '4K' ? px4k[ratio] : px2k[ratio]) || px2k['16:9'];
      } else {
        const useUpper = Boolean(modelObj?.resUpper) || lowerM.includes('gpt-image-2') || lowerM.includes('seedream-5.0-pro');
        rPayload.resolution = useUpper ? effectiveRes.toUpperCase() : effectiveRes.toLowerCase();
      }
    }
    if (imageArr.length > 0) {
      rPayload.images = imageArr;
      rPayload.image_url = imageArr[0];
    }
    return rPayload;
  }

  // 8. BeatAPI
  if (format === 'beatapi' || provId.includes('beatapi') || genUrl.includes('beatapi.io')) {
    const bPayload = {
      model: modelId,
      prompt,
      aspect_ratio: ratio
    };
    if (effectiveRes && !modelObj?.omitResolution && !lowerM.includes('z-image') && !lowerM.includes('grok')) {
      bPayload.resolution = effectiveRes;
    }
    if (imageArr.length > 0) bPayload.images = imageArr;
    return bPayload;
  }

  // 9. EvoLink AI
  if (format === 'evolink' || provId.includes('evolink') || genUrl.includes('evolink.ai')) {
    const evPayload = {
      model: modelId,
      prompt,
      size: ratio,
      ...(imageArr.length ? { image_urls: imageArr } : {})
    };
    if (effectiveRes && !modelObj?.omitResolution && !lowerM.includes('z-image') && !lowerM.includes('mj-') && !lowerM.includes('midjourney')) {
      if (lowerM.includes('gpt-image-2.') || lowerM.includes('gpt-image-2') || lowerM.includes('grok') || lowerM.includes('qwen')) {
        evPayload.resolution = lowerM === 'gpt-image-2' || lowerM === 'gpt-image-2-beta' ? '1K' : effectiveRes;
      } else if (!lowerM.includes('gpt-image-1')) {
        evPayload.quality = effectiveRes;
      }
    }
    return evPayload;
  }

  // 10. WaveSpeed AI
  if (format === 'wavespeed' || provId.includes('wavespeed') || genUrl.includes('wavespeed.ai')) {
    const wPayload = { prompt };
    if (lowerM.includes('z-image')) {
      wPayload.size = ratio === '9:16' ? '720*1280' : (ratio === '1:1' ? '1024*1024' : '1280*720');
    } else {
      wPayload.aspect_ratio = ratio;
      if (effectiveRes && !modelObj?.omitResolution) {
        if (lowerM.includes('vidu/')) {
          wPayload.resolution = effectiveRes.toUpperCase();
        } else if (lowerM.includes('bria/fibo')) {
          wPayload.resolution = effectiveRes === '4K' ? '4mp' : '1mp';
        } else if (lowerM.includes('runwayml/gen4')) {
          wPayload.resolution = '1080p';
        } else {
          wPayload.resolution = effectiveRes.toLowerCase();
        }
      }
    }
    if (imageArr.length > 0) {
      if (modelObj?.inputField === 'image') wPayload.image = imageArr[0];
      else wPayload.images = imageArr;
    }
    return wPayload;
  }

  // 11. Crun AI (Crun requires UPPERCASE 1K/2K/4K resolution enum)
  if (format === 'crun' || provId.includes('crun') || genUrl.includes('crun.ai')) {
    const cInput = { prompt, aspect_ratio: ratio };
    if (effectiveRes && !modelObj?.omitResolution && !lowerM.includes('z-image') && !lowerM.includes('flux-1')) {
      cInput.resolution = effectiveRes;
    }
    if (imageArr.length > 0) cInput.img_urls = imageArr;
    return { model: modelId, input: cInput };
  }

  // 12. You.bot (gpt-image uses output_format:'png' + input_urls; nano-banana uses image_input & rejects output_format:'png')
  if (format === 'youbot' || provId.includes('you.bot') || genUrl.includes('you.bot')) {
    const yInput = {
      prompt,
      aspect_ratio: ratio
    };
    if (lowerM.includes('gpt-image')) yInput.output_format = 'png';
    if (effectiveRes && !modelObj?.omitResolution) {
      if (lowerM.includes('seedream-4-5') || lowerM.includes('seedream-5-lite')) {
        yInput.quality = effectiveRes === '4K' ? 'high' : 'basic';
      } else if (lowerM.includes('seedream-5-pro')) {
        yInput.quality = effectiveRes === '2K' ? 'high' : 'basic';
      } else if (!lowerM.includes('z-image') && !lowerM.includes('flux-kontext') && !lowerM.includes('flux-1')) {
        yInput.resolution = effectiveRes;
      }
    }
    if (imageArr.length > 0) {
      const yImgKey = lowerM.includes('nano-banana') ? 'image_input' : 'input_urls';
      yInput[yImgKey] = imageArr;
    }
    return { modelId, input: yInput };
  }

  // 13. Kie.ai (standard + 4o-image + flux-kontext + Seedream quality/size overrides)
  if (format === 'kie' || provId === 'kie.ai' || genUrl.includes('kie.ai')) {
    if (genUrl.includes('gpt4o-image') || lowerM.includes('4o-image')) {
      return {
        prompt,
        size: ratio,
        nVariants: 1,
        ...(imageArr.length ? { filesUrl: imageArr } : {})
      };
    }
    if (genUrl.includes('flux/kontext') || lowerM.includes('flux-kontext')) {
      return {
        prompt,
        aspectRatio: ratio,
        model: modelId.includes('max') ? 'flux-kontext-max' : 'flux-kontext-pro',
        ...(imageArr[0] ? { inputImage: imageArr[0] } : {})
      };
    }
    const imageKey = modelObj?.inputField
      || ((lowerM.includes('nano-banana-2') || lowerM.includes('nano-banana-pro')) ? 'image_input'
        : ((lowerM.includes('gpt-image') || lowerM.includes('wan/')) ? 'input_urls' : 'image_urls'));
    const kieInput = {
      prompt,
      aspect_ratio: ratio
    };
    if (effectiveRes && !modelObj?.omitResolution && !lowerM.includes('z-image') && !lowerM.includes('grok')) {
      if (lowerM.includes('seedream/4.5') || lowerM.includes('seedream/5-lite')) {
        kieInput.quality = effectiveRes === '4K' ? 'high' : 'basic';
      } else if (lowerM.includes('seedream/5-pro') && !lowerM.includes('layer-decomposition')) {
        kieInput.quality = effectiveRes === '2K' ? 'high' : 'basic';
      } else if (lowerM.includes('seedream/5-5') && !lowerM.includes('layer-decomposition')) {
        kieInput.size = effectiveRes === '4K' ? '3K' : effectiveRes;
      } else {
        kieInput.resolution = effectiveRes;
      }
    }
    if (imageArr.length > 0) kieInput[imageKey] = imageArr;
    return { model: modelId, input: kieInput };
  }

  // 14. FastRouter & OpenAI Compatible
  let size = '1024x1024';
  if (ratio === '9:16') size = '1024x1792';
  else if (ratio === '16:9') size = '1792x1024';

  const oaiPayload = {
    model: modelId,
    prompt,
    n: 1,
    size
  };
  if (format === 'fastrouter' || provId.includes('fastrouter') || genUrl.includes('fastrouter.ai')) {
    oaiPayload.response_format = 'url';
  }
  if (imageArr.length > 0) oaiPayload.image = imageArr[0];
  return oaiPayload;
}

export async function getThumbnailConfig(forceFresh = false) {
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
    activeProvider: 'kovapi.com',
    providerRotationEnabled: true,
    fallbackChain: [...PROVIDER_FALLBACK_ORDER],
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
      'kovapi.com': { keys: [], enabled: true },
      'reapi.ai': { keys: [], enabled: true },
      'kie.ai': { keys: envPool, enabled: true },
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
// Maps a requested model from an exhausted provider to a matching native model object + slug on the fallback provider,
// prioritizing backup models that support the user's requested resolution tier (so 4K/2K paid jobs don't silently downgrade to 1K).
function resolveFailoverModelForProvider(
  config,
  targetProvider,
  originalModelId,
  originalFoundModel,
  hasImageInput = false,
  requestedResolution = null
) {
  const allModels = config.models || [];
  const provModels = allModels.filter(m => m.provider === targetProvider && m.enabled !== false);
  const toTarget = (m) => ({
    resolvedModel: m.providerModelId || m.id,
    failoverModelObj: m
  });
  const normReqRes = requestedResolution ? String(requestedResolution).trim().toUpperCase() : null;
  const supportsReqRes = (m) => {
    if (!normReqRes || normReqRes === '1K') {
      if (normReqRes === '1K' && Array.isArray(m.supportedResolutions) && m.supportedResolutions.length > 0) {
        return m.supportedResolutions.some(r => String(r).trim().toUpperCase() === '1K');
      }
      return true;
    }
    if (!Array.isArray(m.supportedResolutions) || m.supportedResolutions.length === 0) return false;
    return m.supportedResolutions.some(r => String(r).trim().toUpperCase() === normReqRes);
  };

  // 1. Explicit fallbackModelId
  if (originalFoundModel?.fallbackModelId) {
    const directMatch = provModels.find(m => m.id === originalFoundModel.fallbackModelId || m.providerModelId === originalFoundModel.fallbackModelId);
    if (directMatch) return toTarget(directMatch);
  }

  // 2. Family / Similarity Match (e.g. seedream, gpt, qwen, nano-banana, flux, wan, grok)
  const origName = (originalFoundModel?.name || originalModelId || '').toLowerCase();
  const origSlug = (originalFoundModel?.providerModelId || originalModelId || '').toLowerCase();
  const origType = (hasImageInput || originalFoundModel?.type === 'image-to-image') ? 'image-to-image' : 'text-to-image';
  const families = ['seedream', 'gpt', 'qwen', 'nano-banana', 'banana', 'flux', 'wan', 'grok', 'imagen', 'dall-e'];

  // Priority 2A: Same family + matching generation type + supports exact requested resolution!
  for (const fam of families) {
    if (origName.includes(fam) || origSlug.includes(fam)) {
      const exactFamilyTypeResMatch = provModels.find(m => {
        const mName = (m.name || '').toLowerCase();
        const mId = (m.providerModelId || m.id || '').toLowerCase();
        return (mName.includes(fam) || mId.includes(fam)) && (m.type || 'text-to-image') === origType && supportsReqRes(m);
      });
      if (exactFamilyTypeResMatch) {
        console.log(`[thumbnail.js] Intelligent Failover: Mapped '${originalModelId}' to '${exactFamilyTypeResMatch.id}' [${origType} @ ${normReqRes || 'any'}] on '${targetProvider}'`);
        return toTarget(exactFamilyTypeResMatch);
      }
    }
  }

  // Priority 2B: Same generation type + supports exact requested resolution (preserves paid 4K/2K fidelity across families)
  if (normReqRes && normReqRes !== '1K') {
    const sameTypeExactRes = provModels.find(m => (m.type || 'text-to-image') === origType && supportsReqRes(m));
    if (sameTypeExactRes) {
      console.log(`[thumbnail.js] Intelligent Failover: Preserved '${normReqRes}' via '${sameTypeExactRes.id}' [${origType}] on '${targetProvider}'`);
      return toTarget(sameTypeExactRes);
    }
  }

  // Priority 3: Same family + matching type (graceful fallback if backup provider lacks requested res in any model)
  for (const fam of families) {
    if (origName.includes(fam) || origSlug.includes(fam)) {
      const familyAndTypeMatch = provModels.find(m => {
        const mName = (m.name || '').toLowerCase();
        const mId = (m.providerModelId || m.id || '').toLowerCase();
        return (mName.includes(fam) || mId.includes(fam)) && (m.type || 'text-to-image') === origType;
      });
      if (familyAndTypeMatch) {
        return toTarget(familyAndTypeMatch);
      }
      if (origType !== 'image-to-image') {
        const familyMatch = provModels.find(m => {
          const mName = (m.name || '').toLowerCase();
          const mId = (m.providerModelId || m.id || '').toLowerCase();
          return mName.includes(fam) || mId.includes(fam);
        });
        if (familyMatch) return toTarget(familyMatch);
      }
    }
  }

  // Priority 4: Match by Generation Type (text-to-image vs image-to-image)
  const sameTypeModel = provModels.find(m => (m.type || 'text-to-image') === origType);
  if (sameTypeModel) {
    return toTarget(sameTypeModel);
  }

  // Priority 4B: Dual-mode I2I family fallback
  if (origType === 'image-to-image') {
    for (const fam of families) {
      if (origName.includes(fam) || origSlug.includes(fam)) {
        const familyAny = provModels.find(m => {
          const mName = (m.name || '').toLowerCase();
          const mId = (m.providerModelId || m.id || '').toLowerCase();
          return mName.includes(fam) || mId.includes(fam);
        });
        if (familyAny) return toTarget(familyAny);
      }
    }
  }

  // Priority 5: Provider's top model or defaultModel
  if (provModels.length > 0) {
    return toTarget(provModels[0]);
  }

  const provDef = config.customProviders?.[targetProvider] || DEFAULT_PROVIDER_CONFIGS[targetProvider];
  return {
    resolvedModel: provDef?.defaultModel || 'gpt-image-2.5',
    failoverModelObj: null
  };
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
    const activeProvId = config.activeProvider || 'kovapi.com';
    const builtInDef = DEFAULT_PROVIDER_CONFIGS[activeProvId];
    const customProvDef = config.customProviders?.[activeProvId];
    const activeProviderName = customProvDef?.name || builtInDef?.name || activeProvId;
    const activeProviderIcon = customProvDef?.icon || builtInDef?.icon || '🌐';

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        success: true,
        activeProvider: activeProvId,
        activeProviderName,
        activeProviderIcon,
        providerRotationEnabled: config.providerRotationEnabled ?? true,
        fallbackChain: config.fallbackChain || [...PROVIDER_FALLBACK_ORDER],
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

    const { model, input, provider: requestedProvider, resolution: topResolution, excludeProviders = [] } = body;
    const excludedSet = new Set(
      (Array.isArray(excludeProviders) ? excludeProviders : [])
        .map(p => String(p || '').trim())
        .filter(Boolean)
    );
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
    const reqResolution = String(
      topResolution ||
      input.resolution ||
      pickAllowedResolution(config.defaultResolution || '2K', requestedModelObj?.supportedResolutions, '1K')
    ).trim().toUpperCase();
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
          maxResolution: authz.maxResolution,
          ...(authz.supportedResolutions ? { supportedResolutions: authz.supportedResolutions } : {})
        })
      };
    }

    // 3. Resolve Provider Hierarchy & Failover Chain (honoring excludeProviders from async poll retries)
    const modelExplicitProvider = requestedModelObj?.provider;
    const primaryProvider = requestedProvider || modelExplicitProvider || config.activeProvider || 'kovapi.com';
    let providerChain = [];
    if (!excludedSet.has(primaryProvider)) {
      providerChain.push(primaryProvider);
    }
    if (config.providerRotationEnabled) {
      const fallbackList = Array.isArray(config.fallbackChain) && config.fallbackChain.length > 0
        ? config.fallbackChain
        : PROVIDER_FALLBACK_ORDER;
      for (const p of fallbackList) {
        if (!excludedSet.has(p) && !providerChain.includes(p)) {
          providerChain.push(p);
        }
      }
    }

    let lastError = null;
    try {
      if (providerChain.length === 0) {
        lastError = new Error(
          config.providerRotationEnabled
            ? 'All backup Bang AI vision engines in the failover chain were exhausted.'
            : 'Primary Bang AI vision engine failed and automatic failover rotation is disabled.'
        );
      } else if (excludedSet.size > 0) {
        await logThumbnailActivity({
          type: 'PROVIDER_FAILOVER',
          failedProvider: Array.from(excludedSet).join(', '),
          provider: providerChain[0],
          model,
          message: `Async generation failed on [${Array.from(excludedSet).join(', ')}]. Seamlessly failing over to '${providerChain[0]}'.`
        });
      }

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
          // Resolve provider-specific model slug, schema metadata & check for per-model endpoint override
          let resolvedModel = model;
          let effectiveModelObj = requestedModelObj || null;
          let modelEndpointOverride = null;
          let effectiveProviderDef = providerDef;

          if (requestedModelObj) {
            if (requestedModelObj.provider === currentProvider) {
              resolvedModel = requestedModelObj.providerModelId || requestedModelObj.id;
              effectiveModelObj = requestedModelObj;
              if (requestedModelObj.endpointOverride?.enabled) {
                modelEndpointOverride = requestedModelObj.endpointOverride;
                console.log(`[thumbnail.js] Using per-model endpoint override for model '${model}'`);
              }
            } else {
              // Failover to secondary provider! Map to that provider's native matching model & schema metadata
              const mapped = resolveFailoverModelForProvider(
                config,
                currentProvider,
                model,
                requestedModelObj,
                Boolean(effectiveInput.imageUrl),
                authz.resolution || reqResolution
              );
              resolvedModel = mapped.resolvedModel;
              effectiveModelObj = mapped.failoverModelObj || null;
              if (effectiveModelObj?.endpointOverride?.enabled) {
                modelEndpointOverride = effectiveModelObj.endpointOverride;
                console.log(`[thumbnail.js] Failover using endpoint override for '${effectiveModelObj.id}' on '${currentProvider}'`);
              }
              console.log(`[thumbnail.js] Intelligent Failover: Provider '${currentProvider}' mapped model '${model}' -> '${resolvedModel}'`);
            }
          } else if (currentProvider !== primaryProvider || excludedSet.has(primaryProvider)) {
            const mapped = resolveFailoverModelForProvider(
              config,
              currentProvider,
              model,
              { id: model, providerModelId: model, type: isI2I ? 'image-to-image' : 'text-to-image' },
              Boolean(effectiveInput.imageUrl),
              authz.resolution || reqResolution
            );
            resolvedModel = mapped.resolvedModel;
            effectiveModelObj = mapped.failoverModelObj || null;
            if (effectiveModelObj?.endpointOverride?.enabled) {
              modelEndpointOverride = effectiveModelObj.endpointOverride;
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
            height: effectiveInput.aspect_ratio === '9:16' ? 1024 : 768,
            modelObj: effectiveModelObj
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
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(22000)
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

          // Check credit/auth failures encoded in JSON body (e.g. Kie, NanoBanana, WaveSpeed, Crun)
          const jsonErrMsg = json.msg || json.message || json.error?.message || (typeof json.error === 'string' ? json.error : '') || '';
          if (json.code === 402 || json.code === 401 || /insufficient|balance|credit|unauthorized|invalid.?api.?key/i.test(jsonErrMsg)) {
            console.warn(`[thumbnail.js] Provider '${currentProvider}' key error (${jsonErrMsg}), rotating key...`);
            await logThumbnailActivity({
              type: 'KEY_CREDIT_EXHAUSTED',
              provider: currentProvider,
              keyMasked: maskedKey,
              error: jsonErrMsg || 'Insufficient balance / invalid key'
            });
            rotateKeyForProvider(keys, currentProvider);
            continue;
          }

          if (!res.ok) {
            throw new Error(jsonErrMsg || json.detail || `HTTP ${res.status}`);
          }

          const durationMs = Date.now() - startTime;

          // ── SYNC PROVIDER MODE (Returns direct URL or b64_json) ──
          if (overriddenPayloadDef.mode === 'sync') {
            const imgUrl = await resolveImageOutputToUrl(json, overriddenPayloadDef, keyDoc);
            if (!imgUrl) {
              throw new Error('Image URL not found at response path: ' + (overriddenPayloadDef.responseImageUrlPath || 'data[0].url'));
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

          // ── ASYNC PROVIDER MODE (Returns task ID for polling, or fallback direct sync output) ──
          const immediateStatus = String(json?.status || json?.state || json?.data?.status || json?.data?.state || '').toLowerCase();
          if (['failed', 'fail', 'error'].includes(immediateStatus)) {
            throw new Error(jsonErrMsg || json?.data?.error || `Provider reported immediate status '${immediateStatus}'`);
          }

          const taskId = extractTaskIdFromResponse(json, overriddenPayloadDef);

          if (!taskId) {
            const directImgUrl = await resolveImageOutputToUrl(json, overriddenPayloadDef, keyDoc);
            if (directImgUrl) {
              return recordAndBuildSyncResponse(db, corsHeaders, {
                providerUsed: currentProvider,
                model,
                resolvedModel,
                maskedKey,
                durationMs,
                imgUrl: directImgUrl,
                promptSnippet: effectiveInput.prompt.slice(0, 80),
                auth,
                authz,
                logType: 'GENERATION_SUCCESS'
              });
            }
            const errDetail = jsonErrMsg || (json?.code && json.code !== 200 ? `Provider returned error code ${json.code}` : null);
            throw new Error(errDetail || ('Task ID not found in response path: ' + (overriddenPayloadDef.responseTaskIdPath || 'data.taskId')));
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
              modelId: effectiveModelObj?.id || model,
              requestedModelId: model,
              resolvedModel,
              providerUsed: currentProvider,
              keyHash: hashApiKey(key),
              resolution: authz.resolution,
              pollUrlTemplate: overriddenPayloadDef.pollUrlTemplate || null,
              pollStatusPath: overriddenPayloadDef.pollStatusPath || null,
              pollSuccessValue: overriddenPayloadDef.pollSuccessValue || null,
              pollResultUrlPath: overriddenPayloadDef.pollResultUrlPath || null,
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
    if (rawTaskId.startsWith('sync:') || rawTaskId.startsWith('oai:')) {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          state: 'success',
          providerUsed: jobDoc?.providerUsed || null,
          resultUrl: jobDoc?.resultUrl || body.resultUrl || null,
          creditCost: jobDoc?.creditCost ?? null
        })
      };
    }

    // 2. Parse provider from taskId: `${providerId}:${realTaskId}`
    const colonIdx = rawTaskId.indexOf(':');
    let providerId = 'kovapi.com';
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
    const matchedModelObj = (config.models || []).find(
      m => m.provider === providerId && (m.providerModelId === resolvedModelSlug || m.id === (jobDoc?.modelId || resolvedModelSlug))
    );
    const pollDef = {
      ...providerDef,
      ...(matchedModelObj?.endpointOverride?.enabled ? matchedModelObj.endpointOverride : {}),
      ...(jobDoc?.pollUrlTemplate ? { pollUrlTemplate: jobDoc.pollUrlTemplate } : {}),
      ...(jobDoc?.pollStatusPath ? { pollStatusPath: jobDoc.pollStatusPath } : {}),
      ...(jobDoc?.pollSuccessValue ? { pollSuccessValue: jobDoc.pollSuccessValue } : {}),
      ...(jobDoc?.pollResultUrlPath ? { pollResultUrlPath: jobDoc.pollResultUrlPath } : {})
    };

    // 3. Construct Polling URL
    let pollUrl = pollDef.pollUrlTemplate || 'https://api.kie.ai/api/v1/jobs/recordInfo?taskId={{taskId}}';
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
      const pollRes = await fetch(pollUrl, { headers, signal: AbortSignal.timeout(12000) });
      const pollJson = await pollRes.json().catch(() => ({}));
      let parsed = await extractAsyncPollResult(pollJson, pollDef, keyDoc);

      if (parsed.state === 'processing' && !pollRes.ok && [400, 401, 403, 410, 422].includes(pollRes.status)) {
        parsed = {
          state: 'failed',
          error: pollJson?.error?.message || pollJson?.error || pollJson?.msg || pollJson?.message || `Upstream polling error HTTP ${pollRes.status}`
        };
      }

      if (parsed.state === 'success' && !parsed.resultUrl) {
        parsed = {
          state: 'failed',
          error: 'Vision engine reported completion without returning a valid render image URL.'
        };
      }

      if (parsed.state === 'success') {
        const resultUrl = parsed.resultUrl;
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
            providerUsed: providerId,
            resultUrl,
            taskData: pollJson
          })
        };
      }

      if (parsed.state === 'failed') {
        const errMsg = parsed.error || 'Generation task failed on provider';
        await logThumbnailActivity({
          type: 'TASK_FAILED',
          provider: providerId,
          taskId: rawTaskId,
          error: errMsg
        });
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
            providerUsed: providerId,
            error: errMsg,
            failReason: errMsg,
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
          state: 'processing',
          providerUsed: providerId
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

  const ENHANCER_LENS_MODES = [
    'close-up intimate portrait framing with shallow bokeh depth',
    'dramatic low-angle perspective emphasizing monumental scale',
    'split-frame contrast storytelling composition',
    'clean editorial focal subject surrounded by uncluttered negative space',
    'moody atmospheric silhouette with volumetric focal highlights',
    'macro foreground object detail with layered storytelling depth'
  ];

  const ENHANCER_STYLE_GUIDANCE = {
    auto: 'Adapt art direction naturally to fit the subject and genre organically.',
    'viral-high-ctr': 'YouTube High-CTR style: bold emotional tension, razor-sharp subject separation, uncluttered visual focal point, optional crisp 1-3 word hook text if it elevates the concept.',
    'dark-mystery': 'Investigative Dark Mystery style: atmospheric shadows, focal spotlight contrast, intriguing clues or silhouettes, moody documentary tension.',
    'cinematic-epic': 'Cinematic IMAX film frame style: anamorphic lens depth, rich atmospheric grading, dramatic scale, zero plastic smoothness.',
    'minimalist-clean': 'Minimalist Apple/editorial style: clean studio negative space, single iconic subject, crisp color contrast, minimal or zero text clutter.',
    'tech-cyber': 'Futuristic Tech / Macro Studio style: sleek metallic/glass lighting, clean neon rim accents, ultra-sharp macro detail.',
    '3d-render': 'Stylized 3D Pixar/Octane art style: appealing sculpted characters, playful expressive lighting, rich tactile shaders.',
    'no-text-pure': 'Pure Visual Storytelling ONLY: NO text, NO words, NO typography, NO captions anywhere in the image. Convey the entire hook purely through visual drama.'
  };

  function inferVideoAspectPolicy({ body = {}, thumbConfig = null }) {
    const enhancerCfg = thumbConfig?.aiEnhancer || {};
    const policy = String(enhancerCfg.shortAspectPolicy || 'auto_9_16').trim();
    const combinedText = `${body.templateId || ''} ${body.genre || ''} ${body.title || ''} ${body.youtubeUrl || ''}`;
    const w = Number(body.videoWidth || 0);
    const h = Number(body.videoHeight || 0);
    const dur = Number(body.durationSec || 0);
    const isShortVideo =
      Boolean(body.isShort) ||
      (h > w && h > 0) ||
      /\/shorts\//i.test(String(body.youtubeUrl || '')) ||
      (dur > 0 && dur <= 90) ||
      /\b(60s|short|shorts|reels?|vertical|tiktok|9:16)\b/i.test(combinedText);

    if (policy === 'force_9_16') return { isShortVideo, resolvedAspectRatio: '9:16' };
    if (policy === 'force_16_9') return { isShortVideo, resolvedAspectRatio: '16:9' };
    if (policy === 'follow_studio') {
      const passed = String(body.aspectRatio || '').trim();
      return { isShortVideo, resolvedAspectRatio: passed || (isShortVideo ? '9:16' : '16:9') };
    }
    return { isShortVideo, resolvedAspectRatio: isShortVideo ? '9:16' : '16:9' };
  }

  // Shared Multi-Provider Prompt Architect helper used by both enhancePrompt and generateFromVideo
  async function runThumbnailPromptArchitect({ db, auth, logType, systemPrompt, userInstruction, maxTokens = 360, timeoutMs = 8500, metadata = {}, adminPreviewEnhancer = null }) {
    const billingCfg = db ? await getBillingConfig(db).catch(() => null) : null;
    const configuredCredits = Math.max(0, Number(billingCfg?.features?.thumbnails?.promptEnhancerCredits ?? 0));
    const unlimited = Boolean(auth.userDoc?.unlimitedCredits);
    const isAdminUser = ['admin', 'superadmin'].includes(String(auth.userDoc?.role || auth.role || '').toLowerCase());
    const refId = `thumb_arch_${crypto.randomBytes(8).toString('hex')}`;
    let creditReservation = null;

    if (db && configuredCredits > 0 && !unlimited && !adminPreviewEnhancer) {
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
      const thumbCfg = await getThumbnailConfig(true).catch(() => null);
      const baseEnhancerCfg = thumbCfg?.aiEnhancer || {};
      const enhancerCfg = (isAdminUser && adminPreviewEnhancer && typeof adminPreviewEnhancer === 'object')
        ? { ...baseEnhancerCfg, ...adminPreviewEnhancer }
        : baseEnhancerCfg;

      const enhancerMode = enhancerCfg.mode || 'pinned';
      const targetProvider = String(enhancerCfg.providerId || 'freemodel').trim();
      const targetModel = String(enhancerCfg.modelId || (targetProvider === 'freemodel' ? 'claude-haiku-5.5' : '')).trim();
      const requestedModelKey = enhancerMode === 'bang_ai_tier'
        ? (enhancerCfg.tierKey || 'bang-ai-flash')
        : (targetProvider && targetProvider !== 'auto'
            ? `${targetProvider}::${targetModel}`
            : 'freemodel::claude-haiku-5.5');

      const customRules = String(enhancerCfg.customSystemPrompt || '').trim() ||
        (thumbCfg?.systemPromptEnabled && thumbCfg?.systemPrompt?.trim() ? thumbCfg.systemPrompt.trim() : '');
      const customRulesMode = String(enhancerCfg.customRulesMode || 'priority_override').trim();

      let effectiveSystemPrompt = systemPrompt;
      if (customRules) {
        if (customRulesMode === 'full_replace') {
          effectiveSystemPrompt = `${customRules}\n\nSTRICT OUTPUT FORMAT: Output ONLY the final clean prompt text as a single cohesive paragraph. No markdown formatting, no labels like "Prompt:", and no outer quotes.`;
        } else {
          effectiveSystemPrompt = [
            '## MANDATORY ADMIN POLICY (HIGHEST PRIORITY)',
            'You MUST strictly obey every instruction in the Admin Policy below. If any default rule conflicts with the Admin Policy, the Admin Policy ALWAYS wins:',
            customRules,
            '',
            '## BASE ARCHITECT GUIDELINES (Apply only where compatible with Admin Policy above)',
            systemPrompt,
            '',
            'REMINDER: Double-check that your output strictly follows the Admin Policy above (especially aspect ratio, format, style, and wording rules).'
          ].join('\n');
        }
      }

      // Inside Netlify synchronous Functions (strict 10s gateway limit), cap heavy reasoning to 'low' (1024 tokens)
      // so Extended Thinking never triggers a 502 gateway timeout while preserving fast structured prompt planning.
      const requestedThink = String(enhancerCfg.thinkingLevel || 'off').toLowerCase();
      const safeSyncThinking = requestedThink === 'off' ? 'off' : 'low';

      const aiRes = await executeChatTurnSync(db, {
        requestedModelKey,
        overrideSystemPrompt: effectiveSystemPrompt,
        userMessage: userInstruction,
        maxTokens: Math.max(Number(maxTokens || 360), safeSyncThinking === 'off' ? 600 : 1400),
        temperature: safeSyncThinking === 'off' ? 0.85 : 0.75,
        thinkingLevel: safeSyncThinking,
        enableTools: false,
        totalBudgetMs: 9300,
        fastModeOnly: true,
        userId: auth.userId,
        userEmail: auth.userEmail,
        source: logType === 'VIDEO_THUMBNAIL_PROMPT' ? 'thumbnail_video_prompt' : 'thumbnail_enhancer'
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

      const usedProvider = aiRes.internalMeta?.providerId || targetProvider || 'freemodel';
      const usedModel = aiRes.internalMeta?.modelId || targetModel || 'claude-haiku-5.5';
      const usedKeyMasked = aiRes.internalMeta?.keyMasked || '';
      const durationMs = Date.now() - t0;

      await logThumbnailActivity({
        type: logType,
        provider: usedProvider,
        model: usedModel,
        keyMasked: usedKeyMasked,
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
          provider: usedProvider,
          providerName: aiRes.internalMeta?.providerName || usedProvider,
          modelUsed: usedModel,
          dialect: aiRes.internalMeta?.dialect || 'openai',
          fallbackUsed: Boolean(aiRes.routing?.fallbackUsed),
          keyMasked: usedKeyMasked,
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

  // ── ACTION 4: AI PROMPT ENHANCE (Industry-Standard Context-Aware Prompt Architect) ──
  if (action === 'enhancePrompt') {
    const db = await getDb().catch(() => null);
    const auth = await authenticateThumbnailRequest(event, db, corsHeaders, body);
    if (!auth.ok) return auth.response;

    const rawPrompt = String(body.prompt || '').trim();
    const generationMode = String(body.generationMode || 'all').trim();
    const styleId = String(body.styleId || 'auto').trim();
    const modelName = String(body.modelName || body.modelId || '').trim();
    const hasReferenceImage = Boolean(body.hasReferenceImage || generationMode === 'image-to-image');

    const thumbConfig = await getThumbnailConfig(true).catch(() => null);
    const videoCheck = (body.isShort !== undefined || body.aspectRatio === '9:16')
      ? inferVideoAspectPolicy({ body, thumbConfig })
      : { isShortVideo: body.aspectRatio === '9:16', resolvedAspectRatio: String(body.aspectRatio || '16:9').trim() };
    const effectiveRatio = videoCheck.resolvedAspectRatio;
    const isShortContext = videoCheck.isShortVideo || effectiveRatio === '9:16';

    const formatHint = effectiveRatio === '9:16'
      ? 'vertical 9:16 mobile portrait framing (explicitly include 9:16 aspect orientation, vertical visual hierarchy)'
      : (effectiveRatio === '1:1'
        ? '1:1 square balanced composition framing (explicitly include 1:1 square orientation)'
        : `${effectiveRatio} landscape composition framing (explicitly include ${effectiveRatio} orientation)`);

    const lensChoice = ENHANCER_LENS_MODES[Math.floor(Math.random() * ENHANCER_LENS_MODES.length)];
    const styleDirective = ENHANCER_STYLE_GUIDANCE[styleId] || ENHANCER_STYLE_GUIDANCE.auto;

    const systemPrompt = [
      'You are an elite AI Image Prompt Architect (similar to the prompt enhancers inside Ideogram, Midjourney, and Leonardo).',
      rawPrompt
        ? 'Your job is to PRESERVE the user’s core idea, subject, aesthetic vibe, and language while elevating it into a rich, vivid, production-ready visual prompt.'
        : 'Your job is to invent a fresh, scroll-stopping, visually original image prompt tailored to the requested format and style.',
      '',
      'CORE PRINCIPLES (FOLLOW STRICTLY):',
      '1. NEVER stamp every prompt into the same repetitive template. Adapt lighting, color palette, lens, texture, and setting strictly to fit THIS exact topic (avoid generic filler like golden hour, desert, or generic buzzwords unless relevant to the subject).',
      `2. Style Direction (${styleId}): ${styleDirective}`,
      `3. Fresh Composition Angle Suggestion (use naturally if helpful): ${lensChoice}.`,
      `4. Target Aspect & Video Class: ${isShortContext ? 'Vertical Short (9:16)' : `Standard (${effectiveRatio})`} — ${formatHint}.${modelName ? ` Target Renderer: ${modelName}.` : ''}`,
      '5. Match the user’s input language cleanly: write descriptive visuals clearly, and ONLY include short on-image text if text makes sense for this design (keep text 1-4 crisp words matching user language; omit text completely if style is no-text-pure or purely photographic).',
      hasReferenceImage
        ? '6. Image-to-Image Identity Lock: explicitly preserve the exact facial identity and likeness of the person from the uploaded reference photo while elevating pose, expression, lighting, and setting.'
        : '6. Specify crisp focal subject details, spatial depth, material realism/art medium, and cohesive lighting contrast.',
      '7. Output plain text ONLY (single fluent 45-95 word paragraph). No markdown (** or *), no bullet points, no "Enhanced Prompt:" labels, and no wrapping quotes.'
    ].join('\n');

    const userInstruction = rawPrompt
      ? `Target Format: ${formatHint}\nRequested Style: ${styleId}\n${isShortContext ? 'Content Type: Short Video (9:16 vertical)\n' : ''}Original Draft to Enhance & Upgrade:\n"""\n${rawPrompt}\n"""\n\nRewrite and elevate this prompt now while respecting any Admin Policy rules:`
      : `Target Format: ${formatHint}\nRequested Style: ${styleId}\n${isShortContext ? 'Content Type: Short Video (9:16 vertical)\n' : ''}Create a completely fresh, imaginative high-CTR concept matching these specs:`;

    const res = await runThumbnailPromptArchitect({
      db,
      auth,
      logType: 'PROMPT_ENHANCED',
      systemPrompt,
      userInstruction,
      maxTokens: 360,
      timeoutMs: 8500,
      metadata: { styleId, aspectRatio: effectiveRatio, hasReferenceImage },
      adminPreviewEnhancer: body.adminPreviewEnhancer || null
    });
    if (!res.ok) return res.response;
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ...res.payload, aspectRatio: effectiveRatio }) };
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
    const isSacredIslamic = /islamic|prophet|nabi|rasool|sahaba|hadith|quran|seerah|seerat|taif|yusuf|ताइफ़|नबी|रसूल|पैग़ंबर|हज़रत|क़ुरआन|हदीस|इस्लाम|अल्लाह|luminous/.test(fullTextForCheck);

    const thumbConfig = await getThumbnailConfig(true).catch(() => null);
    const { isShortVideo, resolvedAspectRatio } = inferVideoAspectPolicy({ body, thumbConfig });
    const lensChoice = ENHANCER_LENS_MODES[Math.floor(Math.random() * ENHANCER_LENS_MODES.length)];

    const formatHint = resolvedAspectRatio === '9:16'
      ? 'vertical 9:16 mobile portrait frame (YouTube Short / Reel vertical stack framing — do NOT describe it as widescreen)'
      : `${resolvedAspectRatio} horizontal widescreen landscape YouTube video frame`;

    const systemPrompt = [
      'You are an elite YouTube Visual Director crafting custom thumbnail prompts from video stories.',
      'Carefully read the video title, scenes, visual style, and Video Format Type to invent ONE distinctive, scroll-stopping image generation prompt capturing the dramatic peak of THIS exact video.',
      '',
      'RULES:',
      `1. Format & Aspect Lock: This is a ${isShortVideo ? 'SHORT VIDEO' : 'LONG VIDEO'}. Compose strictly for ${formatHint} and include "${resolvedAspectRatio}" naturally in the prompt.`,
      `2. Creative Variety: Adopt ${lensChoice}, tailored to the video’s real Visual Style (${visualStyle || 'matching the story'}). Avoid falling back on repetitive generic formulas—let THIS video’s setting, props, palette, and tension lead every choice.`,
      '3. Visual & Text Balance: Highlight a compelling foreground focal subject and storytelling background; include 1-4 punchy high-contrast hook words ONLY if text fits the style naturally.',
      isSacredIslamic
        ? '4. CRITICAL SACRED RESPECT RULE: Because this story involves a sacred Islamic prophet/figure, NEVER depict facial features of prophets or sacred figures. Convey reverent sacred atmosphere through divine atmospheric light, symbolic historical environment, ancient props, or distant silhouettes.'
        : '4. Focus on emotional clarity and instant visual readability even at small mobile thumbnail sizes.',
      '5. Output plain text ONLY (one fluent 50-95 word prompt paragraph). Zero markdown (** or *), zero labels, and no wrapping quotes.'
    ].join('\n');

    const userInstruction = [
      `Video Classification: ${isShortVideo ? 'Short Video / Vertical Short (60s/Reels/Shorts)' : 'Standard Long-Form Video'}`,
      `Target Aspect Ratio: ${resolvedAspectRatio} (${formatHint})`,
      genre ? `Category / Template: ${genre}` : '',
      language ? `Language: ${language}` : '',
      visualStyle ? `Visual Style: ${visualStyle}` : '',
      title ? `Video Title: ${title}` : '',
      sceneDigest ? `\nScene-by-Scene Story Beats:\n${sceneDigest}` : '',
      description ? `\nSummary:\n${description.slice(0, 1200)}` : '',
      `\nCraft a distinctive ${resolvedAspectRatio} visual prompt for this video (strictly honoring any Admin Policy if defined):`
    ].filter(Boolean).join('\n');

    const res = await runThumbnailPromptArchitect({
      db,
      auth,
      logType: 'VIDEO_THUMBNAIL_PROMPT',
      systemPrompt,
      userInstruction,
      maxTokens: 380,
      timeoutMs: 9000,
      metadata: { title: title.slice(0, 80), templateId, aspectRatio: resolvedAspectRatio, isShortVideo, scenesCount: scenes.length },
      adminPreviewEnhancer: body.adminPreviewEnhancer || null
    });
    if (!res.ok) return res.response;
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ ...res.payload, aspectRatio: resolvedAspectRatio, isShortVideo }) };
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
