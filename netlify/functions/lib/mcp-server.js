// netlify/functions/lib/mcp-server.js
// Native Model Context Protocol (MCP) JSON-RPC 2.0 Streamable HTTP Server for Bang AI.
// Supports protocol versions 2025-03-26 and 2024-11-05 across tools, resources, and prompts.

import { generateLlmsTxt, generateOpenApiSpec } from './bang-api-specs.js';
import { PUBLIC_TEMPLATE_DETAILS } from './bang-api-brand.js';
import { BANG_AI_PLATFORM_GUIDE, searchBangAiKnowledge, buildN8nWorkflowBlueprint } from './bang-mcp-knowledge.js';

export const MCP_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];

export const MCP_TOOLS = [
  {
    name: 'get_platform_guide',
    title: 'Understand Bang AI Platform & Workflows',
    description: 'Returns a structured guide explaining what Bang AI is, all core workflows (Templates, AI Director, Stock Studio, 4K Thumbnails, YouTube Publishing, n8n), plus the user’s saved creator preferences.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    directAction: 'platform_guide'
  },
  {
    name: 'search_bang_ai_docs',
    title: 'Search Bang AI Docs & API Guides',
    description: 'Searches Bang AI documentation guides, endpoints, templates, and n8n automation patterns.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword e.g. n8n, thumbnail, director, webhook, youtube, models' }
      }
    },
    directAction: 'search_docs'
  },
  {
    name: 'get_creator_preferences',
    title: 'Get Saved Creator Preferences (Global & Per-Template)',
    description: 'Reads your saved Global Bang AI Studio defaults plus any per-template custom overrides for voice, speed, subtitles, and background music.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        templateId: { type: 'string', description: 'Optional template slug to also compute the resolved effective settings for that specific template.' }
      }
    },
    route: { method: 'GET', path: '/user-preferences', queryFromArgs: true }
  },
  {
    name: 'save_creator_preferences',
    title: 'Save Creator Preferences (Global or Per-Template)',
    description: 'Saves Global Studio defaults OR per-template custom overrides (pass templateId to customize 1 template only, resetTemplateToGlobal:true to revert a template to Global, or syncAllToGlobal:true to activate Global defaults across all templates).',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        templateId: { type: 'string', enum: Object.keys(PUBLIC_TEMPLATE_DETAILS), description: 'Optional template slug. When provided, changes apply ONLY to that template unless syncAllToGlobal is true.' },
        resetTemplateToGlobal: { type: 'boolean', description: 'When true with templateId, removes custom overrides for that template so it inherits Global Studio.' },
        syncAllToGlobal: { type: 'boolean', description: 'When true, clears all per-template overrides so every AI Template uses the same Global Studio settings.' },
        preferredLanguage: { type: 'string' },
        niche: { type: 'string' },
        defaultTemplateId: { type: 'string' },
        defaultVoiceId: { type: 'string' },
        defaultVoiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Voice synthesis engine model (default elevenlabs-v4 with Expressive Audio Tags; auto azure for Neural voices)' },
        defaultEnableAudioTags: { type: 'boolean', default: true, description: 'Enable expressive inline audio tags ([whispering], [tense], [excited]) across narration when supported' },
        defaultVoiceSpeed: { type: 'number', minimum: 0.5, maximum: 4.0, description: 'Speech pacing speed (0.50x to 4.00x, pitch preserved, default 1.10)' },
        defaultVisualStyle: { type: 'string' },
        defaultAspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'] },
        defaultThumbnailResolution: { type: 'string', enum: ['1K', '2K', '4K'] },
        defaultSubtitleStyle: { type: 'string', description: 'Default kinetic subtitle preset slug from list_subtitle_presets (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop)' },
        defaultSubtitleSettings: { type: 'object', description: 'Optional custom kinetic subtitle settings JSON (supports position: "lower-middle" Shorts Safe Zone)' },
        defaultMusicId: { type: 'string', description: 'Track ID from list_music_tracks or "none"' },
        defaultMusicTrackUrl: { type: 'string' },
        defaultMusicVolume: { type: 'number', description: '0.0 to 0.6' },
        defaultUploadMode: { type: 'string', enum: ['standard', 'remix_ready'] },
        defaultPrivacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'] },
        defaultChannelId: { type: 'string', description: 'When paired with templateId, assigns a YouTube channel specifically to that template only; otherwise global default.' },
        resetChannelToGlobal: { type: 'boolean', description: 'When true with templateId, clears the template-specific YouTube channel override.' },
        notes: { type: 'string', description: 'Free-form creative instructions or rules to follow on every project' }
      }
    },
    route: { method: 'POST', path: '/user-preferences' }
  },
  {
    name: 'build_n8n_workflow',
    title: 'Generate Import-Ready n8n Workflow JSON',
    description: 'Builds a complete, ready-to-import n8n Workflow JSON configured for Bang AI HTTP Request nodes, polling, and optional YouTube auto-publishing.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        goal: { type: 'string', enum: ['daily_shorts', 'thumbnail_attach'], default: 'daily_shorts' },
        templateId: { type: 'string', enum: Object.keys(PUBLIC_TEMPLATE_DETAILS) },
        channelId: { type: 'string' },
        autoUploadToYouTube: { type: 'boolean', default: false },
        model: { type: 'string', default: 'bang/gpt-image-2.6-ext' },
        resolution: { type: 'string', enum: ['1K', '2K', '4K'], default: '2K' }
      }
    },
    directAction: 'build_n8n_workflow'
  },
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
    description: 'Lists all 12 autonomous 1080p Shorts templates with credit prices and tier availability.',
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
        limit: { type: 'integer', minimum: 1, maximum: 1000, default: 60 }
      }
    },
    route: { method: 'GET', path: '/models', queryFromArgs: true }
  },
  {
    name: 'list_voices',
    title: 'List Studio Narrator Voices',
    description: 'Searches and lists ALL 23,858+ available Bang AI website voices (Admin custom voices + Hero voices + 657 Azure Neural HD + 23,201 Studio narrators across 85 languages and Free, Starter, Creator Pro, and VIP tiers). Always queries the complete website voice catalog and supports filtering, compact mode, and offset/limit pagination.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        gender: { type: 'string', description: 'Filter by gender e.g. Male, Female' },
        accent: { type: 'string', description: 'Filter by accent substring e.g. american, british, indian' },
        language: { type: 'string', description: 'Filter by language e.g. English, Hindi, Spanish, Arabic, German, Japanese' },
        provider: { type: 'string', enum: ['azure', 'studio'], description: 'Voice provider tier: azure (Azure Neural HD) or studio' },
        tier: { type: 'string', enum: ['free', 'starter', 'pro', 'vip'], description: 'Plan tier filter' },
        category: { type: 'string', description: 'Category e.g. viral, storytelling, conversational, educational, characters' },
        freeAllowed: { type: 'boolean', description: 'Optional filter for voices unlocked on Free/non-VIP tiers' },
        all: { type: 'boolean', description: 'Returns up to 500 compact entries by default (or paginate all 23,858+ using offset & limit)' },
        compact: { type: 'boolean', description: 'Return compact voice objects (automatically enabled above 500 items; allows limit up to 5000 per MCP page)' },
        offset: { type: 'integer', minimum: 0, default: 0, description: 'Pagination offset into matched voices (pair with nextOffset)' },
        limit: { type: 'integer', minimum: 1, maximum: 5000, default: 100, description: 'Max voices to return per page (up to 500 full or 5000 compact per MCP call; use offset to page all 23,858+)' },
        query: { type: 'string', description: 'Keyword search across voice name, voiceId, slug, language, accent, category & description' }
      }
    },
    route: { method: 'GET', path: '/voices', queryFromArgs: true }
  },
  {
    name: 'preview_voice',
    title: 'Synthesize or Poll Narrator Voice Audio Preview',
    description: 'Auditions any voice ID from list_voices by synthesizing spoken MP4/AAC audio for custom or sample text (or polling jobId/project until ready).',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        voiceId: { type: 'string', description: 'Voice ID or slug from list_voices (e.g. hi-IN-MadhurNeural, adam, 4BoDaQ6aygOP6fpsUmJe)' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Voice synthesis model (elevenlabs-v4 default supports expressive audio tags)' },
        enableAudioTags: { type: 'boolean', default: true, description: 'Keep expressive inline audio tags ([whispering], [tense], etc.) during synthesis when supported' },
        text: { type: 'string', description: 'Line to synthesize (up to 520 characters; supports [whispering], [excited] audio tags on elevenlabs-v4)' },
        speed: { type: 'number', default: 1.05, minimum: 0.5, maximum: 4.0, description: 'Speech speed between 0.50x and 4.00x (pitch preserved)' },
        provider: { type: 'string', enum: ['azure', 'studio'] },
        jobId: { type: 'string', description: 'Pass jobId/project to poll an async voice synthesis job instead of creating a new one' }
      }
    },
    directAction: 'preview_voice'
  },
  {
    name: 'list_subtitle_presets',
    title: 'List Kinetic Subtitle Presets, Animations, Fonts, Word Spacing & Positions',
    description: 'Lists all 18+ curated & Admin custom kinetic subtitle presets (including zack-d-clean & kannada-survival-pop) plus all 12 supported animations (pop, highlight, bounce, karaoke, one-word, fill, progressive, slide, typewriter, fade, normal, none), 13 Studio fonts (incl. Hindi Devanagari & Noto Sans Kannada), 4 wordSpacing modes (compact, normal, wide, extra), and 10 screen positions (including lower-middle Shorts Safe Zone / Zack D. Films).',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/subtitles/presets' }
  },
  {
    name: 'preview_subtitle',
    title: 'Render or Poll Real 9:16 Kinetic Subtitle MP4 Clip',
    description: 'Renders a real 1080x1920 MP4 kinetic subtitle preview video using a preset slug or custom subtitleSettings (supports position: lower-middle Shorts Safe Zone, optional marginY, wordSpacing: compact|normal|wide|extra), or polls jobId until the MP4 videoUrl is ready.',
    requiredScope: 'templates',
    inputSchema: {
      type: 'object',
      properties: {
        subtitleStyle: { type: 'string', description: 'Preset ID from list_subtitle_presets (e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop, ali-abdaal, hindi-story-bold)' },
        subtitleSettings: { type: 'object', description: 'Optional custom kinetic subtitle configuration object (animation, fontFamily, fontSize, wordColor, lineColor, wordSpacing, position: top-left..bottom-right | lower-middle Shorts Safe, maxWordsPerLine, etc.)' },
        aspectRatio: { type: 'string', enum: ['9:16', '16:9', '1:1'], default: '9:16', description: 'Target aspect ratio for proportional Shorts-safe margin scaling' },
        text: { type: 'string', description: 'Caption text to render (Hindi, Kannada, or English supported, up to 220 characters)' },
        voiceId: { type: 'string', description: 'Optional narrator voice ID from list_voices' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4' },
        enableAudioTags: { type: 'boolean', default: true, description: 'Applies tags to TTS when supported while cleanly stripping [tags] from rendered captions' },
        voiceSpeed: { type: 'number', default: 1.1, minimum: 0.5, maximum: 4.0, description: 'Narration speed between 0.50x and 4.00x' },
        backgroundColor: { type: 'string', default: '#0F172A' },
        jobId: { type: 'string', description: 'Pass jobId to poll a running subtitle preview job' }
      }
    },
    directAction: 'preview_subtitle'
  },
  {
    name: 'list_music_tracks',
    title: 'List or Search Background Music',
    description: 'Returns curated soundtrack tracks, Admin Vault additions, user BYOM uploads, and royalty-free CC0 Openverse music.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search mood, genre, or keyword' },
        mood: { type: 'string' },
        source: { type: 'string', enum: ['all', 'curated', 'byom', 'openverse', 'freesound'], default: 'all' }
      }
    },
    route: { method: 'GET', path: '/music', queryFromArgs: true }
  },
  {
    name: 'upload_custom_music',
    title: 'Upload Custom Background Music (BYOM)',
    description: 'Uploads a custom MP3/WAV/M4A/OGG soundtrack track for use across Template & Director pipelines via musicTrackUrl.',
    requiredScope: 'templates',
    inputSchema: {
      type: 'object',
      required: ['base64Data'],
      properties: {
        name: { type: 'string', description: 'Display title for your track' },
        fileName: { type: 'string', default: 'custom-track.mp3' },
        mimeType: { type: 'string', default: 'audio/mpeg' },
        base64Data: { type: 'string', description: 'Base64 audio data or data:audio/... URI (up to 4.2 MB inline)' },
        rightsAttested: { type: 'boolean', default: true }
      }
    },
    route: { method: 'POST', path: '/music/upload' }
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
    description: 'Queues a 1-click autonomous 1080p vertical Short from one of the 12 Bang AI templates and returns a trackable jobId.',
    requiredScope: 'templates',
    inputSchema: {
      type: 'object',
      required: ['templateId'],
      properties: {
        templateId: { type: 'string', enum: Object.keys(PUBLIC_TEMPLATE_DETAILS) },
        topic: { type: 'string', description: 'Story topic, prompt, or episode subject (optional when storyMode is "random" on random-library templates such as what-actually-happens, could-you-survive, kannada-survival-science, and kannada-epic-mythology)' },
        voiceId: { type: 'string', description: 'Optional override voice ID (e.g. hi-IN-MadhurNeural, adam, ZP395Tqu6ul3fSRx4wAj Bharadwaj)' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Voice synthesis engine model (elevenlabs-v4 default with Expressive Audio Tags)' },
        enableAudioTags: { type: 'boolean', default: true, description: 'Enable expressive audio tags ([whispering], [tense], [sighs]) in narration; always stripped from subtitles' },
        voiceSpeed: { type: 'number', default: 1.2, minimum: 0.5, maximum: 4.0, description: 'Speech speed between 0.50x and 4.00x (pitch preserved)' },
        subtitleStyle: { type: 'string', description: 'Optional subtitle preset e.g. mrbeast-viral, zack-d-clean, kannada-survival-pop, hormozi, neon-karaoke, progressive-bar' },
        subtitleSettings: { type: 'object', description: 'Optional kinetic subtitle configuration object (supports position: "lower-middle" Shorts Safe Zone)' },
        musicId: { type: 'string', description: 'Track ID from list_music_tracks or "none" for Shorts Remix Ready' },
        musicTrackUrl: { type: 'string', description: 'Custom BYOM or HTTPS MP3 audio URL' },
        musicVolume: { type: 'number', default: 0.25 },
        musicDuration: { type: 'number', description: 'Optional duration in seconds of custom BYOM audio track' },
        uploadMode: { type: 'string', enum: ['standard', 'remix_ready'], default: 'standard' },
        autoUploadToYouTube: { type: 'boolean', default: false },
        selectedChannelId: { type: 'string' },
        youtubePrivacy: { type: 'string', enum: ['public', 'unlisted', 'private'], default: 'public' },
        storyMode: { type: 'string', enum: ['random', 'series', 'custom', 'single'], description: 'what-actually-happens, could-you-survive, kannada-survival-science, and kannada-epic-mythology support random and custom only. islamic-stories-60s and islamic-stories-60s-cinema support random, series, and custom.' },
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
        voiceId: { type: 'string', description: 'Azure Neural or Studio voice ID from list_voices' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'], default: 'elevenlabs-v4', description: 'Voice synthesis model (elevenlabs-v4 default with Expressive Audio Tags)' },
        enableAudioTags: { type: 'boolean', default: true, description: 'Allow expressive inline audio tags ([whispering], [tense], [excited]) in narration while stripping from subtitles' },
        voiceSpeed: { type: 'number', default: 1.1, minimum: 0.5, maximum: 4.0, description: 'Speech speed between 0.50x and 4.00x (pitch preserved)' },
        visualStyle: { type: 'string' },
        language: { type: 'string', default: 'English' },
        musicId: { type: 'string' },
        musicTrackUrl: { type: 'string', description: 'Optional custom BYOM audio URL' },
        musicVolume: { type: 'number', default: 0.08 },
        musicDuration: { type: 'number', description: 'Optional BYOM audio duration in seconds' },
        subtitleStyle: { type: 'string', description: 'Preset slug from list_subtitle_presets (e.g. mrbeast-viral, zack-d-clean)' },
        subtitleSettings: { type: 'object', description: 'Optional kinetic subtitle config (supports position: "lower-middle" Shorts Safe Zone)' },
        uploadMode: { type: 'string', enum: ['standard', 'remix_ready'], default: 'standard' },
        privacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'], default: 'public' },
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
        editedScenes: { type: 'array', items: { type: 'object' } },
        voiceId: { type: 'string' },
        voiceModel: { type: 'string', enum: ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-flash-v2-5', 'elevenlabs-v2', 'azure'] },
        enableAudioTags: { type: 'boolean' },
        voiceSpeed: { type: 'number', minimum: 0.5, maximum: 4.0 }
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
        voiceId: { type: 'string' },
        musicTrackUrl: { type: 'string', description: 'Optional custom BYOM audio URL' },
        subtitleSettings: { type: 'object', description: 'Optional kinetic subtitle config (supports position: "lower-middle" Shorts Safe Zone)' },
        uploadMode: { type: 'string', enum: ['standard', 'remix_ready'], default: 'standard' },
        privacyStatus: { type: 'string', enum: ['public', 'unlisted', 'private'], default: 'public' },
        selectedChannelId: { type: 'string' },
        autoUploadToYouTube: { type: 'boolean', default: false }
      }
    },
    route: { method: 'POST', path: '/stock-studio/generate' }
  },
  {
    name: 'enhance_thumbnail_prompt',
    title: 'Enhance Thumbnail Prompt (AI Architect)',
    description: 'Context-aware AI thumbnail prompt architect supporting adaptive visual styles, YouTube Shorts (9:16) composition, reference-image subject awareness, and Admin override directives.',
    requiredScope: 'thumbnails',
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string', description: 'Short video idea, title, or rough thumbnail concept to expand.' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'], default: '16:9' },
        styleId: {
          type: 'string',
          enum: ['auto', 'viral-high-ctr', 'cinematic-epic', 'minimalist-clean', 'dark-mystery', 'tech-cyber', '3d-render', 'no-text-pure'],
          default: 'auto',
          description: 'Adaptive art direction preset (auto adapts organically to topic).'
        },
        generationMode: { type: 'string', enum: ['all', 'text-to-image', 'image-to-image'], default: 'all' },
        hasReferenceImage: { type: 'boolean', default: false },
        isShort: { type: 'boolean', default: false, description: 'If true, applies Shorts 9:16 framing when Admin policy permits.' },
        modelName: { type: 'string', description: 'Optional friendly image model name (e.g. Bang AI Fast, Pro, or Ultra).' }
      }
    },
    route: { method: 'POST', path: '/thumbnails/enhance-prompt' }
  },
  {
    name: 'craft_thumbnail_from_video',
    title: 'Craft Thumbnail Concept From Video',
    description: 'Synthesizes a complete high-CTR thumbnail prompt directly from generated video metadata (title, description, scenes, template, visualStyle, Shorts 9:16 or widescreen 16:9).',
    requiredScope: 'thumbnails',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Generated or planned video title (required unless scenes or youtubeDescription are provided).' },
        youtubeDescription: { type: 'string', description: 'Video hook, caption, or description summary.' },
        scenes: { type: 'array', items: { type: 'object' }, description: 'Optional array of video scene objects or narrations.' },
        youtubeUrl: { type: 'string', description: 'Optional uploaded YouTube video URL.' },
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
    },
    route: { method: 'POST', path: '/thumbnails/craft-from-video' }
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
    title: 'Run Bang AI 5.0 Chat Completion',
    description: 'Queries Bang AI 5.0 models (auto, apex, thinking, coder, vision, fast, flash, arena) with selectable Thinking Levels, live webSearch, agentic tool calling, image analysis, and optional cross-session memory continuity.',
    requiredScope: 'chat',
    inputSchema: {
      type: 'object',
      required: ['message'],
      properties: {
        message: { type: 'string', description: 'User prompt or coding/creator request.' },
        model: { type: 'string', default: 'bang-ai-auto', description: 'Bang AI 5.0 model id from GET /api/v1/models (e.g. bang-ai-auto, bang-ai-5-apex, bang-ai-5-thinking, bang-ai-5-coder, bang-ai-5-vision, bang-ai-5-fast, bang-ai-5-flash).' },
        thinkingLevel: { type: 'string', enum: ['off', 'low', 'medium', 'high'], default: 'off', description: 'Adaptive reasoning depth for Thinking Level-capable models.' },
        webSearch: { type: 'boolean', default: false, description: 'Enable live web search & webpage citation.' },
        reasoning: { type: 'boolean', default: false, description: 'Legacy boolean flag to request deeper reasoning (maps to thinkingLevel when omitted).' },
        images: { type: 'array', items: { type: 'string' }, description: 'Optional public HTTPS image URLs or data URIs for vision inspection.' },
        sessionId: { type: 'string', description: 'Optional session/thread ID for multi-turn continuity and cross-session memory recall.' },
        maxTokens: { type: 'integer', minimum: 64, maximum: 16384 },
        temperature: { type: 'number', minimum: 0, maximum: 2 }
      }
    },
    route: { method: 'POST', path: '/chat/completions' }
  },
  {
    name: 'get_chat_memory',
    title: 'Get Persistent Chat Memory',
    description: 'Reads the user\'s saved custom instructions, persistent memory facts, and cross-session conversation recaps.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {} },
    route: { method: 'GET', path: '/chat/memory' }
  },
  {
    name: 'manage_chat_memory',
    title: 'Manage Persistent Chat Memory',
    description: 'Updates custom instructions, adds or edits a persistent memory fact, deletes a single fact or conversation recap, or clears saved memory.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'update', 'set_instructions', 'delete_fact', 'delete_recap', 'clear_all'], description: 'Operation to perform on persistent chat memory.' },
        enabled: { type: 'boolean', description: 'Enable or pause automatic memory injection & extraction.' },
        customInstructions: { type: 'string', description: 'Global persona/formatting instructions (max 1200 chars).' },
        text: { type: 'string', description: 'Persistent memory fact text (for action=add or action=update).' },
        fact: { type: 'string', description: 'Alias for text when adding a memory fact.' },
        factId: { type: 'string', description: 'Fact ID to edit or delete.' },
        recapId: { type: 'string', description: 'Conversation recap threadId to delete (for action=delete_recap).' },
        category: { type: 'string', enum: ['identity', 'channel', 'niche', 'preference', 'workflow', 'general'], default: 'general' }
      }
    },
    route: { method: 'POST', path: '/chat/memory' }
  },
  {
    name: 'get_latest_assets',
    title: 'Get Latest Generated Video, Thumbnail & Workspace State',
    description: 'Fast 1-call summary returning your latest completed/active video (with scenes, MP4 videoUrl, youtubeUrl), latest thumbnail, recent Web/API/Autopilot items, credit balance, active schedules, and connected YouTube channels.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/assets/latest' }
  },
  {
    name: 'list_jobs',
    title: 'List All Generated Videos, Thumbnails & Jobs',
    description: 'Lists ALL user creations across Bang AI Web Studio Dashboard, AI Templates, AI Director, Thumbnail Studio, Stock Studio, Scheduled Autopilot, and API/MCP (including videoUrl, youtubeUrl, imageUrl, title, prompt, and creditCost).',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 30 },
        status: { type: 'string', description: 'Filter by status e.g. COMPLETED, PROCESSING, FAILED' },
        type: { type: 'string', description: 'Filter by type: all, video, template, video_director, thumbnail, stock_studio' },
        source: { type: 'string', description: 'Filter by source: web, api, mcp, autopilot' },
        query: { type: 'string', description: 'Search keyword across title, topic, prompt, or model' }
      }
    },
    route: { method: 'GET', path: '/jobs', queryFromArgs: true }
  },
  {
    name: 'get_job_status',
    title: 'Get Full Video / Thumbnail / Job Status & Scenes',
    description: 'Retrieves full completion status, rendered MP4 videoUrl, imageUrl, YouTube URL, youtubeVideoId, story, and complete scene-by-scene narration/visual prompts for ANY Web Studio, API, or MCP job/thread ID.',
    requiredScope: 'read',
    inputSchema: {
      type: 'object',
      required: ['jobId'],
      properties: {
        jobId: { type: 'string', description: 'Job ID (job_...), Web Thread ID (thread-...), Thumbnail ID (thumb_...), or YouTube Video ID' }
      }
    },
    route: { method: 'GET', pathTemplate: '/jobs/{{jobId}}' }
  },
  {
    name: 'list_uploaded_youtube_videos',
    title: 'List Uploaded YouTube Videos',
    description: 'Lists videos already uploaded through Bang AI to your connected YouTube channels (with videoId, title, youtubeUrl, channelId, and current custom thumbnail status) so you can attach or manage thumbnails.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/youtube/videos' }
  },
  {
    name: 'list_autopilot_schedules',
    title: 'List Automated Daily Autopilot Schedules',
    description: 'Lists all configured AI Template & Stock Studio daily Autopilot schedules, next trigger clocks, timezones, auto-upload settings, and recent runs.',
    requiredScope: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    route: { method: 'GET', path: '/schedules' }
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
    uri: 'bangai://user/latest-assets',
    name: 'Latest Generated Videos, Thumbnails & Account Summary',
    description: 'Live snapshot of your latest generated Web & API Shorts, thumbnails, credits, and YouTube channels.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://guide/platform',
    name: 'Bang AI Platform & Capabilities Overview',
    description: 'What Bang AI is, all Studio/API workflows, n8n best practices, and safety guarantees.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://guide/n8n',
    name: 'n8n Ready-to-Import Workflow Blueprints',
    description: 'Complete n8n workflow JSONs and HTTP node guides for automating Bang AI.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://user/preferences',
    name: 'Saved Creator Preferences',
    description: 'Your personal defaults for voice, niche, language, resolution, and YouTube channel.',
    mimeType: 'application/json'
  },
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
    description: 'Live sanitized list of all 12 autonomous 1080p video templates and costs.',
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
  },
  {
    uri: 'bangai://user/chat-memory',
    name: 'Persistent Cross-Session Chat Memory & Recaps',
    description: 'Live snapshot of custom instructions, saved persistent memory facts, and cross-session conversation recaps.',
    mimeType: 'application/json'
  },
  {
    uri: 'bangai://catalog/subtitles',
    name: 'Bang AI Kinetic Subtitle Presets Catalog',
    description: 'All 18+ verified kinetic subtitle presets (including zack-d-clean & kannada-survival-pop), 12 animation modes, 13 fonts (incl. Hindi Devanagari & Noto Sans Kannada), and 10 screen positions (including lower-middle Shorts Safe Zone).',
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
export async function executeMcpToolCall({
  toolName,
  args = {},
  auth = {},
  origin = 'https://bangai.netlify.app',
  getCatalogSnapshot,
  invokeRoute
}) {
  const cleanName = String(toolName || '').trim();
  const safeArgs = args && typeof args === 'object' ? args : {};
  const toolDef = MCP_TOOLS.find(t => t.name === cleanName);
  if (!toolDef) {
    return { found: false, ok: false, statusCode: 404, payload: { success: false, error: 'UNKNOWN_MCP_TOOL', message: `Unknown MCP tool: ${cleanName}` } };
  }

  if (toolDef.directAction === 'platform_guide') {
    const prefs = auth?.userDoc?.mcpPreferences || {};
    const u = auth?.userDoc || {};
    const outPayload = {
      success: true,
      platform: BANG_AI_PLATFORM_GUIDE,
      savedCreatorPreferences: prefs,
      accountOverview: {
        planId: auth?.planId || 'free',
        planName: auth?.planMeta?.name || 'Free Sandbox',
        credits: u.creditsRemaining ?? u.credits ?? ((Number(u.subscriptionCredits) || 0) + (Number(u.topupCredits) || 0)),
        unlimitedCredits: Boolean(u.unlimitedCredits),
        connectedChannelsCount: Array.isArray(u.youtubeChannels) ? u.youtubeChannels.length : 0,
        mcpAccessPolicy: 'Full workspace access (limited only by subscription entitlements and Bang Credits)'
      }
    };
    return { found: true, ok: true, statusCode: 200, payload: outPayload };
  }
  if (toolDef.directAction === 'search_docs') {
    return { found: true, ok: true, statusCode: 200, payload: searchBangAiKnowledge(safeArgs.query || '') };
  }
  if (toolDef.directAction === 'build_n8n_workflow') {
    return { found: true, ok: true, statusCode: 200, payload: buildN8nWorkflowBlueprint(safeArgs) };
  }
  if (toolDef.directAction === 'preview_voice') {
    const hasJobId = Boolean(safeArgs.jobId || safeArgs.project);
    const res = hasJobId
      ? await invokeRoute({ method: 'GET', route: '/voices/preview', query: { project: String(safeArgs.jobId || safeArgs.project) }, body: {}, auth })
      : await invokeRoute({ method: 'POST', route: '/voices/preview', query: {}, body: safeArgs, auth });
    const payload = res?.parsed || {};
    const statusCode = res?.statusCode || 500;
    const failed = statusCode >= 400 || payload.success === false;
    return { found: true, ok: !failed, statusCode, payload };
  }
  if (toolDef.directAction === 'preview_subtitle') {
    const hasJobId = Boolean(safeArgs.jobId || safeArgs.project);
    const res = hasJobId
      ? await invokeRoute({ method: 'GET', route: '/subtitles/preview', query: { jobId: String(safeArgs.jobId || safeArgs.project) }, body: {}, auth })
      : await invokeRoute({ method: 'POST', route: '/subtitles/preview', query: {}, body: safeArgs, auth });
    const payload = res?.parsed || {};
    const statusCode = res?.statusCode || 500;
    const failed = statusCode >= 400 || payload.success === false;
    return { found: true, ok: !failed, statusCode, payload };
  }

  let targetPath = toolDef.route.path || '';
  if (toolDef.route.pathTemplate) {
    targetPath = toolDef.route.pathTemplate.replace(/\{\{(\w+)\}\}/g, (_, k) => encodeURIComponent(String(safeArgs[k] || '')));
  }
  const query = {};
  if (toolDef.route.queryFromArgs) {
    for (const [k, v] of Object.entries(safeArgs)) {
      if (v !== undefined && v !== null && v !== '') {
        query[k === 'query' ? 'q' : k] = String(v);
      }
    }
  }
  if (cleanName === 'list_voices' && query.limit) {
    query.limit = String(Math.min(5000, Math.max(1, Number(query.limit) || 100)));
  }

  const res = await invokeRoute({
    method: toolDef.route.method,
    route: targetPath,
    query,
    body: toolDef.route.method === 'POST' ? safeArgs : {},
    auth
  });

  const payload = res?.parsed || {};
  const statusCode = res?.statusCode || 500;
  const failed = statusCode >= 400 || payload.success === false;
  return { found: true, ok: !failed, statusCode, payload };
}

/**
 * Handles a single JSON-RPC 2.0 MCP message cleanly.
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
        version: '1.4.0'
      },
      instructions: [
        'Welcome to Bang AI MCP Server — an end-to-end AI Shorts, Interactive Video Director, Design Studio (23,800+ tiered voices, curated + BYOM music + CC0 audio, 18+ verified kinetic subtitle presets incl. zack-d-clean & kannada-survival-pop, 13 fonts (incl. Hindi Devanagari & Noto Sans Kannada) & 10 positions incl. lower-middle Shorts Safe Zone), 4K Neural Thumbnail Studio (with context-aware AI Prompt Architect & Video-to-Thumbnail crafting), Bang AI 5.0 Chat (Thinking Levels, live web search, agentic tools, persistent cross-session memory), Daily Autopilot, n8n Automation, and YouTube Publishing platform.',
        'IMPORTANT: MCP has NO artificial API-tier or scope barriers — users have full workspace access limited ONLY by their Bang AI subscription tier entitlements and Bang Credits.',
        'Use list_voices + preview_voice, list_music_tracks + upload_custom_music, and list_subtitle_presets + preview_subtitle before triggering renders when customizing Design Studio styles or Remix Ready mode. Studio narration defaults to elevenlabs-v4 with inline Expressive Audio Tags (enableAudioTags: true, automatically stripped from subtitles).',
        'When users ask about ANY previously generated video, Short, thumbnail, MP4 link, or YouTube upload (including items created on the Bang AI Web Studio dashboard, Templates UI, AI Director, Thumbnail Studio, or Autopilot), call get_latest_assets or list_jobs — both return unified Web + API + MCP + Autopilot creations!',
        'For conversational AI workflows, check get_chat_memory / bangai://user/chat-memory for creator context and use bang_ai_chat with thinkingLevel (off|low|medium|high) and webSearch when needed.',
        'Use get_job_status to retrieve full details, MP4 videoUrl, youtubeUrl, and complete scene-by-scene narration/prompts for any jobId/threadId/thumb_id.',
        'Use list_uploaded_youtube_videos to find YouTube videoIds for 1-click attach_thumbnail_to_youtube, and list_autopilot_schedules to inspect daily schedules.',
        'When onboarding a user or explaining Bang AI: call get_platform_guide, briefly explain what Bang AI does, tailor help to their saved preferences, and ask what they want to create or automate.'
      ].join(' ')
    });
  }

  if (method === 'tools/list') {
    return jsonRpcOk(msg.id, {
      tools: MCP_TOOLS.map(t => ({
        name: t.name,
        title: t.title,
        description: t.description,
        inputSchema: t.inputSchema
      }))
    });
  }

  if (method === 'tools/call') {
    const toolName = String(params.name || '').trim();
    const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    const exec = await executeMcpToolCall({ toolName, args, auth, origin, getCatalogSnapshot, invokeRoute });
    if (!exec.found) {
      return jsonRpcErr(msg.id, -32602, `Unknown MCP tool: ${toolName}`);
    }
    const rawCompact = JSON.stringify(exec.payload);
    const textBody = rawCompact.length > 120000 ? rawCompact : JSON.stringify(exec.payload, null, 2);
    return jsonRpcOk(msg.id, {
      content: [
        {
          type: 'text',
          text: textBody
        }
      ],
      structuredContent: exec.payload,
      isError: !exec.ok
    });
  }

  if (method === 'resources/list') {
    return jsonRpcOk(msg.id, { resources: MCP_RESOURCES });
  }

  if (method === 'resources/read') {
    const uri = String(params.uri || '').trim();
    if (uri === 'bangai://user/latest-assets') {
      const latestRes = await invokeRoute({ method: 'GET', route: '/assets/latest', query: {}, body: {}, auth });
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(latestRes?.parsed || {}, null, 2) }]
      });
    }
    if (uri === 'bangai://guide/platform') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(BANG_AI_PLATFORM_GUIDE, null, 2) }]
      });
    }
    if (uri === 'bangai://guide/n8n') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ dailyShorts: buildN8nWorkflowBlueprint({ goal: 'daily_shorts' }), thumbnailAttach: buildN8nWorkflowBlueprint({ goal: 'thumbnail_attach' }) }, null, 2) }]
      });
    }
    if (uri === 'bangai://user/preferences') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(auth?.userDoc?.mcpPreferences || {}, null, 2) }]
      });
    }
    if (uri === 'bangai://user/chat-memory') {
      const memRes = await invokeRoute({ method: 'GET', route: '/chat/memory', query: {}, body: {}, auth });
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(memRes?.parsed || {}, null, 2) }]
      });
    }
    if (uri === 'bangai://docs/llms') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'text/markdown', text: generateLlmsTxt(origin, { mcpTools: MCP_TOOLS }) }]
      });
    }
    const snap = await getCatalogSnapshot({ includeVoices: uri === 'bangai://catalog/voices' });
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
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ visionModels: snap.visionModels, chatModels: snap.chatModels, thinkingConfig: snap.thinkingConfig || null }, null, 2) }]
      });
    }
    if (uri === 'bangai://catalog/voices') {
      return jsonRpcOk(msg.id, {
        contents: [{
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({
            totalAvailable: snap.voiceCatalogSummary?.totalAvailable ?? snap.voices?.length ?? 0,
            catalogSummary: snap.voiceCatalogSummary || null,
            catalogNote: 'Showing top 1,000 compact voices. Use the list_voices MCP tool with language, gender, accent, category, provider, tier, query, offset & limit (up to 5000 per MCP page, or 25000 via GET /api/v1/voices?compact=true) to browse all 23,858+ website voices.',
            voices: snap.voices
          })
        }]
      });
    }
    if (uri === 'bangai://catalog/subtitles') {
      return jsonRpcOk(msg.id, {
        contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ presets: snap.subtitlePresets || [] }, null, 2) }]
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
