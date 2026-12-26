// netlify/functions/lib/bang-api-specs.js
// Generates machine-readable OpenAPI 3.1.0, /llms.txt, and clean Markdown reference
// documentation directly from live sanitized Bang AI catalog state.

export function generateLlmsTxt(origin = 'https://bangai.netlify.app', { mcpTools = [] } = {}) {
  const base = origin.replace(/\/+$/, '');
  const mcpToolLines = mcpTools.length
    ? mcpTools.map(t => `- \`${t.name}\`: ${t.description}`).join('\n')
    : '- Full catalog, credit estimation, video generation, AI Director approval, thumbnails, YouTube publish, and job status tools.';

  return `# Bang AI — Autonomous Shorts, Thumbnails & Creator API

> Bang AI is an end-to-end AI video & visual creation platform providing autonomous 1080p Shorts templates, interactive 2-stage AI Video Director pipelines, Stock Studio cloud renders, multi-resolution Neural Thumbnails (1K/2K/4K), 1-click YouTube attachment/publishing, and Bang AI Chat completions under a single Bearer API key (\`bg_live_...\`) and atomic credit ledger with automatic refunds on failures.

- Base URL: \`${base}/api/v1\`
- Interactive Docs Portal: \`${base}/docs\`
- Getting Started Guide (Readable Markdown): \`${base}/docs/getting-started.md\`
- n8n Automation Guide (Readable Markdown): \`${base}/docs/n8n-integration.md\`
- Developer Console & Key Manager: \`${base}/#/api\`
- Full Single-File LLM Reference: \`${base}/llms-full.txt\`
- OpenAPI 3.1 JSON Spec: \`${base}/openapi.json\`
- Streamable HTTP MCP Endpoint (OAuth 2.1 + API Key): \`${base}/mcp\`
- OAuth 2.1 Resource Metadata: \`${base}/.well-known/oauth-protected-resource\`

## Authentication & Plan Tiers
Connect using **1-Click OAuth 2.1** (Claude.ai, Google Gemini, ChatGPT Connectors) OR pass your secret API key in \`Authorization: Bearer bg_live_...\` / \`X-API-Key: bg_live_...\` / \`?apiKey=...\`.

- **Free Sandbox (15 RPM, 1 key, \`read\` scope):** Inspect \`/me\`, \`/usage\`, \`/models\`, \`/templates\`, \`/voices\`, \`/music\`, \`/channels\`, \`/jobs\`, and \`POST /credits/estimate\`.
- **Starter (15 RPM, 1 key, \`templates\`, \`jobs\`, \`read\`):** All Free endpoints + autonomous 1080p Templates, direct YouTube upload, media upload, and async job cancellation.
- **Creator Pro (40 RPM, 2 keys, +\`thumbnails\`, \`video_director\`):** Adds Neural Thumbnail Studio (1K/2K/4K), AI Prompt Architect, 1-click YouTube thumbnail attach, and interactive 2-stage AI Video Director (\`/videos/generate\` + \`/videos/approve\`).
- **Studio Agency (100 RPM, 5 keys, +\`stock_studio\`, \`chat\`, Webhooks):** Full suite including Cloud Stock Studio Shorts, Bang AI 5.0 Chat Completions (Thinking Levels + live Web Search + Persistent Memory), and HMAC-SHA256 signed event webhooks (\`job.completed\`, \`job.failed\`, \`job.awaiting_approval\`).

## Core Endpoints
- \`GET ${base}/api/v1/health\` — Public API health check (no auth required)
- \`GET ${base}/api/v1/me\` — Account tier, credit buckets, allowed scopes, RPM limits
- \`GET ${base}/api/v1/usage\` — Monthly credit consumption, refunds, quotas, and recent ledger entries
- \`GET ${base}/api/v1/models\` — Sanitized Bang AI Vision (\`bang/...\`), Bang AI 5.0 Chat models (\`thinkingConfig\`), & Studio Voice Engine models (\`elevenlabs-v4\` default + Expressive Audio Tags)
- \`GET ${base}/api/v1/templates\` — All 12 autonomous 1080p video templates & pricing
- \`GET ${base}/api/v1/voices\` — ALL 23,858+ unified Neural & Studio website voices across 85 languages (\`elevenlabs-v4\` default; \`?language=\`, \`?provider=\`, \`?tier=\`, \`?category=\`, \`?gender=\`, \`?accent=\`, \`?q=\`, \`?offset=\`, \`?limit=\`, \`?compact=true\`, \`?all=true\`)
- \`POST ${base}/api/v1/voices/preview\` & \`GET ${base}/api/v1/voices/:voiceId/preview\` — Audition / synthesize live spoken audio samples for any voice
- \`GET ${base}/api/v1/subtitles/presets\` — List all 18+ verified kinetic subtitle presets (incl. \`zack-d-clean\`, \`kannada-survival-pop\`), 12 animation modes, 13 fonts (incl. Hindi Devanagari & Noto Sans Kannada) & 10 positions (incl. \`lower-middle\` Shorts Safe Zone)
- \`POST ${base}/api/v1/subtitles/preview\` — Render or poll a real 1080×1920 kinetic subtitle MP4 preview clip
- \`GET ${base}/api/v1/music\` — Curated tracks, Admin Vault, user BYOM uploads & commercial-safe Openverse CC0 audio (\`?q=\`, \`?source=\`)
- \`POST ${base}/api/v1/music/upload\` — Upload custom MP3/WAV/M4A/OGG BYOM background music for Shorts & Director videos
- \`GET ${base}/api/v1/channels\` — Connected YouTube channels (metadata only, zero tokens exposed)
- \`POST ${base}/api/v1/credits/estimate\` — Zero-cost pre-flight credit estimate before queuing a job
- \`POST ${base}/api/v1/templates/generate\` — Queue 1-click autonomous 1080p Short (\`world-mysteries\`, \`last-24-hours\`, \`3am-horror\`, \`time-travel-influencer\`, \`family-micro-drama\`, \`islamic-stories-hindi\`, \`islamic-stories-60s\`, \`islamic-stories-60s-cinema\`, \`what-actually-happens\`, \`could-you-survive\`, \`kannada-survival-science\`, \`kannada-epic-mythology\`)
- \`POST ${base}/api/v1/videos/generate\` — Start 2-stage interactive AI Video Director storyboard & video pipeline
- \`POST ${base}/api/v1/videos/approve\` — Approve or refine storyboard/scenes (\`APPROVE\`, \`APPROVE_SCENES\`, \`REFINE_STORY\`, \`REFINE_SCENES\`, \`CANCEL\`)
- \`POST ${base}/api/v1/videos/upload\` — Publish completed Short to a connected YouTube channel
- \`POST ${base}/api/v1/stock-studio/generate\` — Dispatch Cloud Stock Studio Short
- \`POST ${base}/api/v1/thumbnails/generate\` — Generate 1K/2K/4K thumbnail with automatic multi-engine failover & resolution protection
- \`POST ${base}/api/v1/thumbnails/enhance-prompt\` — Context-aware AI thumbnail prompt architect (8 adaptive styles + Shorts 9:16 composition + reference image awareness)
- \`POST ${base}/api/v1/thumbnails/craft-from-video\` — Craft high-CTR thumbnail prompt directly from generated video metadata, scenes, or Shorts
- \`POST ${base}/api/v1/thumbnails/attach\` — 1-click attach generated image to a YouTube video
- \`POST ${base}/api/v1/media/upload\` — Upload base64 reference image for Image-to-Image workflows
- \`POST ${base}/api/v1/chat/completions\` — Bang AI 5.0 Chat completions (\`bang-ai-auto\`, \`bang-ai-5-apex\`, \`bang-ai-5-thinking\`, \`bang-ai-5-coder\`, \`bang-ai-5-vision\`, etc.) with Thinking Levels (\`off|low|medium|high\`), live \`webSearch\`, vision \`images\`, and session continuity
- \`GET/POST/DELETE ${base}/api/v1/chat/memory\` — Inspect, update, or clear persistent cross-session creator memory facts, custom instructions, and conversation recaps
- \`GET ${base}/api/v1/jobs\` — List ALL videos, thumbnails, director threads, Stock Studio runs & API jobs across Web + API + Autopilot (\`?status=\`, \`?type=\`, \`?source=\`, \`?q=\`, \`?limit=\`)
- \`GET ${base}/api/v1/assets/latest\` — Fast single-call snapshot of latest video (with scenes), latest thumbnail, active schedules & channels
- \`GET ${base}/api/v1/youtube/videos\` — List videos uploaded through Bang AI to YouTube (for 1-click thumbnail attach)
- \`GET ${base}/api/v1/schedules\` — Inspect configured daily Template & Stock Studio Autopilot schedules
- \`GET ${base}/api/v1/jobs/:jobId\` — Poll unified job completion, scene scripts & MP4/YouTube links (for Web threads, thumbnails, or API jobs)
- \`DELETE ${base}/api/v1/jobs/:jobId\` — Cancel eligible active job & apply refund rules
- \`GET ${base}/api/v1/webhooks/logs\` & \`POST ${base}/api/v1/webhooks/test\` — Inspect delivery logs & send signed test event

## Native MCP Server Tools (${base}/mcp)
${mcpToolLines}

## Webhook Signature Verification
Verify \`X-BangAI-Signature: sha256=<hex>\` by computing \`HMAC_SHA256(webhookSecret, "\${X-BangAI-Timestamp}.\${rawBody}")\`.
`;
}

export function generateOpenApiSpec(origin = 'https://bangai.netlify.app', { templates = [], visionModels = [] } = {}) {
  const base = origin.replace(/\/+$/, '');
  const tplEnum = templates.length ? templates.map(t => t.id) : [
    'world-mysteries', 'last-24-hours', '3am-horror', 'time-travel-influencer',
    'family-micro-drama', 'islamic-stories-hindi', 'islamic-stories-60s', 'islamic-stories-60s-cinema', 'what-actually-happens', 'could-you-survive', 'kannada-survival-science', 'kannada-epic-mythology'
  ];
  const sampleModel = visionModels[0]?.id || 'bang/gpt-image-2.6-ext';

  const errorRef = { $ref: '#/components/schemas/ApiError' };
  const standardErrors = {
    400: { description: 'Validation error (e.g., unsupported model resolution)', content: { 'application/json': { schema: errorRef } } },
    401: { description: 'Missing or invalid Bearer API key', content: { 'application/json': { schema: errorRef } } },
    402: { description: 'Insufficient Bang Credits', content: { 'application/json': { schema: errorRef } } },
    403: { description: 'Plan tier or key scope forbids this endpoint', content: { 'application/json': { schema: errorRef } } },
    429: { description: 'Per-minute RPM limit exceeded', content: { 'application/json': { schema: errorRef } } }
  };
  const sec = [{ BearerAuth: [] }, { ApiKeyHeader: [] }];

  return {
    openapi: '3.1.0',
    info: {
      title: 'Bang AI Developer REST API v1 & MCP',
      version: '1.2.0',
      description: 'Autonomous AI Shorts, Interactive AI Director, Stock Studio, Neural Thumbnails (1K/2K/4K + Context-Aware Architect), YouTube Auto-Publishing, Bang AI 5.0 Chat (Thinking Levels + Persistent Memory), and Model Context Protocol (MCP).'
    },
    servers: [{ url: `${base}/api/v1`, description: 'Bang AI Production API v1' }],
    security: sec,
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'bg_live_...' },
        ApiKeyHeader: { type: 'apiKey', in: 'header', name: 'X-API-Key' }
      },
      schemas: {
        ApiError: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: { type: 'string' },
            code: { type: 'string' },
            message: { type: 'string' },
            retryable: { type: 'boolean' },
            requestId: { type: 'string' }
          }
        },
        JobAccepted: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            jobId: { type: 'string', example: 'job_8b91c2a0f4d1e2a3' },
            status: { type: 'string', example: 'PROCESSING' },
            creditCost: { type: 'number', nullable: true },
            statusEndpoint: { type: 'string', example: '/api/v1/jobs/job_8b91c2a0f4d1e2a3' }
          }
        }
      }
    },
    paths: {
      '/health': {
        get: {
          tags: ['Public'],
          security: [],
          summary: 'Public API Gateway Health',
          responses: { 200: { description: 'Gateway status ok' } }
        }
      },
      '/me': {
        get: { tags: ['Account & Discovery'], summary: 'Get Account, Credits & Scopes', responses: { 200: { description: 'Account summary' }, ...standardErrors } }
      },
      '/usage': {
        get: { tags: ['Account & Discovery'], summary: 'Get Monthly Credit Usage & Ledger', responses: { 200: { description: 'Usage telemetry' }, ...standardErrors } }
      },
      '/models': {
        get: {
          tags: ['Account & Discovery'],
          summary: 'List White-Label Bang AI Vision & Chat Models',
          parameters: [
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['all', 'vision', 'chat'] } },
            { name: 'mode', in: 'query', schema: { type: 'string', enum: ['text-to-image', 'image-to-image'] } },
            { name: 'resolution', in: 'query', schema: { type: 'string', enum: ['1K', '2K', '4K'] } },
            { name: 'q', in: 'query', schema: { type: 'string' } }
          ],
          responses: { 200: { description: 'Sanitized vision & chat models' }, ...standardErrors }
        }
      },
      '/templates': {
        get: { tags: ['Account & Discovery'], summary: 'List Autonomous Video Templates', responses: { 200: { description: '12 templates with credit prices' }, ...standardErrors } }
      },
      '/voices': {
        get: {
          tags: ['Account & Discovery'],
          summary: 'List ALL 23,858+ Unified Neural & Studio Website Voices (85 Languages)',
          parameters: [
            { name: 'language', in: 'query', schema: { type: 'string' } },
            { name: 'provider', in: 'query', schema: { type: 'string', enum: ['azure', 'studio'] } },
            { name: 'tier', in: 'query', schema: { type: 'string', enum: ['free', 'starter', 'pro', 'vip'] } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'gender', in: 'query', schema: { type: 'string' } },
            { name: 'accent', in: 'query', schema: { type: 'string' } },
            { name: 'freeAllowed', in: 'query', schema: { type: 'boolean' } },
            { name: 'all', in: 'query', schema: { type: 'boolean' } },
            { name: 'compact', in: 'query', schema: { type: 'boolean' } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 100, maximum: 25000 } },
            { name: 'q', in: 'query', schema: { type: 'string' } }
          ],
          responses: { 200: { description: 'Tiered Neural & Studio voices with pagination and language breakdown' }, ...standardErrors }
        }
      },
      '/voices/preview': {
        post: {
          tags: ['Account & Discovery'],
          summary: 'Synthesize Live Narrator Voice Preview Audio',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['voiceId'],
                  properties: {
                    voiceId: { type: 'string' },
                    voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Voice synthesis engine (elevenlabs-v4 default supports inline Expressive Audio Tags)' },
                    enableAudioTags: { type: 'boolean', default: true, description: 'Enable expressive inline audio tags ([whispering], [tense], [excited]) during synthesis when supported' },
                    text: { type: 'string' },
                    speed: { type: 'number', default: 1.05, minimum: 0.5, maximum: 4.0, description: 'Speech pacing rate (0.50x to 4.00x, pitch preserved)' },
                    includeBase64: { type: 'boolean', default: false }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Synthesized audioUrl & stream status' }, ...standardErrors }
        },
        get: {
          tags: ['Account & Discovery'],
          summary: 'Poll Synthesized Voice Preview Job',
          parameters: [{ name: 'project', in: 'query', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Voice preview status & audioUrl' }, ...standardErrors }
        }
      },
      '/voices/{voiceId}/preview': {
        get: {
          tags: ['Account & Discovery'],
          summary: 'Stream Pre-Recorded or Cached Voice Sample Audio',
          parameters: [{ name: 'voiceId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Audio/MP4 or Audio/MPEG stream' }, 404: { description: 'No cached sample; call POST /voices/preview' } }
        },
        post: {
          tags: ['Account & Discovery'],
          summary: 'Synthesize Custom Spoken Audio for Specific Voice ID',
          parameters: [{ name: 'voiceId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Audio synthesis result' }, ...standardErrors }
        }
      },
      '/subtitles/presets': {
        get: {
          tags: ['Account & Discovery'],
          summary: 'List Kinetic Subtitle Presets, 12 Animations, 13 Fonts (incl. Kannada & Hindi) & 10 Positions (incl. lower-middle Shorts Safe, zack-d-clean & kannada-survival-pop)',
          responses: { 200: { description: 'Complete verified kinetic subtitle studio catalog' }, ...standardErrors }
        }
      },
      '/subtitles/preview': {
        post: {
          tags: ['Video Pipelines'],
          summary: 'Render 1080x1920 Live Kinetic Subtitle Preview MP4',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    subtitleStyle: { type: 'string', example: 'mrbeast-viral', description: 'Preset ID from GET /subtitles/presets (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop, ali-abdaal)' },
                    subtitleSettings: { type: 'object', description: 'Optional kinetic styling object (supports position: top-left..bottom-right | lower-middle Shorts Safe Zone, optional marginY, wordSpacing: compact|normal|wide|extra)' },
                    aspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'], default: '9:16', description: 'Target aspect ratio for Shorts-safe lower-middle margin scaling' },
                    text: { type: 'string' },
                    voiceId: { type: 'string' },
                    voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4' },
                    enableAudioTags: { type: 'boolean', default: true, description: 'Keeps audio tags on voice synthesis while cleanly stripping [tags] from rendered captions' },
                    voiceSpeed: { type: 'number', default: 1.1, minimum: 0.5, maximum: 4.0 },
                    backgroundColor: { type: 'string', default: '#0F172A' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Subtitle preview render job queued or completed' }, ...standardErrors }
        },
        get: {
          tags: ['Video Pipelines'],
          summary: 'Poll Kinetic Subtitle Preview MP4 Render Status',
          parameters: [{ name: 'jobId', in: 'query', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Rendered MP4 videoUrl when ready' }, ...standardErrors }
        }
      },
      '/music': {
        get: {
          tags: ['Account & Discovery'],
          summary: 'List Curated, Admin Vault, BYOM & Openverse CC0 Tracks',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'mood', in: 'query', schema: { type: 'string' } },
            { name: 'source', in: 'query', schema: { type: 'string', enum: ['all', 'curated', 'byom', 'openverse', 'freesound'] } }
          ],
          responses: { 200: { description: 'Curated, BYOM & Openverse CC0 tracks' }, ...standardErrors }
        }
      },
      '/music/upload': {
        post: {
          tags: ['Thumbnail Studio & Media'],
          summary: 'Upload Custom BYOM Background Track (MP3/WAV/M4A/OGG)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['base64Data'],
                  properties: {
                    name: { type: 'string' },
                    fileName: { type: 'string' },
                    mimeType: { type: 'string', default: 'audio/mpeg' },
                    base64Data: { type: 'string' },
                    rightsAttested: { type: 'boolean', default: true }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Uploaded BYOM track with musicTrackUrl' }, ...standardErrors }
        }
      },
      '/channels': {
        get: { tags: ['Account & Discovery'], summary: 'List Connected YouTube Channels', responses: { 200: { description: 'Connected channels metadata' }, ...standardErrors } }
      },
      '/credits/estimate': {
        post: {
          tags: ['Account & Discovery'],
          summary: 'Zero-Cost Pre-Flight Credit Calculator',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['type'],
                  properties: {
                    type: { type: 'string', enum: ['template', 'video_director', 'thumbnail', 'thumbnail_attach', 'stock_studio', 'chat'] },
                    templateId: { type: 'string', enum: tplEnum },
                    model: { type: 'string', example: sampleModel },
                    resolution: { type: 'string', enum: ['1K', '2K', '4K', '1080p', '4K_VIDEO'] },
                    paidVoice: { type: 'boolean' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Exact credit estimate and affordability check' }, ...standardErrors }
        }
      },
      '/templates/generate': {
        post: {
          tags: ['Video Pipelines'],
          summary: 'Create 1-Click Autonomous 1080p Template Short',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['templateId'],
                  properties: {
                    templateId: { type: 'string', enum: tplEnum },
                    storyMode: { type: 'string', enum: ['random', 'custom', 'series', 'season', 'single'], description: 'what-actually-happens, could-you-survive, kannada-survival-science, and kannada-epic-mythology accept "random" or "custom" only (no series).' },
                    topic: { type: 'string' },
                    voiceId: { type: 'string' },
                    voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Studio voice model (elevenlabs-v4 default with Expressive Audio Tags)' },
                    enableAudioTags: { type: 'boolean', default: true, description: 'Allow expressive inline audio tags in narration while keeping subtitles clean' },
                    voiceSpeed: { type: 'number', default: 1.2, minimum: 0.5, maximum: 4.0 },
                    subtitleStyle: { type: 'string', description: 'Preset ID from GET /subtitles/presets (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop, ali-abdaal)' },
                    subtitleSettings: { type: 'object', description: 'Custom kinetic subtitle configuration (supports position: lower-middle for Zack D. Films Shorts Safe Zone)' },
                    musicId: { type: 'string' },
                    musicTrackUrl: { type: 'string', format: 'uri' },
                    musicVolume: { type: 'number' },
                    musicDuration: { type: 'number' },
                    uploadMode: { type: 'string', enum: ['standard', 'remix_ready'], default: 'standard' },
                    autoUploadToYouTube: { type: 'boolean', default: false },
                    selectedChannelId: { type: 'string' },
                    youtubePrivacy: { type: 'string', enum: ['public', 'unlisted', 'private'] },
                    webhookUrl: { type: 'string', format: 'uri' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Job queued', content: { 'application/json': { schema: { $ref: '#/components/schemas/JobAccepted' } } } }, ...standardErrors }
        }
      },
      '/videos/generate': {
        post: {
          tags: ['Video Pipelines'],
          summary: 'Launch Interactive AI Video Director',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['prompt'],
                  properties: {
                    prompt: { type: 'string' },
                    aspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'], default: '9:16' },
                    resolution: { type: 'string', enum: ['1080p', '4K'], default: '1080p' },
                    voiceId: { type: 'string' },
                    voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Studio voice model (elevenlabs-v4 default with Expressive Audio Tags)' },
                    enableAudioTags: { type: 'boolean', default: true, description: 'Allow expressive inline audio tags in narration while keeping subtitles clean' },
                    voiceSpeed: { type: 'number', default: 1.1, minimum: 0.5, maximum: 4.0 },
                    visualStyle: { type: 'string' },
                    subtitleStyle: { type: 'string', description: 'Preset ID from GET /subtitles/presets (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop, ali-abdaal)' },
                    subtitleSettings: { type: 'object', description: 'Custom kinetic subtitle configuration (supports position: lower-middle for Zack D. Films Shorts Safe Zone)' },
                    musicId: { type: 'string' },
                    musicTrackUrl: { type: 'string', format: 'uri' },
                    musicVolume: { type: 'number' },
                    musicDuration: { type: 'number' },
                    uploadMode: { type: 'string', enum: ['standard', 'remix_ready'], default: 'standard' },
                    privacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'], default: 'public' },
                    language: { type: 'string', default: 'English' },
                    selectedChannelId: { type: 'string' },
                    autoUploadToYouTube: { type: 'boolean', default: false },
                    autoApprove: { type: 'boolean', default: false },
                    webhookUrl: { type: 'string', format: 'uri' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'AI Director task dispatched' }, ...standardErrors }
        }
      },
      '/videos/approve': {
        post: {
          tags: ['Video Pipelines'],
          summary: 'Approve, Refine, or Cancel AI Director Stage',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['threadId', 'action'],
                  properties: {
                    threadId: { type: 'string' },
                    action: { type: 'string', enum: ['APPROVE', 'APPROVE_SCENES', 'REFINE_STORY', 'REFINE_SCENES', 'CANCEL'] },
                    feedback: { type: 'string' },
                    editedScenes: { type: 'array', items: { type: 'object' } },
                    voiceId: { type: 'string' },
                    voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'] },
                    enableAudioTags: { type: 'boolean' },
                    voiceSpeed: { type: 'number', minimum: 0.5, maximum: 4.0 }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Checkpoint transition applied' }, ...standardErrors }
        }
      },
      '/videos/upload': {
        post: {
          tags: ['Video Pipelines'],
          summary: 'Upload Rendered Video to Connected YouTube Channel',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['videoUrl'],
                  properties: {
                    threadId: { type: 'string' },
                    videoUrl: { type: 'string', format: 'uri' },
                    channelId: { type: 'string' },
                    title: { type: 'string' },
                    description: { type: 'string' },
                    tags: { type: 'array', items: { type: 'string' } },
                    privacy: { type: 'string', enum: ['public', 'unlisted', 'private'] }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'YouTube upload queued' }, ...standardErrors }
        }
      },
      '/stock-studio/generate': {
        post: {
          tags: ['Video Pipelines'],
          summary: 'Generate Cloud Stock Studio Short',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['topic'],
                  properties: {
                    topic: { type: 'string' },
                    creditMode: { type: 'string', enum: ['bang_credits', 'byok'], default: 'bang_credits' },
                    selectedChannelId: { type: 'string' },
                    autoUploadToYouTube: { type: 'boolean', default: false },
                    settings: { type: 'object' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Stock Studio render queued' }, ...standardErrors }
        }
      },
      '/thumbnails/generate': {
        post: {
          tags: ['Thumbnail Studio & Media'],
          summary: 'Generate 1K/2K/4K Viral Thumbnail',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['prompt'],
                  properties: {
                    model: { type: 'string', example: sampleModel },
                    prompt: { type: 'string' },
                    resolution: { type: 'string', enum: ['1K', '2K', '4K'], default: '2K' },
                    aspectRatio: { type: 'string', default: '16:9' },
                    imageUrl: { type: 'string', format: 'uri', description: 'Optional reference image URL for Image-to-Image' },
                    webhookUrl: { type: 'string', format: 'uri' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Thumbnail task queued or completed' }, ...standardErrors }
        }
      },
      '/thumbnails/enhance-prompt': {
        post: {
          tags: ['Thumbnail Studio & Media'],
          summary: 'Context-Aware AI Thumbnail Prompt Architect',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    prompt: { type: 'string' },
                    aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], default: '16:9' },
                    styleId: {
                      type: 'string',
                      enum: ['auto', 'viral-high-ctr', 'cinematic-epic', 'minimalist-clean', 'dark-mystery', 'tech-cyber', '3d-render', 'no-text-pure'],
                      default: 'auto'
                    },
                    generationMode: { type: 'string', enum: ['all', 'text-to-image', 'image-to-image'], default: 'all' },
                    hasReferenceImage: { type: 'boolean', default: false },
                    isShort: { type: 'boolean', default: false },
                    modelName: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Enhanced thumbnail prompt with resolved aspectRatio & styleId' }, ...standardErrors }
        }
      },
      '/thumbnails/craft-from-video': {
        post: {
          tags: ['Thumbnail Studio & Media'],
          summary: 'Craft Thumbnail Prompt Directly From Video Metadata',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    youtubeDescription: { type: 'string' },
                    youtubeUrl: { type: 'string' },
                    scenes: { type: 'array', items: { type: 'object' } },
                    language: { type: 'string' },
                    visualStyle: { type: 'string' },
                    templateId: { type: 'string' },
                    genre: { type: 'string' },
                    aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], default: '16:9' },
                    isShort: { type: 'boolean', default: false },
                    durationSec: { type: 'number' },
                    videoWidth: { type: 'integer' },
                    videoHeight: { type: 'integer' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Synthesized thumbnailPrompt + detected Shorts aspectRatio' }, ...standardErrors }
        }
      },
      '/thumbnails/attach': {
        post: {
          tags: ['Thumbnail Studio & Media'],
          summary: '1-Click Attach Thumbnail to Uploaded YouTube Video',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    videoId: { type: 'string' },
                    youtubeUrl: { type: 'string' },
                    imageUrl: { type: 'string', format: 'uri' },
                    jpegBase64: { type: 'string' },
                    channelId: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Attached cleanly' }, ...standardErrors }
        }
      },
      '/media/upload': {
        post: {
          tags: ['Thumbnail Studio & Media'],
          summary: 'Upload Base64 Reference Image for I2I',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['base64Data'],
                  properties: {
                    base64Data: { type: 'string' },
                    fileName: { type: 'string', default: 'reference.png' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Hosted HTTPS imageUrl returned' }, ...standardErrors }
        }
      },
      '/chat/completions': {
        post: {
          tags: ['Intelligence'],
          summary: 'Bang AI 5.0 Conversational Completion',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    model: { type: 'string', default: 'bang-ai-auto' },
                    message: { type: 'string' },
                    messages: { type: 'array', items: { type: 'object' } },
                    thinkingLevel: { type: 'string', enum: ['off', 'low', 'medium', 'high'], default: 'off' },
                    webSearch: { type: 'boolean', default: false },
                    reasoning: { type: 'boolean', default: false },
                    images: { type: 'array', items: { type: 'string' } },
                    sessionId: { type: 'string' },
                    threadId: { type: 'string' },
                    maxTokens: { type: 'integer' },
                    temperature: { type: 'number' },
                    responseFormat: { type: 'object' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Bang AI 5.0 assistant reply with white-label routing metadata, reasoningContent, and tool citations' }, ...standardErrors }
        }
      },
      '/chat/memory': {
        get: {
          tags: ['Intelligence'],
          summary: 'Get Persistent Cross-Session Chat Memory & Recaps',
          responses: { 200: { description: 'User customInstructions, facts, and recentThreadSummaries' }, ...standardErrors }
        },
        post: {
          tags: ['Intelligence'],
          summary: 'Add or Edit Persistent Memory Facts & Custom Instructions',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    action: { type: 'string', enum: ['add', 'update', 'set_instructions', 'delete_fact', 'delete_recap', 'clear_all'] },
                    enabled: { type: 'boolean' },
                    customInstructions: { type: 'string' },
                    text: { type: 'string' },
                    factId: { type: 'string' },
                    recapId: { type: 'string' },
                    category: { type: 'string', enum: ['identity', 'channel', 'niche', 'preference', 'workflow', 'general'] }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Updated chat memory store' }, ...standardErrors }
        },
        delete: {
          tags: ['Intelligence'],
          summary: 'Delete Memory Fact, Conversation Recap, or Clear All Memory',
          parameters: [
            { name: 'id', in: 'query', schema: { type: 'string' }, description: 'Memory fact ID to remove' },
            { name: 'recapId', in: 'query', schema: { type: 'string' }, description: 'Conversation recap threadId to remove' },
            { name: 'clear', in: 'query', schema: { type: 'string', enum: ['all'] }, description: 'Set to "all" to wipe saved facts and recaps' }
          ],
          responses: { 200: { description: 'Memory item deleted' }, ...standardErrors }
        }
      },
      '/assets/latest': {
        get: { tags: ['Account & Discovery'], summary: 'Get Latest Generated Video, Thumbnail & Workspace Snapshot', responses: { 200: { description: 'Latest creations and channels' }, ...standardErrors } }
      },
      '/youtube/videos': {
        get: { tags: ['Video Pipelines'], summary: 'List Uploaded YouTube Videos', responses: { 200: { description: 'YouTube videos list' }, ...standardErrors } }
      },
      '/schedules': {
        get: { tags: ['Account & Discovery'], summary: 'List Automated Daily Autopilot Schedules', responses: { 200: { description: 'Template & Stock Studio schedules' }, ...standardErrors } }
      },
      '/user-preferences': {
        get: {
          tags: ['Account & Discovery'],
          summary: 'Get Global Studio Defaults & Per-Template Customizations',
          parameters: [
            { name: 'templateId', in: 'query', schema: { type: 'string' }, description: 'Optional template slug to compute resolved effective Studio settings' }
          ],
          responses: { 200: { description: 'Global creator preferences and per-template overrides' }, ...standardErrors }
        },
        post: {
          tags: ['Account & Discovery'],
          summary: 'Save Global Studio Defaults or Per-Template Customizations',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    templateId: { type: 'string', description: 'Scope save to this template only' },
                    resetTemplateToGlobal: { type: 'boolean' },
                    syncAllToGlobal: { type: 'boolean' },
                    defaultVoiceId: { type: 'string' },
                    defaultVoiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4' },
                    defaultEnableAudioTags: { type: 'boolean', default: true },
                    defaultVoiceSpeed: { type: 'number' },
                    defaultSubtitleStyle: { type: 'string', description: 'Default kinetic subtitle preset slug (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop)' },
                    defaultSubtitleSettings: { type: 'object', description: 'Optional custom subtitle configuration object (supports position: lower-middle Shorts Safe Zone)' },
                    defaultMusicId: { type: 'string' },
                    defaultMusicVolume: { type: 'number' },
                    defaultUploadMode: { type: 'string', enum: ['standard', 'remix_ready'] },
                    defaultPrivacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'] },
                    defaultChannelId: { type: 'string', description: 'YouTube channel ID scoped to templateId when templateId is supplied' },
                    resetChannelToGlobal: { type: 'boolean' }
                  }
                }
              }
            }
          },
          responses: { 200: { description: 'Updated preferences & templateOverrides' }, ...standardErrors }
        }
      },
      '/jobs': {
        get: {
          tags: ['Jobs & Webhooks'],
          summary: 'List All Generated Videos, Thumbnails & Jobs Across Web + API + Autopilot',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 30, maximum: 200 } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'type', in: 'query', schema: { type: 'string' } },
            { name: 'source', in: 'query', schema: { type: 'string' } },
            { name: 'q', in: 'query', schema: { type: 'string' } }
          ],
          responses: { 200: { description: 'Unified paginated creations list' }, ...standardErrors }
        }
      },
      '/jobs/{jobId}': {
        get: {
          tags: ['Jobs & Webhooks'],
          summary: 'Poll Job Status (with Transparent Vision Failover)',
          parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Normalized job result' }, ...standardErrors }
        },
        delete: {
          tags: ['Jobs & Webhooks'],
          summary: 'Cancel Active Job & Apply Eligible Refund',
          parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Cancellation result' }, ...standardErrors }
        }
      },
      '/webhooks/logs': {
        get: { tags: ['Jobs & Webhooks'], summary: 'Inspect Webhook Delivery Logs', responses: { 200: { description: 'Recent webhook deliveries' }, ...standardErrors } }
      },
      '/webhooks/test': {
        post: { tags: ['Jobs & Webhooks'], summary: 'Send Signed Webhook Test Event', responses: { 200: { description: 'Test delivery attempt result' }, ...standardErrors } }
      },
      '/mcp': {
        post: {
          tags: ['AI Agents & MCP'],
          summary: 'Model Context Protocol (MCP) JSON-RPC 2.0 Streamable Endpoint',
          responses: { 200: { description: 'JSON-RPC 2.0 MCP response' }, ...standardErrors }
        }
      }
    }
  };
}

export function generateDocsMarkdown(origin = 'https://bangai.netlify.app', section = 'all', { templates = [], visionModels = [], mcpTools = [] } = {}) {
  const base = origin.replace(/\/+$/, '');
  const s = String(section || 'all').toLowerCase().trim();

  if (s === 'quickstart' || s === 'getting-started') {
    return `# Getting Started with Bang AI API v1

Welcome to **Bang AI Developer API** (\`${base}/api/v1\`).

## 1. Authentication
Pass your secret key (\`bg_live_...\`) using either:
- \`Authorization: Bearer bg_live_...\`
- \`X-API-Key: bg_live_...\`

## 2. Plan Access Matrix
- **Free Sandbox (15 RPM, 1 key, \`read\`):** Read \`/me\`, \`/usage\`, \`/models\`, \`/templates\`, \`/voices\`, \`/music\`, \`/channels\`, \`/jobs\`, and \`POST /credits/estimate\`.
- **Starter (15 RPM, 1 key, \`templates\`, \`jobs\`):** Trigger autonomous 1080p templates, media uploads, direct YouTube uploads, and job polling.
- **Creator Pro (40 RPM, 2 keys, +\`thumbnails\`, \`video_director\`):** Adds Neural Thumbnail Studio (1K/2K/4K), AI Prompt Architect, YouTube thumbnail attachment, and Interactive AI Director.
- **Studio Agency (100 RPM, 5 keys, +\`stock_studio\`, \`chat\`, Webhooks):** Full Cloud Stock Studio Shorts, Bang AI 5.0 Chat Completions, and HMAC-SHA256 webhooks.

## 3. Quick cURL Example
\`\`\`bash
curl -X POST "${base}/api/v1/templates/generate" \\
  -H "Authorization: Bearer bg_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "templateId": "world-mysteries",
    "topic": "Secret underwater ruins off Okinawa",
    "autoUploadToYouTube": false
  }'
\`\`\`
`;
  }

  if (s === 'mcp' || s === 'ai-agents') {
    return `# Bang AI Model Context Protocol (MCP) Server

Endpoint: \`${base}/mcp\` (or \`${base}/api/v1/mcp\`)
Transport: Streamable HTTP (JSON-RPC 2.0)

## Claude Desktop / Cursor / Windsurf Config
\`\`\`json
{
  "mcpServers": {
    "bang-ai": {
      "type": "http",
      "url": "${base}/mcp",
      "headers": {
        "Authorization": "Bearer bg_live_YOUR_API_KEY"
      }
    }
  }
}
\`\`\`

## Available MCP Tools (${mcpTools.length})
${mcpTools.map(t => `- \`${t.name}\` (${t.requiredScope || 'read'}): ${t.description}`).join('\n')}
`;
  }

  const tplBlock = templates.slice(0, 12).map(t => `- \`${t.id}\` — **${t.label}** (${t.credits} Cr)`).join('\n');
  const modelBlock = visionModels.slice(0, 25).map(m => `- \`${m.id}\` — ${m.name} [${(m.supportedResolutions || []).join('/')}] (${m.credits} Cr+)`).join('\n');

  return `${generateLlmsTxt(origin, { mcpTools })}

## Templates Sample
${tplBlock}

## Bang AI Vision Models Sample (showing ${Math.min(25, visionModels.length)} of ${visionModels.length})
${modelBlock}
`;
}
