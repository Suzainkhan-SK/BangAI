// billing-engine.js — Canonical BangAI Subscriptions, Bang Credits & Entitlements Engine
// Single source of truth shared across Admin Control Plane, User Auth, Studios, Automations & REST API.

import crypto from 'crypto';
import { resolveVoiceSpecAsync } from './voice-tiers.js';
import { hasPaidJson2VideoKey } from '../api-keys.js';

const CONFIG_CACHE_TTL_MS = 90 * 1000; // 90s hot reload from MongoDB Atlas
const FAST_TOKEN_CACHE_TTL_MS = 20 * 1000;
let cachedBillingConfig = null;
let lastConfigFetchAt = 0;
let billingIndexesReady = false;
let billingIndexesPromise = null;
const fastTokenCache = new Map();

export const PLAN_ORDER = ['free', 'starter', 'pro', 'agency'];

/**
 * Default live billing & credit configuration.
 * All fields can be edited dynamically in Admin Panel -> Billing, Plans & Credits.
 */
export const DEFAULT_BILLING_CONFIG = {
  _id: 'billing_configuration',
  version: 1,
  enforcementMode: 'shadow', // 'shadow' (logs only, non-blocking) | 'enforced' (strict balance/tier enforcement)
  globalPromoMultiplier: 1.0, // e.g. 0.5 for half-credit Happy Hour promotions
  globalFreeSignupEnabled: true,
  freeSignupCredits: 90,
  maxFreeSignupsPerIpPer24h: 2,

  currencies: {
    INR: { symbol: '₹', label: 'INR (India UPI / Cards)' },
    USD: { symbol: '$', label: 'USD (Global Cards)' },
    USDT: { symbol: 'USDT', label: 'USDT (Crypto)' }
  },

  plans: {
    free: {
      id: 'free',
      name: 'Free Sandbox',
      badge: 'FREE TRIAL',
      tagline: 'Test BangAI autonomous pipelines with 90 one-time welcome credits.',
      active: true,
      popular: false,
      sortOrder: 0,
      pricing: {
        INR: { monthly: 0, annualMonthly: 0 },
        USD: { monthly: 0, annualMonthly: 0 },
        USDT: { monthly: 0, annualMonthly: 0 }
      },
      monthlyCredits: 0,
      signupBonusCredits: 90,
      rolloverPercent: 0,
      topupBonusPercent: 0,
      chat: {
        dailyMessages: 10,
        creditCostAfterLimit: 1,
        fiestaAllowed: false,
        fiestaMaxModels: 1
      },
      templatesAllowed: ['world-mysteries', '3am-horror', 'islamic-stories-hindi', 'islamic-stories-60s', 'islamic-stories-60s-cinema', 'what-actually-happens', 'could-you-survive', 'kannada-survival-science', 'kannada-epic-mythology'],
      director: {
        allowed: true,
        maxFreeRevisions: 3
      },
      thumbnails: {
        allowed: true,
        maxResolution: '1K',
        allowI2I: true,
        allowYoutubeAttach: false
      },
      designStudio: {
        level: 'basic',
        voicePreviewDailyCap: 5,
        subtitlePreviewDailyCap: 1,
        maxPreviewChars: 150,
        customWatermark: false
      },
      stockStudio: {
        allowBangCredits: true,
        maxParagraphs: 2,
        allowByok: false,
        byokFeePerRender: null,
        byokMonthlyCap: 0,
        maxConcurrentJobs: 1
      },
      autopilot: {
        maxActiveSlots: 0
      },
      limits: {
        maxYoutubeChannels: 1,
        maxSheets: 1
      },
      api: {
        enabled: true,
        allowedScopes: ['read'],
        rpm: 15,
        maxKeys: 1,
        webhooksEnabled: false
      }
    },

    starter: {
      id: 'starter',
      name: 'Starter',
      badge: 'CREATOR LITE',
      tagline: 'Affordable launch plan with Templates API, BYOK Stock Studio & 24h Autopilot.',
      active: true,
      popular: false,
      sortOrder: 1,
      pricing: {
        INR: { monthly: 399, annualMonthly: 319 },
        USD: { monthly: 6, annualMonthly: 4.8 },
        USDT: { monthly: 6, annualMonthly: 4.8 }
      },
      monthlyCredits: 350,
      signupBonusCredits: 0,
      rolloverPercent: 0,
      topupBonusPercent: 0,
      chat: {
        dailyMessages: 50,
        creditCostAfterLimit: 1,
        fiestaAllowed: false,
        fiestaMaxModels: 1
      },
      templatesAllowed: ['all'],
      director: {
        allowed: true,
        maxFreeRevisions: 3
      },
      thumbnails: {
        allowed: true,
        maxResolution: '2K',
        allowI2I: true,
        allowYoutubeAttach: true
      },
      designStudio: {
        level: 'standard',
        voicePreviewDailyCap: 25,
        subtitlePreviewDailyCap: 5,
        maxPreviewChars: 350,
        customWatermark: false
      },
      stockStudio: {
        allowBangCredits: true,
        maxParagraphs: 3,
        allowByok: true,
        byokFeePerRender: 2,
        byokMonthlyCap: 30,
        maxConcurrentJobs: 1
      },
      autopilot: {
        maxActiveSlots: 1
      },
      limits: {
        maxYoutubeChannels: 2,
        maxSheets: 2
      },
      api: {
        enabled: true,
        allowedScopes: ['read', 'templates', 'jobs'],
        rpm: 15,
        maxKeys: 1,
        webhooksEnabled: false
      }
    },

    pro: {
      id: 'pro',
      name: 'Creator Pro',
      badge: 'MOST POPULAR',
      tagline: 'Scale faceless channels with 4K Thumbnails, Pro Design Studio & Fiesta Arena.',
      active: true,
      popular: true,
      sortOrder: 2,
      pricing: {
        INR: { monthly: 1299, annualMonthly: 999 },
        USD: { monthly: 19, annualMonthly: 15 },
        USDT: { monthly: 19, annualMonthly: 15 }
      },
      monthlyCredits: 1350,
      signupBonusCredits: 0,
      rolloverPercent: 15,
      topupBonusPercent: 5,
      chat: {
        dailyMessages: 250,
        creditCostAfterLimit: 1,
        fiestaAllowed: true,
        fiestaMaxModels: 3
      },
      templatesAllowed: ['all'],
      director: {
        allowed: true,
        maxFreeRevisions: 5
      },
      thumbnails: {
        allowed: true,
        maxResolution: '4K',
        allowI2I: true,
        allowYoutubeAttach: true
      },
      designStudio: {
        level: 'pro',
        voicePreviewDailyCap: 100,
        subtitlePreviewDailyCap: 25,
        maxPreviewChars: 520,
        customWatermark: false
      },
      stockStudio: {
        allowBangCredits: true,
        maxParagraphs: 6,
        allowByok: true,
        byokFeePerRender: 1,
        byokMonthlyCap: 100,
        maxConcurrentJobs: 2
      },
      autopilot: {
        maxActiveSlots: 3
      },
      limits: {
        maxYoutubeChannels: 5,
        maxSheets: 5
      },
      api: {
        enabled: true,
        allowedScopes: ['read', 'templates', 'thumbnails', 'video_director', 'jobs'],
        rpm: 40,
        maxKeys: 2,
        webhooksEnabled: false
      }
    },

    agency: {
      id: 'agency',
      name: 'Studio Agency',
      badge: 'API & SCALE',
      tagline: 'Full REST API, Webhooks, 10x 24h Autopilots, 20 Channels & Zero BYOK Fee.',
      active: true,
      popular: false,
      sortOrder: 3,
      pricing: {
        INR: { monthly: 3499, annualMonthly: 2799 },
        USD: { monthly: 49, annualMonthly: 39 },
        USDT: { monthly: 49, annualMonthly: 39 }
      },
      monthlyCredits: 4200,
      signupBonusCredits: 0,
      rolloverPercent: 25,
      topupBonusPercent: 10,
      chat: {
        dailyMessages: 1000,
        creditCostAfterLimit: 0,
        fiestaAllowed: true,
        fiestaMaxModels: 5
      },
      templatesAllowed: ['all'],
      director: {
        allowed: true,
        maxFreeRevisions: 99
      },
      thumbnails: {
        allowed: true,
        maxResolution: '4K',
        allowI2I: true,
        allowYoutubeAttach: true
      },
      designStudio: {
        level: 'pro',
        voicePreviewDailyCap: 300,
        subtitlePreviewDailyCap: 75,
        maxPreviewChars: 520,
        customWatermark: true
      },
      stockStudio: {
        allowBangCredits: true,
        maxParagraphs: 10,
        allowByok: true,
        byokFeePerRender: 0,
        byokMonthlyCap: 200,
        maxConcurrentJobs: 4
      },
      autopilot: {
        maxActiveSlots: 10
      },
      limits: {
        maxYoutubeChannels: 20,
        maxSheets: 50
      },
      api: {
        enabled: true,
        allowedScopes: ['read', 'templates', 'thumbnails', 'video_director', 'stock_studio', 'chat', 'jobs'],
        rpm: 100,
        maxKeys: 5,
        webhooksEnabled: true
      }
    }
  },

  features: {
    templates: {
      'world-mysteries': {
        label: 'World Mysteries & Paranormal',
        credits: 65,
        upstreamProfile: '1080p Full Stack (Kie + ElevenLabs + J2V + Zvid)',
        minPlan: 'free',
        enabled: true
      },
      'last-24-hours': {
        label: 'Last 24 Hours [True Stories]',
        credits: 65,
        upstreamProfile: '1080p Full Stack (Kie + ElevenLabs + J2V + Zvid)',
        minPlan: 'starter',
        enabled: true
      },
      '3am-horror': {
        label: '3-AM Horror',
        credits: 65,
        upstreamProfile: '1080p Full Stack (Kie + ElevenLabs + J2V + Zvid)',
        minPlan: 'free',
        enabled: true
      },
      'time-travel-influencer': {
        label: 'Time Travel Influencer',
        credits: 45,
        upstreamProfile: '480p Native Audio (Kie Grok + Zvid)',
        minPlan: 'starter',
        enabled: true
      },
      'family-micro-drama': {
        label: 'Ghar Ki Kahani [Family Drama]',
        credits: 45,
        upstreamProfile: '480p Native Audio (Kie Grok + Zvid)',
        minPlan: 'starter',
        enabled: true
      },
      'islamic-stories-hindi': {
        label: 'Islamic Stories [Hindi]',
        credits: 70,
        upstreamProfile: '1080p Full Stack + Sacred Guard (279 Nodes)',
        minPlan: 'free',
        enabled: true
      },
      'islamic-stories-60s': {
        label: 'Islamic Stories 60s [Hindi]',
        credits: 60,
        upstreamProfile: '1080p Full Stack + Sacred Guard (4 Scenes - 60s)',
        minPlan: 'free',
        enabled: true
      },
      'islamic-stories-60s-cinema': {
        label: 'Islamic Stories 60s — Film-Grade Cinema',
        credits: 65,
        upstreamProfile: 'Film-Grade Cinema v2.0 (Character Lock + Whisper + Dynamic Themes)',
        minPlan: 'free',
        enabled: true
      },
      'what-actually-happens': {
        label: 'What Actually Happens [3D Simulation]',
        credits: 50,
        upstreamProfile: '1080p 3D Physics Sim (4 Scenes - 45s - 16 Cuts)',
        minPlan: 'free',
        enabled: true
      },
      'could-you-survive': {
        label: 'Could You Survive? [3D Tactical Survival]',
        credits: 50,
        upstreamProfile: '1080p 3D Tactical Survival (4 Scenes - 45s - 8 Shots)',
        minPlan: 'free',
        enabled: true
      },
      'kannada-survival-science': {
        label: 'Kannada Survival & Science [3D Simulation]',
        credits: 50,
        upstreamProfile: '1080p 3D Kannada Survival & Science (4 Scenes - 45s)',
        minPlan: 'free',
        enabled: true
      },
      'kannada-epic-mythology': {
        label: 'Kannada Epic Mythology & Puranas [3D Cinematic]',
        credits: 50,
        upstreamProfile: '1080p 3D Kannada Epic Mythology & Puranas (4 Scenes - 45s - 8 Shots)',
        minPlan: 'free',
        enabled: true
      }
    },

    director: {
      baseCredits: 75,
      fourKCredits: 95,
      extraRevisionCredits: 2,
      stage1CancelRefundCredits: 70,
      autoRefundOnError: true
    },

    chat: {
      meteringMode: 'daily_messages', // 'daily_messages' | 'per_message_credit' | 'unlimited'
      creditCostPerMessage: 1,
      overflowChargesCredits: true,
      freeModelsOnly: ['bang-ai-auto', 'bang-ai-flash', 'bang-ai-search'],
      countFiestaPerModel: false
    },

    thumbnails: {
      resolutionMultipliers: {
        '1K': 1.0,
        '2K': 1.5,
        '4K': 2.25
      },
      globalMultiplier: 1.0,
      promptEnhancerCredits: 0,
      youtubeAttachCredits: 2,
      autoRefundOnFail: true
    },

    designStudio: {
      freeCacheReplay: true,
      voiceTierCounts: {
        basic: 679,
        standard: 3000,
        pro: 23000
      }
    },

    stockStudio: {
      meteringMode: 'flat_per_render_with_voice_addon',
      edgeTtsCredits: 12,
      paidVoiceCredits: 22,
      longVideoThresholdSec: 90,
      longVideoExtraPer60s: 8,
      autoRefundOnFail: true
    }
  },

  security: {
    enforceModalHmac: false
  },

  topupPacks: [
    {
      id: 'mini-boost',
      name: 'Mini Boost',
      credits: 200,
      pricing: { INR: 249, USD: 3, USDT: 3 },
      badge: 'STARTER TOP-UP',
      active: true
    },
    {
      id: 'creator-boost',
      name: 'Creator Boost',
      credits: 650,
      pricing: { INR: 699, USD: 9, USDT: 9 },
      badge: 'BEST VALUE',
      active: true
    },
    {
      id: 'scale-boost',
      name: 'Scale Boost',
      credits: 1800,
      pricing: { INR: 1699, USD: 21, USDT: 21 },
      badge: 'HIGH VOLUME',
      active: true
    },
    {
      id: 'agency-reserve',
      name: 'Agency Reserve',
      credits: 5500,
      pricing: { INR: 4599, USD: 57, USDT: 57 },
      badge: 'BULK RESERVE',
      active: true
    }
  ],

  promoCodes: [],

  costAssumptions: {
    usdToInr: 86,
    kieVideoClipUsd: 0.08,
    kieImageUsd: 0.02,
    elevenLabsPerVideoUsd: 0.08,
    json2VideoPerMinUsd: 0.10,
    zvidPerVideoUsd: 0.03,
    modalPerMinUsd: 0.025
  }
};

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Recursively merge saved config onto defaults so new schema fields always exist.
 */
export function deepMergeBilling(base, override) {
  if (!isPlainObject(base)) return override !== undefined ? override : base;
  const out = { ...base };
  if (!isPlainObject(override)) return out;
  for (const [k, v] of Object.entries(override)) {
    if (Array.isArray(v)) {
      out[k] = v;
    } else if (isPlainObject(v) && isPlainObject(base[k])) {
      out[k] = deepMergeBilling(base[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function clearBillingConfigCache() {
  cachedBillingConfig = null;
  lastConfigFetchAt = 0;
}

export async function ensureBillingIndexes(db) {
  if (!db || billingIndexesReady) return;
  if (billingIndexesPromise) return billingIndexesPromise;
  billingIndexesPromise = (async () => {
    try {
      const ledger = db.collection('credit_transactions');
      if (typeof ledger.createIndex === 'function') {
        const chatTurns = db.collection('chat_turns');
        const thumbJobs = db.collection('thumbnail_jobs');
        const devKeys = db.collection('developer_api_keys');
        const apiJobs = db.collection('api_jobs');
        const apiRateLimits = db.collection('api_rate_limits');
        await Promise.all([
          ledger.createIndex(
            { type: 1, referenceId: 1 },
            { name: 'uniq_type_reference', unique: true, partialFilterExpression: { referenceId: { $type: 'string' } } }
          ).catch(() => {}),
          ledger.createIndex({ userId: 1, createdAt: -1 }, { name: 'idx_userId_created' }).catch(() => {}),
          ledger.createIndex({ userEmail: 1, createdAt: -1 }, { name: 'idx_email_created' }).catch(() => {}),
          typeof chatTurns.createIndex === 'function'
            ? chatTurns.createIndex({ createdAt: 1 }, { name: 'ttl_chat_turns_24h', expireAfterSeconds: 86400 }).catch(() => {})
            : Promise.resolve(),
          typeof thumbJobs.createIndex === 'function'
            ? Promise.all([
                thumbJobs.createIndex({ taskId: 1 }, { name: 'idx_thumbnail_jobs_task' }).catch(() => {}),
                thumbJobs.createIndex({ userId: 1, createdAt: -1 }, { name: 'idx_thumbnail_jobs_user' }).catch(() => {}),
                thumbJobs.createIndex({ createdAt: 1 }, { name: 'ttl_thumbnail_jobs_7d', expireAfterSeconds: 604800 }).catch(() => {})
              ])
            : Promise.resolve(),
          typeof devKeys.createIndex === 'function'
            ? Promise.all([
                devKeys.createIndex({ keyHash: 1 }, { name: 'uniq_api_key_hash', unique: true }).catch(() => {}),
                devKeys.createIndex({ userId: 1, revokedAt: 1 }, { name: 'idx_api_keys_user' }).catch(() => {})
              ])
            : Promise.resolve(),
          typeof apiJobs.createIndex === 'function'
            ? Promise.all([
                apiJobs.createIndex({ jobId: 1 }, { name: 'uniq_api_job_id', unique: true }).catch(() => {}),
                apiJobs.createIndex({ userId: 1, createdAt: -1 }, { name: 'idx_api_jobs_user' }).catch(() => {})
              ])
            : Promise.resolve(),
          typeof apiRateLimits.createIndex === 'function'
            ? apiRateLimits.createIndex({ createdAt: 1 }, { name: 'ttl_api_rate_limits', expireAfterSeconds: 120 }).catch(() => {})
            : Promise.resolve()
        ]);
      }
      billingIndexesReady = true;
    } catch (err) {
      console.warn('[billing-engine] Index creation notice:', err.message);
    } finally {
      billingIndexesPromise = null;
    }
  })();
  return billingIndexesPromise;
}

export async function getBillingConfig(db, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedBillingConfig && (now - lastConfigFetchAt < CONFIG_CACHE_TTL_MS)) {
    return cachedBillingConfig;
  }

  if (db) {
    try {
      const saved = await db.collection('system_config').findOne({ _id: 'billing_configuration' });
      if (saved) {
        const merged = deepMergeBilling(DEFAULT_BILLING_CONFIG, saved);
        // Auto-grant newly introduced free templates ONLY if not yet stored in saved billing_configuration
        if (!saved?.features?.templates?.['what-actually-happens'] && Array.isArray(merged?.plans?.free?.templatesAllowed) && !merged.plans.free.templatesAllowed.includes('what-actually-happens') && !merged.plans.free.templatesAllowed.includes('all')) {
          merged.plans.free.templatesAllowed = [...merged.plans.free.templatesAllowed, 'what-actually-happens'];
        }
        if (!saved?.features?.templates?.['could-you-survive'] && Array.isArray(merged?.plans?.free?.templatesAllowed) && !merged.plans.free.templatesAllowed.includes('could-you-survive') && !merged.plans.free.templatesAllowed.includes('all')) {
          merged.plans.free.templatesAllowed = [...merged.plans.free.templatesAllowed, 'could-you-survive'];
        }
        if (!saved?.features?.templates?.['kannada-survival-science'] && Array.isArray(merged?.plans?.free?.templatesAllowed) && !merged.plans.free.templatesAllowed.includes('kannada-survival-science') && !merged.plans.free.templatesAllowed.includes('all')) {
          merged.plans.free.templatesAllowed = [...merged.plans.free.templatesAllowed, 'kannada-survival-science'];
        }
        if (!saved?.features?.templates?.['kannada-epic-mythology'] && Array.isArray(merged?.plans?.free?.templatesAllowed) && !merged.plans.free.templatesAllowed.includes('kannada-epic-mythology') && !merged.plans.free.templatesAllowed.includes('all')) {
          merged.plans.free.templatesAllowed = [...merged.plans.free.templatesAllowed, 'kannada-epic-mythology'];
        }
        cachedBillingConfig = merged;
        lastConfigFetchAt = now;
        return cachedBillingConfig;
      }
    } catch (err) {
      console.warn('[billing-engine] Failed reading billing_configuration from DB:', err.message);
    }
  }

  cachedBillingConfig = deepMergeBilling(DEFAULT_BILLING_CONFIG, {});
  lastConfigFetchAt = now;
  return cachedBillingConfig;
}

export async function saveBillingConfig(db, nextConfig, adminUsername = 'admin') {
  if (!db) throw new Error('Database connection required');
  const merged = deepMergeBilling(DEFAULT_BILLING_CONFIG, nextConfig || {});
  const syncedSignupCredits = Math.max(
    0,
    Number(
      nextConfig?.freeSignupCredits !== undefined
        ? merged.freeSignupCredits
        : (merged.plans?.free?.signupBonusCredits ?? merged.freeSignupCredits ?? 90)
    )
  );
  merged.freeSignupCredits = syncedSignupCredits;
  if (merged.plans?.free) {
    merged.plans.free.signupBonusCredits = syncedSignupCredits;
  }
  merged._id = 'billing_configuration';
  merged.updatedAt = new Date().toISOString();
  merged.updatedBy = adminUsername;

  await db.collection('system_config').updateOne(
    { _id: 'billing_configuration' },
    { $set: merged },
    { upsert: true }
  );
  clearBillingConfigCache();
  return merged;
}

/**
 * Normalize legacy strings ('Creator Pro Plan', 'Free Trial', etc.) to canonical plan keys.
 */
export function resolveUserPlanId(userDoc) {
  if (!userDoc) return 'free';
  if (userDoc.planId && PLAN_ORDER.includes(userDoc.planId)) {
    return userDoc.planId;
  }
  const raw = String(userDoc.plan || userDoc.tier || '').trim().toLowerCase();
  if (!raw || raw.includes('free') || raw.includes('sandbox') || raw.includes('trial')) return 'free';
  if (raw === 'starter' || raw.includes('lite')) return 'starter';
  if (raw.includes('agency') || raw.includes('enterprise') || raw.includes('unlimited')) return 'agency';
  if (raw === 'pro' || raw.includes('creator pro')) return 'pro';
  return 'free';
}

export function getPlanMeta(cfg, planId) {
  const plans = cfg?.plans || DEFAULT_BILLING_CONFIG.plans;
  return plans[planId] || plans.free || DEFAULT_BILLING_CONFIG.plans.free;
}

export function getUserCreditBuckets(userDoc) {
  if (!userDoc) return { subscriptionCredits: 0, topupCredits: 0, totalCredits: 0 };
  const hasBuckets =
    typeof userDoc.subscriptionCredits === 'number' ||
    typeof userDoc.topupCredits === 'number';
  if (hasBuckets) {
    const sub = Math.max(0, Number(userDoc.subscriptionCredits) || 0);
    const topup = Math.max(0, Number(userDoc.topupCredits) || 0);
    return { subscriptionCredits: sub, topupCredits: topup, totalCredits: sub + topup };
  }
  const legacy = typeof userDoc.credits === 'number'
    ? Math.max(0, userDoc.credits)
    : (typeof userDoc.creditsRemaining === 'number' ? Math.max(0, userDoc.creditsRemaining) : 90);
  return { subscriptionCredits: 0, topupCredits: legacy, totalCredits: legacy };
}

export function buildDefaultFreeSignupFields(cfg) {
  const billingCfg = cfg || DEFAULT_BILLING_CONFIG;
  const freePlan = getPlanMeta(billingCfg, 'free');
  const signupBonus = billingCfg.globalFreeSignupEnabled !== false
    ? Math.max(0, Number(billingCfg.freeSignupCredits ?? freePlan.signupBonusCredits ?? 90))
    : 0;
  const now = new Date();
  const todayUtc = now.toISOString().slice(0, 10);
  const monthUtc = now.toISOString().slice(0, 7);

  return {
    planId: 'free',
    plan: freePlan.name || 'Free Sandbox',
    tier: freePlan.name || 'Free Sandbox',
    subscriptionCredits: 0,
    topupCredits: signupBonus,
    credits: signupBonus,
    creditsRemaining: signupBonus,
    unlimitedCredits: false,
    subscriptionStatus: 'active',
    billingInterval: 'none',
    signupBonusGranted: true,
    chatUsage: {
      date: todayUtc,
      countToday: 0,
      month: monthUtc,
      countMonth: 0
    }
  };
}

export function sanitizeBillingFieldsForUser(userDoc, cfg) {
  const billingCfg = cfg || DEFAULT_BILLING_CONFIG;
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(billingCfg, planId);
  const buckets = getUserCreditBuckets(userDoc);
  const todayUtc = new Date().toISOString().slice(0, 10);
  const rawChat = userDoc?.chatUsage || {};
  const chatUsage = {
    date: todayUtc,
    countToday: rawChat.date === todayUtc ? Math.max(0, Number(rawChat.countToday || 0)) : 0,
    month: rawChat.month || todayUtc.slice(0, 7),
    countMonth: Math.max(0, Number(rawChat.countMonth || 0))
  };
  const rawDesign = userDoc?.designUsage || {};
  const designUsage = {
    date: todayUtc,
    voicePreviews: rawDesign.date === todayUtc ? Math.max(0, Number(rawDesign.voicePreviews || 0)) : 0,
    subtitlePreviews: rawDesign.date === todayUtc ? Math.max(0, Number(rawDesign.subtitlePreviews || 0)) : 0
  };
  const planEntitlements = getPlanEntitlements(
    { ...userDoc, planId, chatUsage, designUsage },
    billingCfg
  );

  return {
    planId,
    plan: userDoc?.plan || planMeta.name || 'Free Sandbox',
    tier: userDoc?.tier || planMeta.name || 'Free Sandbox',
    subscriptionCredits: buckets.subscriptionCredits,
    topupCredits: buckets.topupCredits,
    credits: buckets.totalCredits,
    creditsRemaining: buckets.totalCredits,
    unlimitedCredits: Boolean(userDoc?.unlimitedCredits),
    isBanned: Boolean(userDoc?.isBanned),
    subscriptionStatus: userDoc?.subscriptionStatus || 'active',
    billingInterval: userDoc?.billingInterval || 'none',
    chatUsage,
    designUsage,
    planEntitlements
  };
}

export function buildUserQuery(userId, email) {
  const ors = [];
  if (userId) {
    const sid = String(userId);
    ors.push({ id: sid }, { _id: sid }, { userId: sid });
  }
  if (email) {
    const clean = String(email).trim().toLowerCase();
    ors.push({ email: clean }, { email: String(email).trim() });
  }
  return ors.length ? { $or: ors } : null;
}

export async function findUserByIdentity(db, { userId, email }) {
  const query = buildUserQuery(userId, email);
  if (!query || !db) return null;
  return db.collection('users').findOne(query);
}

export function assertUserActive(userDoc) {
  if (userDoc?.isBanned === true) {
    return {
      ok: false,
      statusCode: 403,
      error: 'ACCOUNT_BANNED',
      message: userDoc.banReason
        ? `Your account has been suspended: ${userDoc.banReason}`
        : 'Your account has been suspended. Please contact support.'
    };
  }
  return { ok: true };
}

/**
 * Atomically reserves credits (subscriptionCredits first, then topupCredits).
 * Honors cfg.enforcementMode ('shadow' vs 'enforced') and idempotent referenceId.
 */
export async function atomicReserveCredits(db, {
  userId,
  email,
  amount,
  feature,
  referenceId,
  source = 'web',
  metadata = {},
  forceEnforce = false
}) {
  if (!db) throw new Error('Database connection required');
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const multiplier = Math.max(0, Number(cfg.globalPromoMultiplier ?? 1.0));
  const rawCost = Math.max(0, Math.round(Number(amount || 0) * multiplier));

  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found.' };
  }

  const banCheck = assertUserActive(userDoc);
  if (!banCheck.ok) return banCheck;

  const isShadow = !forceEnforce && cfg.enforcementMode === 'shadow';
  const bucketsBefore = getUserCreditBuckets(userDoc);
  const ledger = db.collection('credit_transactions');
  const now = new Date().toISOString();
  const refId = referenceId ? String(referenceId) : `tx_${crypto.randomBytes(10).toString('hex')}`;

  // Idempotency check if referenceId was already reserved
  const existingTx = await ledger.findOne({ type: isShadow ? 'shadow_debit' : 'debit_reserve', referenceId: refId });
  if (existingTx) {
    return {
      ok: true,
      idempotentHit: true,
      shadowMode: isShadow,
      charged: existingTx.charged ?? rawCost,
      balanceAfter: existingTx.balanceAfter ?? bucketsBefore.totalCredits,
      referenceId: refId
    };
  }

  if (userDoc.unlimitedCredits === true || rawCost === 0 || isShadow) {
    const txDoc = {
      _id: `ctx_${crypto.randomBytes(10).toString('hex')}`,
      userId: userDoc.id || String(userDoc._id),
      userEmail: String(userDoc.email || email || '').toLowerCase(),
      source,
      type: isShadow ? 'shadow_debit' : 'debit_reserve',
      feature,
      referenceId: refId,
      amount: isShadow || userDoc.unlimitedCredits ? 0 : -rawCost,
      intendedAmount: rawCost,
      fromSubscription: 0,
      fromTopup: 0,
      balanceBefore: bucketsBefore.totalCredits,
      balanceAfter: bucketsBefore.totalCredits,
      unlimitedBypass: Boolean(userDoc.unlimitedCredits),
      shadowMode: isShadow,
      metadata,
      createdAt: now
    };
    await ledger.insertOne(txDoc).catch(() => {});
    return {
      ok: true,
      shadowMode: isShadow,
      charged: isShadow || userDoc.unlimitedCredits ? 0 : rawCost,
      intendedAmount: rawCost,
      balanceAfter: bucketsBefore.totalCredits,
      referenceId: refId
    };
  }

  // Atomic conditional deduction using MongoDB aggregation update pipeline
  const usersCol = db.collection('users');
  const identityQuery = buildUserQuery(userDoc.id || userDoc._id, userDoc.email);
  const filter = {
    $and: [
      identityQuery,
      { isBanned: { $ne: true } },
      {
        $expr: {
          $gte: [
            {
              $add: [
                { $ifNull: ['$subscriptionCredits', 0] },
                { $ifNull: ['$topupCredits', { $ifNull: ['$credits', 90] }] }
              ]
            },
            rawCost
          ]
        }
      }
    ]
  };

  const updatePipeline = [
    {
      $set: {
        _curSub: { $max: [0, { $ifNull: ['$subscriptionCredits', 0] }] },
        _curTopup: { $max: [0, { $ifNull: ['$topupCredits', { $ifNull: ['$credits', 90] }] }] }
      }
    },
    {
      $set: {
        _fromSub: { $min: ['$_curSub', rawCost] }
      }
    },
    {
      $set: {
        _fromTopup: { $subtract: [rawCost, '$_fromSub'] },
        subscriptionCredits: { $subtract: ['$_curSub', '$_fromSub'] }
      }
    },
    {
      $set: {
        topupCredits: { $subtract: ['$_curTopup', '$_fromTopup'] },
        credits: {
          $add: [
            '$subscriptionCredits',
            { $subtract: ['$_curTopup', '$_fromTopup'] }
          ]
        }
      }
    },
    {
      $set: {
        creditsRemaining: '$credits',
        updatedAt: now
      }
    },
    { $unset: ['_curSub', '_curTopup', '_fromSub', '_fromTopup'] }
  ];

  const updated = await usersCol.findOneAndUpdate(filter, updatePipeline, {
    returnDocument: 'after'
  });
  const afterDoc = updated?.value !== undefined ? updated.value : updated;

  if (!afterDoc) {
    return {
      ok: false,
      statusCode: 402,
      error: 'INSUFFICIENT_CREDITS',
      required: rawCost,
      available: bucketsBefore.totalCredits,
      message: `Insufficient Bang Credits. This action requires ${rawCost} credits, and you have ${bucketsBefore.totalCredits} credits remaining.`
    };
  }

  const bucketsAfter = getUserCreditBuckets(afterDoc);
  const fromSub = Math.max(0, bucketsBefore.subscriptionCredits - bucketsAfter.subscriptionCredits);
  const fromTopup = Math.max(0, bucketsBefore.topupCredits - bucketsAfter.topupCredits);

  await ledger.insertOne({
    _id: `ctx_${crypto.randomBytes(10).toString('hex')}`,
    userId: afterDoc.id || String(afterDoc._id),
    userEmail: String(afterDoc.email || email || '').toLowerCase(),
    source,
    type: 'debit_reserve',
    feature,
    referenceId: refId,
    amount: -rawCost,
    intendedAmount: rawCost,
    fromSubscription: fromSub,
    fromTopup: fromTopup,
    balanceBefore: bucketsBefore.totalCredits,
    balanceAfter: bucketsAfter.totalCredits,
    metadata,
    createdAt: now
  });

  return {
    ok: true,
    shadowMode: false,
    charged: rawCost,
    fromSubscription: fromSub,
    fromTopup,
    balanceAfter: bucketsAfter.totalCredits,
    subscriptionCredits: bucketsAfter.subscriptionCredits,
    topupCredits: bucketsAfter.topupCredits,
    referenceId: refId
  };
}

/**
 * Idempotently refunds a previously reserved transaction (exact full or partial amount).
 */
export async function atomicRefundCredits(db, {
  referenceId,
  userId,
  email,
  reason = 'Generation failed — automatic refund',
  partialAmount = null
}) {
  if (!db || !referenceId) return { ok: false, reason: 'Missing db or referenceId' };
  await ensureBillingIndexes(db);

  const ledger = db.collection('credit_transactions');
  const refId = String(referenceId);
  const original = await ledger.findOne({
    referenceId: refId,
    type: { $in: ['debit_reserve', 'shadow_debit'] }
  });

  if (!original) {
    return { ok: false, notFound: true, reason: 'No matching debit transaction found' };
  }

  const now = new Date().toISOString();
  if (original.type === 'shadow_debit' || original.charged === 0 || original.amount === 0) {
    try {
      await ledger.insertOne({
        _id: `ctx_${crypto.randomBytes(10).toString('hex')}`,
        userId: original.userId,
        userEmail: original.userEmail,
        source: 'system',
        type: 'refund',
        feature: original.feature,
        referenceId: refId,
        amount: 0,
        balanceAfter: original.balanceAfter,
        shadowMode: true,
        metadata: { reason, originalTxId: original._id },
        createdAt: now
      });
    } catch (e) {
      if (e.code === 11000) return { ok: true, alreadyRefunded: true };
    }
    return { ok: true, shadowMode: true, refundedAmount: 0 };
  }

  const maxRefund = Math.abs(Number(original.amount || 0));
  const refundAmt = partialAmount !== null
    ? Math.min(maxRefund, Math.max(0, Math.round(Number(partialAmount))))
    : maxRefund;

  if (refundAmt === 0) return { ok: true, refundedAmount: 0 };

  // Split refund back proportionally into topup & subscription buckets
  const origTopup = Math.max(0, Number(original.fromTopup || 0));
  const toTopup = Math.min(origTopup, refundAmt);
  const toSub = refundAmt - toTopup;

  try {
    await ledger.insertOne({
      _id: `ctx_${crypto.randomBytes(10).toString('hex')}`,
      userId: original.userId,
      userEmail: original.userEmail,
      source: 'system',
      type: 'refund',
      feature: original.feature,
      referenceId: refId,
      amount: refundAmt,
      toSubscription: toSub,
      toTopup,
      balanceBefore: original.balanceAfter,
      balanceAfter: original.balanceAfter + refundAmt,
      metadata: { reason, originalTxId: original._id },
      createdAt: now
    });
  } catch (e) {
    if (e.code === 11000) {
      return { ok: true, alreadyRefunded: true };
    }
    throw e;
  }

  const query = buildUserQuery(userId || original.userId, email || original.userEmail);
  await db.collection('users').updateOne(query, {
    $inc: {
      subscriptionCredits: toSub,
      topupCredits: toTopup,
      credits: refundAmt,
      creditsRemaining: refundAmt
    },
    $set: { updatedAt: now }
  });

  return { ok: true, refundedAmount: refundAmt, toSubscription: toSub, toTopup };
}

/**
 * Admin / CRM / Webhook helper to adjust user plan, credit buckets, unlimited flag, or ban status.
 */
export async function adjustUserBilling(db, {
  email,
  userId,
  adminUsername = 'admin',
  planId = null,
  subscriptionCreditsDelta = 0,
  topupCreditsDelta = 0,
  setSubscriptionCredits = null,
  setTopupCredits = null,
  unlimitedCredits = undefined,
  isBanned = undefined,
  banReason = undefined,
  reason = 'Admin Panel Billing Adjustment'
}) {
  if (!db) throw new Error('Database required');
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) throw new Error(`User not found: ${email || userId}`);

  const before = getUserCreditBuckets(userDoc);
  let nextSub = before.subscriptionCredits;
  let nextTopup = before.topupCredits;

  if (setSubscriptionCredits !== null && setSubscriptionCredits !== undefined) {
    nextSub = Math.max(0, Number(setSubscriptionCredits) || 0);
  } else if (subscriptionCreditsDelta) {
    nextSub = Math.max(0, nextSub + Number(subscriptionCreditsDelta));
  }

  if (setTopupCredits !== null && setTopupCredits !== undefined) {
    nextTopup = Math.max(0, Number(setTopupCredits) || 0);
  } else if (topupCreditsDelta) {
    nextTopup = Math.max(0, nextTopup + Number(topupCreditsDelta));
  }

  const nextTotal = nextSub + nextTopup;
  const targetPlanId = planId && PLAN_ORDER.includes(planId) ? planId : resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, targetPlanId);
  const now = new Date().toISOString();

  const updateFields = {
    planId: targetPlanId,
    plan: planMeta.name,
    tier: planMeta.name,
    subscriptionCredits: nextSub,
    topupCredits: nextTopup,
    credits: nextTotal,
    creditsRemaining: nextTotal,
    updatedAt: now
  };

  if (unlimitedCredits !== undefined) updateFields.unlimitedCredits = Boolean(unlimitedCredits);
  if (isBanned !== undefined) updateFields.isBanned = Boolean(isBanned);
  if (banReason !== undefined) updateFields.banReason = String(banReason).trim();

  await db.collection('users').updateOne(
    { _id: userDoc._id },
    { $set: updateFields }
  );

  const delta = nextTotal - before.totalCredits;
  if (delta !== 0 || planId) {
    await db.collection('credit_transactions').insertOne({
      _id: `ctx_${crypto.randomBytes(10).toString('hex')}`,
      userId: userDoc.id || String(userDoc._id),
      userEmail: String(userDoc.email || email || '').toLowerCase(),
      source: 'admin',
      type: 'admin_adjust',
      feature: 'admin_override',
      amount: delta,
      balanceBefore: before.totalCredits,
      balanceAfter: nextTotal,
      metadata: {
        adminUsername,
        reason,
        previousPlanId: resolveUserPlanId(userDoc),
        newPlanId: targetPlanId,
        subscriptionCredits: nextSub,
        topupCredits: nextTopup
      },
      createdAt: now
    });
  }

  return {
    email: userDoc.email,
    planId: targetPlanId,
    plan: planMeta.name,
    subscriptionCredits: nextSub,
    topupCredits: nextTopup,
    credits: nextTotal,
    unlimitedCredits: unlimitedCredits !== undefined ? Boolean(unlimitedCredits) : Boolean(userDoc.unlimitedCredits),
    isBanned: isBanned !== undefined ? Boolean(isBanned) : Boolean(userDoc.isBanned)
  };
}

// Curated Core 10 ElevenLabs voices accessible on Free Sandbox ('basic')
export const FREE_NATIVE_VOICE_IDS = new Set([
  'adam', 'laura', 'liam', 'brian', 'george', 'daniel', 'lily', 'sarah', 'jessica', 'roger', 'aarav', 'priya',
  'pNInz6obpgDQGcFmaJgB', // Adam
  'FGY2WhTYpPnrIDTdsKH5', // Laura
  'TX3LPaxmHKxFdv7VOQHJ', // Liam / Aarav
  'nPczCjzI2devNBz1zQrb', // Brian
  'JBFqnCBsd6RMkjVDRZzb', // George
  'onwK4e9ZLuTAKqWW03F9', // Daniel
  'pFZP5JQG7iQjIQuC4Bku', // Lily
  'EXAVITQu4vr4xnSDxMaL', // Sarah / Priya
  'cgSgspJ2msm6clMCkdW9', // Jessica
  'CwhRBWXzGAHq8TQ4Fs17'  // Roger
]);

// All Native ElevenLabs voices accessible on Starter+ ('standard')
export const ALL_NATIVE_VOICE_IDS = new Set([
  ...FREE_NATIVE_VOICE_IDS,
  'charlie', 'river', 'will', 'eric', 'chris', 'alice', 'matilda', 'bella', 'bill', 'callum', 'harry',
  'antoni', 'arnold', 'domi', 'elli', 'josh', 'charlotte', 'drew', 'james', 'jeremy', 'freya', 'glinda',
  'IKne3meq5aSn9XLyUdCD', // Charlie
  'SAz9YHcvj6GT2YYXdXww', // River
  'bIHbv24MWmeRgasZH58o', // Will
  'cjVigY5qzO86Huf0OWal', // Eric
  'iP95p4xoKVk53GoZ742B', // Chris
  'Xb7hH8MSUJpSbSDYk0k2', // Alice
  'XrExE9yKIg1WjnnlVkGX', // Matilda
  'hpp4J3VqNfWAUOO0d1Us', // Bella
  'pqHfZKP75CvOlQylNhV4', // Bill
  'N2lVS1w4EtoT3dr4eOWO', // Callum
  'SOYHLrjzK2X1ezoPC6cr', // Harry
  'ErXwobaYiN019PkySvjV', // Antoni
  'VR6AewLTigWG4xSOukaG', // Arnold
  'AZnzlk1XvdvUeBnXmlld', // Domi
  'MF3mGyEYCl7XYWbV9V6O', // Elli
  'TxGEqnHWrfWFTfGW9XjX', // Josh
  'XB0fDUnXU5powFXDhCwa', // Charlotte
  'ZQe5CZNOzWyzPSCn5a3c', // James
  'bVMeCyTHy58xNoL34h3p', // Jeremy
  'jsCqWAovK2LkecY7zXl4', // Freya
  'z9fAnlkpzviPz146aGWm', // Glinda
  'g5CIjZEefAph4nJUjvjv'  // River alt
]);

/**
 * Computes normalized live feature entitlements and daily usage counters for a user.
 */
export function getPlanEntitlements(userDoc, billingCfg) {
  const cfg = billingCfg || DEFAULT_BILLING_CONFIG;
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const unlimited = Boolean(userDoc?.unlimitedCredits);
  const todayUtc = new Date().toISOString().slice(0, 10);

  const rawChat = userDoc?.chatUsage || {};
  const chatUsedToday = rawChat.date === todayUtc ? Math.max(0, Number(rawChat.countToday || 0)) : 0;
  const planChat = planMeta.chat || {};
  const chatCfg = cfg.features?.chat || {};
  const dailyMessages = unlimited ? 999999 : Math.max(0, Number(planChat.dailyMessages ?? 10));

  const rawDesign = userDoc?.designUsage || {};
  const voiceUsedToday = rawDesign.date === todayUtc ? Math.max(0, Number(rawDesign.voicePreviews || 0)) : 0;
  const subtitleUsedToday = rawDesign.date === todayUtc ? Math.max(0, Number(rawDesign.subtitlePreviews || 0)) : 0;
  const planDesign = planMeta.designStudio || {};
  const designGlobal = cfg.features?.designStudio || {};
  const designLevel = unlimited ? 'pro' : (planDesign.level || 'basic');
  const voiceTierCounts = designGlobal.voiceTierCounts || { basic: 679, standard: 3000, pro: 23000 };
  const voiceCatalogCap = unlimited
    ? 23000
    : Number(voiceTierCounts[designLevel] ?? (designLevel === 'pro' ? 23000 : designLevel === 'standard' ? 3000 : 679));

  return {
    enforcementMode: cfg.enforcementMode || 'shadow',
    planId,
    planName: planMeta.name || 'Free Sandbox',
    unlimitedCredits: unlimited,
    chat: {
      meteringMode: chatCfg.meteringMode || 'daily_messages',
      dailyMessages,
      usedToday: chatUsedToday,
      remainingToday: Math.max(0, dailyMessages - chatUsedToday),
      creditCostPerMessage: Math.max(0, Number(chatCfg.creditCostPerMessage ?? 1)),
      creditCostAfterLimit: unlimited ? 0 : Math.max(0, Number(planChat.creditCostAfterLimit ?? chatCfg.creditCostPerMessage ?? 1)),
      overflowChargesCredits: chatCfg.overflowChargesCredits !== false,
      freeModelsOnly: Array.isArray(chatCfg.freeModelsOnly) ? chatCfg.freeModelsOnly : ['bang-ai-auto', 'bang-ai-flash', 'bang-ai-search'],
      fiestaAllowed: unlimited ? true : Boolean(planChat.fiestaAllowed),
      fiestaMaxModels: unlimited ? 7 : Math.max(1, Number(planChat.fiestaMaxModels || 1)),
      countFiestaPerModel: Boolean(chatCfg.countFiestaPerModel)
    },
    designStudio: {
      level: designLevel,
      voicePreviewDailyCap: unlimited ? 99999 : Math.max(0, Number(planDesign.voicePreviewDailyCap ?? 5)),
      voiceUsedToday,
      voiceRemainingToday: Math.max(0, (unlimited ? 99999 : Number(planDesign.voicePreviewDailyCap ?? 5)) - voiceUsedToday),
      subtitlePreviewDailyCap: unlimited ? 99999 : Math.max(0, Number(planDesign.subtitlePreviewDailyCap ?? 1)),
      subtitleUsedToday,
      subtitleRemainingToday: Math.max(0, (unlimited ? 99999 : Number(planDesign.subtitlePreviewDailyCap ?? 1)) - subtitleUsedToday),
      maxPreviewChars: unlimited ? 520 : Math.max(50, Number(planDesign.maxPreviewChars ?? 150)),
      voiceCatalogCap,
      customWatermark: unlimited ? true : Boolean(planDesign.customWatermark),
      freeCacheReplay: designGlobal.freeCacheReplay !== false
    },
    stockStudio: (() => {
      const sp = planMeta.stockStudio || {};
      const sg = cfg.features?.stockStudio || {};
      const monthUtc = todayUtc.slice(0, 7);
      const rawByok = userDoc?.byokUsage || {};
      const byokUsedThisMonth = rawByok.month === monthUtc ? Math.max(0, Number(rawByok.count || 0)) : 0;
      const byokMonthlyCap = unlimited ? 99999 : Math.max(0, Number(sp.byokMonthlyCap ?? 0));
      return {
        allowBangCredits: sp.allowBangCredits !== false,
        maxParagraphs: unlimited ? 10 : Math.max(1, Number(sp.maxParagraphs ?? 2)),
        allowByok: unlimited ? true : Boolean(sp.allowByok),
        byokFeePerRender: unlimited ? 0 : Math.max(0, Number(sp.byokFeePerRender ?? 2)),
        byokMonthlyCap,
        byokUsedThisMonth,
        byokRemainingThisMonth: Math.max(0, byokMonthlyCap - byokUsedThisMonth),
        maxConcurrentJobs: unlimited ? 10 : Math.max(1, Number(sp.maxConcurrentJobs ?? 1)),
        edgeTtsCredits: Math.max(0, Number(sg.edgeTtsCredits ?? 12)),
        paidVoiceCredits: Math.max(0, Number(sg.paidVoiceCredits ?? 22)),
        longVideoThresholdSec: Math.max(30, Number(sg.longVideoThresholdSec ?? 90)),
        longVideoExtraPer60s: Math.max(0, Number(sg.longVideoExtraPer60s ?? 8))
      };
    })(),
    thumbnails: {
      ...(planMeta.thumbnails || {}),
      allowYoutubeAttach: unlimited ? true : Boolean(planMeta.thumbnails?.allowYoutubeAttach),
      youtubeAttachCredits: Math.max(0, Number(cfg.features?.thumbnails?.youtubeAttachCredits ?? 2))
    },
    director: planMeta.director || {},
    templatesAllowed: planMeta.templatesAllowed || ['all'],
    autopilot: planMeta.autopilot || {},
    limits: planMeta.limits || {},
    api: {
      ...(planMeta.api || {}),
      enabled: unlimited || Boolean(planMeta.api?.enabled),
      allowedScopes: unlimited
        ? [...ALL_API_SCOPES]
        : Array.from(new Set(planMeta.api?.enabled ? ['read', ...(planMeta.api?.allowedScopes || [])] : (planMeta.api?.allowedScopes || []))),
      rpm: unlimited ? 300 : Number(planMeta.api?.rpm ?? 0),
      maxKeys: unlimited ? 20 : Number(planMeta.api?.maxKeys ?? 0),
      webhooksEnabled: unlimited || Boolean(planMeta.api?.webhooksEnabled)
    }
  };
}

/**
 * Authorizes & meters a conversational chat turn across Edge SSE (/api/chat) and Node (/chat).
 * Guarantees ban checks, turnId idempotency (Fiesta batch & fallback dedupe), and shadow/enforced telemetry.
 */
export async function authorizeChatTurn(db, {
  userId,
  email,
  modelKey = 'bang-ai-auto',
  fiesta = false,
  fiestaModelsCount = 1,
  autoRouted = false,
  turnId = null,
  source = 'chat'
}) {
  if (!db) {
    return { ok: true, shadowMode: true, creditsRemaining: 90 };
  }
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found. Please sign in again.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const planChat = planMeta.chat || {};
  const chatCfg = cfg.features?.chat || {};
  const cleanTurnId = turnId ? String(turnId).slice(0, 120) : null;

  // Idempotency check across Fiesta parallel streams or Edge -> Function fallback
  if (cleanTurnId) {
    const existingTurn = await db.collection('chat_turns').findOne({ _id: `${uid}:${cleanTurnId}` }).catch(() => null);
    if (existingTurn && existingTurn.result) {
      return {
        ...existingTurn.result,
        idempotentHit: true
      };
    }
  }

  // 1. Check Fiesta Multi-Model Arena permission
  if (fiesta && !unlimited) {
    const maxModels = Math.max(1, Number(planChat.fiestaMaxModels || 1));
    if (!planChat.fiestaAllowed) {
      if (isEnforced) {
        return {
          ok: false,
          statusCode: 403,
          error: 'TIER_UPGRADE_REQUIRED',
          feature: 'fiesta',
          message: 'AI Fiesta Multi-Model Arena unlocks on Creator Pro. Switch to Single Model or upgrade your plan.'
        };
      }
    } else if (Number(fiestaModelsCount || 1) > maxModels) {
      if (isEnforced) {
        return {
          ok: false,
          statusCode: 403,
          error: 'TIER_LIMIT_EXCEEDED',
          feature: 'fiesta',
          limit: maxModels,
          message: `Your ${planMeta.name} plan allows comparing up to ${maxModels} models at once in AI Fiesta.`
        };
      }
    }
  }

  // 2. Check Free model allow-list (only when user explicitly chose a flagship manual model)
  const freeModelsOnly = Array.isArray(chatCfg.freeModelsOnly) ? chatCfg.freeModelsOnly : ['bang-ai-auto', 'bang-ai-flash', 'bang-ai-search'];
  const requestedKey = String(modelKey || 'bang-ai-auto');
  const isModelGatedOnFree = (
    planId === 'free' &&
    !fiesta &&
    !unlimited &&
    !autoRouted &&
    requestedKey !== 'bang-ai-auto' &&
    requestedKey !== 'auto' &&
    !freeModelsOnly.includes(requestedKey)
  );
  if (isModelGatedOnFree && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'chat_model',
      modelKey: requestedKey,
      message: `${requestedKey} unlocks on Starter & Pro plans. Free Sandbox includes Auto, Flash, and Search models.`
    };
  }

  // 3. Increment daily chat usage atomically & evaluate metering mode
  const meteringMode = chatCfg.meteringMode || 'daily_messages';
  const units = (fiesta && chatCfg.countFiestaPerModel) ? Math.max(1, Number(fiestaModelsCount || 1)) : 1;
  const now = new Date().toISOString();
  const todayUtc = now.slice(0, 10);
  const monthUtc = now.slice(0, 7);
  const dailyCap = Math.max(0, Number(planChat.dailyMessages ?? 10));
  const usersCol = db.collection('users');
  const idQuery = buildUserQuery(uid, uEmail);

  let chatFilter = idQuery;
  if (meteringMode === 'daily_messages' && !unlimited && isEnforced && chatCfg.overflowChargesCredits === false) {
    // Hard daily cap when overflow credits are disabled in Admin
    chatFilter = {
      $and: [
        idQuery,
        {
          $expr: {
            $lte: [
              {
                $add: [
                  { $cond: [{ $eq: ['$chatUsage.date', todayUtc] }, { $ifNull: ['$chatUsage.countToday', 0] }, 0] },
                  units
                ]
              },
              dailyCap
            ]
          }
        }
      ]
    };
  }

  const usageRes = await usersCol.findOneAndUpdate(
    chatFilter,
    [
      {
        $set: {
          chatUsage: {
            date: todayUtc,
            countToday: {
              $add: [
                { $cond: [{ $eq: ['$chatUsage.date', todayUtc] }, { $ifNull: ['$chatUsage.countToday', 0] }, 0] },
                units
              ]
            },
            month: monthUtc,
            countMonth: {
              $add: [
                { $cond: [{ $eq: ['$chatUsage.month', monthUtc] }, { $ifNull: ['$chatUsage.countMonth', 0] }, 0] },
                units
              ]
            }
          },
          updatedAt: now
        }
      }
    ],
    { returnDocument: 'after' }
  );
  const updatedDoc = usageRes?.value !== undefined ? usageRes.value : usageRes;

  if (!updatedDoc) {
    return {
      ok: false,
      statusCode: 429,
      error: 'DAILY_CHAT_LIMIT_REACHED',
      limit: dailyCap,
      message: `Daily AI Chat limit (${dailyCap}/day on ${planMeta.name}) reached. Upgrade your plan or wait until tomorrow (UTC).`
    };
  }

  const countAfter = Number(updatedDoc.chatUsage?.countToday || units);
  const countBefore = Math.max(0, countAfter - units);
  let chargedCredits = 0;
  let balanceAfter = getUserCreditBuckets(updatedDoc).totalCredits;
  let overflowUsed = false;

  if (meteringMode === 'per_message_credit' && !unlimited) {
    const cost = Math.max(0, Number(chatCfg.creditCostPerMessage ?? 1)) * units;
    if (cost > 0) {
      const charge = await atomicReserveCredits(db, {
        userId: uid,
        email: uEmail,
        amount: cost,
        feature: fiesta ? 'chat_fiesta_message' : 'chat_message',
        referenceId: cleanTurnId ? `chat_${cleanTurnId}` : `chat_${crypto.randomBytes(8).toString('hex')}`,
        source,
        metadata: { modelKey: requestedKey, units, meteringMode }
      });
      if (!charge.ok) {
        await usersCol.updateOne({ _id: updatedDoc._id }, { $inc: { 'chatUsage.countToday': -units, 'chatUsage.countMonth': -units } }).catch(() => {});
        return charge;
      }
      chargedCredits = charge.charged || 0;
      balanceAfter = charge.balanceAfter ?? balanceAfter;
    }
  } else if (meteringMode === 'daily_messages' && !unlimited) {
    const overflowUnits = Math.max(0, countAfter - Math.max(countBefore, dailyCap));
    if (overflowUnits > 0) {
      overflowUsed = true;
      const unitCost = Math.max(0, Number(planChat.creditCostAfterLimit ?? chatCfg.creditCostPerMessage ?? 1));
      const overflowCost = overflowUnits * unitCost;
      if (overflowCost > 0) {
        const charge = await atomicReserveCredits(db, {
          userId: uid,
          email: uEmail,
          amount: overflowCost,
          feature: 'chat_overflow',
          referenceId: cleanTurnId ? `chat_${cleanTurnId}` : `chat_${crypto.randomBytes(8).toString('hex')}`,
          source,
          metadata: { modelKey: requestedKey, overflowUnits, dailyCap, countAfter }
        });
        if (!charge.ok) {
          await usersCol.updateOne({ _id: updatedDoc._id }, { $inc: { 'chatUsage.countToday': -units, 'chatUsage.countMonth': -units } }).catch(() => {});
          return charge;
        }
        chargedCredits = charge.charged || 0;
        balanceAfter = charge.balanceAfter ?? balanceAfter;
      }
    }
  }

  const finalEntitlements = getPlanEntitlements(updatedDoc, cfg);
  const billingSnapshot = {
    planId,
    plan: planMeta.name,
    credits: balanceAfter,
    creditsRemaining: balanceAfter,
    chatUsage: updatedDoc.chatUsage,
    planEntitlements: finalEntitlements
  };

  const result = {
    ok: true,
    shadowMode: !isEnforced,
    planId,
    meteringMode,
    chargedCredits,
    overflowUsed,
    usedToday: countAfter,
    dailyMessages: dailyCap,
    remainingDailyMessages: Math.max(0, dailyCap - countAfter),
    billing: billingSnapshot
  };

  if (cleanTurnId) {
    await db.collection('chat_turns').insertOne({
      _id: `${uid}:${cleanTurnId}`,
      userId: uid,
      result,
      createdAt: new Date()
    }).catch(() => {});
  }

  return result;
}

/**
 * Authorizes & meters Design Studio voice synthesis and subtitle video preview renders.
 */
export async function authorizeDesignPreview(db, {
  userId,
  email,
  kind = 'voice', // 'voice' | 'subtitle'
  text = '',
  voiceId = '',
  provider = 'elevenlabs',
  subtitleSettings = null,
  requestId = null,
  dryRun = false
}) {
  if (!db) {
    return { ok: true, shadowMode: true };
  }
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'Please sign in again to use Design Studio.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const planDesign = planMeta.designStudio || {};
  const designLevel = unlimited ? 'pro' : (planDesign.level || 'basic');
  const maxPreviewChars = unlimited ? 520 : Math.max(50, Number(planDesign.maxPreviewChars ?? 150));

  const trimmedText = String(text || '').trim();
  if (trimmedText.length > maxPreviewChars && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'PREVIEW_CHAR_LIMIT',
      maxChars: maxPreviewChars,
      message: `Your ${planMeta.name} plan allows up to ${maxPreviewChars} characters per preview. Shorten text or upgrade your plan.`
    };
  }

  let resolvedVoiceSpec = null;
  if (kind === 'voice') {
    resolvedVoiceSpec = await resolveVoiceSpecAsync(voiceId, provider);
    if (!resolvedVoiceSpec.freeAllowed) {
      const paidAvailable = await hasPaidJson2VideoKey();
      if (!paidAvailable) {
        return {
          ok: false,
          statusCode: 403,
          error: 'VIP_VOICE_REQUIRES_PAID_KEY',
          feature: 'design_voice_vip',
          message: 'This VIP Creator voice requires a paid JSON2Video plan key in Admin Key Vault.'
        };
      }
    }

    if (resolvedVoiceSpec.tier === 'starter' && designLevel === 'basic' && isEnforced) {
      return {
        ok: false,
        statusCode: 403,
        error: 'TIER_UPGRADE_REQUIRED',
        feature: 'design_voice_standard',
        message: 'Hindi Storytellers & 3,000+ Creator Library Voices unlock on Starter & Creator Pro plans.'
      };
    }

    if (resolvedVoiceSpec.tier === 'pro' && designLevel !== 'pro' && isEnforced) {
      return {
        ok: false,
        statusCode: 403,
        error: 'TIER_UPGRADE_REQUIRED',
        feature: 'design_voice_pro',
        message: 'Full 23,000+ JSON2Video Azure & ElevenLabs Studio Voices unlock on Creator Pro.'
      };
    }
  }

  if (kind === 'subtitle' && subtitleSettings && !unlimited && isEnforced) {
    const hasCustomBoxOrShadow = Boolean(subtitleSettings.boxColor || subtitleSettings.background?.color) || Number(subtitleSettings.shadowOffset || 0) > 0;
    const isStandardPreset = Boolean(subtitleSettings.presetId);
    if (designLevel === 'basic' && !isStandardPreset) {
      return {
        ok: false,
        statusCode: 403,
        error: 'TIER_UPGRADE_REQUIRED',
        feature: 'design_subtitle_custom',
        message: 'Custom subtitle typography unlocks on Starter & Creator Pro. Zvid Presets are included on Free Sandbox.'
      };
    }
    if (designLevel === 'standard' && hasCustomBoxOrShadow && !isStandardPreset) {
      return {
        ok: false,
        statusCode: 403,
        error: 'TIER_UPGRADE_REQUIRED',
        feature: 'design_subtitle_pro',
        message: 'Custom box backgrounds & drop-shadow tuning unlock on Creator Pro.'
      };
    }
  }

  const now = new Date().toISOString();
  const todayUtc = now.slice(0, 10);
  const cap = kind === 'subtitle'
    ? (unlimited ? 99999 : Math.max(0, Number(planDesign.subtitlePreviewDailyCap ?? 1)))
    : (unlimited ? 99999 : Math.max(0, Number(planDesign.voicePreviewDailyCap ?? 5)));
  const fieldName = kind === 'subtitle' ? 'subtitlePreviews' : 'voicePreviews';
  const otherField = kind === 'subtitle' ? 'voicePreviews' : 'subtitlePreviews';

  if (dryRun) {
    const curDate = userDoc?.designUsage?.date;
    const usedToday = curDate === todayUtc ? Number(userDoc?.designUsage?.[fieldName] || 0) : 0;
    if (!unlimited && isEnforced && usedToday >= cap) {
      return {
        ok: false,
        statusCode: 429,
        error: 'DESIGN_DAILY_CAP',
        feature: kind,
        limit: cap,
        message: `Daily ${kind === 'subtitle' ? 'Subtitle Video Render' : 'Custom Voice Preview'} limit (${cap}/day on ${planMeta.name}) reached.`
      };
    }
    return {
      ok: true,
      dryRun: true,
      shadowMode: !isEnforced,
      maxPreviewChars,
      designLevel,
      voiceSpec: resolvedVoiceSpec,
      usedToday,
      dailyCap: cap,
      designUsage: userDoc.designUsage || { date: todayUtc, [fieldName]: usedToday }
    };
  }

  const usersCol = db.collection('users');
  const idQuery = buildUserQuery(uid, uEmail);
  const filter = (!unlimited && isEnforced)
    ? {
        $and: [
          idQuery,
          {
            $expr: {
              $lt: [
                { $cond: [{ $eq: ['$designUsage.date', todayUtc] }, { $ifNull: [`$designUsage.${fieldName}`, 0] }, 0] },
                cap
              ]
            }
          }
        ]
      }
    : idQuery;

  const updated = await usersCol.findOneAndUpdate(
    filter,
    [
      {
        $set: {
          designUsage: {
            date: todayUtc,
            [fieldName]: {
              $add: [
                { $cond: [{ $eq: ['$designUsage.date', todayUtc] }, { $ifNull: [`$designUsage.${fieldName}`, 0] }, 0] },
                1
              ]
            },
            [otherField]: {
              $cond: [{ $eq: ['$designUsage.date', todayUtc] }, { $ifNull: [`$designUsage.${otherField}`, 0] }, 0]
            }
          },
          updatedAt: now
        }
      }
    ],
    { returnDocument: 'after' }
  );
  const updatedDoc = updated?.value !== undefined ? updated.value : updated;

  if (!updatedDoc) {
    return {
      ok: false,
      statusCode: 429,
      error: 'DESIGN_DAILY_CAP',
      feature: kind,
      limit: cap,
      message: `Daily ${kind === 'subtitle' ? 'Subtitle Video Render' : 'Custom Voice Preview'} limit (${cap}/day on ${planMeta.name}) reached. Pre-recorded voice samples stay free!`
    };
  }

  if (isEnforced === false && Number(updatedDoc.designUsage?.[fieldName] || 0) > cap && !unlimited) {
    await db.collection('credit_transactions').insertOne({
      _id: `ctx_${crypto.randomBytes(10).toString('hex')}`,
      userId: uid,
      userEmail: uEmail,
      source: 'design_studio',
      type: 'shadow_debit',
      feature: kind === 'subtitle' ? 'design_subtitle_cap_shadow' : 'design_voice_cap_shadow',
      referenceId: requestId ? `ds_${requestId}` : `ds_${crypto.randomBytes(8).toString('hex')}`,
      amount: 0,
      intendedAmount: 0,
      balanceBefore: getUserCreditBuckets(updatedDoc).totalCredits,
      balanceAfter: getUserCreditBuckets(updatedDoc).totalCredits,
      shadowMode: true,
      metadata: { usedToday: updatedDoc.designUsage?.[fieldName], dailyCap: cap },
      createdAt: now
    }).catch(() => {});
  }

  return {
    ok: true,
    shadowMode: !isEnforced,
    maxPreviewChars,
    designLevel,
    voiceSpec: resolvedVoiceSpec,
    designUsage: updatedDoc.designUsage,
    billing: {
      planId,
      plan: planMeta.name,
      designUsage: updatedDoc.designUsage,
      planEntitlements: getPlanEntitlements(updatedDoc, cfg)
    }
  };
}

/**
 * Atomic MongoDB distributed lease lock (for dual crons & race-prone scheduled triggers).
 */
export async function acquireDistributedLock(db, lockKey, ttlMs = 120000, ownerId = null) {
  if (!db || typeof db.collection !== 'function') {
    return { acquired: true, ownerId: ownerId || 'fallback' };
  }
  const locksCol = db.collection('cron_locks');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + Math.max(5000, Number(ttlMs) || 120000));
  const resolvedOwner = ownerId || `lock_${crypto.randomBytes(6).toString('hex')}`;

  try {
    const res = await locksCol.findOneAndUpdate(
      {
        _id: String(lockKey),
        $or: [
          { expiresAt: { $lte: now } },
          { expiresAt: { $exists: false } }
        ]
      },
      {
        $set: {
          _id: String(lockKey),
          ownerId: resolvedOwner,
          acquiredAt: now,
          expiresAt
        }
      },
      { upsert: true, returnDocument: 'after' }
    );
    const doc = res?.value !== undefined ? res.value : res;
    if (doc && doc.ownerId === resolvedOwner) {
      return { acquired: true, ownerId: resolvedOwner, expiresAt };
    }
    return { acquired: false };
  } catch (err) {
    if (err?.code === 11000) return { acquired: false };
    console.warn('[billing-engine] Distributed lock warning:', err.message);
    return { acquired: false };
  }
}

export async function releaseDistributedLock(db, lockKey, ownerId) {
  if (!db || typeof db.collection !== 'function' || !ownerId) return;
  await db.collection('cron_locks').deleteOne({
    _id: String(lockKey),
    ownerId: String(ownerId)
  }).catch(() => {});
}

/**
 * Reserves Bang Credits for AI Director (/video) generation before dispatching n8n.
 */
export async function authorizeDirectorGeneration(db, {
  userId,
  email,
  resolution = '1080p',
  referenceId,
  source = 'web',
  metadata = {}
}) {
  if (!db) return { ok: true, shadowMode: true, creditCost: 75, charged: 0 };
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found. Please sign in again.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  if (planMeta.director?.allowed === false && !userDoc.unlimitedCredits && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'ai_director',
      message: `AI Video Director is not enabled on your ${planMeta.name} plan.`
    };
  }

  const dirCfg = cfg.features?.director || {};
  const is4K = String(resolution || '').toLowerCase() === '4k';
  const creditCost = Math.max(0, Number(is4K ? (dirCfg.fourKCredits ?? 95) : (dirCfg.baseCredits ?? 75)));
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();

  const reserve = await atomicReserveCredits(db, {
    userId: uid,
    email: uEmail,
    amount: creditCost,
    feature: is4K ? 'ai_director_4k' : 'ai_director',
    referenceId,
    source,
    metadata: { ...metadata, resolution: is4K ? '4K' : '1080p', planId }
  });

  if (!reserve.ok) return reserve;

  return {
    ok: true,
    shadowMode: Boolean(reserve.shadowMode),
    creditCost,
    charged: reserve.charged || 0,
    referenceId: reserve.referenceId,
    balanceAfter: reserve.balanceAfter,
    planId,
    billing: {
      planId,
      plan: planMeta.name,
      credits: reserve.balanceAfter,
      creditsRemaining: reserve.balanceAfter,
      ...(reserve.subscriptionCredits !== undefined ? { subscriptionCredits: reserve.subscriptionCredits } : {}),
      ...(reserve.topupCredits !== undefined ? { topupCredits: reserve.topupCredits } : {})
    }
  };
}

/**
 * Meters AI Director Stage 1 / Stage 2 Refinements (free within tier allowance, extraRevisionCredits beyond).
 */
export async function authorizeDirectorRevision(db, {
  userId,
  email,
  threadDoc = null,
  threadId = null,
  action = 'REFINE_STORY',
  refineRound = 1,
  referenceId = null,
  source = 'web'
}) {
  if (!db) return { ok: true, shadowMode: true, isFreeRevision: true, charged: 0 };
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const maxFree = Number(planMeta.director?.maxFreeRevisions ?? 3);
  const usedFree = Math.max(0, Number(threadDoc?.freeRevisionsUsed ?? 0));
  const extraCost = Math.max(0, Number(cfg.features?.director?.extraRevisionCredits ?? 2));
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();

  if (usedFree < maxFree || userDoc.unlimitedCredits || extraCost === 0) {
    return {
      ok: true,
      shadowMode: cfg.enforcementMode !== 'enforced',
      isFreeRevision: true,
      freeRevisionsUsed: usedFree,
      maxFreeRevisions: maxFree,
      charged: 0,
      referenceId: null,
      balanceAfter: getUserCreditBuckets(userDoc).totalCredits
    };
  }

  const refId = referenceId || `ref_${threadId || 'dir'}_r${usedFree + 1}_${refineRound}`;
  const reserve = await atomicReserveCredits(db, {
    userId: uid,
    email: uEmail,
    amount: extraCost,
    feature: 'director_refine',
    referenceId: refId,
    source,
    metadata: { threadId: threadId || threadDoc?.threadId, action, refineRound, usedFree, maxFree }
  });

  if (!reserve.ok) return reserve;

  return {
    ok: true,
    shadowMode: Boolean(reserve.shadowMode),
    isFreeRevision: false,
    freeRevisionsUsed: usedFree,
    maxFreeRevisions: maxFree,
    charged: reserve.charged || 0,
    referenceId: reserve.referenceId,
    balanceAfter: reserve.balanceAfter,
    billing: {
      planId,
      plan: planMeta.name,
      credits: reserve.balanceAfter,
      creditsRemaining: reserve.balanceAfter
    }
  };
}

/**
 * Authorizes & reserves Bang Credits for AI Templates (Manual 1-Click & 24h Autopilot).
 */
export async function authorizeTemplateGeneration(db, {
  userId,
  email,
  templateId = 'world-mysteries',
  referenceId,
  isAutopilot = false,
  source = 'web',
  metadata = {}
}) {
  if (!db) return { ok: true, shadowMode: true, creditCost: 65, charged: 0 };
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found. Please sign in again.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const tplCfg = cfg.features?.templates?.[templateId] || {};

  if (tplCfg.enabled === false && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TEMPLATE_DISABLED',
      message: `${tplCfg.label || templateId} is currently disabled by Administrator.`
    };
  }

  const allowedList = Array.isArray(planMeta.templatesAllowed) ? planMeta.templatesAllowed : [];
  const minPlan = tplCfg.minPlan || 'free';
  const meetsAllowList = unlimited || allowedList.includes('all') || allowedList.includes(templateId);
  const meetsMinPlan = unlimited || PLAN_ORDER.indexOf(planId) >= Math.max(0, PLAN_ORDER.indexOf(minPlan));

  if ((!meetsAllowList || !meetsMinPlan) && isEnforced) {
    const reqPlanName = getPlanMeta(cfg, minPlan)?.name || minPlan;
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: `template_${templateId}`,
      requiredPlan: minPlan,
      message: `"${tplCfg.label || templateId}" unlocks on ${reqPlanName}. Upgrade your plan to run this pipeline.`
    };
  }

  if (isAutopilot && !unlimited && Number(planMeta.autopilot?.maxActiveSlots ?? 0) <= 0 && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'autopilot',
      requiredPlan: 'starter',
      message: 'Autonomous 24-Hour Autopilot unlocks on the Starter plan and above.'
    };
  }

  const creditCost = Math.max(0, Number(tplCfg.credits ?? 65));
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();

  const reserve = await atomicReserveCredits(db, {
    userId: uid,
    email: uEmail,
    amount: creditCost,
    feature: isAutopilot ? `autopilot_${templateId}` : `template_${templateId}`,
    referenceId,
    source: isAutopilot ? 'autopilot' : source,
    metadata: { ...metadata, templateId, isAutopilot, planId }
  });

  if (!reserve.ok) return reserve;

  return {
    ok: true,
    shadowMode: Boolean(reserve.shadowMode),
    creditCost,
    charged: reserve.charged || 0,
    referenceId: reserve.referenceId,
    balanceAfter: reserve.balanceAfter,
    planId,
    billing: {
      planId,
      plan: planMeta.name,
      credits: reserve.balanceAfter,
      creditsRemaining: reserve.balanceAfter,
      ...(reserve.subscriptionCredits !== undefined ? { subscriptionCredits: reserve.subscriptionCredits } : {}),
      ...(reserve.topupCredits !== undefined ? { topupCredits: reserve.topupCredits } : {})
    }
  };
}

/**
 * Idempotently locates any charge linked to a threadId/referenceId and refunds credits on failure or Stage-1 cancel.
 */
export async function reconcileGenerationRefund(db, {
  threadId = null,
  referenceId = null,
  partialAmount = null,
  reason = 'Generation failed — automatic credit refund'
}) {
  if (!db) return { ok: false, reason: 'Database unavailable' };
  await ensureBillingIndexes(db);

  const candidates = [];
  if (referenceId) candidates.push(String(referenceId));
  if (threadId) {
    candidates.push(`dir_${threadId}`, `tpl_${threadId}`, `auto_${threadId}`, String(threadId));
  }

  let original = null;
  if (candidates.length > 0) {
    original = await db.collection('credit_transactions').findOne(
      {
        type: { $in: ['debit_reserve', 'shadow_debit'] },
        referenceId: { $in: candidates }
      },
      { sort: { createdAt: -1 } }
    );
  }
  if (!original && threadId) {
    original = await db.collection('credit_transactions').findOne(
      {
        type: { $in: ['debit_reserve', 'shadow_debit'] },
        'metadata.threadId': String(threadId),
        feature: { $ne: 'director_refine' }
      },
      { sort: { createdAt: -1 } }
    );
  }

  if (!original || !original.referenceId) {
    return { ok: false, notFound: true, reason: 'No matching debit transaction found' };
  }

  return atomicRefundCredits(db, {
    referenceId: original.referenceId,
    userId: original.userId,
    email: original.userEmail,
    reason,
    partialAmount
  });
}

/**
 * Shared HMAC-SHA256 signing & verification between BangAI Netlify and Modal GPU workers.
 */
export function getModalHmacSecret() {
  return process.env.BANGAI_MODAL_HMAC_SECRET || process.env.MODAL_HMAC_SECRET || 'bangai-modal-hmac-prod-9a8b7c6d5e4f3a2b1c0';
}

export function getModalCinemaSecret() {
  return process.env.BANGAI_MODAL_CINEMA_SECRET || '';
}

export function signModalHeaders(bodyOrPath = '') {
  const ts = String(Math.floor(Date.now() / 1000));
  const payloadStr = typeof bodyOrPath === 'string' ? bodyOrPath : JSON.stringify(bodyOrPath || {});
  const sig = crypto
    .createHmac('sha256', getModalHmacSecret())
    .update(`${ts}.${payloadStr}`)
    .digest('hex');
  return {
    'x-bangai-timestamp': ts,
    'x-bangai-signature': sig
  };
}

export function verifyModalHmac(headers = {}, bodyOrPath = '') {
  const h = {};
  for (const [k, v] of Object.entries(headers || {})) {
    h[String(k).toLowerCase()] = String(v || '');
  }
  const tsStr = h['x-bangai-timestamp'] || '';
  const sigHex = h['x-bangai-signature'] || '';
  if (!tsStr || !sigHex) {
    return { ok: false, reason: 'Missing Modal HMAC headers' };
  }
  const ts = Number(tsStr);
  if (!isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return { ok: false, reason: 'Expired or invalid Modal HMAC timestamp' };
  }
  const payloadStr = typeof bodyOrPath === 'string' ? bodyOrPath : JSON.stringify(bodyOrPath || {});
  const expected = crypto
    .createHmac('sha256', getModalHmacSecret())
    .update(`${tsStr}.${payloadStr}`)
    .digest('hex');

  try {
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || a.length === 0) {
      return { ok: false, reason: 'Invalid HMAC signature length' };
    }
    if (!crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: 'Invalid Modal HMAC signature' };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: 'Malformed Modal HMAC signature' };
  }
}

export function isPaidStockVoice(settings = {}) {
  const vn = String(settings.voice_name || settings.voiceName || '').toLowerCase();
  const vp = String(settings.voice_provider || settings.voiceProvider || '').toLowerCase();
  if (vn.includes('neural') || vn.startsWith('edge:') || vp.includes('edge')) return false;
  if (vn.startsWith('json2video:') || vn.startsWith('elevenlabs:') || vp.includes('elevenlabs') || vp.includes('json2video')) {
    return true;
  }
  return vn.length > 0; // Curated BangAI Stock Studio default Aravinda/ElevenLabs uses paid synthesis unless Edge Neural
}

/**
 * Authorizes & meters Stock Studio renders (Bang API Credits vs BYOK Dual Mode, maxParagraphs, concurrent limit & BYOK monthly cap).
 */
export async function authorizeStockStudioGeneration(db, {
  userId,
  email,
  creditMode = 'bang_credits',
  settings = {},
  isAutopilot = false,
  referenceId,
  source = 'stock_studio',
  metadata = {}
}) {
  if (!db) return { ok: true, shadowMode: true, creditCost: 22, charged: 0 };
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found. Please sign in again.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const stockPlan = planMeta.stockStudio || {};
  const stockGlobal = cfg.features?.stockStudio || {};
  const mode = creditMode === 'byok' ? 'byok' : 'bang_credits';

  // 1. Check Autopilot Slot Entitlement
  if (isAutopilot && !unlimited && Number(planMeta.autopilot?.maxActiveSlots ?? 0) <= 0 && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'stock_autopilot',
      requiredPlan: 'starter',
      message: 'Stock Studio 24h Autopilot unlocks on the Starter plan and above.'
    };
  }

  // 2. Validate Credit Mode Permission
  if (mode === 'byok' && !stockPlan.allowByok && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'stock_byok',
      requiredPlan: 'starter',
      message: 'Bring Your Own Keys (BYOK) in Stock Studio unlocks on the Starter plan and above.'
    };
  }
  if (mode === 'bang_credits' && stockPlan.allowBangCredits === false && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'stock_bang_credits',
      message: `Bang API Credits mode is not enabled on your ${planMeta.name} plan.`
    };
  }

  // 3. Enforce maxParagraphs cap per tier
  const maxParagraphs = unlimited ? 10 : Math.max(1, Number(stockPlan.maxParagraphs ?? 2));
  const reqParagraphs = Math.max(1, Number(settings.paragraph_number ?? 2));
  if (reqParagraphs > maxParagraphs && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_LIMIT_EXCEEDED',
      feature: 'stock_paragraphs',
      limit: maxParagraphs,
      message: `Your ${planMeta.name} plan allows up to ${maxParagraphs} paragraphs per Stock Studio video (requested ${reqParagraphs}). Upgrade to unlock longer scripts.`
    };
  }

  // 4. Enforce Concurrent Active Render Limit (maxConcurrentJobs)
  const maxConcurrent = unlimited ? 10 : Math.max(1, Number(stockPlan.maxConcurrentJobs ?? 1));
  const activeJobs = await db.collection('stock_studio_jobs').countDocuments({
    userId: uid,
    status: { $in: ['dispatched', 'rendering'] },
    createdAt: { $gte: new Date(Date.now() - 35 * 60 * 1000) }
  });
  if (activeJobs >= maxConcurrent && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 429,
      error: 'CONCURRENT_JOB_LIMIT',
      limit: maxConcurrent,
      activeJobs,
      message: `Your ${planMeta.name} plan allows up to ${maxConcurrent} active Stock Studio render(s) at a time. Wait for the active render to finish.`
    };
  }

  // 5. Calculate cost & check monthly BYOK quota atomically
  let creditCost = 0;
  let byokIncremented = false;
  const nowIso = new Date().toISOString();
  const monthUtc = nowIso.slice(0, 7);

  if (mode === 'byok') {
    const byokCap = unlimited ? 99999 : Math.max(0, Number(stockPlan.byokMonthlyCap ?? 0));
    const usersCol = db.collection('users');
    const idQuery = buildUserQuery(uid, uEmail);
    const byokFilter = (!unlimited && isEnforced)
      ? {
          $and: [
            idQuery,
            {
              $expr: {
                $lt: [
                  { $cond: [{ $eq: ['$byokUsage.month', monthUtc] }, { $ifNull: ['$byokUsage.count', 0] }, 0] },
                  byokCap
                ]
              }
            }
          ]
        }
      : idQuery;

    const byokUpd = await usersCol.findOneAndUpdate(
      byokFilter,
      [
        {
          $set: {
            byokUsage: {
              month: monthUtc,
              count: {
                $add: [
                  { $cond: [{ $eq: ['$byokUsage.month', monthUtc] }, { $ifNull: ['$byokUsage.count', 0] }, 0] },
                  1
                ]
              }
            },
            updatedAt: nowIso
          }
        }
      ],
      { returnDocument: 'after' }
    );
    const afterByok = byokUpd?.value !== undefined ? byokUpd.value : byokUpd;
    if (!afterByok) {
      return {
        ok: false,
        statusCode: 429,
        error: 'BYOK_MONTHLY_CAP_REACHED',
        limit: byokCap,
        message: `Monthly BYOK render limit (${byokCap}/month on ${planMeta.name}) reached. Upgrade to increase your BYOK quota or switch to Bang API Credits.`
      };
    }
    byokIncremented = true;
    creditCost = unlimited ? 0 : Math.max(0, Number(stockPlan.byokFeePerRender ?? 2));
  } else {
    const paidVoice = isPaidStockVoice(settings);
    creditCost = paidVoice
      ? Math.max(0, Number(stockGlobal.paidVoiceCredits ?? 22))
      : Math.max(0, Number(stockGlobal.edgeTtsCredits ?? 12));
  }

  const reserve = await atomicReserveCredits(db, {
    userId: uid,
    email: uEmail,
    amount: creditCost,
    feature: mode === 'byok' ? 'stock_byok_fee' : 'stock_studio_bang',
    referenceId,
    source,
    metadata: { ...metadata, creditMode: mode, paragraphCount: reqParagraphs, isAutopilot, planId }
  });

  if (!reserve.ok) {
    if (byokIncremented) {
      await db.collection('users').updateOne(
        buildUserQuery(uid, uEmail),
        { $inc: { 'byokUsage.count': -1 } }
      ).catch(() => {});
    }
    return reserve;
  }

  const freshUserDoc = await findUserByIdentity(db, { userId: uid, email: uEmail });
  return {
    ok: true,
    shadowMode: Boolean(reserve.shadowMode),
    creditMode: mode,
    creditCost,
    charged: reserve.charged || 0,
    referenceId: reserve.referenceId,
    balanceAfter: reserve.balanceAfter,
    planId,
    billing: {
      planId,
      plan: planMeta.name,
      credits: reserve.balanceAfter,
      creditsRemaining: reserve.balanceAfter,
      ...(freshUserDoc?.byokUsage ? { byokUsage: freshUserDoc.byokUsage } : {}),
      ...(freshUserDoc ? { planEntitlements: getPlanEntitlements(freshUserDoc, cfg) } : {})
    }
  };
}

/**
 * Atomically settles a completed or failed Stock Studio task:
 * - Refunds reserved credits if status === 'failed'
 * - Deducts long-video overage (>longVideoThresholdSec) once if completed in Bang Credits mode.
 */
export async function settleStockStudioCompletion(db, {
  taskId,
  status = 'complete',
  durationSeconds = null,
  errorReason = null
}) {
  if (!db || !taskId) return { ok: false, reason: 'Missing db or taskId' };
  await ensureBillingIndexes(db);

  const normalized = String(status).toLowerCase();
  const resolvedStatus = (normalized === 'failed' || normalized === '-1' || normalized === 'error')
    ? 'failed'
    : 'completed';
  const dur = Number(durationSeconds || 0);
  const now = new Date();

  const jobsCol = db.collection('stock_studio_jobs');
  const jobDoc = await jobsCol.findOneAndUpdate(
    { taskId: String(taskId), settled: { $ne: true } },
    {
      $set: {
        settled: true,
        status: resolvedStatus,
        ...(dur > 0 ? { durationSeconds: dur } : {}),
        settledAt: now,
        updatedAt: now
      }
    },
    { returnDocument: 'before' }
  );
  const claimed = jobDoc?.value !== undefined ? jobDoc.value : jobDoc;

  if (!claimed) {
    return { ok: true, alreadySettled: true };
  }

  const cfg = await getBillingConfig(db);
  const stockGlobal = cfg.features?.stockStudio || {};

  if (resolvedStatus === 'failed') {
    let refundedAmount = 0;
    if (claimed.creditMode === 'byok' && (claimed.userId || claimed.userEmail)) {
      const jobMonth = new Date(claimed.createdAt || Date.now()).toISOString().slice(0, 7);
      const idQuery = buildUserQuery(claimed.userId || '', claimed.userEmail || '');
      await db.collection('users').updateOne(
        idQuery,
        [
          {
            $set: {
              'byokUsage.count': {
                $cond: [
                  { $eq: ['$byokUsage.month', jobMonth] },
                  { $max: [0, { $subtract: [{ $ifNull: ['$byokUsage.count', 0] }, 1] }] },
                  { $ifNull: ['$byokUsage.count', 0] }
                ]
              }
            }
          }
        ]
      ).catch(() => {});
    }

    if (stockGlobal.autoRefundOnFail !== false && claimed.creditTxRef) {
      const rf = await atomicRefundCredits(db, {
        referenceId: claimed.creditTxRef,
        userId: claimed.userId,
        email: claimed.userEmail,
        reason: errorReason || 'Stock Studio GPU render failed — automatic credit refund'
      });
      refundedAmount = rf.refundedAmount || 0;
      await jobsCol.updateOne(
        { _id: claimed._id },
        { $set: { refunded: true, refundedAmount } }
      ).catch(() => {});
    }
    return { ok: true, status: 'failed', refundedAmount, byokRestored: claimed.creditMode === 'byok' };
  }

  // Completed: check long-video overage (>90s in Bang API Credits mode)
  let overageCharged = 0;
  const threshold = Math.max(30, Number(stockGlobal.longVideoThresholdSec ?? 90));
  const extraPer60s = Math.max(0, Number(stockGlobal.longVideoExtraPer60s ?? 8));
  if (claimed.creditMode === 'bang_credits' && dur > threshold && extraPer60s > 0) {
    const extraBlocks = Math.ceil((dur - threshold) / 60);
    const overageCost = extraBlocks * extraPer60s;
    const overRes = await atomicReserveCredits(db, {
      userId: claimed.userId,
      email: claimed.userEmail,
      amount: overageCost,
      feature: 'stock_studio_long_overage',
      referenceId: `stock_over_${taskId}`,
      source: 'stock_settlement',
      metadata: { taskId, durationSeconds: dur, threshold, extraBlocks }
    });
    if (overRes.ok) {
      overageCharged = overRes.charged || 0;
    }
  }

  await jobsCol.updateOne(
    { _id: claimed._id },
    { $set: { overageCharged } }
  ).catch(() => {});

  return { ok: true, status: 'completed', durationSeconds: dur, overageCharged };
}

export const THUMBNAIL_RES_ORDER = ['1K', '2K', '4K'];

/**
 * Computes server-authoritative Bang Credit cost for a Thumbnail Studio generation.
 */
export function calculateServerThumbnailCost({
  billingCfg,
  thumbConfig,
  modelId,
  resolution = '1K'
}) {
  const cfg = billingCfg || DEFAULT_BILLING_CONFIG;
  const thumbGlobal = cfg.features?.thumbnails || {};
  const resMults = thumbGlobal.resolutionMultipliers || { '1K': 1.0, '2K': 1.5, '4K': 2.25 };
  const globalMult = Math.max(0, Number(thumbGlobal.globalMultiplier ?? 1.0));
  const rawRes = String(resolution || '1K').trim().toUpperCase();
  const reqRes = THUMBNAIL_RES_ORDER.includes(rawRes) ? rawRes : '1K';

  const models = Array.isArray(thumbConfig?.models) ? thumbConfig.models : [];
  const modelObj = models.find(m => m.id === modelId || m.providerModelId === modelId) || null;

  let baseResCost;
  if (modelObj?.creditsByResolution && modelObj.creditsByResolution[reqRes] !== undefined) {
    baseResCost = Number(modelObj.creditsByResolution[reqRes]);
  } else {
    const modelBase = Number(modelObj?.credits ?? 6);
    baseResCost = modelBase * Number(resMults[reqRes] ?? 1.0);
  }

  const unitCost = baseResCost * globalMult;
  const creditCost = unitCost <= 0 ? 0 : Math.max(1, Math.round(unitCost));
  return {
    creditCost,
    resolution: reqRes,
    modelFound: Boolean(modelObj)
  };
}

/**
 * Authorizes & atomically reserves Bang Credits for AI Thumbnail Studio renders.
 * Enforces account status, tier allow flags, I2I flag, and resolution ceiling (1K / 2K / 4K).
 */
export async function authorizeThumbnailGeneration(db, {
  userId,
  email,
  modelId,
  resolution = '1K',
  isI2I = false,
  thumbConfig = null,
  referenceId,
  source = 'thumbnail_studio',
  metadata = {}
}) {
  if (!db) return { ok: true, shadowMode: true, creditCost: 6, charged: 0 };
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found. Please sign in again.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const thumbPlan = planMeta.thumbnails || {};

  if (thumbPlan.allowed === false && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'thumbnails',
      requiredPlan: 'starter',
      message: `AI Thumbnail Studio is not enabled on your ${planMeta.name} plan.`
    };
  }

  if (isI2I && thumbPlan.allowI2I === false && !unlimited && isEnforced) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'thumbnail_i2i',
      requiredPlan: 'starter',
      message: 'Image-to-Image thumbnail restyling unlocks on the Starter plan and above.'
    };
  }

  const rawRes = String(resolution || '1K').trim().toUpperCase();
  const reqRes = THUMBNAIL_RES_ORDER.includes(rawRes) ? rawRes : '1K';

  const thumbModels = Array.isArray(thumbConfig?.models) ? thumbConfig.models : [];
  const matchedModelObj = thumbModels.find(m => m.id === modelId || m.providerModelId === modelId) || null;
  const allowedModelRes = (Array.isArray(matchedModelObj?.supportedResolutions) && matchedModelObj.supportedResolutions.length > 0)
    ? matchedModelObj.supportedResolutions
      .map(r => String(r || '').trim().toUpperCase())
      .filter(r => THUMBNAIL_RES_ORDER.includes(r))
    : null;
  if (allowedModelRes && allowedModelRes.length > 0 && !allowedModelRes.includes(reqRes)) {
    return {
      ok: false,
      statusCode: 400,
      error: 'UNSUPPORTED_MODEL_RESOLUTION',
      feature: 'thumbnail_resolution',
      requestedResolution: reqRes,
      supportedResolutions: allowedModelRes,
      message: `${matchedModelObj.name || modelId} only supports ${allowedModelRes.join(' / ')} resolution (requested ${reqRes}).`
    };
  }

  const maxRes = unlimited ? '4K' : String(thumbPlan.maxResolution || '1K').trim().toUpperCase();
  const reqIdx = THUMBNAIL_RES_ORDER.indexOf(reqRes);
  const maxIdx = Math.max(0, THUMBNAIL_RES_ORDER.indexOf(maxRes));

  if (reqIdx > maxIdx && !unlimited && isEnforced) {
    const requiredPlan = reqRes === '4K' ? 'pro' : 'starter';
    const reqPlanName = getPlanMeta(cfg, requiredPlan)?.name || requiredPlan;
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'thumbnail_resolution',
      requestedResolution: reqRes,
      maxResolution: maxRes,
      requiredPlan,
      message: `${reqRes} thumbnails unlock on ${reqPlanName}. Upgrade your plan or select up to ${maxRes}.`
    };
  }

  const { creditCost } = calculateServerThumbnailCost({
    billingCfg: cfg,
    thumbConfig,
    modelId,
    resolution: reqRes
  });

  const reserve = await atomicReserveCredits(db, {
    userId: uid,
    email: uEmail,
    amount: creditCost,
    feature: 'thumbnail_generation',
    referenceId,
    source,
    metadata: { ...metadata, modelId, resolution: reqRes, isI2I, planId }
  });

  if (!reserve.ok) return reserve;

  const freshUserDoc = await findUserByIdentity(db, { userId: uid, email: uEmail });
  return {
    ok: true,
    shadowMode: Boolean(reserve.shadowMode),
    creditCost,
    charged: reserve.charged || 0,
    referenceId: reserve.referenceId,
    balanceAfter: reserve.balanceAfter,
    planId,
    resolution: reqRes,
    maxResolution: maxRes,
    billing: {
      planId,
      plan: planMeta.name,
      credits: reserve.balanceAfter,
      creditsRemaining: reserve.balanceAfter,
      ...(reserve.subscriptionCredits !== undefined ? { subscriptionCredits: reserve.subscriptionCredits } : {}),
      ...(reserve.topupCredits !== undefined ? { topupCredits: reserve.topupCredits } : {}),
      ...(freshUserDoc ? { planEntitlements: getPlanEntitlements(freshUserDoc, cfg) } : {})
    }
  };
}

/**
 * Authorizes & reserves credits for 1-click attaching a generated thumbnail directly to a YouTube video.
 * Enforces paid plan access in enforced mode and supports atomic reservation + automatic refund on API failure.
 */
export async function authorizeYoutubeThumbnailAttach(db, {
  userId,
  email,
  videoId,
  channelId = '',
  referenceId
}) {
  if (!db) return { ok: true, shadowMode: true, creditCost: 2, charged: 0, referenceId };
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found. Please sign in again.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const isEnforced = cfg.enforcementMode === 'enforced';
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const thumbPlan = planMeta.thumbnails || {};

  if (thumbPlan.allowYoutubeAttach === false && !unlimited && isEnforced) {
    const starterName = getPlanMeta(cfg, 'starter')?.name || 'Starter';
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'thumbnail_youtube_attach',
      requiredPlan: 'starter',
      message: `1-Click YouTube Thumbnail Attach unlocks on ${starterName} and above. Upgrade your plan to set thumbnails directly on uploaded videos.`
    };
  }

  const attachCredits = Math.max(0, Number(cfg.features?.thumbnails?.youtubeAttachCredits ?? 2));
  let charged = 0;
  let shadowMode = !isEnforced;
  let reserve = null;

  if (attachCredits > 0 && !unlimited) {
    reserve = await atomicReserveCredits(db, {
      userId: uid,
      email: uEmail,
      amount: attachCredits,
      feature: 'thumbnail_youtube_attach',
      referenceId,
      source: 'thumbnail_studio',
      metadata: { videoId, channelId, planId }
    });
    if (!reserve.ok) return reserve;
    charged = reserve.charged || 0;
    shadowMode = Boolean(reserve.shadowMode);
  }

  const freshUserDoc = await findUserByIdentity(db, { userId: uid, email: uEmail });
  return {
    ok: true,
    shadowMode,
    creditCost: attachCredits,
    charged,
    referenceId: reserve?.referenceId || referenceId,
    billing: freshUserDoc ? {
      planId,
      plan: planMeta.name,
      credits: reserve?.balanceAfter ?? getUserCreditBuckets(freshUserDoc).totalCredits,
      creditsRemaining: reserve?.balanceAfter ?? getUserCreditBuckets(freshUserDoc).totalCredits,
      planEntitlements: getPlanEntitlements(freshUserDoc, cfg)
    } : null
  };
}

/**
 * Atomically settles an async/sync thumbnail task on completion or provider failure.
 * Automatically refunds reserved credits once when status === 'failed'.
 */
export async function settleThumbnailJob(db, {
  taskId,
  status = 'complete',
  resultUrl = null,
  errorReason = null
}) {
  if (!db || !taskId) return { ok: false, reason: 'Missing db or taskId' };
  await ensureBillingIndexes(db);

  const normalized = String(status).toLowerCase();
  const isFail = normalized === 'failed' || normalized === 'fail' || normalized === 'error' || normalized === 'canceled';
  const resolvedStatus = isFail ? 'failed' : 'completed';
  const now = new Date();

  const jobsCol = db.collection('thumbnail_jobs');
  const claimedRes = await jobsCol.findOneAndUpdate(
    { taskId: String(taskId), settled: { $ne: true } },
    {
      $set: {
        settled: true,
        status: resolvedStatus,
        ...(resultUrl ? { resultUrl } : {}),
        ...(errorReason ? { errorReason } : {}),
        settledAt: now,
        updatedAt: now
      }
    },
    { returnDocument: 'before' }
  );
  const claimed = claimedRes?.value !== undefined ? claimedRes.value : claimedRes;

  if (!claimed) {
    return { ok: true, alreadySettled: true };
  }

  const cfg = await getBillingConfig(db);
  const thumbGlobal = cfg.features?.thumbnails || {};

  if (isFail && thumbGlobal.autoRefundOnFail !== false && claimed.creditTxRef) {
    const rf = await atomicRefundCredits(db, {
      referenceId: claimed.creditTxRef,
      userId: claimed.userId,
      email: claimed.userEmail,
      reason: errorReason || 'AI Thumbnail generation failed on provider — automatic refund'
    });
    await jobsCol.updateOne(
      { _id: claimed._id },
      { $set: { refunded: true, refundedAmount: rf.refundedAmount || 0 } }
    ).catch(() => {});

    const freshUserDoc = await findUserByIdentity(db, { userId: claimed.userId, email: claimed.userEmail });
    const planId = resolveUserPlanId(freshUserDoc);
    const planMeta = getPlanMeta(cfg, planId);
    const buckets = getUserCreditBuckets(freshUserDoc);
    return {
      ok: true,
      status: 'failed',
      refundedAmount: rf.refundedAmount || 0,
      billing: freshUserDoc ? {
        planId,
        plan: planMeta.name,
        credits: buckets.totalCredits,
        creditsRemaining: buckets.totalCredits,
        subscriptionCredits: buckets.subscriptionCredits,
        topupCredits: buckets.topupCredits
      } : null
    };
  }

  return { ok: true, status: resolvedStatus, refundedAmount: 0 };
}

// =============================================================================
// PHASE 6: DEVELOPER REST API KEYS, RATE LIMITING, WEBHOOKS & LIVE USAGE SUMMARY
// =============================================================================

export const ALL_API_SCOPES = ['read', 'templates', 'jobs', 'thumbnails', 'video_director', 'stock_studio', 'chat'];

/**
 * Shared scope & plan gate validator used by both REST /api/v1 routes and MCP tools/call.
 */
export function authorizeApiScope({ planMeta, userDoc, keyDoc = null, cfg = DEFAULT_BILLING_CONFIG, mcpMode = false }, requiredScope = null) {
  if (mcpMode) {
    return { ok: true, allowedScopes: [...ALL_API_SCOPES] };
  }
  const unlimited = Boolean(userDoc?.unlimitedCredits);
  const apiPlan = planMeta?.api || {};
  const planScopesRaw = Array.isArray(apiPlan.allowedScopes) ? apiPlan.allowedScopes : [];
  const allowedScopes = unlimited
    ? [...ALL_API_SCOPES]
    : Array.from(new Set(apiPlan.enabled ? ['read', ...planScopesRaw] : planScopesRaw));

  if (!requiredScope) {
    return { ok: true, allowedScopes };
  }

  const scopeOptions = Array.isArray(requiredScope) ? requiredScope : [requiredScope];
  const isReadOnlyCheck = scopeOptions.length === 1 && scopeOptions[0] === 'read';
  const hasPlanScope = unlimited || (isReadOnlyCheck ? (Boolean(apiPlan.enabled) || allowedScopes.includes('read')) : scopeOptions.some(s => allowedScopes.includes(s)));

  if (!hasPlanScope) {
    const primaryScope = scopeOptions[0];
    const reqPlan = ['stock_studio', 'chat'].includes(primaryScope)
      ? 'agency'
      : (['thumbnails', 'video_director'].includes(primaryScope) ? 'pro' : 'starter');
    const reqPlanName = getPlanMeta(cfg, reqPlan)?.name || reqPlan;
    return {
      ok: false,
      statusCode: 403,
      error: 'API_SCOPE_FORBIDDEN',
      requiredScope: scopeOptions.length === 1 ? primaryScope : scopeOptions,
      requiredPlan: reqPlan,
      allowedScopes,
      message: `Scope '${scopeOptions.join(' or ')}' unlocks on the ${reqPlanName} plan. Your ${planMeta?.name || 'current'} plan allows: ${allowedScopes.join(', ') || 'none'}.`
    };
  }

  if (keyDoc && Array.isArray(keyDoc.scopes)) {
    // Any non-revoked API key grants 'read' discovery access unless the key is completely empty.
    const keyScopes = keyDoc.scopes.length > 0 ? Array.from(new Set(['read', ...keyDoc.scopes])) : [];
    const hasKeyScope = isReadOnlyCheck
      ? keyScopes.includes('read')
      : scopeOptions.some(s => keyScopes.includes(s));

    if (!hasKeyScope) {
      return {
        ok: false,
        statusCode: 403,
        error: 'API_KEY_MISSING_SCOPE',
        requiredScope: scopeOptions.length === 1 ? scopeOptions[0] : scopeOptions,
        allowedScopes,
        message: `This API key lacks required scope (${scopeOptions.join(' or ')}). Create a key with the needed scope in Bang AI API Hub.`
      };
    }
  }

  return { ok: true, allowedScopes };
}

export function createInternalUserJwt(userDoc) {
  const secret = process.env.JWT_SECRET || 'bang-ai-jwt-production-secret-9a8b7c6d5e4f3a2b1c0';
  const uid = String(userDoc?.id || userDoc?._id || '');
  const email = String(userDoc?.email || '').toLowerCase();
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify({
    userId: uid,
    id: uid,
    email,
    source: 'api_v1',
    exp: Math.floor(Date.now() / 1000) + 120
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}

export function hashDeveloperApiKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey || '').trim()).digest('hex');
}

export async function listUserApiKeys(db, userId) {
  if (!db || !userId) return [];
  const docs = await db.collection('developer_api_keys')
    .find({ userId: String(userId) })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();
  return docs.map((k) => ({
    keyId: k._id,
    name: k.name || 'API Key',
    prefix: k.prefix || 'bg_live_',
    last4: k.last4 || '****',
    scopes: Array.isArray(k.scopes) ? k.scopes : [],
    status: k.revokedAt ? 'revoked' : 'active',
    usageCount: Number(k.usageCount || 0),
    lastUsedAt: k.lastUsedAt || null,
    createdAt: k.createdAt || null,
    revokedAt: k.revokedAt || null
  }));
}

export async function createUserApiKey(db, { userId, email, name = 'Production Key', scopes = null }) {
  if (!db) throw new Error('Database connection required');
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) {
    return { ok: false, statusCode: 404, error: 'USER_NOT_FOUND', message: 'User account not found.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const apiPlan = planMeta.api || {};

  if (!apiPlan.enabled && !unlimited) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'api_keys',
      requiredPlan: 'starter',
      message: 'Developer API key creation is not enabled on your current plan. Upgrade to create bg_live_ keys.'
    };
  }

  const maxKeys = unlimited ? 20 : Math.max(0, Number(apiPlan.maxKeys ?? 1));
  const keysCol = db.collection('developer_api_keys');
  const activeCount = await keysCol.countDocuments({ userId: uid, revokedAt: null });
  if (activeCount >= maxKeys) {
    return {
      ok: false,
      statusCode: 403,
      error: 'API_KEY_LIMIT_REACHED',
      limit: maxKeys,
      message: `Your ${planMeta.name} plan allows up to ${maxKeys} active API ${maxKeys === 1 ? 'key' : 'keys'}. Revoke an unused key or upgrade your plan.`
    };
  }

  const rawPlanScopes = Array.isArray(apiPlan.allowedScopes) ? apiPlan.allowedScopes : [];
  const allowedScopes = unlimited
    ? [...ALL_API_SCOPES]
    : Array.from(new Set(['read', ...rawPlanScopes]));
  const requestedScopes = Array.isArray(scopes) && scopes.length > 0 ? scopes : allowedScopes;
  const filteredScopes = requestedScopes.filter(s => allowedScopes.includes(s));
  const effectiveScopes = filteredScopes.length > 0
    ? Array.from(new Set(['read', ...filteredScopes]))
    : [];
  if (effectiveScopes.length === 0) {
    return {
      ok: false,
      statusCode: 403,
      error: 'API_SCOPE_FORBIDDEN',
      allowedScopes,
      message: `Your ${planMeta.name} plan only permits scopes: ${allowedScopes.join(', ')}.`
    };
  }

  const rawSecret = `bg_live_${crypto.randomBytes(18).toString('hex')}`;
  const keyHash = hashDeveloperApiKey(rawSecret);
  const keyId = `key_${crypto.randomBytes(8).toString('hex')}`;
  const nowIso = new Date().toISOString();

  await keysCol.insertOne({
    _id: keyId,
    userId: uid,
    userEmail: uEmail,
    name: String(name || 'Production Key').trim().slice(0, 60),
    keyHash,
    prefix: rawSecret.slice(0, 12),
    last4: rawSecret.slice(-4),
    scopes: effectiveScopes,
    planIdAtCreation: planId,
    usageCount: 0,
    revokedAt: null,
    lastUsedAt: null,
    createdAt: nowIso
  });

  const keys = await listUserApiKeys(db, uid);
  return {
    ok: true,
    apiKey: rawSecret,
    keyMeta: {
      keyId,
      name: String(name || 'Production Key').trim().slice(0, 60),
      prefix: rawSecret.slice(0, 12),
      last4: rawSecret.slice(-4),
      scopes: effectiveScopes,
      createdAt: nowIso
    },
    keys
  };
}

export async function revokeUserApiKey(db, { userId, keyId }) {
  if (!db || !userId || !keyId) {
    return { ok: false, statusCode: 400, error: 'INVALID_REQUEST', message: 'Missing keyId' };
  }
  const nowIso = new Date().toISOString();
  const res = await db.collection('developer_api_keys').updateOne(
    { _id: String(keyId), userId: String(userId), revokedAt: null },
    { $set: { revokedAt: nowIso } }
  );
  if (res.matchedCount === 0) {
    return { ok: false, statusCode: 404, error: 'KEY_NOT_FOUND', message: 'Active API key not found.' };
  }
  const keys = await listUserApiKeys(db, userId);
  return { ok: true, revokedKeyId: keyId, keys };
}

/**
 * Authenticates a `bg_live_...` Developer API key OR optional session JWT, enforces tier API gates,
 * scope checks, account ban checks, and sliding 1-minute RPM rate limits.
 */
export async function verifyApiPrincipal(db, {
  rawToken,
  verifyJwtFn = null,
  requiredScope = null,
  consumeRateLimit = true,
  allowFreeReadOnly = false,
  mcpMode = false,
  useFastProtocolCache = false
}) {
  if (!rawToken) {
    return { ok: false, statusCode: 401, error: 'UNAUTHORIZED', message: 'Missing Bearer API key (bg_live_...).' };
  }
  const tokenStr = String(rawToken).trim();
  const fastKey = `${hashDeveloperApiKey(tokenStr)}:${mcpMode ? '1' : '0'}`;
  if (useFastProtocolCache) {
    const cached = fastTokenCache.get(fastKey);
    if (cached && (Date.now() - cached.cachedAt < FAST_TOKEN_CACHE_TTL_MS)) {
      return cached.principal;
    }
  }
  if (!db) {
    return { ok: false, statusCode: 401, error: 'UNAUTHORIZED', message: 'Database connection required.' };
  }
  // Fire index creation asynchronously on warm/cold paths so auth does not wait ~1.1s per cold start
  ensureBillingIndexes(db).catch(() => {});

  let cfg = null;
  let userDoc = null;
  let keyDoc = null;
  let authType = 'api_key';
  let targetUserId = '';
  let targetEmail = '';

  if (tokenStr.startsWith('bg_live_')) {
    const keyHash = hashDeveloperApiKey(tokenStr);
    const [loadedCfg, foundKey] = await Promise.all([
      getBillingConfig(db),
      db.collection('developer_api_keys').findOne({ keyHash, revokedAt: null })
    ]);
    cfg = loadedCfg;
    keyDoc = foundKey;
    if (!keyDoc) {
      return { ok: false, statusCode: 401, error: 'INVALID_API_KEY', message: 'API key is invalid or revoked.' };
    }
    targetUserId = String(keyDoc.userId || '');
    targetEmail = String(keyDoc.userEmail || '').toLowerCase();
  } else if (tokenStr.startsWith('bgm_at_')) {
    const tokHash = hashDeveloperApiKey(tokenStr);
    const [loadedCfg, oauthDoc] = await Promise.all([
      getBillingConfig(db),
      db.collection('oauth_tokens').findOne({
        accessTokenHash: tokHash,
        revokedAt: null,
        expiresAt: { $gt: new Date() }
      })
    ]);
    cfg = loadedCfg;
    if (!oauthDoc) {
      return { ok: false, statusCode: 401, error: 'INVALID_OAUTH_TOKEN', message: 'MCP OAuth token is invalid, expired, or revoked.' };
    }
    authType = 'oauth_mcp';
    targetUserId = String(oauthDoc.userId || '');
    targetEmail = String(oauthDoc.userEmail || '').toLowerCase();
    db.collection('oauth_tokens').updateOne(
      { _id: oauthDoc._id },
      { $set: { lastUsedAt: new Date().toISOString() } }
    ).catch(() => {});
  } else if (typeof verifyJwtFn === 'function') {
    const jwtPayload = verifyJwtFn(tokenStr);
    if (jwtPayload) {
      authType = 'jwt';
      targetUserId = String(jwtPayload.userId || jwtPayload.id || '');
      targetEmail = String(jwtPayload.email || '').toLowerCase();
    }
  }

  if (!targetUserId && !targetEmail) {
    return { ok: false, statusCode: 401, error: 'UNAUTHORIZED', message: 'Invalid or expired API credentials.' };
  }

  // Load config (if JWT path), userDoc, and optional rate-limit increment in parallel
  const ratePromise = (consumeRateLimit && targetUserId)
    ? db.collection('api_rate_limits').findOneAndUpdate(
        { _id: `${targetUserId}:${Math.floor(Date.now() / 60000)}` },
        {
          $inc: { count: 1 },
          $setOnInsert: { userId: targetUserId, createdAt: new Date() }
        },
        { upsert: true, returnDocument: 'after' }
      ).catch(() => null)
    : Promise.resolve(null);

  const [resolvedCfg, resolvedUser, rateRes] = await Promise.all([
    cfg ? Promise.resolve(cfg) : getBillingConfig(db),
    findUserByIdentity(db, { userId: targetUserId, email: targetEmail }),
    ratePromise
  ]);
  cfg = resolvedCfg;
  userDoc = resolvedUser;

  if (!userDoc) {
    return { ok: false, statusCode: 401, error: 'UNAUTHORIZED', message: 'Invalid or expired API credentials.' };
  }

  const activeCheck = assertUserActive(userDoc);
  if (!activeCheck.ok) return activeCheck;

  const uid = userDoc.id || String(userDoc._id);
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const apiPlan = planMeta.api || {};

  if (!mcpMode && !allowFreeReadOnly && !apiPlan.enabled && !unlimited) {
    return {
      ok: false,
      statusCode: 403,
      error: 'TIER_UPGRADE_REQUIRED',
      feature: 'api_access',
      requiredPlan: 'starter',
      message: `Developer REST API is not enabled on ${planMeta.name}. Upgrade to Starter or above to use /api/v1 endpoints.`
    };
  }

  const scopeCheck = authorizeApiScope({ planMeta, userDoc, keyDoc, cfg, mcpMode }, requiredScope);
  if (!scopeCheck.ok) {
    return scopeCheck;
  }
  const allowedScopes = scopeCheck.allowedScopes;

  // Sliding 60-second per-user RPM check (MCP gets high burst headroom so agents never stall mid-conversation)
  const rpmLimit = unlimited ? 500 : (mcpMode ? Math.max(240, Number(apiPlan.rpm || 60) * 4) : Math.max(1, Number(apiPlan.rpm || 5)));
  let remainingRpm = rpmLimit;
  if (consumeRateLimit) {
    const resolvedRateRes = rateRes || await db.collection('api_rate_limits').findOneAndUpdate(
      { _id: `${uid}:${Math.floor(Date.now() / 60000)}` },
      {
        $inc: { count: 1 },
        $setOnInsert: { userId: uid, createdAt: new Date() }
      },
      { upsert: true, returnDocument: 'after' }
    ).catch(() => null);
    const rateDoc = resolvedRateRes?.value !== undefined ? resolvedRateRes.value : resolvedRateRes;
    const reqCount = Number(rateDoc?.count || 1);
    if (reqCount > rpmLimit) {
      return {
        ok: false,
        statusCode: 429,
        error: 'RATE_LIMIT_EXCEEDED',
        rpmLimit,
        retryAfterSeconds: 60 - (Math.floor(Date.now() / 1000) % 60),
        message: `Rate limit exceeded (${rpmLimit} req/min for ${planMeta.name}). Retry after backoff.`
      };
    }
    remainingRpm = Math.max(0, rpmLimit - reqCount);
  }

  if (keyDoc) {
    db.collection('developer_api_keys').updateOne(
      { _id: keyDoc._id },
      { $inc: { usageCount: 1 }, $set: { lastUsedAt: new Date().toISOString() } }
    ).catch(() => {});
  }

  const principal = {
    ok: true,
    mcpMode: Boolean(mcpMode),
    authType,
    userDoc,
    userId: uid,
    userEmail: String(userDoc.email || '').toLowerCase(),
    keyDoc,
    cfg,
    planId,
    planMeta,
    allowedScopes,
    rpmLimit,
    remainingRpm,
    internalToken: createInternalUserJwt(userDoc)
  };
  if (fastTokenCache.size >= 200) fastTokenCache.clear();
  fastTokenCache.set(fastKey, { principal, cachedAt: Date.now() });
  return principal;
}

/**
 * Dispatches an HMAC-SHA256 signed webhook event to the user's configured Developer Webhook URL.
 */
export async function deliverDeveloperWebhook(db, {
  userId,
  email = '',
  eventName = 'bangai.event',
  payload = {},
  explicitWebhookUrl = null,
  overrideSecret = null,
  testMode = false
}) {
  if (!db || !userId) return { ok: false, skipped: true, reason: 'Missing userId' };
  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) return { ok: false, reason: 'User not found' };

  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const unlimited = Boolean(userDoc.unlimitedCredits);
  const webhooksEnabled = unlimited || Boolean(planMeta.api?.webhooksEnabled);

  const targetUrl = String(explicitWebhookUrl || userDoc.settings?.webhookUrl || '').trim();
  const secret = String(overrideSecret || userDoc.settings?.webhookSecret || '').trim();

  if (!targetUrl || !/^https?:\/\//i.test(targetUrl) || targetUrl.includes('yourdomain.com')) {
    return {
      ok: false,
      statusCode: 400,
      error: 'INVALID_WEBHOOK_URL',
      message: 'Please configure a valid HTTPS webhook endpoint URL first.'
    };
  }

  if (!testMode && !webhooksEnabled) {
    return { ok: false, skipped: true, reason: 'Webhooks enabled on Studio Agency plan' };
  }

  const subscribedEvents = Array.isArray(userDoc.settings?.webhookEvents)
    ? userDoc.settings.webhookEvents
    : null;
  if (!testMode && subscribedEvents && subscribedEvents.length > 0 && !subscribedEvents.includes(eventName)) {
    return { ok: false, skipped: true, reason: `Webhook event "${eventName}" not enabled in user settings` };
  }

  const envelope = {
    id: `evt_${crypto.randomBytes(8).toString('hex')}`,
    event: eventName,
    createdAt: new Date().toISOString(),
    data: payload
  };
  const bodyStr = JSON.stringify(envelope);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = secret
    ? crypto.createHmac('sha256', secret).update(`${ts}.${bodyStr}`).digest('hex')
    : '';

  const startMs = Date.now();
  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-BangAI-Event': eventName,
        'X-BangAI-Timestamp': ts,
        ...(sig ? { 'X-BangAI-Signature': `sha256=${sig}` } : {})
      },
      body: bodyStr,
      signal: controller.signal
    });
    clearTimeout(tid);
    const latencyMs = Date.now() - startMs;
    await db.collection('webhook_deliveries').insertOne({
      userId: userDoc.id || String(userDoc._id),
      event: eventName,
      targetUrl,
      statusCode: resp.status,
      ok: resp.ok,
      latencyMs,
      testMode: Boolean(testMode),
      createdAt: new Date().toISOString()
    }).catch(() => {});

    return {
      ok: resp.ok,
      statusCode: resp.status,
      latencyMs,
      message: resp.ok
        ? `Webhook endpoint acknowledged with HTTP ${resp.status} (${latencyMs}ms)`
        : `Webhook endpoint returned HTTP ${resp.status} (${latencyMs}ms)`
    };
  } catch (err) {
    const latencyMs = Date.now() - startMs;
    return {
      ok: false,
      statusCode: 0,
      latencyMs,
      error: err.message,
      message: `Webhook delivery failed: ${err.message}`
    };
  }
}

/**
 * Returns live account telemetry, credit buckets, chat quota, monthly feature usage, ledger entries, and API keys.
 */
export async function getUserUsageSummary(db, { userId, email }) {
  if (!db) throw new Error('Database required');
  await ensureBillingIndexes(db);

  const cfg = await getBillingConfig(db);
  const userDoc = await findUserByIdentity(db, { userId, email });
  if (!userDoc) return null;

  const uid = userDoc.id || String(userDoc._id);
  const uEmail = String(userDoc.email || email || '').toLowerCase();
  const planId = resolveUserPlanId(userDoc);
  const planMeta = getPlanMeta(cfg, planId);
  const entitlements = getPlanEntitlements(userDoc, cfg);
  const buckets = getUserCreditBuckets(userDoc);

  const now = new Date();
  const monthPrefix = now.toISOString().slice(0, 7);
  const monthStartDate = new Date(`${monthPrefix}-01T00:00:00.000Z`);

  const ledgerCol = db.collection('credit_transactions');
  const [recentTransactions, monthTxs, templatesCount, thumbnailsCount, apiJobsCount, apiKeys] = await Promise.all([
    ledgerCol
      .find({ $or: [{ userId: uid }, { userEmail: uEmail }] })
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
    ledgerCol
      .find({
        $or: [{ userId: uid }, { userEmail: uEmail }],
        createdAt: { $gte: `${monthPrefix}-01` }
      })
      .toArray(),
    db.collection('template_generations').countDocuments({
      $or: [{ userId: uid }, { userEmail: uEmail }],
      createdAt: { $gte: monthStartDate },
      status: { $ne: 'failed' }
    }).catch(() => 0),
    db.collection('thumbnail_jobs').countDocuments({
      userId: uid,
      createdAt: { $gte: monthStartDate }
    }).catch(() => 0),
    db.collection('api_jobs').countDocuments({
      userId: uid,
      createdAt: { $gte: monthStartDate }
    }).catch(() => 0),
    listUserApiKeys(db, uid)
  ]);

  let creditsSpentThisMonth = 0;
  let creditsRefundedThisMonth = 0;
  let shadowCreditsTracked = 0;
  let directorRunsThisMonth = 0;
  let stockRunsThisMonth = 0;

  for (const tx of monthTxs) {
    if (tx.type === 'debit_reserve') {
      creditsSpentThisMonth += Math.abs(Number(tx.amount || 0));
    } else if (tx.type === 'shadow_debit') {
      shadowCreditsTracked += Math.abs(Number(tx.intendedAmount || 0));
    } else if (tx.type === 'refund') {
      creditsRefundedThisMonth += Math.abs(Number(tx.amount || 0));
    }
    const feat = String(tx.feature || '');
    if (feat === 'director_video' || feat === 'ai_director' || feat === 'ai_director_4k') directorRunsThisMonth++;
    if (feat.startsWith('stock_')) stockRunsThisMonth++;
  }

  return {
    billing: sanitizeBillingFieldsForUser(userDoc, cfg),
    enforcementMode: cfg.enforcementMode || 'shadow',
    plan: {
      id: planId,
      name: planMeta.name,
      badge: planMeta.badge,
      monthlyCredits: Number(planMeta.monthlyCredits || 0),
      pricing: planMeta.pricing || {}
    },
    credits: {
      subscription: buckets.subscriptionCredits,
      topup: buckets.topupCredits,
      total: buckets.totalCredits,
      unlimited: Boolean(userDoc.unlimitedCredits),
      spentThisMonth: creditsSpentThisMonth,
      shadowTrackedThisMonth: shadowCreditsTracked,
      refundedThisMonth: creditsRefundedThisMonth
    },
    usage: {
      month: monthPrefix,
      templatesThisMonth: templatesCount,
      directorRunsThisMonth,
      thumbnailsThisMonth: thumbnailsCount,
      stockRunsThisMonth,
      apiCallsThisMonth: apiJobsCount,
      chatUsedToday: entitlements.chat.usedToday,
      chatDailyCap: entitlements.chat.dailyMessages,
      chatRemainingToday: entitlements.chat.remainingToday,
      byokUsedThisMonth: entitlements.stockStudio.byokUsedThisMonth,
      byokMonthlyCap: entitlements.stockStudio.byokMonthlyCap
    },
    entitlements,
    apiKeys,
    recentTransactions
  };
}
