// src/data/apiDocsCatalog.js
// Single source of truth powering both the standalone Docs Portal (#/docs)
// and the Developer Control Hub & Playground (#/api). Zero third-party vendor exposure.

export const API_SCOPE_DEFS = [
  { id: 'read', label: 'read', tier: 'Free Sandbox+', desc: 'Read account credits, live models, templates, voices, music, channels, jobs & estimates.' },
  { id: 'templates', label: 'templates', tier: 'Starter+', desc: 'Dispatch 1-click 1080p autonomous templates and YouTube uploads.' },
  { id: 'jobs', label: 'jobs', tier: 'Starter+', desc: 'Poll async job status & completion assets and cancel eligible jobs.' },
  { id: 'thumbnails', label: 'thumbnails', tier: 'Creator Pro+', desc: 'Generate 1K/2K/4K Neural Thumbnails, enhance prompts & attach to YouTube.' },
  { id: 'video_director', label: 'video_director', tier: 'Creator Pro+', desc: 'Start and interactively approve/refine 5-scene AI Video Director pipelines.' },
  { id: 'stock_studio', label: 'stock_studio', tier: 'Studio Agency', desc: 'Dispatch Cloud Stock Studio Shorts.' },
  { id: 'chat', label: 'chat', tier: 'Studio Agency', desc: 'Call Bang AI 4.5 conversational completions.' }
];

export const BEGINNER_RECIPES = [
  {
    id: 'daily-short-youtube',
    badge: 'Most Popular · Starter+',
    title: '1-Click 1080p Viral Short to YouTube',
    subtitle: 'Turn any mystery, horror, or history topic into a voiced, subtitled vertical Short and publish automatically.',
    steps: ['Check credits & channels', 'Call POST /templates/generate', 'Poll /jobs/:jobId or receive webhook'],
    docSlug: 'templates-generate',
    method: 'POST',
    path: '/templates/generate',
    payload: {
      templateId: 'world-mysteries',
      topic: 'Why compasses spin wildly inside the Devil Sea off Japan',
      autoUploadToYouTube: false,
      youtubePrivacy: 'public'
    }
  },
  {
    id: 'thumbnail-and-attach',
    badge: 'High CTR · Creator Pro+',
    title: 'Generate 4K Thumbnail & Attach to Video',
    subtitle: 'Boost your prompt with AI Architect, render on Bang GPT Vision, and bind directly to your YouTube upload.',
    steps: ['Call POST /thumbnails/enhance-prompt', 'Call POST /thumbnails/generate (2K/4K)', 'Call POST /thumbnails/attach'],
    docSlug: 'thumbnails-generate',
    method: 'POST',
    path: '/thumbnails/generate',
    payload: {
      model: 'bang/gpt-image-2.6-ext',
      resolution: '1K',
      aspectRatio: '16:9',
      prompt: 'Shocked deep-sea explorer illuminating an ancient submerged pyramid in glowing cyan ocean depths, crisp 3-word bold yellow title SECRET FOUND, ultra sharp viral YouTube thumbnail'
    }
  },
  {
    id: 'director-pipeline',
    badge: 'Custom Control · Creator Pro+',
    title: 'Interactive AI Director Storyboard Pipeline',
    subtitle: 'Choose voice, visual style, background soundtrack & subtitles — pause to refine scenes or autoApprove to render.',
    steps: ['Pick voice & music from /voices & /music', 'POST /videos/generate', 'POST /videos/approve to render'],
    docSlug: 'videos-generate',
    method: 'POST',
    path: '/videos/generate',
    payload: {
      prompt: 'How Nikola Tesla imagined wireless global energy in 1901',
      aspectRatio: '9:16',
      resolution: '1080p',
      voiceId: 'adam',
      visualStyle: 'cinematic',
      language: 'English',
      autoApprove: false
    }
  },
  {
    id: 'ai-agent-mcp',
    badge: 'Zero-Code · Free Sandbox+',
    title: 'Connect Claude, Cursor or Windsurf via MCP',
    subtitle: 'Paste one JSON snippet into your AI assistant and let it research voices, estimate credits, and ship Shorts.',
    steps: ['Generate a bg_live_ API key', 'Add https://bangai.netlify.app/mcp config', 'Ask your AI assistant to create a Short'],
    docSlug: 'mcp-overview',
    method: 'GET',
    path: '/me',
    payload: null
  }
];

export const DOC_CATEGORIES = [
  { id: 'getting-started', label: 'Overview & Quickstart' },
  { id: 'video-api', label: 'AI Shorts & Video API' },
  { id: 'thumbnail-api', label: 'Thumbnail Studio API' },
  { id: 'catalog-media', label: 'Catalog, Media & Chat' },
  { id: 'webhooks-jobs', label: 'Jobs, Errors & Webhooks' },
  { id: 'ai-agents-mcp', label: 'AI Agents & MCP' }
];

export const VISION_FAMILIES_GUIDE = [
  { name: 'Bang GPT Vision', slugHint: 'bang/gpt-image-*', strengths: 'Best typography, face accuracy & 16:9 YouTube thumbnail composition.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Nano Banana', slugHint: 'bang/nano-banana-*', strengths: 'Ultra-fast expressive portraits, vibrant glow contrast & remix edits.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Seedream', slugHint: 'bang/seedream-*', strengths: 'Photorealistic lighting, cinematic staging & poster typography.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Flux', slugHint: 'bang/flux-*', strengths: 'Architectural fidelity, sleek product textures & stylized realism.', resolutions: ['1K', '2K'] },
  { name: 'Bang Ideogram', slugHint: 'bang/ideogram-*', strengths: 'Sharp poster typography and multi-word graphic layouts.', resolutions: ['1K', '2K'] },
  { name: 'Bang Qwen & Wan', slugHint: 'bang/qwen-* / bang/wan-*', strengths: 'Stylized fantasy scenes, dramatic storytelling & multi-subject framing.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Recraft & Topaz', slugHint: 'bang/recraft-* / bang/topaz-*', strengths: 'Vector/editorial art direction & ultra-crisp upscaling.', resolutions: ['1K', '2K', '4K'] }
];

export const DOC_PAGES = [
  // ── 1. GETTING STARTED ────────────────────────────────────────────────────
  {
    slug: 'getting-started',
    category: 'getting-started',
    group: 'Getting Started',
    title: 'Getting Started with Bang AI API',
    badge: 'Important',
    summary: 'Everything you need to authenticate, discover models, estimate credits before rendering, and launch autonomous AI Shorts and 4K thumbnails from any stack.',
    callout: 'Bang AI is an end-to-end creator platform: generate complete 1080p vertical Shorts (story, voiceover, visuals, captions, soundtrack), render viral 1K–4K thumbnails, and publish directly to YouTube under one bg_live_ key.',
    sections: [
      { id: 'overview', label: '1. Platform Overview' },
      { id: 'auth', label: '2. Authentication & Keys' },
      { id: 'tiers', label: '3. Plan Access & Scopes' },
      { id: 'safety', label: '4. Auto-Refund & Failover Safety' },
      { id: 'quickstart', label: '5. Quickstart Example' }
    ],
    method: 'POST',
    endpoint: '/templates/generate',
    scope: 'templates',
    tier: 'Starter+ (Read Discovery Free)',
    sampleBody: {
      templateId: 'world-mysteries',
      topic: 'Secret underwater pyramids discovered near Yonaguni Island',
      autoUploadToYouTube: false
    },
    responseExample: {
      success: true,
      jobId: 'job_8b91c2a0f4d1e2a3',
      threadId: 'tpl_1764891234_a1b2c3',
      templateId: 'world-mysteries',
      status: 'PROCESSING',
      autoUploadToYouTube: false,
      creditCost: 65,
      statusEndpoint: '/api/v1/jobs/job_8b91c2a0f4d1e2a3'
    },
    guideBlocks: [
      {
        id: 'overview',
        title: '1. Platform Overview',
        paragraphs: [
          'Base URL: https://bangai.netlify.app/api/v1 — all endpoints accept and return UTF-8 JSON with standard X-RateLimit-* and X-Request-Id tracing headers.',
          'Every generation task creates an asynchronous job ID (job_...) that settles into your shared Bang Credits wallet. You can poll GET /api/v1/jobs/:jobId or subscribe to HMAC-SHA256 webhooks.'
        ]
      },
      {
        id: 'auth',
        title: '2. Authentication & Keys',
        paragraphs: [
          'Create secret keys in the API Console (#/api). Keys use the prefix bg_live_... and are hashed immediately with SHA-256 at rest.',
          'Send your key in the Authorization: Bearer bg_live_... header (or X-API-Key header). Never expose live secret keys inside public client-side browser bundles.'
        ]
      },
      {
        id: 'tiers',
        title: '3. Plan Access & Scopes',
        table: {
          headers: ['Plan Tier', 'RPM', 'Keys', 'Allowed Scopes', 'Unlocked Capabilities'],
          rows: [
            ['Free Sandbox', '15 RPM', '1 Key', 'read', 'Inspect /me, /usage, /models, /templates, /voices, /music, /channels, /jobs, /credits/estimate, and read-only MCP discovery.'],
            ['Starter', '15 RPM', '1 Key', 'read, templates, jobs', '7 Autonomous 1080p Templates, direct YouTube upload, media uploads & job polling/cancellation.'],
            ['Creator Pro', '40 RPM', '2 Keys', '+thumbnails, video_director', '1K/2K/4K Neural Thumbnails, AI Prompt Architect, 1-click YouTube Thumbnail Attach & Interactive AI Video Director.'],
            ['Studio Agency', '100 RPM', '5 Keys', '+stock_studio, chat, Webhooks', 'Cloud Stock Studio Shorts, Bang AI 4.5 Chat Completions & HMAC-SHA256 Webhooks with delivery telemetry.']
          ]
        }
      },
      {
        id: 'safety',
        title: '4. Auto-Refund & Failover Safety',
        paragraphs: [
          'Resolution Protection: Calling /thumbnails/generate with a resolution a model does not support returns HTTP 400 UNSUPPORTED_MODEL_RESOLUTION before deducting a single credit.',
          'Transparent Failover: If an async vision render fails mid-flight, polling GET /api/v1/jobs/:jobId automatically fails over across up to 4 standby Bang AI vision clusters before marking FAILED.',
          'Automatic Refunds: Failed templates, failed thumbnail jobs, Stock Studio errors, and Stage-1 Director cancellations refund reserved Bang Credits back to your ledger automatically.'
        ]
      }
    ]
  },
  {
    slug: 'authentication-scopes',
    category: 'getting-started',
    group: 'Getting Started',
    title: 'API Keys, Scopes & Idempotency',
    badge: 'Security',
    summary: 'How Bearer authentication, least-privilege scopes, sliding 60-second rate limits, and Idempotency-Key replay protection work.',
    callout: 'You can restrict each API key to specific scopes (for example, templates + jobs only for a scheduling cron) from the API Key Generator in #/api.',
    sections: [
      { id: 'overview', label: 'Headers & Format' },
      { id: 'params', label: 'Rate Limit Headers' },
      { id: 'examples', label: 'Code Examples' },
      { id: 'try', label: 'Try It Live' }
    ],
    method: 'GET',
    endpoint: '/me',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      account: { id: 'usr_...', email: 'creator@example.com', planId: 'pro', planName: 'Creator Pro' },
      credits: { subscriptionCredits: 1200, topupCredits: 250, totalCredits: 1450 },
      api: { enabled: true, allowedScopes: ['read', 'templates', 'thumbnails', 'video_director', 'jobs'], rpmLimit: 20, remainingRpmThisMinute: 19, mcpEndpoint: 'https://bangai.netlify.app/mcp' }
    },
    guideBlocks: [
      {
        id: 'overview',
        title: 'Idempotency & Tracing',
        paragraphs: [
          'Pass an optional Idempotency-Key: <unique-uuid> header on any POST /generate endpoint so transient network retries within 24 hours return your original jobId without double billing.',
          'Every response emits X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, and X-RateLimit-Reset headers.'
        ]
      }
    ]
  },

  // ── 2. VIDEO PIPELINES ────────────────────────────────────────────────────
  {
    slug: 'templates-list',
    category: 'video-api',
    group: 'Video Pipelines',
    title: 'List Autonomous Templates',
    summary: 'Fetch all 7 Bang AI 1080p video templates with category metadata, scene count, language, credit price, and account unlock status.',
    callout: 'Works even on a Free Sandbox discovery key so your agents or apps can inspect pricing dynamically before generating.',
    method: 'GET',
    endpoint: '/templates',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      planId: 'starter',
      total: 7,
      templates: [
        { id: 'world-mysteries', label: 'World Mysteries & Paranormal', category: 'Mystery & Documentary', scenes: 5, durationSeconds: 75, aspectRatio: '9:16', resolution: '1080p', language: 'English', credits: 65, minPlan: 'free', enabled: true, unlocked: true },
        { id: '3am-horror', label: '3-AM Horror', category: 'Horror & Supernatural', scenes: 5, durationSeconds: 75, aspectRatio: '9:16', resolution: '1080p', language: 'Hinglish', credits: 65, minPlan: 'free', enabled: true, unlocked: true }
      ]
    }
  },
  {
    slug: 'templates-generate',
    category: 'video-api',
    group: 'Video Pipelines',
    title: 'Generate Autonomous Short',
    badge: 'Flagship',
    summary: 'Generate a complete multi-scene 1080p Short (script, voice synthesis, visuals, animated subtitles, BGM, and optional YouTube auto-upload) in one API call.',
    callout: 'Supports all 7 specialized pipelines: world-mysteries, last-24-hours, 3am-horror, time-travel-influencer, family-micro-drama, islamic-stories-hindi, and islamic-stories-60s.',
    method: 'POST',
    endpoint: '/templates/generate',
    scope: 'templates',
    tier: 'Starter+',
    params: [
      { name: 'templateId', type: 'string', required: true, desc: 'One of the 7 active template slugs from GET /templates.' },
      { name: 'topic', type: 'string', required: true, desc: 'Story premise or topic (optional only when storyMode is "random" on Islamic Stories).' },
      { name: 'autoUploadToYouTube', type: 'boolean', required: false, desc: 'Automatically upload final MP4 to your connected YouTube channel.' },
      { name: 'selectedChannelId', type: 'string', required: false, desc: 'Specific channelId from GET /channels (defaults to primary channel).' },
      { name: 'youtubePrivacy', type: 'string', required: false, desc: 'public, unlisted, or private (default public).' },
      { name: 'webhookUrl', type: 'string', required: false, desc: 'Optional per-job override HTTPS webhook URL (Studio Agency).' }
    ],
    sampleBody: {
      templateId: 'world-mysteries',
      topic: 'What really happened to the Flannan Isles lighthouse keepers in 1900',
      autoUploadToYouTube: false,
      youtubePrivacy: 'public'
    },
    responseExample: {
      success: true,
      jobId: 'job_4f7e2a1b9c8d0e11',
      threadId: 'tpl_1764892100_abc123',
      templateId: 'world-mysteries',
      status: 'PROCESSING',
      autoUploadToYouTube: false,
      creditCost: 65,
      statusEndpoint: '/api/v1/jobs/job_4f7e2a1b9c8d0e11'
    }
  },
  {
    slug: 'videos-generate',
    category: 'video-api',
    group: 'Video Pipelines',
    title: 'Start Interactive AI Director',
    badge: 'Pro+',
    summary: 'Launch a custom multi-stage AI Director pipeline with exact voice selection, visual style, soundtrack, subtitle preset, and 1080p/4K output.',
    callout: 'Set autoApprove: false to pause cleanly for human or AI-agent storyboard inspection via POST /videos/approve, or autoApprove: true for unattended full rendering.',
    method: 'POST',
    endpoint: '/videos/generate',
    scope: 'video_director',
    tier: 'Creator Pro+',
    params: [
      { name: 'prompt', type: 'string', required: true, desc: 'Detailed creative premise or narrative angle.' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '9:16 (Shorts), 16:9 (Widescreen), or 1:1 (Square). Default 9:16.' },
      { name: 'resolution', type: 'string', required: false, desc: '1080p (75 Cr base) or 4K (95 Cr).' },
      { name: 'voiceId', type: 'string', required: false, desc: 'Voice ID from GET /voices (e.g. adam).' },
      { name: 'visualStyle', type: 'string', required: false, desc: 'Visual aesthetic e.g. cinematic, anime, 3d-pixar, noir.' },
      { name: 'musicId', type: 'string', required: false, desc: 'Optional soundtrack track ID from GET /music.' },
      { name: 'autoApprove', type: 'boolean', required: false, desc: 'Skip manual storyboard & scene pauses and render end-to-end.' },
      { name: 'autoUploadToYouTube', type: 'boolean', required: false, desc: 'Publish to connected YouTube channel once rendered.' }
    ],
    sampleBody: {
      prompt: 'How the Antikythera Mechanism predicted eclipses 2,000 years ago',
      aspectRatio: '9:16',
      resolution: '1080p',
      voiceId: 'adam',
      visualStyle: 'cinematic',
      language: 'English',
      autoApprove: false
    },
    responseExample: {
      success: true,
      jobId: 'job_dir_991a0b2c3d4e',
      threadId: 'api_1764893000_fa12be',
      status: 'GENERATING',
      creditCost: 75,
      statusEndpoint: '/api/v1/jobs/job_dir_991a0b2c3d4e',
      approveEndpoint: '/api/v1/videos/approve'
    }
  },
  {
    slug: 'videos-approve',
    category: 'video-api',
    group: 'Video Pipelines',
    title: 'Approve or Refine AI Director Stage',
    summary: 'Resume, refine, or cancel an interactive AI Video Director project waiting at READY_FOR_APPROVAL or SCENES_READY_FOR_APPROVAL.',
    callout: 'Cancelling in Stage 1 automatically triggers partial credit refund back to your wallet minus minimal ideation compute.',
    method: 'POST',
    endpoint: '/videos/approve',
    scope: 'video_director',
    tier: 'Creator Pro+',
    params: [
      { name: 'threadId', type: 'string', required: true, desc: 'Director threadId (or provide jobId).' },
      { name: 'action', type: 'string', required: true, desc: 'APPROVE | APPROVE_SCENES | REFINE_STORY | REFINE_SCENES | CANCEL' },
      { name: 'feedback', type: 'string', required: false, desc: 'Refinement instructions when calling REFINE_STORY or REFINE_SCENES.' },
      { name: 'editedScenes', type: 'array', required: false, desc: 'Optional modified scene array for REFINE_SCENES.' }
    ],
    sampleBody: {
      threadId: 'api_1764893000_fa12be',
      action: 'APPROVE',
      voiceId: 'adam'
    },
    responseExample: {
      success: true,
      threadId: 'api_1764893000_fa12be',
      action: 'APPROVE',
      status: 'GENERATING',
      refunded: false,
      refundAmount: 0,
      message: "Director action 'APPROVE' applied."
    }
  },
  {
    slug: 'stock-studio-generate',
    category: 'video-api',
    group: 'Video Pipelines',
    title: 'Generate Cloud Stock Studio Short',
    summary: 'Dispatch rapid transient Stock Footage Shorts via Bang AI Cloud Compute without mutating your saved 24-Hour Autopilot queue.',
    method: 'POST',
    endpoint: '/stock-studio/generate',
    scope: 'stock_studio',
    tier: 'Studio Agency',
    params: [
      { name: 'topic', type: 'string', required: true, desc: 'Script premise or educational topic for the Short.' },
      { name: 'creditMode', type: 'string', required: false, desc: 'bang_credits (12–22 Cr) or byok (0 Cr platform fee on Agency).' },
      { name: 'selectedChannelId', type: 'string', required: false, desc: 'Target connected YouTube channelId.' },
      { name: 'autoUploadToYouTube', type: 'boolean', required: false, desc: 'Upload rendered MP4 automatically.' }
    ],
    sampleBody: {
      topic: '3 psychology tricks top speakers use in the first 5 seconds',
      creditMode: 'bang_credits',
      autoUploadToYouTube: false
    },
    responseExample: {
      success: true,
      jobId: 'job_stk_3109e2f1a8c2',
      taskId: 'stk_920193a',
      topic: '3 psychology tricks top speakers use in the first 5 seconds',
      creditMode: 'bang_credits',
      creditCost: 12,
      statusEndpoint: '/api/v1/jobs/job_stk_3109e2f1a8c2'
    }
  },
  {
    slug: 'videos-upload',
    category: 'video-api',
    group: 'Video Pipelines',
    title: 'Publish Rendered Video to YouTube',
    summary: 'Upload any completed Bang AI render (via threadId or videoUrl) directly to a user-connected YouTube channel via OAuth.',
    method: 'POST',
    endpoint: '/videos/upload',
    scope: 'templates',
    tier: 'Starter+',
    params: [
      { name: 'videoUrl', type: 'string', required: true, desc: 'Rendered HTTPS MP4 URL (or supply completed threadId).' },
      { name: 'channelId', type: 'string', required: false, desc: 'Connected channelId from GET /channels.' },
      { name: 'title', type: 'string', required: false, desc: 'YouTube video title (recommended under 100 chars).' },
      { name: 'description', type: 'string', required: false, desc: 'Video description and hashtags.' },
      { name: 'tags', type: 'array', required: false, desc: 'Array of YouTube tags.' },
      { name: 'privacy', type: 'string', required: false, desc: 'public, unlisted, or private.' }
    ],
    sampleBody: {
      videoUrl: 'https://cdn.bangai.app/renders/sample-short.mp4',
      title: 'The Mystery Beneath Yonaguni #shorts',
      description: 'Generated with Bang AI Developer API.',
      tags: ['mystery', 'shorts', 'history'],
      privacy: 'unlisted'
    },
    responseExample: {
      success: true,
      threadId: 'api_yt_8a12b3c4',
      status: 'UPLOADING',
      message: 'YouTube upload queued cleanly.'
    }
  },

  // ── 3. THUMBNAIL STUDIO API ──────────────────────────────────────────────
  {
    slug: 'models-vision',
    category: 'thumbnail-api',
    group: 'Thumbnail Studio',
    title: 'Bang AI Vision & Chat Models',
    badge: '650+ Models',
    summary: 'Explore Bang AI’s white-label Vision families (bang/...) with exact per-resolution pricing (1K, 2K, 4K), Text-to-Image vs Image-to-Image capabilities, and Bang AI 4.5 Chat models.',
    callout: 'Always read supportedResolutions from GET /models (or filter with ?resolution=4K) before dispatching /thumbnails/generate so every call hits a verified crisp output.',
    method: 'GET',
    endpoint: '/models?type=vision&limit=10',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      totalVisionModels: 654,
      visionModels: [
        {
          id: 'bang/gpt-image-2.6-ext',
          name: 'GPT Image 2.6 Ext',
          family: 'Bang GPT Vision',
          mode: 'text-to-image',
          supportedResolutions: ['1K'],
          defaultResolution: '1K',
          credits: 4,
          creditsByResolution: { '1K': 4 }
        },
        {
          id: 'bang/nano-banana-2',
          name: 'Nano Banana 2',
          family: 'Bang Nano Banana',
          mode: 'text-to-image',
          supportedResolutions: ['1K', '2K', '4K'],
          defaultResolution: '2K',
          credits: 5,
          creditsByResolution: { '1K': 5, '2K': 8, '4K': 11 }
        }
      ]
    },
    guideBlocks: [
      {
        id: 'families',
        title: 'Clean Bang AI Vision Families',
        table: {
          headers: ['Model Family', 'ID Pattern', 'Primary Strength', 'Supported Tiers'],
          rows: VISION_FAMILIES_GUIDE.map(f => [f.name, f.slugHint, f.strengths, f.resolutions.join(' / ')])
        }
      }
    ]
  },
  {
    slug: 'thumbnails-generate',
    category: 'thumbnail-api',
    group: 'Thumbnail Studio',
    title: 'Generate High-CTR Thumbnail',
    badge: 'Pro+',
    summary: 'Render viral 1K, 2K, or 4K thumbnails in Text-to-Image or Image-to-Image mode with strict resolution protection and seamless multi-engine async failover.',
    callout: 'Supply imageUrl (or upload via POST /media/upload first) alongside an *-edit model such as bang/gpt-image-2.6-flare-edit for studio Image-to-Image face-preserving restyling.',
    method: 'POST',
    endpoint: '/thumbnails/generate',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'prompt', type: 'string', required: true, desc: 'Detailed high-CTR composition & typography prompt.' },
      { name: 'model', type: 'string', required: false, desc: 'Canonical model ID from GET /models (default bang/gpt-image-2.6-ext).' },
      { name: 'resolution', type: 'string', required: false, desc: '1K, 2K, or 4K (must exist in model supportedResolutions).' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '16:9 (YouTube Widescreen), 9:16 (Shorts Cover), 1:1, 4:3, 3:4.' },
      { name: 'imageUrl', type: 'string', required: false, desc: 'Optional reference HTTPS image URL for Image-to-Image.' },
      { name: 'webhookUrl', type: 'string', required: false, desc: 'Optional completion webhook URL.' }
    ],
    sampleBody: {
      model: 'bang/gpt-image-2.6-ext',
      resolution: '1K',
      aspectRatio: '16:9',
      prompt: 'Dramatic wide studio shot of an ancient bronze vault cracking open inside a neon library, golden god-rays, bold yellow caption UNLOCKED, crisp ultra sharp YouTube thumbnail'
    },
    responseExample: {
      success: true,
      jobId: 'job_thumb_7c82d1a0b3e4',
      model: 'bang/gpt-image-2.6-ext',
      resolution: '1K',
      aspectRatio: '16:9',
      status: 'PROCESSING',
      state: 'waiting',
      resultUrl: null,
      creditCost: 4,
      statusEndpoint: '/api/v1/jobs/job_thumb_7c82d1a0b3e4'
    }
  },
  {
    slug: 'thumbnails-enhance',
    category: 'thumbnail-api',
    group: 'Thumbnail Studio',
    title: 'AI High-CTR Prompt Architect',
    summary: 'Expand a rough 4-word video idea into a studio-grade lighting, emotion, foreground/background depth, and title-typography prompt.',
    method: 'POST',
    endpoint: '/thumbnails/enhance-prompt',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'prompt', type: 'string', required: false, desc: 'Topic or rough concept (or leave empty to generate an original viral concept).' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '16:9, 9:16, or 1:1.' },
      { name: 'hasReferenceImage', type: 'boolean', required: false, desc: 'Optimize phrasing for face/identity preservation in I2I mode.' }
    ],
    sampleBody: {
      prompt: 'I built an AI agent that edits videos while I sleep',
      aspectRatio: '16:9',
      hasReferenceImage: false
    },
    responseExample: {
      success: true,
      enhancedPrompt: 'Ultra-sharp 16:9 viral YouTube thumbnail of an amazed tech creator illuminated by amber monitor light...',
      durationMs: 680,
      creditCost: 0
    }
  },
  {
    slug: 'thumbnails-attach',
    category: 'thumbnail-api',
    group: 'Thumbnail Studio',
    title: '1-Click Attach Thumbnail to YouTube',
    badge: 'Unique to Bang AI',
    summary: 'Programmatically set your newly generated 16:9 or 9:16 thumbnail directly onto any uploaded video on a connected YouTube channel.',
    method: 'POST',
    endpoint: '/thumbnails/attach',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'videoId', type: 'string', required: false, desc: 'YouTube video ID (e.g. dQw4w9WgXcQ), or pass youtubeUrl.' },
      { name: 'youtubeUrl', type: 'string', required: false, desc: 'Full YouTube watch or Shorts URL.' },
      { name: 'imageUrl', type: 'string', required: false, desc: 'HTTPS image URL (under 2 MB JPEG/PNG; or pass jpegBase64).' },
      { name: 'jpegBase64', type: 'string', required: false, desc: 'Optional base64 data URI under 2 MB.' },
      { name: 'channelId', type: 'string', required: false, desc: 'Connected channelId owning the target video.' }
    ],
    sampleBody: {
      youtubeUrl: 'https://www.youtube.com/watch?v=YOUR_VIDEO_ID',
      imageUrl: 'https://cdn.bangai.app/thumbnails/sample-16x9.jpg'
    },
    responseExample: {
      success: true,
      videoId: 'YOUR_VIDEO_ID',
      youtubeUrl: 'https://youtube.com/watch?v=YOUR_VIDEO_ID',
      channelId: 'UC...',
      creditCost: 2,
      message: 'Thumbnail attached to YouTube video (YOUR_VIDEO_ID)!'
    }
  },

  // ── 4. CATALOG, MEDIA & CHAT ──────────────────────────────────────────────
  {
    slug: 'account-me',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'Get Account & Credit Balance',
    summary: 'Inspect current plan, monthly + top-up credit buckets, active key scopes, RPM limits, and endpoint discovery URLs.',
    method: 'GET',
    endpoint: '/me',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      account: { id: 'usr_123', email: 'creator@example.com', planId: 'free', planName: 'Free Sandbox' },
      credits: { subscriptionCredits: 0, topupCredits: 90, totalCredits: 90 },
      api: { enabled: true, allowedScopes: ['read'], rpmLimit: 5, remainingRpmThisMinute: 4 }
    }
  },
  {
    slug: 'account-usage',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'Monthly Usage & Ledger Telemetry',
    summary: 'Retrieve current month credits spent, refunded credits, rendered job counts, and recent immutable wallet transactions.',
    method: 'GET',
    endpoint: '/usage',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      credits: { total: 1450, spentThisMonth: 195, refundedThisMonth: 65 },
      usage: { month: '2026-12', templatesThisMonth: 3, thumbnailsThisMonth: 4, apiCallsThisMonth: 7 },
      recentTransactions: []
    }
  },
  {
    slug: 'voices-catalog',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'List Narrator Voices & Audio Preview',
    summary: 'Fetch Bang AI studio voice actors with gender, accent, and use-case metadata plus clean white-label MP3 preview streams at GET /api/v1/voices/:voiceId/preview.',
    method: 'GET',
    endpoint: '/voices',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      total: 10,
      voices: [
        { voiceId: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', category: 'premade', gender: 'male', accent: 'american', previewEndpoint: '/api/v1/voices/pNInz6obpgDQGcFmaJgB/preview' }
      ]
    }
  },
  {
    slug: 'music-catalog',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'List & Search Soundtrack Tracks',
    summary: 'Browse curated royalty-free soundtrack tracks or filter dynamically with ?q=epic or ?mood=intense.',
    method: 'GET',
    endpoint: '/music',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      total: 8,
      tracks: [
        { id: 'dark-mystery', name: 'Dark Mystery & Suspense', genre: 'Horror & Thriller', mood: 'Tense & Paranormal', tempo: '90 BPM', duration: 75 }
      ]
    }
  },
  {
    slug: 'youtube-channels',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'List Connected YouTube Channels',
    summary: 'List connected YouTube channels for passing channelId to video auto-upload or 1-click thumbnail attach (OAuth tokens are never exposed).',
    method: 'GET',
    endpoint: '/channels',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      total: 1,
      channels: [
        { channelId: 'UCxxxxxxxx', title: 'My Faceless Shorts Channel', isDefault: true, defaultPrivacy: 'public' }
      ]
    }
  },
  {
    slug: 'media-upload',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'Upload Reference Media',
    summary: 'Upload a base64 PNG/JPEG image and receive an HTTPS assetUrl ready for Image-to-Image thumbnails or character continuity.',
    method: 'POST',
    endpoint: '/media/upload',
    scope: 'thumbnails',
    tier: 'Starter+',
    params: [
      { name: 'base64Data', type: 'string', required: true, desc: 'Base64 string or data:image/png;base64,... payload.' },
      { name: 'fileName', type: 'string', required: false, desc: 'Filename hint e.g. creator-face.png.' }
    ],
    sampleBody: {
      fileName: 'reference.png',
      base64Data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    },
    responseExample: {
      success: true,
      assetUrl: 'https://cdn.bangai.app/uploads/reference.png',
      fileName: 'reference.png'
    }
  },
  {
    slug: 'credits-estimate',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'Pre-Flight Credit Estimator',
    badge: 'Zero Cost',
    summary: 'Calculate the exact Bang Credit cost and verify wallet sufficiency before launching any video, thumbnail, Stock Studio, or chat request.',
    method: 'POST',
    endpoint: '/credits/estimate',
    scope: 'read',
    tier: 'Free Sandbox+',
    params: [
      { name: 'type', type: 'string', required: true, desc: 'template | video_director | thumbnail | thumbnail_attach | stock_studio | chat' },
      { name: 'templateId', type: 'string', required: false, desc: 'Required when type=template.' },
      { name: 'model', type: 'string', required: false, desc: 'Public bang/... model ID when type=thumbnail.' },
      { name: 'resolution', type: 'string', required: false, desc: '1K | 2K | 4K (thumbnail) or 1080p | 4K_VIDEO (director).' }
    ],
    sampleBody: {
      type: 'template',
      templateId: 'world-mysteries'
    },
    responseExample: {
      success: true,
      type: 'template',
      creditCost: 65,
      promoMultiplier: 1,
      balance: 90,
      sufficient: true,
      tierUnlocked: false,
      requiredPlan: 'starter',
      templateId: 'world-mysteries',
      resolution: '1080p'
    }
  },
  {
    slug: 'chat-completions',
    category: 'catalog-media',
    group: 'Catalog & Utilities',
    title: 'Bang AI 4.5 Chat Completions',
    summary: 'Run completions across Bang AI 4.5 models (bang-ai-auto, bang-ai-ultra, bang-ai-thinking, bang-ai-search, bang-ai-vision, bang-ai-coder).',
    method: 'POST',
    endpoint: '/chat/completions',
    scope: 'chat',
    tier: 'Studio Agency',
    params: [
      { name: 'message', type: 'string', required: true, desc: 'User prompt or pass OpenAI-style messages array.' },
      { name: 'model', type: 'string', required: false, desc: 'bang-ai-auto | bang-ai-ultra | bang-ai-thinking | bang-ai-search | bang-ai-flash | bang-ai-coder' }
    ],
    sampleBody: {
      model: 'bang-ai-auto',
      message: 'Give me 3 viral 5-word hooks for a video about deep ocean Bioluminescence.'
    },
    responseExample: {
      success: true,
      reply: '1. Light Born in Total Darkness\n2. Why Deep Creatures Glow Neon\n3. Nature’s Hidden Ocean Neon Sign',
      model: 'bang-ai-auto'
    }
  },

  // ── 5. JOBS, ERRORS & WEBHOOKS ────────────────────────────────────────────
  {
    slug: 'jobs-list',
    category: 'webhooks-jobs',
    group: 'Jobs & Monitoring',
    title: 'List Recent API Jobs',
    summary: 'List recent jobs dispatched via API keys filterable by ?status=COMPLETED|PROCESSING|FAILED, ?type=template|thumbnail|video_director|stock_studio, and ?limit=.',
    method: 'GET',
    endpoint: '/jobs?limit=10',
    scope: 'read',
    tier: 'Free Sandbox+',
    responseExample: {
      success: true,
      total: 2,
      jobs: [
        { jobId: 'job_8b91...', type: 'template', status: 'COMPLETED', videoUrl: 'https://cdn.bangai.app/...mp4', creditCost: 65, refunded: false }
      ]
    }
  },
  {
    slug: 'jobs-poll',
    category: 'webhooks-jobs',
    group: 'Jobs & Monitoring',
    title: 'Poll Job Completion & Auto-Failover',
    summary: 'Unified status check for any jobId. For thumbnail tasks, automatically performs transparent backup vision failover if the initial worker drops.',
    method: 'GET',
    endpoint: '/jobs/:jobId',
    scope: 'jobs',
    tier: 'Starter+',
    responseExample: {
      success: true,
      jobId: 'job_8b91c2a0f4d1e2a3',
      type: 'template',
      status: 'COMPLETED',
      title: 'The Secret Underwater Ruins',
      videoUrl: 'https://cdn.bangai.app/renders/8b91.mp4',
      youtubeUrl: 'https://youtube.com/shorts/xyz123',
      refunded: false,
      creditCost: 65
    }
  },
  {
    slug: 'jobs-cancel',
    category: 'webhooks-jobs',
    group: 'Jobs & Monitoring',
    title: 'Cancel Active Job',
    summary: 'Cancels an active queued job (including Stage-1 AI Director storyboards with automatic partial refund).',
    method: 'DELETE',
    endpoint: '/jobs/:jobId',
    scope: 'jobs',
    tier: 'Starter+',
    responseExample: {
      success: true,
      jobId: 'job_dir_991a0b2c3d4e',
      status: 'CANCELLED',
      refunded: true,
      refundAmount: 70
    }
  },
  {
    slug: 'webhooks-hmac',
    category: 'webhooks-jobs',
    group: 'Webhooks & Events',
    title: 'HMAC-SHA256 Webhooks, Logs & Test Ping',
    badge: 'Studio Agency',
    summary: 'Receive push notifications when jobs finish or await approval, inspect live delivery latency logs, and verify cryptographic signatures.',
    callout: 'Verify every webhook using X-BangAI-Timestamp and X-BangAI-Signature (sha256=<hex>) computed over "${timestamp}.${rawJsonBody}".',
    method: 'GET',
    endpoint: '/webhooks/logs',
    scope: 'read',
    tier: 'Free Read Logs / Agency Live Push',
    responseExample: {
      success: true,
      webhooksEnabled: true,
      webhookUrl: 'https://api.yourapp.com/webhooks/bangai',
      webhookEvents: ['job.completed', 'job.failed'],
      logs: [
        { id: 'del_1', event: 'bangai.webhook.test', statusCode: 200, ok: true, latencyMs: 142, testMode: true }
      ]
    },
    guideBlocks: [
      {
        id: 'verify',
        title: 'Signature Verification (Node.js & Python)',
        paragraphs: [
          'Every webhook delivers X-BangAI-Event, X-BangAI-Timestamp (Unix seconds), and X-BangAI-Signature (sha256=...). Reject timestamps older than 5 minutes to prevent replay attacks.'
        ],
        codeSnippet: `// Node.js signature check\nimport crypto from 'node:crypto';\n\nconst expected = 'sha256=' + crypto\n  .createHmac('sha256', process.env.BANGAI_WEBHOOK_SECRET)\n  .update(\`\${req.headers['x-bangai-timestamp']}.\${rawBody}\`)\n  .digest('hex');\n\nconst valid = crypto.timingSafeEqual(\n  Buffer.from(expected),\n  Buffer.from(req.headers['x-bangai-signature'] || '')\n);`
      }
    ]
  },
  {
    slug: 'error-codes',
    category: 'webhooks-jobs',
    group: 'Errors & Reliability',
    title: 'Error Codes & Retry Contract',
    summary: 'Normalized JSON error structure with machine-readable code, retryable boolean, and requestId across all endpoints.',
    method: 'GET',
    endpoint: '/health',
    scope: 'Public',
    tier: 'All',
    guideBlocks: [
      {
        id: 'matrix',
        title: 'Standard HTTP Error Reference',
        table: {
          headers: ['HTTP', 'Error Code', 'Retryable', 'Meaning & Resolution'],
          rows: [
            ['400', 'UNSUPPORTED_MODEL_RESOLUTION', 'No', 'Requested resolution (e.g. 4K) is not in that model’s supportedResolutions array. Zero credits deducted.'],
            ['401', 'UNAUTHORIZED / INVALID_API_KEY', 'No', 'Missing, expired, or revoked bg_live_ key.'],
            ['402', 'INSUFFICIENT_CREDITS', 'No', 'Account credit balance is below required creditCost. Check GET /me or POST /credits/estimate.'],
            ['403', 'API_SCOPE_FORBIDDEN', 'No', 'Current plan tier or API key scopes do not unlock this endpoint.'],
            ['429', 'RATE_LIMIT_EXCEEDED', 'Yes', 'Per-minute RPM bucket reached. Wait Retry-After seconds before retrying.'],
            ['502', 'ENGINE_DISPATCH_ERROR', 'Yes', 'Upstream render failed cleanly; reserved credits are automatically refunded.']
          ]
        }
      }
    ]
  },

  // ── 6. AI AGENTS & MCP ────────────────────────────────────────────────────
  {
    slug: 'mcp-overview',
    category: 'ai-agents-mcp',
    group: 'Model Context Protocol',
    title: 'Native Bang AI MCP Server',
    badge: 'MCP 2025-03-26',
    summary: 'Plug Bang AI directly into Claude Desktop, Cursor, Windsurf, Claude Code, and VS Code Copilot over Streamable HTTP JSON-RPC 2.0 at /mcp.',
    callout: 'Our Streamable HTTP MCP server exposes 20 strongly typed tools, 5 live documentation/catalog resources, and 3 workflow prompts under your normal bg_live_ API key.',
    method: 'POST',
    endpoint: '/mcp',
    scope: 'read (per-tool scopes enforced)',
    tier: 'Free Discovery / Paid Execution',
    sampleBody: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {}
    },
    responseExample: {
      jsonrpc: '2.0',
      id: 1,
      result: {
        tools: [
          { name: 'get_account_status', title: 'Get Bang AI Account & Credits' },
          { name: 'list_templates', title: 'List Autonomous Video Templates' },
          { name: 'estimate_credits', title: 'Estimate Bang Credit Cost' },
          { name: 'generate_template_short', title: 'Generate Autonomous 1080p Template Short' }
        ]
      }
    },
    guideBlocks: [
      {
        id: 'client-config',
        title: 'Claude Desktop / Cursor / Windsurf MCP Configuration',
        paragraphs: [
          'Paste the JSON below into claude_desktop_config.json, .cursor/mcp.json, or Windsurf mcp_config.json, replacing bg_live_YOUR_API_KEY_HERE with your key from #/api.'
        ],
        codeSnippet: `{\n  "mcpServers": {\n    "bang-ai": {\n      "type": "http",\n      "url": "https://bangai.netlify.app/mcp",\n      "headers": {\n        "Authorization": "Bearer bg_live_YOUR_API_KEY_HERE"\n      }\n    }\n  }\n}`
      }
    ]
  },
  {
    slug: 'mcp-tools-reference',
    category: 'ai-agents-mcp',
    group: 'Model Context Protocol',
    title: 'MCP Tools, Resources & Prompts Reference',
    summary: 'Complete capability matrix exposed by POST https://bangai.netlify.app/mcp.',
    method: 'GET',
    endpoint: '/mcp',
    scope: 'Public Metadata',
    tier: 'All',
    guideBlocks: [
      {
        id: 'tools-list',
        title: '20 Native MCP Tools',
        table: {
          headers: ['Tool Name', 'Required Scope', 'Purpose'],
          rows: [
            ['get_account_status', 'read', 'Check plan tier, credit buckets & RPM remaining.'],
            ['get_usage_summary', 'read', 'Monthly spend, refunds & transaction ledger.'],
            ['list_templates', 'read', 'Inspect all 7 autonomous 1080p templates.'],
            ['list_vision_models', 'read', 'Filter sanitized bang/... models & resolutions.'],
            ['list_voices', 'read', 'Browse studio voices by gender & accent.'],
            ['list_music_tracks', 'read', 'Search curated & royalty-free soundtracks.'],
            ['list_youtube_channels', 'read', 'List connected YouTube publishing channels.'],
            ['estimate_credits', 'read', 'Zero-cost pre-flight credit calculator.'],
            ['generate_template_short', 'templates', '1-click autonomous 1080p Short generation.'],
            ['create_director_video', 'video_director', 'Launch interactive 5-scene AI Director.'],
            ['approve_director_video', 'video_director', 'Approve, refine, or cancel Director checkpoints.'],
            ['generate_stock_short', 'stock_studio', 'Render Cloud Stock Studio Short.'],
            ['upload_youtube_video', 'templates', 'Upload video to connected YouTube channel.'],
            ['enhance_thumbnail_prompt', 'thumbnails', 'AI High-CTR prompt enhancer.'],
            ['generate_thumbnail', 'thumbnails', 'Render 1K/2K/4K Neural Thumbnail.'],
            ['attach_thumbnail_to_youtube', 'thumbnails', '1-click attach thumbnail to YouTube video.'],
            ['bang_ai_chat', 'chat', 'Run Bang AI 4.5 conversational completions.'],
            ['list_jobs / get_job_status / cancel_job', 'read / jobs', 'Monitor progress, failover & cancel jobs.']
          ]
        }
      }
    ]
  },
  {
    slug: 'llms-and-openapi',
    category: 'ai-agents-mcp',
    group: 'AI Agent Exports',
    title: '/llms.txt, OpenAPI 3.1 & Markdown Exports',
    badge: 'Agent Ready',
    summary: 'Give ChatGPT, Claude, Cursor, or custom coding agents full knowledge of Bang AI in one click.',
    method: 'GET',
    endpoint: '/llms.txt',
    scope: 'Public',
    tier: 'All',
    guideBlocks: [
      {
        id: 'urls',
        title: 'Machine-Readable Endpoints',
        table: {
          headers: ['Resource', 'URL', 'Best Used For'],
          rows: [
            ['LLMs.txt Index', 'https://bangai.netlify.app/llms.txt', 'Paste into ChatGPT, Claude Projects, Cursor @Docs, or Windsurf Context.'],
            ['OpenAPI 3.1 Spec', 'https://bangai.netlify.app/openapi.json', 'Import into Postman, Insomnia, Swagger, or auto-generate TypeScript/Python SDKs.'],
            ['Raw Markdown Reference', 'https://bangai.netlify.app/api/v1/docs.md', 'Lightweight plaintext docs for automated RAG ingestion.'],
            ['MCP Server', 'https://bangai.netlify.app/mcp', 'Direct Streamable HTTP tool execution from AI agents.']
          ]
        }
      }
    ]
  }
];

export function buildEndpointCodeSnippet({ language = 'curl', method = 'GET', path = '/me', body = null, apiBase = 'https://bangai.netlify.app/api/v1', apiKey = 'bg_live_YOUR_API_KEY_HERE' }) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = cleanPath === '/llms.txt' || cleanPath === '/openapi.json'
    ? `${apiBase.replace(/\/api\/v1$/, '')}${cleanPath}`
    : `${apiBase}${cleanPath}`;
  const hasBody = Boolean(body) && method !== 'GET' && method !== 'DELETE';
  const jsonPretty = hasBody ? JSON.stringify(body, null, 2) : '';

  if (language === 'python') {
    if (!hasBody) {
      return `import requests\n\nres = requests.request(\n    "${method}",\n    "${fullUrl}",\n    headers={"Authorization": "Bearer ${apiKey}"}\n)\nprint(res.status_code, res.json())`;
    }
    return `import requests\n\npayload = ${jsonPretty}\nres = requests.post(\n    "${fullUrl}",\n    json=payload,\n    headers={\n        "Authorization": "Bearer ${apiKey}",\n        "Content-Type": "application/json"\n    }\n)\nprint(res.status_code, res.json())`;
  }

  if (language === 'nodejs') {
    if (!hasBody) {
      return `const res = await fetch('${fullUrl}', {\n  method: '${method}',\n  headers: { 'Authorization': 'Bearer ${apiKey}' }\n});\nconst data = await res.json();\nconsole.log(data);`;
    }
    return `const res = await fetch('${fullUrl}', {\n  method: '${method}',\n  headers: {\n    'Authorization': 'Bearer ${apiKey}',\n    'Content-Type': 'application/json'\n  },\n  body: JSON.stringify(${jsonPretty})\n});\nconst data = await res.json();\nconsole.log(data);`;
  }

  if (language === 'go') {
    return `package main\n\nimport (\n  "bytes"\n  "fmt"\n  "net/http"\n  "io"\n)\n\nfunc main() {\n  ${hasBody ? `body := []byte(\`${jsonPretty}\`)\n  req, _ := http.NewRequest("${method}", "${fullUrl}", bytes.NewBuffer(body))` : `req, _ := http.NewRequest("${method}", "${fullUrl}", nil)`}\n  req.Header.Set("Authorization", "Bearer ${apiKey}")\n  req.Header.Set("Content-Type", "application/json")\n  resp, _ := (&http.Client{}).Do(req)\n  defer resp.Body.Close()\n  raw, _ := io.ReadAll(resp.Body)\n  fmt.Println(string(raw))\n}`;
  }

  if (language === 'php') {
    return `<?php\n$ch = curl_init("${fullUrl}");\ncurl_setopt_array($ch, [\n  CURLOPT_CUSTOMREQUEST => "${method}",\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => [\n    "Authorization: Bearer ${apiKey}",\n    "Content-Type: application/json"\n  ],${hasBody ? `\n  CURLOPT_POSTFIELDS => json_encode(${jsonPretty}),` : ''}\n]);\n$response = curl_exec($ch);\necho $response;`;
  }

  if (!hasBody) {
    return `curl -X ${method} "${fullUrl}" \\\n  -H "Authorization: Bearer ${apiKey}"`;
  }
  return `curl -X ${method} "${fullUrl}" \\\n  -H "Authorization: Bearer ${apiKey}" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonPretty}'`;
}

export function exportDocPageToMarkdown(page, origin = 'https://bangai.netlify.app') {
  if (!page) return '';
  const baseApi = `${origin.replace(/\/+$/, '')}/api/v1`;
  const lines = [
    `# ${page.title}`,
    '',
    page.summary,
    '',
    `- **Endpoint:** \`${page.method} ${baseApi}${page.endpoint}\``,
    `- **Required Scope:** \`${page.scope}\``,
    `- **Minimum Plan Tier:** ${page.tier}`,
    ''
  ];

  if (page.callout) {
    lines.push(`> ${page.callout}`, '');
  }

  if (Array.isArray(page.params) && page.params.length > 0) {
    lines.push('## Parameters', '', '| Name | Type | Required | Description |', '| :--- | :--- | :--- | :--- |');
    for (const p of page.params) {
      lines.push(`| \`${p.name}\` | \`${p.type}\` | ${p.required ? 'Yes' : 'No'} | ${p.desc} |`);
    }
    lines.push('');
  }

  if (Array.isArray(page.guideBlocks)) {
    for (const block of page.guideBlocks) {
      lines.push(`## ${block.title}`, '');
      if (Array.isArray(block.paragraphs)) {
        for (const para of block.paragraphs) lines.push(para, '');
      }
      if (block.table) {
        lines.push(`| ${block.table.headers.join(' | ')} |`);
        lines.push(`| ${block.table.headers.map(() => ':---').join(' | ')} |`);
        for (const row of block.table.rows) lines.push(`| ${row.join(' | ')} |`);
        lines.push('');
      }
      if (block.codeSnippet) {
        lines.push('```', block.codeSnippet, '```', '');
      }
    }
  }

  lines.push(
    '## Example Request',
    '',
    '```bash',
    buildEndpointCodeSnippet({ language: 'curl', method: page.method, path: page.endpoint, body: page.sampleBody, apiBase: baseApi }),
    '```',
    ''
  );

  if (page.responseExample) {
    lines.push('## Example Response', '', '```json', JSON.stringify(page.responseExample, null, 2), '```', '');
  }

  lines.push(`---\nFull AI Spec: ${origin.replace(/\/+$/, '')}/llms.txt | OpenAPI: ${origin.replace(/\/+$/, '')}/openapi.json`);
  return lines.join('\n');
}

export function buildAiAgentLaunchUrls(page, origin = 'https://bangai.netlify.app') {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const promptText = `Read the Bang AI API reference at ${cleanOrigin}/llms.txt (section: ${page?.title || 'Overview'}, endpoint: ${page?.method || 'GET'} ${cleanOrigin}/api/v1${page?.endpoint || '/me'}). Help me integrate this cleanly with error handling, credit checks, and polling.`;
  return {
    chatGptUrl: `https://chatgpt.com/?q=${encodeURIComponent(promptText)}`,
    claudeUrl: `https://claude.ai/new?q=${encodeURIComponent(promptText)}`,
    cursorPrompt: `Use the Bang AI API docs at ${cleanOrigin}/llms.txt and OpenAPI schema at ${cleanOrigin}/openapi.json (or connect MCP server at ${cleanOrigin}/mcp). Implement ${page?.title || 'the Bang AI workflow'} using Authorization: Bearer bg_live_... and verify X-RateLimit-Remaining and job completion cleanly.`
  };
}
