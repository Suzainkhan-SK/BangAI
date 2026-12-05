// netlify/functions/lib/mcp-server.js
// Native Model Context Protocol (MCP) JSON-RPC 2.0 Streamable HTTP Server for Bang AI.
// Supports protocol versions 2025-03-26 and 2024-11-05 across tools, resources, and prompts.

import { generateLlmsTxt, generateOpenApiSpec } from './bang-api-specs.js';
import { PUBLIC_TEMPLATE_DETAILS } from './bang-api-brand.js';

export const MCP_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];

export const MCP_TOOLS = [
  {
    name: 'get_account_status',
    title: 'Get Bang AI Account & Credits',
    description: 'Returns your Bang AI subscription tier, available credits, RPM limit, and allowed API scopes.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/me' }
  },
  {
    name: 'get_usage_summary',
    title: 'Get Monthly Usage & Ledger',
    description: 'Returns monthly credits spent, refunds received, active quotas, and recent ledger entries.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/usage' }
  },
  {
    name: 'list_templates',
    title: 'List Autonomous Video Templates',
    description: 'Lists all 7 autonomous 1080p Shorts templates with credit prices and tier availability.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/templates' }
  },
  {
    name: 'list_vision_models',
    title: 'List Bang AI Vision Models',
    description: 'Lists sanitized Bang AI Vision image generation models with supported resolutions (1K/2K/4K) and exact resolution credit pricing.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['all', 'text-to-image', 'image-to-image'], default: 'all' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K'] },
        family: { type: 'string', description: 'Optional family filter e.g. Bang GPT Vision, Bang Nano Banana, Bang Seedream' },
        query: { type: 'string', description: 'Search keyword against model ID or name' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 40 }
      }
    },
    route: { method: 'GET', path: '/models', queryFromArgs: true }
  },
  {
    name: 'list_voices',
    title: 'List Studio Narrator Voices',
    description: 'Lists studio voices available for AI Video Director narration.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        gender: { type: 'string' },
        accent: { type: 'string' },
        query: { type: 'string' }
      }
    },
    route: { method: 'GET', path: '/voices', queryFromArgs: true }
  },
  {
    name: 'list_music_tracks',
    title: 'List or Search Background Music',
    description: 'Returns curated soundtrack tracks or searches royalty-free music by mood/keyword.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search mood, genre, or keyword' }
      }
    },
    route: { method: 'GET', path: '/music', queryFromArgs: true }
  },
  {
    name: 'list_youtube_channels',
    title: 'List Connected YouTube Channels',
    description: 'Lists connected YouTube channels you can auto-publish videos or attach thumbnails to.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/channels' }
  },
  {
    name: 'estimate_credits',
    title: 'Estimate Bang Credit Cost',
    description: 'Calculates exact Bang Credit cost and balance sufficiency before launching a render (zero cost).',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      required: ['type'],
      properties: {
        type: { type: 'string', enum: ['template', 'video_director', 'thumbnail', 'thumbnail_attach', 'stock_studio', 'chat'] },
        templateId: { type: 'string', enum: Object.keys(PUBLIC_TEMPLATE_DETAILS) },
        model: { type: 'string', description: 'Public Bang AI Vision model ID e.g. bang/gpt-image-2.6-ext' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K', '1080p', '4K_VIDEO'] },
        paidVoice: { type: 'boolean' }
      }
    },
    route: { method: 'POST', path: '/credits/estimate' }
  },
  {
    name: 'generate_template_short',
    title: 'Generate Autonomous 1080p Template Short',
    description: 'Queues a 1-click autonomous 1080p vertical Short from one of the 7 Bang AI templates and returns a trackable jobId.',
    requiredScope: 'templates',
    inputSchema: {
      type: 'object',
      required: ['templateId'],
      properties: {
        templateId: { type: 'string', enum: Object.keys(PUBLIC_TEMPLATE_DETAILS) },
        topic: { type: 'string', description: 'Story topic, prompt, or episode subject' },
        autoUploadToYouTube: { type: 'boolean', default: false },
        selectedChannelId: { type: 'string' },
        youtubePrivacy: { type: 'string', enum: ['public', 'unlisted', 'private'], default: 'public' },
        storyMode: { type: 'string', enum: ['random', 'custom', 'single'] },
        webhookUrl: { type: 'string' }
      }
    },
    route: { method: 'POST', path: '/templates/generate' }
  },
  {
    name: 'create_director_video',
    title: 'Start Interactive AI Video Director',
    description: 'Starts a custom 5-scene AI Video Director generation pipeline with voice, style, subtitles, music, and optional autoApprove.',
    requiredScope: 'video_director',
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string' },
        aspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'], default: '9:16' },
        resolution: { type: 'string', enum: ['1080p', '4K'], default: '1080p' },
        voiceId: { type: 'string' },
        visualStyle: { type: 'string' },
        language: { type: 'string', default: 'English' },
        musicId: { type: 'string' },
        subtitleStyle: { type: 'string' },
        selectedChannelId: { type: 'string' },
        autoUploadToYouTube: { type: 'boolean', default: false },
        autoApprove: { type: 'boolean', default: false },
        webhookUrl: { type: 'string' }
      }
    },
    route: { method: 'POST', path: '/videos/generate' }
  },
  {
    name: 'approve_director_video',
    title: 'Approve or Refine AI Director Stage',
    description: 'Advances, refines, or cancels an interactive AI Director thread (APPROVE, APPROVE_SCENES, REFINE_STORY, REFINE_SCENES, CANCEL).',
    requiredScope: 'video_director',
    inputSchema: {
      type: 'object',
      required: ['threadId', 'action'],
      properties: {
        threadId: { type: 'string' },
        action: { type: 'string', enum: ['APPROVE', 'APPROVE_SCENES', 'REFINE_STORY', 'REFINE_SCENES', 'CANCEL'] },
        feedback: { type: 'string' },
        editedScenes: { type: 'array', items: { type: 'object' } }
      }
    },
    route: { method: 'POST', path: '/videos/approve' }
  },
  {
    name: 'generate_stock_short',
    title: 'Generate Cloud Stock Studio Short',
    description: 'Dispatches a transient Stock Studio Short render without altering saved 24h autopilot schedule.',
    requiredScope: 'stock_studio',
    inputSchema: {
      type: 'object',
      required: ['topic'],
      properties: {
        topic: { type: 'string' },
        creditMode: { type: 'string', enum: ['bang_credits', 'byok'], default: 'bang_credits' },
        selectedChannelId: { type: 'string' },
        autoUploadToYouTube: { type: 'boolean', default: false }
      }
    },
    route: { method: 'POST', path: '/stock-studio/generate' }
  },
  {
    name: 'enhance_thumbnail_prompt',
    title: 'Enhance Thumbnail Prompt (AI Architect)',
    description: 'Expands a short topic into a high-CTR YouTube thumbnail generation prompt.',
    requiredScope: 'thumbnails',
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], default: '16:9' },
        hasReferenceImage: { type: 'boolean', default: false }
      }
    },
    route: { method: 'POST', path: '/thumbnails/enhance-prompt' }
  },
  {
    name: 'generate_thumbnail',
    title: 'Generate Neural Thumbnail (1K/2K/4K)',
    description: 'Generates a high-CTR thumbnail image using a Bang AI Vision model (check supportedResolutions via list_vision_models first).',
    requiredScope: 'thumbnails',
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        model: { type: 'string', default: 'bang/gpt-image-2.6-ext' },
        prompt: { type: 'string' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K'], default: '2K' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:3', '3:4'], default: '16:9' },
        imageUrl: { type: 'string', description: 'Optional reference image URL for Image-to-Image' },
        webhookUrl: { type: 'string' }
      }
    },
    route: { method: 'POST', path: '/thumbnails/generate' }
  },
  {
    name: 'attach_thumbnail_to_youtube',
    title: 'Attach Thumbnail to YouTube Video',
    description: '1-click sets a generated thumbnail image onto an uploaded YouTube video.',
    requiredScope: 'thumbnails',
    inputSchema: {
      type: 'object',
      required: ['imageUrl'],
      properties: {
        videoId: { type: 'string', description: 'YouTube video ID (e.g. dQw4w9WgXcQ)' },
        youtubeUrl: { type: 'string', description: 'Or full YouTube video/Shorts URL' },
        imageUrl: { type: 'string', description: 'Generated JPEG/PNG HTTPS URL' },
        channelId: { type: 'string' }
      }
    },
    route: { method: 'POST', path: '/thumbnails/attach' }
  },
  {
    name: 'upload_youtube_video',
    title: 'Publish Rendered Video to YouTube',
    description: 'Publishes a rendered Bang AI video or MP4 URL directly to a connected YouTube channel.',
    requiredScope: 'templates',
    inputSchema: {
      type: 'object',
      required: ['videoUrl'],
      properties: {
        videoUrl: { type: 'string' },
        threadId: { type: 'string' },
        channelId: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        privacy: { type: 'string', enum: ['public', 'unlisted', 'private'], default: 'public' }
      }
    },
    route: { method: 'POST', path: '/videos/upload' }
  },
  {
    name: 'bang_ai_chat',
    title: 'Run Bang AI 4.5 Chat Completion',
    description: 'Queries Bang AI 4.5 models (auto, ultra, thinking, search, vision, coder) for viral scripts, hooks, or coding help.',
    requiredScope: 'chat',
    inputSchema: {
      type: 'object',
      required: ['message'],
      properties: {
        message: { type: 'string' },
        model: { type: 'string', default: 'bang-ai-auto' }
      }
    },
    route: { method: 'POST', path: '/chat/completions' }
  },
  {
    name: 'list_jobs',
    title: 'List Recent API Jobs',
    description: 'Lists recent template, AI Director, thumbnail, and Stock Studio jobs for this account.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
        status: { type: 'string' },
        type: { type: 'string' }
      }
    },
    route: { method: 'GET', path: '/jobs', queryFromArgs: true }
  },
  {
    name: 'get_job_status',
    title: 'Poll API Job Status',
    description: 'Polls live completion, MP4/Image URLs, YouTube upload link, or automatic failover/refund state for a jobId.',
    requiredScope: 'jobs',
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: { type: 'string' }
      }
    },
    route: { method: 'GET', pathTemplate: '/jobs/{{jobId}}' }
  },
  {
    name: 'cancel_job',
    title: 'Cancel Active Job',
    description: 'Cancels an active job where supported and applies automatic credit refund rules.',
    requiredScope: 'jobs',
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: { type: 'string' }
      }
    },
    route: { method: 'DELETE', pathTemplate: '/jobs/{{jobId}}' }
  }
];

export const MCP_RESOURCES = [
  {
    uri: 'bangai://docs/llms',
    name: 'Bang AI LLMs Reference',
    description: 'Complete AI-readable index of Bang AI endpoints, scopes, webhooks, and pricing.',
    mimeType: 'text/markdown'
  },
  {
    uri: 'bangai://docs/openapi',
    name: 'Bang AI OpenAPI 3.1 Specification',
    description: 'Full OpenAPI 3.1.0 schema covering every REST API v1 route.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://catalog/templates',
    name: 'Autonomous Video Templates Catalog',
    description: 'Live sanitized list of all 7 autonomous 1080p video templates and costs.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://catalog/models',
    name: 'Bang AI Vision & Chat Models Catalog',
    description: 'Sanitized white-label Bang AI Vision (bang/...) and Chat models with supported resolutions.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://catalog/voices',
    name: 'Bang AI Narrator Voices Catalog',
    description: 'Available studio voice actors and accents.',
    mimeType: 'application/json'
  }
];

export const MCP_PROMPTS = [
  {
    name: 'produce_viral_short',
    description: 'Step-by-step workflow to pick a template, estimate credits, generate a 1080p Short, and poll to completion.',
    arguments: [
      { name: 'topic', description: 'Video topic or story concept', required: true },
      { name: 'templateId', description: 'Preferred template slug (optional)', required: false },
      { name: 'autoUpload', description: 'Set "true" to auto-publish to first connected YouTube channel', required: false }
    ]
  },
  {
    name: 'generate_and_attach_thumbnail',
    description: 'Optimize a prompt with AI Architect, pick a 2K/4K Vision model, render thumbnail, and attach to YouTube.',
    arguments: [
      { name: 'topic', description: 'Video concept or title for thumbnail', required: true },
      { name: 'youtubeVideoId', description: 'Target YouTube video ID or URL (optional)', required: false }
    ]
  },
  {
    name: 'storyboard_director_workflow',
    description: 'Guides an AI agent through interactive AI Video Director creation and stage-by-stage refinement/approval.',
    arguments: [
      { name: 'prompt', description: 'Custom story brief for AI Director', required: true },
      { name: 'aspectRatio', description: '9:16, 16:9, or 1:1', required: false }
    ]
  }
];

function jsonRpcOk(id, result) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function jsonRpcErr(id, code, message, data = undefined) {
  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message, ...(data !== undefined ? { data } : {}) }
  };
}

/**
 * Executes a single JSON-RPC 2.0 MCP message using the injected REST executor & catalog loader.
 */
async function handleSingleMcpMessage(msg, ctx) {
  const { auth, origin, invokeRoute, getCatalogSnapshot } = ctx;
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || !msg.method) {
    return jsonRpcErr(msg?.id, -32600, 'Invalid JSON-RPC 2.0 request.');
  }

  const method = String(msg.method);
  const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
  const isNotification = msg.id === undefined || msg.id === null;

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return isNotification ? null : jsonRpcOk(msg.id, {});
  }

  if (method === 'ping') {
    return jsonRpcOk(msg.id, {});
  }

  if (method === 'initialize') {
    const clientVer = String(params.protocolVersion || '');
    const agreedVer = MCP_PROTOCOL_VERSIONS.includes(clientVer) ? clientVer : MCP_PROTOCOL_VERSIONS[0];
    return jsonRpcOk(msg.id, {
      protocolVersion: agreedVer,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
        prompts: { listChanged: false }
      },
      serverInfo: {
        name: 'Bang AI MCP Server',
        title: 'Bang AI Studio & Video Automation MCP',
        version: '1.1.0'
      },
      instructions: 'Call list_templates or list_vision_models first to inspect live Bang AI pricing and supported resolutions, use estimate_credits for free cost checks, and poll get_job_status until COMPLETED.'
    });
  }

  if (method === 'tools/list') {
    return jsonRpcOk(msg.id, {
      tools: MCP_TOOLS.map(t => ({
        name: t.name,
        title: t.title,
        description: `${t.description} [Scope: ${t.requiredScope}]`,
        inputSchema: t.inputSchema
      }))
    });
  }

  if (method === 'tools/call') {
    const toolName = String(params.name || '').trim();
    const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    const toolDef = MCP_TOOLS.find(t => t.name === toolName);
    if (!toolDef) {
      return jsonRpcErr(msg.id, -32602, `Unknown MCP tool: ${toolName}`);
    }

    let targetPath = toolDef.route.path || '';
    if (toolDef.route.pathTemplate) {
      targetPath = toolDef.route.pathTemplate.replace(/\{\{(\w+)\}\}/g, (_, k) => encodeURIComponent(String(args[k] || '')));
    }
    const query = {};
    if (toolDef.route.queryFromArgs) {
      for (const [k, v] of Object.entries(args)) {
        if (v !== undefined && v !== null && v !== '') {
          query[k === 'query' ? 'q' : k] = String(v);
        }
      }
    }

    const res = await invokeRoute({
      method: toolDef.route.method,
      route: targetPath,
      query,
      body: toolDef.route.method === 'POST' ? args : {},
      auth
    });

    const payload = res?.parsed || {};
    const failed = (res?.statusCode || 500) >= 400 || payload.success === false;
    return jsonRpcOk(msg.id, {
      content: [
        {
          type: 'text',
          text: JSON.stringify(payload, null, 2)
        }
      ],
      structuredContent: payload,
      isError: failed
    });
  }

  if (method === 'resources/list') {
    return jsonRpcOk(msg.id, { resources: MCP_RESOURCES });
  }

  if (method === 'resources/read') {
    const uri = String(params.uri || '').trim();
    const snap = await getCatalogSnapshot();
    if (uri === 'bangai://docs/llms') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'text/markdown', text: generateLlmsTxt(origin, { mcpTools: MCP_TOOLS }) }]
      });
    }
    if (uri === 'bangai://docs/openapi') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(generateOpenApiSpec(origin, snap), null, 2) }]
      });
    }
    if (uri === 'bangai://catalog/templates') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ templates: snap.templates }, null, 2) }]
      });
    }
    if (uri === 'bangai://catalog/models') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ visionModels: snap.visionModels, chatModels: snap.chatModels }, null, 2) }]
      });
    }
    if (uri === 'bangai://catalog/voices') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ voices: snap.voices }, null, 2) }]
      });
    }
    return jsonRpcErr(msg.id, -32002, `Resource not found: ${uri}`);
  }

  if (method === 'prompts/list') {
    return jsonRpcOk(msg.id, { prompts: MCP_PROMPTS });
  }

  if (method === 'prompts/get') {
    const name = String(params.name || '').trim();
    const args = params.arguments || {};
    if (name === 'produce_viral_short') {
      return jsonRpcOk(msg.id, {
        description: 'End-to-end 1080p autonomous Short production workflow',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Use Bang AI MCP tools in order:\n1. Call list_templates and get_account_status.\n2. Pick template "${args.templateId || 'world-mysteries'}" and call estimate_credits.\n3. Call generate_template_short for topic "${args.topic || 'Unsolved deep ocean mystery'}"${args.autoUpload === 'true' ? ' after selecting channelId from list_youtube_channels' : ''}.\n4. Poll get_job_status until COMPLETED and return videoUrl / youtubeUrl.`
            }
          }
        ]
      });
    }
    if (name === 'generate_and_attach_thumbnail') {
      return jsonRpcOk(msg.id, {
        description: 'High-CTR thumbnail workflow with optional YouTube attachment',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `1. Call enhance_thumbnail_prompt with topic "${args.topic || ''}".\n2. Call list_vision_models to pick a model supporting 2K or 4K.\n3. Call generate_thumbnail and poll get_job_status.\n${args.youtubeVideoId ? `4. Call attach_thumbnail_to_youtube for videoId "${args.youtubeVideoId}".` : ''}`
            }
          }
        ]
      });
    }
    if (name === 'storyboard_director_workflow') {
      return jsonRpcOk(msg.id, {
        description: 'Interactive 2-stage AI Video Director workflow',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `1. Call list_voices and list_music_tracks.\n2. Call create_director_video for prompt "${args.prompt || ''}" (${args.aspectRatio || '9:16'}).\n3. Poll get_job_status; when awaiting approval review or call approve_director_video.`
            }
          }
        ]
      });
    }
    return jsonRpcErr(msg.id, -32602, `Prompt not found: ${name}`);
  }

  return jsonRpcErr(msg.id, -32601, `Method not found: ${method}`);
}

export async function handleMcpHttpRequest(event, ctx) {
  const { rateHeaders } = ctx;
  if (event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      headers: rateHeaders,
      body: JSON.stringify({
        name: 'Bang AI MCP Server',
        transport: 'streamable-http',
        protocolVersions: MCP_PROTOCOL_VERSIONS,
        endpoint: '/api/v1/mcp',
        toolsCount: MCP_TOOLS.length,
        resourcesCount: MCP_RESOURCES.length,
        promptsCount: MCP_PROMPTS.length,
        tools: MCP_TOOLS.map(t => ({ name: t.name, scope: t.requiredScope, description: t.description }))
      })
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: rateHeaders,
      body: JSON.stringify({ success: false, error: 'METHOD_NOT_ALLOWED', allowedMethods: ['GET', 'POST', 'OPTIONS'] })
    };
  }

  let body;
  try {
    body = event.body ? JSON.parse(event.body) : null;
  } catch {
    return {
      statusCode: 400,
      headers: rateHeaders,
      body: JSON.stringify(jsonRpcErr(null, -32700, 'Parse error: Invalid JSON payload.'))
    };
  }

  if (Array.isArray(body)) {
    const responses = (await Promise.all(body.map(item => handleSingleMcpMessage(item, ctx)))).filter(Boolean);
    if (responses.length === 0) {
      return { statusCode: 202, headers: rateHeaders, body: '' };
    }
    return { statusCode: 200, headers: rateHeaders, body: JSON.stringify(responses) };
  }

  const response = await handleSingleMcpMessage(body, ctx);
  if (response === null) {
    return { statusCode: 202, headers: rateHeaders, body: '' };
  }
  return { statusCode: 200, headers: rateHeaders, body: JSON.stringify(response) };
}
