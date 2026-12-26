// netlify/functions/lib/bang-mcp-knowledge.js
// Commercial platform knowledge base, n8n workflow JSON generator, docs search,
// and persistent creator preference storage for Bang AI MCP & REST API.

import { PUBLIC_TEMPLATE_DETAILS } from './bang-api-brand.js';

export const BANG_AI_PLATFORM_GUIDE = {
  platformName: 'Bang AI',
  tagline: 'End-to-End Autonomous AI Shorts, Interactive Video Director, 4K Neural Thumbnails & YouTube Publishing Platform',
  website: 'https://bangai.netlify.app',
  docsUrl: 'https://bangai.netlify.app/docs',
  apiBaseUrl: 'https://bangai.netlify.app/api/v1',
  mcpEndpointUrl: 'https://bangai.netlify.app/mcp',
  llmsIndexUrl: 'https://bangai.netlify.app/llms.txt',
  llmsFullUrl: 'https://bangai.netlify.app/llms-full.txt',
  openApiUrl: 'https://bangai.netlify.app/openapi.json',
  whatIsBangAi:
    'Bang AI turns a topic, story premise, or schedule into broadcast-ready 1080p vertical YouTube Shorts, custom 5-scene narrated videos, high-CTR 1K–4K YouTube thumbnails, and live YouTube channel uploads using one API key or 1-click OAuth MCP connection — protected by atomic credit reservations and automatic refunds if any step fails.',
  coreWorkflows: [
    {
      name: '1-Click Autonomous Template Shorts',
      endpoint: 'POST /api/v1/templates/generate',
      mcpTool: 'generate_template_short',
      summary: 'Generate a complete 5-scene (or 4-scene 45s/60s) 1080p vertical video with voiceover, subtitles, BGM, and optional direct YouTube upload across 12 specialized templates.'
    },
    {
      name: 'Interactive 2-Stage AI Video Director',
      endpoint: 'POST /api/v1/videos/generate + POST /api/v1/videos/approve',
      mcpTool: 'create_director_video / approve_director_video',
      summary: 'Customize voice, visual style, music, captions, aspect ratio (9:16, 16:9, 1:1), and review or refine story/scenes before final render — or enable autoApprove: true.'
    },
    {
      name: 'Cloud Stock Studio Shorts',
      endpoint: 'POST /api/v1/stock-studio/generate',
      mcpTool: 'generate_stock_short',
      summary: 'Rapid stock-footage narrated Shorts rendered on Bang AI Cloud Compute.'
    },
    {
      name: 'High-CTR Thumbnail Studio & 1-Click YouTube Attach',
      endpoint: 'POST /api/v1/thumbnails/enhance-prompt + POST /api/v1/thumbnails/craft-from-video + POST /api/v1/thumbnails/generate + POST /api/v1/thumbnails/attach',
      mcpTool: 'enhance_thumbnail_prompt / craft_thumbnail_from_video / generate_thumbnail / attach_thumbnail_to_youtube',
      summary: 'Expand ideas with the context-aware AI Prompt Architect (8 adaptive styles + auto Shorts 9:16 composition), craft thumbnail concepts straight from video metadata, generate 1K/2K/4K images across 590+ white-label Vision models, or attach thumbnails directly onto uploaded YouTube videos.'
    },
    {
      name: 'Direct YouTube OAuth Publishing & Bang AI 5.0 Chat',
      endpoint: 'POST /api/v1/videos/upload + POST /api/v1/chat/completions + GET/POST/DELETE /api/v1/chat/memory',
      mcpTool: 'upload_youtube_video / bang_ai_chat / get_chat_memory / manage_chat_memory',
      summary: 'Publish completed videos directly to user-connected YouTube channels or run Bang AI 5.0 Chat Completions with Thinking Levels (off|low|medium|high), live web search, agentic tools, vision inspection, and persistent cross-session memory.'
    },
    {
      name: 'Design Studio Audio & Kinetic Subtitle Catalogs',
      endpoint: 'GET /api/v1/voices + POST /api/v1/voices/preview + GET /api/v1/music + GET /api/v1/subtitles/presets + POST /api/v1/subtitles/preview',
      mcpTool: 'list_voices / preview_voice / list_music_tracks / upload_custom_music / list_subtitle_presets / preview_subtitle',
      summary: 'Browse & audition 23,800+ tiered voices (elevenlabs-v4 flagship default with Expressive Audio Tags toggle + Azure Neural auto-routing), manage BYOM & CC0 background tracks, inspect all 18+ verified kinetic subtitle presets (including zack-d-clean & kannada-survival-pop, 12 animations, 13 fonts incl. Hindi Devanagari & Noto Sans Kannada, & 10 positions incl. lower-middle Shorts Safe Zone), and render live 1080x1920 subtitle previews.'
    }
  ],
  n8nIntegrationTips: [
    'Use Authentication -> Generic Credential Type -> Header Auth with Name: Authorization and Value: Bearer bg_live_YOUR_API_KEY (or X-API-Key).',
    'Prefer webhooks (job.completed / job.failed) in Studio Agency via n8n Webhook Trigger, or add a Wait node + HTTP Request GET /api/v1/jobs/{{ $json.jobId }} loop.',
    'Always inspect supportedResolutions from GET /api/v1/models or call POST /api/v1/credits/estimate before launching batches.',
    'Use call tool build_n8n_workflow anytime to generate a ready-to-import n8n .json workflow for any automation.'
  ]
};

export const DOC_KNOWLEDGE_INDEX = [
  {
    slug: 'getting-started',
    url: 'https://bangai.netlify.app/docs/getting-started',
    markdownUrl: 'https://bangai.netlify.app/docs/getting-started.md',
    title: 'Getting Started with Bang AI',
    summary: 'Overview of Bang AI, authentication methods (OAuth 2.1 + API keys), base URL, plan scopes, auto-refund safety, and 60-second quickstart.'
  },
  {
    slug: 'n8n-integration',
    url: 'https://bangai.netlify.app/docs/n8n-integration',
    markdownUrl: 'https://bangai.netlify.app/docs/n8n-integration.md',
    title: 'n8n Automation Integration Guide',
    summary: 'Complete step-by-step n8n HTTP Request credential setup, Webhook Trigger HMAC verification, polling Wait loops, and importable n8n workflow JSON templates.'
  },
  {
    slug: 'mcp-overview',
    url: 'https://bangai.netlify.app/docs/mcp-overview',
    markdownUrl: 'https://bangai.netlify.app/docs/mcp-overview.md',
    title: 'Connect AI Agents via MCP (Claude, Gemini, ChatGPT, Cursor)',
    summary: '1-click OAuth 2.1 connection for Claude.ai, Google Gemini custom MCP URL setup, ChatGPT Connectors, Cursor, Windsurf, plus API key URL connections.'
  },
  {
    slug: 'templates-generate',
    url: 'https://bangai.netlify.app/docs/templates-generate',
    markdownUrl: 'https://bangai.netlify.app/docs/templates-generate.md',
    title: 'Generate Autonomous 1080p Short (POST /templates/generate)',
    summary: 'Create a complete narrated 1080p Short across 12 templates (including Islamic Stories 60s Film-Grade Cinema, English 45s What Actually Happens 3D Simulation, Could You Survive? 3D Tactical Survival, pure Kannada 45s Kannada Survival & Science 3D Simulation, and Kannada Epic Mythology & Puranas 3D Cinematic) with optional YouTube auto-publishing.'
  },
  {
    slug: 'videos-generate',
    url: 'https://bangai.netlify.app/docs/videos-generate',
    markdownUrl: 'https://bangai.netlify.app/docs/videos-generate.md',
    title: 'Interactive AI Video Director (POST /videos/generate & /approve)',
    summary: 'Build custom multi-scene videos with specific voices, styles, subtitles, BGM, and interactive stage approval or cancellation refunds.'
  },
  {
    slug: 'thumbnails-enhance',
    url: 'https://bangai.netlify.app/docs/thumbnails-enhance',
    markdownUrl: 'https://bangai.netlify.app/docs/thumbnails-enhance.md',
    title: 'Context-Aware AI Thumbnail Prompt Architect (POST /thumbnails/enhance-prompt)',
    summary: 'Expand rough video ideas into visual art-directed prompts across 8 adaptive presets, reference-image awareness, and automatic Shorts 9:16 framing.'
  },
  {
    slug: 'thumbnails-craft-video',
    url: 'https://bangai.netlify.app/docs/thumbnails-craft-video',
    markdownUrl: 'https://bangai.netlify.app/docs/thumbnails-craft-video.md',
    title: 'Craft Thumbnail Concept From Video (POST /thumbnails/craft-from-video)',
    summary: 'Synthesize a complete high-CTR thumbnail prompt directly from generated video metadata, scenes, or YouTube Shorts metadata.'
  },
  {
    slug: 'thumbnails-generate',
    url: 'https://bangai.netlify.app/docs/thumbnails-generate',
    markdownUrl: 'https://bangai.netlify.app/docs/thumbnails-generate.md',
    title: 'Generate 1K–4K Thumbnails & Attach to YouTube',
    summary: 'Use AI Prompt Architect, choose a bang/... Vision model with verified supportedResolutions, generate T2I/I2I thumbnails, and attach to YouTube videos.'
  },
  {
    slug: 'chat-completions',
    url: 'https://bangai.netlify.app/docs/chat-completions',
    markdownUrl: 'https://bangai.netlify.app/docs/chat-completions.md',
    title: 'Bang AI 5.0 Chat Completions & Thinking Levels (POST /chat/completions)',
    summary: 'Run Bang AI 5.0 flagship reasoning, coding, search, and vision models with selectable Thinking Levels (off|low|medium|high), live webSearch, and session memory.'
  },
  {
    slug: 'chat-memory',
    url: 'https://bangai.netlify.app/docs/chat-memory',
    markdownUrl: 'https://bangai.netlify.app/docs/chat-memory.md',
    title: 'Persistent Chat Memory & Cross-Session Recaps (GET/POST/DELETE /chat/memory)',
    summary: 'Manage custom instructions, persistent creator memory facts, and cross-session conversation recaps synchronized across Web Chat and API.'
  },
  {
    slug: 'webhooks-hmac',
    url: 'https://bangai.netlify.app/docs/webhooks-hmac',
    markdownUrl: 'https://bangai.netlify.app/docs/webhooks-hmac.md',
    title: 'Webhooks, Live Logs & Signature Verification',
    summary: 'Configure HTTPS event webhooks, verify X-BangAI-Signature HMAC-SHA256 headers, and debug deliveries.'
  }
];

export function searchBangAiKnowledge(query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    return { platform: BANG_AI_PLATFORM_GUIDE, matchingGuides: DOC_KNOWLEDGE_INDEX };
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = DOC_KNOWLEDGE_INDEX.map(doc => {
    const hay = `${doc.slug} ${doc.title} ${doc.summary}`.toLowerCase();
    const hits = tokens.filter(t => hay.includes(t)).length;
    return { doc, hits };
  })
    .filter(x => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map(x => x.doc);

  const matchingTemplates = Object.entries(PUBLIC_TEMPLATE_DETAILS)
    .filter(([id, meta]) => `${id} ${meta.category} ${meta.description} ${meta.language}`.toLowerCase().includes(q))
    .map(([id, meta]) => ({ id, ...meta }));

  return {
    query: q,
    matchingGuides: scored.length ? scored : DOC_KNOWLEDGE_INDEX,
    matchingTemplates,
    platformOverview: BANG_AI_PLATFORM_GUIDE.whatIsBangAi
  };
}

/**
 * Generates an import-ready n8n workflow JSON tailored to the requested Bang AI automation goal.
 */
export function buildN8nWorkflowBlueprint({
  goal = 'daily_shorts',
  templateId = 'world-mysteries',
  topicExpression = '={{ $json.topic || "5 Mysterious Underwater Structures Science Cannot Explain" }}',
  channelId = '',
  autoUploadToYouTube = false,
  model = 'bang/gpt-image-2.6-ext',
  resolution = '2K'
} = {}) {
  const cleanGoal = String(goal || 'daily_shorts').toLowerCase().trim();
  const baseHeaders = [
    { name: 'Authorization', value: 'Bearer bg_live_YOUR_API_KEY_HERE' },
    { name: 'Content-Type', value: 'application/json' }
  ];

  if (cleanGoal === 'thumbnail_attach') {
    return {
      workflowName: 'Bang AI - Prompt Enhance + Thumbnail Render + Attach to YouTube',
      setupInstructions: [
        'Import this JSON in n8n via Workflows -> Import from File / Clipboard.',
        'Replace bg_live_YOUR_API_KEY_HERE in the HTTP Request nodes (or switch to a saved n8n Header Auth credential).',
        'Trigger with { "title": "My Video Title", "youtubeUrl": "https://youtube.com/watch?v=..." }.'
      ],
      workflow: {
        name: 'Bang AI Thumbnail & YouTube Attach',
        nodes: [
          {
            parameters: { httpMethod: 'POST', path: 'bangai-thumb', responseMode: 'onReceived' },
            id: 'trigger_1',
            name: 'Webhook Trigger',
            type: 'n8n-nodes-base.webhook',
            typeVersion: 2,
            position: [200, 300]
          },
          {
            parameters: {
              method: 'POST',
              url: 'https://bangai.netlify.app/api/v1/thumbnails/enhance-prompt',
              sendHeaders: true,
              headerParameters: { parameters: baseHeaders },
              sendBody: true,
              specifyBody: 'json',
              jsonBody: '={{ JSON.stringify({ prompt: $json.body?.title || $json.title || "Shocking deep ocean discovery", aspectRatio: "16:9" }) }}'
            },
            id: 'enhance_2',
            name: 'Bang AI Enhance Prompt',
            type: 'n8n-nodes-base.httpRequest',
            typeVersion: 4.2,
            position: [440, 300]
          },
          {
            parameters: {
              method: 'POST',
              url: 'https://bangai.netlify.app/api/v1/thumbnails/generate',
              sendHeaders: true,
              headerParameters: { parameters: baseHeaders },
              sendBody: true,
              specifyBody: 'json',
              jsonBody: `={{ JSON.stringify({ model: "${model}", resolution: "${resolution}", aspectRatio: "16:9", prompt: $json.enhancedPrompt }) }}`
            },
            id: 'gen_3',
            name: 'Bang AI Generate Thumbnail',
            type: 'n8n-nodes-base.httpRequest',
            typeVersion: 4.2,
            position: [680, 300]
          },
          {
            parameters: { amount: 15, unit: 'seconds' },
            id: 'wait_4',
            name: 'Wait 15s for Render',
            type: 'n8n-nodes-base.wait',
            typeVersion: 1.1,
            position: [900, 300]
          },
          {
            parameters: {
              method: 'GET',
              url: '=https://bangai.netlify.app/api/v1/jobs/{{ $json.jobId }}',
              sendHeaders: true,
              headerParameters: { parameters: [baseHeaders[0]] }
            },
            id: 'poll_5',
            name: 'Poll Thumbnail Job',
            type: 'n8n-nodes-base.httpRequest',
            typeVersion: 4.2,
            position: [1120, 300]
          }
        ],
        connections: {
          'Webhook Trigger': { main: [[{ node: 'Bang AI Enhance Prompt', type: 'main', index: 0 }]] },
          'Bang AI Enhance Prompt': { main: [[{ node: 'Bang AI Generate Thumbnail', type: 'main', index: 0 }]] },
          'Bang AI Generate Thumbnail': { main: [[{ node: 'Wait 15s for Render', type: 'main', index: 0 }]] },
          'Wait 15s for Render': { main: [[{ node: 'Poll Thumbnail Job', type: 'main', index: 0 }]] }
        }
      }
    };
  }

  // Default: Daily Autonomous 1080p Shorts Pipeline in n8n
  return {
    workflowName: 'Bang AI - Autonomous 1080p YouTube Shorts Pipeline',
    setupInstructions: [
      'Import this JSON directly into n8n (Workflows -> Import).',
      'Replace bg_live_YOUR_API_KEY_HERE with your Bang AI Starter+ key (or select an n8n Header Auth credential).',
      'Optionally connect a Bang AI Webhook node (job.completed) in Studio Agency instead of Wait + Poll.'
    ],
    workflow: {
      name: 'Bang AI Daily Autonomous Shorts',
      nodes: [
        {
          parameters: { rule: { interval: [{ field: 'hours', hoursInterval: 24 }] } },
          id: 'sched_1',
          name: 'Daily Schedule',
          type: 'n8n-nodes-base.scheduleTrigger',
          typeVersion: 1.2,
          position: [200, 300]
        },
        {
          parameters: {
            method: 'POST',
            url: 'https://bangai.netlify.app/api/v1/templates/generate',
            sendHeaders: true,
            headerParameters: { parameters: baseHeaders },
            sendBody: true,
            specifyBody: 'json',
            jsonBody: `={{ JSON.stringify({ templateId: "${templateId}", topic: ${topicExpression.startsWith('=') ? `"${topicExpression.replace(/^=\{\{|\}\}$/g, '').trim()}"` : JSON.stringify(topicExpression)}, voiceModel: "elevenlabs-v4", enableAudioTags: true, autoUploadToYouTube: ${Boolean(autoUploadToYouTube)}, selectedChannelId: "${channelId}", youtubePrivacy: "public" }) }}`
          },
          id: 'tpl_2',
          name: 'Bang AI Create Short',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4.2,
          position: [460, 300]
        },
        {
          parameters: { amount: 180, unit: 'seconds' },
          id: 'wait_3',
          name: 'Wait for Render',
          type: 'n8n-nodes-base.wait',
          typeVersion: 1.1,
          position: [700, 300]
        },
        {
          parameters: {
            method: 'GET',
            url: '=https://bangai.netlify.app/api/v1/jobs/{{ $json.jobId }}',
            sendHeaders: true,
            headerParameters: { parameters: [baseHeaders[0]] }
          },
          id: 'poll_4',
          name: 'Get Final Video & YouTube Link',
          type: 'n8n-nodes-base.httpRequest',
          typeVersion: 4.2,
          position: [940, 300]
        }
      ],
      connections: {
        'Daily Schedule': { main: [[{ node: 'Bang AI Create Short', type: 'main', index: 0 }]] },
        'Bang AI Create Short': { main: [[{ node: 'Wait for Render', type: 'main', index: 0 }]] },
        'Wait for Render': { main: [[{ node: 'Get Final Video & YouTube Link', type: 'main', index: 0 }]] }
      }
    }
  };
}
