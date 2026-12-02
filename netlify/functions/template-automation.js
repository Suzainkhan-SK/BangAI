// Netlify Function: template-automation
// Path: /.netlify/functions/template-automation
// Bang AI — Fully Autonomous 24-Hour AI Template Video & YouTube Autopilot Engine
// Handles: Scheduled 24h cron execution, user automation configuration, topic queueing, pause/resume, and instant runs.

import { getDb } from './db.js';
import { verifyToken, getFreshGoogleToken } from './google-oauth.js';
import { getN8nConfig } from './n8n-config.js';
import { getUserTemplateQuota } from './template-quota.js';
import {
  authorizeTemplateGeneration,
  reconcileGenerationRefund,
  acquireDistributedLock,
  releaseDistributedLock,
  findUserByIdentity,
  assertUserActive,
  resolveUserPlanId,
  getPlanMeta,
  getBillingConfig
} from './lib/billing-engine.js';

// Default n8n Cloud Webhook endpoints for autonomous templates
const TEMPLATE_WEBHOOKS = {
  'world-mysteries': 'https://cmpunktg36.app.n8n.cloud/webhook/template-world-mysteries',
  'last-24-hours':   'https://cmpunktg36.app.n8n.cloud/webhook/template-last-24-hours',
  '3am-horror':      'https://cmpunktg36.app.n8n.cloud/webhook/template-3am-horror',
  'time-travel-influencer': 'https://cmpunktg36.app.n8n.cloud/webhook/template-time-travel-influencer',
  'family-micro-drama': 'https://cmpunktg36.app.n8n.cloud/webhook/ghar-ki-kahani',
  'islamic-stories-hindi': 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-hindi',
  'islamic-stories-60s': 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-60s'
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
  }
};

/**
 * Dispatches a single autonomous video generation for a given automation doc
 */
export async function executeAutonomousRun(db, automation, isManualTrigger = false, hostHeader = 'bangai.netlify.app') {
  const userId = String(automation.userId || '');
  const userEmail = String(automation.userEmail || '').toLowerCase();
  const templateId = automation.templateId || 'world-mysteries';

  // 1. Resolve Dynamic n8n Webhook
  const n8nCfg = await getN8nConfig();
  const dynamicWebhooks = {
    'world-mysteries': n8nCfg.webhooks?.template_world_mysteries || TEMPLATE_WEBHOOKS['world-mysteries'],
    'last-24-hours':   n8nCfg.webhooks?.template_last_24_hours   || TEMPLATE_WEBHOOKS['last-24-hours'],
    '3am-horror':      n8nCfg.webhooks?.template_3am_horror      || TEMPLATE_WEBHOOKS['3am-horror'],
    'time-travel-influencer': n8nCfg.webhooks?.template_time_travel_influencer || n8nCfg.webhooks?.timeTravelInfluencer || TEMPLATE_WEBHOOKS['time-travel-influencer'],
    'family-micro-drama': n8nCfg.webhooks?.template_family_micro_drama || n8nCfg.webhooks?.familyMicroDrama || TEMPLATE_WEBHOOKS['family-micro-drama'],
    'islamic-stories-hindi': n8nCfg.webhooks?.template_islamic_stories || n8nCfg.webhooks?.islamicStoriesHindi || n8nCfg.webhooks?.islamicStories || TEMPLATE_WEBHOOKS['islamic-stories-hindi'],
    'islamic-stories-60s': n8nCfg.webhooks?.template_islamic_stories_60s || n8nCfg.webhooks?.islamicStories60s || TEMPLATE_WEBHOOKS['islamic-stories-60s']
  };
  const webhookUrl = dynamicWebhooks[templateId];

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

  // 1.5. Enforce 24-Hour Daily Quota Limit from Admin Panel
  const isAdmin = userDoc.role === 'admin' || userDoc.role === 'master_admin';
  const quota = await getUserTemplateQuota(db, { id: userId, email: userEmail, role: userDoc.role });

  if (quota.isLimitReached && !isAdmin) {
    if (isManualTrigger) {
      const qErr = new Error(`Daily generation limit reached. You can generate up to ${quota.dailyLimit} video per 24 hours.`);
      qErr.code = 'DAILY_LIMIT_REACHED';
      qErr.quota = quota;
      throw qErr;
    } else {
      console.log(`[template-automation] Schedule due for ${userEmail} but daily limit reached. Deferring run to ${quota.nextResetTime}`);
      const autoId = automation._id || automation.id;
      if (autoId) {
        await db.collection('template_automations').updateOne(
          { _id: autoId },
          {
            $set: { nextRunAt: quota.nextResetTime ? new Date(quota.nextResetTime) : new Date(Date.now() + 24 * 60 * 60 * 1000), updatedAt: new Date() },
            $push: {
              executionLogs: {
                $each: [{
                  timestamp: new Date(),
                  status: 'quota_deferred',
                  message: `Daily generation limit reached (${quota.dailyLimit} video per 24 hours). Next run deferred until ${quota.nextResetTime ? new Date(quota.nextResetTime).toLocaleTimeString() : 'tomorrow'}.`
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
      } catch (_) {}
    }
    userSpreadsheetId = targetSheet.spreadsheetId || '';
    userSheetName = targetSheet.sheetName || 'Production Log';
  }
  const autoLogToSheet = !!userSpreadsheetId;

  const autoUploadToYouTube = automation.autoUploadToYouTube !== false && !!userYouTubeAccessToken;

  // Resolve voice and ElevenLabs voice ID
  const NATIVE_ELEVENLABS_VOICE_MAP = {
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

  const chosenVoiceId = automation.voiceId || 'adam';
  const chosenElevenLabsVoiceId = automation.elevenLabsVoiceId || NATIVE_ELEVENLABS_VOICE_MAP[chosenVoiceId] || chosenVoiceId;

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
  const islamicStoryMode = isIslamic60s
    ? (['random', 'series', 'custom'].includes(automation.islamic60sStoryMode || automation.islamicStoryMode)
      ? (automation.islamic60sStoryMode || automation.islamicStoryMode)
      : 'random')
    : (['random', 'season', 'series', 'custom'].includes(automation.islamicStoryMode)
      ? automation.islamicStoryMode
      : 'random');
  const islamicSeasonTag = isIslamic60s ? '' : (automation.islamicSeasonTag ? String(automation.islamicSeasonTag).trim().toLowerCase() : 'ramadan');
  const islamicSeriesId = isIslamic60s
    ? String(automation.islamic60sSeriesId || automation.islamicSeriesId || '').trim()
    : (automation.islamicSeriesId ? String(automation.islamicSeriesId).trim() : 'ISL-SER-001');
  const rawIslamicCustom = isIslamic60s
    ? (automation.islamic60sCustomTopic ?? automation.islamicCustomTopic)
    : automation.islamicCustomTopic;
  const islamicCustomTopic = typeof rawIslamicCustom === 'string' && rawIslamicCustom.trim()
    ? rawIslamicCustom.trim()
    : (nextTopic || '');

  let displayPrompt = nextTopic;
  if (isIslamic || isIslamic60s) {
    if (islamicStoryMode === 'custom' && islamicCustomTopic) {
      displayPrompt = islamicCustomTopic;
    } else if (islamicStoryMode === 'season' && islamicSeasonTag) {
      displayPrompt = `Season: ${islamicSeasonTag}`;
    } else if (islamicStoryMode === 'series' && islamicSeriesId) {
      displayPrompt = `Series: ${islamicSeriesId}`;
    } else {
      displayPrompt = nextTopic || 'Random Islamic Story (Curated Library)';
    }
  }

  const completedDays = Number(automation.completedDays || 0) + 1;
  const totalDays = Number(automation.totalDays || 0);

  // 4. Construct Dispatch Payload (matches generate-template.js workflow contract exactly)
  const threadId = `thread-auto-${templateId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const sessionId = `session-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const webhookSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
  const callbackUrl = `https://${hostHeader}/.netlify/functions/story-approval`;
  const meta = TEMPLATE_META[templateId] || TEMPLATE_META['world-mysteries'];

  const isNoMusic = automation.musicId === 'none' || Number(automation.musicVolume) === 0;
  const chosenMusicId = isNoMusic ? 'none' : (automation.musicId || meta.musicId || 'cinematic');
  const chosenMusicVol = isNoMusic ? 0 : (automation.musicVolume !== undefined ? Number(automation.musicVolume) : 0.08);
  const chosenMusicTrackUrl = isNoMusic ? '' : (automation.musicTrackUrl || '');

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
    voiceSpeed: automation.voiceSpeed !== undefined ? Number(automation.voiceSpeed) : 1.20,
    voiceVolume: 1.0,
    visualStyle: meta.visualStyle,
    language: meta.language,
    aspectRatio: '9:16',
    subtitleSettings: null,
    subtitleStyle: 'hormozi',
    musicId: chosenMusicId,
    musicTrackUrl: chosenMusicTrackUrl,
    musicVolume: chosenMusicVol,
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
        ).catch(() => {});
      }
      return { deferred: true, reason: autoAuthz.error || 'CREDIT_OR_TIER_REQUIRED' };
    }
  }

  // 5. Log execution in threads so dashboard / templates live tracking picks it up instantly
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
          status: 'started',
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
              content: `Autonomous 24h Video Engine dispatched for Day ${completedDays}/${totalDays || '∞'}. Topic: ${nextTopic ? `"${nextTopic}"` : 'AI Auto-Brainstorm'}. Target Channel: ${userYouTubeChannelTitle || 'None'}. Voice: ${chosenVoiceId}.`,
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
      templateTitle: meta.title,
      threadId,
      prompt: nextTopic,
      channelTitle: userYouTubeChannelTitle || null,
      channelId: userYouTubeChannelId || null,
      createdAt: new Date(),
      status: 'dispatched',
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
    await reconcileGenerationRefund(db, {
      referenceId: autoRefId,
      reason: `Autopilot webhook network failure: ${dispatchErr.message}`
    }).catch(() => {});
    await db.collection('template_generations').updateMany(
      { threadId },
      { $set: { status: 'failed', refunded: true, updatedAt: new Date() } }
    ).catch(() => {});
    throw dispatchErr;
  }

  console.log(`[template-automation] n8n response: ${res.status} ${respText.slice(0, 100)}`);
  if (!res.ok) {
    await reconcileGenerationRefund(db, {
      referenceId: autoRefId,
      reason: `Autopilot n8n HTTP ${res.status}`
    }).catch(() => {});
    await db.collection('template_generations').updateMany(
      { threadId },
      { $set: { status: 'failed', refunded: true, updatedAt: new Date() } }
    ).catch(() => {});
    throw new Error(`n8n webhook returned HTTP ${res.status}`);
  }

  // 7. Calculate Next Run (respects custom intervalHours or default 24h)
  const now = new Date();
  const intervalHours = Number(automation.intervalHours) || 24;
  const nextRunAt = new Date(now.getTime() + intervalHours * 60 * 60 * 1000);
  const isFinished = totalDays > 0 && completedDays >= totalDays;
  const newStatus = isFinished ? 'COMPLETED' : automation.status;

  const historyItem = {
    day: completedDays,
    topic: nextTopic || '(AI Auto-Brainstorm)',
    threadId,
    channelTitle: userYouTubeChannelTitle || 'Auto-Upload',
    executedAt: now,
    status: 'dispatched',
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
    // GET: Fetch User's 24h Automation Configuration & Status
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
      const quota = await getUserTemplateQuota(db, user);

      // Find user's automation doc
      let autoDoc = await autoCol.findOne({
        $or: [
          { userId },
          { userEmail }
        ]
      });

      // Auto-trigger if this user's schedule is active and due right now
      const now = new Date();
      if (autoDoc && autoDoc.status === 'ACTIVE' && autoDoc.nextRunAt && new Date(autoDoc.nextRunAt) <= now) {
        try {
          if (quota.isLimitReached && user.role !== 'admin' && user.role !== 'master_admin') {
            console.log(`[template-automation] Schedule due on GET for ${userEmail} but daily limit reached. Deferring to ${quota.nextResetTime}`);
            await autoCol.updateOne(
              { _id: autoDoc._id },
              {
                $set: { nextRunAt: quota.nextResetTime ? new Date(quota.nextResetTime) : new Date(Date.now() + 24 * 60 * 60 * 1000), updatedAt: new Date() },
                $push: {
                  executionLogs: {
                    $each: [{
                      timestamp: new Date(),
                      status: 'quota_deferred',
                      message: `Daily generation limit reached (${quota.dailyLimit} video per 24 hours). Next run deferred until ${quota.nextResetTime ? new Date(quota.nextResetTime).toLocaleTimeString() : 'tomorrow'}.`
                    }],
                    $slice: -30
                  }
                }
              }
            );
            autoDoc = await autoCol.findOne({ _id: autoDoc._id });
          } else {
            await executeAutonomousRun(db, autoDoc, false, hostHeader);
            autoDoc = await autoCol.findOne({ _id: autoDoc._id });
          }
        } catch (autoErr) {
          console.warn('[template-automation] Auto-run error on GET:', autoErr.message);
        }
      }

      // Find user channels
      const userDoc = await db.collection('users').findOne({
        $or: [
          { id: userId },
          { _id: userId },
          { userId },
          { email: userEmail }
        ]
      });

      const channels = (userDoc && userDoc.youtubeChannels) ? userDoc.youtubeChannels : [];
      const primaryChannel = channels.find(c => c.isDefault) || channels[0] || null;

      // Default template automation schema if none exists
      if (!autoDoc) {
        autoDoc = {
          userId,
          userEmail,
          status: 'PAUSED', // starts paused until user enables
          templateId: 'world-mysteries',
          totalDays: 7,
          completedDays: 0,
          upcomingTopics: [],
          voiceId: 'adam',
          voiceSpeed: 1.20,
          musicId: 'none',
          musicVolume: 0,
          selectedChannelId: primaryChannel?.channelId || '',
          autoUploadToYouTube: true,
          intervalHours: 24,
          // Islamic Stories
          islamicStoryMode: 'random',
          islamicSeasonTag: 'ramadan',
          islamicSeriesId: 'ISL-SER-001',
          islamicCustomTopic: '',
          islamicCharImageUrl: '',
          // Islamic Stories 60s
          islamic60sStoryMode: 'random',
          islamic60sSeriesId: '',
          islamic60sCustomTopic: '',
          islamic60sCharImageUrl: '',
          // Time Travel Influencer
          timeTravelStoryMode: 'library',
          timeTravelTopic: '',
          timeTravelSeriesMode: 'new',
          timeTravelSeriesId: '',
          timeTravelCharacterMode: 'random',
          timeTravelCharImageUrl: '',
          timeTravelGender: 'auto',
          // Ghar Ki Kahani (Family Drama)
          familyEpisodeMode: 'next',
          familyCustomTopic: '',
          familyCastPhotoUrl: '',
          topicsHistory: [],
          executionLogs: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          nextRunAt: null
        };
      }

      // Check if user has active channel and token status
      const hasChannel = channels.length > 0;
      const channelTokenValid = primaryChannel ? !!(primaryChannel.tokens?.accessToken || primaryChannel.tokens?.access_token || primaryChannel.tokens?.refreshToken) && !primaryChannel.tokens?.needsReconnect : false;

      // Enrich history with latest thread status/videoUrl if available
      if (autoDoc.topicsHistory && autoDoc.topicsHistory.length > 0) {
        const recentThreadIds = autoDoc.topicsHistory.map(h => h.threadId).filter(Boolean);
        if (recentThreadIds.length > 0) {
          const threads = await db.collection('threads')
            .find({ threadId: { $in: recentThreadIds } })
            .toArray()
            .catch(() => []);

          const threadMap = new Map();
          threads.forEach(t => threadMap.set(t.threadId, t));

          autoDoc.topicsHistory = autoDoc.topicsHistory.map(h => {
            const t = threadMap.get(h.threadId);
            return {
              ...h,
              videoUrl: t?.videoUrl || t?.story?.videoUrl || h.videoUrl || null,
              youtubeUrl: t?.youtubeUrl || t?.story?.youtubeUrl || h.youtubeUrl || null,
              status: t?.status || h.status || 'dispatched'
            };
          });
        }
      }

      return {
        statusCode: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: true,
          automation: autoDoc,
          quota,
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

      // ── CRON / BACKGROUND RUNNER: Process all due automations ──────────────
      if (action === 'cron-runner' || action === 'process-due') {
        const expectedSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
        const incomingSecret = event.headers['x-cron-secret'] || event.headers['x-webhook-secret'] || event.headers['X-Cron-Secret'] || '';
        const cronUser = tokenFromHeader ? verifyToken(tokenFromHeader) : null;
        const isCronAdmin = cronUser && (cronUser.role === 'admin' || cronUser.role === 'master_admin');

        if (!event._isInternalCron && incomingSecret !== expectedSecret && !isCronAdmin) {
          return {
            statusCode: 401,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: 'UNAUTHORIZED_CRON_TRIGGER', message: 'Scheduled cron runner requires internal authorization.' })
          };
        }

        const globalLock = await acquireDistributedLock(db, 'cron_template_runner', 120000);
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

          console.log(`[template-automation] Cron trigger: found ${dueAutomations.length} due automations.`);
          const results = [];

          for (const item of dueAutomations) {
            try {
              const res = await executeAutonomousRun(db, item, false, hostHeader);
              results.push({ id: item._id, email: item.userEmail, success: true, res });
            } catch (itemErr) {
              console.error(`[template-automation] Error processing ${item.userEmail}:`, itemErr.message);
              // Log failure to doc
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
          await releaseDistributedLock(db, 'cron_template_runner', globalLock.ownerId);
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

      // Find or init doc
      let autoDoc = await autoCol.findOne({
        $or: [{ userId }, { userEmail }]
      });

      // ── ACTION: SAVE SETTINGS ──────────────────────────────────────────────
      if (action === 'save') {
        const templateId = payload.templateId || autoDoc?.templateId || 'world-mysteries';
        const totalDays = payload.totalDays !== undefined ? Number(payload.totalDays) : (autoDoc?.totalDays ?? 7);
        const upcomingTopics = Array.isArray(payload.upcomingTopics)
          ? payload.upcomingTopics.map(t => String(t || '').trim()).filter(Boolean)
          : (autoDoc?.upcomingTopics || []);
        const topic = payload.topic !== undefined ? String(payload.topic || '').trim() : (autoDoc?.topic || '');
        const voiceId = payload.voiceId || autoDoc?.voiceId || 'adam';
        const elevenLabsVoiceId = payload.elevenLabsVoiceId || autoDoc?.elevenLabsVoiceId || '';
        const voiceSpeed = payload.voiceSpeed !== undefined ? Number(payload.voiceSpeed) : (autoDoc?.voiceSpeed ?? 1.20);
        const rawMusicId = payload.musicId !== undefined ? payload.musicId : autoDoc?.musicId;
        const isExplicitNone = rawMusicId === 'none' || payload.musicVolume === 0;
        const musicId = isExplicitNone ? 'none' : (rawMusicId || 'none');
        const musicVolume = isExplicitNone ? 0 : (payload.musicVolume !== undefined ? Number(payload.musicVolume) : (autoDoc?.musicVolume ?? 0.08));
        const musicTrackUrl = isExplicitNone ? '' : (payload.musicTrackUrl || autoDoc?.musicTrackUrl || '');
        const selectedChannelId = payload.selectedChannelId !== undefined ? payload.selectedChannelId : (autoDoc?.selectedChannelId || '');
        const autoUploadToYouTube = payload.autoUploadToYouTube !== false;
        const requestedStatus = payload.status || autoDoc?.status || 'ACTIVE';

        if (requestedStatus === 'ACTIVE' && authUserDoc && !authUserDoc.unlimitedCredits) {
          const cfg = await getBillingConfig(db);
          if (cfg.enforcementMode === 'enforced') {
            const pMeta = getPlanMeta(cfg, resolveUserPlanId(authUserDoc));
            if (Number(pMeta.autopilot?.maxActiveSlots ?? 0) <= 0) {
              return {
                statusCode: 403,
                headers: corsHeaders,
                body: JSON.stringify({
                  success: false,
                  error: 'TIER_UPGRADE_REQUIRED',
                  requiredPlan: 'starter',
                  message: 'Autonomous 24-Hour Autopilot unlocks on the Starter plan and above.'
                })
              };
            }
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

        // Schedule Timing & Frequency
        const intervalHours = Number(payload.intervalHours || autoDoc?.intervalHours || 24);

        const now = new Date();
        let nextRunAt = autoDoc?.nextRunAt;

        if (payload.nextRunAt) {
          nextRunAt = new Date(payload.nextRunAt);
        } else if (requestedStatus === 'ACTIVE' && (!nextRunAt || new Date(nextRunAt) <= now)) {
          if (payload.scheduleImmediate) {
            nextRunAt = now;
          } else {
            nextRunAt = new Date(now.getTime() + intervalHours * 60 * 60 * 1000);
          }
        }

        const updateData = {
          userId,
          userEmail,
          templateId,
          totalDays,
          topic,
          upcomingTopics,
          voiceId,
          elevenLabsVoiceId,
          voiceSpeed,
          musicId,
          musicVolume,
          musicTrackUrl,
          selectedChannelId,
          autoUploadToYouTube,
          intervalHours,
          islamicStoryMode,
          islamicSeasonTag,
          islamicSeriesId,
          islamicCustomTopic,
          islamicCharImageUrl,
          islamic60sStoryMode,
          islamic60sSeriesId,
          islamic60sCustomTopic,
          islamic60sCharImageUrl,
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
          nextRunAt: requestedStatus === 'ACTIVE' ? nextRunAt : (autoDoc?.nextRunAt || null),
          updatedAt: now
        };

        await autoCol.updateOne(
          { $or: [{ userId }, { userEmail }] },
          {
            $set: updateData,
            $setOnInsert: {
              completedDays: 0,
              topicsHistory: [],
              executionLogs: [{
                timestamp: now,
                status: 'info',
                message: 'Autonomous 24h Automation created & configured.'
              }],
              createdAt: now
            }
          },
          { upsert: true }
        );

        const updatedDoc = await autoCol.findOne({ $or: [{ userId }, { userEmail }] });

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            message: requestedStatus === 'ACTIVE'
              ? '⚡ Autonomous 24-Hour Automation is ACTIVE! Videos will auto-upload to your YouTube channel every 24h.'
              : 'Automation settings saved (PAUSED).',
            automation: updatedDoc
          })
        };
      }

      // ── ACTION: TOGGLE STATUS (PAUSE / RESUME) ─────────────────────────────
      if (action === 'toggle') {
        if (!autoDoc) {
          return {
            statusCode: 404,
            headers: corsHeaders,
            body: JSON.stringify({ error: 'Automation is not configured yet. Please configure it first.' })
          };
        }

        const newStatus = autoDoc.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
        if (newStatus === 'ACTIVE' && authUserDoc && !authUserDoc.unlimitedCredits) {
          const cfg = await getBillingConfig(db);
          if (cfg.enforcementMode === 'enforced') {
            const pMeta = getPlanMeta(cfg, resolveUserPlanId(authUserDoc));
            if (Number(pMeta.autopilot?.maxActiveSlots ?? 0) <= 0) {
              return {
                statusCode: 403,
                headers: corsHeaders,
                body: JSON.stringify({
                  success: false,
                  error: 'TIER_UPGRADE_REQUIRED',
                  requiredPlan: 'starter',
                  message: 'Autonomous 24-Hour Autopilot unlocks on the Starter plan and above.'
                })
              };
            }
          }
        }
        const now = new Date();
        let nextRunAt = autoDoc.nextRunAt;

        if (newStatus === 'ACTIVE') {
          // If resumed, ensure nextRunAt is in the future
          if (!nextRunAt || new Date(nextRunAt) <= now) {
            nextRunAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
          }
        }

        await autoCol.updateOne(
          { _id: autoDoc._id },
          {
            $set: {
              status: newStatus,
              nextRunAt: newStatus === 'ACTIVE' ? nextRunAt : autoDoc.nextRunAt,
              updatedAt: now
            },
            $push: {
              executionLogs: {
                $each: [{
                  timestamp: now,
                  status: 'info',
                  message: `User ${newStatus === 'ACTIVE' ? 'resumed' : 'paused'} 24h automation.`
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
            message: newStatus === 'ACTIVE' ? '⚡ Automation Resumed and Running.' : '⏸ Automation Paused.'
          })
        };
      }

      // ── ACTION: RUN NOW (INSTANT TRIGGER FOR TODAY) ────────────────────────
      if (action === 'run-now') {
        // 1. Quota & Governance Verification (Airtight 24h Daily Limit Enforcement)
        const isAdmin = user.role === 'admin' || user.role === 'master_admin';
        const quota = await getUserTemplateQuota(db, user);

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

        // 2. Debounce: Prevent rapid duplicate clicks from launching multiple runs
        const recentPending = await db.collection('template_generations').findOne({
          $or: [{ userId }, { userEmail }],
          createdAt: { $gte: new Date(Date.now() - 30 * 1000) },
          status: { $in: ['dispatched', 'started', 'GENERATING'] }
        });
        if (recentPending && !isAdmin) {
          return {
            statusCode: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              error: 'GENERATION_IN_PROGRESS',
              message: 'A video generation is already currently launching. Please wait a moment.'
            })
          };
        }

        if (!autoDoc) {
          const userDocForInit = await db.collection('users').findOne({
            $or: [
              { id: userId },
              { _id: userId },
              { userId },
              { email: String(userEmail || '').toLowerCase() },
              { email: userEmail }
            ]
          });
          const userChannels = userDocForInit?.youtubeChannels || [];
          const primaryChannel = userChannels.find(c => c.isDefault) || userChannels[0] || null;

          autoDoc = {
            userId,
            userEmail,
            status: 'ACTIVE',
            templateId: 'world-mysteries',
            totalDays: 7,
            completedDays: 0,
            upcomingTopics: [],
            voiceId: 'adam',
            voiceSpeed: 1.20,
            musicId: 'none',
            musicVolume: 0,
            selectedChannelId: primaryChannel?.channelId || '',
            autoUploadToYouTube: true,
            topicsHistory: [],
            executionLogs: [{
              timestamp: now,
              status: 'info',
              message: 'Autonomous 24h Automation created via instant trigger.'
            }],
            createdAt: now,
            updatedAt: now,
            nextRunAt: new Date(now.getTime() + 24 * 60 * 60 * 1000)
          };
          const insertRes = await autoCol.insertOne(autoDoc);
          autoDoc._id = insertRes.insertedId;
        }

        console.log(`[template-automation] User ${userEmail} triggered immediate run.`);
        const runDoc = {
          ...autoDoc,
          templateId: payload.templateId || autoDoc.templateId,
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
          // Time Travel Influencer
          timeTravelStoryMode: payload.timeTravelStoryMode || autoDoc.timeTravelStoryMode || 'library',
          timeTravelTopic: payload.timeTravelTopic !== undefined ? payload.timeTravelTopic : (autoDoc.timeTravelTopic || ''),
          timeTravelSeriesMode: payload.timeTravelSeriesMode || autoDoc.timeTravelSeriesMode || 'new',
          timeTravelSeriesId: payload.timeTravelSeriesId || autoDoc.timeTravelSeriesId || '',
          timeTravelCharacterMode: payload.timeTravelCharacterMode || autoDoc.timeTravelCharacterMode || 'random',
          timeTravelCharImageUrl: payload.timeTravelCharImageUrl !== undefined ? payload.timeTravelCharImageUrl : (autoDoc.timeTravelCharImageUrl || ''),
          timeTravelGender: payload.timeTravelGender || autoDoc.timeTravelGender || 'auto',
          // Ghar Ki Kahani
          familyEpisodeMode: payload.familyEpisodeMode || autoDoc.familyEpisodeMode || 'next',
          familyCustomTopic: payload.familyCustomTopic !== undefined ? payload.familyCustomTopic : (autoDoc.familyCustomTopic || ''),
          familyCastPhotoUrl: payload.familyCastPhotoUrl !== undefined ? payload.familyCastPhotoUrl : (autoDoc.familyCastPhotoUrl || ''),
          voiceId: payload.voiceId || autoDoc.voiceId,
          elevenLabsVoiceId: payload.elevenLabsVoiceId || autoDoc.elevenLabsVoiceId,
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

        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            message: `⚡ Day ${runResult.dayNumber} video dispatched! Autonomous rendering and direct YouTube upload started.`,
            billing: runResult.billing || null,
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
