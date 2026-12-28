// Netlify Function: template-automation
// Path: /.netlify/functions/template-automation
// Bang AI — Fully Autonomous 24-Hour AI Template Video & YouTube Autopilot Engine
// Handles: Scheduled 24h cron execution, user automation configuration, topic queueing, pause/resume, and instant runs.

import { ObjectId } from 'mongodb';
import { getDb } from './db.js';
import { verifyToken, getFreshGoogleToken } from './google-oauth.js';
import { getN8nConfig } from './n8n-config.js';
import {
  getUserTemplateQuota,
  resolveTemplateGovernance,
  computeEffectiveNextRun,
  wakeQuotaDeferredAutomations
} from './template-quota.js';
import { getDirectExecutionStatus, getLatestWorkflowExecutions } from './n8n-checker.js';
import {
  authorizeTemplateGeneration,
  reconcileGenerationRefund,
  acquireDistributedLock,
  releaseDistributedLock,
  findUserByIdentity,
  assertUserActive,
  resolveUserPlanId,
  getPlanMeta,
  getBillingConfig,
  getModalCinemaSecret
} from './lib/billing-engine.js';
import { resolveTemplateExecutionSettings, sanitizeSubtitleSettingsObject } from './lib/studio-settings.js';
import { resolveVoiceModel, parseAudioTagsFlag } from './lib/voice-tiers.js';

function resolveWorkflowId(n8nCfg, templateId) {
  const pw = n8nCfg?.productionWorkflows || {};
  const map = {
    'world-mysteries': pw.worldMysteries || '4mPz7jVbayTXDDyT',
    'last-24-hours': pw.last24Hours || 'XWhfsut7demFWBH4',
    '3am-horror': pw.horror3am || 'TX75gJoHbehKfXKE',
    'time-travel-influencer': pw.timeTravelInfluencer || 'Ce1W6UXDQ55lZxdL',
    'family-micro-drama': pw.familyMicroDrama || '3vHrJytq52J2O5mb',
    'islamic-stories-hindi': pw.islamicStoriesHindi || 'aMkhEhvtjm0vL4Ke',
    'islamic-stories-60s': pw.islamicStories60s || '7obh7Mrn5oRb4x55',
    'islamic-stories-60s-cinema': pw.islamicStories60sCinema || 'NlObKwtAYFxRE5ak',
    'what-actually-happens': pw.whatActuallyHappens || 'pNxOvAeGVWWpxJS2',
    'could-you-survive': pw.couldYouSurvive || 'ErSE0VJUr7zV8eFk',
    'kannada-survival-science': pw.kannadaSurvivalScience || 'om7i5TDJx2j5TWHg',
    'kannada-epic-mythology': pw.kannadaEpicMythology || 'u9AMBoaPMOhOMmNm'
  };
  return map[templateId] || null;
}

export function normalizeScheduleTime(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '09:00';
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function normalizeTimezone(raw) {
  const tz = String(raw || '').trim() || 'Asia/Kolkata';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'UTC';
  }
}

function getZonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(date);
  const map = {};
  for (const p of parts) map[p.type] = Number(p.value);
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second
  };
}

function zonedWallTimeToUtc(year, month, day, hour, minute, timeZone) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const p = getZonedParts(new Date(utcGuess), timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0);
  const offsetMs = asUtc - utcGuess;
  let candidate = utcGuess - offsetMs;
  // Refine once around DST transitions
  const p2 = getZonedParts(new Date(candidate), timeZone);
  const asUtc2 = Date.UTC(p2.year, p2.month - 1, p2.day, p2.hour, p2.minute, 0, 0);
  const diff = Date.UTC(year, month - 1, day, hour, minute, 0, 0) - asUtc2;
  return new Date(candidate + diff);
}

/**
 * Computes an anchored UTC nextRunAt timestamp for a user's selected daily time & timezone.
 * Prevents cumulative cron drift across days.
 */
export function computeNextScheduledRun({
  scheduleTime = '09:00',
  timezone = 'Asia/Kolkata',
  intervalHours = 24,
  fromDate = new Date(),
  advanceNextCycle = false
} = {}) {
  const now = fromDate instanceof Date ? fromDate : new Date(fromDate);
  const hrs = Number(intervalHours) || 24;
  const tz = normalizeTimezone(timezone);
  const cleanTime = normalizeScheduleTime(scheduleTime);
  const [targetHour, targetMin] = cleanTime.split(':').map(Number);

  if (hrs < 24) {
    return new Date(now.getTime() + hrs * 60 * 60 * 1000);
  }

  const localNow = getZonedParts(now, tz);
  const todayTarget = zonedWallTimeToUtc(localNow.year, localNow.month, localNow.day, targetHour, targetMin, tz);
  const dayStep = Math.max(1, Math.round(hrs / 24));

  if (advanceNextCycle) {
    // Anchor next day cleanly to scheduleTime in user's timezone (even if triggered slightly early via cron grace)
    const daysToAdd = todayTarget.getTime() > now.getTime() + 12 * 60 * 60 * 1000 ? 0 : dayStep;
    const baseUtc = Date.UTC(localNow.year, localNow.month - 1, localNow.day + daysToAdd);
    const dNext = new Date(baseUtc);
    return zonedWallTimeToUtc(dNext.getUTCFullYear(), dNext.getUTCMonth() + 1, dNext.getUTCDate(), targetHour, targetMin, tz);
  }

  // Initial activation / resume: run today if target time is still >60s away, otherwise tomorrow
  if (todayTarget.getTime() > now.getTime() + 60 * 1000) {
    return todayTarget;
  }
  const dTomorrow = new Date(Date.UTC(localNow.year, localNow.month - 1, localNow.day + dayStep));
  return zonedWallTimeToUtc(dTomorrow.getUTCFullYear(), dTomorrow.getUTCMonth() + 1, dTomorrow.getUTCDate(), targetHour, targetMin, tz);
}

function buildUserScopeFilter(userId, userEmail) {
  const ors = [];
  if (userId) ors.push({ userId: String(userId) });
  if (userEmail) ors.push({ userEmail: String(userEmail).toLowerCase() });
  return ors.length > 0 ? { $or: ors } : { userEmail: '__none__' };
}

function buildOwnedAutomationFilter(automationId, userId, userEmail) {
  const scope = buildUserScopeFilter(userId, userEmail);
  try {
    const oid = new ObjectId(String(automationId));
    return { _id: oid, ...scope };
  } catch {
    return { _id: String(automationId), ...scope };
  }
}

const PENDING_HISTORY_STATES = new Set(['dispatched', 'started', 'GENERATING', 'GENERATING_SCENES', 'RENDERING_VIDEO', 'UPLOADING', 'UPLOADING_YOUTUBE', 'processing', '']);
const FAILURE_HISTORY_STATES = new Set(['FAILED', 'failed', 'RENDER_FAILED', 'EXECUTION_TIMEOUT', 'UPLOAD_FAILED', 'error']);
const STALL_TIMEOUT_MS = 120 * 60 * 1000;

/** Reconciles topicsHistory statuses against threads, template_generations, pipeline execution state, and 2h timeouts. */
export async function reconcileAutomationHistory(db, autoDoc) {
  if (!autoDoc || !Array.isArray(autoDoc.topicsHistory) || autoDoc.topicsHistory.length === 0) {
    return autoDoc;
  }

  const threadIds = autoDoc.topicsHistory.map(h => h?.threadId).filter(Boolean);
  if (threadIds.length === 0) return autoDoc;

  const [threads, gens, n8nCfg] = await Promise.all([
    db.collection('threads').find({ threadId: { $in: threadIds } }).toArray().catch(() => []),
    db.collection('template_generations').find({ threadId: { $in: threadIds } }).toArray().catch(() => []),
    getN8nConfig().catch(() => ({}))
  ]);

  const threadMap = new Map(threads.map(t => [t.threadId, t]));
  const genMap = new Map(gens.map(g => [g.threadId, g]));
  const wfExecCache = new Map();
  let probesUsed = 0;
  let needsDbPersist = false;
  let resolvedAnyRefund = false;
  const nowMs = Date.now();

  const updatedHistoryReversed = [];
  for (let idx = autoDoc.topicsHistory.length - 1; idx >= 0; idx--) {
    const h = autoDoc.topicsHistory[idx];
    const thr = h.threadId ? threadMap.get(h.threadId) : null;
    const gen = h.threadId ? genMap.get(h.threadId) : null;

    let resolvedStatus = h.status || 'dispatched';
    if (thr?.status && (!PENDING_HISTORY_STATES.has(thr.status) || PENDING_HISTORY_STATES.has(resolvedStatus))) {
      resolvedStatus = thr.status;
    }
    if (gen?.status && ['failed', 'FAILED', 'EXECUTION_TIMEOUT'].includes(gen.status) && PENDING_HISTORY_STATES.has(resolvedStatus)) {
      resolvedStatus = 'FAILED';
    }
    if (thr?.uploadStatus === 'FAILED' || gen?.uploadStatus === 'FAILED') {
      resolvedStatus = 'UPLOAD_FAILED';
    }

    let videoUrl = thr?.videoUrl || thr?.story?.videoUrl || gen?.videoUrl || h.videoUrl || null;
    let youtubeUrl = thr?.youtubeUrl || thr?.story?.youtubeUrl || gen?.youtubeUrl || h.youtubeUrl || null;
    let errorMessage = thr?.errorMessage || thr?.detailedError || thr?.youtubeError || gen?.errorMessage || h.errorMessage || null;
    let uploadStatus = thr?.uploadStatus || gen?.uploadStatus || h.uploadStatus || (youtubeUrl ? 'UPLOADED' : null);

    if (youtubeUrl && !FAILURE_HISTORY_STATES.has(resolvedStatus) && uploadStatus !== 'FAILED') {
      resolvedStatus = 'COMPLETED';
      uploadStatus = 'UPLOADED';
    }

    const executedAtMs = h.executedAt ? new Date(h.executedAt).getTime() : 0;
    const ageMs = executedAtMs > 0 ? Math.max(0, nowMs - executedAtMs) : 0;

    // Active n8n failure & timeout detection for recent pending runs without output
    if (!youtubeUrl && !videoUrl && PENDING_HISTORY_STATES.has(resolvedStatus) && ageMs > 20 * 1000) {
      const wfId = h.workflowId || thr?.workflowId || resolveWorkflowId(n8nCfg, h.templateId || autoDoc.templateId);

      // Probe n8n directly for latest few unresolved runs within 48h
      if (wfId && probesUsed < 3 && ageMs < 48 * 60 * 60 * 1000) {
        probesUsed++;
        try {
          let recentExecs = wfExecCache.get(wfId);
          if (!recentExecs) {
            recentExecs = await getLatestWorkflowExecutions(wfId, 10);
            wfExecCache.set(wfId, recentExecs || []);
          }
          const matchedExec = (recentExecs || []).find(ex => {
            const stMs = new Date(ex.startedAt).getTime();
            return Math.abs(stMs - executedAtMs) < 120 * 1000;
          });
          if (matchedExec && ['error', 'crashed', 'canceled'].includes(String(matchedExec.status || '').toLowerCase())) {
            const execDetail = await getDirectExecutionStatus(matchedExec.id).catch(() => null);
            const rawErr = execDetail?.error?.message || `Bang AI pipeline execution ${matchedExec.id} ${matchedExec.status}`;
            resolvedStatus = matchedExec.status === 'canceled' ? 'CANCELLED' : 'FAILED';
            errorMessage = errorMessage || rawErr;
            if (h.threadId) {
              resolvedAnyRefund = true;
              await Promise.all([
                db.collection('threads').updateOne(
                  { threadId: h.threadId },
                  { $set: { status: resolvedStatus, errorMessage, detailedError: rawErr, executionId: matchedExec.id, updatedAt: new Date() } }
                ).catch(() => { }),
                db.collection('template_generations').updateMany(
                  { threadId: h.threadId },
                  { $set: { status: 'failed', errorMessage, refunded: true, updatedAt: new Date() } }
                ).catch(() => { }),
                reconcileGenerationRefund(db, { threadId: h.threadId, reason: `Autopilot n8n error reconciliation: ${rawErr}` }).catch(() => { })
              ]);
            }
          }
        } catch (probeErr) {
          console.warn('[template-automation] History n8n probe notice:', probeErr.message);
        }
      }

      // 2-hour stall guard when pipeline never completed or called back
      if (PENDING_HISTORY_STATES.has(resolvedStatus) && ageMs > STALL_TIMEOUT_MS) {
        resolvedStatus = 'EXECUTION_TIMEOUT';
        errorMessage = errorMessage || 'Generation did not finish within 2 hours (timed out or errored before callback).';
        if (h.threadId) {
          resolvedAnyRefund = true;
          await Promise.all([
            db.collection('threads').updateOne(
              { threadId: h.threadId, status: { $in: ['started', 'GENERATING', 'GENERATING_SCENES', 'RENDERING_VIDEO', 'dispatched'] } },
              { $set: { status: 'EXECUTION_TIMEOUT', errorMessage, updatedAt: new Date() } }
            ).catch(() => { }),
            db.collection('template_generations').updateMany(
              { threadId: h.threadId, status: { $nin: ['COMPLETED', 'failed', 'FAILED'] } },
              { $set: { status: 'failed', errorMessage, refunded: true, updatedAt: new Date() } }
            ).catch(() => { }),
            reconcileGenerationRefund(db, { threadId: h.threadId, reason: 'Autopilot 2h stall timeout auto-refund' }).catch(() => { })
          ]);
        }
      }
    }

    const enriched = {
      ...h,
      videoUrl,
      youtubeUrl,
      status: resolvedStatus,
      uploadStatus,
      ...(errorMessage ? { errorMessage } : {})
    };
    if (
      enriched.status !== h.status ||
      enriched.youtubeUrl !== h.youtubeUrl ||
      enriched.videoUrl !== h.videoUrl ||
      enriched.errorMessage !== h.errorMessage ||
      enriched.uploadStatus !== h.uploadStatus
    ) {
      needsDbPersist = true;
    }
    updatedHistoryReversed.push(enriched);
  }

  const updatedHistory = updatedHistoryReversed.reverse();

  if (needsDbPersist && autoDoc._id) {
    await db.collection('template_automations').updateOne(
      { _id: autoDoc._id },
      { $set: { topicsHistory: updatedHistory } }
    ).catch(() => { });
  }

  if (resolvedAnyRefund) {
    await wakeQuotaDeferredAutomations(db, {
      userId: autoDoc.userId,
      userEmail: autoDoc.userEmail,
      reason: 'quota_reconcile_refund_unlocked'
    });
  }

  return {
    ...autoDoc,
    id: autoDoc._id ? String(autoDoc._id) : autoDoc.id,
    scheduleTime: normalizeScheduleTime(autoDoc.scheduleTime),
    timezone: normalizeTimezone(autoDoc.timezone),
    topicsHistory: updatedHistory
  };
}

// Default n8n Cloud Webhook endpoints for autonomous templates
const TEMPLATE_WEBHOOKS = {
  'world-mysteries': 'https://cmpunktg39.app.n8n.cloud/webhook/template-world-mysteries',
  'last-24-hours': 'https://cmpunktg39.app.n8n.cloud/webhook/template-last-24-hours',
  '3am-horror': 'https://cmpunktg39.app.n8n.cloud/webhook/template-3am-horror',
  'time-travel-influencer': 'https://cmpunktg39.app.n8n.cloud/webhook/template-time-travel-influencer',
  'family-micro-drama': 'https://cmpunktg39.app.n8n.cloud/webhook/ghar-ki-kahani',
  'islamic-stories-hindi': 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-hindi',
  'islamic-stories-60s': 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s',
  'islamic-stories-60s-cinema': process.env.N8N_WEBHOOK_ISLAMIC_STORIES_60S_CINEMA || 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s-cinema',
  'what-actually-happens': 'https://cmpunktg39.app.n8n.cloud/webhook/what-actually-happens',
  'could-you-survive': process.env.N8N_COULD_YOU_SURVIVE_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/could-you-survive-45s',
  'kannada-survival-science': process.env.N8N_WEBHOOK_KANNADA_SURVIVAL_SCIENCE || process.env.N8N_KANNADA_SURVIVAL_SCIENCE_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-survival-science-45s',
  'kannada-epic-mythology': process.env.N8N_WEBHOOK_KANNADA_EPIC_MYTHOLOGY || process.env.N8N_KANNADA_EPIC_MYTHOLOGY_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-epic-mythology-45s'
};

const TEMPLATE_META = {
  'world-mysteries': {
    name: 'World Mysteries & Paranormal [5 Direct Video Scenes - 75s]',
    title: 'World Mysteries & Paranormal [Autopilot]',
    musicId: 'mystery2',
    visualStyle: 'Dark Cinematic Mystery',
    language: 'English'
  },
  'last-24-hours': {
    name: 'Last 24 Hours [5 Direct Video Scenes - 75s]',
    title: 'Last 24 Hours [Autopilot]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic',
    language: 'Hinglish'
  },
  '3am-horror': {
    name: '3-AM Horror [5 Direct Video Scenes - 75s]',
    title: '3-AM Horror [Autopilot]',
    musicId: 'mystery2',
    visualStyle: 'Dark Horror Cinematic',
    language: 'Hinglish'
  },
  'time-travel-influencer': {
    name: 'Time Travel Influencer [5 Direct Video Scenes - 75s]',
    title: 'Time Travel Influencer [Autopilot]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic',
    language: 'Hindi'
  },
  'family-micro-drama': {
    name: 'Ghar Ki Kahani - Family Drama - Webhook Based',
    title: 'Ghar Ki Kahani [Autopilot]',
    musicId: 'cinematic',
    visualStyle: 'Realistic Live-Action Micro-Drama',
    language: 'Hindi'
  },
  'islamic-stories-hindi': {
    name: 'ISLAMIC STORIES-HINDI [5 Direct Video Scenes - 75s] - Webhook Based',
    title: 'Islamic Stories [Autopilot]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic Historical',
    language: 'Hindi'
  },
  'islamic-stories-60s': {
    name: 'Islamic Stories 60s [Hindi]',
    title: 'Islamic Stories 60s [Autopilot]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic Historical',
    language: 'Hindi'
  },
  'islamic-stories-60s-cinema': {
    name: 'ZIKR-E-MOJIZA FILM-GRADE [4 Direct Video Scenes - 60s] - Webhook Based',
    title: 'Islamic Stories 60s — Film-Grade Cinema [Autopilot]',
    voiceId: 'MbS9nsh44HIwAcjGIOe2',
    elevenLabsVoiceId: 'MbS9nsh44HIwAcjGIOe2',
    voiceName: 'Aaditya K / Zurqan (Calm Deep)',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.06,
    enableAudioTags: false,
    musicId: 'none',
    musicVolume: 0,
    subtitleStyle: 'none',
    privacyStatus: 'private',
    visualStyle: 'Live-Action IMAX 65mm Historical Epic Cinema (24fps)',
    language: 'Hindi'
  },
  'what-actually-happens': {
    name: 'WHAT ACTUALLY HAPPENS [4 Direct Video Scenes - 45s] - Webhook Based',
    title: 'What Actually Happens [Autopilot]',
    musicId: 'synth',
    visualStyle: 'Photorealistic 3D Scientific Simulation',
    language: 'English'
  },
  'could-you-survive': {
    name: 'COULD YOU SURVIVE [4 Direct Video Scenes - 45s] - Webhook Based',
    title: 'Could You Survive? [Autopilot]',
    voiceId: 'laTmoAT4stwoPzthxjZT',
    elevenLabsVoiceId: 'laTmoAT4stwoPzthxjZT',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.10,
    enableAudioTags: false,
    musicId: 'ambient',
    musicVolume: 0.09,
    subtitleStyle: 'zack-d-clean',
    visualStyle: 'Stylized 3D CGI Blender Animation (Tactical Survival)',
    language: 'English'
  },
  'kannada-survival-science': {
    name: 'KANNADA SURVIVAL & SCIENCE [4 Direct Video Scenes - 45s] - Webhook Based',
    title: 'Kannada Survival & Science [Autopilot]',
    voiceId: 'ZP395Tqu6ul3fSRx4wAj',
    elevenLabsVoiceId: 'ZP395Tqu6ul3fSRx4wAj',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.08,
    enableAudioTags: false,
    musicId: 'ambient',
    musicVolume: 0.09,
    subtitleStyle: 'kannada-survival-pop',
    visualStyle: 'Stylized 3D CGI Blender Animation (Survival & Science Physics)',
    language: 'Kannada'
  },
  'kannada-epic-mythology': {
    name: 'KANNADA EPIC MYTHOLOGY & PURANAS [4 Direct Video Scenes - 45s] - Webhook Based',
    title: 'Kannada Epic Mythology & Puranas [Autopilot]',
    voiceId: 'ZP395Tqu6ul3fSRx4wAj',
    elevenLabsVoiceId: 'ZP395Tqu6ul3fSRx4wAj',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.08,
    enableAudioTags: false,
    musicId: 'epic',
    musicTrackUrl: 'https://bangai.netlify.app/music/epic.mp3',
    musicVolume: 0.09,
    subtitleStyle: 'kannada-survival-pop',
    visualStyle: 'Epic Cinematic 3D Mythological CGI (Mahabharata & Puranas)',
    language: 'Kannada'
  }
};

/**
 * Dispatches a single autonomous video generation for a given automation doc
 */
export async function executeAutonomousRun(db, automation, isManualTrigger = false, hostHeader = 'bangai.netlify.app') {
  const userId = String(automation.userId || '');
  const userEmail = String(automation.userEmail || '').toLowerCase();
  const templateId = automation.templateId || 'world-mysteries';

  // 1. Resolve Dynamic n8n Webhook & Admin Template Governance
  const [n8nCfg, tplGov] = await Promise.all([
    getN8nConfig(),
    resolveTemplateGovernance(db, templateId)
  ]);
  const dynamicWebhooks = {
    'world-mysteries': n8nCfg.webhooks?.template_world_mysteries || TEMPLATE_WEBHOOKS['world-mysteries'],
    'last-24-hours': n8nCfg.webhooks?.template_last_24_hours || TEMPLATE_WEBHOOKS['last-24-hours'],
    '3am-horror': n8nCfg.webhooks?.template_3am_horror || TEMPLATE_WEBHOOKS['3am-horror'],
    'time-travel-influencer': n8nCfg.webhooks?.template_time_travel_influencer || n8nCfg.webhooks?.timeTravelInfluencer || TEMPLATE_WEBHOOKS['time-travel-influencer'],
    'family-micro-drama': n8nCfg.webhooks?.template_family_micro_drama || n8nCfg.webhooks?.familyMicroDrama || TEMPLATE_WEBHOOKS['family-micro-drama'],
    'islamic-stories-hindi': n8nCfg.webhooks?.template_islamic_stories || n8nCfg.webhooks?.islamicStoriesHindi || n8nCfg.webhooks?.islamicStories || TEMPLATE_WEBHOOKS['islamic-stories-hindi'],
    'islamic-stories-60s': n8nCfg.webhooks?.template_islamic_stories_60s || n8nCfg.webhooks?.islamicStories60s || TEMPLATE_WEBHOOKS['islamic-stories-60s'],
    'islamic-stories-60s-cinema': process.env.N8N_WEBHOOK_ISLAMIC_STORIES_60S_CINEMA || n8nCfg.webhooks?.template_islamic_stories_60s_cinema || n8nCfg.webhooks?.islamicStories60sCinema || TEMPLATE_WEBHOOKS['islamic-stories-60s-cinema'],
    'what-actually-happens': n8nCfg.webhooks?.template_what_actually_happens || n8nCfg.webhooks?.whatActuallyHappens || TEMPLATE_WEBHOOKS['what-actually-happens'],
    'could-you-survive': process.env.N8N_COULD_YOU_SURVIVE_WEBHOOK_URL || n8nCfg.webhooks?.template_could_you_survive || n8nCfg.webhooks?.couldYouSurvive || TEMPLATE_WEBHOOKS['could-you-survive'],
    'kannada-survival-science': process.env.N8N_WEBHOOK_KANNADA_SURVIVAL_SCIENCE || process.env.N8N_KANNADA_SURVIVAL_SCIENCE_WEBHOOK_URL || n8nCfg.webhooks?.template_kannada_survival_science || n8nCfg.webhooks?.kannadaSurvivalScience || TEMPLATE_WEBHOOKS['kannada-survival-science'],
    'kannada-epic-mythology': process.env.N8N_WEBHOOK_KANNADA_EPIC_MYTHOLOGY || process.env.N8N_KANNADA_EPIC_MYTHOLOGY_WEBHOOK_URL || n8nCfg.webhooks?.template_kannada_epic_mythology || n8nCfg.webhooks?.kannadaEpicMythology || TEMPLATE_WEBHOOKS['kannada-epic-mythology']
  };
  const webhookUrl = tplGov?.webhook || dynamicWebhooks[templateId];

  if (!webhookUrl) {
    throw new Error(`Template "${templateId}" is not configured for autonomous execution.`);
  }

  // 2. Resolve User Document & Dynamic YouTube Tokens
  const userDoc = await db.collection('users').findOne({
    $or: [
      { id: userId },
      { _id: userId },
      { userId: userId },
      { email: String(userEmail || '').toLowerCase() },
      { email: userEmail }
    ]
  });

  if (!userDoc) {
    throw new Error(`User account for ${userEmail} was not found.`);
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) {
    const banErr = new Error(activeCheck.message);
    banErr.code = activeCheck.error;
    banErr.statusCode = 403;
    throw banErr;
  }

  // Acquire per-automation lock so concurrent cron-runner & GET cannot double-fire
  const autoLockKey = `tpl_auto_${String(automation._id || userId || userEmail)}`;
  const autoLock = await acquireDistributedLock(db, autoLockKey, 90000);
  if (!autoLock.acquired) {
    return { skipped: true, reason: 'LOCKED_BY_OTHER_RUNNER' };
  }

  try {
    // 1.5. Enforce Admin Governance: Template Pipeline Pause, Maintenance Mode & Daily Quota
    const isAdmin = userDoc.role === 'admin' || userDoc.role === 'master_admin';
    const quota = await getUserTemplateQuota(db, { id: userId, email: userEmail, role: userDoc.role });

    if (tplGov?.paused && !isAdmin) {
      if (isManualTrigger) {
        const pErr = new Error(`The "${tplGov.title || templateId}" pipeline is temporarily paused by Admin.`);
        pErr.code = 'TEMPLATE_PAUSED';
        pErr.statusCode = 503;
        throw pErr;
      }
      const autoId = automation._id || automation.id;
      const deferUntil = new Date(Date.now() + 30 * 60 * 1000);
      if (autoId) {
        await db.collection('template_automations').updateOne(
          { _id: autoId },
          {
            $set: {
              nextRunAt: deferUntil,
              maintenanceDeferred: true,
              quotaDeferredOriginalRunAt: automation.quotaDeferredOriginalRunAt || automation.nextRunAt || new Date(),
              updatedAt: new Date()
            }
          }
        );
      }
      return { deferred: true, reason: 'TEMPLATE_PAUSED', nextResetTime: deferUntil.toISOString() };
    }

    if (quota.maintenanceMode && !isAdmin) {
      if (isManualTrigger) {
        const mErr = new Error(quota.maintenanceNotice || 'AI Template generation is currently undergoing scheduled maintenance.');
        mErr.code = 'MAINTENANCE_MODE';
        mErr.statusCode = 503;
        throw mErr;
      }
      const autoId = automation._id || automation.id;
      const deferUntil = new Date(Date.now() + 30 * 60 * 1000);
      if (autoId) {
        await db.collection('template_automations').updateOne(
          { _id: autoId },
          {
            $set: {
              nextRunAt: deferUntil,
              maintenanceDeferred: true,
              quotaDeferredOriginalRunAt: automation.quotaDeferredOriginalRunAt || automation.nextRunAt || new Date(),
              updatedAt: new Date()
            },
            $push: {
              executionLogs: {
                $each: [{
                  timestamp: new Date(),
                  status: 'maintenance_deferred',
                  message: `Paused due to AI Templates Maintenance Mode. Will resume automatically once maintenance finishes.`
                }],
                $slice: -30
              }
            }
          }
        );
      }
      return { deferred: true, reason: 'MAINTENANCE_MODE', nextResetTime: deferUntil.toISOString() };
    }

    if (quota.isLimitReached && !isAdmin) {
      if (isManualTrigger) {
        const qErr = new Error(`Daily generation limit reached. You can generate up to ${quota.dailyLimit} video per 24 hours.`);
        qErr.code = 'DAILY_LIMIT_REACHED';
        qErr.quota = quota;
        throw qErr;
      } else {
        console.log(`[template-automation] Schedule due for ${userEmail} but daily limit reached. Deferring run to ${quota.nextResetTime}`);
        const autoId = automation._id || automation.id;
        const resetDate = quota.nextResetTime ? new Date(quota.nextResetTime) : new Date(Date.now() + 24 * 60 * 60 * 1000);
        if (autoId) {
          await db.collection('template_automations').updateOne(
            { _id: autoId },
            {
              $set: {
                nextRunAt: resetDate,
                quotaDeferred: true,
                maintenanceDeferred: false,
                quotaDeferredOriginalRunAt: automation.quotaDeferredOriginalRunAt || automation.nextRunAt || new Date(),
                updatedAt: new Date()
              },
              $push: {
                executionLogs: {
                  $each: [{
                    timestamp: new Date(),
                    status: 'quota_deferred',
                    message: `Daily limit reached (${quota.usedToday}/${quota.dailyLimit} in ${quota.limitWindow === 'calendar' ? 'daily UTC' : '24h'}). Queued until ${resetDate.toISOString()} (auto-fires earlier if unlocked/refunded).`
                  }],
                  $slice: -30
                }
              }
            }
          );
        }
        return { deferred: true, reason: 'DAILY_LIMIT_REACHED', nextResetTime: quota.nextResetTime };
      }
    }

    // Resolve per-template Studio defaults; an existing automation slot owns its explicit channel & studio settings
    const tplOverride = userDoc?.settings?.templateOverrides?.[templateId] || userDoc?.mcpPreferences?.templateOverrides?.[templateId] || null;

    const channels = userDoc.youtubeChannels || [];
    const effectiveChannelId = automation.selectedChannelId || tplOverride?.selectedChannelId || '';
    let targetChannel = null;
    if (effectiveChannelId) {
      targetChannel = channels.find(c => c.channelId === effectiveChannelId);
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
        console.warn(`[template-automation] Token refresh error for ${userEmail}:`, tokenErr.message);
      }
    }

    // Resolve Target Google Sheet (same as generate-template.js)
    let userSheetAccessToken = '';
    let userSpreadsheetId = '';
    let userSheetName = 'Production Log';
    let targetSheet = null;
    if (userDoc.googleSheets && userDoc.googleSheets.length > 0) {
      targetSheet = userDoc.googleSheets.find(s => s.isDefault) || userDoc.googleSheets[0];
    } else if (userDoc.sheets && userDoc.sheets.length > 0) {
      targetSheet = userDoc.sheets.find(s => s.isDefault) || userDoc.sheets[0];
    }
    if (targetSheet) {
      const sheetTokenContainer = targetSheet.tokens ? targetSheet : targetChannel;
      if (sheetTokenContainer) {
        try {
          userSheetAccessToken = await getFreshGoogleToken(sheetTokenContainer, 'youtubeChannels') || '';
        } catch (_) { }
      }
      userSpreadsheetId = targetSheet.spreadsheetId || '';
      userSheetName = targetSheet.sheetName || 'Production Log';
    }
    const autoLogToSheet = !!userSpreadsheetId;

    const autoUploadToYouTube = automation.autoUploadToYouTube !== false && !!userYouTubeAccessToken;

    // Resolve voice and ElevenLabs voice ID
    const NATIVE_ELEVENLABS_VOICE_MAP = {
      david: 'laTmoAT4stwoPzthxjZT',
      adam: 'pNInz6obpgDQGcFmaJgB',
      marcus: 'AZnzlk1XvdvUeBnXmlld',
      sarah: 'EXAVITQu4vr4xnSDxMaL',
      liam: 'TX3LPaxmHKxFdv7VOQHJ',
      george: 'JBFqnCBsd6RMkjVDRZzb',
      charlie: 'IKne3meq5aSn9XLyUdCD',
      callum: 'N2lVS1w4EtoT3dr4eOWO',
      river: 'SAz9YHcvj6GT2YYXdXww',
      harry: 'SOYHLrjzK2X1ezoPC6cr',
      will: 'bIHbv24MWmeRgasZH58o',
      eric: 'cjVigY5qzO86Huf0OWal',
      chris: 'iP95p4xoKVk53GoZ742B',
      brian: 'nPczCjzI2devNBz1zQrb',
      daniel: 'onwK4e9ZLuTAKqWW03F9',
      bill: 'pqHfZKP75CvOlQylNhV4',
      alice: 'Xb7hH8MSUJpSbSDYk0k2',
      jessica: 'cgSgspJ2msm6clMCkdW9',
      matilda: 'XrExE9yKIg1WjnnlVkGX',
      lily: 'pFZP5JQG7iQjIWhC4Od5',
      charlotte: 'XB0fDUnXU5powFXDhCwa',
      rachel: '21m00Tcm4TlvDq8ikWAM'
    };

    const meta = TEMPLATE_META[templateId] || TEMPLATE_META['world-mysteries'];

    const resolvedStudio = resolveTemplateExecutionSettings({
      userDoc,
      templateId,
      explicitPayload: automation,
      templateMeta: meta
    });

    const chosenVoiceId = resolvedStudio.voiceId || 'adam';
    const isAzureChosenVoice = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosenVoiceId);
    const chosenElevenLabsVoiceId = isAzureChosenVoice
      ? ''
      : (resolvedStudio.elevenLabsVoiceId || NATIVE_ELEVENLABS_VOICE_MAP[chosenVoiceId] || chosenVoiceId);
    const chosenVoiceProvider = isAzureChosenVoice ? 'azure' : (resolvedStudio.voiceProvider || 'elevenlabs');
    const chosenVoiceModel = resolveVoiceModel(resolvedStudio.voiceModel, chosenVoiceId, chosenVoiceProvider);
    const chosenEnableAudioTags = resolvedStudio.enableAudioTags !== false;

    // 3. Pick Next Topic & Resolve Mode-Specific Prompts
    let nextTopic = '';
    let updatedUpcomingTopics = [...(automation.upcomingTopics || [])];

    if (updatedUpcomingTopics.length > 0) {
      nextTopic = updatedUpcomingTopics.shift().trim();
    } else if (automation.topic && String(automation.topic).trim()) {
      nextTopic = String(automation.topic).trim();
    }

    const isIslamic = templateId === 'islamic-stories-hindi';
    const isIslamic60s = templateId === 'islamic-stories-60s';
    const isIslamic60sCinema = templateId === 'islamic-stories-60s-cinema';
    const isWhatActuallyHappens = templateId === 'what-actually-happens';
    const isCouldYouSurvive = templateId === 'could-you-survive';
    const isKannadaSurvivalScience = templateId === 'kannada-survival-science';
    const isKannadaEpicMythology = templateId === 'kannada-epic-mythology';
    const islamicStoryMode = isIslamic60sCinema
      ? (['random', 'series', 'custom'].includes(automation.islamic60sCinemaStoryMode || automation.islamic60sStoryMode || automation.islamicStoryMode)
        ? (automation.islamic60sCinemaStoryMode || automation.islamic60sStoryMode || automation.islamicStoryMode)
        : 'random')
      : isIslamic60s
      ? (['random', 'series', 'custom'].includes(automation.islamic60sStoryMode || automation.islamicStoryMode)
        ? (automation.islamic60sStoryMode || automation.islamicStoryMode)
        : 'random')
      : (['random', 'season', 'series', 'custom'].includes(automation.islamicStoryMode)
        ? automation.islamicStoryMode
        : 'random');
    const islamicSeasonTag = (isIslamic60s || isIslamic60sCinema) ? '' : (automation.islamicSeasonTag ? String(automation.islamicSeasonTag).trim().toLowerCase() : 'ramadan');
    const islamicSeriesId = isIslamic60sCinema
      ? String(automation.islamic60sCinemaSeriesId || automation.islamic60sSeriesId || automation.islamicSeriesId || '').trim()
      : isIslamic60s
      ? String(automation.islamic60sSeriesId || automation.islamicSeriesId || '').trim()
      : (automation.islamicSeriesId ? String(automation.islamicSeriesId).trim() : 'ISL-SER-001');
    const rawIslamicCustom = isIslamic60sCinema
      ? (automation.islamic60sCinemaCustomTopic ?? automation.islamic60sCustomTopic ?? automation.islamicCustomTopic)
      : isIslamic60s
      ? (automation.islamic60sCustomTopic ?? automation.islamicCustomTopic)
      : automation.islamicCustomTopic;
    const islamicCustomTopic = typeof rawIslamicCustom === 'string' && rawIslamicCustom.trim()
      ? rawIslamicCustom.trim()
      : (nextTopic || '');

    const wahStoryMode = (automation.whatActuallyHappensStoryMode === 'custom') ? 'custom' : 'random';
    const rawWahCustom = automation.whatActuallyHappensCustomTopic ?? automation.customEpisodeTopic;
    const wahCustomTopic = typeof rawWahCustom === 'string' && rawWahCustom.trim()
      ? rawWahCustom.trim()
      : (nextTopic || '');

    const cysStoryMode = (automation.couldYouSurviveStoryMode === 'custom') ? 'custom' : 'random';
    const rawCysCustom = automation.couldYouSurviveCustomTopic ?? automation.customEpisodeTopic;
    const cysCustomTopic = typeof rawCysCustom === 'string' && rawCysCustom.trim()
      ? rawCysCustom.trim()
      : (nextTopic || '');

    const kssStoryMode = (automation.kannadaSurvivalScienceStoryMode === 'custom') ? 'custom' : 'random';
    const rawKssCustom = automation.kannadaSurvivalScienceCustomTopic ?? automation.customEpisodeTopic;
    const kssCustomTopic = typeof rawKssCustom === 'string' && rawKssCustom.trim()
      ? rawKssCustom.trim()
      : (nextTopic || '');

    const kemStoryMode = (automation.kannadaEpicMythologyStoryMode === 'custom') ? 'custom' : 'random';
    const rawKemCustom = automation.kannadaEpicMythologyCustomTopic ?? automation.customEpisodeTopic;
    const kemCustomTopic = typeof rawKemCustom === 'string' && rawKemCustom.trim()
      ? rawKemCustom.trim()
      : (nextTopic || '');

    let displayPrompt = nextTopic;
    if (isIslamic || isIslamic60s || isIslamic60sCinema) {
      if (islamicStoryMode === 'custom' && islamicCustomTopic) {
        displayPrompt = islamicCustomTopic;
      } else if (islamicStoryMode === 'season' && islamicSeasonTag) {
        displayPrompt = `Season: ${islamicSeasonTag}`;
      } else if (islamicStoryMode === 'series' && islamicSeriesId) {
        displayPrompt = `Series: ${islamicSeriesId}`;
      } else {
        displayPrompt = nextTopic || 'Random Islamic Story (Curated Library)';
      }
    } else if (isWhatActuallyHappens) {
      displayPrompt = (wahStoryMode === 'custom' && wahCustomTopic)
        ? wahCustomTopic
        : (nextTopic || 'Random 3D Simulation Topic (Curated 45s Library)');
    } else if (isCouldYouSurvive) {
      displayPrompt = (cysStoryMode === 'custom' && cysCustomTopic)
        ? cysCustomTopic
        : (nextTopic || 'Random Survival Scenario (Curated 45s Library)');
    } else if (isKannadaSurvivalScience) {
      displayPrompt = (kssStoryMode === 'custom' && kssCustomTopic)
        ? kssCustomTopic
        : (nextTopic || 'Random Kannada Survival & Science (Curated 45s Library)');
    } else if (isKannadaEpicMythology) {
      displayPrompt = (kemStoryMode === 'custom' && kemCustomTopic)
        ? kemCustomTopic
        : (nextTopic || 'Random Kannada Epic Mythology & Puranas (Curated 45s Library)');
    }

    const completedDays = Number(automation.completedDays || 0) + 1;
    const totalDays = Number(automation.totalDays || 0);

    // 4. Construct Dispatch Payload (matches generate-template.js workflow contract exactly)
    const threadId = `thread-auto-${templateId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sessionId = `session-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const webhookSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
    const callbackUrl = `https://${hostHeader}/.netlify/functions/story-approval`;

    const chosenMusicId = resolvedStudio.musicId;
    const chosenMusicVol = resolvedStudio.musicVolume;
    const chosenMusicTrackUrl = resolvedStudio.musicTrackUrl;

    let postPayload = {
      templateId,
      templateName: meta.name,
      prompt: displayPrompt,
      callbackUrl,
      threadId,
      sessionId,
      userId: userId || 'anonymous',
      userEmail: String(userEmail || '').toLowerCase(),
      webhookSecret,
      // Dynamic YouTube Settings
      autoUploadToYouTube,
      userYouTubeAccessToken,
      userYouTubeChannelTitle,
      userYouTubeChannelId,
      // Dynamic Google Sheet Settings
      autoLogToSheet,
      userSheetAccessToken,
      userSpreadsheetId,
      userSheetName,
      // Voice & Visual Settings
      voiceId: chosenVoiceId,
      elevenLabsVoiceId: chosenElevenLabsVoiceId,
      voiceProvider: chosenVoiceProvider,
      voiceModel: chosenVoiceModel,
      enableAudioTags: chosenEnableAudioTags,
      voiceSpeed: resolvedStudio.voiceSpeed,
      voiceVolume: resolvedStudio.voiceVolume,
      visualStyle: meta.visualStyle,
      language: meta.language,
      aspectRatio: '9:16',
      subtitleSettings: resolvedStudio.subtitleSettings,
      subtitleStyle: resolvedStudio.subtitleStyle,
      musicId: chosenMusicId,
      musicTrackUrl: chosenMusicTrackUrl,
      musicVolume: chosenMusicVol,
      privacyStatus: resolvedStudio.privacyStatus,
      uploadMode: resolvedStudio.uploadMode,
      // Automation metadata
      isAutomatedDailyRun: true,
      dayNumber: completedDays,
      timestamp: new Date().toISOString()
    };

    if (isIslamic) {
      const characterImages = automation.islamicCharImageUrl && String(automation.islamicCharImageUrl).trim()
        ? { custom: String(automation.islamicCharImageUrl).trim() }
        : {};

      postPayload = {
        ...postPayload,
        showId: 'ISL-001',
        storyMode: islamicStoryMode,
        seasonTag: islamicSeasonTag,
        seriesId: islamicSeriesId,
        customEpisodeTopic: islamicCustomTopic,
        rawUserInput: displayPrompt,
        characterImages,
        characterImageUrl: automation.islamicCharImageUrl ? String(automation.islamicCharImageUrl).trim() : '',
        privacyStatus: 'public'
      };
    } else if (isIslamic60s) {
      const rawChar60s = automation.islamic60sCharImageUrl || automation.islamicCharImageUrl || '';
      const characterImages = rawChar60s && String(rawChar60s).trim()
        ? { custom: String(rawChar60s).trim() }
        : {};

      postPayload = {
        ...postPayload,
        templateId: 'islamic-stories-60s',
        templateName: 'Islamic Stories 60s [Hindi]',
        showId: 'ISL-60-001',
        storyMode: islamicStoryMode,
        seasonTag: '',
        ...(islamicStoryMode === 'series' && islamicSeriesId ? { seriesId: islamicSeriesId } : {}),
        ...(islamicStoryMode === 'custom' ? { customEpisodeTopic: islamicCustomTopic, prompt: islamicCustomTopic } : {}),
        rawUserInput: displayPrompt,
        characterImages,
        privacyStatus: 'public'
      };
      if (islamicStoryMode !== 'custom') {
        delete postPayload.prompt;
      }
    } else if (isIslamic60sCinema) {
      const rawCharCinema = automation.islamic60sCinemaCharImageUrl || automation.islamic60sCharImageUrl || automation.islamicCharImageUrl || '';
      const characterImages = rawCharCinema && String(rawCharCinema).trim()
        ? { custom: String(rawCharCinema).trim() }
        : {};
      const [platDoc, modalDoc] = await Promise.all([
        db.collection('system_config').findOne({ _id: 'platform_settings' }).catch(() => null),
        db.collection('system_config').findOne({ _id: 'modal_configuration' }).catch(() => null)
      ]);
      const cinemaCfg = platDoc?.cinemaStudio || {};
      const activeCluster = cinemaCfg.activeModalCluster || modalDoc?.cinemaActiveCluster || 'cmpunktg';
      const resolvedCinemaBase = modalDoc?.cinemaClusters?.[activeCluster]?.url
        || cinemaCfg.modalCinemaUrl
        || `https://${activeCluster}--bangai-cinema-studio-serve.modal.run`;
      const normalizedCinemaUrl = String(resolvedCinemaBase).replace(/\/+$/, '');
      const resolvedResolution = ['480p', '720p'].includes(String(automation.videoResolution || '').trim())
        ? String(automation.videoResolution).trim()
        : (['480p', '720p'].includes(String(cinemaCfg.defaultResolution || '').trim()) ? cinemaCfg.defaultResolution : '480p');
      const resolvedLogoUrl = String(
        automation.logoUrl
        || targetChannel?.avatarUrl
        || targetChannel?.thumbnail
        || cinemaCfg.defaultLogoUrl
        || 'https://bangai.netlify.app/assets/zikr-e-mojiza-logo.png'
      ).trim();
      const resolvedChannelBrand = String(
        automation.channelBrand
        || userYouTubeChannelTitle
        || cinemaCfg.defaultChannelBrand
        || 'Zikr-e-Mojiza'
      ).trim();

      postPayload = {
        ...postPayload,
        templateId: 'islamic-stories-60s-cinema',
        templateName: meta.name,
        showId: 'ISL-60-001',
        storyMode: islamicStoryMode,
        seasonTag: '',
        ...(islamicStoryMode === 'series' && islamicSeriesId ? { seriesId: islamicSeriesId } : {}),
        ...(islamicStoryMode === 'custom' ? { customEpisodeTopic: islamicCustomTopic, prompt: islamicCustomTopic } : {}),
        rawUserInput: displayPrompt,
        characterImages,
        modalCinemaUrl: normalizedCinemaUrl,
        modalHmacSecret: getModalCinemaSecret(),
        videoResolution: resolvedResolution,
        logoUrl: resolvedLogoUrl,
        channelBrand: resolvedChannelBrand,
        voiceId: chosenVoiceId || 'MbS9nsh44HIwAcjGIOe2',
        elevenLabsVoiceId: chosenElevenLabsVoiceId || chosenVoiceId || 'MbS9nsh44HIwAcjGIOe2',
        voiceSpeed: resolvedStudio.voiceSpeed ?? 1.06,
        musicId: chosenMusicId || 'none',
        musicTrackUrl: chosenMusicTrackUrl || '',
        musicVolume: Number.isFinite(chosenMusicVol) ? chosenMusicVol : 0,
        privacyStatus: automation.privacyStatus || resolvedStudio.privacyStatus || 'private'
      };
      if (islamicStoryMode !== 'custom') {
        delete postPayload.prompt;
      }
    } else if (isWhatActuallyHappens) {
      const resolvedWahMode = (wahStoryMode === 'custom' && wahCustomTopic) ? 'custom' : 'random';
      postPayload = {
        ...postPayload,
        templateId: 'what-actually-happens',
        templateName: 'WHAT ACTUALLY HAPPENS [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'WAH-001',
        storyMode: resolvedWahMode,
        language: 'English',
        ...(resolvedWahMode === 'custom' ? { customEpisodeTopic: wahCustomTopic, prompt: wahCustomTopic } : {}),
        rawUserInput: displayPrompt,
        privacyStatus: automation.privacyStatus || 'public'
      };
      if (resolvedWahMode !== 'custom') {
        delete postPayload.prompt;
      }
    } else if (isCouldYouSurvive) {
      const resolvedCysMode = (cysStoryMode === 'custom' && cysCustomTopic) ? 'custom' : 'random';
      postPayload = {
        ...postPayload,
        templateId: 'could-you-survive',
        templateName: 'COULD YOU SURVIVE [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'CYS-001',
        storyMode: resolvedCysMode,
        language: 'English',
        visualStyle: meta.visualStyle || 'Stylized 3D CGI Blender Animation (Tactical Survival)',
        ...(resolvedCysMode === 'custom' ? { customEpisodeTopic: cysCustomTopic, prompt: cysCustomTopic } : {}),
        rawUserInput: displayPrompt,
        privacyStatus: automation.privacyStatus || 'public'
      };
      if (resolvedCysMode !== 'custom') {
        delete postPayload.prompt;
      }
    } else if (isKannadaSurvivalScience) {
      const resolvedKssMode = (kssStoryMode === 'custom' && kssCustomTopic) ? 'custom' : 'random';
      postPayload = {
        ...postPayload,
        templateId: 'kannada-survival-science',
        templateName: 'KANNADA SURVIVAL & SCIENCE [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'KSS-001',
        storyMode: resolvedKssMode,
        language: 'Kannada',
        visualStyle: meta.visualStyle || 'Stylized 3D CGI Blender Animation (Survival & Science Physics)',
        ...(resolvedKssMode === 'custom' ? { customEpisodeTopic: kssCustomTopic, prompt: kssCustomTopic } : {}),
        rawUserInput: displayPrompt,
        privacyStatus: automation.privacyStatus || 'public'
      };
      if (resolvedKssMode !== 'custom') {
        delete postPayload.prompt;
      }
    } else if (isKannadaEpicMythology) {
      const resolvedKemMode = (kemStoryMode === 'custom' && kemCustomTopic) ? 'custom' : 'random';
      postPayload = {
        ...postPayload,
        templateId: 'kannada-epic-mythology',
        templateName: 'KANNADA EPIC MYTHOLOGY & PURANAS [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'KEM-001',
        storyMode: resolvedKemMode,
        language: 'Kannada',
        visualStyle: meta.visualStyle || 'Epic Cinematic 3D Mythological CGI (Mahabharata & Puranas)',
        ...(resolvedKemMode === 'custom' ? { customEpisodeTopic: kemCustomTopic, prompt: kemCustomTopic } : {}),
        rawUserInput: displayPrompt,
        privacyStatus: automation.privacyStatus || 'public'
      };
      if (resolvedKemMode !== 'custom') {
        delete postPayload.prompt;
      }
    } else if (templateId === 'time-travel-influencer') {
      const isCustomStory = automation.timeTravelStoryMode === 'custom' && (automation.timeTravelTopic || nextTopic);
      const storyPrompt = isCustomStory ? (automation.timeTravelTopic || nextTopic) : '';
      postPayload = {
        ...postPayload,
        storyMode: isCustomStory ? 'custom' : 'library',
        prompt: storyPrompt,
        rawUserInput: storyPrompt || 'Random Time Travel Adventure',
        seriesMode: automation.timeTravelSeriesMode || 'new',
        seriesId: automation.timeTravelSeriesId || null,
        characterMode: automation.timeTravelCharacterMode || (automation.timeTravelCharImageUrl ? 'upload' : 'random'),
        characterImageUrl: automation.timeTravelCharImageUrl ? String(automation.timeTravelCharImageUrl).trim() : '',
        influencerGender: automation.timeTravelGender || 'auto'
      };
    } else if (templateId === 'family-micro-drama') {
      const isCustomEpisode = automation.familyEpisodeMode === 'custom' && (automation.familyCustomTopic || nextTopic);
      const episodePrompt = isCustomEpisode ? (automation.familyCustomTopic || nextTopic) : (nextTopic || 'Ghar Ki Kahani - Family Drama Episode');
      postPayload = {
        ...postPayload,
        showId: 'GKK-001',
        episodeMode: automation.familyEpisodeMode || 'next',
        customEpisodeTopic: isCustomEpisode ? episodePrompt : '',
        prompt: episodePrompt,
        rawUserInput: episodePrompt,
        characterImages: automation.familyCastPhotos || (automation.familyCastPhotoUrl ? { custom: String(automation.familyCastPhotoUrl).trim() } : {})
      };
    }

    const postData = JSON.stringify(postPayload);

    // 5. Record initial thread & generation
    // 4.8 Authorize Autopilot Tier & Reserve Bang Credits before DB seed / webhook call
    const autoRefId = `auto_${threadId}`;
    const autoAuthz = await authorizeTemplateGeneration(db, {
      userId,
      email: userEmail,
      templateId,
      referenceId: autoRefId,
      isAutopilot: true,
      source: isManualTrigger ? 'autopilot_manual' : 'autopilot_cron',
      metadata: { threadId, templateId, dayNumber: completedDays }
    });

    if (!autoAuthz.ok) {
      if (isManualTrigger) {
        const aErr = new Error(autoAuthz.message || 'Insufficient credits or plan tier required for Autopilot.');
        aErr.code = autoAuthz.error || 'INSUFFICIENT_CREDITS';
        aErr.statusCode = autoAuthz.statusCode || 402;
        throw aErr;
      } else {
        const autoId = automation._id || automation.id;
        if (autoId) {
          await db.collection('template_automations').updateOne(
            { _id: autoId },
            {
              $set: {
                nextRunAt: new Date(Date.now() + 60 * 60 * 1000),
                updatedAt: new Date()
              },
              $push: {
                executionLogs: {
                  $each: [{
                    timestamp: new Date(),
                    status: 'credit_deferred',
                    message: `Scheduled run deferred: ${autoAuthz.message || autoAuthz.error}`
                  }],
                  $slice: -30
                }
              }
            }
          ).catch(() => { });
        }
        return { deferred: true, reason: autoAuthz.error || 'CREDIT_OR_TIER_REQUIRED' };
      }
    }

    // 5. Log execution in threads so dashboard / templates live tracking picks it up instantly
    const workflowId = resolveWorkflowId(n8nCfg, templateId);
    try {
      await db.collection('threads').updateOne(
        { threadId },
        {
          $set: {
            threadId,
            userId,
            userEmail: String(userEmail || '').toLowerCase(),
            title: `${meta.title} (Day ${completedDays})`,
            templateId,
            ...(workflowId ? { workflowId } : {}),
            ...(userYouTubeChannelId ? { channelId: userYouTubeChannelId } : {}),
            ...(userYouTubeChannelTitle ? { channelTitle: userYouTubeChannelTitle } : {}),
            finalSettings: {
              voiceId: chosenVoiceId,
              elevenLabsVoiceId: chosenElevenLabsVoiceId,
              voiceProvider: chosenVoiceProvider,
              voiceModel: chosenVoiceModel,
              enableAudioTags: chosenEnableAudioTags,
              ...(automation.voiceName ? { voiceName: String(automation.voiceName).trim() } : {}),
              voiceSpeed: automation.voiceSpeed !== undefined ? Number(automation.voiceSpeed) : 1.20,
              musicId: chosenMusicId,
              musicVolume: chosenMusicVol,
              language: meta.language || 'English'
            },
            status: 'GENERATING',
            isAutonomousDaily: true,
            creditTxRef: autoRefId,
            creditCost: autoAuthz.creditCost,
            updatedAt: new Date()
          },
          $setOnInsert: {
            createdAt: new Date(),
            messages: [
              {
                role: 'system',
                content: `Autonomous 24h Video Engine dispatched for Day ${completedDays}/${totalDays || '∞'}. Topic: ${displayPrompt || nextTopic || 'AI Auto-Brainstorm'}. Target Channel: ${userYouTubeChannelTitle || 'None'}. Voice: ${chosenVoiceId}.`,
                timestamp: new Date().toISOString()
              }
            ]
          }
        },
        { upsert: true }
      );

      // Record in template_generations collection for unified quota & analytics auditing
      await db.collection('template_generations').insertOne({
        userId,
        userEmail: String(userEmail || '').toLowerCase(),
        templateId,
        ...(workflowId ? { workflowId } : {}),
        templateTitle: meta.title,
        threadId,
        prompt: displayPrompt || nextTopic,
        channelTitle: userYouTubeChannelTitle || null,
        channelId: userYouTubeChannelId || null,
        createdAt: new Date(),
        status: 'GENERATING',
        isAutonomousDaily: true,
        creditTxRef: autoRefId,
        creditCost: autoAuthz.creditCost,
        resetByAdmin: false
      });
    } catch (err) {
      console.warn('[template-automation] DB tracking write error:', err.message);
    }

    // 6. Call n8n Webhook
    console.log(`[template-automation] Dispatching Day ${completedDays} to n8n webhook: ${webhookUrl}`);
    const recordDispatchFailure = async (errMsg) => {
      const failTime = new Date();
      const failedHist = {
        day: completedDays,
        topic: displayPrompt || nextTopic || '(AI Auto-Brainstorm)',
        threadId,
        templateId,
        ...(workflowId ? { workflowId } : {}),
        channelTitle: userYouTubeChannelTitle || 'Auto-Upload',
        executedAt: failTime,
        status: 'FAILED',
        errorMessage: errMsg,
        creditCost: autoAuthz.creditCost,
        isManualTrigger
      };
      await Promise.all([
        db.collection('threads').updateOne(
          { threadId },
          { $set: { status: 'FAILED', errorMessage: errMsg, detailedError: errMsg, updatedAt: failTime } }
        ).catch(() => { }),
        db.collection('template_generations').updateMany(
          { threadId },
          { $set: { status: 'failed', errorMessage: errMsg, refunded: true, updatedAt: failTime } }
        ).catch(() => { }),
        reconcileGenerationRefund(db, {
          referenceId: autoRefId,
          reason: errMsg
        }).catch(() => { }),
        automation._id ? db.collection('template_automations').updateOne(
          { _id: automation._id },
          {
            $set: {
              lastRunAt: failTime,
              nextRunAt: computeNextScheduledRun({
                scheduleTime: automation.scheduleTime,
                timezone: automation.timezone,
                intervalHours: Number(automation.intervalHours) || 24,
                fromDate: failTime,
                advanceNextCycle: !isManualTrigger
              }),
              updatedAt: failTime
            },
            $push: {
              topicsHistory: { $each: [failedHist], $slice: -50 },
              executionLogs: {
                $each: [{ timestamp: failTime, status: 'failed', day: completedDays, threadId, message: errMsg }],
                $slice: -30
              }
            }
          }
        ).catch(() => { }) : Promise.resolve()
      ]);
    };

    let res;
    let respText = '';
    try {
      res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret
        },
        body: postData
      });
      respText = await res.text();
    } catch (dispatchErr) {
      await recordDispatchFailure(`Autopilot webhook network failure: ${dispatchErr.message}`);
      throw dispatchErr;
    }

    console.log(`[template-automation] n8n response: ${res.status} ${respText.slice(0, 100)}`);
    if (!res.ok) {
      await recordDispatchFailure(`n8n webhook returned HTTP ${res.status}: ${respText.slice(0, 120)}`);
      throw new Error(`n8n webhook returned HTTP ${res.status}`);
    }

    // 7. Calculate Next Run (anchored to user's selected scheduleTime & timezone)
    const now = new Date();
    const intervalHours = Number(automation.intervalHours) || 24;
    const nextRunAt = computeNextScheduledRun({
      scheduleTime: automation.scheduleTime,
      timezone: automation.timezone,
      intervalHours,
      fromDate: now,
      advanceNextCycle: !isManualTrigger || !automation.nextRunAt || new Date(automation.nextRunAt) <= now
    });
    const isFinished = totalDays > 0 && completedDays >= totalDays;
    const newStatus = isFinished ? 'COMPLETED' : automation.status;

    const historyItem = {
      day: completedDays,
      topic: displayPrompt || nextTopic || '(AI Auto-Brainstorm)',
      threadId,
      templateId,
      ...(workflowId ? { workflowId } : {}),
      channelTitle: userYouTubeChannelTitle || 'Auto-Upload',
      executedAt: now,
      status: 'GENERATING',
      uploadStatus: autoUploadToYouTube ? 'PENDING' : 'SKIPPED',
      creditCost: autoAuthz.creditCost,
      isManualTrigger
    };

    // 8. Update Automation Document
    await db.collection('template_automations').updateOne(
      { _id: automation._id },
      {
        $set: {
          completedDays,
          upcomingTopics: updatedUpcomingTopics,
          lastRunAt: now,
          nextRunAt: isFinished ? null : nextRunAt,
          status: newStatus,
          quotaDeferred: false,
          quotaDeferredOriginalRunAt: null,
          maintenanceDeferred: false,
          updatedAt: now
        },
        $push: {
          topicsHistory: {
            $each: [historyItem],
            $slice: -50 // keep last 50 history entries
          },
          executionLogs: {
            $each: [{
              timestamp: now,
              status: 'success',
              day: completedDays,
              threadId,
              message: `Dispatched video for Day ${completedDays}. Topic: "${nextTopic || 'Auto-Brainstorm'}"`
            }],
            $slice: -30
          }
        }
      }
    );

    return {
      success: true,
      threadId,
      dayNumber: completedDays,
      totalDays,
      topic: nextTopic || 'AI Auto-Brainstorm',
      channelTitle: userYouTubeChannelTitle,
      autoUploadToYouTube,
      nextRunAt: isFinished ? null : nextRunAt,
      isFinished,
      status: newStatus,
      creditCost: autoAuthz.creditCost,
      billing: autoAuthz.billing || null
    };
  } finally {
    await releaseDistributedLock(db, autoLockKey, autoLock.ownerId);
  }
}

export const handler = async (event) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: '' };
  }

  const authHeader = event.headers.authorization || event.headers.Authorization || '';
  const tokenFromHeader = authHeader.replace(/^Bearer\s+/i, '').trim();
  const hostHeader = event.headers.host || 'bangai.netlify.app';

  try {
    const db = await getDb();
    if (!db) {
      return {
        statusCode: 500,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Database connection unavailable.' })
      };
    }

    const autoCol = db.collection('template_automations');

    // =========================================================================
    // GET: Fetch User's Autonomous Schedule(s), History Reconciliation & Status
    // =========================================================================
    if (event.httpMethod === 'GET') {
      const user = verifyToken(tokenFromHeader);
      if (!user) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ error: 'Unauthorized. Please sign in.' })
        };
      }

      const userId = String(user.userId || user.id || '');
      const userEmail = String(user.email || '').toLowerCase();
      const scopeFilter = buildUserScopeFilter(userId, userEmail);
      const [quota, billingCfg, userDoc] = await Promise.all([
        getUserTemplateQuota(db, user),
        getBillingConfig(db),
        db.collection('users').findOne({
          $or: [{ id: userId }, { _id: userId }, { userId }, { email: userEmail }]
        })
      ]);

      let autoDocs = await autoCol.find(scopeFilter).sort({ lastRunAt: 1, updatedAt: -1, createdAt: -1 }).toArray();

      // Auto-trigger due ACTIVE schedules (or deferred runs whose quota/maintenance lock just cleared)
      const now = new Date();
      const dueWindow = new Date(now.getTime() + 60 * 1000);
      const isAdminUser = user.role === 'admin' || user.role === 'master_admin';
      let triggeredAny = false;
      for (const item of autoDocs) {
        if (item.status !== 'ACTIVE') continue;
        const isClockDue = item.nextRunAt && new Date(item.nextRunAt) <= dueWindow;
        const hasPendingDeferral = Boolean(item.quotaDeferred || item.maintenanceDeferred);
        if (!isClockDue && !hasPendingDeferral) continue;

        try {
          const curQuota = triggeredAny ? await getUserTemplateQuota(db, user) : quota;
          if (!isAdminUser && (curQuota.maintenanceMode || curQuota.isLimitReached)) {
            if (isClockDue) {
              await executeAutonomousRun(db, item, false, hostHeader);
              triggeredAny = true;
            }
          } else {
            await executeAutonomousRun(db, item, false, hostHeader);
            triggeredAny = true;
          }
        } catch (autoErr) {
          console.warn('[template-automation] Auto-run error on GET:', autoErr.message);
        }
      }

      if (triggeredAny) {
        autoDocs = await autoCol.find(scopeFilter).sort({ updatedAt: -1, createdAt: -1 }).toArray();
      }

      const finalQuota = triggeredAny ? await getUserTemplateQuota(db, user) : quota;
      const channels = (userDoc && userDoc.youtubeChannels) ? userDoc.youtubeChannels : [];
      const primaryChannel = channels.find(c => c.isDefault) || channels[0] || null;
      const planId = resolveUserPlanId(userDoc || {});
      const planMeta = getPlanMeta(billingCfg, planId);
      const isUnlimited = Boolean(userDoc?.unlimitedCredits) || isAdminUser;
      const enforcementMode = billingCfg?.enforcementMode || 'shadow';
      const planMaxActiveSlots = Math.max(0, Number(planMeta?.autopilot?.maxActiveSlots ?? 0));
      const maxActiveSlots = isUnlimited ? 99 : (enforcementMode === 'enforced' ? planMaxActiveSlots : Math.max(5, planMaxActiveSlots));

      // Reconcile histories against threads + n8n executions + 30m timeouts + quotaSync
      const rawReconciled = await Promise.all(autoDocs.map(doc => reconcileAutomationHistory(db, doc)));
      let reconciledList = rawReconciled.map(doc => ({
        ...doc,
        quotaSync: computeEffectiveNextRun(doc, finalQuota)
      }));
      // Keep consistent creation order so saving or toggling one slot never shuffles other slot tabs
      reconciledList.sort((a, b) => new Date(a.createdAt || a.updatedAt || 0).getTime() - new Date(b.createdAt || b.updatedAt || 0).getTime());

      const requestedId = event.queryStringParameters?.automationId || '';
      let selectedAuto = (requestedId && reconciledList.find(a => String(a._id || a.id) === String(requestedId))) || reconciledList[0] || null;

      if (!selectedAuto) {
        selectedAuto = {
          userId,
          userEmail,
          name: 'Daily Autopilot #1',
          status: 'PAUSED',
          templateId: 'world-mysteries',
          totalDays: 7,
          completedDays: 0,
          upcomingTopics: [],
          scheduleTime: '09:00',
          timezone: 'Asia/Kolkata',
          voiceId: 'adam',
          voiceModel: 'elevenlabs-v4',
          enableAudioTags: true,
          voiceSpeed: 1.20,
          musicId: 'none',
          musicVolume: 0,
          selectedChannelId: primaryChannel?.channelId || '',
          autoUploadToYouTube: true,
          intervalHours: 24,
          islamicStoryMode: 'random',
          islamicSeasonTag: 'ramadan',
          islamicSeriesId: 'ISL-SER-001',
          islamicCustomTopic: '',
          islamicCharImageUrl: '',
          islamic60sStoryMode: 'random',
          islamic60sSeriesId: '',
          islamic60sCustomTopic: '',
          islamic60sCharImageUrl: '',
          islamic60sCinemaStoryMode: 'random',
          islamic60sCinemaSeriesId: '',
          islamic60sCinemaCustomTopic: '',
          islamic60sCinemaCharImageUrl: '',
          whatActuallyHappensStoryMode: 'random',
          whatActuallyHappensCustomTopic: '',
          couldYouSurviveStoryMode: 'random',
          couldYouSurviveCustomTopic: '',
          kannadaSurvivalScienceStoryMode: 'random',
          kannadaSurvivalScienceCustomTopic: '',
          kannadaEpicMythologyStoryMode: 'random',
          kannadaEpicMythologyCustomTopic: '',
          timeTravelStoryMode: 'library',
          timeTravelTopic: '',
          timeTravelSeriesMode: 'new',
          timeTravelSeriesId: '',
          timeTravelCharacterMode: 'random',
          timeTravelCharImageUrl: '',
          timeTravelGender: 'auto',
          familyEpisodeMode: 'next',
          familyCustomTopic: '',
          familyCastPhotoUrl: '',
          topicsHistory: [],
          executionLogs: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          nextRunAt: null,
          quotaSync: { scheduledNextRunAt: null, effectiveNextRunAt: null, quotaBlocked: false, quotaBlockType: null, quotaBlockReason: '' }
        };
      }

      const activeSlotsUsed = reconciledList.filter(a => a.status === 'ACTIVE').length;
      const hasChannel = channels.length > 0;
      const channelTokenValid = primaryChannel ? !!(primaryChannel.tokens?.accessToken || primaryChannel.tokens?.access_token || primaryChannel.tokens?.refreshToken) && !primaryChannel.tokens?.needsReconnect : false;

      return {
        statusCode: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: true,
          automation: selectedAuto,
          automations: reconciledList,
          maxActiveSlots,
          planMaxActiveSlots,
          activeSlotsUsed,
          activeSlotsQuotaConflict: Boolean(finalQuota.enforceDailyLimit && finalQuota.dailyLimit > 0 && activeSlotsUsed > finalQuota.dailyLimit),
          enforcementMode,
          planName: planMeta?.name || planId,
          quota: finalQuota,
          channels: channels.map(c => ({
            channelId: c.channelId,
            channelTitle: c.channelTitle || c.title || 'YouTube Channel',
            title: c.channelTitle || c.title || 'YouTube Channel',
            customUrl: c.customUrl || '',
            avatarUrl: c.avatarUrl || c.thumbnailUrl || '',
            thumbnailUrl: c.avatarUrl || c.thumbnailUrl || '',
            subscriberCount: c.subscriberCount || '0',
            videoCount: c.videoCount || '0',
            isDefault: !!c.isDefault,
            needsReconnect: !!(c.tokens?.needsReconnect)
          })),
          hasChannel,
          channelTokenValid
        })
      };
    }

    // =========================================================================
    // POST: User & Scheduled Automation Actions
    // =========================================================================
    if (event.httpMethod === 'POST') {
      const payload = JSON.parse(event.body || '{}');
      const action = payload.action || 'save';

      // ── CRON / BACKGROUND RUNNER: Process due automations (or user-scoped process-due) ──
      if (action === 'cron-runner' || action === 'process-due') {
        const expectedSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
        const incomingSecret = event.headers['x-cron-secret'] || event.headers['x-webhook-secret'] || event.headers['X-Cron-Secret'] || '';
        const cronUser = tokenFromHeader ? verifyToken(tokenFromHeader) : null;
        const isCronAdmin = Boolean(cronUser && (cronUser.role === 'admin' || cronUser.role === 'master_admin'));
        const hasGlobalCronAuth = Boolean(event._isInternalCron || (incomingSecret && incomingSecret === expectedSecret) || isCronAdmin);

        if (action === 'cron-runner' && !hasGlobalCronAuth) {
          return {
            statusCode: 401,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: 'UNAUTHORIZED_CRON_TRIGGER', message: 'Scheduled cron runner requires internal authorization.' })
          };
        }

        if (action === 'process-due' && !hasGlobalCronAuth && !cronUser) {
          return {
            statusCode: 401,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Sign in required to process due automations.' })
          };
        }

        const lockKey = hasGlobalCronAuth ? 'cron_template_runner' : `user_due_${String(cronUser.userId || cronUser.id || cronUser.email)}`;
        const globalLock = await acquireDistributedLock(db, lockKey, 120000);
        if (!globalLock.acquired) {
          return {
            statusCode: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({ success: true, skipped: true, reason: 'CRON_LOCK_HELD' })
          };
        }

        try {
          const now = new Date();
          const dueWindow = new Date(now.getTime() + 60 * 1000);
          const baseDueQuery = {
            status: 'ACTIVE',
            $or: [
              { nextRunAt: { $lte: dueWindow } },
              { quotaDeferred: true },
              { maintenanceDeferred: true }
            ]
          };
          const scopedQuery = hasGlobalCronAuth
            ? baseDueQuery
            : {
                $and: [
                  buildUserScopeFilter(String(cronUser.userId || cronUser.id || ''), String(cronUser.email || '').toLowerCase()),
                  baseDueQuery
                ]
              };

          // Sort by oldest lastRunAt first so multi-schedule users get fair round-robin turns under daily limits
          const candidateAutomations = await autoCol.find(scopedQuery).sort({ lastRunAt: 1, updatedAt: 1 }).toArray();
          const results = [];
          let triggeredCount = 0;

          for (const item of candidateAutomations) {
            const isClockDue = item.nextRunAt && new Date(item.nextRunAt) <= dueWindow;
            const isDeferredCheck = Boolean(item.quotaDeferred || item.maintenanceDeferred);
            if (!isClockDue && !isDeferredCheck) continue;

            // Avoid log spam if deferred and still before reset timestamp AND still quota/maintenance locked
            if (!isClockDue && isDeferredCheck) {
              const qCheck = await getUserTemplateQuota(db, { id: item.userId, email: item.userEmail });
              if (qCheck.isLimitReached || qCheck.maintenanceMode) {
                continue;
              }
            }

            try {
              const res = await executeAutonomousRun(db, item, false, hostHeader);
              triggeredCount++;
              results.push({ id: item._id, email: item.userEmail, success: true, res });
            } catch (itemErr) {
              console.error(`[template-automation] Error processing ${item.userEmail}:`, itemErr.message);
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
              processedCount: triggeredCount,
              results
            })
          };
        } finally {
          await releaseDistributedLock(db, lockKey, globalLock.ownerId);
        }
      }

      // ── Authenticated User Actions ─────────────────────────────────────────
      const user = verifyToken(tokenFromHeader || payload.token);
      if (!user) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ error: 'Unauthorized. Please sign in.' })
        };
      }

      const userId = String(user.userId || user.id || '');
      const userEmail = String(user.email || '').toLowerCase();

      const authUserDoc = await findUserByIdentity(db, { userId, email: userEmail });
      if (authUserDoc) {
        const activeCheck = assertUserActive(authUserDoc);
        if (!activeCheck.ok) {
          return {
            statusCode: 403,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
          };
        }
      }

      const scopeFilter = buildUserScopeFilter(userId, userEmail);
      const requestedAutoId = payload.automationId || payload.id || '';
      const createNew = Boolean(payload.createNew);

      // Resolve target automation doc (owned by user)
      let autoDoc = null;
      if (requestedAutoId && requestedAutoId !== '__new__' && !(action === 'save' && createNew)) {
        autoDoc = await autoCol.findOne(buildOwnedAutomationFilter(requestedAutoId, userId, userEmail));
        if (!autoDoc && action !== 'save' && action !== 'run-now') {
          return {
            statusCode: 404,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: 'NOT_FOUND', message: 'Automation schedule not found.' })
          };
        }
      } else if (!createNew && action !== 'save') {
        autoDoc = await autoCol.findOne(scopeFilter);
      }

      const billingCfg = await getBillingConfig(db);
      const pMeta = getPlanMeta(billingCfg, resolveUserPlanId(authUserDoc || {}));
      const isUnlimited = Boolean(authUserDoc?.unlimitedCredits) || user.role === 'admin' || user.role === 'master_admin';
      const enforcementMode = billingCfg?.enforcementMode || 'shadow';
      const planMaxActiveSlots = Math.max(0, Number(pMeta?.autopilot?.maxActiveSlots ?? 0));
      const effectiveMaxActiveSlots = isUnlimited ? 99 : (enforcementMode === 'enforced' ? planMaxActiveSlots : Math.max(5, planMaxActiveSlots));

      const checkActiveSlotLimit = async (excludeDocId = null) => {
        if (isUnlimited || enforcementMode !== 'enforced') return { ok: true };
        if (planMaxActiveSlots <= 0) {
          return {
            ok: false,
            error: 'TIER_UPGRADE_REQUIRED',
            requiredPlan: 'starter',
            message: 'Autonomous 24-Hour Autopilot unlocks on the Starter plan and above.'
          };
        }
        const activeFilter = {
          ...scopeFilter,
          status: 'ACTIVE',
          ...(excludeDocId ? { _id: { $ne: excludeDocId } } : {})
        };
        const activeCount = await autoCol.countDocuments(activeFilter);
        if (activeCount >= planMaxActiveSlots) {
          const nextPlan = planMaxActiveSlots < 3 ? 'pro' : 'agency';
          return {
            ok: false,
            error: 'AUTOPILOT_SLOT_LIMIT_REACHED',
            requiredPlan: nextPlan,
            maxActiveSlots: planMaxActiveSlots,
            activeSlotsUsed: activeCount,
            message: `Your ${pMeta.name} plan allows ${planMaxActiveSlots} active automation slot${planMaxActiveSlots > 1 ? 's' : ''} (${activeCount} already active). Pause an active slot or upgrade for more.`
          };
        }
        return { ok: true };
      };

      // ── ACTION: SAVE SETTINGS (SUPPORTS MULTI-AUTOMATION & EXACT TRIGGER TIME) ──
      if (action === 'save') {
        const templateId = payload.templateId || autoDoc?.templateId || 'world-mysteries';
        const defaultName = TEMPLATE_META[templateId]?.title?.replace(/\s*\[Autopilot\]/i, '') || 'Scheduled Automation';
        const name = String(payload.name !== undefined ? payload.name : (autoDoc?.name || defaultName)).trim().slice(0, 60) || defaultName;
        const totalDays = payload.totalDays !== undefined ? Number(payload.totalDays) : (autoDoc?.totalDays ?? 7);
        const upcomingTopics = Array.isArray(payload.upcomingTopics)
          ? payload.upcomingTopics.map(t => String(t || '').trim()).filter(Boolean)
          : (autoDoc?.upcomingTopics || []);
        const topic = payload.topic !== undefined ? String(payload.topic || '').trim() : (autoDoc?.topic || '');
        const voiceId = payload.voiceId || autoDoc?.voiceId || 'adam';
        const elevenLabsVoiceId = payload.elevenLabsVoiceId !== undefined ? payload.elevenLabsVoiceId : (autoDoc?.elevenLabsVoiceId || '');
        const voiceName = payload.voiceName !== undefined ? String(payload.voiceName || '').trim() : (autoDoc?.voiceName || '');
        const voiceModel = resolveVoiceModel(payload.voiceModel !== undefined ? payload.voiceModel : autoDoc?.voiceModel, elevenLabsVoiceId || voiceId);
        const enableAudioTags = parseAudioTagsFlag(payload.enableAudioTags !== undefined ? payload.enableAudioTags : autoDoc?.enableAudioTags, true);
        const voiceSpeed = payload.voiceSpeed !== undefined ? Number(payload.voiceSpeed) : (autoDoc?.voiceSpeed ?? 1.20);
        const subtitleSettings = sanitizeSubtitleSettingsObject((payload.subtitleSettings && typeof payload.subtitleSettings === 'object') ? payload.subtitleSettings : (autoDoc?.subtitleSettings || null));
        const subtitleStyle = payload.subtitleStyle || subtitleSettings?.presetId || autoDoc?.subtitleStyle || 'mrbeast-viral';
        const uploadMode = (payload.uploadMode || autoDoc?.uploadMode) === 'remix_ready' ? 'remix_ready' : 'standard';
        const defaultPrivacyForTpl = templateId === 'islamic-stories-60s-cinema' ? 'private' : 'public';
        const rawPriv = String(payload.privacyStatus || autoDoc?.privacyStatus || defaultPrivacyForTpl).toLowerCase().trim();
        const privacyStatus = ['public', 'private', 'unlisted'].includes(rawPriv) ? rawPriv : 'public';
        const rawMusicId = payload.musicId !== undefined ? payload.musicId : autoDoc?.musicId;
        const isExplicitNone = uploadMode === 'remix_ready' || rawMusicId === 'none' || payload.musicVolume === 0;
        const musicId = isExplicitNone ? 'none' : (rawMusicId || 'none');
        const musicVolume = isExplicitNone ? 0 : (payload.musicVolume !== undefined ? Number(payload.musicVolume) : (autoDoc?.musicVolume ?? 0.08));
        const musicTrackUrl = isExplicitNone ? '' : (payload.musicTrackUrl ?? autoDoc?.musicTrackUrl ?? '');
        const tplDefaultChId = authUserDoc?.settings?.templateOverrides?.[templateId]?.selectedChannelId || authUserDoc?.mcpPreferences?.templateOverrides?.[templateId]?.selectedChannelId || '';
        const selectedChannelId = payload.selectedChannelId !== undefined ? payload.selectedChannelId : (autoDoc?.selectedChannelId || tplDefaultChId || '');
        const autoUploadToYouTube = payload.autoUploadToYouTube !== false;
        const requestedStatus = payload.status || autoDoc?.status || 'ACTIVE';

        if (requestedStatus === 'ACTIVE') {
          const slotCheck = await checkActiveSlotLimit(autoDoc?._id || null);
          if (!slotCheck.ok) {
            return {
              statusCode: 403,
              headers: corsHeaders,
              body: JSON.stringify({ success: false, ...slotCheck })
            };
          }
        }

        // Islamic Stories specific configurations
        const islamicStoryMode = payload.islamicStoryMode || autoDoc?.islamicStoryMode || 'random';
        const islamicSeasonTag = payload.islamicSeasonTag || autoDoc?.islamicSeasonTag || 'ramadan';
        const islamicSeriesId = payload.islamicSeriesId || autoDoc?.islamicSeriesId || 'ISL-SER-001';
        const islamicCustomTopic = payload.islamicCustomTopic !== undefined
          ? String(payload.islamicCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.islamicCustomTopic || '').slice(0, 1500);
        const islamicCharImageUrl = payload.islamicCharImageUrl !== undefined ? String(payload.islamicCharImageUrl || '') : (autoDoc?.islamicCharImageUrl || '');

        // Islamic Stories 60s specific configurations
        const islamic60sStoryMode = payload.islamic60sStoryMode || autoDoc?.islamic60sStoryMode || 'random';
        const islamic60sSeriesId = payload.islamic60sSeriesId !== undefined ? String(payload.islamic60sSeriesId || '') : (autoDoc?.islamic60sSeriesId || '');
        const islamic60sCustomTopic = payload.islamic60sCustomTopic !== undefined
          ? String(payload.islamic60sCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.islamic60sCustomTopic || '').slice(0, 1500);
        const islamic60sCharImageUrl = payload.islamic60sCharImageUrl !== undefined ? String(payload.islamic60sCharImageUrl || '') : (autoDoc?.islamic60sCharImageUrl || '');

        // Islamic Stories 60s Film-Grade Cinema specific configurations
        const islamic60sCinemaStoryMode = payload.islamic60sCinemaStoryMode || autoDoc?.islamic60sCinemaStoryMode || 'random';
        const islamic60sCinemaSeriesId = payload.islamic60sCinemaSeriesId !== undefined ? String(payload.islamic60sCinemaSeriesId || '') : (autoDoc?.islamic60sCinemaSeriesId || '');
        const islamic60sCinemaCustomTopic = payload.islamic60sCinemaCustomTopic !== undefined
          ? String(payload.islamic60sCinemaCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.islamic60sCinemaCustomTopic || '').slice(0, 1500);
        const islamic60sCinemaCharImageUrl = payload.islamic60sCinemaCharImageUrl !== undefined ? String(payload.islamic60sCinemaCharImageUrl || '') : (autoDoc?.islamic60sCinemaCharImageUrl || '');

        // What Actually Happens specific configurations (Random & Custom only, no Series)
        const whatActuallyHappensStoryMode = (payload.whatActuallyHappensStoryMode || autoDoc?.whatActuallyHappensStoryMode) === 'custom' ? 'custom' : 'random';
        const whatActuallyHappensCustomTopic = payload.whatActuallyHappensCustomTopic !== undefined
          ? String(payload.whatActuallyHappensCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.whatActuallyHappensCustomTopic || '').slice(0, 1500);

        // Could You Survive? specific configurations (Random & Custom only, no Series)
        const couldYouSurviveStoryMode = (payload.couldYouSurviveStoryMode || autoDoc?.couldYouSurviveStoryMode) === 'custom' ? 'custom' : 'random';
        const couldYouSurviveCustomTopic = payload.couldYouSurviveCustomTopic !== undefined
          ? String(payload.couldYouSurviveCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.couldYouSurviveCustomTopic || '').slice(0, 1500);

        // Kannada Survival & Science specific configurations (Random & Custom only, no Series)
        const kannadaSurvivalScienceStoryMode = (payload.kannadaSurvivalScienceStoryMode || autoDoc?.kannadaSurvivalScienceStoryMode) === 'custom' ? 'custom' : 'random';
        const kannadaSurvivalScienceCustomTopic = payload.kannadaSurvivalScienceCustomTopic !== undefined
          ? String(payload.kannadaSurvivalScienceCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.kannadaSurvivalScienceCustomTopic || '').slice(0, 1500);

        // Kannada Epic Mythology & Puranas specific configurations (Random & Custom only, no Series)
        const kannadaEpicMythologyStoryMode = (payload.kannadaEpicMythologyStoryMode || autoDoc?.kannadaEpicMythologyStoryMode) === 'custom' ? 'custom' : 'random';
        const kannadaEpicMythologyCustomTopic = payload.kannadaEpicMythologyCustomTopic !== undefined
          ? String(payload.kannadaEpicMythologyCustomTopic || '').slice(0, 1500)
          : String(autoDoc?.kannadaEpicMythologyCustomTopic || '').slice(0, 1500);

        // Time Travel Influencer specific configurations
        const timeTravelStoryMode = payload.timeTravelStoryMode || autoDoc?.timeTravelStoryMode || 'library';
        const timeTravelTopic = payload.timeTravelTopic !== undefined ? String(payload.timeTravelTopic || '') : (autoDoc?.timeTravelTopic || '');
        const timeTravelSeriesMode = payload.timeTravelSeriesMode || autoDoc?.timeTravelSeriesMode || 'new';
        const timeTravelSeriesId = payload.timeTravelSeriesId || autoDoc?.timeTravelSeriesId || '';
        const timeTravelCharacterMode = payload.timeTravelCharacterMode || autoDoc?.timeTravelCharacterMode || 'random';
        const timeTravelCharImageUrl = payload.timeTravelCharImageUrl !== undefined ? String(payload.timeTravelCharImageUrl || '') : (autoDoc?.timeTravelCharImageUrl || '');
        const timeTravelGender = payload.timeTravelGender || autoDoc?.timeTravelGender || 'auto';

        // Ghar Ki Kahani (Family Drama) specific configurations
        const familyEpisodeMode = payload.familyEpisodeMode || autoDoc?.familyEpisodeMode || 'next';
        const familyCustomTopic = payload.familyCustomTopic !== undefined ? String(payload.familyCustomTopic || '') : (autoDoc?.familyCustomTopic || '');
        const familyCastPhotoUrl = payload.familyCastPhotoUrl !== undefined ? String(payload.familyCastPhotoUrl || '') : (autoDoc?.familyCastPhotoUrl || '');

        // Schedule Timing, Exact Daily Time & Timezone
        const intervalHours = Number(payload.intervalHours || autoDoc?.intervalHours || 24);
        const scheduleTime = normalizeScheduleTime(payload.scheduleTime !== undefined ? payload.scheduleTime : (autoDoc?.scheduleTime || '09:00'));
        const timezone = normalizeTimezone(payload.timezone !== undefined ? payload.timezone : (autoDoc?.timezone || 'Asia/Kolkata'));

        const timingChanged = !autoDoc
          || normalizeScheduleTime(autoDoc.scheduleTime) !== scheduleTime
          || normalizeTimezone(autoDoc.timezone) !== timezone
          || Number(autoDoc.intervalHours || 24) !== intervalHours;

        const now = new Date();
        let nextRunAt = autoDoc?.nextRunAt || null;

        if (payload.nextRunAt && !timingChanged) {
          nextRunAt = new Date(payload.nextRunAt);
        } else if (requestedStatus === 'ACTIVE') {
          if (payload.scheduleImmediate) {
            nextRunAt = now;
          } else if (timingChanged || !nextRunAt || new Date(nextRunAt) <= now) {
            nextRunAt = computeNextScheduledRun({
              scheduleTime,
              timezone,
              intervalHours,
              fromDate: now,
              advanceNextCycle: false
            });
          }
        } else if (timingChanged) {
          nextRunAt = computeNextScheduledRun({
            scheduleTime,
            timezone,
            intervalHours,
            fromDate: now,
            advanceNextCycle: false
          });
        }

        const updateData = {
          userId,
          userEmail,
          name,
          templateId,
          totalDays,
          topic,
          upcomingTopics,
          scheduleTime,
          timezone,
          intervalHours,
          voiceId,
          elevenLabsVoiceId,
          voiceName,
          voiceModel,
          enableAudioTags,
          voiceSpeed,
          subtitleSettings,
          subtitleStyle,
          uploadMode,
          privacyStatus,
          musicId,
          musicVolume,
          musicTrackUrl,
          selectedChannelId,
          autoUploadToYouTube,
          islamicStoryMode,
          islamicSeasonTag,
          islamicSeriesId,
          islamicCustomTopic,
          islamicCharImageUrl,
          islamic60sStoryMode,
          islamic60sSeriesId,
          islamic60sCustomTopic,
          islamic60sCharImageUrl,
          islamic60sCinemaStoryMode,
          islamic60sCinemaSeriesId,
          islamic60sCinemaCustomTopic,
          islamic60sCinemaCharImageUrl,
          whatActuallyHappensStoryMode,
          whatActuallyHappensCustomTopic,
          couldYouSurviveStoryMode,
          couldYouSurviveCustomTopic,
          kannadaSurvivalScienceStoryMode,
          kannadaSurvivalScienceCustomTopic,
          kannadaEpicMythologyStoryMode,
          kannadaEpicMythologyCustomTopic,
          timeTravelStoryMode,
          timeTravelTopic,
          timeTravelSeriesMode,
          timeTravelSeriesId,
          timeTravelCharacterMode,
          timeTravelCharImageUrl,
          timeTravelGender,
          familyEpisodeMode,
          familyCustomTopic,
          familyCastPhotoUrl,
          status: requestedStatus,
          nextRunAt: requestedStatus === 'ACTIVE' ? nextRunAt : (nextRunAt || null),
          quotaDeferred: false,
          quotaDeferredOriginalRunAt: null,
          maintenanceDeferred: false,
          updatedAt: now
        };

        let savedId;
        if (autoDoc && !createNew) {
          await autoCol.updateOne(
            { _id: autoDoc._id },
            {
              $set: updateData,
              $push: {
                executionLogs: {
                  $each: [{
                    timestamp: now,
                    status: 'info',
                    message: `Schedule updated (${scheduleTime} ${timezone}) — ${requestedStatus}.`
                  }],
                  $slice: -30
                }
              }
            }
          );
          savedId = autoDoc._id;
        } else {
          const newDoc = {
            ...updateData,
            completedDays: 0,
            topicsHistory: [],
            executionLogs: [{
              timestamp: now,
              status: 'info',
              message: `Automation schedule created (${scheduleTime} ${timezone}) — ${requestedStatus}.`
            }],
            createdAt: now
          };
          const ins = await autoCol.insertOne(newDoc);
          savedId = ins.insertedId;
        }

        const [rawUpdatedList, quota] = await Promise.all([
          autoCol.find(scopeFilter).sort({ createdAt: 1, _id: 1 }).toArray(),
          getUserTemplateQuota(db, user)
        ]);
        const reconciledListRaw = await Promise.all(rawUpdatedList.map(d => reconcileAutomationHistory(db, d)));
        const reconciledList = reconciledListRaw.map(d => ({ ...d, quotaSync: computeEffectiveNextRun(d, quota) }));
        const updatedDoc = reconciledList.find(d => String(d._id) === String(savedId)) || reconciledList[0];
        const activeSlotsUsed = reconciledList.filter(a => a.status === 'ACTIVE').length;

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            message: requestedStatus === 'ACTIVE'
              ? `⚡ "${name}" scheduled daily at ${scheduleTime} (${timezone})!`
              : `⏸ "${name}" saved as paused.`,
            automation: updatedDoc,
            automations: reconciledList,
            maxActiveSlots: effectiveMaxActiveSlots,
            activeSlotsUsed,
            activeSlotsQuotaConflict: Boolean(quota.enforceDailyLimit && quota.dailyLimit > 0 && activeSlotsUsed > quota.dailyLimit),
            quota
          })
        };
      }

      // ── ACTION: TOGGLE STATUS (PAUSE / RESUME) ─────────────────────────────
      if (action === 'toggle') {
        if (!autoDoc) {
          return {
            statusCode: 404,
            headers: corsHeaders,
            body: JSON.stringify({ error: 'Automation is not configured yet. Please save it first.' })
          };
        }

        const newStatus = autoDoc.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
        if (newStatus === 'ACTIVE') {
          const slotCheck = await checkActiveSlotLimit(autoDoc._id);
          if (!slotCheck.ok) {
            return {
              statusCode: 403,
              headers: corsHeaders,
              body: JSON.stringify({ success: false, ...slotCheck })
            };
          }
        }
        const now = new Date();
        let nextRunAt = autoDoc.nextRunAt;

        if (newStatus === 'ACTIVE') {
          nextRunAt = computeNextScheduledRun({
            scheduleTime: autoDoc.scheduleTime || '09:00',
            timezone: autoDoc.timezone || 'Asia/Kolkata',
            intervalHours: autoDoc.intervalHours || 24,
            fromDate: now,
            advanceNextCycle: false
          });
        }

        await autoCol.updateOne(
          { _id: autoDoc._id },
          {
            $set: {
              status: newStatus,
              nextRunAt: newStatus === 'ACTIVE' ? nextRunAt : autoDoc.nextRunAt,
              quotaDeferred: false,
              quotaDeferredOriginalRunAt: null,
              maintenanceDeferred: false,
              updatedAt: now
            },
            $push: {
              executionLogs: {
                $each: [{
                  timestamp: now,
                  status: 'info',
                  message: `User ${newStatus === 'ACTIVE' ? 'resumed' : 'paused'} automation.`
                }],
                $slice: -30
              }
            }
          }
        );

        const [rawUpdatedList, quota] = await Promise.all([
          autoCol.find(scopeFilter).sort({ createdAt: 1, _id: 1 }).toArray(),
          getUserTemplateQuota(db, user)
        ]);
        const reconciledListRaw = await Promise.all(rawUpdatedList.map(d => reconcileAutomationHistory(db, d)));
        const reconciledList = reconciledListRaw.map(d => ({ ...d, quotaSync: computeEffectiveNextRun(d, quota) }));
        const updatedDoc = reconciledList.find(d => String(d._id) === String(autoDoc._id)) || autoDoc;
        const activeSlotsUsed = reconciledList.filter(a => a.status === 'ACTIVE').length;

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            status: newStatus,
            automation: updatedDoc,
            automations: reconciledList,
            activeSlotsUsed,
            activeSlotsQuotaConflict: Boolean(quota.enforceDailyLimit && quota.dailyLimit > 0 && activeSlotsUsed > quota.dailyLimit),
            maxActiveSlots: effectiveMaxActiveSlots,
            quota,
            message: newStatus === 'ACTIVE'
              ? `⚡ Schedule resumed for ${updatedDoc.scheduleTime || '09:00'} (${updatedDoc.timezone || 'Asia/Kolkata'}).`
              : '⏸ Automation schedule paused.'
          })
        };
      }

      // ── ACTION: DELETE AUTOMATION SCHEDULE ─────────────────────────────────
      if (action === 'delete') {
        if (!requestedAutoId) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: 'automationId is required to delete a schedule.' })
          };
        }
        const delRes = await autoCol.deleteOne(buildOwnedAutomationFilter(requestedAutoId, userId, userEmail));
        if (!delRes.deletedCount) {
          return {
            statusCode: 404,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: 'Automation schedule not found.' })
          };
        }
        const rawRemaining = await autoCol.find(scopeFilter).sort({ createdAt: 1, _id: 1 }).toArray();
        const reconciledList = await Promise.all(rawRemaining.map(d => reconcileAutomationHistory(db, d)));
        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            deletedId: String(requestedAutoId),
            automations: reconciledList,
            automation: reconciledList[0] || null,
            activeSlotsUsed: reconciledList.filter(a => a.status === 'ACTIVE').length,
            maxActiveSlots: effectiveMaxActiveSlots,
            message: 'Automation schedule deleted.'
          })
        };
      }

      // ── ACTION: RUN NOW (INSTANT TRIGGER FOR ONE EPISODE) ──────────────────
      if (action === 'run-now') {
        const isAdmin = user.role === 'admin' || user.role === 'master_admin';
        const runTemplateId = payload.templateId || autoDoc?.templateId || 'world-mysteries';
        const [quota, tplGov] = await Promise.all([
          getUserTemplateQuota(db, user),
          resolveTemplateGovernance(db, runTemplateId)
        ]);

        if (tplGov?.paused && !isAdmin) {
          return {
            statusCode: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'TEMPLATE_PAUSED',
              message: `The "${tplGov.title || runTemplateId}" pipeline is temporarily paused by Admin.`
            })
          };
        }

        if (quota.maintenanceMode && !isAdmin) {
          return {
            statusCode: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'MAINTENANCE_MODE',
              message: quota.maintenanceNotice || 'AI Template generation is currently undergoing scheduled maintenance.'
            })
          };
        }

        if (quota.isLimitReached && !isAdmin) {
          console.warn(`[template-automation] User ${userEmail} attempted run-now but daily limit is reached.`);
          return {
            statusCode: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'DAILY_LIMIT_REACHED',
              message: `Daily generation limit reached. You can generate up to ${quota.dailyLimit} video per 24 hours.`,
              dailyLimit: quota.dailyLimit,
              usedToday: quota.usedToday,
              remaining: 0,
              nextResetTime: quota.nextResetTime,
              resetCountdownMs: quota.resetCountdownMs
            })
          };
        }

        const recentPending = await db.collection('template_generations').findOne({
          $or: [{ userId }, { userEmail }],
          templateId: runTemplateId,
          createdAt: { $gte: new Date(Date.now() - 20 * 1000) },
          status: { $in: ['dispatched', 'started', 'GENERATING'] }
        });
        if (recentPending && !isAdmin) {
          return {
            statusCode: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'GENERATION_IN_PROGRESS',
              message: 'A video generation for this template is already launching. Please wait a moment.'
            })
          };
        }

        const now = new Date();
        if (!autoDoc) {
          const userDocForInit = await db.collection('users').findOne({
            $or: [{ id: userId }, { _id: userId }, { userId }, { email: userEmail }]
          });
          const userChannels = userDocForInit?.youtubeChannels || [];
          const primaryChannel = userChannels.find(c => c.isDefault) || userChannels[0] || null;
          const scheduleTime = normalizeScheduleTime(payload.scheduleTime || '09:00');
          const timezone = normalizeTimezone(payload.timezone || 'Asia/Kolkata');

          autoDoc = {
            userId,
            userEmail,
            name: String(payload.name || TEMPLATE_META[runTemplateId]?.title?.replace(/\s*\[Autopilot\]/i, '') || 'Manual Automation').trim(),
            status: 'PAUSED',
            templateId: runTemplateId,
            totalDays: payload.totalDays !== undefined ? Number(payload.totalDays) : 7,
            completedDays: 0,
            upcomingTopics: Array.isArray(payload.upcomingTopics) ? payload.upcomingTopics : [],
            scheduleTime,
            timezone,
            intervalHours: Number(payload.intervalHours || 24),
            voiceId: payload.voiceId || 'adam',
            elevenLabsVoiceId: payload.elevenLabsVoiceId || '',
            voiceName: payload.voiceName || '',
            voiceModel: resolveVoiceModel(payload.voiceModel, payload.elevenLabsVoiceId || payload.voiceId || 'adam'),
            enableAudioTags: parseAudioTagsFlag(payload.enableAudioTags, true),
            voiceSpeed: payload.voiceSpeed !== undefined ? Number(payload.voiceSpeed) : 1.20,
            subtitleSettings: sanitizeSubtitleSettingsObject(payload.subtitleSettings),
            subtitleStyle: payload.subtitleStyle || payload.subtitleSettings?.presetId || 'mrbeast-viral',
            uploadMode: payload.uploadMode === 'remix_ready' ? 'remix_ready' : 'standard',
            privacyStatus: payload.privacyStatus || 'public',
            musicId: payload.musicId || 'none',
            musicTrackUrl: payload.musicTrackUrl || '',
            musicVolume: payload.musicVolume !== undefined ? Number(payload.musicVolume) : 0,
            selectedChannelId: payload.selectedChannelId || (userDocForInit || authUserDoc)?.settings?.templateOverrides?.[runTemplateId]?.selectedChannelId || (userDocForInit || authUserDoc)?.mcpPreferences?.templateOverrides?.[runTemplateId]?.selectedChannelId || primaryChannel?.channelId || '',
            autoUploadToYouTube: payload.autoUploadToYouTube !== false,
            topicsHistory: [],
            executionLogs: [{
              timestamp: now,
              status: 'info',
              message: 'Automation created via Run Once Now trigger.'
            }],
            createdAt: now,
            updatedAt: now,
            nextRunAt: computeNextScheduledRun({ scheduleTime, timezone, intervalHours: 24, fromDate: now, advanceNextCycle: false })
          };
          const insertRes = await autoCol.insertOne(autoDoc);
          autoDoc._id = insertRes.insertedId;
        }

        console.log(`[template-automation] User ${userEmail} triggered immediate run on slot ${autoDoc._id}.`);
        const runDoc = {
          ...autoDoc,
          name: payload.name || autoDoc.name,
          templateId: runTemplateId,
          scheduleTime: normalizeScheduleTime(payload.scheduleTime || autoDoc.scheduleTime),
          timezone: normalizeTimezone(payload.timezone || autoDoc.timezone),
          topic: payload.topic !== undefined ? payload.topic : (payload.prompt || autoDoc.topic || ''),
          islamicStoryMode: payload.islamicStoryMode || autoDoc.islamicStoryMode || 'random',
          islamicSeasonTag: payload.islamicSeasonTag || autoDoc.islamicSeasonTag || 'ramadan',
          islamicSeriesId: payload.islamicSeriesId || autoDoc.islamicSeriesId || 'ISL-SER-001',
          islamicCustomTopic: payload.islamicCustomTopic !== undefined ? payload.islamicCustomTopic : (autoDoc.islamicCustomTopic || ''),
          islamicCharImageUrl: payload.islamicCharImageUrl !== undefined ? payload.islamicCharImageUrl : (autoDoc.islamicCharImageUrl || ''),
          islamic60sStoryMode: payload.islamic60sStoryMode || autoDoc.islamic60sStoryMode || 'random',
          islamic60sSeriesId: payload.islamic60sSeriesId !== undefined ? payload.islamic60sSeriesId : (autoDoc.islamic60sSeriesId || ''),
          islamic60sCustomTopic: payload.islamic60sCustomTopic !== undefined ? payload.islamic60sCustomTopic : (autoDoc.islamic60sCustomTopic || ''),
          islamic60sCharImageUrl: payload.islamic60sCharImageUrl !== undefined ? payload.islamic60sCharImageUrl : (autoDoc.islamic60sCharImageUrl || ''),
          whatActuallyHappensStoryMode: (payload.whatActuallyHappensStoryMode || autoDoc.whatActuallyHappensStoryMode) === 'custom' ? 'custom' : 'random',
          whatActuallyHappensCustomTopic: payload.whatActuallyHappensCustomTopic !== undefined ? payload.whatActuallyHappensCustomTopic : (autoDoc.whatActuallyHappensCustomTopic || ''),
          couldYouSurviveStoryMode: (payload.couldYouSurviveStoryMode || autoDoc.couldYouSurviveStoryMode) === 'custom' ? 'custom' : 'random',
          couldYouSurviveCustomTopic: payload.couldYouSurviveCustomTopic !== undefined ? payload.couldYouSurviveCustomTopic : (autoDoc.couldYouSurviveCustomTopic || ''),
          kannadaSurvivalScienceStoryMode: (payload.kannadaSurvivalScienceStoryMode || autoDoc.kannadaSurvivalScienceStoryMode) === 'custom' ? 'custom' : 'random',
          kannadaSurvivalScienceCustomTopic: payload.kannadaSurvivalScienceCustomTopic !== undefined ? payload.kannadaSurvivalScienceCustomTopic : (autoDoc.kannadaSurvivalScienceCustomTopic || ''),
          kannadaEpicMythologyStoryMode: (payload.kannadaEpicMythologyStoryMode || autoDoc.kannadaEpicMythologyStoryMode) === 'custom' ? 'custom' : 'random',
          kannadaEpicMythologyCustomTopic: payload.kannadaEpicMythologyCustomTopic !== undefined ? payload.kannadaEpicMythologyCustomTopic : (autoDoc.kannadaEpicMythologyCustomTopic || ''),
          timeTravelStoryMode: payload.timeTravelStoryMode || autoDoc.timeTravelStoryMode || 'library',
          timeTravelTopic: payload.timeTravelTopic !== undefined ? payload.timeTravelTopic : (autoDoc.timeTravelTopic || ''),
          timeTravelSeriesMode: payload.timeTravelSeriesMode || autoDoc.timeTravelSeriesMode || 'new',
          timeTravelSeriesId: payload.timeTravelSeriesId || autoDoc.timeTravelSeriesId || '',
          timeTravelCharacterMode: payload.timeTravelCharacterMode || autoDoc.timeTravelCharacterMode || 'random',
          timeTravelCharImageUrl: payload.timeTravelCharImageUrl !== undefined ? payload.timeTravelCharImageUrl : (autoDoc.timeTravelCharImageUrl || ''),
          timeTravelGender: payload.timeTravelGender || autoDoc.timeTravelGender || 'auto',
          familyEpisodeMode: payload.familyEpisodeMode || autoDoc.familyEpisodeMode || 'next',
          familyCustomTopic: payload.familyCustomTopic !== undefined ? payload.familyCustomTopic : (autoDoc.familyCustomTopic || ''),
          familyCastPhotoUrl: payload.familyCastPhotoUrl !== undefined ? payload.familyCastPhotoUrl : (autoDoc.familyCastPhotoUrl || ''),
          voiceId: payload.voiceId || autoDoc.voiceId,
          elevenLabsVoiceId: payload.elevenLabsVoiceId !== undefined ? payload.elevenLabsVoiceId : autoDoc.elevenLabsVoiceId,
          voiceName: payload.voiceName !== undefined ? payload.voiceName : (autoDoc.voiceName || ''),
          voiceModel: resolveVoiceModel(payload.voiceModel !== undefined ? payload.voiceModel : autoDoc.voiceModel, (payload.elevenLabsVoiceId !== undefined ? payload.elevenLabsVoiceId : autoDoc.elevenLabsVoiceId) || payload.voiceId || autoDoc.voiceId),
          enableAudioTags: parseAudioTagsFlag(payload.enableAudioTags !== undefined ? payload.enableAudioTags : autoDoc.enableAudioTags, true),
          voiceSpeed: payload.voiceSpeed !== undefined ? Number(payload.voiceSpeed) : (autoDoc.voiceSpeed ?? 1.20),
          subtitleSettings: sanitizeSubtitleSettingsObject(payload.subtitleSettings !== undefined ? payload.subtitleSettings : (autoDoc.subtitleSettings || null)),
          subtitleStyle: payload.subtitleStyle || payload.subtitleSettings?.presetId || autoDoc.subtitleStyle || 'mrbeast-viral',
          uploadMode: payload.uploadMode || autoDoc.uploadMode || 'standard',
          privacyStatus: payload.privacyStatus || autoDoc.privacyStatus || 'public',
          musicId: payload.musicId !== undefined ? payload.musicId : (autoDoc.musicId || 'none'),
          musicTrackUrl: payload.musicTrackUrl !== undefined ? payload.musicTrackUrl : (autoDoc.musicTrackUrl || ''),
          musicVolume: payload.musicVolume !== undefined ? Number(payload.musicVolume) : (autoDoc.musicVolume ?? 0),
          selectedChannelId: payload.selectedChannelId !== undefined ? payload.selectedChannelId : autoDoc.selectedChannelId,
          autoUploadToYouTube: payload.autoUploadToYouTube !== undefined ? payload.autoUploadToYouTube : autoDoc.autoUploadToYouTube
        };
        let runResult;
        try {
          runResult = await executeAutonomousRun(db, runDoc, true, hostHeader);
        } catch (execErr) {
          if (execErr.code === 'DAILY_LIMIT_REACHED' || execErr.message?.includes('Daily generation limit reached')) {
            const q = execErr.quota || quota;
            return {
              statusCode: 429,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                success: false,
                error: 'DAILY_LIMIT_REACHED',
                message: execErr.message,
                dailyLimit: q.dailyLimit,
                usedToday: q.usedToday,
                remaining: 0,
                nextResetTime: q.nextResetTime,
                resetCountdownMs: q.resetCountdownMs
              })
            };
          }
          if (execErr.statusCode && [402, 403, 429].includes(execErr.statusCode)) {
            return {
              statusCode: execErr.statusCode,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                success: false,
                error: execErr.code || 'BILLING_BLOCKED',
                message: execErr.message
              })
            };
          }
          throw execErr;
        }

        if (runResult?.skipped) {
          return {
            statusCode: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'EXECUTION_IN_PROGRESS',
              message: 'This automation is already launching a run. Please wait a moment.'
            })
          };
        }

        const rawAfterRun = await autoCol.find(scopeFilter).sort({ createdAt: 1, _id: 1 }).toArray();
        const reconciledAfterRun = await Promise.all(rawAfterRun.map(d => reconcileAutomationHistory(db, d)));
        const updatedAuto = reconciledAfterRun.find(d => String(d._id) === String(autoDoc._id)) || reconciledAfterRun[0];

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            message: `⚡ Day ${runResult.dayNumber} video dispatched! Rendering & upload pipeline started.`,
            billing: runResult.billing || null,
            automation: updatedAuto,
            automations: reconciledAfterRun,
            runResult
          })
        };
      }

      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: `Unknown action: ${action}` })
      };
    }

    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  } catch (err) {
    console.error('[template-automation] Fatal error:', err);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: err.message || 'Internal Server Error' })
    };
  }
};
