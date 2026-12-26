// netlify/functions/lib/bang-api-brand.js
// Central white-label sanitization, canonical `bang/...` model aliasing,
// error normalization, and public catalog projection for Bang AI Developer API v1.

export const VENDOR_PATTERNS = [
  [/https?:\/\/[^\s"'<>]*(?:n8n|cmpunktg[a-z0-9-]*|json2video|elevenlabs|eleven-public-prod|kovapi|reapi|kie\.ai|kieai|redpandaai|topview|wizzx|fastrouter|nanobananaapi|renderful|beatapi|evolink|wavespeed|crun\.ai|you\.bot|xkiro|openai\.com|anthropic\.com|zvid)[^\s"'<>]*/gi, 'https://bangai.netlify.app'],
  [/\b(?:n8n(?:\s+cloud)?|cmpunktg[a-z0-9-]*|json2video|j2v|elevenlabs|eleven-public-prod|kovapi(?:\.com)?|reapi(?:\.ai)?|kie\.ai|kieai|kie|redpandaai|topview(?:\.ai)?|wizzx(?:\.ai)?|fastrouter(?:\.ai)?|nanobananaapi(?:\.ai)?|renderful(?:\.ai)?|beatapi(?:\.io)?|evolink(?:\.ai)?|wavespeed(?:\.ai)?|crun(?:\.ai)?|you\.bot|youbot|xkiro|zvid|replicate|fal\.ai|together\.ai)\b/gi, 'Bang AI Engine'],
  [/\bModal(?:\s+GPU(?:\s+cluster)?|\s+Cloud)?\b/g, 'Bang AI Cloud Compute'],
  [/\bAnthropic\b/gi, 'Bang AI'],
  [/\bNetlify(?:\s+Function)?\b/gi, 'Bang AI Cloud']
];

const PROVIDER_PREFIX_RE = /^(?:kovapi|reapi|kie|topview|wizzx|fastrouter|nanobanana|nanobananaapi|renderful|beatapi|evolink|ws|wavespeed-ai|wavespeed|crun|youbot|openai|bytedance|google|black-forest-labs|recraft-ai|topazlabs|ideogram-ai)[-\/_]+/gi;
const PROVIDER_INNER_RE = /(?:kovapi|reapi|kie\.ai|kieai|topview|wizzx|fastrouter|nanobananaapi|renderful|beatapi|evolink|wavespeed-ai|wavespeed|crun\.ai|crun|you\.bot|youbot|redpanda)/gi;
const PAREN_VENDOR_RE = /\s*[\(\[]\s*(?:KovAPI|reAPI|Kie(?:\.ai)?|Topview(?:\s+AI)?|Wizzx(?:\s+\w+)*|FastRouter|NanoBanana(?:\s+API)?|Renderful|BeatAPI|EvoLink|WaveSpeed|Crun(?:\s+AI)?|You\.bot|ByteDance|OpenAI|Google|Modal)\s*[\)\]]/gi;

const PROVIDER_PRIORITY = [
  'kovapi.com',
  'reapi.ai',
  'kie.ai',
  'evolink.ai',
  'crun.ai',
  'wavespeed.ai',
  'topview.ai',
  'fastrouter.ai',
  'beatapi.io',
  'nanobananaapi.ai',
  'renderful.ai',
  'you.bot',
  'wizzx.ai',
  'openai'
];

export const VALID_RESOLUTIONS = ['1K', '2K', '4K'];

/**
 * Strips third-party provider names, hostnames, and infrastructure markers from public strings.
 */
export function sanitizeVendorBrand(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const [pattern, replacement] of VENDOR_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out
    .replace(/Bang AI Engine\s+(?:Engine|Vision|API|Webhook|webhook)/gi, 'Bang AI Engine')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Builds consistent API rate-limit and tracing headers for every /api/v1 response.
 */
export function buildApiRateHeaders(baseCors, { rpmLimit = 0, remainingRpm = 0, requestId = '' } = {}) {
  const nextMinuteEpoch = Math.ceil((Date.now() + 1) / 60000) * 60;
  return {
    ...baseCors,
    ...(requestId ? { 'X-Request-Id': requestId } : {}),
    ...(rpmLimit > 0
      ? {
          'X-RateLimit-Limit': String(rpmLimit),
          'X-RateLimit-Remaining': String(Math.max(0, remainingRpm)),
          'X-RateLimit-Reset': String(nextMinuteEpoch)
        }
      : {})
  };
}

/**
 * Sanitizes public API error payloads so upstream vendors, internal URLs, or stack hints never leak.
 */
export function sanitizeErrorPayload(payload = {}, { requestId = '', defaultCode = 'API_ERROR', retryable = false } = {}) {
  const rawCode = String(payload.code || payload.error || defaultCode).trim();
  const safeCode = /N8N|MODAL|KOVAPI|REAPI|KIE|XKIRO|ELEVENLABS|ZVID|JSON2VIDEO|J2V/i.test(rawCode)
    ? 'ENGINE_DISPATCH_ERROR'
    : rawCode;

  const rawMsg = payload.message || (typeof payload.error === 'string' && payload.error !== safeCode ? payload.error : '') || 'Request could not be completed.';
  const cleanMsg = sanitizeVendorBrand(String(rawMsg));

  const out = {
    success: false,
    error: safeCode,
    code: safeCode,
    message: cleanMsg,
    retryable: Boolean(payload.retryable ?? retryable),
    ...(requestId ? { requestId } : {})
  };

  for (const field of ['required', 'available', 'requiredPlan', 'requiredScope', 'allowedScopes', 'rpmLimit', 'maxResolution', 'supportedResolutions', 'limit', 'billing', 'refunded']) {
    if (payload[field] !== undefined) out[field] = payload[field];
  }
  return out;
}

export function classifyModelFamily(slug = '', name = '') {
  const s = `${slug} ${name}`.toLowerCase();
  if (s.includes('gpt')) return 'Bang GPT Vision';
  if (s.includes('nano-banana') || s.includes('banana') || s.includes('gemini')) return 'Bang Nano Banana';
  if (s.includes('seedream') || s.includes('seed')) return 'Bang Seedream';
  if (s.includes('flux')) return 'Bang Flux';
  if (s.includes('ideogram')) return 'Bang Ideogram';
  if (s.includes('qwen')) return 'Bang Qwen Vision';
  if (s.includes('recraft')) return 'Bang Recraft';
  if (s.includes('wan')) return 'Bang Wan';
  if (s.includes('grok')) return 'Bang Grok Imagine';
  if (s.includes('topaz')) return 'Bang Topaz Upscale';
  if (s.includes('z-image') || s.includes('zimage')) return 'Bang Z-Image';
  if (s.includes('imagen')) return 'Bang Imagen';
  if (s.includes('minimax') || s.includes('h3-image')) return 'Bang Studio Diffusion';
  return 'Bang Vision Core';
}

export function buildCleanModelSlug(modelObj) {
  let core = String(modelObj?.providerModelId || modelObj?.id || '')
    .trim()
    .toLowerCase();

  // Repeatedly strip known leading provider/vendor namespaces
  for (let i = 0; i < 3; i++) {
    core = core.replace(PROVIDER_PREFIX_RE, '');
  }
  core = core
    .replace(PROVIDER_INNER_RE, '')
    .replace(/\//g, '-')
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!core) {
    core = String(modelObj?.id || 'vision-model')
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'vision-model';
  }

  const isI2I = modelObj?.type === 'image-to-image';
  if (isI2I && !/(?:^|-)(?:edit|i2i|image-to-image)$/.test(core)) {
    core = `${core}-edit`;
  }
  return `bang/${core}`;
}

export function buildCleanModelName(modelObj, cleanSlug) {
  const fallbackName = cleanSlug
    .replace(/^bang\//, '')
    .split(/[-_]/)
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');

  let name = String(modelObj?.name || fallbackName)
    .replace(PAREN_VENDOR_RE, '')
    .replace(PROVIDER_INNER_RE, 'Bang')
    .replace(/\bImage Generation\b/gi, '')
    .replace(/\([^)]*gpt-image[^)]*\)/gi, '')
    .replace(/\s*·\s*Token/gi, ' Turbo')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!name || /^[\W_]+$/.test(name)) {
    name = fallbackName;
  }
  if (modelObj?.type === 'image-to-image' && !/(?:edit|i2i|image-to-image)/i.test(name)) {
    name = `${name} Edit`;
  }
  return sanitizeVendorBrand(name);
}

function computeCreditsByResolution(modelObj, billingCfg) {
  const thumbGlobal = billingCfg?.features?.thumbnails || {};
  const resMults = thumbGlobal.resolutionMultipliers || { '1K': 1.0, '2K': 1.5, '4K': 2.25 };
  const globalMult = Math.max(0, Number(thumbGlobal.globalMultiplier ?? 1.0));
  const supported = (Array.isArray(modelObj?.supportedResolutions) && modelObj.supportedResolutions.length > 0)
    ? modelObj.supportedResolutions.map(r => String(r || '').trim().toUpperCase()).filter(r => VALID_RESOLUTIONS.includes(r))
    : ['1K'];

  const out = {};
  for (const res of supported) {
    const base = modelObj?.creditsByResolution?.[res] !== undefined
      ? Number(modelObj.creditsByResolution[res])
      : Number(modelObj?.credits ?? 6) * Number(resMults[res] ?? 1.0);
    const scaled = base * globalMult;
    out[res] = scaled <= 0 ? 0 : Math.max(1, Math.round(scaled));
  }
  const lowestRes = supported[0] || '1K';
  return {
    supportedResolutions: supported,
    credits: out[lowestRes] ?? Math.max(1, Number(modelObj?.credits ?? 6)),
    creditsByResolution: out
  };
}

/**
 * Deduplicates and white-labels internal vision models into canonical `bang/...` entries
 * while maintaining full resolution mapping back to internal DB IDs.
 */
export function buildPublicVisionCatalog(rawModels = [], billingCfg = {}, activeProvider = 'kovapi.com') {
  const enabled = (Array.isArray(rawModels) ? rawModels : []).filter(m => m && m.enabled !== false);
  const rank = (prov) => {
    if (prov === activeProvider) return -1;
    const idx = PROVIDER_PRIORITY.indexOf(prov);
    return idx === -1 ? 999 : idx;
  };
  const sorted = [...enabled].sort((a, b) => rank(a.provider) - rank(b.provider));

  const seenPublicIds = new Map();
  const publicToInternal = new Map();
  const internalToPublic = new Map();
  const models = [];

  for (const m of sorted) {
    const publicId = buildCleanModelSlug(m);
    if (m.id) internalToPublic.set(m.id, publicId);
    if (m.providerModelId && !internalToPublic.has(m.providerModelId)) {
      internalToPublic.set(m.providerModelId, publicId);
    }

    if (seenPublicIds.has(publicId)) continue;
    seenPublicIds.set(publicId, m.id);
    publicToInternal.set(publicId, m);
    publicToInternal.set(publicId.replace(/^bang\//, ''), m);

    const pricing = computeCreditsByResolution(m, billingCfg);
    const cleanName = buildCleanModelName(m, publicId);
    const family = classifyModelFamily(publicId, cleanName);
    const mode = m.type === 'image-to-image' ? 'image-to-image' : 'text-to-image';
    const rawDesc = m.description || (mode === 'image-to-image'
      ? `${cleanName} neural image-to-image transformation model (${pricing.supportedResolutions.join(' / ')}).`
      : `${cleanName} high-CTR visual generation model (${pricing.supportedResolutions.join(' / ')}).`);

    models.push({
      id: publicId,
      name: cleanName,
      family,
      mode,
      description: sanitizeVendorBrand(rawDesc),
      supportedResolutions: pricing.supportedResolutions,
      defaultResolution: pricing.supportedResolutions.includes('2K') ? '2K' : pricing.supportedResolutions[0],
      credits: pricing.credits,
      creditsByResolution: pricing.creditsByResolution,
      aspectRatios: Array.isArray(m.aspectRatios) && m.aspectRatios.length > 0
        ? m.aspectRatios
        : ['16:9', '9:16', '1:1', '4:3', '3:4']
    });
  }

  return { models, publicToInternal, internalToPublic };
}

/**
 * Resolves either a clean public `bang/...` alias or a legacy internal model ID
 * to its internal thumbnail configuration model record.
 */
export function resolveVisionModelTarget(requestedModel, rawModels = [], billingCfg = {}, activeProvider = 'kovapi.com') {
  const req = String(requestedModel || '').trim();
  const catalog = buildPublicVisionCatalog(rawModels, billingCfg, activeProvider);
  if (!req) {
    const first = catalog.models[0];
    const m = first ? catalog.publicToInternal.get(first.id) : null;
    return {
      internalModelId: m?.id || 'kovapi-gpt-image-2.5-flare',
      publicModelId: first?.id || 'bang/gpt-image-2.5-flare',
      modelObj: m,
      catalog
    };
  }

  // 1. Exact public alias (`bang/...`) or bare slug (`gpt-image-2.6-ext`)
  const aliased = catalog.publicToInternal.get(req.toLowerCase());
  if (aliased) {
    return {
      internalModelId: aliased.id,
      publicModelId: buildCleanModelSlug(aliased),
      modelObj: aliased,
      catalog
    };
  }

  // 2. Legacy backward-compatible direct match (`m.id` or `m.providerModelId`)
  const direct = (Array.isArray(rawModels) ? rawModels : []).find(
    m => m.id === req || m.providerModelId === req
  ) || null;
  if (direct) {
    return {
      internalModelId: direct.id,
      publicModelId: buildCleanModelSlug(direct),
      modelObj: direct,
      catalog
    };
  }

  return {
    internalModelId: req,
    publicModelId: req.startsWith('bang/') ? req : `bang/${req}`,
    modelObj: null,
    catalog
  };
}

/**
 * Public white-label metadata for the 11 autonomous video templates (zero upstream vendor exposure).
 */
export const PUBLIC_TEMPLATE_DETAILS = {
  'world-mysteries': {
    category: 'Mystery & Documentary',
    scenes: 5,
    durationSeconds: 75,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'English',
    description: 'Deep unexplained mysteries & historical enigmas rendered across 5 high-retention vertical scenes with cinematic narration.'
  },
  'last-24-hours': {
    category: 'True Survival & Drama',
    scenes: 5,
    durationSeconds: 75,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hinglish',
    description: 'Minute-by-minute suspense storytelling documenting dramatic final 24 hours across 5 dramatic visual acts.'
  },
  '3am-horror': {
    category: 'Horror & Supernatural',
    scenes: 5,
    durationSeconds: 75,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hinglish',
    description: 'Chilling late-night paranormal encounters engineered for atmospheric hooks, pacing, and sound design.'
  },
  'time-travel-influencer': {
    category: 'POV Sci-Fi Vlog',
    scenes: 5,
    durationSeconds: 75,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hindi',
    description: 'First-person time-traveler character vlog supporting custom/consistent host identity across historical eras.'
  },
  'family-micro-drama': {
    category: 'Family Micro-Drama',
    scenes: 5,
    durationSeconds: 75,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hindi',
    description: 'Episodic Hindi family micro-drama with continuity across characters and multi-episode cliffhangers.'
  },
  'islamic-stories-hindi': {
    category: 'Historical Heritage',
    scenes: 5,
    durationSeconds: 75,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hindi',
    description: 'Respectful 5-scene historical storytelling with sacred-visual safety guardrails and rich Hindi narration.'
  },
  'islamic-stories-60s': {
    category: '60s Rapid Stories',
    scenes: 4,
    durationSeconds: 60,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hindi',
    description: 'Compact 4-scene 60-second historical Shorts optimized for YouTube Shorts completion rate.'
  },
  'islamic-stories-60s-cinema': {
    category: 'Film-Grade Cinema Stories',
    scenes: 4,
    durationSeconds: 60,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Hindi',
    description: 'Experimental Film-Grade Cinema v2.0 60s pipeline with multi-character reference locking, Whisper word-sync, Foley audio, 4 dynamic lighting themes & 3 Hinglish thumbnails.'
  },
  'what-actually-happens': {
    category: 'Science & 3D Simulation',
    scenes: 4,
    durationSeconds: 45,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'English',
    description: '4-scene 45s photorealistic 3D physics & biological simulation Shorts in English (16 rapid simulation cuts) with Random Library & Custom Topic modes.'
  },
  'could-you-survive': {
    category: 'Survival & 3D Simulation',
    scenes: 4,
    durationSeconds: 45,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'English',
    description: '4-scene 45s stylized 3D tactical survival simulation Shorts in English (8 cohesive shots) with Random Library (30 verified scenarios) & Custom Topic modes.'
  },
  'kannada-survival-science': {
    category: 'Survival & Science (Kannada)',
    scenes: 4,
    durationSeconds: 45,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Kannada',
    description: '4-scene 45s stylized 3D CGI survival & science physics simulation Shorts in native Kannada (ಕನ್ನಡ) with Bharadwaj narration, Noto Sans Kannada Shorts-safe subtitles, and Random Library + Custom Topic modes.'
  },
  'kannada-epic-mythology': {
    category: 'Mythology & Puranas (Kannada)',
    scenes: 4,
    durationSeconds: 45,
    aspectRatio: '9:16',
    resolution: '1080p',
    language: 'Kannada',
    description: '4-scene 45s epic cinematic 3D mythological CGI Shorts in native Kannada (ಕನ್ನಡ) covering Mahabharata, Ramayana, Shiva/Shakti, Dashavatara & Karnataka temple legends with Bharadwaj narration, Noto Sans Kannada Shorts-safe subtitles, and Random Library + Custom Topic modes.'
  }
};

export function sanitizeTemplatesForApi(cfg, planMeta, userDoc, planOrder = ['free', 'starter', 'pro', 'agency']) {
  const tpls = cfg?.features?.templates || {};
  const allowedList = Array.isArray(planMeta?.templatesAllowed) ? planMeta.templatesAllowed : [];
  const unlimited = Boolean(userDoc?.unlimitedCredits);
  const planId = userDoc?.planId || 'free';
  const userIdx = planOrder.indexOf(planId);

  return Object.entries(tpls).map(([id, item]) => {
    const minPlan = item.minPlan || 'free';
    const unlocked = unlimited || ((allowedList.includes('all') || allowedList.includes(id)) && userIdx >= Math.max(0, planOrder.indexOf(minPlan)));
    const extra = PUBLIC_TEMPLATE_DETAILS[id] || {};
    return {
      id,
      label: sanitizeVendorBrand(item.label || id),
      category: extra.category || 'Autonomous Short',
      description: extra.description || sanitizeVendorBrand(item.label || id),
      scenes: extra.scenes || 5,
      durationSeconds: extra.durationSeconds || 75,
      aspectRatio: extra.aspectRatio || '9:16',
      resolution: extra.resolution || '1080p',
      language: extra.language || 'English',
      credits: Number(item.credits ?? 65),
      minPlan,
      enabled: item.enabled !== false,
      unlocked
    };
  });
}

export function sanitizeVoicesForApi(voices = []) {
  return (Array.isArray(voices) ? voices : []).map(v => {
    const voiceId = String(v.voice_id || v.voiceId || v.id || '').trim();
    const rawPreview = String(v.preview_url || v.previewUrl || '').trim();
    const hasThirdPartyDomain = /elevenlabs|eleven-public-prod/i.test(rawPreview);
    const isAzure = v.provider === 'azure' || v.source === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(voiceId);
    return {
      voiceId,
      slug: v.slug || v.id || voiceId,
      name: sanitizeVendorBrand(v.name || voiceId),
      provider: isAzure ? 'azure' : 'studio',
      defaultVoiceModel: v.defaultVoiceModel || (isAzure ? 'azure' : 'elevenlabs-v4'),
      supportsAudioTags: typeof v.supportsAudioTags === 'boolean' ? v.supportsAudioTags : !isAzure,
      tier: v.tier || v.labels?.tier || 'free',
      category: v.category || 'premade',
      gender: v.gender || v.labels?.gender || 'unknown',
      language: v.language || v.labels?.language || 'English',
      accent: v.accent || v.labels?.accent || 'unknown',
      age: v.age || v.labels?.age || 'unknown',
      description: sanitizeVendorBrand(v.description || v.labels?.description || ''),
      useCase: v.use_case || v.useCase || v.labels?.use_case || '',
      previewEndpoint: voiceId ? `/api/v1/voices/${encodeURIComponent(voiceId)}/preview` : null,
      ...(rawPreview && !hasThirdPartyDomain ? { previewUrl: rawPreview } : {})
    };
  });
}

export function sanitizePublicJobRecord(job, internalToPublicModelMap = null) {
  if (!job) return null;
  const rawModel = job.meta?.model || job.model || null;
  const cleanModel = rawModel
    ? (internalToPublicModelMap?.get(rawModel) || (String(rawModel).startsWith('bang/') ? rawModel : buildCleanModelSlug({ id: rawModel })))
    : null;

  return {
    jobId: job.jobId || null,
    type: job.type || null,
    status: job.status || 'PROCESSING',
    threadId: job.threadId || null,
    title: job.title ? sanitizeVendorBrand(job.title) : null,
    videoUrl: job.videoUrl || null,
    imageUrl: job.imageUrl || null,
    youtubeUrl: job.youtubeUrl || null,
    ...(cleanModel ? { model: cleanModel } : {}),
    ...(job.meta?.resolution ? { resolution: job.meta.resolution } : {}),
    ...(job.meta?.templateId ? { templateId: job.meta.templateId } : {}),
    creditCost: job.creditCost ?? null,
    refunded: Boolean(job.refunded),
    errorMessage: job.errorMessage ? sanitizeVendorBrand(job.errorMessage) : null,
    createdAt: job.createdAt ? (job.createdAt instanceof Date ? job.createdAt.toISOString() : job.createdAt) : null,
    updatedAt: job.updatedAt || null
  };
}
