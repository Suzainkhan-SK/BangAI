// src/data/apiDocsCatalog.js
// Single source of truth powering:
// - Pre-rendered static HTML & Markdown files (/docs/<slug>, /docs/<slug>.md, /llms-full.txt)
// - Standalone commercial Docs Portal (/docs)
// - Self-Serve Developer Control Hub (#/api)

export const API_SCOPE_DEFS = [
  { id: 'read', label: 'read', tier: 'All Plans', desc: 'Read account credits, live models, templates, voices, music, connected channels, jobs, and cost estimates.' },
  { id: 'templates', label: 'templates', tier: 'Starter+', desc: 'Create 1-click autonomous 1080p Shorts and publish videos to YouTube.' },
  { id: 'jobs', label: 'jobs', tier: 'Starter+', desc: 'Check live rendering status, download final MP4/image assets, and cancel active jobs.' },
  { id: 'thumbnails', label: 'thumbnails', tier: 'Creator Pro+', desc: 'Generate 1K/2K/4K thumbnails, enhance prompts, and attach covers to YouTube videos.' },
  { id: 'video_director', label: 'video_director', tier: 'Creator Pro+', desc: 'Launch custom 5-scene AI Director videos and interactively refine or approve stages.' },
  { id: 'stock_studio', label: 'stock_studio', tier: 'Studio Agency', desc: 'Dispatch rapid Cloud Stock Studio Shorts via API.' },
  { id: 'chat', label: 'chat', tier: 'Studio Agency', desc: 'Run Bang AI 5.0 completions across flagship reasoning, Thinking Level, web search, vision, and coding models.' }
];

export const VISION_FAMILIES_GUIDE = [
  { name: 'Bang GPT Vision', slugHint: 'bang/gpt-image-*', strengths: 'Crisp title typography, human expression fidelity & 16:9 YouTube covers.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Nano Banana', slugHint: 'bang/nano-banana-*', strengths: 'Fast punchy color grading, high-CTR portraits & instant remix edits.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Seedream', slugHint: 'bang/seedream-*', strengths: 'Cinematic depth of field, photoreal lighting & poster composition.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Flux', slugHint: 'bang/flux-*', strengths: 'Architectural detail, sharp product renders & stylized editorial art.', resolutions: ['1K', '2K'] },
  { name: 'Bang Ideogram', slugHint: 'bang/ideogram-*', strengths: 'Clean multi-word graphic layouts and high-contrast poster lettering.', resolutions: ['1K', '2K'] },
  { name: 'Bang Qwen & Wan', slugHint: 'bang/qwen-* / bang/wan-*', strengths: 'Narrative illustration, dramatic fantasy staging & multi-subject scenes.', resolutions: ['1K', '2K', '4K'] },
  { name: 'Bang Recraft & Topaz', slugHint: 'bang/recraft-* / bang/topaz-*', strengths: 'Brand vector direction & ultra-crisp image enhancement.', resolutions: ['1K', '2K', '4K'] }
];

export const BEGINNER_RECIPES = [
  {
    id: 'daily-short-youtube',
    badge: 'Most Popular · 1 API Call',
    title: 'Automate Daily 1080p YouTube Shorts',
    subtitle: 'Send one topic and receive a voiced, subtitled vertical 1080p Short — optionally published straight to YouTube.',
    steps: ['Pick a template from GET /templates', 'Call POST /templates/generate', 'Poll /jobs/:jobId or receive webhook'],
    docSlug: 'templates-generate',
    method: 'POST',
    path: '/templates/generate',
    payload: {
      templateId: 'world-mysteries',
      topic: 'Why compasses spin inside the Devil Sea off Japan',
      autoUploadToYouTube: false,
      youtubePrivacy: 'public'
    }
  },
  {
    id: 'n8n-autopilot',
    badge: 'n8n Ready · Importable JSON',
    title: 'Build an n8n Faceless Channel Pipeline',
    subtitle: 'Connect Bang AI to n8n Schedule Trigger, Google Sheets, HTTP Request nodes, and webhooks in under 3 minutes.',
    steps: ['Add Bearer Header Auth in n8n', 'Import Daily Shorts or Thumbnail JSON', 'Trigger & publish automatically'],
    docSlug: 'n8n-integration',
    method: 'GET',
    path: '/templates',
    payload: null
  },
  {
    id: 'thumbnail-and-attach',
    badge: 'High CTR · Creator Pro+',
    title: 'Generate 4K Thumbnail & Attach to YouTube',
    subtitle: 'Turn a video title into a viral prompt, render across Bang AI Vision clusters, and bind straight onto your YouTube upload.',
    steps: ['Call POST /thumbnails/enhance-prompt', 'Call POST /thumbnails/generate', 'Call POST /thumbnails/attach'],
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
    id: 'ai-agent-mcp',
    badge: '1-Click OAuth · Claude, Gemini & ChatGPT',
    title: 'Connect AI Assistants via Native MCP',
    subtitle: 'Click Add to Claude.ai or paste https://bangai.netlify.app/mcp into Google Gemini & ChatGPT Connectors — no key copy-pasting required.',
    steps: ['Click Add to Claude.ai or add MCP URL', 'Approve OAuth access in 1 click', 'Ask your AI to create Shorts & workflows'],
    docSlug: 'mcp-overview',
    method: 'GET',
    path: '/me',
    payload: null
  }
];

export const DOC_GROUPS_ORDER = [
  'Start Here',
  'n8n & Automation',
  'AI Agents & MCP',
  'Video Pipelines',
  'Thumbnails & Vision',
  'Studio Catalog & Chat',
  'Jobs & Webhooks'
];

export const N8N_WORKFLOW_EXAMPLES = {
  dailyShortsJson: `{
  "name": "Bang AI - Daily Autonomous 1080p Shorts",
  "nodes": [
    {
      "parameters": { "rule": { "interval": [{ "field": "hours", "hoursInterval": 24 }] } },
      "id": "sched_1",
      "name": "Daily Trigger",
      "type": "n8n-nodes-base.scheduleTrigger",
      "typeVersion": 1.2,
      "position": [220, 300]
    },
    {
      "parameters": {
        "method": "POST",
        "url": "https://bangai.netlify.app/api/v1/templates/generate",
        "sendHeaders": true,
        "headerParameters": {
          "parameters": [
            { "name": "Authorization", "value": "Bearer bg_live_YOUR_API_KEY" },
            { "name": "Content-Type", "value": "application/json" }
          ]
        },
        "sendBody": true,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify({ templateId: 'world-mysteries', topic: 'Unsolved mystery of the Richat Structure', autoUploadToYouTube: true, youtubePrivacy: 'public' }) }}"
      },
      "id": "create_2",
      "name": "Bang AI Create Short",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [470, 300]
    },
    {
      "parameters": { "amount": 180, "unit": "seconds" },
      "id": "wait_3",
      "name": "Wait for Render",
      "type": "n8n-nodes-base.wait",
      "typeVersion": 1.1,
      "position": [710, 300]
    },
    {
      "parameters": {
        "method": "GET",
        "url": "=https://bangai.netlify.app/api/v1/jobs/{{ $json.jobId }}",
        "sendHeaders": true,
        "headerParameters": {
          "parameters": [{ "name": "Authorization", "value": "Bearer bg_live_YOUR_API_KEY" }]
        }
      },
      "id": "poll_4",
      "name": "Get Completed Video & YouTube Link",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [960, 300]
    }
  ],
  "connections": {
    "Daily Trigger": { "main": [[{ "node": "Bang AI Create Short", "type": "main", "index": 0 }]] },
    "Bang AI Create Short": { "main": [[{ "node": "Wait for Render", "type": "main", "index": 0 }]] },
    "Wait for Render": { "main": [[{ "node": "Get Completed Video & YouTube Link", "type": "main", "index": 0 }]] }
  }
}`,
  thumbnailPipelineJson: `{
  "name": "Bang AI - High-CTR Thumbnail + Attach to YouTube",
  "nodes": [
    {
      "parameters": { "httpMethod": "POST", "path": "bangai-thumbnail", "responseMode": "onReceived" },
      "id": "wh_1",
      "name": "Incoming Video Webhook",
      "type": "n8n-nodes-base.webhook",
      "typeVersion": 2,
      "position": [200, 300]
    },
    {
      "parameters": {
        "method": "POST",
        "url": "https://bangai.netlify.app/api/v1/thumbnails/enhance-prompt",
        "sendHeaders": true,
        "headerParameters": {
          "parameters": [
            { "name": "Authorization", "value": "Bearer bg_live_YOUR_API_KEY" },
            { "name": "Content-Type", "value": "application/json" }
          ]
        },
        "sendBody": true,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify({ prompt: $json.body.title, aspectRatio: '16:9' }) }}"
      },
      "id": "enh_2",
      "name": "Enhance Viral Prompt",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [440, 300]
    },
    {
      "parameters": {
        "method": "POST",
        "url": "https://bangai.netlify.app/api/v1/thumbnails/generate",
        "sendHeaders": true,
        "headerParameters": {
          "parameters": [
            { "name": "Authorization", "value": "Bearer bg_live_YOUR_API_KEY" },
            { "name": "Content-Type", "value": "application/json" }
          ]
        },
        "sendBody": true,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify({ model: 'bang/gpt-image-2.6-ext', resolution: '1K', aspectRatio: '16:9', prompt: $json.enhancedPrompt }) }}"
      },
      "id": "ren_3",
      "name": "Render Thumbnail",
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.2,
      "position": [690, 300]
    }
  ],
  "connections": {
    "Incoming Video Webhook": { "main": [[{ "node": "Enhance Viral Prompt", "type": "main", "index": 0 }]] },
    "Enhance Viral Prompt": { "main": [[{ "node": "Render Thumbnail", "type": "main", "index": 0 }]] }
  }
}`
};

export const DOC_PAGES = [
  // ── START HERE ─────────────────────────────────────────────────────────────
  {
    slug: 'getting-started',
    group: 'Start Here',
    title: 'Getting Started with Bang AI',
    badge: 'Start Here',
    summary: 'Everything creators, automation teams, and developers need to produce complete AI Shorts, interactive custom videos, 4K thumbnails, and automated YouTube publishing using one unified platform.',
    callout: 'Instead of chaining separate script writers, voice APIs, image generators, subtitle renderers, and uploaders together, Bang AI handles the entire production pipeline in one clean API call — protected by automatic credit refunds if any step fails.',
    sections: [
      { id: 'overview', label: 'What You Can Build' },
      { id: 'ways', label: '3 Ways to Connect' },
      { id: 'tiers', label: 'Plans & Rate Limits' },
      { id: 'safety', label: 'Reliability & Refunds' },
      { id: 'examples', label: 'First Request Example' }
    ],
    method: 'POST',
    endpoint: '/templates/generate',
    scope: 'templates',
    tier: 'Starter+',
    sampleBody: {
      templateId: 'world-mysteries',
      topic: 'Secret underwater ruins discovered off Okinawa',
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
        title: 'What You Can Build with Bang AI',
        paragraphs: [
          'Base URL: https://bangai.netlify.app/api/v1 — predictable JSON REST endpoints backed by signed webhooks, Idempotency-Key replay safety, and X-RateLimit-* headers.',
          'Every generation request returns an async jobId you can poll via GET /api/v1/jobs/:jobId or receive automatically via signed HMAC-SHA256 webhooks.'
        ],
        table: {
          headers: ['Product Capability', 'Endpoint / Tool', 'What It Delivers'],
          rows: [
            ['Autonomous 1080p Shorts', 'POST /templates/generate', 'Script, 23,800+ Azure & Studio voices, 18+ curated & custom kinetic subtitle styles (incl. zack-d-clean & kannada-survival-pop, 13 fonts incl. Hindi Devanagari & Noto Sans Kannada, 10 positions incl. Shorts-safe lower-middle), BYOM/CC0 music, Shorts Remix Ready & optional YouTube upload in 1 call.'],
            ['Interactive AI Video Director', 'POST /videos/generate + /approve', 'Multi-stage storyboard & scene review with voice/style/music customization and revision loops.'],
            ['Custom Soundtrack & Media', 'POST /music/upload + GET /music', 'Upload custom MP3/WAV/M4A/OGG BYOM tracks, browse commercial-safe Openverse CC0 audio, or search Admin Vault soundtracks.'],
            ['High-CTR Neural Thumbnails', 'POST /thumbnails/generate + /attach', '590+ Bang AI Vision models (1K/2K/4K, T2I & I2I) + 1-click attach directly to YouTube videos.'],
            ['Cloud Stock Studio', 'POST /stock-studio/generate', 'Fast narrated stock-footage Shorts for high-frequency educational & news channels.'],
            ['YouTube Channel Publishing', 'POST /videos/upload + GET /channels', 'Publish rendered videos straight into user-connected YouTube channels safely.']
          ]
        }
      },
      {
        id: 'ways',
        title: '3 Ways to Use Bang AI',
        table: {
          headers: ['Workflow Style', 'Recommended Entry Point', 'Best For'],
          rows: [
            ['AI Assistants (No Code)', 'MCP URL https://bangai.netlify.app/mcp (1-click OAuth)', 'Claude.ai, Google Gemini, ChatGPT Connectors, Cursor, Windsurf & Claude Code.'],
            ['n8n / Make / Automations', 'HTTP Request + Bearer bg_live_... Key', 'Automated YouTube channels, Google Sheets topic pipelines, content agencies.'],
            ['Custom Apps & Backends', 'REST API v1 + OpenAPI 3.1 SDKs', 'SaaS products, mobile apps, creator tools, batch rendering pipelines.']
          ]
        }
      },
      {
        id: 'tiers',
        title: 'Plans, RPM & Capabilities',
        table: {
          headers: ['Plan', 'Rate Limit', 'API Keys', 'Included Capabilities'],
          rows: [
            ['Free Sandbox', '15 RPM', '1 Key', 'Browse templates, Vision models, voices, music, connected channels, credit estimates, usage & read-only MCP.'],
            ['Starter', '15 RPM', '1 Key', 'Everything in Free + Autonomous 1080p Templates, direct YouTube uploads, media uploads & job polling.'],
            ['Creator Pro', '40 RPM', '2 Keys', 'Everything in Starter + 1K/2K/4K Neural Thumbnails, AI Prompt Architect, YouTube Thumbnail Attach & AI Video Director.'],
            ['Studio Agency', '100 RPM', '5 Keys', 'Full platform including Cloud Stock Studio, Bang AI 5.0 Chat Completions (Thinking Levels + Persistent Memory) & live HMAC-SHA256 webhooks.']
          ]
        }
      },
      {
        id: 'safety',
        title: 'Built-In Resolution Safety & Credit Refunds',
        paragraphs: [
          'Strict Resolution Guard: Requesting an unsupported resolution for a model fails immediately with HTTP 400 UNSUPPORTED_MODEL_RESOLUTION before deducting a single credit.',
          'Automatic Failover & Auto-Refunds: Async thumbnail jobs automatically fail over across backup Bang AI vision clusters if a worker stalls. Any unrecoverable render failure or Stage-1 Director cancellation refunds credits automatically to your account ledger.'
        ]
      }
    ]
  },
  {
    slug: 'authentication-scopes',
    group: 'Start Here',
    title: 'Authentication, Scopes & Keys',
    summary: 'Authenticate cleanly with OAuth 2.1 (for AI connectors) or secret bg_live_ API keys (for n8n, backends, and scripts), complete with scoped permissions and Idempotency-Key safety.',
    callout: 'Use OAuth 2.1 when connecting Claude.ai, Google Gemini, or ChatGPT Connectors so users authorize in one click. Use scoped bg_live_ API keys for server code, cron jobs, and n8n HTTP Request nodes.',
    method: 'GET',
    endpoint: '/me',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      account: { id: 'usr_123', email: 'creator@example.com', planId: 'pro', planName: 'Creator Pro' },
      credits: { subscriptionCredits: 1200, topupCredits: 250, totalCredits: 1450 },
      api: { enabled: true, allowedScopes: ['read', 'templates', 'thumbnails', 'video_director', 'jobs'], rpmLimit: 40, remainingRpmThisMinute: 39 }
    },
    guideBlocks: [
      {
        id: 'headers',
        title: 'Supported Authentication Methods',
        table: {
          headers: ['Method', 'Format', 'Where Used'],
          rows: [
            ['Bearer API Key', 'Authorization: Bearer bg_live_...', 'cURL, Node.js, Python, Go, PHP, n8n HTTP Request nodes'],
            ['Header API Key', 'X-API-Key: bg_live_...', 'No-code platforms & webhook proxies'],
            ['OAuth 2.1 + PKCE', '1-click consent at /oauth/authorize -> Bearer bgm_at_...', 'Claude.ai, Google Gemini Custom MCP, ChatGPT Connectors'],
            ['MCP Query Token', 'https://bangai.netlify.app/mcp?apiKey=bg_live_...', 'URL-only MCP tools that do not support custom headers or OAuth']
          ]
        }
      },
      {
        id: 'idempotency',
        title: 'Idempotency & Rate-Limit Headers',
        paragraphs: [
          'Include Idempotency-Key: <unique-id> on any generation POST request so network retries within 24 hours safely return the existing jobId instead of charging twice.',
          'All responses include X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, and X-Request-Id headers.'
        ]
      }
    ]
  },
  {
    slug: 'credits-estimate',
    group: 'Start Here',
    title: 'Pre-Flight Credit Estimator',
    badge: 'Zero Cost',
    summary: 'Calculate the exact credit cost of any video, thumbnail, Stock Studio run, or YouTube attach action and check wallet sufficiency before queuing a render.',
    method: 'POST',
    endpoint: '/credits/estimate',
    scope: 'read',
    tier: 'All Plans',
    params: [
      { name: 'type', type: 'string', required: true, desc: 'template | video_director | thumbnail | thumbnail_attach | stock_studio | chat' },
      { name: 'templateId', type: 'string', required: false, desc: 'Template slug when type is template.' },
      { name: 'model', type: 'string', required: false, desc: 'Bang AI Vision model ID (e.g. bang/nano-banana-2) when type is thumbnail.' },
      { name: 'resolution', type: 'string', required: false, desc: '1K | 2K | 4K (thumbnail) or 1080p | 4K_VIDEO (video_director).' },
      { name: 'paidVoice', type: 'boolean', required: false, desc: 'Applies studio pro voice pricing when estimating stock_studio.' }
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
      balance: 350,
      sufficient: true,
      tierUnlocked: true,
      templateId: 'world-mysteries',
      resolution: '1080p'
    }
  },

  // ── n8n & AUTOMATION ───────────────────────────────────────────────────────
  {
    slug: 'n8n-integration',
    group: 'n8n & Automation',
    title: 'n8n Integration & Importable Workflows',
    badge: 'n8n Ready',
    summary: 'Connect Bang AI to n8n in under 2 minutes with native HTTP Request credentials, webhook callbacks, polling loops, and copy-paste workflow JSON blueprints.',
    callout: 'Bang AI is engineered for n8n workflows: predictable flat fields, X-API-Key & Bearer auth, Webhook Triggers on job.completed, and even a built-in MCP tool (build_n8n_workflow) that writes custom n8n JSONs for you.',
    sections: [
      { id: 'overview', label: 'Quick Credential Setup' },
      { id: 'n8n-blueprints', label: 'Ready-to-Import Workflows' },
      { id: 'endpoint', label: 'Template Endpoint Spec' },
      { id: 'examples', label: 'HTTP Node Request' },
      { id: 'try', label: 'Try It Live' }
    ],
    method: 'POST',
    endpoint: '/templates/generate',
    scope: 'templates',
    tier: 'Starter+',
    sampleBody: {
      templateId: 'world-mysteries',
      topic: 'How ancient engineers aligned Göbekli Tepe with the stars',
      autoUploadToYouTube: true,
      youtubePrivacy: 'public'
    },
    responseExample: {
      success: true,
      jobId: 'job_n8n_4f7e2a1b9c8d',
      threadId: 'tpl_1764892100_abc123',
      templateId: 'world-mysteries',
      status: 'PROCESSING',
      autoUploadToYouTube: true,
      creditCost: 65,
      statusEndpoint: '/api/v1/jobs/job_n8n_4f7e2a1b9c8d'
    },
    guideBlocks: [
      {
        id: 'overview',
        title: '1. Configure Bang AI Credentials in n8n (30 Seconds)',
        paragraphs: [
          'Open any n8n HTTP Request node and set Authentication -> Generic Credential Type -> Header Auth.',
          'Set Header Name = Authorization and Header Value = Bearer bg_live_YOUR_API_KEY (or use X-API-Key with just your key). Save it once and reuse it across every Bang AI node in your n8n instance.',
          'Tip: Instead of polling, Studio Agency users can drop a Webhook Trigger node in n8n and paste its URL into Bang AI (#/api -> Webhooks) to wake n8n the millisecond your video or thumbnail finishes!'
        ]
      },
      {
        id: 'n8n-blueprints',
        title: '2. Blueprint A — Daily Autonomous 1080p YouTube Shorts (Copy & Import)',
        paragraphs: [
          'In n8n click Workflows -> Import from Clipboard / JSON and paste this workflow. Replace bg_live_YOUR_API_KEY with your secret key.'
        ],
        codeSnippet: N8N_WORKFLOW_EXAMPLES.dailyShortsJson
      },
      {
        id: 'n8n-thumb',
        title: '3. Blueprint B — AI Prompt Enhance + Viral Thumbnail Generator',
        paragraphs: [
          'Turns any incoming video title into an enhanced high-CTR prompt and renders a thumbnail automatically.'
        ],
        codeSnippet: N8N_WORKFLOW_EXAMPLES.thumbnailPipelineJson
      }
    ]
  },

  // ── AI AGENTS & MCP ────────────────────────────────────────────────────────
  {
    slug: 'mcp-overview',
    group: 'AI Agents & MCP',
    title: 'Connect Claude, Gemini & ChatGPT (MCP)',
    badge: 'OAuth 2.1 + API Key',
    summary: 'Give Claude.ai, Google Gemini, ChatGPT, Cursor, Windsurf, or Claude Code direct control over Bang AI — generate Shorts, thumbnails, YouTube uploads, n8n workflows, and save your creative preferences.',
    callout: 'Bang AI supports BOTH 1-click OAuth 2.1 with Dynamic Client Registration (recommended for Claude.ai, Gemini & ChatGPT Connectors) AND Bearer / URL API keys (ideal for Cursor, Windsurf, and scripts).',
    sections: [
      { id: 'overview', label: 'How 1-Click OAuth Works' },
      { id: 'clients', label: 'Connect Your AI Client' },
      { id: 'teach', label: 'Teach AI How You Build' },
      { id: 'examples', label: 'MCP JSON-RPC Example' }
    ],
    method: 'POST',
    endpoint: '/mcp',
    scope: 'OAuth 2.1 or Bearer Key',
    tier: 'All Plans (Discovery Free)',
    sampleBody: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'get_platform_guide', arguments: {} }
    },
    responseExample: {
      jsonrpc: '2.0',
      id: 1,
      result: {
        isError: false,
        structuredContent: {
          success: true,
          platform: { platformName: 'Bang AI', mcpEndpointUrl: 'https://bangai.netlify.app/mcp' },
          savedCreatorPreferences: {}
        }
      }
    },
    guideBlocks: [
      {
        id: 'overview',
        title: 'Zero-Setup OAuth 2.1 + API Key Flexibility',
        paragraphs: [
          'MCP Server URL: https://bangai.netlify.app/mcp',
          'For Claude.ai, Google Gemini Custom Connectors, and ChatGPT Connectors: simply click "Add to Claude.ai" (or paste https://bangai.netlify.app/mcp in your AI Connector settings). Bang AI automatically negotiates OAuth 2.1 + PKCE and shows you a clean 1-click approval screen.',
          'For Cursor, Windsurf, Claude Code, or API-key workflows: supply Authorization: Bearer bg_live_YOUR_API_KEY (or paste https://bangai.netlify.app/mcp?apiKey=bg_live_YOUR_API_KEY if your client does not accept custom headers).'
        ]
      },
      {
        id: 'teach',
        title: 'Teach Your AI Agent How You Build (Persistent Preferences)',
        paragraphs: [
          'Once connected, tell your AI assistant your channel niche, preferred language, narrator voice, aspect ratio, thumbnail resolution, or default YouTube channel. It saves them via save_creator_preferences so every connected AI client automatically creates content tailored to your channel!'
        ]
      }
    ]
  },
  {
    slug: 'mcp-tools-reference',
    group: 'AI Agents & MCP',
    title: 'MCP Tools, Resources & Prompts',
    summary: 'Complete inventory of Bang AI platform intelligence, n8n builder, creator preference, and production tools exposed via /mcp.',
    method: 'GET',
    endpoint: '/mcp?discover=1',
    scope: 'Public Metadata',
    tier: 'All Plans',
    guideBlocks: [
      {
        id: 'tools-list',
        title: 'All Native Bang AI MCP Tools (35 Tools · No Artificial MCP Limits)',
        paragraphs: [
          'Every Bang AI MCP connection (Claude.ai, Google Gemini, ChatGPT, Cursor, Windsurf, Claude Code) has full access to all generated Web Studio videos, Director storyboards, 4K thumbnails, YouTube uploads, persistent Chat Memory, and Autopilot schedules — governed strictly by your subscription tier entitlements and Bang Credits.'
        ],
        table: {
          headers: ['Tool Name', 'Policy', 'What It Does'],
          rows: [
            ['get_platform_guide', 'Full Access', 'Teaches the AI everything about Bang AI + returns account credits, plan & saved preferences.'],
            ['get_latest_assets', 'Full Access', 'Fast 1-call snapshot of your latest Web/API Short (with scenes), thumbnail, schedules & channels.'],
            ['search_bang_ai_docs', 'Full Access', 'Searches guides, endpoints, n8n patterns & templates inside MCP.'],
            ['get_creator_preferences / save_creator_preferences', 'Full Access', 'Reads and persists your niche, voice, subtitle style, music track, Remix Ready uploadMode, resolution & channel defaults.'],
            ['get_chat_memory / manage_chat_memory', 'Full Access', 'Reads, updates custom instructions, adds/edits/deletes persistent memory facts, and manages cross-session conversation recaps.'],
            ['build_n8n_workflow', 'Full Access', 'Generates ready-to-import n8n Workflow JSONs tailored to your goal.'],
            ['get_account_status / get_usage_summary', 'Full Access', 'Checks credits, subscription entitlements & recent ledger activity.'],
            ['list_templates / list_vision_models / list_voices / list_music_tracks / list_subtitle_presets / list_youtube_channels', 'Full Access', 'Explores live catalogs, 590+ vision models, 23,800+ tiered voices, BYOM/Openverse music, 18+ verified kinetic subtitle presets (incl. zack-d-clean & kannada-survival-pop, 12 animations, 13 fonts incl. Hindi Devanagari & Noto Sans Kannada, 10 positions incl. lower-middle) & channels.'],
            ['preview_voice / preview_subtitle', 'Full Access / Plan + Credits', 'Auditions any voice ID with synthesized speech AND renders live 1080x1920 MP4 kinetic subtitle preview clips.'],
            ['upload_custom_music', 'Plan + Credits', 'Uploads your custom MP3/WAV/M4A/OGG soundtrack track (BYOM) for Director & Template Shorts.'],
            ['list_uploaded_youtube_videos / list_autopilot_schedules', 'Full Access', 'Lists YouTube videos ready for thumbnail attachment & inspects active Autopilot schedules.'],
            ['estimate_credits', 'Full Access', 'Calculates exact credit cost before running a generation.'],
            ['generate_template_short', 'Plan + Credits', 'Creates a full 1080p vertical Short with optional YouTube auto-publish.'],
            ['create_director_video / approve_director_video', 'Plan + Credits', 'Launches & interactively approves or refines 5-scene custom AI videos.'],
            ['generate_stock_short', 'Plan + Credits', 'Generates rapid Cloud Stock Studio Shorts.'],
            ['enhance_thumbnail_prompt / craft_thumbnail_from_video / generate_thumbnail / attach_thumbnail_to_youtube', 'Plan + Credits', 'Context-aware AI Prompt Architect, video-to-thumbnail synthesis, 1K–4K rendering & YouTube cover attachment.'],
            ['upload_youtube_video', 'Plan + Credits', 'Uploads rendered MP4 videos to connected YouTube channels.'],
            ['bang_ai_chat', 'Plan + Credits', 'Runs Bang AI 5.0 completions with selectable Thinking Levels, live web search, and session memory continuity.'],
            ['list_jobs / get_job_status / cancel_job', 'Full Access', 'Lists & inspects ALL Web Studio + API/MCP videos, scenes, thumbnails & cancellations.']
          ]
        }
      }
    ]
  },
  {
    slug: 'llms-and-openapi',
    group: 'AI Agents & MCP',
    title: 'Plaintext Docs (.md), /llms.txt & OpenAPI 3.1',
    summary: 'Every documentation page is published as clean Markdown and pre-rendered HTML so ChatGPT, Claude, Gemini, Perplexity, Cursor, and cURL can read every guide natively.',
    method: 'GET',
    endpoint: '/llms.txt',
    scope: 'Public',
    tier: 'All Plans',
    guideBlocks: [
      {
        id: 'urls',
        title: 'AI-Readable & Machine Spec URLs',
        table: {
          headers: ['Format / File', 'Direct URL', 'Best Used For'],
          rows: [
            ['Per-Page Markdown', 'https://bangai.netlify.app/docs/<slug>.md', 'Direct sharing with ChatGPT, Claude, Cursor or custom RAG pipelines.'],
            ['Full LLM Corpus', 'https://bangai.netlify.app/llms-full.txt', 'Complete Bang AI API & n8n reference in one plaintext file.'],
            ['LLMs.txt Index', 'https://bangai.netlify.app/llms.txt', 'Standard AI crawler & agent entry index.'],
            ['OpenAPI 3.1 Schema', 'https://bangai.netlify.app/openapi.json', 'Postman, Insomnia, Swagger & typed SDK generation.'],
            ['OAuth 2.1 Discovery', 'https://bangai.netlify.app/.well-known/oauth-protected-resource', 'Automatic MCP 2025-03-26 authentication discovery.']
          ]
        }
      }
    ]
  },

  // ── VIDEO PIPELINES ────────────────────────────────────────────────────────
  {
    slug: 'templates-list',
    group: 'Video Pipelines',
    title: 'List Video Templates',
    summary: 'Retrieve all 12 autonomous 1080p video templates with categories, scene counts, languages, credit prices, and account unlock status.',
    method: 'GET',
    endpoint: '/templates',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      total: 12,
      templates: [
        { id: 'world-mysteries', label: 'World Mysteries & Paranormal', category: 'Mystery & Documentary', scenes: 5, durationSeconds: 75, aspectRatio: '9:16', resolution: '1080p', language: 'English', credits: 65, unlocked: true },
        { id: 'islamic-stories-60s-cinema', label: 'Islamic Stories 60s — Film-Grade Cinema', category: 'Film-Grade Cinema Stories', scenes: 4, durationSeconds: 60, aspectRatio: '9:16', resolution: '1080p', language: 'Hindi', credits: 65, unlocked: true },
        { id: 'what-actually-happens', label: 'What Actually Happens [3D Simulation]', category: 'Science & 3D Simulation', scenes: 4, durationSeconds: 45, aspectRatio: '9:16', resolution: '1080p', language: 'English', credits: 50, unlocked: true },
        { id: 'could-you-survive', label: 'Could You Survive? [3D Tactical Survival]', category: 'Survival & 3D Simulation', scenes: 4, durationSeconds: 45, aspectRatio: '9:16', resolution: '1080p', language: 'English', credits: 50, unlocked: true },
        { id: 'kannada-survival-science', label: 'Kannada Survival & Science [3D Simulation]', category: 'Survival & Science (Kannada)', scenes: 4, durationSeconds: 45, aspectRatio: '9:16', resolution: '1080p', language: 'Kannada', credits: 50, unlocked: true },
        { id: 'kannada-epic-mythology', label: 'Kannada Epic Mythology & Puranas [3D Cinematic]', category: 'Mythology & Puranas (Kannada)', scenes: 4, durationSeconds: 45, aspectRatio: '9:16', resolution: '1080p', language: 'Kannada', credits: 50, unlocked: true },
        { id: '3am-horror', label: '3-AM Horror', category: 'Horror & Supernatural', scenes: 5, durationSeconds: 75, aspectRatio: '9:16', resolution: '1080p', language: 'Hinglish', credits: 65, unlocked: true }
      ]
    }
  },
  {
    slug: 'templates-generate',
    group: 'Video Pipelines',
    title: 'Create 1-Click Autonomous Short',
    badge: 'Flagship',
    summary: 'Generate a complete broadcast-ready 1080p vertical Short from one prompt or topic — complete with script, voiceover, scene renders, captions, BGM, and optional YouTube upload.',
    method: 'POST',
    endpoint: '/templates/generate',
    scope: 'templates',
    tier: 'Starter+',
    params: [
      { name: 'templateId', type: 'string', required: true, desc: 'Template slug from GET /templates (e.g. world-mysteries, islamic-stories-60s-cinema, what-actually-happens, could-you-survive, kannada-survival-science, kannada-epic-mythology, last-24-hours, 3am-horror, time-travel-influencer, family-micro-drama, islamic-stories-hindi, islamic-stories-60s).' },
      { name: 'storyMode', type: 'string', required: false, desc: 'Mode selector (e.g. "random" or "custom" for what-actually-happens, could-you-survive, kannada-survival-science, and kannada-epic-mythology; no series mode on 3D sims).' },
      { name: 'topic', type: 'string', required: false, desc: 'Topic or story premise (required in custom mode; optional when storyMode is "random" on random-library templates).' },
      { name: 'voiceId', type: 'string', required: false, desc: 'Optional Azure Neural (e.g. hi-IN-MadhurNeural) or Studio voice ID from GET /voices.' },
      { name: 'voiceModel', type: 'string', required: false, desc: 'Voice synthesis engine: elevenlabs-v4 (default, Expressive Audio Tags), elevenlabs-v3, elevenlabs-flash-v2-5, elevenlabs-v2, or azure.' },
      { name: 'enableAudioTags', type: 'boolean', required: false, desc: 'Enable inline Expressive Audio Tags ([whispering], [tense], [excited]) in narration (default true; always stripped cleanly from subtitles).' },
      { name: 'subtitleStyle', type: 'string', required: false, desc: 'Optional kinetic subtitle preset (e.g. mrbeast-viral, zack-d-clean, ali-abdaal, hindi-story-bold) from GET /subtitles/presets.' },
      { name: 'subtitleSettings', type: 'object', required: false, desc: 'Optional custom kinetic subtitle config (supports position: "lower-middle" for Zack D. Films Shorts Safe Zone, fontFamily, colors, wordSpacing).' },
      { name: 'musicId', type: 'string', required: false, desc: 'Track ID from GET /music or "none" for YouTube Shorts Remix Ready mode.' },
      { name: 'musicTrackUrl', type: 'string', required: false, desc: 'Optional custom BYOM or HTTPS MP3 URL from POST /music/upload.' },
      { name: 'uploadMode', type: 'string', required: false, desc: '"standard" (default) or "remix_ready" (zero background music so you can add viral sound in YouTube Shorts).' },
      { name: 'autoUploadToYouTube', type: 'boolean', required: false, desc: 'Automatically upload final 1080p video to a connected YouTube channel.' },
      { name: 'selectedChannelId', type: 'string', required: false, desc: 'Optional channelId from GET /channels (defaults to your primary connected channel).' },
      { name: 'youtubePrivacy', type: 'string', required: false, desc: 'public, unlisted, or private (default public).' },
      { name: 'webhookUrl', type: 'string', required: false, desc: 'Optional HTTPS callback URL when complete (Studio Agency).' }
    ],
    sampleBody: {
      templateId: 'world-mysteries',
      topic: 'What happened to the Flannan Isles lighthouse keepers in 1900',
      voiceModel: 'elevenlabs-v4',
      enableAudioTags: true,
      autoUploadToYouTube: false,
      youtubePrivacy: 'public'
    },
    responseExample: {
      success: true,
      jobId: 'job_4f7e2a1b9c8d0e11',
      threadId: 'tpl_1764892100_abc123',
      templateId: 'world-mysteries',
      status: 'PROCESSING',
      creditCost: 65,
      statusEndpoint: '/api/v1/jobs/job_4f7e2a1b9c8d0e11'
    }
  },
  {
    slug: 'videos-generate',
    group: 'Video Pipelines',
    title: 'Interactive AI Video Director',
    summary: 'Launch a custom multi-scene video pipeline with control over voice actor, visual aesthetic, subtitles, background music, 9:16/16:9/1:1 framing, and optional autoApprove.',
    method: 'POST',
    endpoint: '/videos/generate',
    scope: 'video_director',
    tier: 'Creator Pro+',
    params: [
      { name: 'prompt', type: 'string', required: true, desc: 'Story brief or concept.' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '9:16 (Vertical), 16:9 (Landscape), or 1:1 (Square).' },
      { name: 'resolution', type: 'string', required: false, desc: '1080p or 4K.' },
      { name: 'voiceId', type: 'string', required: false, desc: 'Azure Neural or Studio voice ID from GET /voices.' },
      { name: 'voiceModel', type: 'string', required: false, desc: 'Studio voice model: elevenlabs-v4 (default, Audio Tags), elevenlabs-v3, elevenlabs-flash-v2-5, elevenlabs-v2, or azure.' },
      { name: 'enableAudioTags', type: 'boolean', required: false, desc: 'Preserve expressive inline [audio tags] in TTS synthesis while stripping them from subtitles (default true).' },
      { name: 'visualStyle', type: 'string', required: false, desc: 'Visual aesthetic e.g. cinematic, anime, noir.' },
      { name: 'subtitleStyle', type: 'string', required: false, desc: 'Kinetic subtitle preset slug from GET /subtitles/presets (e.g. mrbeast-viral, zack-d-clean).' },
      { name: 'subtitleSettings', type: 'object', required: false, desc: 'Custom kinetic subtitle settings object (12 animations, activeWord pill, box opacity, 10 positions including lower-middle Shorts Safe Zone).' },
      { name: 'musicId', type: 'string', required: false, desc: 'Track ID from GET /music or "none".' },
      { name: 'musicTrackUrl', type: 'string', required: false, desc: 'Optional BYOM custom track URL from POST /music/upload.' },
      { name: 'musicDuration', type: 'number', required: false, desc: 'Optional duration in seconds for custom BYOM audio tracks.' },
      { name: 'uploadMode', type: 'string', required: false, desc: '"standard" or "remix_ready" (strips BGM for YouTube mobile audio remixing).' },
      { name: 'privacyStatus', type: 'string', required: false, desc: 'public, unlisted, or private (default public).' },
      { name: 'autoApprove', type: 'boolean', required: false, desc: 'Set true to skip storyboard & scene checkpoints and render straight through.' },
      { name: 'autoUploadToYouTube', type: 'boolean', required: false, desc: 'Publish directly to YouTube when finished.' }
    ],
    sampleBody: {
      prompt: 'How the Antikythera Mechanism predicted eclipses 2,000 years ago',
      aspectRatio: '9:16',
      resolution: '1080p',
      voiceId: 'adam',
      voiceModel: 'elevenlabs-v4',
      enableAudioTags: true,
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
    group: 'Video Pipelines',
    title: 'Approve or Refine Director Stage',
    summary: 'Advance, revise, or cancel an interactive AI Director workflow waiting at READY_FOR_APPROVAL or SCENES_READY_FOR_APPROVAL.',
    method: 'POST',
    endpoint: '/videos/approve',
    scope: 'video_director',
    tier: 'Creator Pro+',
    params: [
      { name: 'threadId', type: 'string', required: true, desc: 'Director threadId (or provide jobId).' },
      { name: 'action', type: 'string', required: true, desc: 'APPROVE | APPROVE_SCENES | REFINE_STORY | REFINE_SCENES | CANCEL' },
      { name: 'feedback', type: 'string', required: false, desc: 'Revision instructions when refining story or scenes.' },
      { name: 'editedScenes', type: 'array', required: false, desc: 'Custom edited scenes list when refining scenes.' },
      { name: 'voiceModel', type: 'string', required: false, desc: 'Optional Studio voice engine override (elevenlabs-v4 default).' },
      { name: 'enableAudioTags', type: 'boolean', required: false, desc: 'Optional override to keep/strip inline [audio tags] during narration.' }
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
      message: "Director action 'APPROVE' applied."
    }
  },
  {
    slug: 'stock-studio-generate',
    group: 'Video Pipelines',
    title: 'Create Stock Studio Short',
    summary: 'Trigger rapid narrated stock-footage Shorts without altering your scheduled 24-hour autopilot queue.',
    method: 'POST',
    endpoint: '/stock-studio/generate',
    scope: 'stock_studio',
    tier: 'Studio Agency',
    params: [
      { name: 'topic', type: 'string', required: true, desc: 'Educational or narrative topic.' },
      { name: 'creditMode', type: 'string', required: false, desc: 'bang_credits or byok.' },
      { name: 'selectedChannelId', type: 'string', required: false, desc: 'Connected YouTube channelId.' },
      { name: 'autoUploadToYouTube', type: 'boolean', required: false, desc: 'Automatically upload final MP4 to YouTube.' }
    ],
    sampleBody: {
      topic: '3 psychology habits persuasive speakers use in the first 5 seconds',
      creditMode: 'bang_credits',
      autoUploadToYouTube: false
    },
    responseExample: {
      success: true,
      jobId: 'job_stk_3109e2f1a8c2',
      taskId: 'stk_920193a',
      status: 'PROCESSING',
      creditCost: 12,
      statusEndpoint: '/api/v1/jobs/job_stk_3109e2f1a8c2'
    }
  },
  {
    slug: 'videos-upload',
    group: 'Video Pipelines',
    title: 'Publish Video to YouTube',
    summary: 'Upload any completed Bang AI render (via threadId or HTTPS MP4 URL) directly into a user-connected YouTube channel.',
    method: 'POST',
    endpoint: '/videos/upload',
    scope: 'templates',
    tier: 'Starter+',
    params: [
      { name: 'videoUrl', type: 'string', required: true, desc: 'HTTPS MP4 URL (or supply completed threadId).' },
      { name: 'channelId', type: 'string', required: false, desc: 'Channel ID from GET /channels.' },
      { name: 'title', type: 'string', required: false, desc: 'Video title.' },
      { name: 'description', type: 'string', required: false, desc: 'Video description & hashtags.' },
      { name: 'tags', type: 'array', required: false, desc: 'Array of keywords.' },
      { name: 'privacy', type: 'string', required: false, desc: 'public, unlisted, or private.' }
    ],
    sampleBody: {
      videoUrl: 'https://cdn.bangai.app/renders/sample-short.mp4',
      title: 'The Mystery Beneath Yonaguni #shorts',
      description: 'Created with Bang AI.',
      tags: ['mystery', 'shorts'],
      privacy: 'unlisted'
    },
    responseExample: {
      success: true,
      threadId: 'api_yt_8a12b3c4',
      status: 'UPLOADING',
      message: 'YouTube upload queued cleanly.'
    }
  },

  // ── THUMBNAILS & VISION ────────────────────────────────────────────────────
  {
    slug: 'models-vision',
    group: 'Thumbnails & Vision',
    title: 'Bang AI Vision & Chat Models',
    badge: '590+ Models',
    summary: 'Discover Bang AI Vision models (1K/2K/4K resolution & mode pricing) alongside live Bang AI 5.0 Chat models and supported Thinking Levels.',
    method: 'GET',
    endpoint: '/models?type=all&limit=10',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      totalVisionModels: 593,
      visionModels: [
        { id: 'bang/gpt-image-2.6-ext', name: 'GPT Image 2.6 Ext', family: 'Bang GPT Vision', mode: 'text-to-image', supportedResolutions: ['1K'], credits: 4, creditsByResolution: { '1K': 4 } },
        { id: 'bang/nano-banana-2', name: 'Nano Banana 2', family: 'Bang Nano Banana', mode: 'text-to-image', supportedResolutions: ['1K', '2K', '4K'], credits: 5, creditsByResolution: { '1K': 5, '2K': 8, '4K': 11 } }
      ],
      chatModels: [
        { id: 'bang-ai-auto', name: 'Bang AI 5.0 Auto', supportsThinkingLevels: true, defaultThinkingLevel: 'off', webSearch: true },
        { id: 'bang-ai-5-apex', name: 'Bang AI 5.0 Apex', supportsThinkingLevels: true, defaultThinkingLevel: 'medium', webSearch: true }
      ],
      thinkingConfig: { enabled: true, levels: ['off', 'low', 'medium', 'high'] }
    },
    guideBlocks: [
      {
        id: 'families',
        title: 'Bang AI Vision Families',
        table: {
          headers: ['Model Family', 'ID Pattern', 'Strengths', 'Resolutions'],
          rows: VISION_FAMILIES_GUIDE.map(f => [f.name, f.slugHint, f.strengths, f.resolutions.join(' / ')])
        }
      }
    ]
  },
  {
    slug: 'thumbnails-generate',
    group: 'Thumbnails & Vision',
    title: 'Generate High-CTR Thumbnail',
    summary: 'Generate 1K, 2K, or 4K thumbnails in Text-to-Image or Image-to-Image mode with strict resolution validation and transparent multi-cluster failover.',
    method: 'POST',
    endpoint: '/thumbnails/generate',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'prompt', type: 'string', required: true, desc: 'Detailed cover composition, subject expression & hook typography prompt.' },
      { name: 'model', type: 'string', required: false, desc: 'Model ID from GET /models (default bang/gpt-image-2.6-ext).' },
      { name: 'resolution', type: 'string', required: false, desc: '1K, 2K, or 4K (must be supported by selected model).' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '16:9, 9:16, 1:1, 4:3, or 3:4.' },
      { name: 'imageUrl', type: 'string', required: false, desc: 'Optional reference image HTTPS URL for Image-to-Image edits.' },
      { name: 'webhookUrl', type: 'string', required: false, desc: 'Optional completion webhook URL.' }
    ],
    sampleBody: {
      model: 'bang/gpt-image-2.6-ext',
      resolution: '1K',
      aspectRatio: '16:9',
      prompt: 'Wide cinematic thumbnail of a creator holding a glowing neon blueprint inside a sleek dark studio, bold yellow caption AUTOMATED, ultra crisp lighting'
    },
    responseExample: {
      success: true,
      jobId: 'job_thumb_7c82d1a0b3e4',
      model: 'bang/gpt-image-2.6-ext',
      resolution: '1K',
      aspectRatio: '16:9',
      status: 'PROCESSING',
      creditCost: 4,
      statusEndpoint: '/api/v1/jobs/job_thumb_7c82d1a0b3e4'
    }
  },
  {
    slug: 'thumbnails-enhance',
    group: 'Thumbnails & Vision',
    title: 'AI Thumbnail Prompt Architect',
    summary: 'Context-aware AI prompt architect that expands short titles or concepts across 8 adaptive presets, reference-image awareness, and automatic YouTube Shorts (9:16) framing.',
    method: 'POST',
    endpoint: '/thumbnails/enhance-prompt',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'prompt', type: 'string', required: false, desc: 'Short title or rough thumbnail concept (optional if reference image is supplied).' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '16:9, 9:16, or 1:1.' },
      { name: 'styleId', type: 'string', required: false, desc: 'auto | viral-high-ctr | cinematic-epic | minimalist-clean | dark-mystery | tech-cyber | 3d-render | no-text-pure' },
      { name: 'generationMode', type: 'string', required: false, desc: 'all | text-to-image | image-to-image' },
      { name: 'hasReferenceImage', type: 'boolean', required: false, desc: 'Preserve subject likeness & composition when restyling a reference image.' },
      { name: 'isShort', type: 'boolean', required: false, desc: 'Set true to engage automatic 9:16 Shorts composition.' },
      { name: 'modelName', type: 'string', required: false, desc: 'Optional image model hint (e.g. Bang AI Pro).' }
    ],
    sampleBody: {
      prompt: 'How I automated my entire YouTube channel using n8n',
      aspectRatio: '16:9',
      styleId: 'viral-high-ctr',
      hasReferenceImage: false
    },
    responseExample: {
      success: true,
      enhancedPrompt: 'High-contrast 16:9 viral YouTube thumbnail of an amazed creator beside glowing automation nodes and bold 3D gold title AUTOPILOT...',
      aspectRatio: '16:9',
      styleId: 'viral-high-ctr',
      durationMs: 650,
      creditCost: 0
    }
  },
  {
    slug: 'thumbnails-craft-video',
    group: 'Thumbnails & Vision',
    title: 'Craft Thumbnail From Video',
    summary: 'Automatically synthesize a high-CTR thumbnail visual prompt straight from a finished Short or long-form video title, scenes, and YouTube metadata.',
    method: 'POST',
    endpoint: '/thumbnails/craft-from-video',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'title', type: 'string', required: false, desc: 'Video title (required unless scenes or youtubeDescription are provided).' },
      { name: 'youtubeDescription', type: 'string', required: false, desc: 'Video caption, hook, or description summary.' },
      { name: 'scenes', type: 'array', required: false, desc: 'Optional array of scene narration or visual objects from a generated video.' },
      { name: 'aspectRatio', type: 'string', required: false, desc: '16:9, 9:16, or 1:1 (auto-defaults to 9:16 when isShort is true).' },
      { name: 'isShort', type: 'boolean', required: false, desc: 'True for vertical YouTube Shorts.' },
      { name: 'templateId', type: 'string', required: false, desc: 'Source template slug (e.g. world-mysteries, islamic-stories-60s-cinema, what-actually-happens, could-you-survive, kannada-survival-science, kannada-epic-mythology, islamic-stories-60s).' },
      { name: 'visualStyle', type: 'string', required: false, desc: 'Source video visual aesthetic hint.' }
    ],
    sampleBody: {
      title: 'Ancient Desert Well Mystery — Part 2',
      youtubeDescription: 'From deep darkness to golden-hour bazaar reveal #Shorts',
      isShort: true,
      aspectRatio: '9:16'
    },
    responseExample: {
      success: true,
      thumbnailPrompt: 'Vertical 9:16 cinematic key-art poster of an ancient stone desert well at golden hour with dramatic caravan silhouette...',
      aspectRatio: '9:16',
      isShortVideo: true,
      durationMs: 920,
      creditCost: 0
    }
  },
  {
    slug: 'thumbnails-attach',
    group: 'Thumbnails & Vision',
    title: 'Attach Thumbnail to YouTube Video',
    summary: 'Attach any generated image directly to an uploaded YouTube video or Short in one API request.',
    method: 'POST',
    endpoint: '/thumbnails/attach',
    scope: 'thumbnails',
    tier: 'Creator Pro+',
    params: [
      { name: 'videoId', type: 'string', required: false, desc: 'YouTube video ID, or supply full youtubeUrl.' },
      { name: 'youtubeUrl', type: 'string', required: false, desc: 'Full YouTube watch or Shorts URL.' },
      { name: 'imageUrl', type: 'string', required: false, desc: 'HTTPS image URL under 2 MB JPEG/PNG (or pass jpegBase64).' },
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
      creditCost: 2,
      message: 'Thumbnail attached to YouTube video!'
    }
  },

  // ── STUDIO CATALOG & CHAT ──────────────────────────────────────────────────
  {
    slug: 'account-me',
    group: 'Studio Catalog & Chat',
    title: 'Account & Credit Balance',
    summary: 'Fetch current subscription tier, monthly and top-up credit balances, rate-limit ceiling, and authorized scopes.',
    method: 'GET',
    endpoint: '/me',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      account: { id: 'usr_123', email: 'creator@example.com', planId: 'pro', planName: 'Creator Pro' },
      credits: { subscriptionCredits: 1200, topupCredits: 250, totalCredits: 1450 }
    }
  },
  {
    slug: 'account-usage',
    group: 'Studio Catalog & Chat',
    title: 'Usage & Transaction Ledger',
    summary: 'Review monthly credits consumed, refunded credits, renders completed, and recent ledger entries.',
    method: 'GET',
    endpoint: '/usage',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      credits: { total: 1450, spentThisMonth: 195, refundedThisMonth: 65 },
      usage: { month: '2026-12', templatesThisMonth: 3, thumbnailsThisMonth: 4, apiCallsThisMonth: 7 }
    }
  },
  {
    slug: 'voices-catalog',
    group: 'Studio Catalog & Chat',
    title: 'Studio Narrator Voices (23,800+ Unified)',
    summary: 'Browse & paginate ALL 23,858+ website voices across 85 languages (657 Azure Neural HD + 23,201 Studio + Admin Vault voices) filtered by language, provider, tier, category, gender, accent, or query with offset & compact mode.',
    method: 'GET',
    endpoint: '/voices',
    scope: 'read',
    tier: 'All Plans',
    params: [
      { name: 'language', type: 'string', required: false, desc: 'Filter by any of 85 languages e.g. English, Hindi, Spanish, Arabic, German.' },
      { name: 'provider', type: 'string', required: false, desc: 'azure | studio' },
      { name: 'tier', type: 'string', required: false, desc: 'free | starter | pro | vip' },
      { name: 'category', type: 'string', required: false, desc: 'viral | storytelling | conversational | educational | characters' },
      { name: 'gender', type: 'string', required: false, desc: 'Male | Female' },
      { name: 'accent', type: 'string', required: false, desc: 'Accent substring e.g. american, british, indian.' },
      { name: 'q', type: 'string', required: false, desc: 'Search name, voiceId, slug, language, accent, or description.' },
      { name: 'offset', type: 'number', required: false, desc: 'Pagination offset into matched voices (default 0).' },
      { name: 'limit', type: 'number', required: false, desc: 'Results per page (default 100, up to 2000 full or 25000 with compact=true).' },
      { name: 'compact', type: 'boolean', required: false, desc: 'Return compact objects (allows limit up to 25000).' },
      { name: 'all', type: 'boolean', required: false, desc: 'Sets default page size to 500 compact items alongside full language counts.' }
    ],
    responseExample: {
      success: true,
      total: 100,
      totalAvailable: 23858,
      totalMatched: 23858,
      offset: 0,
      limit: 100,
      hasMore: true,
      nextOffset: 100,
      voices: [{ voiceId: 'hi-IN-MadhurNeural', name: 'Madhur (Azure Neural)', provider: 'azure', tier: 'free', language: 'Hindi', gender: 'Male' }]
    }
  },
  {
    slug: 'voices-preview',
    group: 'Studio Catalog & Chat',
    title: 'Audition & Synthesize Voice Preview',
    summary: 'Stream a cached sample (GET /voices/:voiceId/preview) or synthesize live spoken audio for any narrator voice across the 23,800+ library (POST /voices/preview).',
    method: 'POST',
    endpoint: '/voices/preview',
    scope: 'read',
    tier: 'All Plans',
    params: [
      { name: 'voiceId', type: 'string', required: true, desc: 'Voice ID or slug from GET /voices.' },
      { name: 'voiceModel', type: 'string', required: false, desc: 'Voice model: elevenlabs-v4 (default), elevenlabs-v3, elevenlabs-flash-v2-5, elevenlabs-v2, or azure.' },
      { name: 'enableAudioTags', type: 'boolean', required: false, desc: 'Audition inline expressive tags like [whispering] or [excited] (default true).' },
      { name: 'text', type: 'string', required: false, desc: 'Custom spoken test line (up to 520 characters; supports [whispering], [tense] tags on v4/v3).' },
      { name: 'speed', type: 'number', required: false, desc: 'Speech rate 0.50x - 4.00x (pitch preserved, default 1.05).' }
    ],
    sampleBody: {
      voiceId: 'adam',
      voiceModel: 'elevenlabs-v4',
      enableAudioTags: true,
      text: '[tense] Welcome to Bang AI Studio neural narration.',
      speed: 1.05
    },
    responseExample: {
      success: true,
      voiceId: 'adam',
      voiceModel: 'elevenlabs-v4',
      enableAudioTags: true,
      status: 'COMPLETED',
      audioUrl: 'https://bangai.netlify.app/.netlify/functions/preview-voice?stream=proj_123',
      mimeType: 'audio/mp4'
    }
  },
  {
    slug: 'subtitles-presets',
    group: 'Studio Catalog & Chat',
    title: 'Kinetic Subtitle Presets & Animations',
    summary: 'Fetch all 18+ curated & Admin custom subtitle presets (including zack-d-clean & kannada-survival-pop), 12 kinetic animation modes, 13 Studio fonts (including Devanagari Hindi & Noto Sans Kannada), and 10 screen alignment positions (including lower-middle for YouTube Shorts Safe Zone).',
    method: 'GET',
    endpoint: '/subtitles/presets',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      total: 18,
      presets: [
        { id: 'mrbeast-viral', name: 'MrBeast Viral Pop', animation: 'pop', fontFamily: 'Anton', wordColor: '#FFE600', position: 'bottom-center' },
        { id: 'zack-d-clean', name: 'Zack D. Films Clean', animation: 'none', fontFamily: 'Poppins', wordColor: '#FFFFFF', outlineWidth: 8, position: 'lower-middle' },
        { id: 'kannada-survival-pop', name: 'Kannada Survival Pop (ಕನ್ನಡ)', animation: 'pop', fontFamily: 'Noto Sans Kannada', wordColor: '#FFE500', outlineWidth: 9, position: 'lower-middle' }
      ],
      animations: [{ id: 'pop', name: 'Word Pop' }, { id: 'karaoke', name: 'Karaoke Sweep' }],
      positions: [{ id: 'lower-middle', value: 'lower-middle', name: 'Lower-Middle Safe Zone (Zack D. Films / Shorts Safe)' }, { id: 'bottom-center', value: 'bottom-center', name: 'Lower Safe Third (Recommended)' }]
    }
  },
  {
    slug: 'subtitles-preview',
    group: 'Studio Catalog & Chat',
    title: 'Render Live 9:16 Subtitle Preview MP4',
    summary: 'Render a real 1080x1920 vertical kinetic subtitle MP4 test video clip for any preset or custom styling object, or poll GET /subtitles/preview?jobId=... until ready.',
    method: 'POST',
    endpoint: '/subtitles/preview',
    scope: 'templates',
    tier: 'Starter+',
    params: [
      { name: 'subtitleStyle', type: 'string', required: false, desc: 'Preset ID from GET /subtitles/presets (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop).' },
      { name: 'subtitleSettings', type: 'object', required: false, desc: 'Custom kinetic subtitle configuration JSON (supports position: top-left..bottom-right | lower-middle Shorts Safe Zone, optional marginY, wordSpacing: compact | normal | wide | extra, animation, fontFamily, fontSize, colors).' },
      { name: 'aspectRatio', type: 'string', required: false, desc: 'Optional framing ratio ("9:16", "16:9", "1:1") for proportional Shorts-safe margin scaling.' },
      { name: 'text', type: 'string', required: false, desc: 'Caption script to render (Hindi, Kannada, or English, up to 220 characters).' },
      { name: 'voiceId', type: 'string', required: false, desc: 'Optional narrator voiceId.' },
      { name: 'voiceModel', type: 'string', required: false, desc: 'Optional Studio voice model (elevenlabs-v4 default; audio tags auto-stripped on captions).' },
      { name: 'enableAudioTags', type: 'boolean', required: false, desc: 'Applies inline [audio tags] to narration while rendering clean captions (default true).' },
      { name: 'voiceSpeed', type: 'number', required: false, desc: 'Narration speed 0.50x - 4.00x (default 1.10).' }
    ],
    sampleBody: {
      subtitleStyle: 'mrbeast-viral',
      text: 'Watch how kinetic subtitles skyrocket your viewer retention!',
      voiceId: 'adam'
    },
    responseExample: {
      success: true,
      jobId: 'sub_9876543210',
      engine: 'bang_kinetic_v2',
      status: 'PROCESSING',
      statusEndpoint: '/api/v1/subtitles/preview?jobId=sub_9876543210'
    }
  },
  {
    slug: 'music-catalog',
    group: 'Studio Catalog & Chat',
    title: 'Soundtrack Music Library & Openverse CC0',
    summary: 'Browse curated CDN soundtracks, Admin Vault tracks, personal BYOM uploads, and commercial-safe CC0 Openverse audio via ?q=epic&source=all.',
    method: 'GET',
    endpoint: '/music',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      total: 10,
      tracks: [{ id: 'dark-mystery', name: 'Dark Mystery & Suspense', genre: 'Horror & Thriller', source: 'curated', license: 'Royalty-Free Studio', tempo: '90 BPM' }]
    }
  },
  {
    slug: 'music-upload',
    group: 'Studio Catalog & Chat',
    title: 'Upload Custom Soundtrack (BYOM)',
    summary: 'Upload your own MP3, WAV, M4A, or OGG soundtrack to receive a persistent HTTPS musicTrackUrl ready for Director & Template renders.',
    method: 'POST',
    endpoint: '/music/upload',
    scope: 'templates',
    tier: 'Starter+',
    params: [
      { name: 'name', type: 'string', required: false, desc: 'Display title for the soundtrack.' },
      { name: 'fileName', type: 'string', required: false, desc: 'Filename with audio extension (e.g. tension.mp3).' },
      { name: 'mimeType', type: 'string', required: false, desc: 'audio/mpeg, audio/wav, audio/mp4, or audio/ogg.' },
      { name: 'base64Data', type: 'string', required: true, desc: 'Base64 audio payload or data:audio/... URI.' },
      { name: 'rightsAttested', type: 'boolean', required: false, desc: 'Confirms you hold rights to use this track.' }
    ],
    sampleBody: {
      name: 'My Dark Synth Loop',
      fileName: 'dark-synth.mp3',
      mimeType: 'audio/mpeg',
      base64Data: 'data:audio/mpeg;base64,//uQx...',
      rightsAttested: true
    },
    responseExample: {
      success: true,
      track: { id: 'byom_a1b2c3d4', name: 'My Dark Synth Loop', audioUrl: 'https://bangai.netlify.app/.netlify/functions/upload-music?id=byom_a1b2c3d4' }
    }
  },
  {
    slug: 'youtube-channels',
    group: 'Studio Catalog & Chat',
    title: 'Connected YouTube Channels',
    summary: 'Retrieve connected YouTube channel IDs for automated publishing and 1-click thumbnail binding.',
    method: 'GET',
    endpoint: '/channels',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      total: 1,
      channels: [{ channelId: 'UCxxxxxxxx', title: 'My Shorts Channel', isDefault: true, defaultPrivacy: 'public' }]
    }
  },
  {
    slug: 'media-upload',
    group: 'Studio Catalog & Chat',
    title: 'Upload Reference Media',
    summary: 'Upload base64 PNG/JPEG photos to obtain an HTTPS assetUrl for Image-to-Image thumbnails or character likeness.',
    method: 'POST',
    endpoint: '/media/upload',
    scope: 'thumbnails',
    tier: 'Starter+',
    params: [
      { name: 'base64Data', type: 'string', required: true, desc: 'Base64 PNG/JPEG data URI.' },
      { name: 'fileName', type: 'string', required: false, desc: 'Optional filename.' }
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
    slug: 'user-preferences',
    group: 'Studio Catalog & Chat',
    title: 'Creator Defaults & AI Memory',
    summary: 'Read or persist default creative preferences (niche, language, voice, aspect ratio, channel) shared across every MCP client and integration.',
    method: 'POST',
    endpoint: '/user-preferences',
    scope: 'read',
    tier: 'All Plans',
    params: [
      { name: 'templateId', type: 'string', required: false, desc: 'Optional template slug. When passed, settings apply ONLY to that template rather than Global Studio.' },
      { name: 'resetTemplateToGlobal', type: 'boolean', required: false, desc: 'When true with templateId, clears overrides for that template so it inherits Global Studio.' },
      { name: 'syncAllToGlobal', type: 'boolean', required: false, desc: 'When true, clears all per-template overrides so every template uses Global Studio.' },
      { name: 'preferredLanguage', type: 'string', required: false, desc: 'Default script language e.g. English, Hindi.' },
      { name: 'niche', type: 'string', required: false, desc: 'Channel focus e.g. History Mysteries, Tech Breakdown.' },
      { name: 'defaultTemplateId', type: 'string', required: false, desc: 'Default template slug.' },
      { name: 'defaultVoiceId', type: 'string', required: false, desc: 'Default narrator voiceId.' },
      { name: 'defaultVoiceModel', type: 'string', required: false, desc: 'Default Studio voice model (elevenlabs-v4, elevenlabs-v3, elevenlabs-flash-v2-5, elevenlabs-v2, azure).' },
      { name: 'defaultEnableAudioTags', type: 'boolean', required: false, desc: 'Enable expressive inline audio tags across narration by default (true).' },
      { name: 'defaultSubtitleStyle', type: 'string', required: false, desc: 'Default kinetic subtitle preset slug (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop).' },
      { name: 'defaultSubtitleSettings', type: 'object', required: false, desc: 'Optional custom kinetic subtitle defaults (supports position: "lower-middle" Zack D. Films Shorts Safe Zone).' },
      { name: 'defaultMusicId', type: 'string', required: false, desc: 'Default soundtrack ID or "none".' },
      { name: 'defaultMusicVolume', type: 'number', required: false, desc: 'Default BGM level (0.0 - 0.6).' },
      { name: 'defaultUploadMode', type: 'string', required: false, desc: '"standard" or "remix_ready".' },
      { name: 'defaultThumbnailResolution', type: 'string', required: false, desc: '1K | 2K | 4K.' }
    ],
    sampleBody: {
      preferredLanguage: 'English',
      niche: 'Deep Ocean & History Mysteries',
      defaultTemplateId: 'world-mysteries',
      defaultThumbnailResolution: '2K'
    },
    responseExample: {
      success: true,
      preferences: { preferredLanguage: 'English', niche: 'Deep Ocean & History Mysteries', defaultTemplateId: 'world-mysteries' }
    }
  },
  {
    slug: 'chat-completions',
    group: 'Studio Catalog & Chat',
    title: 'Bang AI 5.0 Chat Completions',
    summary: 'Generate scripts, deep reasoning, live web-searched answers, code, and vision critiques across Bang AI 5.0 models with selectable Thinking Levels and synced memory.',
    method: 'POST',
    endpoint: '/chat/completions',
    scope: 'chat',
    tier: 'Studio Agency',
    params: [
      { name: 'message', type: 'string', required: true, desc: 'Prompt message (or pass OpenAI-style messages array).' },
      { name: 'model', type: 'string', required: false, desc: 'Any live model ID from GET /api/v1/models (e.g. bang-ai-auto, bang-ai-5-apex, bang-ai-5-thinking, bang-ai-5-coder, bang-ai-5-vision, bang-ai-5-fast, bang-ai-5-flash).' },
      { name: 'thinkingLevel', type: 'string', required: false, desc: 'Reasoning depth for supported models: off | low | medium | high.' },
      { name: 'webSearch', type: 'boolean', required: false, desc: 'Enable live web search and webpage citation during generation.' },
      { name: 'reasoning', type: 'boolean', required: false, desc: 'Optional legacy boolean hint to engage reasoning mode.' },
      { name: 'images', type: 'array', required: false, desc: 'Array of HTTPS image URLs or data URIs for multimodal analysis.' },
      { name: 'sessionId', type: 'string', required: false, desc: 'Persistent session/thread ID for multi-turn memory continuity.' },
      { name: 'maxTokens', type: 'number', required: false, desc: 'Optional output token ceiling (64–16384).' },
      { name: 'temperature', type: 'number', required: false, desc: 'Sampling temperature (0–2).' }
    ],
    sampleBody: {
      model: 'bang-ai-auto',
      message: 'Write 3 punchy 5-word hooks for a Short about rogue ocean waves and cite one real NOAA fact.',
      thinkingLevel: 'low',
      webSearch: true,
      sessionId: 'creator_hook_session_1'
    },
    responseExample: {
      success: true,
      reply: '1. Walls of Water Ten Stories Tall\n2. Ships That Vanished Without a Trace\n3. Why NOAA Measured a 100-Foot Rogue Wave',
      model: 'bang-ai-auto',
      sessionId: 'creator_hook_session_1',
      thinkingLevel: 'low',
      reasoningContent: 'Selected oceanic hook patterns calibrated for 3-second retention...',
      toolsUsed: ['web_search'],
      webSearch: true,
      creditCost: 1
    }
  },
  {
    slug: 'chat-memory',
    group: 'Studio Catalog & Chat',
    title: 'Persistent Chat Memory & Recaps',
    summary: 'Inspect, update custom instructions, manage persistent creator memory facts, and prune cross-session conversation recaps.',
    method: 'GET',
    endpoint: '/chat/memory',
    scope: 'read',
    tier: 'All Plans',
    params: [
      { name: 'action', type: 'string', required: false, desc: 'On POST: add | update | set_instructions | delete_fact | delete_recap | clear_all.' },
      { name: 'enabled', type: 'boolean', required: false, desc: 'Pause or resume automatic memory extraction & recall.' },
      { name: 'customInstructions', type: 'string', required: false, desc: 'Persistent custom instructions injected into Bang AI 5.0 conversations (up to 1200 chars).' },
      { name: 'text', type: 'string', required: false, desc: 'Fact text when adding (action=add) or editing (action=update).' },
      { name: 'factId', type: 'string', required: false, desc: 'Target fact identifier for edit or delete.' },
      { name: 'category', type: 'string', required: false, desc: 'identity | channel | niche | preference | workflow | general' },
      { name: 'recapId', type: 'string', required: false, desc: 'Cross-session recap threadId to remove (on DELETE ?recapId= or POST delete_recap).' }
    ],
    sampleBody: {
      action: 'add',
      text: 'Prefer tight 45-second Hinglish YouTube Shorts scripts with crisp camera cues.',
      category: 'preference'
    },
    responseExample: {
      success: true,
      memory: {
        enabled: true,
        customInstructions: 'Always format hooks in a numbered punchlist.',
        facts: [{ id: 'mem_8f2a1c', text: 'Prefer tight 45-second Hinglish YouTube Shorts scripts...', category: 'preference' }],
        recentThreadSummaries: []
      }
    }
  },

  // ── JOBS & WEBHOOKS ────────────────────────────────────────────────────────
  {
    slug: 'jobs-list',
    group: 'Jobs & Webhooks',
    title: 'List Recent Jobs',
    summary: 'List recent jobs created via API or MCP with optional filters (?limit=, ?status=, ?type=).',
    method: 'GET',
    endpoint: '/jobs?limit=10',
    scope: 'read',
    tier: 'All Plans',
    responseExample: {
      success: true,
      total: 1,
      jobs: [{ jobId: 'job_8b91...', type: 'template', status: 'COMPLETED', videoUrl: 'https://cdn.bangai.app/...mp4', creditCost: 65 }]
    }
  },
  {
    slug: 'jobs-poll',
    group: 'Jobs & Webhooks',
    title: 'Poll Job Completion & Auto-Failover',
    summary: 'Check unified job status, download MP4/image outputs, inspect YouTube upload links, or trigger seamless backup failover on thumbnail tasks.',
    method: 'GET',
    endpoint: '/jobs/:jobId',
    scope: 'jobs',
    tier: 'Starter+',
    responseExample: {
      success: true,
      jobId: 'job_8b91c2a0f4d1e2a3',
      type: 'template',
      status: 'COMPLETED',
      videoUrl: 'https://cdn.bangai.app/renders/8b91.mp4',
      youtubeUrl: 'https://youtube.com/shorts/xyz123',
      creditCost: 65
    }
  },
  {
    slug: 'jobs-cancel',
    group: 'Jobs & Webhooks',
    title: 'Cancel Active Job',
    summary: 'Cancel an active queued render or Stage-1 AI Director storyboard with automatic eligible credit refund.',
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
    group: 'Jobs & Webhooks',
    title: 'Signed Webhooks & Live Logs',
    summary: 'Configure HTTPS webhook notifications, test deliveries instantly, inspect latency logs, and verify X-BangAI-Signature headers.',
    method: 'GET',
    endpoint: '/webhooks/logs',
    scope: 'read',
    tier: 'Test Ping All Plans / Live Push Agency',
    responseExample: {
      success: true,
      webhooksEnabled: true,
      webhookUrl: 'https://your-n8n-or-api.com/webhook/bangai',
      webhookEvents: ['job.completed', 'job.failed'],
      logs: [{ id: 'del_1', event: 'bangai.webhook.test', statusCode: 200, ok: true, latencyMs: 135 }]
    },
    guideBlocks: [
      {
        id: 'verify',
        title: 'HMAC-SHA256 Verification Snippet',
        paragraphs: [
          'Every event sends X-BangAI-Event, X-BangAI-Timestamp, and X-BangAI-Signature: sha256=<hex>. Compute HMAC-SHA256 using your webhookSecret over "${timestamp}.${rawBody}".'
        ],
        codeSnippet: `import crypto from 'node:crypto';\n\nconst expected = 'sha256=' + crypto\n  .createHmac('sha256', process.env.BANGAI_WEBHOOK_SECRET)\n  .update(\`\${req.headers['x-bangai-timestamp']}.\${rawBody}\`)\n  .digest('hex');\n\nconst verified = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers['x-bangai-signature'] || ''));`
      }
    ]
  },
  {
    slug: 'error-codes',
    group: 'Jobs & Webhooks',
    title: 'Error Codes & Retry Contract',
    summary: 'Predictable error payloads with machine-readable code, retryable boolean, and requestId tracing across every endpoint.',
    method: 'GET',
    endpoint: '/health',
    scope: 'Public',
    tier: 'All Plans',
    guideBlocks: [
      {
        id: 'matrix',
        title: 'HTTP Error Codes',
        table: {
          headers: ['HTTP', 'Code', 'Retryable', 'Recommended Handling'],
          rows: [
            ['400', 'UNSUPPORTED_MODEL_RESOLUTION', 'No', 'Model does not support requested resolution. Pick from supportedResolutions (zero credits charged).'],
            ['401', 'UNAUTHORIZED', 'No', 'Invalid/missing OAuth token or bg_live_ key. Refresh token or check Authorization header.'],
            ['402', 'INSUFFICIENT_CREDITS', 'No', 'Account balance below required creditCost. Check GET /me or POST /credits/estimate.'],
            ['403', 'API_SCOPE_FORBIDDEN', 'No', 'Current plan or key scope does not include this operation.'],
            ['429', 'RATE_LIMIT_EXCEEDED', 'Yes', 'Respect Retry-After header seconds before retrying.'],
            ['502', 'ENGINE_DISPATCH_ERROR', 'Yes', 'Upstream compute error; any reserved credits are refunded automatically.']
          ]
        }
      }
    ]
  }
];

export function buildEndpointCodeSnippet({ language = 'curl', method = 'GET', path = '/me', body = null, apiBase = 'https://bangai.netlify.app/api/v1', apiKey = 'bg_live_YOUR_API_KEY_HERE' }) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = cleanPath === '/llms.txt' || cleanPath === '/llms-full.txt' || cleanPath === '/openapi.json'
    ? `${apiBase.replace(/\/api\/v1$/, '')}${cleanPath}`
    : `${apiBase}${cleanPath}`;
  const hasBody = Boolean(body) && method !== 'GET' && method !== 'DELETE';
  const jsonPretty = hasBody ? JSON.stringify(body, null, 2) : '';

  if (language === 'n8n') {
    return JSON.stringify({
      nodeType: 'HTTP Request (n8n-nodes-base.httpRequest)',
      method,
      url: fullUrl,
      authentication: 'Generic Credential Type -> Header Auth',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(hasBody ? { 'Content-Type': 'application/json' } : {})
      },
      ...(hasBody ? { bodyParametersJson: body } : {})
    }, null, 2);
  }

  if (language === 'python') {
    if (!hasBody) {
      return `import requests\n\nres = requests.request(\n    "${method}",\n    "${fullUrl}",\n    headers={"Authorization": "Bearer ${apiKey}"}\n)\nprint(res.status_code, res.json())`;
    }
    return `import requests\n\npayload = ${jsonPretty}\nres = requests.post(\n    "${fullUrl}",\n    json=payload,\n    headers={\n        "Authorization": "Bearer ${apiKey}",\n        "Content-Type": "application/json"\n    }\n)\nprint(res.status_code, res.json())`;
  }

  if (language === 'nodejs') {
    if (!hasBody) {
      return `const res = await fetch('${fullUrl}', {\n  method: '${method}',\n  headers: { 'Authorization': 'Bearer ${apiKey}' }\n});\nconsole.log(await res.json());`;
    }
    return `const res = await fetch('${fullUrl}', {\n  method: 'POST',\n  headers: {\n    'Authorization': 'Bearer ${apiKey}',\n    'Content-Type': 'application/json'\n  },\n  body: JSON.stringify(${jsonPretty})\n});\nconsole.log(await res.json());`;
  }

  if (language === 'go') {
    return `req, _ := http.NewRequest("${method}", "${fullUrl}", ${hasBody ? 'bytes.NewBuffer(jsonBytes)' : 'nil'})\nreq.Header.Set("Authorization", "Bearer ${apiKey}")\nreq.Header.Set("Content-Type", "application/json")`;
  }

  if (language === 'php') {
    return `<?php\n$ch = curl_init("${fullUrl}");\ncurl_setopt_array($ch, [\n  CURLOPT_CUSTOMREQUEST => "${method}",\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ["Authorization: Bearer ${apiKey}", "Content-Type: application/json"]${hasBody ? `,\n  CURLOPT_POSTFIELDS => json_encode(${jsonPretty})` : ''}\n]);\necho curl_exec($ch);`;
  }

  if (!hasBody) {
    return `curl -X ${method} "${fullUrl}" \\\n  -H "Authorization: Bearer ${apiKey}"`;
  }
  return `curl -X ${method} "${fullUrl}" \\\n  -H "Authorization: Bearer ${apiKey}" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonPretty}'`;
}

export function exportDocPageToMarkdown(page, origin = 'https://bangai.netlify.app') {
  if (!page) return '';
  const cleanOrigin = origin.replace(/\/+$/, '');
  const baseApi = `${cleanOrigin}/api/v1`;
  const lines = [
    `# ${page.title}`,
    '',
    page.summary,
    '',
    `- **Documentation URL:** ${cleanOrigin}/docs/${page.slug}`,
    `- **Endpoint:** \`${page.method} ${baseApi}${page.endpoint}\``,
    `- **Scope:** \`${page.scope}\``,
    `- **Availability:** ${page.tier}`,
    ''
  ];

  if (page.callout) lines.push(`> ${page.callout}`, '');

  if (Array.isArray(page.params) && page.params.length > 0) {
    lines.push('## Parameters', '', '| Parameter | Type | Required | Description |', '| :--- | :--- | :--- | :--- |');
    for (const p of page.params) {
      const safeDesc = String(p.desc || '').replace(/\|/g, '\\|');
      lines.push(`| \`${p.name}\` | \`${p.type}\` | ${p.required ? 'Yes' : 'No'} | ${safeDesc} |`);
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
        lines.push('```json', block.codeSnippet, '```', '');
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

  lines.push(`---\nFull Docs: ${cleanOrigin}/llms-full.txt | OpenAPI: ${cleanOrigin}/openapi.json | MCP: ${cleanOrigin}/mcp`);
  return lines.join('\n');
}

export function exportFullDocsCorpusMarkdown(origin = 'https://bangai.netlify.app') {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const header = [
    '# Bang AI — Complete Developer & Automation Documentation',
    '',
    `> Read any page individually at \`${cleanOrigin}/docs/<slug>.md\` or connect your AI agent directly via MCP at \`${cleanOrigin}/mcp\`.`,
    '',
    '## Table of Contents',
    ...DOC_PAGES.map(p => `- [${p.title}](${cleanOrigin}/docs/${p.slug}.md) (\`${p.method} ${p.endpoint}\`)`),
    '',
    '---',
    ''
  ].join('\n');

  const body = DOC_PAGES.map(p => exportDocPageToMarkdown(p, cleanOrigin)).join('\n\n---\n\n');
  return `${header}${body}\n`;
}

export function buildAiAgentLaunchUrls(page, origin = 'https://bangai.netlify.app') {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const slug = page?.slug || 'getting-started';
  const mdUrl = `${cleanOrigin}/docs/${slug}.md`;
  const promptText = `Please read the Bang AI documentation page at ${mdUrl} (and ${cleanOrigin}/llms-full.txt for full context).\n\nWhen responding:\n1. First introduce what Bang AI is and how the platform works (all-in-one autonomous 1080p AI Shorts, Interactive Video Director, 1K-4K Neural Thumbnails, direct YouTube auto-publishing, and native n8n / MCP automation).\n2. Summarize everything covered on the "${page?.title || 'Getting Started'}" page clearly (purpose, endpoints/tools, parameters, auth/OAuth, n8n usage & safety guarantees).\n3. Ask me what I want to build or automate (e.g., an n8n workflow, a YouTube Shorts channel pipeline, a custom Node/Python integration, or a Claude/Gemini MCP setup) and guide me step by step.`;

  return {
    mdUrl,
    chatGptUrl: `https://chatgpt.com/?q=${encodeURIComponent(promptText)}`,
    claudeUrl: `https://claude.ai/new?q=${encodeURIComponent(promptText)}`,
    addToClaudeConnectorUrl: `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('Bang AI')}&connectorUrl=${encodeURIComponent(`${cleanOrigin}/mcp`)}`,
    cursorPrompt: `Read Bang AI docs at ${mdUrl} and ${cleanOrigin}/llms-full.txt (or connect native MCP at ${cleanOrigin}/mcp). First summarize how Bang AI works and what "${page?.title || 'Getting Started'}" covers, then ask me what workflow (n8n, REST API, or MCP) I want to implement.`
  };
}
