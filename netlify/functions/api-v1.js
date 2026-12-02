// Netlify Function: api-v1
// Public REST Entrypoint: /api/v1/* (rewritten via netlify.toml before /api/*)
// Authenticates `bg_live_...` API keys (and session JWTs from the interactive Developer Hub),
// enforces per-tier scopes (Starter: templates & jobs | Pro: +thumbnails & video_director | Agency: all + webhooks),
// enforces sliding RPM rate limits, and delegates directly to live production handlers with shared atomic credits.

import crypto from 'node:crypto';
import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
import {
  PLAN_ORDER,
  verifyApiPrincipal,
  getUserCreditBuckets,
  getPlanEntitlements,
  findUserByIdentity,
  deliverDeveloperWebhook
} from './lib/billing-engine.js';
import { handler as generateTemplateHandler } from './generate-template.js';
import { handler as generateStoryHandler } from './generate-story.js';
import { handler as thumbnailHandler } from './thumbnail.js';
import { handler as stockStudioHandler } from './stock-studio-automation.js';
import { handler as chatHandler } from './chat.js';

function resolveApiRoute(event) {
  const qp = event.queryStringParameters || {};
  let sub = String(qp.path || '').trim();
  if (!sub) {
    const rawPath = String(event.path || '');
    sub = rawPath
      .replace(/^\/\.netlify\/functions\/api-v1\/?/, '')
      .replace(/^\/api\/v1\/?/, '');
  }
  return '/' + sub.replace(/^\/+|\/+$/g, '');
}

async function delegateToHandler(fnHandler, { method = 'POST', query = {}, headers = {}, body = null, token, rateHeaders = {} }) {
  const syntheticEvent = {
    httpMethod: method,
    headers: {
      ...headers,
      'content-type': 'application/json',
      authorization: `Bearer ${token}`
    },
    queryStringParameters: query,
    body: body ? JSON.stringify(body) : null
  };
  const res = await fnHandler(syntheticEvent, {});
  let parsed = {};
  try {
    parsed = res?.body ? JSON.parse(res.body) : {};
  } catch {
    parsed = { raw: res?.body || '' };
  }
  return {
    statusCode: res?.statusCode || 500,
    parsed,
    rateHeaders
  };
}

async function recordApiJob(db, { userId, userEmail, type, externalRef = {}, webhookUrl = null, meta = {} }) {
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
    meta,
    createdAt: new Date(),
    updatedAt: nowIso
  };
  await db.collection('api_jobs').insertOne(doc).catch(() => {});
  return jobId;
}

export const handler = async (event) => {
  const baseCors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: baseCors, body: '' };
  }

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        headers: baseCors,
        body: JSON.stringify({ success: false, error: 'INVALID_JSON', message: 'Request body must be valid JSON.' })
      };
    }
  }

  const route = resolveApiRoute(event);
  const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKeyHeader = event.headers?.['x-api-key'] || event.headers?.['X-API-Key'] || '';
  const rawToken = apiKeyHeader || bearer || '';

  // Map route + HTTP method BEFORE rate limiting so wrong methods return 405 cleanly
  let requiredScope = null;
  let allowFreeReadOnly = false;
  if (route === '/me') {
    if (event.httpMethod !== 'GET') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['GET'] }) };
    }
    allowFreeReadOnly = true;
  } else if (route === '/templates') {
    if (event.httpMethod !== 'GET') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['GET'] }) };
    }
    requiredScope = 'templates';
  } else if (route === '/templates/generate') {
    if (event.httpMethod !== 'POST') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['POST'] }) };
    }
    requiredScope = 'templates';
  } else if (route === '/videos/generate') {
    if (event.httpMethod !== 'POST') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['POST'] }) };
    }
    requiredScope = 'video_director';
  } else if (route === '/thumbnails/generate') {
    if (event.httpMethod !== 'POST') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['POST'] }) };
    }
    requiredScope = 'thumbnails';
  } else if (route === '/stock-studio/generate') {
    if (event.httpMethod !== 'POST') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['POST'] }) };
    }
    requiredScope = 'stock_studio';
  } else if (route === '/chat/completions') {
    if (event.httpMethod !== 'POST') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['POST'] }) };
    }
    requiredScope = 'chat';
  } else if (route.startsWith('/jobs/') || route.startsWith('/videos/')) {
    if (event.httpMethod !== 'GET') {
      return { statusCode: 405, headers: baseCors, body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['GET'] }) };
    }
    requiredScope = 'jobs';
  } else {
    return {
      statusCode: 404,
      headers: baseCors,
      body: JSON.stringify({
        success: false,
        error: 'ENDPOINT_NOT_FOUND',
        route,
        availableEndpoints: [
          'GET /api/v1/me',
          'GET /api/v1/templates',
          'POST /api/v1/templates/generate',
          'POST /api/v1/videos/generate',
          'POST /api/v1/thumbnails/generate',
          'POST /api/v1/stock-studio/generate',
          'POST /api/v1/chat/completions',
          'GET /api/v1/jobs/:jobId'
        ]
      })
    };
  }

  try {
    const db = await getDb();
    if (!db) {
      return { statusCode: 503, headers: baseCors, body: JSON.stringify({ success: false, error: 'DATABASE_UNAVAILABLE' }) };
    }

    const auth = await verifyApiPrincipal(db, {
      rawToken,
      verifyJwtFn: verifyToken,
      requiredScope,
      consumeRateLimit: true,
      allowFreeReadOnly
    });

    if (!auth.ok) {
      return {
        statusCode: auth.statusCode || 401,
        headers: {
          ...baseCors,
          ...(auth.retryAfterSeconds ? { 'Retry-After': String(auth.retryAfterSeconds) } : {})
        },
        body: JSON.stringify({
          success: false,
          error: auth.error,
          message: auth.message,
          ...(auth.requiredPlan ? { requiredPlan: auth.requiredPlan } : {}),
          ...(auth.requiredScope ? { requiredScope: auth.requiredScope } : {}),
          ...(auth.allowedScopes ? { allowedScopes: auth.allowedScopes } : {}),
          ...(auth.rpmLimit ? { rpmLimit: auth.rpmLimit } : {})
        })
      };
    }

    const rateHeaders = {
      ...baseCors,
      'X-RateLimit-Limit': String(auth.rpmLimit),
      'X-RateLimit-Remaining': String(auth.remainingRpm)
    };

    // 1) GET /api/v1/me
    if (event.httpMethod === 'GET' && route === '/me') {
      const buckets = getUserCreditBuckets(auth.userDoc);
      const entitlements = getPlanEntitlements(auth.userDoc, auth.cfg);
      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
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
            keyScopes: auth.keyDoc?.scopes || auth.allowedScopes
          },
          entitlements
        })
      };
    }

    // 2) GET /api/v1/templates
    if (event.httpMethod === 'GET' && route === '/templates') {
      const tpls = auth.cfg.features?.templates || {};
      const allowedList = Array.isArray(auth.planMeta.templatesAllowed) ? auth.planMeta.templatesAllowed : [];
      const unlimited = Boolean(auth.userDoc.unlimitedCredits);
      const userIdx = PLAN_ORDER.indexOf(auth.planId);

      const templates = Object.entries(tpls).map(([id, item]) => {
        const minPlan = item.minPlan || 'free';
        const unlocked = unlimited || ((allowedList.includes('all') || allowedList.includes(id)) && userIdx >= Math.max(0, PLAN_ORDER.indexOf(minPlan)));
        return {
          id,
          label: item.label || id,
          credits: Number(item.credits ?? 65),
          minPlan,
          enabled: item.enabled !== false,
          unlocked
        };
      });

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          planId: auth.planId,
          templates
        })
      };
    }

    // 3) POST /api/v1/templates/generate (Starter+)
    if (event.httpMethod === 'POST' && route === '/templates/generate') {
      const templateId = String(body.templateId || 'world-mysteries').trim();
      const topic = String(body.topic || body.prompt || '').trim();
      const isIslamicTemplate = templateId === 'islamic-stories-hindi' || templateId === 'islamic-stories-60s';
      const resolvedStoryMode = String(body.storyMode || (isIslamicTemplate ? 'random' : 'single')).trim();
      if (!topic && (!isIslamicTemplate || resolvedStoryMode === 'custom')) {
        return { statusCode: 400, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'MISSING_TOPIC', message: 'Field "topic" is required.' }) };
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
          selectedChannelId: body.selectedChannelId || '',
          autoUploadToYouTube: Boolean(body.autoUploadToYouTube),
          youtubePrivacy: body.youtubePrivacy || 'public',
          privacyStatus: body.privacyStatus || body.youtubePrivacy || 'public',
          seriesMode: body.seriesMode || 'auto',
          storyMode: resolvedStoryMode
        }
      });

      if (out.statusCode >= 400 || !out.parsed.success) {
        return { statusCode: out.statusCode, headers: rateHeaders, body: JSON.stringify({ success: false, ...out.parsed }) };
      }

      const jobId = await recordApiJob(db, {
        userId: auth.userId,
        userEmail: auth.userEmail,
        type: 'template',
        externalRef: {
          threadId: out.parsed.threadId,
          status: 'PROCESSING',
          creditCost: out.parsed.creditCost
        },
        webhookUrl: body.webhookUrl || null,
        meta: { templateId, topic }
      });

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          jobId,
          threadId: out.parsed.threadId,
          templateId,
          status: 'PROCESSING',
          creditCost: out.parsed.creditCost,
          billing: out.parsed.billing || null,
          statusEndpoint: `/api/v1/jobs/${jobId}`
        })
      };
    }

    // 4) POST /api/v1/videos/generate (Creator Pro+)
    if (event.httpMethod === 'POST' && route === '/videos/generate') {
      const prompt = String(body.prompt || body.topic || '').trim();
      if (!prompt) {
        return { statusCode: 400, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'MISSING_PROMPT', message: 'Field "prompt" is required.' }) };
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
          visualStyle: body.visualStyle || 'cinematic',
          language: body.language || 'English',
          selectedChannelId: body.selectedChannelId || '',
          autoApprove: Boolean(body.autoApprove)
        }
      });

      if (out.statusCode >= 400 || out.parsed.error) {
        return { statusCode: out.statusCode, headers: rateHeaders, body: JSON.stringify({ success: false, ...out.parsed }) };
      }

      const resolvedThreadId = out.parsed.threadId || threadId;
      const jobId = await recordApiJob(db, {
        userId: auth.userId,
        userEmail: auth.userEmail,
        type: 'video_director',
        externalRef: { threadId: resolvedThreadId, status: 'GENERATING', creditCost: out.parsed.creditCost },
        webhookUrl: body.webhookUrl || null,
        meta: { aspectRatio: body.aspectRatio || '9:16', resolution: body.resolution || '1080p' }
      });

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          jobId,
          threadId: resolvedThreadId,
          status: 'GENERATING',
          creditCost: out.parsed.creditCost ?? null,
          billing: out.parsed.billing || null,
          statusEndpoint: `/api/v1/jobs/${jobId}`
        })
      };
    }

    // 5) POST /api/v1/thumbnails/generate (Creator Pro+)
    if (event.httpMethod === 'POST' && route === '/thumbnails/generate') {
      const prompt = String(body.prompt || body.input?.prompt || '').trim();
      if (!prompt) {
        return { statusCode: 400, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'MISSING_PROMPT', message: 'Field "prompt" is required.' }) };
      }
      const model = String(body.model || 'gpt-image-2-5-flare-text-to-image');
      const resolution = String(body.resolution || body.input?.resolution || '2K').toUpperCase();
      const aspectRatio = String(body.aspectRatio || body.input?.aspect_ratio || '16:9');
      const input = {
        ...(body.input || {}),
        prompt,
        aspect_ratio: aspectRatio,
        resolution,
        ...(body.imageUrl ? { imageUrl: body.imageUrl, image_urls: [body.imageUrl] } : {})
      };

      const out = await delegateToHandler(thumbnailHandler, {
        method: 'POST',
        query: { action: 'createTask' },
        token: auth.internalToken,
        body: { model, resolution, provider: body.provider, input }
      });

      if (out.statusCode >= 400 || !out.parsed.success) {
        return { statusCode: out.statusCode, headers: rateHeaders, body: JSON.stringify({ success: false, ...out.parsed }) };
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
        meta: { model, resolution, aspectRatio }
      });

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          jobId,
          taskId: out.parsed.taskId,
          state: out.parsed.state,
          resultUrl: out.parsed.resultUrl || null,
          creditCost: out.parsed.creditCost,
          billing: out.parsed.billing || null,
          statusEndpoint: `/api/v1/jobs/${jobId}`
        })
      };
    }

    // 6) POST /api/v1/stock-studio/generate (Studio Agency+)
    if (event.httpMethod === 'POST' && route === '/stock-studio/generate') {
      const topic = String(body.topic || body.prompt || '').trim();
      if (!topic) {
        return { statusCode: 400, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'MISSING_TOPIC', message: 'Field "topic" is required.' }) };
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
          selectedChannelId: body.selectedChannelId || '',
          autoUploadToYouTube: Boolean(body.autoUploadToYouTube)
        }
      });

      if (out.statusCode >= 400 || !out.parsed.success) {
        return { statusCode: out.statusCode, headers: rateHeaders, body: JSON.stringify({ success: false, ...out.parsed }) };
      }

      const jobId = await recordApiJob(db, {
        userId: auth.userId,
        userEmail: auth.userEmail,
        type: 'stock_studio',
        externalRef: {
          taskId: out.parsed.taskId,
          status: 'PROCESSING',
          creditCost: out.parsed.creditCost
        },
        webhookUrl: body.webhookUrl || null,
        meta: { topic, creditMode: out.parsed.creditMode }
      });

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          jobId,
          taskId: out.parsed.taskId,
          topic: out.parsed.topic || topic,
          creditMode: out.parsed.creditMode,
          creditCost: out.parsed.creditCost,
          billing: out.parsed.billing || null,
          statusEndpoint: `/api/v1/jobs/${jobId}`
        })
      };
    }

    // 7) POST /api/v1/chat/completions (Studio Agency+)
    if (event.httpMethod === 'POST' && route === '/chat/completions') {
      const msgText = String(body.message || (Array.isArray(body.messages) ? body.messages[body.messages.length - 1]?.content : '') || '').trim();
      if (!msgText) {
        return { statusCode: 400, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'MISSING_MESSAGE', message: 'Field "message" or "messages" is required.' }) };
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
        return { statusCode: out.statusCode, headers: rateHeaders, body: JSON.stringify({ success: false, ...out.parsed }) };
      }

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          reply: out.parsed.message || out.parsed.reply || out.parsed.response || out.parsed.content || '',
          model: out.parsed.model || body.model || 'bang-ai-auto',
          billing: out.parsed.billing || null
        })
      };
    }

    // 8) GET /api/v1/jobs/:jobId (and /api/v1/videos/:jobId alias) (Starter+)
    if (event.httpMethod === 'GET' && (route.startsWith('/jobs/') || route.startsWith('/videos/'))) {
      const lookupId = decodeURIComponent(route.replace(/^\/(jobs|videos)\//, '')).trim();
      if (!lookupId) {
        return { statusCode: 400, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'MISSING_JOB_ID' }) };
      }

      const apiJob = await db.collection('api_jobs').findOne({
        $or: [{ jobId: lookupId }, { threadId: lookupId }, { taskId: lookupId }]
      });

      const isAdminRole = ['admin', 'master_admin'].includes(auth.userDoc?.role);
      if (apiJob && apiJob.userId !== auth.userId && !isAdminRole) {
        return { statusCode: 403, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'FORBIDDEN' }) };
      }

      // Live poll resolution based on job type
      if (apiJob?.type === 'thumbnail' && apiJob.taskId) {
        if (apiJob.status !== 'COMPLETED' && apiJob.status !== 'FAILED') {
          const pollOut = await delegateToHandler(thumbnailHandler, {
            method: 'GET',
            query: { action: 'pollTask', taskId: apiJob.taskId },
            token: auth.internalToken
          });
          if (pollOut.parsed?.state === 'success') {
            const transition = await db.collection('api_jobs').findOneAndUpdate(
              { _id: apiJob._id, status: { $nin: ['COMPLETED', 'FAILED'] } },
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
                payload: { jobId: apiJob.jobId, taskId: apiJob.taskId, type: 'thumbnail', status: 'COMPLETED', imageUrl: apiJob.imageUrl },
                explicitWebhookUrl: apiJob.webhookUrl || null
              }).catch(() => {});
            }
          } else if (pollOut.parsed?.state === 'failed' || pollOut.parsed?.state === 'fail') {
            const failReason = pollOut.parsed.error || pollOut.parsed.failReason || 'Failed';
            const transition = await db.collection('api_jobs').findOneAndUpdate(
              { _id: apiJob._id, status: { $nin: ['COMPLETED', 'FAILED'] } },
              { $set: { status: 'FAILED', errorMessage: failReason, updatedAt: new Date().toISOString() } },
              { returnDocument: 'before' }
            );
            apiJob.status = 'FAILED';
            apiJob.errorMessage = failReason;
            if (transition) {
              await deliverDeveloperWebhook(db, {
                userId: apiJob.userId,
                email: apiJob.userEmail,
                eventName: 'job.failed',
                payload: { jobId: apiJob.jobId, taskId: apiJob.taskId, type: 'thumbnail', status: 'FAILED', errorMessage: failReason },
                explicitWebhookUrl: apiJob.webhookUrl || null
              }).catch(() => {});
            }
          }
        }
        return {
          statusCode: 200,
          headers: rateHeaders,
          body: JSON.stringify({
            success: true,
            jobId: apiJob.jobId,
            taskId: apiJob.taskId,
            type: apiJob.type,
            status: apiJob.status,
            imageUrl: apiJob.imageUrl || null,
            errorMessage: apiJob.errorMessage || null,
            creditCost: apiJob.creditCost ?? null
          })
        };
      }

      if (apiJob?.type === 'stock_studio' && apiJob.taskId) {
        if (apiJob.status !== 'COMPLETED' && apiJob.status !== 'FAILED') {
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

        if ((isDone || isFail) && apiJob.status !== 'COMPLETED' && apiJob.status !== 'FAILED') {
          const finalStatus = isDone ? 'COMPLETED' : 'FAILED';
          const transition = await db.collection('api_jobs').findOneAndUpdate(
            { _id: apiJob._id, status: { $nin: ['COMPLETED', 'FAILED'] } },
            { $set: { status: finalStatus, videoUrl, youtubeUrl, updatedAt: new Date().toISOString() } },
            { returnDocument: 'before' }
          );
          if (transition) {
            await deliverDeveloperWebhook(db, {
              userId: apiJob.userId,
              email: apiJob.userEmail,
              eventName: isDone ? 'job.completed' : 'job.failed',
              payload: { jobId: apiJob.jobId, taskId: apiJob.taskId, type: 'stock_studio', status: finalStatus, videoUrl, youtubeUrl },
              explicitWebhookUrl: apiJob.webhookUrl || null
            }).catch(() => {});
          }
        }

        return {
          statusCode: 200,
          headers: rateHeaders,
          body: JSON.stringify({
            success: true,
            jobId: apiJob.jobId,
            taskId: apiJob.taskId,
            type: 'stock_studio',
            status: isDone ? 'COMPLETED' : (isFail ? 'FAILED' : (resolvedStatusRaw || 'PROCESSING')),
            videoUrl,
            youtubeUrl,
            creditCost: apiJob.creditCost ?? null
          })
        };
      }

      // Check thread / template_generations (covers template, video_director, or direct threadId lookup)
      const targetThreadId = apiJob?.threadId || lookupId;
      const [threadDoc, tplDoc] = await Promise.all([
        db.collection('threads').findOne({ threadId: targetThreadId }),
        db.collection('template_generations').findOne({ threadId: targetThreadId })
      ]);

      const ownerId = threadDoc?.userId || tplDoc?.userId || apiJob?.userId;
      if (!threadDoc && !tplDoc && !apiJob) {
        return { statusCode: 404, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'JOB_NOT_FOUND' }) };
      }
      if (ownerId && String(ownerId) !== auth.userId && !isAdminRole) {
        return { statusCode: 403, headers: rateHeaders, body: JSON.stringify({ success: false, error: 'FORBIDDEN' }) };
      }

      return {
        statusCode: 200,
        headers: rateHeaders,
        body: JSON.stringify({
          success: true,
          jobId: apiJob?.jobId || lookupId,
          threadId: targetThreadId,
          type: apiJob?.type || (tplDoc ? 'template' : 'video_director'),
          status: threadDoc?.status || tplDoc?.status || apiJob?.status || 'PROCESSING',
          title: threadDoc?.title || tplDoc?.title || null,
          videoUrl: threadDoc?.videoUrl || tplDoc?.videoUrl || null,
          youtubeUrl: threadDoc?.youtubeUrl || tplDoc?.youtubeUrl || null,
          refunded: Boolean(tplDoc?.refunded),
          errorMessage: threadDoc?.errorMessage || tplDoc?.errorMessage || null,
          creditCost: tplDoc?.creditCost ?? apiJob?.creditCost ?? null,
          updatedAt: threadDoc?.updatedAt || tplDoc?.updatedAt || apiJob?.updatedAt || null
        })
      };
    }

    return {
      statusCode: 405,
      headers: rateHeaders,
      body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED' })
    };
  } catch (err) {
    console.error('[api-v1.js] Error:', err);
    return {
      statusCode: 500,
      headers: baseCors,
      body: JSON.stringify({ success: false, error: err.message || 'Internal API v1 error' })
    };
  }
};
