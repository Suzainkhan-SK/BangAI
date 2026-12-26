// Pure-ESM Web & Unified Bang AI MCP Tool Definitions and Edge Executors
// Safe for BOTH Netlify Edge (Deno) and Netlify Serverless Functions (Node.js)

export const CORE_TOOL_DEFS = [
  {
    name: 'web_search',
    description:
      'Search the live web for up-to-date news, facts, software documentation, latest library/API releases, pricing, YouTube trends, or real-world events.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Focused search query (3-10 words).' },
        max_results: { type: 'number', description: 'Number of results (1-8, default 5).' }
      },
      required: ['query']
    }
  },
  {
    name: 'fetch_webpage',
    description: 'Fetch and extract readable plain text content from a public http/https webpage URL.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full public https:// or http:// URL.' }
      },
      required: ['url']
    }
  },
  {
    name: 'bangai_workspace',
    description:
      'Inspect the user Bang AI workspace & live catalogs in one fast call: overview (credits/channels/recent threads), latest_assets, jobs, job_status (pass jobId), templates, models (vision + resolutions/prices), voices, music, subtitles, channels, youtube_videos, schedules, usage, preferences, or docs.',
    parameters: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: [
            'overview', 'latest_assets', 'jobs', 'job_status', 'templates',
            'models', 'voices', 'music', 'subtitles', 'channels',
            'youtube_videos', 'schedules', 'usage', 'preferences', 'docs'
          ],
          description: 'Which workspace state or Bang AI catalog to inspect.'
        },
        query: { type: 'string', description: 'Search keyword for models/voices/music/jobs/docs.' },
        jobId: { type: 'string', description: 'Specific jobId, threadId, or thumb_id when section=job_status.' },
        language: { type: 'string', description: 'Language filter when section=voices (e.g. Hindi, English, Spanish, Arabic).' },
        provider: { type: 'string', description: 'Optional provider filter (e.g. azure, studio for section=voices).' },
        tier: { type: 'string', enum: ['free', 'starter', 'pro', 'vip'], description: 'Optional tier filter when section=voices.' },
        gender: { type: 'string', description: 'Optional gender filter when section=voices (e.g. Male, Female).' },
        accent: { type: 'string', description: 'Optional accent filter when section=voices (e.g. american, british, indian).' },
        offset: { type: 'number', description: 'Optional pagination offset when browsing full catalogs (e.g. voices).' },
        mode: { type: 'string', enum: ['all', 'text-to-image', 'image-to-image'], description: 'Filter for section=models.' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K'], description: 'Filter for section=models.' },
        type: { type: 'string', description: 'Filter for section=jobs (all, video, template, video_director, thumbnail, stock_studio).' },
        limit: { type: 'number', description: 'Optional result count cap (default 20).' }
      },
      required: ['section']
    }
  },
  {
    name: 'bangai_memory',
    description:
      'Read or update the user persistent cross-session Bang AI memory profile (remember preferences/niche/style facts, edit/remove facts, delete conversation recaps, or update custom instructions).',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['get', 'add', 'update', 'delete_fact', 'delete_recap', 'set_instructions', 'clear_all'],
          description: 'Memory operation.'
        },
        text: { type: 'string', description: 'Fact text to remember or updated fact text.' },
        factId: { type: 'string', description: 'Fact ID when updating or deleting.' },
        recapId: { type: 'string', description: 'Conversation recap threadId to delete.' },
        customInstructions: { type: 'string', description: 'Global persona/style instructions (up to 1200 chars).' },
        enabled: { type: 'boolean', description: 'Toggle automatic memory.' },
        category: { type: 'string', enum: ['identity', 'channel', 'niche', 'preference', 'workflow', 'general'] }
      },
      required: ['action']
    }
  },
  {
    name: 'prepare_studio_launch',
    description:
      'Create an interactive 1-click Studio Launch card so the user can open Bang AI Video Studio, Thumbnail Studio, or Template Studio with a pre-filled prompt instead of queuing a job immediately.',
    parameters: {
      type: 'object',
      properties: {
        target: { type: 'string', enum: ['video_studio', 'thumbnail_studio', 'template_studio'] },
        title: { type: 'string', description: 'Short headline (3-8 words).' },
        prompt: { type: 'string', description: 'Ready-to-run prompt pre-filled in that Studio.' }
      },
      required: ['target', 'title', 'prompt']
    }
  }
];

export const PLATFORM_ACTION_TOOL_DEFS = [
  {
    name: 'bangai_estimate_credits',
    description: 'Calculate exact Bang Credit cost and balance sufficiency before running any video or thumbnail generation (zero cost).',
    parameters: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['template', 'video_director', 'thumbnail', 'thumbnail_attach', 'stock_studio', 'chat'] },
        templateId: { type: 'string', description: 'Template slug e.g. world-mysteries, what-actually-happens, could-you-survive, kannada-survival-science, kannada-epic-mythology, islamic-stories-60s, 3am-horror.' },
        model: { type: 'string', description: 'Bang AI Vision model ID e.g. bang/gpt-image-2.6-ext.' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K', '1080p', '4K_VIDEO'] },
        paidVoice: { type: 'boolean' }
      },
      required: ['type']
    }
  },
  {
    name: 'bangai_create_short',
    description:
      'Generate and queue an autonomous 1080p vertical Short via one of Bang AI 11 Templates OR Cloud Stock Studio, optionally auto-uploading to YouTube. Check templates/voices/channels via bangai_workspace first if unsure.',
    parameters: {
      type: 'object',
      properties: {
        pipeline: { type: 'string', enum: ['template', 'stock_studio'], default: 'template' },
        templateId: { type: 'string', description: 'Required for template pipeline e.g. world-mysteries, what-actually-happens (English 45s 3D Simulation; random or custom only), could-you-survive (English 45s 3D Tactical Survival; random or custom only), kannada-survival-science (Pure Kannada 45s 3D Simulation; random or custom only), kannada-epic-mythology (Pure Kannada 45s 3D Epic Mythology; random or custom only), last-24-hours, 3am-horror, time-travel-influencer, family-micro-drama, islamic-stories-hindi, islamic-stories-60s.' },
        storyMode: { type: 'string', enum: ['random', 'custom'], description: 'Mode selector (what-actually-happens, could-you-survive, kannada-survival-science, and kannada-epic-mythology use random library or custom topic; no series mode).' },
        topic: { type: 'string', description: 'Video topic or story concept (required for custom/standard modes; optional when storyMode is "random" on random-library templates).' },
        voiceId: { type: 'string', description: 'Verified voiceId from bangai_workspace.' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Studio voice synthesis model (default elevenlabs-v4 with Expressive Audio Tags).' },
        enableAudioTags: { type: 'boolean', default: true, description: 'Enable expressive inline audio tags like [whispering], [tense], [excited] (supported by elevenlabs-v4 and elevenlabs-v3). Automatically stripped from subtitles.' },
        voiceSpeed: { type: 'number', description: '0.50 to 4.00.' },
        subtitleStyle: { type: 'string', description: 'Preset slug from bangai_workspace subtitles (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop).' },
        subtitleSettings: { type: 'object', description: 'Optional custom kinetic subtitle config (supports position: "lower-middle" for Zack D. Films Shorts Safe Zone).' },
        musicId: { type: 'string', description: 'Track ID from bangai_workspace music or "none".' },
        uploadMode: { type: 'string', enum: ['standard', 'remix_ready'] },
        autoUploadToYouTube: { type: 'boolean' },
        selectedChannelId: { type: 'string' },
        youtubePrivacy: { type: 'string', enum: ['public', 'unlisted', 'private'] }
      },
      required: []
    }
  },
  {
    name: 'bangai_director_video',
    description:
      'Start a custom 5-scene AI Video Director project OR approve/refine/cancel an active Director thread (APPROVE, APPROVE_SCENES, REFINE_STORY, REFINE_SCENES, CANCEL).',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['create', 'approve', 'approve_scenes', 'refine_story', 'refine_scenes', 'cancel'], default: 'create' },
        prompt: { type: 'string', description: 'Creative story/video prompt (required when action=create).' },
        threadId: { type: 'string', description: 'Existing threadId when approving, refining, or cancelling.' },
        feedback: { type: 'string', description: 'Revision feedback when refining.' },
        aspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'] },
        resolution: { type: 'string', enum: ['1080p', '4K'] },
        voiceId: { type: 'string' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4' },
        enableAudioTags: { type: 'boolean', default: true },
        voiceSpeed: { type: 'number' },
        visualStyle: { type: 'string' },
        language: { type: 'string' },
        subtitleStyle: { type: 'string', description: 'Preset slug from bangai_workspace subtitles (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop).' },
        subtitleSettings: { type: 'object', description: 'Optional custom kinetic subtitle config (supports position: "lower-middle" Shorts Safe Zone).' },
        musicId: { type: 'string' },
        uploadMode: { type: 'string', enum: ['standard', 'remix_ready'] },
        autoApprove: { type: 'boolean' },
        autoUploadToYouTube: { type: 'boolean' },
        selectedChannelId: { type: 'string' },
        privacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'] }
      }
    }
  },
  {
    name: 'bangai_thumbnail',
    description:
      'Execute Thumbnail Studio MCP actions: enhance_prompt (expand short idea with adaptive style), craft_from_video (turn video title/scenes into thumbnail concept), generate (render 1K/2K/4K image via bang/... Vision model), or attach_to_youtube.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['enhance_prompt', 'craft_from_video', 'generate', 'attach_to_youtube'] },
        prompt: { type: 'string', description: 'Concept or detailed image prompt.' },
        model: { type: 'string', description: 'Verified bang/... Vision model ID from bangai_workspace section=models.' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K'] },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:3', '3:4'] },
        styleId: { type: 'string', enum: ['auto', 'viral-high-ctr', 'cinematic-epic', 'minimalist-clean', 'dark-mystery', 'tech-cyber', '3d-render', 'no-text-pure'] },
        isShort: { type: 'boolean' },
        imageUrl: { type: 'string', description: 'Reference HTTPS URL (for I2I generate) OR generated image URL (for attach_to_youtube).' },
        title: { type: 'string', description: 'Video title for craft_from_video.' },
        youtubeDescription: { type: 'string', description: 'Video summary/description for craft_from_video.' },
        scenes: { type: 'array', items: { type: 'object' }, description: 'Video scenes for craft_from_video.' },
        videoId: { type: 'string', description: 'YouTube videoId for attach_to_youtube.' },
        youtubeUrl: { type: 'string', description: 'Full YouTube URL for attach_to_youtube.' },
        channelId: { type: 'string' }
      },
      required: ['action']
    }
  },
  {
    name: 'bangai_audio_preview',
    description:
      'Synthesize or poll a narrator voice audio preview (preview_voice) OR render/poll a real 9:16 kinetic subtitle MP4 preview clip (preview_subtitle).',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['preview_voice', 'preview_subtitle'] },
        voiceId: { type: 'string' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4' },
        enableAudioTags: { type: 'boolean', default: true },
        text: { type: 'string', description: 'Caption or spoken line to preview (supports [whispering], [tense] audio tags when previewing voice; tags stripped on subtitle text).' },
        speed: { type: 'number' },
        subtitleStyle: { type: 'string', description: 'Preset ID (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop, ali-abdaal).' },
        subtitleSettings: { type: 'object', description: 'Custom subtitle settings object (supports position: "lower-middle" for Zack D. Films Shorts Safe Zone, wordSpacing, fontFamily, colors).' },
        aspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'] },
        voiceSpeed: { type: 'number' },
        jobId: { type: 'string', description: 'Existing jobId to poll completion.' }
      },
      required: ['action']
    }
  },
  {
    name: 'bangai_publish_and_jobs',
    description:
      'Publish a rendered video URL to YouTube (upload_youtube_video), cancel an active job (cancel_job), save creator defaults (save_creator_preferences), or generate an import-ready n8n workflow JSON (build_n8n_workflow).',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['upload_youtube_video', 'cancel_job', 'save_creator_preferences', 'build_n8n_workflow'] },
        videoUrl: { type: 'string' },
        threadId: { type: 'string' },
        jobId: { type: 'string' },
        channelId: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        privacy: { type: 'string', enum: ['public', 'unlisted', 'private'] },
        goal: { type: 'string', enum: ['daily_shorts', 'thumbnail_attach'] },
        templateId: { type: 'string', description: 'Target template slug (used both for build_n8n_workflow AND for scoping save_creator_preferences to 1 template only).' },
        resetTemplateToGlobal: { type: 'boolean', description: 'When saving preferences with templateId, reset that template back to Global Studio.' },
        syncAllToGlobal: { type: 'boolean', description: 'When saving preferences, apply Global Studio defaults across all templates.' },
        autoUploadToYouTube: { type: 'boolean' },
        model: { type: 'string' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K'] },
        preferredLanguage: { type: 'string' },
        niche: { type: 'string' },
        defaultTemplateId: { type: 'string' },
        defaultVoiceId: { type: 'string' },
        defaultVoiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'] },
        defaultEnableAudioTags: { type: 'boolean' },
        defaultVoiceSpeed: { type: 'number' },
        defaultSubtitleStyle: { type: 'string', description: 'Default subtitle preset slug (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop).' },
        defaultSubtitleSettings: { type: 'object', description: 'Optional default subtitle settings JSON (supports position: "lower-middle" Shorts Safe Zone).' },
        defaultMusicId: { type: 'string' },
        defaultMusicVolume: { type: 'number' },
        defaultUploadMode: { type: 'string', enum: ['standard', 'remix_ready'] },
        defaultPrivacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'] },
        notes: { type: 'string' }
      },
      required: ['action']
    }
  }
];

export const AGENTIC_TOOL_DEFS = [...CORE_TOOL_DEFS, ...PLATFORM_ACTION_TOOL_DEFS];

export const DEFAULT_ENABLED_TOOLS = AGENTIC_TOOL_DEFS.map(t => t.name);

const HEAVY_BRIDGE_TOOL_NAMES = new Set([
  'bangai_create_short',
  'bangai_director_video',
  'bangai_thumbnail',
  'bangai_audio_preview',
  'bangai_publish_and_jobs',
  'generate_template_short',
  'create_director_video',
  'approve_director_video',
  'generate_stock_short',
  'enhance_thumbnail_prompt',
  'craft_thumbnail_from_video',
  'generate_thumbnail',
  'attach_thumbnail_to_youtube',
  'upload_youtube_video',
  'preview_voice',
  'preview_subtitle',
  'upload_custom_music',
  'cancel_job'
]);

export function isHeavyBridgeTool(name = '') {
  return HEAVY_BRIDGE_TOOL_NAMES.has(String(name || '').trim());
}

const PLATFORM_INTENT_RE = /\b(video|short|shorts|reel|reels|template|templates|director|stock.?studio|thumbnail|thumbnails|thumb|cover|poster|youtube|yt|channel|channels|voice|voices|narrator|subtitle|subtitles|caption|captions|music|bgm|soundtrack|track|credit|credits|cost|price|estimate|job|jobs|status|render|generate|create|make|craft|publish|upload|attach|approve|refine|cancel|autopilot|schedule|schedules|n8n|workflow|automation|preference|preferences|bang\s?ai|studio|preview|audition|mcp|usage|asset|assets|world.?mysteries|3.?am|horror|islamic|micro.?drama|time.?travel|24.?hours|1080p|4k|2k|9:16|16:9|run it|do it|go ahead)\b/i;

export function filterEnabledToolDefs(enabledNames = null) {
  if (!Array.isArray(enabledNames) || enabledNames.length === 0) return AGENTIC_TOOL_DEFS;
  const allow = new Set(enabledNames.map(n => String(n).trim()).filter(Boolean));
  // Treat legacy get_user_studio_context as permission for unified bangai_workspace + core
  if (allow.has('get_user_studio_context')) {
    allow.add('bangai_workspace');
    allow.add('bangai_memory');
  }
  return AGENTIC_TOOL_DEFS.filter(t => allow.has(t.name));
}

export function selectToolsForTurn({ enabledTools = null, message = '', messages = [], webSearch = false, hasImages = false } = {}) {
  const pool = filterEnabledToolDefs(enabledTools);
  if (pool.length === 0) return [];

  const recentParts = [String(message || '')];
  if (Array.isArray(messages)) {
    for (const m of messages.slice(-6)) {
      if (!m) continue;
      if (typeof m.content === 'string') recentParts.push(m.content.slice(0, 400));
      else if (Array.isArray(m.content)) {
        const txt = m.content.find(c => c?.type === 'text')?.text;
        if (txt) recentParts.push(String(txt).slice(0, 400));
      }
    }
  }
  const combined = recentParts.join('\n');
  const needsPlatformTools = Boolean(hasImages || PLATFORM_INTENT_RE.test(combined));
  if (needsPlatformTools) return pool;

  const coreNames = new Set(CORE_TOOL_DEFS.map(t => t.name));
  const corePool = pool.filter(t => coreNames.has(t.name));
  return corePool.length > 0 ? corePool : pool;
}

function decodeXmlEntities(str = '') {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXmlEntities(m[1]) : '';
}

function parseRssItems(xml = '', sourceName = 'Web', maxItems = 6) {
  const items = [];
  const itemMatches = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const itemXml of itemMatches) {
    if (items.length >= maxItems) break;
    const title = extractXmlTag(itemXml, 'title');
    let url = extractXmlTag(itemXml, 'link');
    const description = extractXmlTag(itemXml, 'description');
    const pubDate = extractXmlTag(itemXml, 'pubDate');
    if (!url) {
      const guidMatch = itemXml.match(/<guid[^>]*>(https?:\/\/[^<]+)<\/guid>/i);
      if (guidMatch) url = guidMatch[1].trim();
    }
    if (title && url && /^https?:\/\//i.test(url)) {
      items.push({
        title: title.slice(0, 160),
        url,
        snippet: description.slice(0, 320),
        source: sourceName,
        publishedAt: pubDate || null
      });
    }
  }
  return items;
}

export async function executeWebSearch(query, maxResults = 5, timeoutMs = 4500) {
  const cleanQuery = String(query || '').trim();
  const limit = Math.max(1, Math.min(8, Number(maxResults) || 5));
  if (!cleanQuery) {
    return { query: '', results: [], summary: 'Empty search query.' };
  }

  const headers = {
    'User-Agent': 'BangAI-Search/2.0 (+https://bangai.netlify.app)',
    'Accept': 'application/rss+xml, application/xml, application/json, text/xml;q=0.9'
  };

  const fetchRss = async (url, label) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return [];
    const txt = await r.text();
    return parseRssItems(txt, label, limit);
  };

  const fetchWiki = async () => {
    const u = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&srlimit=3&utf8=1&format=json`;
    const r = await fetch(u, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return [];
    const j = await r.json();
    return (j?.query?.search || []).map(item => ({
      title: String(item.title || '').trim(),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title || '').replace(/\s+/g, '_'))}`,
      snippet: decodeXmlEntities(item.snippet || ''),
      source: 'Wikipedia',
      publishedAt: item.timestamp || null
    }));
  };

  const settled = await Promise.allSettled([
    fetchRss(`https://www.bing.com/search?q=${encodeURIComponent(cleanQuery)}&format=rss`, 'Bing Search'),
    fetchRss(`https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-US&gl=US&ceid=US:en`, 'Google News'),
    fetchWiki()
  ]);

  const seenUrls = new Set();
  const combined = [];
  for (const s of settled) {
    if (s.status !== 'fulfilled' || !Array.isArray(s.value)) continue;
    for (const item of s.value) {
      if (!item?.url) continue;
      const key = item.url.replace(/#.*$/, '').toLowerCase();
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      combined.push(item);
      if (combined.length >= limit) break;
    }
    if (combined.length >= limit) break;
  }

  return {
    query: cleanQuery,
    results: combined,
    totalFound: combined.length
  };
}

function isPublicHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'Only http/https URLs are permitted' };
    const host = (u.hostname || '').toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '[::1]' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^fc00:|^fe80:|^::1$/i.test(host)
    ) {
      return { ok: false, reason: 'Private/local network addresses are blocked' };
    }
    return { ok: true, url: u.toString() };
  } catch {
    return { ok: false, reason: 'Malformed URL' };
  }
}

export async function executeFetchWebpage(rawUrl, timeoutMs = 4500) {
  const check = isPublicHttpUrl(rawUrl);
  if (!check.ok) {
    return { ok: false, url: String(rawUrl || ''), error: check.reason };
  }

  try {
    const res = await fetch(check.url, {
      headers: {
        'User-Agent': 'BangAI-Reader/1.0 (+https://bangai.netlify.app)',
        'Accept': 'text/html, text/plain, application/json, application/xml;q=0.9'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (!res.ok) {
      return { ok: false, url: check.url, status: res.status, error: `HTTP ${res.status}` };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();

    let title = '';
    let readable = '';
    if (contentType.includes('application/json')) {
      readable = rawText.slice(0, 6000);
    } else {
      const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      readable = rawText
        .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<\/(p|div|li|h[1-6]|tr|br|article|section)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 6500);
    }

    return {
      ok: true,
      url: res.url || check.url,
      title,
      excerpt: readable,
      charsReturned: readable.length
    };
  } catch (err) {
    return {
      ok: false,
      url: check.url,
      error: err?.name === 'TimeoutError' ? 'Timeout fetching URL' : (err?.message || 'Fetch error')
    };
  }
}

export function buildStudioLaunchResult(args = {}) {
  const validTargets = new Set(['video_studio', 'thumbnail_studio', 'template_studio']);
  const target = validTargets.has(args.target) ? args.target : 'video_studio';
  const routeMap = {
    video_studio: '#/dashboard',
    thumbnail_studio: '#/thumbnail-studio',
    template_studio: '#/templates'
  };
  return {
    ok: true,
    launchCard: {
      target,
      route: routeMap[target],
      title: String(args.title || 'Launch in Bang AI Studio').slice(0, 90),
      prompt: String(args.prompt || '').slice(0, 1200)
    }
  };
}

export function summarizeToolArgs(name, args = {}) {
  const a = args && typeof args === 'object' ? args : {};
  if (name === 'web_search') return String(a.query || 'Live web query').slice(0, 80);
  if (name === 'fetch_webpage') return String(a.url || '').replace(/^https?:\/\//i, '').slice(0, 70);
  if (name === 'get_user_studio_context') return `Scope: ${a.scope || 'all'}`;
  if (name === 'bangai_workspace') {
    const sec = String(a.section || 'overview');
    const detail = a.jobId || a.query || a.language || a.resolution || '';
    return detail ? `${sec}: ${String(detail).slice(0, 48)}` : sec;
  }
  if (name === 'bangai_memory') return `${a.action || 'get'}${a.text ? `: ${String(a.text).slice(0, 42)}` : ''}`;
  if (name === 'bangai_estimate_credits') return `${a.type || 'estimate'}${a.templateId ? ` (${a.templateId})` : a.resolution ? ` (${a.resolution})` : ''}`;
  if (name === 'bangai_create_short') return `${a.pipeline || 'template'}${a.templateId ? ` • ${a.templateId}` : ''}: ${String(a.topic || '').slice(0, 40)}`;
  if (name === 'bangai_director_video') return `${a.action || 'create'}: ${String(a.prompt || a.threadId || '').slice(0, 48)}`;
  if (name === 'bangai_thumbnail') return `${a.action || 'thumbnail'}: ${String(a.prompt || a.title || a.videoId || '').slice(0, 45)}`;
  if (name === 'bangai_audio_preview') return `${a.action || 'preview'}${a.voiceId ? ` • ${a.voiceId}` : a.subtitleStyle ? ` • ${a.subtitleStyle}` : ''}`;
  if (name === 'bangai_publish_and_jobs') return `${a.action || 'action'}${a.title ? `: ${String(a.title).slice(0, 40)}` : a.jobId ? `: ${a.jobId}` : ''}`;
  if (name === 'prepare_studio_launch') return String(a.title || a.target || 'Studio card').slice(0, 70);
  return String(a.topic || a.title || a.prompt || a.jobId || a.query || '').slice(0, 60);
}
