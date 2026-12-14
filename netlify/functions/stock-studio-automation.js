// Netlify Function: stock-studio-automation
// Path: /.netlify/functions/stock-studio-automation
// Bang AI — Fully Autonomous 24-Hour Stock Studio Video & YouTube Autopilot Engine
// Handles: Scheduled 24h cron execution, user automation configuration, topic queueing, pause/resume, and instant runs.

import { ObjectId } from 'mongodb';
import crypto from 'crypto';
import { getDb } from './db.js';
import { verifyToken, getFreshGoogleToken } from './google-oauth.js';
import { getN8nConfig } from './n8n-config.js';
import {
  authorizeStockStudioGeneration,
  settleStockStudioCompletion,
  atomicRefundCredits,
  acquireDistributedLock,
  releaseDistributedLock,
  signModalHeaders,
  verifyModalHmac,
  assertUserActive,
  findUserByIdentity,
  resolveUserPlanId,
  getPlanMeta,
  getBillingConfig,
  deliverDeveloperWebhook
} from './lib/billing-engine.js';
import { sanitizeSubtitleSettingsObject } from './lib/studio-settings.js';

const MODAL_SERVE_URL = 'https://cmpunktg--bangai-stock-studio-serve.modal.run';
const N8N_YOUTUBE_WEBHOOK_URL = process.env.N8N_YOUTUBE_WEBHOOK_URL || 'https://cmpunktg37.app.n8n.cloud/webhook/viral-shorts-ai-youtube-upload';

/**
 * Reconciles status, media URLs, and credit settlement/refunds for a Stock Studio task by querying Modal GPU cluster.
 */
export async function reconcileAutomationTaskStatus(db, autoDoc, modalBaseUrl = MODAL_SERVE_URL) {
  if (!autoDoc || !autoDoc.lastTaskId) return autoDoc;

  const secondaryUrl = modalBaseUrl.includes('cmpunktg1')
    ? 'https://cmpunktg--bangai-stock-studio-serve.modal.run'
    : 'https://cmpunktg1--bangai-stock-studio-serve.modal.run';
  const candidateUrls = [modalBaseUrl, secondaryUrl];

  try {
    let payload = null;
    for (const epBase of candidateUrls) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`${epBase}/api/bangai/task/${autoDoc.lastTaskId}`, {
          headers: signModalHeaders(''),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          payload = await res.json();
          break;
        }
      } catch (_) {}
    }

    if (payload) {
      const taskData = payload?.data || payload || {};
      const rawStatus = taskData.status || (taskData.state === 1 || taskData.state === 'complete' ? 'complete' : taskData.state);
      const isComplete = rawStatus === 'complete' || taskData.state === 1 || !!taskData.video_url;
      const isFailed = rawStatus === 'failed' || rawStatus === -1 || rawStatus === 'error';
      const ytUrl = taskData.youtube_url || taskData.youtubeUrl || '';
      const videoUrl = taskData.video_url || taskData.videoUrl || '';
      const taskDuration = Number(taskData.duration || 0) || null;

      const prevStatus = autoDoc.lastTaskStatus || '';
      const prevVideoUrl = autoDoc.lastVideoUrl || '';
      const prevYoutubeUrl = autoDoc.lastYoutubeUrl || '';
      const nextStatus = isComplete ? 'completed' : (rawStatus === 'processing' || rawStatus === 'rendering' ? 'rendering' : (isFailed ? 'failed' : rawStatus));
      const nextProgress = taskData.progress ?? (isComplete ? 100 : (isFailed ? 0 : 20));
      const nextStep = taskData.step || (isComplete ? 'Complete & Published' : (isFailed ? (taskData.error || 'Render failed') : ''));

      autoDoc.lastTaskStatus = nextStatus;
      autoDoc.lastTaskProgress = nextProgress;
      autoDoc.lastTaskStep = nextStep;
      if (videoUrl) autoDoc.lastVideoUrl = videoUrl;
      if (ytUrl) autoDoc.lastYoutubeUrl = ytUrl;

      if (isComplete || isFailed) {
        await settleStockStudioCompletion(db, {
          taskId: autoDoc.lastTaskId,
          status: isComplete ? 'complete' : 'failed',
          durationSeconds: taskDuration,
          errorReason: taskData.error || taskData.failed_stage || 'Modal worker task failed'
        }).catch(() => {});

        // Sync matching api_jobs document and fire webhook once upon terminal state
        const finalJobStatus = isComplete ? 'COMPLETED' : 'FAILED';
        const apiTransition = await db.collection('api_jobs').findOneAndUpdate(
          { taskId: autoDoc.lastTaskId, type: 'stock_studio', status: { $nin: ['COMPLETED', 'FAILED'] } },
          {
            $set: {
              status: finalJobStatus,
              videoUrl: videoUrl || null,
              youtubeUrl: ytUrl || null,
              updatedAt: new Date().toISOString()
            }
          },
          { returnDocument: 'before' }
        ).catch(() => null);
        if (apiTransition) {
          await deliverDeveloperWebhook(db, {
            userId: apiTransition.userId,
            email: apiTransition.userEmail,
            eventName: isComplete ? 'job.completed' : 'job.failed',
            payload: {
              jobId: apiTransition.jobId,
              taskId: autoDoc.lastTaskId,
              type: 'stock_studio',
              status: finalJobStatus,
              videoUrl: videoUrl || null,
              youtubeUrl: ytUrl || null
            },
            explicitWebhookUrl: apiTransition.webhookUrl || null
          }).catch(() => {});
        }
      }

      // Persist changes comparing against PRIOR values before autoDoc was mutated
      const updates = {};
      if (nextStatus && nextStatus !== prevStatus) updates.lastTaskStatus = nextStatus;
      if (nextProgress !== undefined && nextProgress !== autoDoc.lastTaskProgress) updates.lastTaskProgress = nextProgress;
      if (nextStep) updates.lastTaskStep = nextStep;
      if (ytUrl && ytUrl !== prevYoutubeUrl) updates.lastYoutubeUrl = ytUrl;
      if (videoUrl && videoUrl !== prevVideoUrl) updates.lastVideoUrl = videoUrl;

      const autoCol = db.collection('stock_studio_automations');
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = new Date();
        await autoCol.updateOne({ _id: autoDoc._id }, { $set: updates });
      }

      // Reconcile completedTopics matching this taskId
      if (Array.isArray(autoDoc.completedTopics) && autoDoc.completedTopics.length > 0) {
        let topicUpdated = false;
        const updatedCompleted = autoDoc.completedTopics.map(ct => {
          if (ct.taskId === autoDoc.lastTaskId) {
            const resolvedTopicStatus = isComplete ? 'completed' : (isFailed ? 'failed' : (ct.status || 'rendering'));
            if (
              ct.status !== resolvedTopicStatus ||
              (ytUrl && ct.youtubeUrl !== ytUrl) ||
              (videoUrl && ct.videoUrl !== videoUrl)
            ) {
              topicUpdated = true;
            }
            return {
              ...ct,
              status: resolvedTopicStatus,
              youtubeUrl: ytUrl || ct.youtubeUrl || null,
              videoUrl: videoUrl || ct.videoUrl || null
            };
          }
          return ct;
        });

        if (topicUpdated) {
          autoDoc.completedTopics = updatedCompleted;
          await autoCol.updateOne(
            { _id: autoDoc._id },
            { $set: { completedTopics: updatedCompleted } }
          );
        }
      }
    }
  } catch (err) {
    console.debug(`[stock-studio-automation] Task reconciliation notice for ${autoDoc.lastTaskId}:`, err.message);
  }

  return autoDoc;
}

/**
 * Dispatches a single autonomous Stock Studio video generation
 */
export async function executeStockStudioAutonomousRun(db, automation, isManualTrigger = false) {
  const userId = String(automation.userId || '');
  const userEmail = String(automation.userEmail || '').toLowerCase();

  // 1. Resolve User Document & Dynamic YouTube Tokens
  const userQuery = [
    { email: String(userEmail || '').toLowerCase() },
    { email: userEmail }
  ];
  if (userId) {
    userQuery.push({ id: userId }, { userId: userId }, { _id: userId });
    if (ObjectId.isValid(userId)) {
      try {
        userQuery.push({ _id: new ObjectId(userId) });
      } catch (_) {}
    }
  }

  const userDoc = await db.collection('users').findOne({
    $or: userQuery
  });

  if (!userDoc) {
    throw new Error(`User account for ${userEmail || userId} was not found.`);
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) {
    const bErr = new Error(activeCheck.message);
    bErr.code = activeCheck.error;
    bErr.statusCode = 403;
    throw bErr;
  }

  const resolvedUid = userDoc.id || userDoc._id?.toString() || userId;
  const resolvedEmail = String(userDoc.email || userEmail || '').toLowerCase();
  const autoLockKey = `stock_auto_${String(automation._id || resolvedUid)}`;
  const autoLock = await acquireDistributedLock(db, autoLockKey, 90000);
  if (!autoLock.acquired) {
    return { skipped: true, reason: 'LOCKED_BY_OTHER_RUNNER' };
  }

  try {

  // 2. Resolve YouTube Channel
  const channels = userDoc.youtubeChannels || [];
  let targetChannel = null;
  if (automation.selectedChannelId) {
    targetChannel = channels.find(c => c.channelId === automation.selectedChannelId);
  }
  if (!targetChannel) {
    targetChannel = channels.find(c => c.isDefault) || channels[0] || null;
  }

  let userYouTubeAccessToken = '';
  let userYouTubeChannelTitle = '';
  let userYouTubeChannelId = '';

  if (targetChannel && targetChannel.tokens) {
    try {
      userYouTubeAccessToken = await getFreshGoogleToken(targetChannel, 'youtubeChannels') || '';
      userYouTubeChannelTitle = targetChannel.channelTitle || targetChannel.title || '';
      userYouTubeChannelId = targetChannel.channelId || '';
    } catch (tokenErr) {
      console.warn(`[stock-studio-automation] Token refresh error for ${userEmail}:`, tokenErr.message);
    }
  }

  const autoUploadToYouTube = automation.autoUploadToYouTube !== false && !!userYouTubeAccessToken;

  // 3. Resolve Topic from upcoming topics queue
  let nextTopic = '';
  let updatedUpcomingTopics = [...(automation.upcomingTopics || [])];
  if (updatedUpcomingTopics.length > 0) {
    nextTopic = updatedUpcomingTopics.shift().trim();
  }
  if (!nextTopic) {
    nextTopic = automation.defaultTopic || 'Deep Mysteries of the Universe';
  }

  // 4. Resolve Active Modal Cluster URL
  const sysCol = db.collection('system_config');
  const modalDoc = await sysCol.findOne({ _id: 'modal_configuration' });
  const activeCluster = modalDoc?.activeCluster || 'cmpunktg';
  const modalUrl = activeCluster === 'cmpunktg1'
    ? 'https://cmpunktg1--bangai-stock-studio-serve.modal.run'
    : MODAL_SERVE_URL;

  // 5. Resolve n8n YouTube upload webhook
  const n8nCfg = await getN8nConfig();
  const youtubeWebhookUrl = n8nCfg.webhooks?.youtube_upload || N8N_YOUTUBE_WEBHOOK_URL;

  const settings = automation.settings || {};
  const isBangCredits = automation.creditMode !== 'byok';

  // Determine video language:
  // 1. Explicit from settings
  // 2. Or infer Hindi if voice name contains Hindi/🇮🇳
  // 3. Default to Hindi ('hi-IN')
  let videoLanguage = settings.video_language || '';
  if (!videoLanguage && (settings.voice_name || '').toLowerCase().includes('hindi')) {
    videoLanguage = 'hi-IN';
  }
  if (!videoLanguage) {
    videoLanguage = 'hi-IN';
  }

  // 6. Build Stock Studio Task Payload strictly using user's applied settings
  const taskPayload = {
    video_subject: nextTopic,
    video_language: videoLanguage,
    video_aspect: settings.video_aspect || '9:16',
    video_source: settings.video_source || 'pexels',
    voice_name: settings.voice_name || 'json2video:jU6FDipvScsl0aEFyDoh:Aravinda - Mysteriou - 🇮🇳 Hindi (Male)',
    voice_speed: Number(settings.voice_speed || settings.voice_rate) || 1.1,
    voice_rate: Number(settings.voice_speed || settings.voice_rate) || 1.1,
    llm_provider: settings.llm_provider || settings.script_engine || 'gemini',
    llm_model: settings.llm_model || settings.script_model || 'gemini-2.5-flash',
    paragraph_number: Number(settings.paragraph_number) || 2,
    subtitle_preset: settings.subtitle_preset || settings.subtitleSettings?.presetId || 'mrbeast-viral',
    subtitle_settings: sanitizeSubtitleSettingsObject(settings.subtitle_settings || settings.subtitleSettings) || null,
    font_name: settings.font_name || '',
    font_size: Number(settings.font_size) || 50,
    text_fore_color: settings.text_fore_color || '#FFE600',
    stroke_color: settings.stroke_color || '#000000',
    stroke_width: Number(settings.stroke_width) || 2.0,
    bgm_type: settings.bgm_type || (settings.bgm_url || settings.musicTrackUrl ? 'custom' : 'random'),
    bgm_url: settings.bgm_url || settings.musicTrackUrl || '',
    bgm_volume: Number(settings.bgm_volume) || 0.15,
    user_id: userDoc.id || userDoc._id?.toString() || userId,
    use_bangai_credits: isBangCredits,
    bang_api_credits: isBangCredits,
    use_bang_llm_credits: isBangCredits,
    use_bang_j2v_credits: isBangCredits,
    use_bang_voice_credits: isBangCredits,
    use_bang_material_credits: isBangCredits,
    auto_upload_youtube: autoUploadToYouTube,
    user_youtube_access_token: userYouTubeAccessToken,
    user_youtube_channel_title: userYouTubeChannelTitle,
    user_youtube_channel_id: userYouTubeChannelId,
    youtube_privacy: automation.youtubePrivacy || 'public',
    youtube_webhook_url: youtubeWebhookUrl
  };

  // 6.5 Authorize Stock Studio Dual-Mode, maxParagraphs, Concurrent Limit & Credits
  const jobRefId = `stk_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const requestedCreditMode = automation.creditMode === 'byok' ? 'byok' : 'bang_credits';
  const stkAuthz = await authorizeStockStudioGeneration(db, {
    userId: resolvedUid,
    email: resolvedEmail,
    creditMode: requestedCreditMode,
    settings,
    isAutopilot: !isManualTrigger && automation.status === 'ACTIVE',
    referenceId: jobRefId,
    source: isManualTrigger ? 'stock_manual' : 'stock_cron',
    metadata: { topic: nextTopic, modalCluster: activeCluster }
  });

  if (!stkAuthz.ok) {
    if (isManualTrigger) {
      const sErr = new Error(stkAuthz.message || 'Stock Studio generation blocked by plan or credit limit.');
      sErr.code = stkAuthz.error || 'BILLING_BLOCKED';
      sErr.statusCode = stkAuthz.statusCode || 402;
      throw sErr;
    } else {
      await db.collection('stock_studio_automations').updateOne(
        { _id: automation._id },
        {
          $set: { nextRunAt: new Date(Date.now() + 60 * 60 * 1000), updatedAt: new Date() },
          $push: {
            executionLogs: {
              $each: [{
                timestamp: new Date(),
                status: 'billing_deferred',
                message: `Scheduled run deferred: ${stkAuthz.message || stkAuthz.error}`
              }],
              $slice: -50
            }
          }
        }
      ).catch(() => {});
      return { deferred: true, reason: stkAuthz.error || 'BILLING_DEFERRED' };
    }
  }

  // 7. Dispatch to Modal GPU Cluster with secondary cluster failover & signed HMAC headers
  const backupModalUrl = activeCluster === 'cmpunktg1'
    ? 'https://cmpunktg--bangai-stock-studio-serve.modal.run'
    : 'https://cmpunktg1--bangai-stock-studio-serve.modal.run';
  const dispatchClusters = [modalUrl, backupModalUrl];

  let modalRes = null;
  let lastDispatchErr = null;
  for (const targetBase of dispatchClusters) {
    taskPayload.serve_base_url = targetBase;
    const serializedPayload = JSON.stringify(taskPayload);
    try {
      const candidateRes = await fetch(`${targetBase}/api/bangai/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...signModalHeaders(serializedPayload)
        },
        body: serializedPayload
      });
      if (candidateRes.ok || candidateRes.status < 500) {
        modalRes = candidateRes;
        break;
      }
      lastDispatchErr = new Error(`Modal GPU HTTP ${candidateRes.status} on ${targetBase}`);
      modalRes = candidateRes;
    } catch (err) {
      lastDispatchErr = err;
    }
  }

  if (!modalRes) {
    await atomicRefundCredits(db, {
      referenceId: jobRefId,
      userId: resolvedUid,
      email: resolvedEmail,
      reason: `Modal GPU network dispatch error: ${lastDispatchErr?.message || 'All clusters unreachable'}`
    }).catch(() => {});
    throw (lastDispatchErr || new Error('Modal GPU clusters unreachable'));
  }

  if (!modalRes.ok) {
    const errText = await modalRes.text().catch(() => '');
    await atomicRefundCredits(db, {
      referenceId: jobRefId,
      userId: resolvedUid,
      email: resolvedEmail,
      reason: `Modal GPU HTTP ${modalRes.status}`
    }).catch(() => {});
    throw new Error(`Modal render dispatch failed (${modalRes.status}): ${errText.slice(0, 200)}`);
  }

  const modalData = await modalRes.json();
  const taskId = modalData?.data?.task_id || modalData?.task_id || '';

  const now = new Date();
  if (taskId) {
    await db.collection('stock_studio_jobs').updateOne(
      { _id: taskId },
      {
        $set: {
          _id: taskId,
          taskId,
          userId: resolvedUid,
          userEmail: resolvedEmail,
          creditTxRef: jobRefId,
          creditMode: stkAuthz.creditMode || requestedCreditMode,
          creditCost: stkAuthz.creditCost,
          paragraphCount: Number(settings.paragraph_number) || 2,
          topic: nextTopic,
          status: 'dispatched',
          settled: false,
          createdAt: now,
          updatedAt: now
        }
      },
      { upsert: true }
    ).catch(() => {});
  }

  const nextRunAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const totalRuns = (Number(automation.totalRuns) || 0) + 1;

  // 8. Update Automation Document
  const autoCol = db.collection('stock_studio_automations');
  await autoCol.updateOne(
    { _id: automation._id },
    {
      $set: {
        upcomingTopics: updatedUpcomingTopics,
        lastRunAt: now,
        nextRunAt: nextRunAt,
        totalRuns: totalRuns,
        lastTaskId: taskId,
        lastTopic: nextTopic,
        updatedAt: now
      },
      $push: {
        completedTopics: {
          $each: [{
            topic: nextTopic,
            taskId: taskId,
            dispatchedAt: now,
            creditMode: stkAuthz.creditMode || requestedCreditMode,
            creditCost: stkAuthz.creditCost,
            autoUploadToYouTube,
            channelTitle: userYouTubeChannelTitle || null
          }],
          $slice: -100
        },
        executionLogs: {
          $each: [{
            timestamp: now,
            status: 'dispatched',
            topic: nextTopic,
            taskId: taskId,
            message: `Dispatched to Modal GPU (${stkAuthz.creditMode || requestedCreditMode}, ${stkAuthz.creditCost} Cr). YouTube Auto-Upload: ${autoUploadToYouTube ? `Active (${userYouTubeChannelTitle})` : 'Disabled'}. Trigger: ${isManualTrigger ? 'Manual Run Now' : '24h Autopilot'}`
          }],
          $slice: -50
        }
      }
    }
  );

  return {
    success: true,
    taskId,
    topic: nextTopic,
    remainingTopics: updatedUpcomingTopics.length,
    autoUploadToYouTube,
    channelTitle: userYouTubeChannelTitle,
    creditCost: stkAuthz.creditCost,
    creditMode: stkAuthz.creditMode,
    billing: stkAuthz.billing || null,
    nextRunAt
  };
  } finally {
    await releaseDistributedLock(db, autoLockKey, autoLock.ownerId);
  }
}

export async function handler(event, context) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-user-id',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: '' };
  }

  try {
    const db = await getDb();
    const autoCol = db.collection('stock_studio_automations');
    const usersCol = db.collection('users');

    // Resolve Authorization
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    let token = '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
    const verifiedUser = verifyToken(token);

    const queryParams = event.queryStringParameters || {};
    let reqBody = {};
    if (event.body) {
      try { reqBody = JSON.parse(event.body); } catch (_) {}
    }

    // =========================================================================
    // 0. CRON / SCHEDULED BACKGROUND RUNNER (Triggered by Netlify Schedule or Modal Cron)
    // =========================================================================
    const isCronTrigger =
      reqBody.action === 'cron-runner' ||
      reqBody.action === 'process-due' ||
      queryParams.action === 'cron-runner' ||
      queryParams.action === 'process-due' ||
      queryParams.cron === '1' ||
      event.headers?.['x-nf-event'] === 'schedule';

    if (isCronTrigger) {
      const cfg = await getBillingConfig(db);
      const expectedSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
      const incomingSecret = event.headers?.['x-cron-secret'] || event.headers?.['x-webhook-secret'] || event.headers?.['X-Cron-Secret'] || '';
      const isCronAdmin = verifiedUser && (verifiedUser.role === 'admin' || verifiedUser.role === 'master_admin');
      const isSignedModal = verifyModalHmac(event.headers, event.body || '').ok;
      const isAuthorizedStrict = Boolean(event._isInternalCron || incomingSecret === expectedSecret || isSignedModal || isCronAdmin);

      if (event.httpMethod === 'GET' && !isAuthorizedStrict) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'UNAUTHORIZED_CRON_TRIGGER', message: 'Cron trigger requires POST scheduler or secret auth.' })
        };
      }
      if (cfg.security?.enforceModalHmac && !isAuthorizedStrict) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'UNAUTHORIZED_CRON_TRIGGER', message: 'Modal/Cron signature verification failed.' })
        };
      }

      const globalLock = await acquireDistributedLock(db, 'cron_stock_studio_runner', 120000);
      if (!globalLock.acquired) {
        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, skipped: true, reason: 'CRON_LOCK_HELD' })
        };
      }

      try {
        const now = new Date();
        const dueAutomations = await autoCol.find({
          status: 'ACTIVE',
          nextRunAt: { $lte: now }
        }).toArray();

        console.log(`[stock-studio-automation] Cron trigger: found ${dueAutomations.length} due automations.`);
        const results = [];

        for (const item of dueAutomations) {
          try {
            const res = await executeStockStudioAutonomousRun(db, item, false);
            results.push({ id: item._id, email: item.userEmail, success: true, res });
          } catch (itemErr) {
            console.error(`[stock-studio-automation] Error processing ${item.userEmail}:`, itemErr.message);
            await autoCol.updateOne(
              { _id: item._id },
              {
                $push: {
                  executionLogs: {
                    $each: [{
                      timestamp: new Date(),
                      status: 'failed',
                      message: `Execution failed: ${itemErr.message}`
                    }],
                    $slice: -30
                  }
                }
              }
            );
            results.push({ id: item._id, email: item.userEmail, success: false, error: itemErr.message });
          }
        }

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            processedCount: dueAutomations.length,
            results
          })
        };
      } finally {
        await releaseDistributedLock(db, 'cron_stock_studio_runner', globalLock.ownerId);
      }
    }

    // Check task-completed Modal callback BEFORE user JWT gate (uses Modal HMAC when enabled)
    if (event.httpMethod === 'POST' && reqBody.action === 'task-completed') {
      const cfg = await getBillingConfig(db);
      if (cfg.security?.enforceModalHmac && !verifyModalHmac(event.headers, event.body || '').ok) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'UNAUTHORIZED_CALLBACK', message: 'Invalid Modal HMAC signature.' })
        };
      }

      const { taskId, youtubeUrl, videoUrl, status: cbStatus, duration, error: cbError } = reqBody;
      if (!taskId) {
        return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: 'Missing taskId' }) };
      }

      const now = new Date();
      const setFields = { updatedAt: now };
      if (youtubeUrl) setFields.lastYoutubeUrl = youtubeUrl;
      if (videoUrl) setFields.lastVideoUrl = videoUrl;
      if (cbStatus) setFields.lastTaskStatus = cbStatus === 'failed' ? 'failed' : 'completed';

      const settlement = await settleStockStudioCompletion(db, {
        taskId,
        status: cbStatus || 'complete',
        durationSeconds: Number(duration || 0) || null,
        errorReason: cbError || null
      }).catch(() => ({ ok: false }));

      const matched = await autoCol.findOne({
        $or: [{ lastTaskId: taskId }, { 'completedTopics.taskId': taskId }]
      });

      if (matched) {
        await autoCol.updateOne({ _id: matched._id }, { $set: setFields });
        await autoCol.updateOne(
          { _id: matched._id, 'completedTopics.taskId': taskId },
          {
            $set: {
              'completedTopics.$.status': settlement?.status || 'completed',
              'completedTopics.$.youtubeUrl': youtubeUrl || null,
              'completedTopics.$.videoUrl': videoUrl || null,
              ...(duration ? { 'completedTopics.$.durationSeconds': Number(duration) } : {}),
              ...(settlement?.overageCharged ? { 'completedTopics.$.overageCharged': settlement.overageCharged } : {}),
              ...(settlement?.refundedAmount ? { 'completedTopics.$.refundedAmount': settlement.refundedAmount } : {}),
              'completedTopics.$.completedAt': now
            }
          }
        );
      }

      const apiTransition = await db.collection('api_jobs').findOneAndUpdate(
        { taskId, type: 'stock_studio', status: { $nin: ['COMPLETED', 'FAILED'] } },
        {
          $set: {
            status: cbStatus === 'failed' ? 'FAILED' : 'COMPLETED',
            videoUrl: videoUrl || null,
            youtubeUrl: youtubeUrl || null,
            updatedAt: now.toISOString()
          }
        },
        { returnDocument: 'before' }
      ).catch(() => null);
      if (apiTransition) {
        await deliverDeveloperWebhook(db, {
          userId: apiTransition.userId,
          email: apiTransition.userEmail,
          eventName: cbStatus === 'failed' ? 'job.failed' : 'job.completed',
          payload: {
            jobId: apiTransition.jobId,
            taskId,
            type: 'stock_studio',
            status: cbStatus === 'failed' ? 'FAILED' : 'COMPLETED',
            videoUrl: videoUrl || null,
            youtubeUrl: youtubeUrl || null
          },
          explicitWebhookUrl: apiTransition.webhookUrl || null
        }).catch(() => {});
      }

      return {
        statusCode: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: true,
          settlement,
          message: `Task ${taskId} completion recorded successfully.`
        })
      };
    }

    // Interactive Stock Studio UI Billing Pre-Flight Authorization (JWT or signed Modal HMAC)
    if (event.httpMethod === 'POST' && reqBody.action === 'authorize-interactive') {
      const cfg = await getBillingConfig(db);
      const isSignedModal = verifyModalHmac(event.headers, event.body || '').ok;
      const authHeader = verifiedUser || (reqBody.token ? verifyToken(reqBody.token) : null);
      const reqUid = String(authHeader?.userId || authHeader?.id || (isSignedModal ? reqBody.userId : '') || '');
      const reqEmail = String(authHeader?.email || (isSignedModal ? reqBody.email : '') || '').toLowerCase();

      if (!authHeader && !(isSignedModal && (reqUid || reqEmail))) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Sign in required for interactive generation.' })
        };
      }
      if (cfg.security?.enforceModalHmac && !authHeader && !isSignedModal) {
        return { statusCode: 401, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'UNAUTHORIZED' }) };
      }

      const taskId = String(reqBody.taskId || `stk_ui_${Date.now()}`);
      const jobRefId = `stk_ui_${taskId}`;
      const creditMode = reqBody.creditMode === 'byok' ? 'byok' : 'bang_credits';
      const settings = reqBody.settings || {};

      const authz = await authorizeStockStudioGeneration(db, {
        userId: reqUid,
        email: reqEmail,
        creditMode,
        settings,
        isAutopilot: false,
        referenceId: jobRefId,
        source: 'stock_interactive',
        metadata: { taskId, paragraphCount: Number(settings.paragraph_number) || 2 }
      });

      if (!authz.ok) {
        return {
          statusCode: authz.statusCode || 402,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, ...authz })
        };
      }

      const now = new Date();
      await db.collection('stock_studio_jobs').updateOne(
        { _id: taskId },
        {
          $set: {
            _id: taskId,
            taskId,
            userId: reqUid,
            userEmail: reqEmail,
            creditTxRef: jobRefId,
            creditMode: authz.creditMode || creditMode,
            creditCost: authz.creditCost,
            paragraphCount: Number(settings.paragraph_number) || 2,
            topic: String(reqBody.topic || 'Interactive Stock Video'),
            status: 'dispatched',
            settled: false,
            createdAt: now,
            updatedAt: now
          }
        },
        { upsert: true }
      ).catch(() => {});

      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          creditMode: authz.creditMode,
          creditCost: authz.creditCost,
          shadowMode: Boolean(authz.shadowMode),
          billing: authz.billing || null
        })
      };
    }

    // Strict JWT Authentication for all User Actions (GET, save, toggle, run-now)
    const activeAuthUser = verifiedUser || (reqBody.token ? verifyToken(reqBody.token) : null);
    if (!activeAuthUser) {
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to access Stock Studio automation.' })
      };
    }

    const candidateEmail = (activeAuthUser.email || '').toLowerCase();
    const candidateUserId = String(activeAuthUser.userId || activeAuthUser.id || '');

    // Helper to find user document strictly by verified JWT identity
    const findUser = async () => findUserByIdentity(db, { userId: candidateUserId, email: candidateEmail });

    // =========================================================================
    // GET: Fetch User's Stock Studio Automation Document & YouTube Channels
    // =========================================================================
    if (event.httpMethod === 'GET') {
      const userDoc = await findUser();
      if (userDoc) {
        const activeCheck = assertUserActive(userDoc);
        if (!activeCheck.ok) {
          return {
            statusCode: 403,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
          };
        }
      }
      const effectiveEmail = (userDoc?.email || candidateEmail || '').toLowerCase();
      const effectiveUserId = userDoc?.id || userDoc?._id?.toString() || candidateUserId;

      let autoDoc = await autoCol.findOne({
        $or: [
          { userEmail: effectiveEmail },
          { userId: effectiveUserId }
        ]
      });

      if (!autoDoc) {
        const defaultDoc = {
          userId: effectiveUserId,
          userEmail: effectiveEmail,
          userName: userDoc?.name || effectiveEmail.split('@')[0],
          status: 'PAUSED',
          creditMode: 'bang_credits',
          upcomingTopics: [
            'Top 5 Unexplained Mysteries of Area 51',
            'Secrets of the Bermuda Triangle Flight 19',
            'Ancient Lost City Discovered Deep in Amazon'
          ],
          completedTopics: [],
          settings: {
            video_aspect: '9:16',
            video_source: 'pexels',
            script_engine: 'gemini',
            script_model: 'gemini-2.5-flash',
            voice_name: 'json2video:jU6FDipvScsl0aEFyDoh:Aravinda - Mysteriou - 🇮🇳 Hindi (Male)',
            voice_speed: 1.1,
            paragraph_number: 2,
            subtitle_preset: 'mrbeast-viral',
            font_size: 50,
            bgm_volume: 0.15,
            duration: 60
          },
          autoUploadToYouTube: true,
          youtubePrivacy: 'public',
          selectedChannelId: '',
          totalRuns: 0,
          executionLogs: [],
          createdAt: new Date(),
          updatedAt: new Date()
        };
        const insertRes = await autoCol.insertOne(defaultDoc);
        autoDoc = { ...defaultDoc, _id: insertRes.insertedId };
      }

      // Reconcile real-time status, media links & settlement for active/recent tasks from active Modal cluster
      const sysConfCol = db.collection('system_config');
      const modalCfgDoc = await sysConfCol.findOne({ _id: 'modal_configuration' });
      const activeClusterUrl = modalCfgDoc?.activeCluster === 'cmpunktg1'
        ? 'https://cmpunktg1--bangai-stock-studio-serve.modal.run'
        : MODAL_SERVE_URL;
      autoDoc = await reconcileAutomationTaskStatus(db, autoDoc, activeClusterUrl);

      // Fetch Connected YouTube Channels from user document
      const channels = (userDoc?.youtubeChannels || []).map(c => ({
        channelId: c.channelId,
        channelTitle: c.channelTitle || c.title || 'YouTube Channel',
        avatarUrl: c.avatarUrl || c.thumbnailUrl || '',
        subscriberCount: c.subscriberCount || '0',
        isDefault: !!c.isDefault,
        needsReconnect: !!c.tokens?.needsReconnect
      }));

      return {
        statusCode: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: true,
          automation: autoDoc,
          channels,
          hasChannel: channels.length > 0
        })
      };
    }

    // =========================================================================
    // POST: User & Scheduled Automation Actions
    // =========================================================================
    if (event.httpMethod === 'POST') {
      const action = reqBody.action || 'save';

      // ── User-specific Actions (save, toggle, run-now) ───────────────────────
      const userDoc = await findUser();
      if (userDoc) {
        const activeCheck = assertUserActive(userDoc);
        if (!activeCheck.ok) {
          return {
            statusCode: 403,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
          };
        }
      }
      const effectiveEmail = (userDoc?.email || candidateEmail || '').toLowerCase();
      const effectiveUserId = userDoc?.id || userDoc?._id?.toString() || candidateUserId;

      let autoDoc = await autoCol.findOne({
        $or: [
          { userEmail: effectiveEmail },
          { userId: effectiveUserId }
        ]
      });

      if (!autoDoc) {
        const newDoc = {
          userId: effectiveUserId,
          userEmail: effectiveEmail,
          userName: userDoc?.name || effectiveEmail.split('@')[0],
          status: 'PAUSED',
          creditMode: 'bang_credits',
          upcomingTopics: [],
          completedTopics: [],
          settings: {},
          autoUploadToYouTube: true,
          youtubePrivacy: 'public',
          totalRuns: 0,
          executionLogs: [],
          createdAt: new Date(),
          updatedAt: new Date()
        };
        const ins = await autoCol.insertOne(newDoc);
        autoDoc = { ...newDoc, _id: ins.insertedId };
      }

      // ── ACTION: SAVE ───────────────────────────────────────────────────────
      if (action === 'save') {
        const { upcomingTopics, settings, creditMode, selectedChannelId, autoUploadToYouTube, youtubePrivacy, status } = reqBody;
        const cfg = await getBillingConfig(db);
        const isEnforced = cfg.enforcementMode === 'enforced';
        const unlimited = Boolean(userDoc?.unlimitedCredits);
        const planMeta = getPlanMeta(cfg, resolveUserPlanId(userDoc));
        const stockPlan = planMeta.stockStudio || {};

        if (isEnforced && !unlimited) {
          if (creditMode === 'byok' && !stockPlan.allowByok) {
            return {
              statusCode: 403,
              headers: corsHeaders,
              body: JSON.stringify({ success: false, error: 'TIER_UPGRADE_REQUIRED', requiredPlan: 'starter', message: 'BYOK mode in Stock Studio unlocks on the Starter plan and above.' })
            };
          }
          const reqParas = Number(settings?.paragraph_number || 0);
          const maxParas = Math.max(1, Number(stockPlan.maxParagraphs ?? 2));
          if (reqParas > maxParas) {
            return {
              statusCode: 403,
              headers: corsHeaders,
              body: JSON.stringify({ success: false, error: 'TIER_LIMIT_EXCEEDED', limit: maxParas, message: `Your ${planMeta.name} plan allows up to ${maxParas} paragraphs per Stock Studio video.` })
            };
          }
          if (status === 'ACTIVE' && Number(planMeta.autopilot?.maxActiveSlots ?? 0) <= 0) {
            return {
              statusCode: 403,
              headers: corsHeaders,
              body: JSON.stringify({ success: false, error: 'TIER_UPGRADE_REQUIRED', requiredPlan: 'starter', message: 'Autonomous 24h Autopilot unlocks on the Starter plan and above.' })
            };
          }
        }

        const now = new Date();
        const updates = { updatedAt: now };

        if (Array.isArray(upcomingTopics)) {
          updates.upcomingTopics = upcomingTopics.map(t => String(t).trim()).filter(Boolean);
        }
        if (settings && typeof settings === 'object') {
          const cleanStk = { ...settings };
          if (cleanStk.subtitle_settings) {
            cleanStk.subtitle_settings = sanitizeSubtitleSettingsObject(cleanStk.subtitle_settings) || cleanStk.subtitle_settings;
          }
          if (cleanStk.subtitleSettings) {
            cleanStk.subtitleSettings = sanitizeSubtitleSettingsObject(cleanStk.subtitleSettings) || cleanStk.subtitleSettings;
          }
          updates.settings = { ...(autoDoc.settings || {}), ...cleanStk };
        }
        if (creditMode) updates.creditMode = creditMode;
        if (selectedChannelId !== undefined) updates.selectedChannelId = selectedChannelId;
        if (autoUploadToYouTube !== undefined) updates.autoUploadToYouTube = !!autoUploadToYouTube;
        if (youtubePrivacy) updates.youtubePrivacy = youtubePrivacy;
        if (status) {
          updates.status = status;
          if (status === 'ACTIVE' && !autoDoc.nextRunAt) {
            updates.nextRunAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
          }
        }

        await autoCol.updateOne({ _id: autoDoc._id }, { $set: updates });
        const updated = await autoCol.findOne({ _id: autoDoc._id });

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            automation: updated,
            message: 'Stock Studio automation settings saved successfully!'
          })
        };
      }

      // ── ACTION: TOGGLE STATUS (ACTIVE / PAUSED) ───────────────────────────
      if (action === 'toggle') {
        const newStatus = autoDoc.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
        if (newStatus === 'ACTIVE' && userDoc && !userDoc.unlimitedCredits) {
          const cfg = await getBillingConfig(db);
          if (cfg.enforcementMode === 'enforced') {
            const pMeta = getPlanMeta(cfg, resolveUserPlanId(userDoc));
            if (Number(pMeta.autopilot?.maxActiveSlots ?? 0) <= 0) {
              return {
                statusCode: 403,
                headers: corsHeaders,
                body: JSON.stringify({
                  success: false,
                  error: 'TIER_UPGRADE_REQUIRED',
                  requiredPlan: 'starter',
                  message: 'Stock Studio 24h Autopilot unlocks on the Starter plan and above.'
                })
              };
            }
          }
        }
        const now = new Date();
        const nextRunAt = newStatus === 'ACTIVE' ? new Date(now.getTime() + 24 * 60 * 60 * 1000) : null;

        await autoCol.updateOne(
          { _id: autoDoc._id },
          {
            $set: {
              status: newStatus,
              nextRunAt,
              updatedAt: now
            },
            $push: {
              executionLogs: {
                $each: [{
                  timestamp: now,
                  status: 'status_change',
                  message: `User switched automation to ${newStatus}.`
                }],
                $slice: -30
              }
            }
          }
        );

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            status: newStatus,
            message: `Stock Studio Automation is now ${newStatus === 'ACTIVE' ? 'ACTIVE (generating every 24 hours)' : 'PAUSED'}.`
          })
        };
      }

      // ── ACTION: RUN NOW (Instant Test / Dispatch) ─────────────────────────
      if (action === 'run-now') {
        const isTransient = Boolean(reqBody.transient);
        const runtimeAutoDoc = {
          ...autoDoc,
          settings: { ...(autoDoc.settings || {}), ...(reqBody.settings && typeof reqBody.settings === 'object' ? reqBody.settings : {}) },
          upcomingTopics: Array.isArray(autoDoc.upcomingTopics) ? [...autoDoc.upcomingTopics] : []
        };
        const persistentUpdates = {};

        if (Array.isArray(reqBody.upcomingTopics) && reqBody.upcomingTopics.length > 0) {
          const cleanTopics = reqBody.upcomingTopics.map(t => String(t).trim()).filter(Boolean);
          runtimeAutoDoc.upcomingTopics = cleanTopics;
          if (!isTransient) persistentUpdates.upcomingTopics = cleanTopics;
        }
        if (!isTransient && reqBody.settings && typeof reqBody.settings === 'object') {
          persistentUpdates.settings = runtimeAutoDoc.settings;
        }
        if (reqBody.creditMode) {
          runtimeAutoDoc.creditMode = reqBody.creditMode;
          if (!isTransient) persistentUpdates.creditMode = reqBody.creditMode;
        }
        if (reqBody.autoUploadToYouTube !== undefined) {
          runtimeAutoDoc.autoUploadToYouTube = !!reqBody.autoUploadToYouTube;
          if (!isTransient) persistentUpdates.autoUploadToYouTube = !!reqBody.autoUploadToYouTube;
        }
        if (reqBody.selectedChannelId !== undefined) {
          runtimeAutoDoc.selectedChannelId = reqBody.selectedChannelId;
          if (!isTransient) persistentUpdates.selectedChannelId = reqBody.selectedChannelId;
        }

        // Push specific topic to front for runtime dispatch without clobbering saved queue if transient
        if (reqBody.topic && String(reqBody.topic).trim()) {
          const customTopic = String(reqBody.topic).trim();
          runtimeAutoDoc.upcomingTopics = [customTopic, ...(runtimeAutoDoc.upcomingTopics || [])];
        }

        // Dispatch & enforce billing BEFORE mutating persistent user automation config
        const runResult = await executeStockStudioAutonomousRun(db, runtimeAutoDoc, true);
        if (runResult?.skipped) {
          return {
            statusCode: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'EXECUTION_IN_PROGRESS',
              message: 'A Stock Studio dispatch is already in progress. Please wait a moment.'
            })
          };
        }

        if (!isTransient && Object.keys(persistentUpdates).length > 0) {
          persistentUpdates.updatedAt = new Date();
          await autoCol.updateOne({ _id: autoDoc._id }, { $set: persistentUpdates });
        }
        const refreshed = await autoCol.findOne({ _id: autoDoc._id });

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            ...runResult,
            automation: refreshed,
            message: `🚀 Video for "${runResult.topic}" successfully dispatched to Bang AI Cloud Compute! YouTube Auto-Upload: ${runResult.autoUploadToYouTube ? 'Active' : 'Disabled'}.`
          })
        };
      }

      return {
        statusCode: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: `Unknown action: ${action}` })
      };
    }

    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  } catch (err) {
    console.error('[stock-studio-automation] Error:', err);
    return {
      statusCode: err.statusCode && [400, 401, 402, 403, 409, 429].includes(err.statusCode) ? err.statusCode : 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: false, error: err.code || err.message, message: err.message })
    };
  }
}
