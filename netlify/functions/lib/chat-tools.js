// Server-Side Agentic Tool & In-Process Bang AI MCP Executor (Node.js + MongoDB)
// Bridges Chat Mode tool calls directly into Bang AI MCP / REST logic in-memory with zero HTTP loopback hops.

import { findUserByIdentity, resolveUserPlanId, getUserCreditBuckets } from './billing-engine.js';
import { DEFAULT_VOICE_MODEL, resolveVoiceModel, parseAudioTagsFlag } from './voice-tiers.js';
import {
  CORE_TOOL_DEFS,
  PLATFORM_ACTION_TOOL_DEFS,
  AGENTIC_TOOL_DEFS,
  DEFAULT_ENABLED_TOOLS,
  filterEnabledToolDefs,
  selectToolsForTurn,
  isHeavyBridgeTool,
  executeWebSearch,
  executeFetchWebpage,
  buildStudioLaunchResult,
  summarizeToolArgs
} from '../../edge-functions/lib/web-tools.js';

export {
  CORE_TOOL_DEFS,
  PLATFORM_ACTION_TOOL_DEFS,
  AGENTIC_TOOL_DEFS,
  DEFAULT_ENABLED_TOOLS,
  filterEnabledToolDefs,
  selectToolsForTurn,
  isHeavyBridgeTool,
  executeWebSearch,
  executeFetchWebpage,
  buildStudioLaunchResult,
  summarizeToolArgs
};

export async function getUserStudioContextTool(db, { userId, userEmail, scope = 'all' } = {}) {
  if (!db || (!userId && !userEmail)) {
    return { ok: false, error: 'Studio context requires an authenticated Bang AI session with database access.' };
  }

  const normalizedEmail = String(userEmail || '').toLowerCase().trim();
  const userDoc = await findUserByIdentity(db, { userId, email: normalizedEmail }).catch(() => null);
  if (!userDoc) {
    return { ok: false, error: 'Creator account record not found.' };
  }

  const wantAll = !scope || scope === 'all';
  const result = {
    ok: true,
    creatorName: userDoc.name || userDoc.email || 'Creator',
    planId: resolveUserPlanId(userDoc)
  };

  if (wantAll || scope === 'billing') {
    const buckets = getUserCreditBuckets(userDoc);
    result.credits = {
      totalAvailable: buckets.totalAvailable,
      monthlyCredits: buckets.monthlyCredits,
      topupCredits: buckets.topupCredits,
      lifetimeGenerated: userDoc.videosGenerated || 0
    };
  }

  if (wantAll || scope === 'preferences') {
    const us = userDoc.settings || {};
    const mp = userDoc.mcpPreferences || {};
    result.studioProfile = {
      globalVoiceId: us.voiceId || mp.defaultVoiceId || 'adam',
      globalVoiceModel: resolveVoiceModel(us.voiceModel || mp.defaultVoiceModel, us.elevenLabsVoiceId || us.voiceId || mp.defaultVoiceId || 'adam', us.voiceProvider),
      globalEnableAudioTags: parseAudioTagsFlag(us.enableAudioTags ?? mp.defaultEnableAudioTags, true),
      globalVoiceSpeed: us.voiceSpeed ?? mp.defaultVoiceSpeed ?? 1.10,
      globalMusicId: us.musicId || mp.defaultMusicId || 'none',
      globalSubtitlePreset: us.subtitleSettings?.presetId || mp.defaultSubtitleStyle || 'mrbeast-viral',
      globalUploadMode: us.uploadMode || mp.defaultUploadMode || 'standard',
      customizedTemplates: Object.keys(us.templateOverrides || {}),
      templateOverrides: us.templateOverrides || {}
    };
  }

  if (wantAll || scope === 'channels') {
    result.youtubeChannels = (userDoc.youtubeChannels || []).map(ch => ({
      channelId: ch.channelId,
      title: ch.channelTitle || ch.title || 'YouTube Channel',
      isDefault: Boolean(ch.isDefault),
      defaultPrivacy: ch.defaultPrivacy || 'public',
      connected: !ch.tokens?.needsReconnect && Boolean(ch.tokens?.refreshToken)
    }));
  }

  if (wantAll || scope === 'sheets') {
    const sheets = Array.isArray(userDoc.sheets) ? userDoc.sheets : [];
    result.googleSheets = sheets.map(s => ({
      sheetId: s.sheetId || s.spreadsheetId,
      name: s.sheetName || s.title || 'Sheet',
      isDefault: Boolean(s.isDefault)
    }));
    if (result.googleSheets.length === 0 && userDoc.googleSheets?.connected) {
      result.googleSheets.push({
        sheetId: userDoc.googleSheets.spreadsheetId || 'primary',
        name: 'Production Log',
        isDefault: true
      });
    }
  }

  if (wantAll || scope === 'recent_threads') {
    const ownerOr = [
      ...(userId ? [{ userId }] : []),
      ...(normalizedEmail ? [{ userEmail: normalizedEmail }, { email: normalizedEmail }] : [])
    ];
    const recent = await db.collection('threads')
      .find(ownerOr.length > 0 ? { $or: ownerOr } : {})
      .sort({ updatedAt: -1 })
      .limit(8)
      .toArray()
      .catch(() => []);
    result.recentCreations = recent.map(t => ({
      threadId: t.threadId,
      title: t.title || t.rawUserInput || 'Untitled',
      mode: t.mode || 'VIDEO',
      status: t.status || 'UNKNOWN',
      youtubeUrl: t.youtubeUrl || t.story?.youtubeUrl || null,
      updatedAt: t.updatedAt || null
    }));
  }

  return result;
}

function compactArrayItems(arr, maxItems = 15) {
  if (!Array.isArray(arr)) return arr;
  return arr.slice(0, maxItems).map(item => {
    if (!item || typeof item !== 'object') return item;
    const copy = { ...item };
    // Drop bulky preview blobs / base64 in LLM tool observations while keeping URLs & IDs intact
    if (typeof copy.base64 === 'string') delete copy.base64;
    if (typeof copy.audioBase64 === 'string') delete copy.audioBase64;
    if (typeof copy.prompt === 'string' && copy.prompt.length > 420) copy.prompt = `${copy.prompt.slice(0, 420)}...`;
    if (typeof copy.description === 'string' && copy.description.length > 320) copy.description = `${copy.description.slice(0, 320)}...`;
    return copy;
  });
}

function compactToolResult(data, preserveWorkflow = false) {
  if (!data || typeof data !== 'object') return data;
  if (preserveWorkflow) return data;
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (Array.isArray(v)) {
      out[k] = compactArrayItems(v, k === 'scenes' || k === 'facts' ? 12 : 16);
    } else if (v && typeof v === 'object' && k === 'memory') {
      out[k] = {
        ...v,
        facts: compactArrayItems(v.facts, 20),
        recentThreadSummaries: compactArrayItems(v.recentThreadSummaries, 6)
      };
    } else {
      out[k] = v;
    }
  }
  const serialized = JSON.stringify(out);
  if (serialized.length <= 10500) return out;
  // Tighter list cap if payload exceeded 10.5KB
  for (const [k, v] of Object.entries(out)) {
    if (Array.isArray(v) && v.length > 8) out[k] = v.slice(0, 8);
  }
  return out;
}

function buildActionCardForMcpResult(mcpToolName, args, data = {}) {
  if (!data || typeof data !== 'object') return null;

  if (mcpToolName === 'generate_thumbnail' && (data.success || data.jobId || data.resultUrl || data.imageUrl)) {
    return {
      target: 'thumbnail_studio',
      route: '#/thumbnail-studio',
      title: args.prompt ? `Thumbnail: ${String(args.prompt).slice(0, 48)}` : 'Generated Neural Thumbnail',
      prompt: args.prompt || '',
      jobId: data.jobId || data.taskId || null,
      status: data.status || (data.resultUrl || data.imageUrl ? 'COMPLETED' : 'QUEUED'),
      imageUrl: data.resultUrl || data.imageUrl || null,
      creditCost: data.creditCost ?? null,
      model: data.model || args.model || ''
    };
  }

  if ((mcpToolName === 'enhance_thumbnail_prompt' || mcpToolName === 'craft_thumbnail_from_video') && (data.enhancedPrompt || data.thumbnailPrompt)) {
    const promptTxt = data.thumbnailPrompt || data.enhancedPrompt || '';
    return {
      target: 'thumbnail_studio',
      route: '#/thumbnail-studio',
      title: args.title ? `Thumbnail Concept: ${String(args.title).slice(0, 44)}` : 'Crafted Thumbnail Prompt',
      prompt: promptTxt,
      aspectRatio: data.aspectRatio || args.aspectRatio || '16:9'
    };
  }

  if (mcpToolName === 'attach_thumbnail_to_youtube' && data.success) {
    return {
      target: 'thumbnail_studio',
      route: '#/thumbnail-studio',
      title: 'Thumbnail Attached to YouTube',
      status: 'COMPLETED',
      youtubeUrl: data.youtubeUrl || null,
      imageUrl: args.imageUrl || null,
      creditCost: data.creditCost ?? null
    };
  }

  if ((mcpToolName === 'generate_template_short' || mcpToolName === 'generate_stock_short') && (data.jobId || data.threadId || data.success)) {
    return {
      target: mcpToolName === 'generate_stock_short' ? 'stock_studio' : 'template_studio',
      route: mcpToolName === 'generate_stock_short' ? '#/stock-studio' : '#/templates',
      title: args.topic ? `${args.templateId || 'Short'}: ${String(args.topic).slice(0, 42)}` : '1080p AI Short Queued',
      prompt: args.topic || '',
      jobId: data.jobId || data.taskId || null,
      threadId: data.threadId || null,
      status: data.status || 'QUEUED',
      videoUrl: data.videoUrl || null,
      youtubeUrl: data.youtubeUrl || null,
      creditCost: data.creditCost ?? null
    };
  }

  if ((mcpToolName === 'create_director_video' || mcpToolName === 'approve_director_video') && (data.threadId || data.jobId || data.success)) {
    return {
      target: 'video_studio',
      route: '#/dashboard',
      title: args.prompt ? `AI Director: ${String(args.prompt).slice(0, 44)}` : 'AI Video Director Pipeline',
      prompt: args.prompt || '',
      threadId: data.threadId || args.threadId || null,
      jobId: data.jobId || null,
      status: data.status || 'PROCESSING',
      videoUrl: data.videoUrl || null,
      youtubeUrl: data.youtubeUrl || null,
      creditCost: data.creditCost ?? null
    };
  }

  if (mcpToolName === 'upload_youtube_video' && data.success) {
    return {
      target: 'video_studio',
      route: '#/dashboard',
      title: args.title ? `Uploaded: ${String(args.title).slice(0, 46)}` : 'Published to YouTube',
      status: 'COMPLETED',
      youtubeUrl: data.youtubeUrl || null,
      videoUrl: args.videoUrl || null
    };
  }

  if ((mcpToolName === 'preview_voice' || mcpToolName === 'preview_subtitle') && (data.audioUrl || data.streamUrl || data.videoUrl || data.jobId)) {
    return {
      target: 'video_studio',
      route: '#/design-studio',
      title: mcpToolName === 'preview_voice' ? `Voice Preview (${data.voiceId || args.voiceId || 'Narrator'})` : 'Kinetic Subtitle Preview',
      status: data.status || 'PROCESSING',
      jobId: data.jobId || null,
      audioUrl: data.audioUrl || data.streamUrl || null,
      videoUrl: data.videoUrl || null
    };
  }

  if (mcpToolName === 'get_job_status' && (data.videoUrl || data.imageUrl || data.youtubeUrl)) {
    return {
      target: data.type === 'thumbnail' ? 'thumbnail_studio' : 'video_studio',
      route: data.type === 'thumbnail' ? '#/thumbnail-studio' : '#/dashboard',
      title: data.title || `Job ${data.jobId || ''}`,
      jobId: data.jobId || null,
      threadId: data.threadId || null,
      status: data.status || 'COMPLETED',
      imageUrl: data.imageUrl || null,
      videoUrl: data.videoUrl || null,
      youtubeUrl: data.youtubeUrl || null
    };
  }

  return null;
}

export async function executeServerTool({
  db,
  userId,
  userEmail,
  rawToken = '',
  origin = 'https://bangai.netlify.app',
  mcpInvoker = null,
  name,
  args = {}
}) {
  const toolName = String(name || '').trim();
  const parsedArgs = typeof args === 'string'
    ? (() => { try { return JSON.parse(args); } catch { return {}; } })()
    : (args || {});

  if (toolName === 'web_search') {
    const data = await executeWebSearch(parsedArgs.query || '', parsedArgs.max_results || 5);
    return { ok: true, data, webSearch: data.results?.length ? { query: data.query, results: data.results } : null };
  }
  if (toolName === 'fetch_webpage') {
    const data = await executeFetchWebpage(parsedArgs.url || '');
    return { ok: Boolean(data.ok), data };
  }
  if (toolName === 'prepare_studio_launch') {
    const data = buildStudioLaunchResult(parsedArgs);
    return { ok: true, data, launchCard: data.launchCard };
  }
  if (toolName === 'get_user_studio_context') {
    const data = await getUserStudioContextTool(db, { userId, userEmail, scope: parsedArgs.scope || 'all' });
    return { ok: Boolean(data.ok), data };
  }

  const runMcp = async (mcpName, mcpArgs = {}, opts = {}) => {
    if (typeof mcpInvoker !== 'function') {
      return { ok: false, data: { error: `MCP executor unavailable for "${mcpName}".` } };
    }
    const exec = await mcpInvoker(mcpName, mcpArgs, { db, rawToken, origin });
    const rawData = exec?.payload || {};
    const compactData = compactToolResult(rawData, Boolean(opts.preserveWorkflow));
    const actionCard = buildActionCardForMcpResult(mcpName, mcpArgs, rawData);
    return {
      ok: Boolean(exec?.ok),
      data: compactData,
      ...(actionCard ? { launchCard: actionCard } : {})
    };
  };

  if (toolName === 'bangai_workspace') {
    const section = String(parsedArgs.section || 'overview').toLowerCase().trim();
    if (section === 'overview') {
      const [ctx, latest] = await Promise.all([
        getUserStudioContextTool(db, { userId, userEmail, scope: 'all' }),
        typeof mcpInvoker === 'function' ? mcpInvoker('get_latest_assets', {}, { db, rawToken, origin }).catch(() => null) : Promise.resolve(null)
      ]);
      const latestData = latest?.payload || {};
      return {
        ok: Boolean(ctx.ok || latestData.success),
        data: compactToolResult({
          ...ctx,
          latestVideo: latestData.latestVideo || null,
          latestThumbnail: latestData.latestThumbnail || null,
          activeSchedulesCount: latestData.activeSchedulesCount ?? undefined
        })
      };
    }
    const sectionMap = {
      latest_assets: ['get_latest_assets', {}],
      jobs: ['list_jobs', { limit: parsedArgs.limit || 20, status: parsedArgs.status, type: parsedArgs.type, source: parsedArgs.source, query: parsedArgs.query }],
      job_status: ['get_job_status', { jobId: parsedArgs.jobId || '' }],
      templates: ['list_templates', {}],
      models: ['list_vision_models', { mode: parsedArgs.mode || 'all', resolution: parsedArgs.resolution, query: parsedArgs.query, limit: parsedArgs.limit || 20 }],
      voices: ['list_voices', {
        language: parsedArgs.language,
        query: parsedArgs.query,
        provider: parsedArgs.provider,
        tier: parsedArgs.tier,
        gender: parsedArgs.gender,
        accent: parsedArgs.accent,
        offset: parsedArgs.offset,
        limit: parsedArgs.limit || 25
      }],
      music: ['list_music_tracks', { query: parsedArgs.query }],
      subtitles: ['list_subtitle_presets', {}],
      channels: ['list_youtube_channels', {}],
      youtube_videos: ['list_uploaded_youtube_videos', {}],
      schedules: ['list_autopilot_schedules', {}],
      usage: ['get_usage_summary', {}],
      preferences: ['get_creator_preferences', {}],
      docs: ['search_bang_ai_docs', { query: parsedArgs.query || '' }]
    };
    const mapped = sectionMap[section];
    if (!mapped) {
      return { ok: false, data: { error: `Unknown workspace section "${section}".` } };
    }
    return runMcp(mapped[0], mapped[1]);
  }

  if (toolName === 'bangai_memory') {
    const act = String(parsedArgs.action || 'get').toLowerCase().trim();
    if (act === 'get') return runMcp('get_chat_memory', {});
    return runMcp('manage_chat_memory', parsedArgs);
  }

  if (toolName === 'bangai_estimate_credits') {
    return runMcp('estimate_credits', parsedArgs);
  }

  if (toolName === 'bangai_create_short') {
    const pipe = String(parsedArgs.pipeline || 'template').toLowerCase().trim();
    if (pipe === 'stock_studio' || pipe === 'stock') {
      return runMcp('generate_stock_short', parsedArgs);
    }
    return runMcp('generate_template_short', {
      ...parsedArgs,
      templateId: parsedArgs.templateId || 'world-mysteries'
    });
  }

  if (toolName === 'bangai_director_video') {
    const act = String(parsedArgs.action || 'create').toLowerCase().trim();
    if (act === 'create' || !parsedArgs.threadId) {
      return runMcp('create_director_video', parsedArgs);
    }
    const actionMap = {
      approve: 'APPROVE',
      approve_scenes: 'APPROVE_SCENES',
      refine_story: 'REFINE_STORY',
      refine_scenes: 'REFINE_SCENES',
      cancel: 'CANCEL'
    };
    return runMcp('approve_director_video', {
      threadId: parsedArgs.threadId,
      action: actionMap[act] || String(parsedArgs.action || 'APPROVE').toUpperCase(),
      feedback: parsedArgs.feedback,
      editedScenes: parsedArgs.editedScenes
    });
  }

  if (toolName === 'bangai_thumbnail') {
    const act = String(parsedArgs.action || 'generate').toLowerCase().trim();
    const map = {
      enhance_prompt: 'enhance_thumbnail_prompt',
      craft_from_video: 'craft_thumbnail_from_video',
      generate: 'generate_thumbnail',
      attach_to_youtube: 'attach_thumbnail_to_youtube'
    };
    const mcpName = map[act];
    if (!mcpName) return { ok: false, data: { error: `Unsupported bangai_thumbnail action "${act}".` } };
    return runMcp(mcpName, parsedArgs);
  }

  if (toolName === 'bangai_audio_preview') {
    const act = String(parsedArgs.action || 'preview_voice').toLowerCase().trim();
    const map = {
      preview_voice: 'preview_voice',
      preview_subtitle: 'preview_subtitle',
      upload_custom_music: 'upload_custom_music'
    };
    const mcpName = map[act];
    if (!mcpName) return { ok: false, data: { error: `Unsupported bangai_audio_preview action "${act}".` } };
    return runMcp(mcpName, parsedArgs);
  }

  if (toolName === 'bangai_publish_and_jobs') {
    const act = String(parsedArgs.action || '').toLowerCase().trim();
    const map = {
      upload_youtube_video: 'upload_youtube_video',
      cancel_job: 'cancel_job',
      save_creator_preferences: 'save_creator_preferences',
      build_n8n_workflow: 'build_n8n_workflow'
    };
    const mcpName = map[act];
    if (!mcpName) return { ok: false, data: { error: `Unsupported bangai_publish_and_jobs action "${act}".` } };
    return runMcp(mcpName, parsedArgs, { preserveWorkflow: mcpName === 'build_n8n_workflow' });
  }

  // Fallback pass-through: allow calling any raw native MCP tool name directly if emitted
  if (typeof mcpInvoker === 'function') {
    return runMcp(toolName, parsedArgs, { preserveWorkflow: toolName === 'build_n8n_workflow' });
  }

  return { ok: false, data: { error: `Unknown tool "${toolName}"` } };
}
