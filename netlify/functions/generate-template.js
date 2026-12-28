// Netlify Function: generate-template
// Path: /.netlify/functions/generate-template
// Bang AI — Dispatches 1-Click Autonomous Template Video Workflow to n8n Cloud
// Features: Airtight 24h Daily Limit Enforcement, Rolling Window Tracking & Full Admin Governance

import crypto from 'crypto';
import { getDb } from './db.js';
import { verifyToken, getFreshGoogleToken } from './google-oauth.js';
import { getN8nConfig } from './n8n-config.js';
import { authorizeTemplateGeneration, reconcileGenerationRefund, findUserByIdentity, assertUserActive, acquireDistributedLock, releaseDistributedLock, getModalCinemaSecret } from './lib/billing-engine.js';
import { verifySeriesOwnership, getIslamic60sSheetMeta } from './template-series.js';
import { getUserTemplateQuota, resolveTemplateGovernance } from './template-quota.js';
import { resolveTemplateExecutionSettings } from './lib/studio-settings.js';
export { getUserTemplateQuota };

// Webhook endpoints for autonomous template workflows on n8n Cloud
const TEMPLATE_WEBHOOKS = {
  'world-mysteries':        'https://cmpunktg39.app.n8n.cloud/webhook/template-world-mysteries',
  'last-24-hours':          'https://cmpunktg39.app.n8n.cloud/webhook/template-last-24-hours',
  '3am-horror':             'https://cmpunktg39.app.n8n.cloud/webhook/template-3am-horror',
  'time-travel-influencer': 'https://cmpunktg39.app.n8n.cloud/webhook/template-time-travel-influencer',
  'family-micro-drama':     process.env.N8N_FAMILY_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/ghar-ki-kahani',
  'islamic-stories-hindi':  'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-hindi',
  'islamic-stories-60s':    'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s',
  'islamic-stories-60s-cinema': process.env.N8N_WEBHOOK_ISLAMIC_STORIES_60S_CINEMA || 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s-cinema',
  'what-actually-happens':     'https://cmpunktg39.app.n8n.cloud/webhook/what-actually-happens',
  'could-you-survive':         process.env.N8N_COULD_YOU_SURVIVE_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/could-you-survive-45s',
  'kannada-survival-science':  process.env.N8N_WEBHOOK_KANNADA_SURVIVAL_SCIENCE || process.env.N8N_KANNADA_SURVIVAL_SCIENCE_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-survival-science-45s',
  'kannada-epic-mythology':    process.env.N8N_WEBHOOK_KANNADA_EPIC_MYTHOLOGY || process.env.N8N_KANNADA_EPIC_MYTHOLOGY_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-epic-mythology-45s'
};

const TEMPLATE_META = {
  'world-mysteries': {
    name: 'World Mysteries & Paranormal [5 Direct Video Scenes - 75s]',
    title: 'World Mysteries & Paranormal [1-Click]',
    musicId: 'mystery2',
    visualStyle: 'Dark Cinematic Mystery',
    language: 'English'
  },
  'last-24-hours': {
    name: 'Last 24 Hours [5 Direct Video Scenes - 75s]',
    title: 'Last 24 Hours [1-Click]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic',
    language: 'Hinglish'
  },
  '3am-horror': {
    name: '3-AM Horror [5 Direct Video Scenes - 75s]',
    title: '3-AM Horror [1-Click]',
    musicId: 'mystery2',
    visualStyle: 'Dark Horror Cinematic',
    language: 'Hinglish'
  },
  'time-travel-influencer': {
    name: 'TIME TRAVEL INFLUENCER [5 Direct Video Scenes - 75s]',
    title: 'POV: Time Travel Influencer [1-Click]',
    musicId: 'action',
    visualStyle: 'Cinematic Live-Action Vlog',
    language: 'Hindi'
  },
  'family-micro-drama': {
    name: 'Ghar Ki Kahani - Family Drama - Webhook Based',
    title: 'Ghar Ki Kahani [Family Drama]',
    musicId: 'cinematic',
    visualStyle: 'Realistic Live-Action Micro-Drama',
    language: 'Hindi'
  },
  'islamic-stories-hindi': {
    name: 'ISLAMIC STORIES-HINDI [5 Direct Video Scenes - 75s] - Webhook Based',
    title: 'Islamic Stories [1-Click]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic Historical',
    language: 'Hindi'
  },
  'islamic-stories-60s': {
    name: 'Islamic Stories 60s [Hindi]',
    title: 'Islamic Stories 60s [Hindi]',
    musicId: 'cinematic',
    visualStyle: 'Cinematic Realistic Historical',
    language: 'Hindi'
  },
  'islamic-stories-60s-cinema': {
    name: 'ZIKR-E-MOJIZA FILM-GRADE [4 Direct Video Scenes - 60s] - Webhook Based',
    title: 'Islamic Stories 60s — Film-Grade Cinema',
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
    title: 'What Actually Happens [3D Simulation]',
    musicId: 'synth',
    visualStyle: 'Photorealistic 3D Scientific Simulation',
    language: 'English'
  },
  'could-you-survive': {
    name: 'COULD YOU SURVIVE [4 Direct Video Scenes - 45s] - Webhook Based',
    title: 'Could You Survive? [3D Tactical Survival]',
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
    title: 'Kannada Survival & Science [3D Simulation]',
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
    title: 'Kannada Epic Mythology & Puranas [3D Cinematic]',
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

export const handler = async (event) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  };

  // CORS Preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: ''
    };
  }

  const authHeader = event.headers.authorization || event.headers.Authorization || '';
  const tokenFromHeader = authHeader.replace(/^Bearer\s+/i, '').trim();

  // -------------------------------------------------------------
  // GET: Fetch 60s Sheet Metadata or User Daily Quota & System Governance
  // -------------------------------------------------------------
  if (event.httpMethod === 'GET') {
    try {
      const action = event.queryStringParameters?.action;
      if (action === 'islamic-60s-meta') {
        const forceRefresh = event.queryStringParameters?.refresh === 'true';
        const meta60s = await getIslamic60sSheetMeta(forceRefresh);
        return {
          statusCode: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store'
          },
          body: JSON.stringify(meta60s)
        };
      }

      const user = verifyToken(tokenFromHeader);
      const db = await getDb();
      const quota = await getUserTemplateQuota(db, user);

      return {
        statusCode: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          success: true,
          ...quota
        })
      };
    } catch (err) {
      console.error('[generate-template] GET quota error:', err);
      return {
        statusCode: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ error: err.message || 'Internal Server Error' })
      };
    }
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  // -------------------------------------------------------------
  // POST: Autonomous 1-Click Template Video Generation Dispatch
  // -------------------------------------------------------------
  let releaseBurstLock = async () => {};
  try {
    const payload = JSON.parse(event.body || '{}');
    const rawTplId = payload.templateId || 'world-mysteries';
    const templateId = (rawTplId === 'islamic_stories_60s_cinema' || rawTplId === 'islamic-stories-cinema')
      ? 'islamic-stories-60s-cinema'
      : rawTplId;
    const n8nCfg = await getN8nConfig();
    const db = await getDb();
    const tplGov = await resolveTemplateGovernance(db, templateId);
    const dynamicWebhooks = {
      'world-mysteries':        n8nCfg.webhooks?.template_world_mysteries || TEMPLATE_WEBHOOKS['world-mysteries'],
      'last-24-hours':          n8nCfg.webhooks?.template_last_24_hours   || TEMPLATE_WEBHOOKS['last-24-hours'],
      '3am-horror':             n8nCfg.webhooks?.template_3am_horror      || TEMPLATE_WEBHOOKS['3am-horror'],
      'time-travel-influencer': n8nCfg.webhooks?.template_time_travel_influencer || n8nCfg.webhooks?.timeTravelInfluencer || TEMPLATE_WEBHOOKS['time-travel-influencer'],
      'family-micro-drama':     process.env.N8N_FAMILY_WEBHOOK_URL || n8nCfg.webhooks?.template_family_micro_drama || n8nCfg.webhooks?.familyMicroDrama || TEMPLATE_WEBHOOKS['family-micro-drama'],
      'islamic-stories-hindi':  n8nCfg.webhooks?.template_islamic_stories || n8nCfg.webhooks?.islamicStoriesHindi || n8nCfg.webhooks?.islamicStories || TEMPLATE_WEBHOOKS['islamic-stories-hindi'],
      'islamic-stories-60s':    n8nCfg.webhooks?.template_islamic_stories_60s || n8nCfg.webhooks?.islamicStories60s || TEMPLATE_WEBHOOKS['islamic-stories-60s'],
      'islamic-stories-60s-cinema': process.env.N8N_WEBHOOK_ISLAMIC_STORIES_60S_CINEMA || n8nCfg.webhooks?.template_islamic_stories_60s_cinema || n8nCfg.webhooks?.islamicStories60sCinema || TEMPLATE_WEBHOOKS['islamic-stories-60s-cinema'],
      'what-actually-happens':    n8nCfg.webhooks?.template_what_actually_happens || n8nCfg.webhooks?.whatActuallyHappens || TEMPLATE_WEBHOOKS['what-actually-happens'],
      'could-you-survive':        process.env.N8N_COULD_YOU_SURVIVE_WEBHOOK_URL || n8nCfg.webhooks?.template_could_you_survive || n8nCfg.webhooks?.couldYouSurvive || TEMPLATE_WEBHOOKS['could-you-survive'],
      'kannada-survival-science': process.env.N8N_WEBHOOK_KANNADA_SURVIVAL_SCIENCE || process.env.N8N_KANNADA_SURVIVAL_SCIENCE_WEBHOOK_URL || n8nCfg.webhooks?.template_kannada_survival_science || n8nCfg.webhooks?.kannadaSurvivalScience || TEMPLATE_WEBHOOKS['kannada-survival-science'],
      'kannada-epic-mythology':   process.env.N8N_WEBHOOK_KANNADA_EPIC_MYTHOLOGY || process.env.N8N_KANNADA_EPIC_MYTHOLOGY_WEBHOOK_URL || n8nCfg.webhooks?.template_kannada_epic_mythology || n8nCfg.webhooks?.kannadaEpicMythology || TEMPLATE_WEBHOOKS['kannada-epic-mythology']
    };
    const webhookUrl = tplGov.webhook || dynamicWebhooks[templateId];

    if (!webhookUrl) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: `Template "${templateId}" is not configured.` })
      };
    }

    // Determine host for the callback URL
    const host = event.headers.host || 'bangai.netlify.app';
    const callbackUrl = `https://${host}/.netlify/functions/story-approval`;

    const userToken = tokenFromHeader || payload.token;
    const user = verifyToken(userToken);

    if (!user) {
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized. Please sign in to generate template videos.' })
      };
    }

    const userId = String(user.userId || user.id || '');
    const userEmail = String(user.email || '').toLowerCase();
    const isAdmin = user.role === 'admin' || user.role === 'master_admin';

    if (tplGov.paused && !isAdmin) {
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'TEMPLATE_PAUSED',
          message: `The "${tplGov.title || templateId}" pipeline is temporarily paused by Admin for updates.`
        })
      };
    }

    if (db && typeof db.collection === 'function') {
      const userCheckDoc = await findUserByIdentity(db, { userId, email: userEmail });
      if (userCheckDoc) {
        const activeCheck = assertUserActive(userCheckDoc);
        if (!activeCheck.ok) {
          return {
            statusCode: 403,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
          };
        }
      }
    }

    // 1. Quota & Governance Verification
    const quota = await getUserTemplateQuota(db, user);

    if (quota.maintenanceMode && !isAdmin) {
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'MAINTENANCE_MODE',
          message: quota.maintenanceNotice || 'AI Template generation is temporarily under scheduled maintenance.'
        })
      };
    }

    if (quota.isLimitReached && !isAdmin) {
      return {
        statusCode: 429,
        headers: corsHeaders,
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

    // 2. Dynamic Credentials Lookup from MongoDB
    let userYouTubeAccessToken = '';
    let userYouTubeChannelTitle = '';
    let userYouTubeChannelId = '';
    let userSheetAccessToken = '';
    let userSpreadsheetId = '';
    let userSheetName = 'Production Log';
    let targetChannel = null;
    let loadedUserDoc = null;

    if (db) {
      try {
        const userDoc = await db.collection('users').findOne({
          $or: [
            { id: userId },
            { _id: userId },
            { userId: userId },
            { email: userEmail }
          ]
        });

        if (userDoc) {
          loadedUserDoc = userDoc;
          // Resolve Target YouTube Channel (explicit payload -> per-template override -> default channel)
          const tplChannelOverride =
            userDoc?.settings?.templateOverrides?.[templateId]?.selectedChannelId ||
            userDoc?.settings?.templateOverrides?.[templateId]?.channelId ||
            userDoc?.mcpPreferences?.templateOverrides?.[templateId]?.selectedChannelId ||
            userDoc?.mcpPreferences?.templateOverrides?.[templateId]?.channelId ||
            '';
          const selectedChannelId = payload.selectedChannelId || payload.channelId || tplChannelOverride;
          const channels = userDoc.youtubeChannels || [];

          if (selectedChannelId) {
            targetChannel = channels.find(c => c.channelId === selectedChannelId);
          }
          if (!targetChannel) {
            targetChannel = channels.find(c => c.isDefault) || channels[0] || null;
          }

          if (targetChannel && targetChannel.tokens) {
            userYouTubeAccessToken = await getFreshGoogleToken(targetChannel, 'youtubeChannels') || '';
            userYouTubeChannelTitle = targetChannel.channelTitle || '';
            userYouTubeChannelId = targetChannel.channelId || '';
          }

          // Resolve Target Google Sheet
          let targetSheet = null;
          if (userDoc.googleSheets && userDoc.googleSheets.length > 0) {
            targetSheet = userDoc.googleSheets.find(s => s.isDefault) || userDoc.googleSheets[0];
          }

          if (targetSheet) {
            const sheetTokenContainer = targetSheet.tokens ? targetSheet : targetChannel;
            if (sheetTokenContainer) {
              userSheetAccessToken = await getFreshGoogleToken(sheetTokenContainer, 'youtubeChannels') || '';
            }
            userSpreadsheetId = targetSheet.spreadsheetId || '';
            userSheetName = targetSheet.sheetName || 'Production Log';
          }
        }
      } catch (dbErr) {
        console.warn('[generate-template] Error resolving dynamic tokens:', dbErr.message);
      }
    }

    if (payload.autoUploadToYouTube !== false && !userYouTubeAccessToken && payload.forceWithoutUpload !== true) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          error: 'YOUTUBE_TOKEN_EXPIRED',
          message: 'Your YouTube channel connection has expired or is invalid. Please reconnect your YouTube channel on BangAI before starting generation.'
        })
      };
    }

    const autoUploadToYouTube = payload.autoUploadToYouTube !== false && !!userYouTubeAccessToken;
    const autoLogToSheet = payload.autoLogToSheet !== false;

    // Generate a unique thread ID for tracking
    const threadId = payload.threadId || `thread-template-${templateId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const sessionId = payload.sessionId || `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const webhookSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';

    const meta = TEMPLATE_META[templateId] || TEMPLATE_META['world-mysteries'];

    const WORKFLOW_ID_MAP = {
      'world-mysteries':        n8nCfg.productionWorkflows?.worldMysteries        || '4mPz7jVbayTXDDyT',
      'last-24-hours':          n8nCfg.productionWorkflows?.last24Hours          || 'XWhfsut7demFWBH4',
      '3am-horror':             n8nCfg.productionWorkflows?.horror3am            || 'TX75gJoHbehKfXKE',
      'time-travel-influencer': n8nCfg.productionWorkflows?.timeTravelInfluencer || 'Ce1W6UXDQ55lZxdL',
      'family-micro-drama':     n8nCfg.productionWorkflows?.familyMicroDrama     || '3vHrJytq52J2O5mb',
      'islamic-stories-hindi':  n8nCfg.productionWorkflows?.islamicStoriesHindi  || 'aMkhEhvtjm0vL4Ke',
      'islamic-stories-60s':    n8nCfg.productionWorkflows?.islamicStories60s    || '7obh7Mrn5oRb4x55',
      'islamic-stories-60s-cinema': n8nCfg.productionWorkflows?.islamicStories60sCinema || 'NlObKwtAYFxRE5ak',
      'what-actually-happens':    n8nCfg.productionWorkflows?.whatActuallyHappens    || 'pNxOvAeGVWWpxJS2',
      'could-you-survive':        n8nCfg.productionWorkflows?.couldYouSurvive        || 'ErSE0VJUr7zV8eFk',
      'kannada-survival-science': n8nCfg.productionWorkflows?.kannadaSurvivalScience || 'om7i5TDJx2j5TWHg',
      'kannada-epic-mythology':   n8nCfg.productionWorkflows?.kannadaEpicMythology   || 'u9AMBoaPMOhOMmNm',
      'viral-shorts':             n8nCfg.productionWorkflows?.viralShorts            || 'NzR4AjwWniNUyqwd'
    };
    const workflowId = WORKFLOW_ID_MAP[templateId] || null;

    // -------------------------------------------------------------
    // Section 3.5: Server-side validation (only for "family-micro-drama")
    // -------------------------------------------------------------
    let effectiveEpisodeMode = 'next';
    let effectiveCustomTopic = '';
    let characterImages = null;

    if (templateId === 'family-micro-drama') {
      // 1. Reject a showId other than GKK-001
      const showId = payload.showId || 'GKK-001';
      if (showId !== 'GKK-001') {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'INVALID_SHOW_ID',
            message: 'Invalid showId. Only "GKK-001" is currently supported.'
          })
        };
      }

      if (!db) {
        return {
          statusCode: 500,
          headers: corsHeaders,
          body: JSON.stringify({ error: 'Database connection unavailable.' })
        };
      }

      // 2. Recompute characterImages from show_cast for token's user (never trust client)
      const castDocs = await db.collection('show_cast').find({ userId, showId: 'GKK-001' }).toArray();
      const castMap = {};
      for (const doc of castDocs) {
        castMap[doc.characterId] = doc.imageUrl;
      }

      const isValidHttpUrl = (str) => {
        if (!str || typeof str !== 'string') return false;
        try {
          const u = new URL(str);
          return (u.protocol === 'http:' || u.protocol === 'https:') && str.length <= 2048;
        } catch (_) {
          return false;
        }
      };

      // Reject if any required photo is missing or not a valid http(s) URL
      const REQUIRED_CAST = ['DADI', 'PAPA', 'MUMMY', 'DIDI', 'CHHOTA'];
      const missingRequired = [];
      for (const charId of REQUIRED_CAST) {
        const url = castMap[charId];
        if (!url || !isValidHttpUrl(url)) {
          missingRequired.push(charId);
        }
      }

      if (missingRequired.length > 0) {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'REQUIRED_CAST_MISSING',
            message: `Missing or invalid required character reference photos for: ${missingRequired.join(', ')}. All 5 required characters (DADI, PAPA, MUMMY, DIDI, CHHOTA) must be saved before generating.`
          })
        };
      }

      // Reject any non-http(s) URL in optional cast if provided
      const OPTIONAL_CAST = ['NEIGHBOUR', 'GUEST'];
      for (const charId of OPTIONAL_CAST) {
        const url = castMap[charId];
        if (url && !isValidHttpUrl(url)) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'INVALID_IMAGE_URL',
              message: `Photo for character "${charId}" must be a valid http or https URL (max 2048 characters).`
            })
          };
        }
      }

      // Recompute characterImages: optional empty values are "" (never null)
      characterImages = {
        DADI: castMap.DADI,
        PAPA: castMap.PAPA,
        MUMMY: castMap.MUMMY,
        DIDI: castMap.DIDI,
        CHHOTA: castMap.CHHOTA,
        NEIGHBOUR: castMap.NEIGHBOUR && isValidHttpUrl(castMap.NEIGHBOUR) ? castMap.NEIGHBOUR : '',
        GUEST: castMap.GUEST && isValidHttpUrl(castMap.GUEST) ? castMap.GUEST : ''
      };

      // 3. Reject a custom idea over 300 characters, or one containing a blocked word
      effectiveEpisodeMode = payload.episodeMode === 'custom' ? 'custom' : 'next';
      if (effectiveEpisodeMode === 'custom') {
        const customIdea = typeof payload.customEpisodeTopic === 'string'
          ? payload.customEpisodeTopic.trim()
          : (typeof payload.prompt === 'string' ? payload.prompt.trim() : '');

        if (customIdea.length > 300) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_IDEA_TOO_LONG',
              message: `Custom episode idea must not exceed 300 characters (received ${customIdea.length}).`
            })
          };
        }

        const BLOCKED_WORDS = [
          'rape', 'murder', 'kill', 'torture', 'terrorist', 'terrorism', 'suicide',
          'porn', 'sex', 'nude', 'nudity', 'nsfw', 'erotic', 'pedophile', 'child abuse',
          'domestic violence', 'assault', 'slur', 'bastard', 'bitch'
        ];

        const lowerIdea = customIdea.toLowerCase();
        const matchedWord = BLOCKED_WORDS.find(word => {
          const regex = new RegExp(`\\b${word}\\b`, 'i');
          return regex.test(lowerIdea);
        });

        if (matchedWord) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'BLOCKED_CONTENT',
              message: `Custom episode idea contains prohibited content ("${matchedWord}"). Please revise to follow content guidelines.`
            })
          };
        }

        effectiveCustomTopic = customIdea;
      } else {
        effectiveCustomTopic = '';
      }
    } else if (templateId === 'islamic-stories-hindi') {
      const islamicStoryMode = ['random', 'season', 'series', 'custom'].includes(payload.storyMode)
        ? payload.storyMode
        : 'random';

      if (islamicStoryMode === 'custom') {
        const islamicTopic = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || '').trim();
        if (!islamicTopic) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_REQUIRED',
              message: 'Please provide a custom Islamic story topic before generating.'
            })
          };
        }
        if (islamicTopic.length > 1500) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_TOO_LONG',
              message: `Custom Islamic episode topic must not exceed 1500 characters (received ${islamicTopic.length}).`
            })
          };
        }
      }
    } else if (templateId === 'islamic-stories-60s' || templateId === 'islamic-stories-60s-cinema') {
      const storyMode60 = ['random', 'series', 'custom', 'season'].includes(payload.storyMode)
        ? payload.storyMode
        : 'random';

      if (storyMode60 === 'custom') {
        const customTopic60 = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || '').trim();
        if (!customTopic60) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_REQUIRED',
              message: 'Please enter a custom Islamic story idea before generating.'
            })
          };
        }
        if (customTopic60.length > 1500) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_TOO_LONG',
              message: `Custom Islamic episode topic must not exceed 1500 characters (received ${customTopic60.length}).`
            })
          };
        }
      } else if (storyMode60 === 'series') {
        const sid60 = String(payload.seriesId || '').trim();
        if (!sid60) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'SERIES_ID_REQUIRED',
              message: 'No 60s Multi-Part Series is currently selected or available. Try Random Library or Custom Topic mode.'
            })
          };
        }
      }
    } else if (templateId === 'what-actually-happens') {
      const rawModeWah = String(payload.storyMode || '').trim().toLowerCase();
      if (rawModeWah === 'series' || rawModeWah === 'season') {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'INVALID_STORY_MODE',
            message: 'What Actually Happens supports only "random" and "custom" modes (series/season modes are not available for this pipeline).'
          })
        };
      }
      const customTopicWah = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyModeWah = rawModeWah === 'custom'
        ? 'custom'
        : (rawModeWah === 'random' ? 'random' : (customTopicWah ? 'custom' : 'random'));

      if (storyModeWah === 'custom') {
        if (!customTopicWah) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_REQUIRED',
              message: 'Please enter a custom "What Actually Happens" simulation topic before generating.'
            })
          };
        }
        if (customTopicWah.length > 1500) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_TOO_LONG',
              message: `Custom simulation topic must not exceed 1500 characters (received ${customTopicWah.length}).`
            })
          };
        }
      }
    } else if (templateId === 'could-you-survive') {
      const rawModeCys = String(payload.storyMode || '').trim().toLowerCase();
      if (rawModeCys === 'series' || rawModeCys === 'season') {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'INVALID_STORY_MODE',
            message: 'Could You Survive? supports only "random" and "custom" modes (series/season modes are not available for this pipeline).'
          })
        };
      }
      const customTopicCys = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyModeCys = rawModeCys === 'custom'
        ? 'custom'
        : (rawModeCys === 'random' ? 'random' : (customTopicCys ? 'custom' : 'random'));

      if (storyModeCys === 'custom') {
        if (!customTopicCys) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_REQUIRED',
              message: 'Please enter a custom "Could You Survive?" survival scenario before generating.'
            })
          };
        }
        if (customTopicCys.length > 1500) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_TOO_LONG',
              message: `Custom survival scenario must not exceed 1500 characters (received ${customTopicCys.length}).`
            })
          };
        }
      }
    } else if (templateId === 'kannada-survival-science') {
      const rawModeKss = String(payload.storyMode || '').trim().toLowerCase();
      if (rawModeKss === 'series' || rawModeKss === 'season') {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'INVALID_STORY_MODE',
            message: 'Kannada Survival & Science supports only "random" and "custom" modes (series/season modes are not available for this pipeline).'
          })
        };
      }
      const customTopicKss = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyModeKss = rawModeKss === 'custom'
        ? 'custom'
        : (rawModeKss === 'random' ? 'random' : (customTopicKss ? 'custom' : 'random'));

      if (storyModeKss === 'custom') {
        if (!customTopicKss) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_REQUIRED',
              message: 'Please enter a custom Kannada Survival & Science topic before generating.'
            })
          };
        }
        if (customTopicKss.length > 1500) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_TOO_LONG',
              message: `Custom Kannada survival/science topic must not exceed 1500 characters (received ${customTopicKss.length}).`
            })
          };
        }
      }
    } else if (templateId === 'kannada-epic-mythology') {
      const rawModeKem = String(payload.storyMode || '').trim().toLowerCase();
      if (rawModeKem === 'series' || rawModeKem === 'season') {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            error: 'INVALID_STORY_MODE',
            message: 'Kannada Epic Mythology & Puranas supports only "random" and "custom" modes (series/season modes are not available for this pipeline).'
          })
        };
      }
      const customTopicKem = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyModeKem = rawModeKem === 'custom'
        ? 'custom'
        : (rawModeKem === 'random' ? 'random' : (customTopicKem ? 'custom' : 'random'));

      if (storyModeKem === 'custom') {
        if (!customTopicKem) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_REQUIRED',
              message: 'Please enter a custom Kannada Epic Mythology / Purana topic before generating.'
            })
          };
        }
        if (customTopicKem.length > 1500) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'CUSTOM_TOPIC_TOO_LONG',
              message: `Custom Kannada Mythology topic must not exceed 1500 characters (received ${customTopicKem.length}).`
            })
          };
        }
      }
    }

    const resolvedStudio = resolveTemplateExecutionSettings({
      userDoc: loadedUserDoc,
      templateId,
      explicitPayload: payload,
      templateMeta: meta
    });

    const generationPrompt = templateId === 'family-micro-drama'
      ? (effectiveEpisodeMode === 'custom' ? effectiveCustomTopic : 'Next Episode in Season')
      : (templateId === 'islamic-stories-hindi' || templateId === 'islamic-stories-60s' || templateId === 'islamic-stories-60s-cinema')
      ? (payload.storyMode === 'custom' ? (payload.customEpisodeTopic || payload.prompt || '').trim() : `${(payload.storyMode || 'random').toUpperCase()} mode${payload.seasonTag ? ' (' + payload.seasonTag + ')' : ''}${payload.seriesId ? ' (' + payload.seriesId + ')' : ''}`)
      : templateId === 'what-actually-happens'
      ? ((payload.storyMode === 'custom' || (payload.storyMode !== 'random' && (payload.customEpisodeTopic || payload.prompt || payload.topic)))
        ? String(payload.customEpisodeTopic || payload.prompt || payload.topic || '').trim()
        : 'RANDOM mode (Curated 3D Simulation Library)')
      : templateId === 'could-you-survive'
      ? ((payload.storyMode === 'custom' || (payload.storyMode !== 'random' && (payload.customEpisodeTopic || payload.prompt || payload.topic)))
        ? String(payload.customEpisodeTopic || payload.prompt || payload.topic || '').trim()
        : 'RANDOM mode (Curated 3D Survival Library)')
      : templateId === 'kannada-survival-science'
      ? ((payload.storyMode === 'custom' || (payload.storyMode !== 'random' && (payload.customEpisodeTopic || payload.prompt || payload.topic)))
        ? String(payload.customEpisodeTopic || payload.prompt || payload.topic || '').trim()
        : 'RANDOM mode (Curated Kannada 3D Library)')
      : templateId === 'kannada-epic-mythology'
      ? ((payload.storyMode === 'custom' || (payload.storyMode !== 'random' && (payload.customEpisodeTopic || payload.prompt || payload.topic)))
        ? String(payload.customEpisodeTopic || payload.prompt || payload.topic || '').trim()
        : 'RANDOM mode (Curated Kannada Mythology Library)')
      : (payload.prompt || '').trim();

    // Prevent double webhook dispatch + double credit deduction from rapid re-clicks, dual tabs, or replay retries
    const INACTIVE_GEN_STATUSES = ['failed', 'FAILED', 'CANCELLED', 'cancelled', 'EXECUTION_TIMEOUT'];
    let burstLockKey = '';
    let burstLock = { acquired: false, ownerId: null };
    releaseBurstLock = async () => {
      if (burstLock.acquired && burstLockKey && burstLock.ownerId) {
        await releaseDistributedLock(db, burstLockKey, burstLock.ownerId).catch(() => {});
        burstLock = { acquired: false, ownerId: null };
      }
    };

    if (db && userId) {
      try {
        if (payload.threadId) {
          const sameThreadGen = await db.collection('template_generations').findOne({ threadId, userId });
          const sameThreadDoc = sameThreadGen
            ? await db.collection('threads').findOne({ threadId }, { projection: { status: 1 } })
            : null;
          if (
            sameThreadGen
            && !INACTIVE_GEN_STATUSES.includes(sameThreadGen.status)
            && !INACTIVE_GEN_STATUSES.includes(sameThreadDoc?.status)
          ) {
            console.warn(`[generate-template] Idempotent threadId replay blocked: ${threadId}`);
            return {
              statusCode: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                success: true,
                deduplicated: true,
                templateId,
                threadId: sameThreadGen.threadId,
                status: 'started',
                autoUploadToYouTube,
                channelTitle: sameThreadGen.channelTitle || userYouTubeChannelTitle || null,
                creditCost: sameThreadGen.creditCost ?? 0,
                message: `${meta.title} generation already dispatched.`
              })
            };
          }
        }

        if (!payload.isRetry) {
          const normalizedPromptKey = String(generationPrompt || 'default').trim().toLowerCase().slice(0, 300);
          const burstHash = crypto.createHash('sha256').update(`${userId}|${templateId}|${normalizedPromptKey}`).digest('hex').slice(0, 24);
          burstLockKey = `tpl_burst_${burstHash}`;
          burstLock = await acquireDistributedLock(db, burstLockKey, 20000);

          if (!burstLock.acquired) {
            const findLatestBurstGen = () => db.collection('template_generations').findOne(
              {
                userId,
                templateId,
                prompt: generationPrompt,
                createdAt: { $gte: new Date(Date.now() - 30000) }
              },
              { sort: { createdAt: -1 } }
            );
            let latestBurst = await findLatestBurstGen();
            if (!latestBurst) {
              await new Promise((r) => setTimeout(r, 350));
              latestBurst = await findLatestBurstGen();
            }
            const latestBurstThread = latestBurst?.threadId
              ? await db.collection('threads').findOne({ threadId: latestBurst.threadId }, { projection: { status: 1 } })
              : null;

            if (
              latestBurst
              && (INACTIVE_GEN_STATUSES.includes(latestBurst.status) || INACTIVE_GEN_STATUSES.includes(latestBurstThread?.status))
            ) {
              // Prior run already failed/cancelled cleanly inside the window: reclaim stale lock once and allow immediate re-launch
              await db.collection('cron_locks').deleteOne({ _id: burstLockKey }).catch(() => {});
              burstLock = await acquireDistributedLock(db, burstLockKey, 20000);
            } else {
              console.warn(`[generate-template] Duplicate launch burst suppressed for user=${userId} template=${templateId} existing=${latestBurst?.threadId || 'in-flight'}`);
              return {
                statusCode: 200,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  success: true,
                  deduplicated: true,
                  templateId,
                  threadId: latestBurst?.threadId || threadId,
                  status: 'started',
                  autoUploadToYouTube,
                  channelTitle: latestBurst?.channelTitle || userYouTubeChannelTitle || null,
                  creditCost: latestBurst?.creditCost ?? 0,
                  message: `${meta.title} is already queued and rendering.`
                })
              };
            }
          }
        }
      } catch (dedupErr) {
        console.warn('[generate-template] Dedup guard warning:', dedupErr.message);
      }
    }

    // 3. Atomically record the generation in MongoDB
    if (db && userId) {
      try {

        await db.collection('threads').updateOne(
          { threadId },
          {
            $set: {
              threadId,
              userId,
              userEmail: userEmail.toLowerCase(),
              title: meta.title,
              templateId,
              workflowId,
              ...(userYouTubeChannelId ? { channelId: userYouTubeChannelId } : {}),
              ...(userYouTubeChannelTitle ? { channelTitle: userYouTubeChannelTitle } : {}),
              finalSettings: {
                voiceId: resolvedStudio.voiceId || '',
                elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
                ...(resolvedStudio.voiceName ? { voiceName: resolvedStudio.voiceName } : {}),
                voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
                voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
                enableAudioTags: resolvedStudio.enableAudioTags !== false,
                voiceSpeed: resolvedStudio.voiceSpeed,
                musicId: resolvedStudio.musicId,
                musicVolume: resolvedStudio.musicVolume,
                language: payload.language || meta.language || 'English'
              },
              status: 'started',
              isRetry: !!payload.isRetry,
              updatedAt: new Date()
            },
            $setOnInsert: {
              createdAt: new Date(),
              messages: [
                {
                  role: 'system',
                  content: `${payload.isRetry ? '🔄 Retrying' : '1-Click Autonomous Generation started for'} template: ${meta.title}.${generationPrompt ? ` Topic: "${generationPrompt}".` : ' Auto-selecting topic.'} Auto-uploading to YouTube channel: ${userYouTubeChannelTitle || 'Default'}.`,
                  timestamp: new Date().toISOString()
                }
              ]
            }
          },
          { upsert: true }
        );

        // Record generation in template_generations collection for strict quota auditing
        await db.collection('template_generations').insertOne({
          userId,
          userEmail,
          templateId,
          templateTitle: meta.title,
          threadId,
          workflowId,
          isRetry: !!payload.isRetry,
          prompt: generationPrompt,
          channelTitle: userYouTubeChannelTitle || null,
          channelId: userYouTubeChannelId || null,
          createdAt: new Date(),
          status: 'dispatched',
          resetByAdmin: false
        });
      } catch (dbSaveErr) {
        console.warn('[generate-template] Could not save initial thread / generation record:', dbSaveErr.message);
      }
    }

    // -------------------------------------------------------------
    // Section 3.4: Construct Payload for n8n Workflow Dispatch
    // -------------------------------------------------------------
    let postPayload;

    const resolvedMusicId = resolvedStudio.musicId;
    const resolvedMusicVol = resolvedStudio.musicVolume;
    const resolvedMusicUrl = resolvedStudio.musicTrackUrl;

    if (templateId === 'family-micro-drama') {
      postPayload = {
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        privacyStatus: resolvedStudio.privacyStatus,
        uploadMode: resolvedStudio.uploadMode,
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags !== false,
        aspectRatio: '9:16',
        language: 'Hindi',
        timestamp: new Date().toISOString(),
        templateId: 'family-micro-drama',
        showId: 'GKK-001',
        episodeMode: effectiveEpisodeMode,
        customEpisodeTopic: effectiveCustomTopic,
        characterImages
      };
    } else if (templateId === 'islamic-stories-hindi') {
      const showId = payload.showId || 'ISL-001';
      const storyMode = ['random', 'season', 'series', 'custom'].includes(payload.storyMode)
        ? payload.storyMode
        : 'random';
      const seasonTag = payload.seasonTag ? String(payload.seasonTag).trim().toLowerCase() : '';
      const seriesId = payload.seriesId ? String(payload.seriesId).trim() : '';
      const customTopic = storyMode === 'custom'
        ? (String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || '').trim())
        : String(payload.customEpisodeTopic || '').trim();

      let displayPrompt = '';
      if (storyMode === 'custom' && customTopic) {
        displayPrompt = customTopic;
      } else if (storyMode === 'season' && seasonTag) {
        displayPrompt = `Season: ${seasonTag}`;
      } else if (storyMode === 'series' && seriesId) {
        displayPrompt = `Series: ${seriesId}`;
      } else {
        displayPrompt = (typeof payload.prompt === 'string' && payload.prompt.trim()) || 'Random Islamic Story (Curated Library)';
      }

      postPayload = {
        templateId: 'islamic-stories-hindi',
        templateName: meta.name,
        showId: 'ISL-001',
        storyMode,
        seasonTag,
        seriesId,
        customEpisodeTopic: customTopic,
        prompt: displayPrompt,
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        characterImages: (payload.characterImages && typeof payload.characterImages === 'object') ? payload.characterImages : {},
        aspectRatio: payload.aspectRatio || '9:16',
        language: payload.language || 'Hindi',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Cinematic Realistic Historical',
        voiceId: resolvedStudio.voiceId || 'adam',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags !== false,
        voiceSpeed: resolvedStudio.voiceSpeed,
        voiceVolume: resolvedStudio.voiceVolume,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        uploadMode: resolvedStudio.uploadMode,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus,
        timestamp: new Date().toISOString()
      };
    } else if (templateId === 'islamic-stories-60s' || templateId === 'islamic-stories-60s-cinema') {
      const storyMode = ['random', 'series', 'custom'].includes(payload.storyMode)
        ? payload.storyMode
        : 'random';
      const seasonTag = '';
      const seriesId = storyMode === 'series' ? String(payload.seriesId || '').trim() : '';
      const customTopic = storyMode === 'custom'
        ? (String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || '').trim())
        : '';

      let displayPrompt = '';
      if (storyMode === 'custom' && customTopic) {
        displayPrompt = customTopic;
      } else if (storyMode === 'series' && seriesId) {
        displayPrompt = `Series: ${seriesId}`;
      } else {
        displayPrompt = 'Random Islamic Story (Curated 60s Library)';
      }

      postPayload = {
        storyMode,
        templateId: 'islamic-stories-60s',
        templateName: 'Islamic Stories 60s [Hindi]',
        showId: 'ISL-60-001',
        ...(storyMode === 'series' ? { seriesId } : {}),
        ...(storyMode === 'custom' ? { customEpisodeTopic: customTopic, prompt: customTopic } : {}),
        seasonTag,
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        characterImages: (payload.characterImages && typeof payload.characterImages === 'object') ? payload.characterImages : {},
        aspectRatio: '9:16',
        language: 'Hindi',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Cinematic Realistic Historical',
        voiceId: resolvedStudio.voiceId || 'adam',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags !== false,
        voiceSpeed: resolvedStudio.voiceSpeed,
        voiceVolume: resolvedStudio.voiceVolume,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        uploadMode: resolvedStudio.uploadMode,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus,
        timestamp: new Date().toISOString()
      };
    } else if (templateId === 'islamic-stories-60s-cinema') {
      const storyMode = ['random', 'series', 'custom'].includes(payload.storyMode)
        ? payload.storyMode
        : 'random';
      const seasonTag = '';
      const seriesId = storyMode === 'series' ? String(payload.seriesId || '').trim() : '';
      const customTopic = storyMode === 'custom'
        ? (String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || '').trim())
        : '';

      let displayPrompt = '';
      if (storyMode === 'custom' && customTopic) {
        displayPrompt = customTopic;
      } else if (storyMode === 'series' && seriesId) {
        displayPrompt = `Series: ${seriesId}`;
      } else {
        displayPrompt = 'Random Islamic Story (Film-Grade Cinema 60s Library)';
      }

      const [platDoc, modalDoc] = db
        ? await Promise.all([
            db.collection('system_config').findOne({ _id: 'platform_settings' }).catch(() => null),
            db.collection('system_config').findOne({ _id: 'modal_configuration' }).catch(() => null)
          ])
        : [null, null];
      const cinemaCfg = platDoc?.cinemaStudio || {};
      const activeCluster = cinemaCfg.activeModalCluster || modalDoc?.cinemaActiveCluster || 'cmpunktg';
      const resolvedCinemaBase = modalDoc?.cinemaClusters?.[activeCluster]?.url
        || cinemaCfg.modalCinemaUrl
        || `https://${activeCluster}--bangai-cinema-studio-serve.modal.run`;
      const normalizedCinemaUrl = String(resolvedCinemaBase).replace(/\/+$/, '');
      const resolvedResolution = ['480p', '720p'].includes(String(payload.videoResolution || '').trim())
        ? String(payload.videoResolution).trim()
        : (['480p', '720p'].includes(String(cinemaCfg.defaultResolution || '').trim()) ? cinemaCfg.defaultResolution : '480p');
      const resolvedLogoUrl = String(
        payload.logoUrl
        || targetChannel?.avatarUrl
        || targetChannel?.thumbnail
        || cinemaCfg.defaultLogoUrl
        || 'https://bangai.netlify.app/assets/zikr-e-mojiza-logo.png'
      ).trim();
      const resolvedChannelBrand = String(
        payload.channelBrand
        || userYouTubeChannelTitle
        || cinemaCfg.defaultChannelBrand
        || 'Zikr-e-Mojiza'
      ).trim();

      postPayload = {
        storyMode,
        templateId: 'islamic-stories-60s-cinema',
        templateName: meta.name,
        showId: 'ISL-60-001',
        ...(storyMode === 'series' ? { seriesId } : {}),
        ...(storyMode === 'custom' ? { customEpisodeTopic: customTopic, prompt: customTopic } : {}),
        seasonTag,
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        modalCinemaUrl: normalizedCinemaUrl,
        modalHmacSecret: getModalCinemaSecret(),
        videoResolution: resolvedResolution,
        logoUrl: resolvedLogoUrl,
        channelBrand: resolvedChannelBrand,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        characterImages: (payload.characterImages && typeof payload.characterImages === 'object') ? payload.characterImages : {},
        aspectRatio: '9:16',
        language: 'Hindi',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Live-Action IMAX 65mm Historical Epic Cinema (24fps)',
        voiceId: resolvedStudio.voiceId || 'MbS9nsh44HIwAcjGIOe2',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || resolvedStudio.voiceId || 'MbS9nsh44HIwAcjGIOe2',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags === true,
        voiceSpeed: resolvedStudio.voiceSpeed ?? 1.06,
        voiceVolume: resolvedStudio.voiceVolume ?? 1.0,
        musicId: resolvedMusicId || 'none',
        musicTrackUrl: resolvedMusicUrl || '',
        musicVolume: Number.isFinite(resolvedMusicVol) ? resolvedMusicVol : 0,
        uploadMode: resolvedStudio.uploadMode,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus || 'private',
        timestamp: new Date().toISOString()
      };
    } else if (templateId === 'what-actually-happens') {
      const customTopic = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyMode = (payload.storyMode === 'custom' || (payload.storyMode !== 'random' && customTopic.length > 0))
        ? 'custom'
        : 'random';
      const displayPrompt = storyMode === 'custom' && customTopic
        ? customTopic
        : 'Random 3D Simulation Topic (Curated 45s Library)';

      postPayload = {
        storyMode,
        templateId: 'what-actually-happens',
        templateName: 'WHAT ACTUALLY HAPPENS [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'WAH-001',
        ...(storyMode === 'custom' ? { customEpisodeTopic: customTopic, prompt: customTopic } : {}),
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        aspectRatio: '9:16',
        language: 'English',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Photorealistic 3D Scientific Simulation',
        voiceId: resolvedStudio.voiceId || 'adam',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags !== false,
        voiceSpeed: resolvedStudio.voiceSpeed,
        voiceVolume: resolvedStudio.voiceVolume,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        uploadMode: resolvedStudio.uploadMode,
        musicDuration: payload.musicDuration !== undefined ? Number(payload.musicDuration) : 0,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus,
        timestamp: new Date().toISOString()
      };
    } else if (templateId === 'could-you-survive') {
      const customTopic = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyMode = (payload.storyMode === 'custom' || (payload.storyMode !== 'random' && customTopic.length > 0))
        ? 'custom'
        : 'random';
      const displayPrompt = storyMode === 'custom' && customTopic
        ? customTopic
        : 'Random Survival Scenario (Curated 45s Library)';

      postPayload = {
        storyMode,
        templateId: 'could-you-survive',
        templateName: 'COULD YOU SURVIVE [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'CYS-001',
        ...(storyMode === 'custom' ? { customEpisodeTopic: customTopic, prompt: customTopic } : {}),
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        aspectRatio: '9:16',
        language: 'English',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Stylized 3D CGI Blender Animation (Tactical Survival)',
        voiceId: resolvedStudio.voiceId || 'laTmoAT4stwoPzthxjZT',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags === true,
        voiceSpeed: resolvedStudio.voiceSpeed,
        voiceVolume: resolvedStudio.voiceVolume,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        uploadMode: resolvedStudio.uploadMode,
        musicDuration: payload.musicDuration !== undefined ? Number(payload.musicDuration) : 0,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus,
        timestamp: new Date().toISOString()
      };
    } else if (templateId === 'kannada-survival-science') {
      const customTopic = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyMode = (payload.storyMode === 'custom' || (payload.storyMode !== 'random' && customTopic.length > 0))
        ? 'custom'
        : 'random';
      const displayPrompt = storyMode === 'custom' && customTopic
        ? customTopic
        : 'Kannada Survival & Science (Curated 45s Library)';

      postPayload = {
        storyMode,
        templateId: 'kannada-survival-science',
        templateName: 'KANNADA SURVIVAL & SCIENCE [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'KSS-001',
        ...(storyMode === 'custom' ? { customEpisodeTopic: customTopic, prompt: customTopic } : {}),
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        aspectRatio: '9:16',
        language: 'Kannada',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Stylized 3D CGI Blender Animation (Survival & Science Physics)',
        voiceId: resolvedStudio.voiceId || 'ZP395Tqu6ul3fSRx4wAj',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags === true,
        voiceSpeed: resolvedStudio.voiceSpeed,
        voiceVolume: resolvedStudio.voiceVolume,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        uploadMode: resolvedStudio.uploadMode,
        musicDuration: payload.musicDuration !== undefined ? Number(payload.musicDuration) : 0,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus,
        timestamp: new Date().toISOString()
      };
    } else if (templateId === 'kannada-epic-mythology') {
      const customTopic = String(payload.customEpisodeTopic || '').trim() || String(payload.prompt || payload.topic || '').trim();
      const storyMode = (payload.storyMode === 'custom' || (payload.storyMode !== 'random' && customTopic.length > 0))
        ? 'custom'
        : 'random';
      const displayPrompt = storyMode === 'custom' && customTopic
        ? customTopic
        : 'Kannada Epic Mythology & Puranas (Curated 45s Library)';

      postPayload = {
        storyMode,
        templateId: 'kannada-epic-mythology',
        templateName: 'KANNADA EPIC MYTHOLOGY & PURANAS [4 Direct Video Scenes - 45s] - Webhook Based',
        showId: 'KEM-001',
        ...(storyMode === 'custom' ? { customEpisodeTopic: customTopic, prompt: customTopic } : {}),
        rawUserInput: displayPrompt,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
        threadId,
        sessionId,
        callbackUrl,
        webhookSecret,
        autoUploadToYouTube,
        userYouTubeAccessToken,
        userYouTubeChannelId,
        userYouTubeChannelTitle,
        autoLogToSheet,
        userSpreadsheetId,
        userSheetAccessToken,
        userSheetName: userSheetName || 'Production Log',
        aspectRatio: '9:16',
        language: 'Kannada',
        visualStyle: payload.visualStyle || meta.visualStyle || 'Epic Cinematic 3D Mythological CGI (Mahabharata & Puranas)',
        voiceId: resolvedStudio.voiceId || 'ZP395Tqu6ul3fSRx4wAj',
        elevenLabsVoiceId: resolvedStudio.elevenLabsVoiceId || '',
        voiceProvider: resolvedStudio.voiceProvider || 'elevenlabs',
        voiceModel: resolvedStudio.voiceModel || 'elevenlabs-v4',
        enableAudioTags: resolvedStudio.enableAudioTags === true,
        voiceSpeed: resolvedStudio.voiceSpeed,
        voiceVolume: resolvedStudio.voiceVolume,
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        uploadMode: resolvedStudio.uploadMode,
        musicDuration: payload.musicDuration !== undefined ? Number(payload.musicDuration) : 0,
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        privacyStatus: resolvedStudio.privacyStatus,
        timestamp: new Date().toISOString()
      };
    } else {
      postPayload = {
        templateId,
        templateName: meta.name,
        prompt: (payload.prompt || '').trim(),
        callbackUrl,
        threadId,
        sessionId,
        userId: userId || 'anonymous',
        userEmail: userEmail.toLowerCase(),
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
        visualStyle: payload.visualStyle || meta.visualStyle,
        language: payload.language || meta.language,
        aspectRatio: payload.aspectRatio || '9:16',
        // Subtitle settings & styling
        subtitleSettings: resolvedStudio.subtitleSettings,
        subtitleStyle: resolvedStudio.subtitleStyle,
        // Music & volume settings
        musicId: resolvedMusicId,
        musicTrackUrl: resolvedMusicUrl,
        musicVolume: resolvedMusicVol,
        privacyStatus: resolvedStudio.privacyStatus,
        uploadMode: resolvedStudio.uploadMode,
        timestamp: new Date().toISOString()
      };

      // Only attach voiceover fields for non-native voice workflows
      if (templateId !== 'time-travel-influencer') {
        postPayload.voiceId = resolvedStudio.voiceId || 'adam';
        postPayload.elevenLabsVoiceId = resolvedStudio.elevenLabsVoiceId || '';
        postPayload.voiceProvider = resolvedStudio.voiceProvider || 'elevenlabs';
        postPayload.voiceModel = resolvedStudio.voiceModel || 'elevenlabs-v4';
        postPayload.enableAudioTags = resolvedStudio.enableAudioTags !== false;
        postPayload.voiceSpeed = resolvedStudio.voiceSpeed;
        postPayload.voiceVolume = resolvedStudio.voiceVolume;
      } else {
      // Keep influencerGender exactly as it is today
      if (payload.influencerGender) {
        postPayload.influencerGender = payload.influencerGender;
      }

      // 1. Story Mode: "library" | "custom" (custom only if prompt is non-empty)
      const promptText = (payload.prompt || '').trim();
      const effectiveStoryMode = (payload.storyMode === 'custom' && promptText) ? 'custom' : 'library';

      // 2. Series Mode: "new" | "continue" and seriesId
      const effectiveSeriesMode = payload.seriesMode === 'continue' ? 'continue' : 'new';
      let effectiveSeriesId = null;

      if (effectiveSeriesMode === 'continue') {
        effectiveSeriesId = payload.seriesId ? String(payload.seriesId).trim() : null;
        if (!effectiveSeriesId) {
          return {
            statusCode: 400,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'SERIES_ID_REQUIRED',
              message: 'A valid seriesId is required when continuing a series.'
            })
          };
        }

        // Server-side validation: Reject any seriesId that does not belong to the signed-in user
        const isOwner = await verifySeriesOwnership(effectiveSeriesId, user);
        if (!isOwner) {
          return {
            statusCode: 403,
            headers: corsHeaders,
            body: JSON.stringify({
              success: false,
              error: 'SERIES_NOT_OWNED',
              message: 'The selected series does not belong to your account.'
            })
          };
        }
      }

      // 3. Character Mode: recompute characterImageUrl on the server from the chosen mode
      const chosenCharacterMode = ['channel', 'upload', 'random'].includes(payload.characterMode)
        ? payload.characterMode
        : (targetChannel?.characterImageUrl ? 'channel' : (payload.characterImageUrl ? 'upload' : 'random'));

      let resolvedCharacterImageUrl = '';
      let isUploadUrlValid = false;

      if (chosenCharacterMode === 'channel') {
        resolvedCharacterImageUrl = targetChannel?.characterImageUrl || '';
      } else if (chosenCharacterMode === 'upload') {
        const rawUrl = (payload.characterImageUrl && typeof payload.characterImageUrl === 'string')
          ? payload.characterImageUrl.trim()
          : '';
        try {
          if (rawUrl) {
            const parsed = new URL(rawUrl);
            if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && rawUrl.length <= 2048) {
              isUploadUrlValid = true;
              resolvedCharacterImageUrl = rawUrl;
            }
          }
        } catch (e) {
          isUploadUrlValid = false;
        }
      } else {
        // Random mode: empty string, never null and never a placeholder
        resolvedCharacterImageUrl = '';
      }

      // saveChannelFace: boolean (true only when the checkbox is ticked and the URL is valid)
      const isSaveFace = Boolean(
        payload.saveChannelFace === true &&
        chosenCharacterMode === 'upload' &&
        isUploadUrlValid &&
        resolvedCharacterImageUrl
      );

      // Auto-save channel face to database if requested
      if (isSaveFace && db && userYouTubeChannelId) {
        try {
          await db.collection('users').updateOne(
            {
              $or: [{ id: userId }, { _id: userId }, { userId: userId }, { email: userEmail }],
              'youtubeChannels.channelId': userYouTubeChannelId
            },
            {
              $set: {
                'youtubeChannels.$.characterImageUrl': resolvedCharacterImageUrl,
                'youtubeChannels.$.updatedAt': new Date()
              }
            }
          );
          console.log(`[generate-template] Persisted new channel face for channel ${userYouTubeChannelId}: ${resolvedCharacterImageUrl}`);
        } catch (saveErr) {
          console.warn('[generate-template] Could not auto-save channel face:', saveErr.message);
        }
      }

      const channelName = targetChannel?.characterName || (typeof payload.channelCharacterName === 'string' ? payload.channelCharacterName : '');
      const channelGender = targetChannel?.characterGender || (['female', 'male', 'auto'].includes(payload.channelCharacterGender) ? payload.channelCharacterGender : '');

      // ADD these fields after existing fields are built
      postPayload.storyMode = effectiveStoryMode;
      postPayload.seriesMode = effectiveSeriesMode;
      postPayload.seriesId = effectiveSeriesId;
      postPayload.characterMode = chosenCharacterMode;
      postPayload.characterImageUrl = resolvedCharacterImageUrl;
      postPayload.saveChannelFace = isSaveFace;
      postPayload.channelCharacterName = channelName;
      postPayload.channelCharacterGender = channelGender;
    }
  }

    // 3.5. Authorize Template Tier & Atomically Reserve Bang Credits
    const tplRefId = `tpl_${threadId}`;
    const tplAuthz = await authorizeTemplateGeneration(db, {
      userId,
      email: userEmail,
      templateId,
      referenceId: tplRefId,
      isAutopilot: false,
      source: 'web',
      metadata: { threadId, templateId, isRetry: !!payload.isRetry }
    });

    if (!tplAuthz.ok) {
      await releaseBurstLock();
      if (db) {
        await db.collection('template_generations').updateMany(
          { threadId },
          { $set: { status: 'failed', refunded: true, errorMessage: tplAuthz.message || tplAuthz.error, updatedAt: new Date() } }
        ).catch(() => {});
        await db.collection('threads').updateOne(
          { threadId },
          { $set: { status: 'FAILED', errorMessage: tplAuthz.message || tplAuthz.error, updatedAt: new Date() } }
        ).catch(() => {});
      }
      return {
        statusCode: tplAuthz.statusCode || 402,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: tplAuthz.error || 'TEMPLATE_AUTHZ_FAILED',
          message: tplAuthz.message || 'Insufficient Bang Credits or plan tier required for this template.'
        })
      };
    }

    if (db) {
      await db.collection('template_generations').updateMany(
        { threadId },
        { $set: { creditTxRef: tplRefId, creditCost: tplAuthz.creditCost, updatedAt: new Date() } }
      ).catch(() => {});
    }

    const postData = JSON.stringify(postPayload);

    console.log(`[generate-template] Dispatching 1-click template ${templateId} to n8n webhook...`);
    console.log(`[generate-template] Target YouTube: "${userYouTubeChannelTitle || 'None'}", Auto-Upload: ${autoUploadToYouTube}`);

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
      await releaseBurstLock();
      await reconcileGenerationRefund(db, {
        referenceId: tplRefId,
        reason: `Template dispatch network error: ${dispatchErr.message}`
      }).catch(() => {});
      if (db) {
        await db.collection('template_generations').updateMany(
          { threadId },
          { $set: { status: 'failed', refunded: true, errorMessage: dispatchErr.message, updatedAt: new Date() } }
        ).catch(() => {});
        await db.collection('threads').updateOne(
          { threadId },
          { $set: { status: 'FAILED', errorMessage: dispatchErr.message, updatedAt: new Date() } }
        ).catch(() => {});
      }
      throw dispatchErr;
    }

    console.log(`[generate-template] n8n response: status ${res.status}, body: ${respText.slice(0, 150)}`);

    if (!res.ok) {
      await releaseBurstLock();
      let readableErr = `Bang AI render engine returned HTTP ${res.status}. Any reserved credits were automatically refunded.`;
      let rawErrCode = 'WORKFLOW_INACTIVE';
      try {
        const parsedResp = JSON.parse(respText);
        const rawMsg = parsedResp?.message || parsedResp?.errorMessage || parsedResp?.error || '';
        if (rawMsg && /no unused (?:stories|simulation topics|kannada epic mythology topics) left/i.test(String(rawMsg))) {
          readableErr = /kannada epic mythology topics/i.test(String(rawMsg))
            ? 'No unused Kannada Epic Mythology topics left in library for this selection.'
            : (/simulation topics/i.test(String(rawMsg))
              ? 'No unused simulation topics left in library for this selection.'
              : 'No unused stories left for this selection.');
          rawErrCode = 'NO_UNUSED_STORIES';
        } else if (rawMsg) {
          readableErr = String(rawMsg);
        }
      } catch (_) {
        if (/no unused (?:stories|simulation topics|kannada epic mythology topics) left/i.test(respText)) {
          readableErr = /kannada epic mythology topics/i.test(respText)
            ? 'No unused Kannada Epic Mythology topics left in library for this selection.'
            : (/simulation topics/i.test(respText)
              ? 'No unused simulation topics left in library for this selection.'
              : 'No unused stories left for this selection.');
          rawErrCode = 'NO_UNUSED_STORIES';
        }
      }
      await reconcileGenerationRefund(db, {
        referenceId: tplRefId,
        reason: `Template n8n HTTP ${res.status}: ${readableErr}`
      }).catch(() => {});
      if (db) {
        await db.collection('template_generations').updateMany(
          { threadId },
          { $set: { status: 'failed', refunded: true, errorMessage: readableErr, updatedAt: new Date() } }
        ).catch(() => {});
        await db.collection('threads').updateOne(
          { threadId },
          { $set: { status: 'FAILED', errorMessage: readableErr, updatedAt: new Date() } }
        ).catch(() => {});
      }
      return {
        statusCode: rawErrCode === 'NO_UNUSED_STORIES' ? 409 : 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: rawErrCode,
          errorMessage: readableErr,
          message: readableErr
        })
      };
    }

    return {
      statusCode: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        success: true,
        templateId,
        threadId,
        status: 'started',
        autoUploadToYouTube,
        channelTitle: userYouTubeChannelTitle || null,
        remaining: Math.max(0, quota.remaining - 1),
        dailyLimit: quota.dailyLimit,
        usedToday: quota.usedToday + 1,
        creditCost: tplAuthz.creditCost,
        billing: tplAuthz.billing || null,
        message: `${meta.title} generation dispatched successfully.`
      })
    };
  } catch (err) {
    await releaseBurstLock();
    console.error('[generate-template] Fatal error:', err);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: err.message || 'Internal Server Error' })
    };
  }
};
