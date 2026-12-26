// src/utils/billingCatalog.js
// Shared client loader for BangAI live Subscription Tiers (INR / USD / USDT),
// Pay-As-You-Go Top-Up Packs, Feature Costs, and Promo Estimator.

export const DEFAULT_PUBLIC_PLANS = [
  {
    id: 'free',
    name: 'Free Sandbox',
    badge: 'SANDBOX',
    tagline: 'Test all AI studios with 90 welcome Bang Credits.',
    popular: false,
    pricing: {
      INR: { monthly: 0, annualMonthly: 0 },
      USD: { monthly: 0, annualMonthly: 0 },
      USDT: { monthly: 0, annualMonthly: 0 }
    },
    monthlyCredits: 0,
    signupBonusCredits: 90,
    rolloverPercent: 0,
    topupBonusPercent: 0,
    chat: { dailyMessages: 10, creditCostAfterLimit: 1, fiestaAllowed: false, fiestaMaxModels: 1 },
    templatesAllowed: ['world-mysteries', '3am-horror', 'islamic-stories-hindi', 'islamic-stories-60s', 'islamic-stories-60s-cinema', 'what-actually-happens', 'could-you-survive', 'kannada-survival-science', 'kannada-epic-mythology'],
    director: { allowed: true, maxFreeRevisions: 3 },
    thumbnails: { allowed: true, maxResolution: '1K', allowI2I: true, allowYoutubeAttach: false },
    designStudio: { level: 'basic', voicePreviewDailyCap: 5, subtitlePreviewDailyCap: 1, maxPreviewChars: 150, customWatermark: false },
    stockStudio: { allowBangCredits: true, maxParagraphs: 2, allowByok: false, byokFeePerRender: null, byokMonthlyCap: 0, maxConcurrentJobs: 1 },
    autopilot: { maxActiveSlots: 0 },
    limits: { maxYoutubeChannels: 1, maxSheets: 1 },
    api: { enabled: true, allowedScopes: ['read'], rpm: 15, maxKeys: 1, webhooksEnabled: false }
  },
  {
    id: 'starter',
    name: 'Starter',
    badge: 'CREATOR LITE',
    tagline: 'Affordable launch plan with Templates API, BYOK Stock Studio & 24h Autopilot.',
    popular: false,
    pricing: {
      INR: { monthly: 399, annualMonthly: 319 },
      USD: { monthly: 6, annualMonthly: 4.8 },
      USDT: { monthly: 6, annualMonthly: 4.8 }
    },
    monthlyCredits: 350,
    signupBonusCredits: 0,
    rolloverPercent: 0,
    topupBonusPercent: 0,
    chat: { dailyMessages: 50, creditCostAfterLimit: 1, fiestaAllowed: false, fiestaMaxModels: 1 },
    templatesAllowed: ['all'],
    director: { allowed: true, maxFreeRevisions: 3 },
    thumbnails: { allowed: true, maxResolution: '2K', allowI2I: true, allowYoutubeAttach: true },
    designStudio: { level: 'standard', voicePreviewDailyCap: 25, subtitlePreviewDailyCap: 5, maxPreviewChars: 350, customWatermark: false },
    stockStudio: { allowBangCredits: true, maxParagraphs: 3, allowByok: true, byokFeePerRender: 2, byokMonthlyCap: 30, maxConcurrentJobs: 1 },
    autopilot: { maxActiveSlots: 1 },
    limits: { maxYoutubeChannels: 2, maxSheets: 2 },
    api: { enabled: true, allowedScopes: ['templates', 'jobs'], rpm: 15, maxKeys: 1, webhooksEnabled: false }
  },
  {
    id: 'pro',
    name: 'Creator Pro',
    badge: 'MOST POPULAR',
    tagline: 'Scale faceless channels with 4K Thumbnails, Pro Design Studio & Fiesta Arena.',
    popular: true,
    pricing: {
      INR: { monthly: 1299, annualMonthly: 999 },
      USD: { monthly: 19, annualMonthly: 15 },
      USDT: { monthly: 19, annualMonthly: 15 }
    },
    monthlyCredits: 1350,
    signupBonusCredits: 0,
    rolloverPercent: 15,
    topupBonusPercent: 5,
    chat: { dailyMessages: 250, creditCostAfterLimit: 1, fiestaAllowed: true, fiestaMaxModels: 3 },
    templatesAllowed: ['all'],
    director: { allowed: true, maxFreeRevisions: 5 },
    thumbnails: { allowed: true, maxResolution: '4K', allowI2I: true, allowYoutubeAttach: true },
    designStudio: { level: 'pro', voicePreviewDailyCap: 100, subtitlePreviewDailyCap: 25, maxPreviewChars: 520, customWatermark: false },
    stockStudio: { allowBangCredits: true, maxParagraphs: 6, allowByok: true, byokFeePerRender: 1, byokMonthlyCap: 100, maxConcurrentJobs: 2 },
    autopilot: { maxActiveSlots: 3 },
    limits: { maxYoutubeChannels: 5, maxSheets: 5 },
    api: { enabled: true, allowedScopes: ['templates', 'thumbnails', 'video_director', 'jobs'], rpm: 40, maxKeys: 2, webhooksEnabled: false }
  },
  {
    id: 'agency',
    name: 'Studio Agency',
    badge: 'API & SCALE',
    tagline: 'Full REST API, Webhooks, 10x 24h Autopilots, 20 Channels & Zero BYOK Fee.',
    popular: false,
    pricing: {
      INR: { monthly: 3499, annualMonthly: 2799 },
      USD: { monthly: 49, annualMonthly: 39 },
      USDT: { monthly: 49, annualMonthly: 39 }
    },
    monthlyCredits: 4200,
    signupBonusCredits: 0,
    rolloverPercent: 25,
    topupBonusPercent: 10,
    chat: { dailyMessages: 1000, creditCostAfterLimit: 0, fiestaAllowed: true, fiestaMaxModels: 5 },
    templatesAllowed: ['all'],
    director: { allowed: true, maxFreeRevisions: 99 },
    thumbnails: { allowed: true, maxResolution: '4K', allowI2I: true, allowYoutubeAttach: true },
    designStudio: { level: 'pro', voicePreviewDailyCap: 300, subtitlePreviewDailyCap: 75, maxPreviewChars: 520, customWatermark: true },
    stockStudio: { allowBangCredits: true, maxParagraphs: 10, allowByok: true, byokFeePerRender: 0, byokMonthlyCap: 200, maxConcurrentJobs: 4 },
    autopilot: { maxActiveSlots: 10 },
    limits: { maxYoutubeChannels: 20, maxSheets: 50 },
    api: { enabled: true, allowedScopes: ['templates', 'thumbnails', 'video_director', 'stock_studio', 'chat', 'jobs'], rpm: 100, maxKeys: 5, webhooksEnabled: true }
  }
];

export const DEFAULT_TOPUP_PACKS = [
  { id: 'mini-boost', name: 'Mini Boost', credits: 200, pricing: { INR: 249, USD: 3, USDT: 3 }, badge: 'STARTER TOP-UP' },
  { id: 'creator-boost', name: 'Creator Boost', credits: 650, pricing: { INR: 699, USD: 9, USDT: 9 }, badge: 'BEST VALUE' },
  { id: 'scale-boost', name: 'Scale Boost', credits: 1800, pricing: { INR: 1699, USD: 21, USDT: 21 }, badge: 'HIGH VOLUME' },
  { id: 'agency-reserve', name: 'Agency Reserve', credits: 5500, pricing: { INR: 4599, USD: 57, USDT: 57 }, badge: 'BULK RESERVE' }
];

export function formatCurrencyPrice(amount, currency = 'INR') {
  const num = Number(amount || 0);
  if (currency === 'INR') {
    return `₹${num.toLocaleString('en-IN')}`;
  }
  if (currency === 'USDT') {
    return `${Number.isInteger(num) ? num : num.toFixed(1)} USDT`;
  }
  return `$${Number.isInteger(num) ? num : num.toFixed(1)}`;
}

export function buildPlanFeatureBullets(plan) {
  if (!plan) return [];
  const bullets = [];
  if (plan.id === 'free') {
    bullets.push(`${plan.signupBonusCredits ?? 90} One-Time Welcome Bang Credits`);
  } else {
    bullets.push(`${(plan.monthlyCredits ?? 0).toLocaleString()} Monthly Credits${plan.rolloverPercent ? ` (${plan.rolloverPercent}% rollover)` : ''}`);
  }
  const tplText = Array.isArray(plan.templatesAllowed) && plan.templatesAllowed.includes('all')
    ? 'All 8 AI Templates Unlocked'
    : `${(plan.templatesAllowed || []).length} Starter AI Templates`;
  bullets.push(tplText);
  bullets.push(`${plan.thumbnails?.maxResolution || '1K'} AI Thumbnail Studio & T2I/I2I${plan.thumbnails?.allowYoutubeAttach ? ' + 1-Click YT Attach' : ''}`);
  bullets.push(`${plan.chat?.dailyMessages || 10} Chat Msgs/day${plan.chat?.fiestaAllowed ? ` + Fiesta (${plan.chat.fiestaMaxModels} AI)` : ''}`);
  if (plan.stockStudio?.allowByok) {
    const feeStr = Number(plan.stockStudio.byokFeePerRender || 0) === 0 ? 'Zero BYOK fee' : `${plan.stockStudio.byokFeePerRender} Cr BYOK fee`;
    bullets.push(`Stock Studio (${plan.stockStudio.maxParagraphs} scenes · ${feeStr}, ${plan.stockStudio.byokMonthlyCap}/mo)`);
  } else {
    bullets.push(`Stock Studio Bang Credits (${plan.stockStudio?.maxParagraphs || 2} scenes max)`);
  }
  if ((plan.autopilot?.maxActiveSlots || 0) > 0) {
    bullets.push(`${plan.autopilot.maxActiveSlots}× 24h Autopilot Slots & ${plan.limits?.maxYoutubeChannels || 1} YT Channels`);
  } else {
    bullets.push(`${plan.limits?.maxYoutubeChannels || 1} YT Channel · Manual Generation`);
  }
  const dsLevel = plan.designStudio?.level || 'basic';
  const voiceSummary = dsLevel === 'pro'
    ? '17,885+ Studio Voices & 16 Kinetic Captions'
    : (dsLevel === 'standard' ? '3,650+ Pro/Hindi Voices & 16 Kinetic Captions' : '679+ Neural Voices & 16 Kinetic Captions');
  bullets.push(voiceSummary);
  if (plan.api?.enabled) {
    const scopeStr = (plan.api.allowedScopes || []).includes('stock_studio')
      ? 'Full API + HMAC Webhooks'
      : `REST API (${(plan.api.allowedScopes || []).join(', ')}) · ${plan.api.rpm} RPM`;
    bullets.push(scopeStr);
  }
  return bullets;
}

export async function fetchPublicBillingCatalog() {
  try {
    const res = await fetch('/.netlify/functions/billing?action=catalog');
    if (res.ok) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.plans) && data.plans.length > 0) {
        return data;
      }
    }
  } catch (err) {
    console.warn('[billingCatalog] Using local plan fallbacks:', err.message);
  }
  return {
    success: true,
    enforcementMode: 'shadow',
    globalPromoMultiplier: 1,
    plans: DEFAULT_PUBLIC_PLANS,
    topupPacks: DEFAULT_TOPUP_PACKS
  };
}
