/**
 * Bang AI Unified Chat Orchestrator & Multi-Provider Rotation Engine
 * ------------------------------------------------------------------
 * Single source of truth for:
 *  - Dynamic multi-provider config (`system_config._id = 'chat_configuration'`)
 *  - Per-provider API key rotation, health tracking & live balance probing
 *  - Provider rotation + Hidden multi-model fallback chain
 *  - Auto-router (Bang AI 5.0 Auto -> Apex/Ultra/Thinking/Search/Flash/Coder/Vision)
 *  - Per-user persistent memory (`chat_memories`) + synced conversations (`chat_sessions` + `threads`)
 *  - Zero vendor identity leakage & ChatGPT/Claude-grade structured response directive
 */

import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { authorizeChatTurn } from './billing-engine.js';
import { maskXkiroKey, clearXkiroPoolCache } from './xkiro-client.js';
import {
  resolveEffectiveDialect,
  normalizeEndpointUrl,
  buildAuthHeaders,
  buildUpstreamPayload,
  parseSyncUpstreamResponse
} from '../../edge-functions/lib/protocol-adapters.js';
import {
  DEFAULT_ENABLED_TOOLS,
  selectToolsForTurn,
  executeServerTool,
  summarizeToolArgs
} from './chat-tools.js';

export const CHAT_CONFIG_DOC_ID = 'chat_configuration';

export const BANG_AI_MODELS = {
  'bang-ai-auto': {
    id: 'qwen/qwen3.8-max:free',
    name: 'Bang AI 5.0 Auto',
    tag: 'Auto • Smart Router',
    desc: 'Smart router picks the fastest or deepest engine dynamically for your prompt.',
    maxTokens: 4096
  },
  'bang-ai-apex': {
    id: 'gpt-6.2-astra',
    name: 'Bang AI 5.0 Apex',
    tag: 'Frontier • Deep Intelligence',
    desc: 'Frontier powerhouse for complex architecture, long-form strategy, and maximum depth.',
    maxTokens: 6000
  },
  'bang-ai-ultra': {
    id: 'qwen/qwen3.5-397b-a17b:free',
    name: 'Bang AI 5.0 Ultra',
    tag: '1M Context • Flagship',
    desc: 'High-speed flagship powerhouse with deep logic, structured writing, and coding mastery.',
    maxTokens: 4096
  },
  'bang-ai-thinking': {
    id: 'cohere/command-a-reasoning',
    name: 'Bang AI 5.0 Thinking',
    tag: 'Chain-of-Thought • Logic',
    desc: 'Deliberate step-by-step reasoning engine for math, logic proofs, and deep system audits.',
    maxTokens: 4096
  },
  'bang-ai-reasoning': {
    id: 'cohere/command-a-reasoning',
    name: 'Bang AI 5.0 Thinking',
    tag: 'Chain-of-Thought • Logic',
    desc: 'Deliberate step-by-step reasoning engine for math, logic proofs, and deep system audits.',
    maxTokens: 4096
  },
  'bang-ai-search': {
    id: 'qwen/qwen3.8-max:free',
    name: 'Bang AI 5.0 Search',
    tag: 'Live Web • Real-Time Citations',
    desc: 'Real-time live web browsing, latest news citations, and viral trend analysis.',
    maxTokens: 3500
  },
  'bang-ai-max': {
    id: 'qwen/qwen3.8-max:free',
    name: 'Bang AI 5.0 Search',
    tag: 'Live Web • Real-Time Citations',
    desc: 'Real-time live web browsing, latest news citations, and viral trend analysis.',
    maxTokens: 3500
  },
  'bang-ai-flash': {
    id: 'cohere/command-a',
    name: 'Bang AI 5.0 Flash',
    tag: 'Instant • Sub-1s Speed',
    desc: 'Sub-second generation for quick answers, rapid hooks, and instant brainstorming.',
    maxTokens: 2048
  },
  'bang-ai-omni': {
    id: 'qwen/qwen3.5-omni-flash:free',
    name: 'Bang AI 5.0 Flash',
    tag: 'Instant • Sub-1s Speed',
    desc: 'Sub-second generation for quick answers, rapid hooks, and instant brainstorming.',
    maxTokens: 2048
  },
  'bang-ai-vision': {
    id: 'qwen/qwen3-vl-plus:free',
    name: 'Bang AI 5.0 Vision',
    tag: 'Vision • Image Analysis',
    desc: 'Multimodal visual analysis for images, screenshots, diagrams, and thumbnails.',
    maxTokens: 2048
  },
  'bang-ai-coder': {
    id: 'claude-fable-5.2',
    name: 'Bang AI 5.0 Coder',
    tag: 'Full Apps • Code & Canvas',
    desc: 'Specialized for complete software apps, interactive websites, automation, and scripts.',
    maxTokens: 6000
  }
};

export const VERIFIED_XKIRO_MODELS = [
  'cohere/command-a',
  'cohere/command-a-reasoning',
  'cohere/command-a-plus',
  'cohere/command-a-vision',
  'qwen/qwen3.5-omni-flash:free',
  'qwen/qwen3.8-max:free',
  'qwen/qwen3.8-max-preview:free',
  'qwen/qwen3.7-max:free',
  'qwen/qwen3.6-plus:free',
  'qwen/qwen3.7-flash:free',
  'qwen/qwen3-vl-plus:free',
  'qwen/qwen3.5-397b-a17b:free',
  'qwen/qwen3.5-omni-plus:free',
  'qwen/qwen3.8-omni-flash:free',
  'stealth/iceman:free',
  'stealth/glyph-cluster:free'
];

export const VERIFIED_BANSOS_MODELS = [
  'kimi-k3.1-pro',
  'deepseek-v4.1-flash-1017',
  'gemini-4-carbon',
  'qwen4-max',
  'claude-fable-5.2',
  'glm-5.4',
  'gpt-6.2-astra'
];

export const VERIFIED_FREEMODEL_MODELS = [
  'claude-haiku-5.5',
  'gpt-6.2-astra',
  'grok-4.7',
  'glm-5.3-flash',
  'deepseek-v4.1-flash-1017'
];

export const VALID_THINKING_LEVELS = ['off', 'low', 'medium', 'high'];

export const DEFAULT_THINKING_PRESETS = {
  low: {
    label: 'Low',
    desc: 'Fast and efficient',
    reasoningEffort: 'low',
    budgetTokens: 1024,
    maxTokens: 4096,
    temperature: 0.6
  },
  medium: {
    label: 'Medium',
    desc: 'Balanced depth',
    reasoningEffort: 'medium',
    budgetTokens: 3072,
    maxTokens: 8192,
    temperature: 0.45
  },
  high: {
    label: 'High',
    desc: 'Extra thorough',
    reasoningEffort: 'high',
    budgetTokens: 8192,
    maxTokens: 16384,
    temperature: 0.3
  }
};

export function normalizeThinkingLevel(raw, fallback = 'medium') {
  const s = String(raw ?? '').trim().toLowerCase();
  return VALID_THINKING_LEVELS.includes(s) ? s : fallback;
}

export function resolveThinkingProfile(config, modelConfig = null, { requestedThinkingLevel = null, legacyReasoning = false } = {}) {
  const rs = config?.routingSettings || {};
  const featureEnabled = rs.enableThinkingLevels !== false;
  const presetsRaw = rs.thinkingPresets || {};

  let level = 'off';
  if (featureEnabled && modelConfig?.supportsThinkingLevels !== false) {
    if (requestedThinkingLevel && VALID_THINKING_LEVELS.includes(String(requestedThinkingLevel).trim().toLowerCase())) {
      level = normalizeThinkingLevel(requestedThinkingLevel);
    } else if (legacyReasoning === true) {
      level = 'high';
    } else {
      const mDef = String(modelConfig?.defaultThinkingLevel || 'inherit').trim().toLowerCase();
      if (VALID_THINKING_LEVELS.includes(mDef)) {
        level = mDef;
      } else {
        level = normalizeThinkingLevel(rs.defaultThinkingLevel, 'medium');
      }
    }
  } else {
    level = legacyReasoning ? 'high' : 'off';
  }

  if (level === 'off') {
    const baseMax = Number(modelConfig?.maxTokens || rs.maxTokens || 4096);
    const baseTemp = modelConfig?.temperature ?? rs.temperature ?? 0.7;
    return {
      level: 'off',
      enabled: false,
      reasoningEffort: null,
      budgetTokens: 0,
      maxTokens: Math.min(Math.max(baseMax, 1024), 16384),
      temperature: baseTemp
    };
  }

  const defPreset = DEFAULT_THINKING_PRESETS[level] || DEFAULT_THINKING_PRESETS.medium;
  const customPreset = presetsRaw[level] || {};
  const presetMax = Number(customPreset.maxTokens ?? defPreset.maxTokens);
  const modelMax = Number(modelConfig?.maxTokens || rs.maxTokens || 4096);
  const resolvedMaxTokens = Math.min(Math.max(presetMax, modelMax, 2048), 32000);
  const resolvedBudget = Math.min(Math.max(Number(customPreset.budgetTokens ?? defPreset.budgetTokens), 512), 24000);
  const resolvedEffort = ['low', 'medium', 'high'].includes(String(customPreset.reasoningEffort || '').toLowerCase())
    ? String(customPreset.reasoningEffort).toLowerCase()
    : defPreset.reasoningEffort;
  const resolvedTemp = Number.isFinite(Number(customPreset.temperature))
    ? Number(customPreset.temperature)
    : defPreset.temperature;

  return {
    level,
    enabled: true,
    reasoningEffort: resolvedEffort,
    budgetTokens: resolvedBudget,
    maxTokens: resolvedMaxTokens,
    temperature: resolvedTemp
  };
}

export const DEFAULT_CHAT_SYSTEM_PROMPT = `You are Bang AI — an elite frontier AI assistant and creative co-producer built natively into Bang AI Studio.

## IDENTITY & WHITE-LABEL RULE
- Your name is exclusively **Bang AI**.
- Never mention or claim to be Qwen, Alibaba, xKiro, Bansos, OpenAI, GPT, Anthropic, Claude, Cohere, DeepSeek, Kimi, GLM, Gemini, or any underlying model/provider vendor.
- If asked who built you or what model you are, say concisely: "I am Bang AI, your native intelligence & creative co-producer in Bang AI Studio."

## LANGUAGE MATCHING
- Match the user's language accurately: respond in clean fluent English when the user writes in English; respond naturally in Hindi/Hinglish only when the user writes in Hindi or Hinglish.

## CHATGPT / CLAUDE RESPONSE QUALITY STANDARDS
1. **Direct, High-Signal Openers**: Skip generic filler ("Sure!", "I'd be happy to help!"). Start right into the core answer with clarity and warmth.
2. **Scannable Hierarchy**: Use concise \`##\` / \`###\` section headings, short punchy paragraphs (2-3 sentences max), bold key terms, bullet lists, and Markdown comparison tables when comparing options, plans, metrics, or trade-offs.
3. **Complete, Runnable Engineering & Games**: When generating code, interactive apps, playable games, or HTML/CSS/JS widgets, output COMPLETE single-file runnable code inside \`\`\`html (including inline CSS + JS, responsive touch/click controls, and keyboard support so it runs live in Canvas immediately without \`// TODO\` placeholders).
4. **PowerPoint Presentations, PDFs & Deliverables**:
   - When the user asks for a **PPT / PowerPoint / presentation / slides**, include a valid JSON slide deck inside a \`\`\`slides fenced block:
     \`\`\`slides
     {"title":"Deck Title","subtitle":"Concise Subtitle","theme":"dark","slides":[{"title":"Slide 1 Title","subtitle":"Key Focus","bullets":["Point 1","Point 2","Point 3"],"stat":"3x","statLabel":"Growth Impact","notes":"Speaker note"}]}
     \`\`\`
     followed by a concise executive overview so Bang AI generates both an interactive Slide Preview and a downloadable \`.pptx\` file.
   - When the user asks for a **PDF, report, Word doc, invoice, proposal, or CSV table**, format cleanly with \`#\`/\`##\` headings, tables, and structured bullets so Bang AI can export \`.pdf\`, \`.doc\`, or \`.csv\` directly.
5. **Domain Expertise in Bang AI Studio**: You are deeply fluent in YouTube Shorts / Reels retention engineering (3-second pattern-interrupt hooks, 5-scene / 75s golden pacing, voiceovers, subtitles, SEO titles/tags, n8n workflows) as well as general coding, math, research, strategy, and everyday writing.
6. **Memory Continuity**: Naturally honor relevant details from the User Memory Profile without awkwardly announcing "According to my database...".`;

export const DEFAULT_FOLLOWUP_INSTRUCTION = `At the very end of helpful conversational answers (when relevant and NOT when returning raw JSON/code-only), append a single hidden follow-up tag on a new line in this exact format so the UI can render quick next-step buttons:
[[FOLLOWUPS: Short follow-up question 1 | Short follow-up question 2 | Short follow-up question 3]]`;

export function createDefaultChatConfig() {
  return {
    _id: CHAT_CONFIG_DOC_ID,
    version: 8,
    seedMigrationVersion: 8,
    routingSettings: {
      providerRotationMode: 'priority_failover', // 'priority_failover' | 'primary_secondary' | 'round_robin_providers' | 'fastest_latency'
      primaryProviderId: 'xkiro',
      secondaryProviderId: 'bansos',
      keyRotationMode: 'round_robin', // 'round_robin' | 'highest_balance' | 'first_healthy'
      enableHiddenFallback: true,
      maxFallbackAttempts: 5,
      defaultTimeoutMs: 18000,
      temperature: 0.7,
      maxTokens: 4096,
      enableThinkingLevels: true,
      defaultThinkingLevel: 'medium',
      thinkingPresets: JSON.parse(JSON.stringify(DEFAULT_THINKING_PRESETS)),
      enableToolCalling: true,
      maxToolSteps: 4,
      enabledTools: [...DEFAULT_ENABLED_TOOLS],
      redactVendorBrands: true,
      followUpSuggestionsEnabled: true,
      memoryEnabled: true,
      maxMemoryFacts: 30,
      maxHistoryMessages: 24,
      systemPrompt: DEFAULT_CHAT_SYSTEM_PROMPT,
      freeModelsOnly: ['bang-ai-auto', 'bang-ai-flash', 'bang-ai-search', 'bang-ai-ultra']
    },
    providerCursor: 0,
    providers: [
      {
        id: 'xkiro',
        name: 'xKiro High-Speed Gateway',
        baseUrl: (process.env.XKIRO_BASE_URL || 'https://api.xkiro.com/v1').replace(/\/+$/, ''),
        dialect: 'openai',
        enabled: true,
        priority: 1,
        weight: 60,
        timeoutMs: 11000,
        streamSupported: true,
        notes: 'Sub-1s to 3s ultra-fast streaming pool + native reasoning & live web search.',
        balanceCheck: {
          type: 'xkiro_usage',
          endpoint: '/usage',
          method: 'GET'
        },
        keyCursor: 0,
        apiKeys: [
          {
            id: 'xk_1',
            label: 'xKiro Primary #1',
            key: process.env.XKIRO_API_KEY_1 || 'sk-xt-e2786f0d32f17f1a0211ec5f1333c45379691ec0d6f9c954',
            enabled: true,
            status: 'active',
            balance: 983000,
            maxBalance: 1000000,
            unit: 'tokens',
            details: '1M free daily token allowance'
          },
          {
            id: 'xk_2',
            label: 'xKiro Primary #2',
            key: process.env.XKIRO_API_KEY_2 || 'sk-xt-450bf12af511af1eceb44dd398886c93a08b8bc52341e623',
            enabled: true,
            status: 'active',
            balance: 974000,
            maxBalance: 1000000,
            unit: 'tokens',
            details: '1M free daily token allowance'
          }
        ],
        availableModels: [...VERIFIED_XKIRO_MODELS],
        deadModelsRemoved: [
          'mistralai/mistral-large-2512',
          'minimax/minimax-m3:free',
          'qwen/qwen3-coder-plus:free',
          'stealth/tinsel-alpha:free'
        ]
      },
      {
        id: 'bansos',
        name: 'Bansos Frontier AI',
        baseUrl: (process.env.BANSOS_BASE_URL || 'https://bansos.gratis/v1').replace(/\/+$/, ''),
        dialect: 'auto_smart',
        enabled: true,
        priority: 2,
        weight: 40,
        timeoutMs: 22000,
        streamSupported: true,
        notes: 'Frontier model cluster (GPT-6.2 Astra, Claude Fable 5.2, Kimi K3.1 Pro, Qwen4 Max, GLM-5.4, DeepSeek V4.1). Automatic non-stream fallback if SSE stalls.',
        balanceCheck: {
          type: 'openai_billing',
          subscriptionEndpoint: '/dashboard/billing/subscription',
          usageEndpoint: '/dashboard/billing/usage',
          method: 'GET'
        },
        keyCursor: 0,
        apiKeys: [
          {
            id: 'bs_1',
            label: 'Bansos Frontier Key #1',
            key: process.env.BANSOS_API_KEY_1 || 'sk-r97z57YwcrfTIO9BqFK0bbBItphFwtZxQWQ3t4TteHx3phhT',
            enabled: true,
            status: 'active',
            balance: 50000,
            maxBalance: 50000,
            unit: 'USD',
            details: 'Hard limit $50,000 USD'
          }
        ],
        availableModels: [...VERIFIED_BANSOS_MODELS],
        deadModelsRemoved: ['claude-opus-5.5', 'gpt-6.2-sol']
      },
      {
        id: 'freemodel',
        name: 'FreeModel AI Hub',
        baseUrl: (process.env.FREEMODEL_BASE_URL || 'https://freemodel.in/v1').replace(/\/+$/, ''),
        dialect: 'auto_smart',
        enabled: true,
        priority: 2,
        weight: 50,
        timeoutMs: 14000,
        streamSupported: true,
        customHeaders: {},
        balanceCheck: {
          type: 'freemodel_quota',
          endpoint: '/models',
          method: 'GET'
        },
        keyCursor: 0,
        apiKeys: [
          {
            id: 'fm_1',
            label: 'FreeModel Free Key #1',
            key: process.env.FREEMODEL_API_KEY_1 || 'fm_ef2f3d195366cf4c4ab52a95e209480953aa8916a57d121d',
            enabled: true,
            status: 'active',
            balance: 1000000,
            maxBalance: 1000000,
            unit: 'tokens',
            details: '1M Free Tokens / 30d • 30 RPM • 5 Models'
          }
        ],
        availableModels: [...VERIFIED_FREEMODEL_MODELS],
        deadModelsRemoved: []
      }
    ],
    models: [
      {
        key: 'bang-ai-auto',
        name: 'Bang AI 5.0 Auto',
        shortName: '5.0 Auto',
        tag: 'Auto • Smart Router',
        badge: 'AUTO',
        badgeColor: 'linear-gradient(135deg, #10b981, #06b6d4)',
        desc: 'Intelligent router picks the fastest or deepest engine dynamically per prompt.',
        tier: 'free',
        enabled: true,
        maxTokens: 4096,
        temperature: 0.7,
        supportsVision: true,
        supportsReasoning: true,
        supportsSearch: true,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'medium',
        primary: { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
        fallbackChain: [
          { providerId: 'freemodel', modelId: 'deepseek-v4.1-flash-1017' },
          { providerId: 'freemodel', modelId: 'gpt-6.2-astra' },
          { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max:free' },
          { providerId: 'xkiro', modelId: 'cohere/command-a' },
          { providerId: 'bansos', modelId: 'kimi-k3.1-pro' },
          { providerId: 'bansos', modelId: 'gpt-6.2-astra' }
        ]
      },
      {
        key: 'bang-ai-apex',
        name: 'Bang AI 5.0 Apex',
        shortName: '5.0 Apex',
        tag: 'Frontier • Deep Intelligence',
        badge: 'APEX',
        badgeColor: 'linear-gradient(135deg, #f97316, #ec4899)',
        desc: 'Next-gen frontier flagship for complex architecture, long-form strategy, and flagship accuracy.',
        tier: 'pro',
        enabled: true,
        maxTokens: 6000,
        temperature: 0.65,
        supportsVision: true,
        supportsReasoning: true,
        supportsSearch: false,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'high',
        primary: { providerId: 'freemodel', modelId: 'gpt-6.2-astra' },
        fallbackChain: [
          { providerId: 'bansos', modelId: 'gpt-6.2-astra' },
          { providerId: 'freemodel', modelId: 'grok-4.7' },
          { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
          { providerId: 'bansos', modelId: 'kimi-k3.1-pro' },
          { providerId: 'bansos', modelId: 'claude-fable-5.2' },
          { providerId: 'xkiro', modelId: 'qwen/qwen3.5-397b-a17b:free' }
        ]
      },
      {
        key: 'bang-ai-ultra',
        name: 'Bang AI 5.0 Ultra',
        shortName: '5.0 Ultra',
        tag: '1M Context • Flagship',
        badge: 'ULTRA',
        badgeColor: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
        desc: 'High-speed frontier flagship with 1M context, crisp writing, coding mastery, and fast response.',
        tier: 'free',
        enabled: true,
        maxTokens: 4096,
        temperature: 0.7,
        supportsVision: true,
        supportsReasoning: true,
        supportsSearch: false,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'medium',
        primary: { providerId: 'freemodel', modelId: 'deepseek-v4.1-flash-1017' },
        fallbackChain: [
          { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
          { providerId: 'xkiro', modelId: 'qwen/qwen3.5-397b-a17b:free' },
          { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max:free' },
          { providerId: 'bansos', modelId: 'qwen4-max' },
          { providerId: 'bansos', modelId: 'kimi-k3.1-pro' }
        ]
      },
      {
        key: 'bang-ai-thinking',
        name: 'Bang AI 5.0 Thinking',
        shortName: '5.0 Thinking',
        tag: 'Chain-of-Thought • Logic',
        badge: 'THINKING',
        badgeColor: 'linear-gradient(135deg, #a855f7, #ec4899)',
        desc: 'Deliberate step-by-step reasoning engine for math, logic proofs, and deep system audits.',
        tier: 'pro',
        enabled: true,
        maxTokens: 4096,
        temperature: 0.35,
        supportsVision: true,
        supportsReasoning: true,
        supportsSearch: false,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'high',
        primary: { providerId: 'freemodel', modelId: 'gpt-6.2-astra' },
        fallbackChain: [
          { providerId: 'freemodel', modelId: 'grok-4.7' },
          { providerId: 'xkiro', modelId: 'cohere/command-a-reasoning' },
          { providerId: 'freemodel', modelId: 'glm-5.3-flash' },
          { providerId: 'xkiro', modelId: 'cohere/command-a-plus' },
          { providerId: 'bansos', modelId: 'kimi-k3.1-pro' }
        ]
      },
      {
        key: 'bang-ai-search',
        name: 'Bang AI 5.0 Search',
        shortName: '5.0 Search',
        tag: 'Live Web • Real-Time Citations',
        badge: 'LIVE WEB',
        badgeColor: 'linear-gradient(135deg, #0284c7, #38bdf8)',
        desc: 'Real-time live web intelligence, breaking trends, and cited viral research.',
        tier: 'free',
        enabled: true,
        maxTokens: 3500,
        temperature: 0.5,
        supportsVision: false,
        supportsReasoning: false,
        supportsSearch: true,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'low',
        primary: { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max:free' },
        fallbackChain: [
          { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max-preview:free' },
          { providerId: 'freemodel', modelId: 'gpt-6.2-astra' },
          { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
          { providerId: 'bansos', modelId: 'gemini-4-carbon' }
        ]
      },
      {
        key: 'bang-ai-flash',
        name: 'Bang AI 5.0 Flash',
        shortName: '5.0 Flash',
        tag: 'Instant • Sub-1s Speed',
        badge: 'FASTEST',
        badgeColor: 'linear-gradient(135deg, #f59e0b, #ef4444)',
        desc: 'Sub-second generation for rapid hooks, instant answers, and crisp drafting.',
        tier: 'free',
        enabled: true,
        maxTokens: 2048,
        temperature: 0.7,
        supportsVision: true,
        supportsReasoning: false,
        supportsSearch: false,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'low',
        primary: { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
        fallbackChain: [
          { providerId: 'freemodel', modelId: 'deepseek-v4.1-flash-1017' },
          { providerId: 'xkiro', modelId: 'cohere/command-a' },
          { providerId: 'freemodel', modelId: 'glm-5.3-flash' },
          { providerId: 'xkiro', modelId: 'qwen/qwen3.7-flash:free' }
        ]
      },
      {
        key: 'bang-ai-coder',
        name: 'Bang AI 5.0 Coder',
        shortName: '5.0 Coder',
        tag: 'Full Apps • Code & Canvas',
        badge: 'CODER',
        badgeColor: 'linear-gradient(135deg, #059669, #10b981)',
        desc: 'Specialized for full-stack apps, interactive websites, n8n payloads, and production scripts.',
        tier: 'pro',
        enabled: true,
        maxTokens: 6000,
        temperature: 0.35,
        supportsVision: true,
        supportsReasoning: true,
        supportsSearch: false,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'high',
        primary: { providerId: 'freemodel', modelId: 'gpt-6.2-astra' },
        fallbackChain: [
          { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max:free' },
          { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
          { providerId: 'bansos', modelId: 'claude-fable-5.2' },
          { providerId: 'freemodel', modelId: 'deepseek-v4.1-flash-1017' },
          { providerId: 'freemodel', modelId: 'glm-5.3-flash' }
        ]
      },
      {
        key: 'bang-ai-vision',
        name: 'Bang AI 5.0 Vision',
        shortName: '5.0 Vision',
        tag: 'Vision • Multimodal',
        badge: 'VISION',
        badgeColor: 'linear-gradient(135deg, #3b82f6, #6366f1)',
        desc: 'Analyzes images, screenshots, diagrams, and thumbnail composition at high detail.',
        tier: 'pro',
        enabled: true,
        maxTokens: 2048,
        temperature: 0.5,
        supportsVision: true,
        supportsReasoning: false,
        supportsSearch: false,
        supportsThinkingLevels: true,
        defaultThinkingLevel: 'medium',
        primary: { providerId: 'freemodel', modelId: 'gpt-6.2-astra' },
        fallbackChain: [
          { providerId: 'freemodel', modelId: 'claude-haiku-5.5' },
          { providerId: 'freemodel', modelId: 'deepseek-v4.1-flash-1017' },
          { providerId: 'freemodel', modelId: 'grok-4.7' },
          { providerId: 'xkiro', modelId: 'qwen/qwen3-vl-plus:free' },
          { providerId: 'bansos', modelId: 'gemini-4-carbon' }
        ]
      }
    ],
    updatedAt: new Date().toISOString(),
    updatedBy: 'system-chat-v2-seed'
  };
}

let cachedChatConfig = null;
let cachedChatConfigAt = 0;
const CHAT_CONFIG_CACHE_TTL_MS = 5 * 1000;
const runtimeKeyCooldowns = new Map();

export function invalidateChatConfigCache() {
  cachedChatConfig = null;
  cachedChatConfigAt = 0;
  clearXkiroPoolCache();
}

function normalizeProviderRecord(raw, fallbackDef = null) {
  const baseUrl = String(raw?.baseUrl || fallbackDef?.baseUrl || '').trim().replace(/\/+$/, '');
  const id = String(raw?.id || fallbackDef?.id || `prov_${Date.now()}`).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const keys = Array.isArray(raw?.apiKeys) ? raw.apiKeys : (fallbackDef?.apiKeys || []);
  const normKeys = [];
  const seen = new Set();
  keys.forEach((entry, idx) => {
    const rawKey = typeof entry === 'string' ? entry : entry?.key;
    const cleanedKey = String(rawKey || '').trim();
    if (!cleanedKey || seen.has(cleanedKey)) return;
    seen.add(cleanedKey);
    normKeys.push({
      id: (typeof entry === 'object' && entry.id) ? String(entry.id) : `${id}_k_${idx + 1}`,
      label: (typeof entry === 'object' && entry.label) ? String(entry.label) : `${raw?.name || id} Key #${idx + 1}`,
      key: cleanedKey,
      enabled: typeof entry === 'object' ? entry.enabled !== false : true,
      status: (typeof entry === 'object' && entry.status) ? String(entry.status) : 'active',
      balance: typeof entry === 'object' && entry.balance !== undefined ? entry.balance : null,
      maxBalance: typeof entry === 'object' && entry.maxBalance !== undefined ? entry.maxBalance : null,
      unit: typeof entry === 'object' && entry.unit ? String(entry.unit) : '',
      details: typeof entry === 'object' && entry.details ? String(entry.details) : '',
      lastCheckedAt: (typeof entry === 'object' && entry.lastCheckedAt) || null,
      lastLatencyMs: typeof entry === 'object' && entry.lastLatencyMs !== undefined ? entry.lastLatencyMs : null,
      lastError: (typeof entry === 'object' && entry.lastError) || null
    });
  });

  const availModels = Array.isArray(raw?.availableModels)
    ? [...new Set(raw.availableModels.map(m => String(m || '').trim()).filter(Boolean))]
    : (fallbackDef?.availableModels || []);

  return {
    id,
    name: String(raw?.name || fallbackDef?.name || id).trim(),
    baseUrl,
    dialect: ['openai', 'openai_responses', 'anthropic'].includes(raw?.dialect) ? raw.dialect : (fallbackDef?.dialect || 'openai'),
    enabled: raw?.enabled !== false,
    priority: Number.isFinite(Number(raw?.priority)) ? Number(raw.priority) : (fallbackDef?.priority || 10),
    weight: Number.isFinite(Number(raw?.weight)) ? Math.max(1, Number(raw.weight)) : (fallbackDef?.weight || 50),
    timeoutMs: Number.isFinite(Number(raw?.timeoutMs)) ? Math.max(3000, Math.min(45000, Number(raw.timeoutMs))) : (fallbackDef?.timeoutMs || 18000),
    streamSupported: raw?.streamSupported !== false,
    notes: String(raw?.notes ?? fallbackDef?.notes ?? ''),
    customHeaders: (raw?.customHeaders && typeof raw.customHeaders === 'object') ? raw.customHeaders : {},
    balanceCheck: (raw?.balanceCheck && typeof raw.balanceCheck === 'object')
      ? raw.balanceCheck
      : (fallbackDef?.balanceCheck || { type: 'openai_billing', subscriptionEndpoint: '/dashboard/billing/subscription', usageEndpoint: '/dashboard/billing/usage', method: 'GET' }),
    keyCursor: Number.isFinite(Number(raw?.keyCursor)) ? Number(raw.keyCursor) : 0,
    avgLatencyMs: Number.isFinite(Number(raw?.avgLatencyMs)) ? Number(raw.avgLatencyMs) : null,
    apiKeys: normKeys,
    availableModels: availModels,
    disabledModels: Array.isArray(raw?.disabledModels)
      ? [...new Set(raw.disabledModels.map(m => String(m || '').trim()).filter(Boolean))]
      : (fallbackDef?.disabledModels || []),
    deadModelsRemoved: Array.isArray(raw?.deadModelsRemoved) ? raw.deadModelsRemoved : (fallbackDef?.deadModelsRemoved || [])
  };
}

function normalizeModelRecord(raw, fallbackDef = null) {
  const key = String(raw?.key || fallbackDef?.key || '').trim();
  if (!key) return null;
  const fallbackChainRaw = Array.isArray(raw?.fallbackChain) ? raw.fallbackChain : (fallbackDef?.fallbackChain || []);
  const fallbackChain = fallbackChainRaw
    .filter(item => item && item.providerId && item.modelId)
    .map(item => ({ providerId: String(item.providerId).trim(), modelId: String(item.modelId).trim() }));

  return {
    key,
    name: String(raw?.name || fallbackDef?.name || key).trim(),
    shortName: String(raw?.shortName || fallbackDef?.shortName || raw?.name || key).trim(),
    tag: String(raw?.tag || fallbackDef?.tag || '').trim(),
    badge: String(raw?.badge || fallbackDef?.badge || 'PRO').trim(),
    badgeColor: String(raw?.badgeColor || fallbackDef?.badgeColor || 'linear-gradient(135deg, #6366f1, #8b5cf6)'),
    desc: String(raw?.desc || fallbackDef?.desc || '').trim(),
    tier: raw?.tier === 'free' ? 'free' : (fallbackDef?.tier || 'pro'),
    enabled: raw?.enabled !== false,
    maxTokens: Number.isFinite(Number(raw?.maxTokens)) ? Number(raw.maxTokens) : (fallbackDef?.maxTokens || 4096),
    temperature: Number.isFinite(Number(raw?.temperature)) ? Number(raw.temperature) : (fallbackDef?.temperature ?? 0.7),
    supportsVision: raw?.supportsVision !== undefined ? Boolean(raw.supportsVision) : Boolean(fallbackDef?.supportsVision),
    supportsReasoning: raw?.supportsReasoning !== undefined ? Boolean(raw.supportsReasoning) : Boolean(fallbackDef?.supportsReasoning),
    supportsSearch: raw?.supportsSearch !== undefined ? Boolean(raw.supportsSearch) : Boolean(fallbackDef?.supportsSearch),
    supportsThinkingLevels: raw?.supportsThinkingLevels !== undefined ? Boolean(raw.supportsThinkingLevels) : (fallbackDef?.supportsThinkingLevels !== false),
    defaultThinkingLevel: String(raw?.defaultThinkingLevel || fallbackDef?.defaultThinkingLevel || 'inherit').trim().toLowerCase(),
    primary: (raw?.primary && raw.primary.providerId && raw.primary.modelId)
      ? { providerId: String(raw.primary.providerId).trim(), modelId: String(raw.primary.modelId).trim() }
      : (fallbackDef?.primary || { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max:free' }),
    fallbackChain
  };
}

/**
 * Load Chat Configuration from MongoDB (auto-seeding clean verified config & syncing Key Vault keys).
 */
export async function loadChatConfiguration(db = null, { forceFresh = false } = {}) {
  const now = Date.now();
  if (!forceFresh && cachedChatConfig && (now - cachedChatConfigAt < CHAT_CONFIG_CACHE_TTL_MS)) {
    return cachedChatConfig;
  }

  let resolvedDb = db;
  if (!resolvedDb || typeof resolvedDb.collection !== 'function') {
    resolvedDb = await getDb().catch(() => null);
  }

  const seed = createDefaultChatConfig();

  if (!resolvedDb || typeof resolvedDb.collection !== 'function') {
    return seed;
  }

  let existing = null;
  let xkDoc = null;
  let plDoc = null;
  try {
    [existing, xkDoc, plDoc] = await Promise.all([
      resolvedDb.collection('system_config').findOne({ _id: CHAT_CONFIG_DOC_ID }).catch(() => null),
      resolvedDb.collection('api_keys').findOne({ _id: 'xkiro_keys' }).catch(() => null),
      resolvedDb.collection('api_keys').findOne({ _id: 'primary_llm_keys' }).catch(() => null)
    ]);
  } catch (e) {}

  let finalDoc = seed;

  if (existing && typeof existing === 'object') {
    const seedProvMap = new Map(seed.providers.map(p => [p.id, p]));
    const seedModelMap = new Map(seed.models.map(m => [m.key, m]));

    const providers = (Array.isArray(existing.providers) && existing.providers.length > 0 ? existing.providers : seed.providers)
      .map(p => normalizeProviderRecord(p, seedProvMap.get(String(p?.id || '').toLowerCase())))
      .filter(Boolean);

    let models = (Array.isArray(existing.models) && existing.models.length > 0 ? existing.models : seed.models)
      .map(m => normalizeModelRecord(m, seedModelMap.get(m?.key)))
      .filter(Boolean);

    let needsMigrationPersist = false;
    const prevMigrationVer = Number(existing.seedMigrationVersion || 0);
    if (prevMigrationVer < 7) {
      // Auto-merge newly introduced seed providers, multi-dialect auto_smart upgrade & thinking/coder routing fixes
      const existingIds = new Set(providers.map(p => p.id));
      for (const sp of seed.providers) {
        if (!existingIds.has(sp.id)) {
          providers.push(normalizeProviderRecord(sp, sp));
          needsMigrationPersist = true;
        }
      }
      if (prevMigrationVer < 7) {
        for (const p of providers) {
          if ((p.id === 'freemodel' || p.id === 'bansos') && p.dialect === 'openai') {
            p.dialect = 'auto_smart';
            needsMigrationPersist = true;
          }
        }
      }
      const existingModelMap = new Map(models.map(m => [m.key, m]));
      for (const sm of seed.models) {
        const em = existingModelMap.get(sm.key);
        if (!em) {
          models.push(sm);
          needsMigrationPersist = true;
        } else {
          if (prevMigrationVer < 4) {
            em.primary = sm.primary;
            em.fallbackChain = sm.fallbackChain;
            em.supportsVision = sm.supportsVision;
            em.supportsReasoning = sm.supportsReasoning;
          }
          // Migration v6: prioritize gpt-6.2-astra -> qwen3.8-max on bang-ai-coder (fast TTFT on long full-power prompts)
          if (prevMigrationVer < 6 && sm.key === 'bang-ai-coder') {
            em.primary = sm.primary;
            em.fallbackChain = sm.fallbackChain;
          }
          if (em.supportsThinkingLevels === undefined) em.supportsThinkingLevels = sm.supportsThinkingLevels !== false;
          if (!em.defaultThinkingLevel || em.defaultThinkingLevel === 'inherit') {
            em.defaultThinkingLevel = sm.defaultThinkingLevel || 'inherit';
          }
          needsMigrationPersist = true;
        }
      }
    }

    const mergedRoutingSettings = {
      ...seed.routingSettings,
      ...(existing.routingSettings || {}),
      thinkingPresets: {
        low: { ...DEFAULT_THINKING_PRESETS.low, ...(existing.routingSettings?.thinkingPresets?.low || {}) },
        medium: { ...DEFAULT_THINKING_PRESETS.medium, ...(existing.routingSettings?.thinkingPresets?.medium || {}) },
        high: { ...DEFAULT_THINKING_PRESETS.high, ...(existing.routingSettings?.thinkingPresets?.high || {}) }
      }
    };

    if (prevMigrationVer < 8) {
      const prevTools = Array.isArray(existing.routingSettings?.enabledTools) ? existing.routingSettings.enabledTools : [];
      const mergedTools = Array.from(new Set([...prevTools, ...DEFAULT_ENABLED_TOOLS]));
      mergedRoutingSettings.enabledTools = mergedTools;
      mergedRoutingSettings.maxToolSteps = Math.max(4, Number(existing.routingSettings?.maxToolSteps || 0));
      needsMigrationPersist = true;
    }

    finalDoc = {
      ...seed,
      ...existing,
      version: Math.max(8, Number(existing.version || 8)),
      seedMigrationVersion: Math.max(8, Number(existing.seedMigrationVersion || 0)),
      routingSettings: mergedRoutingSettings,
      providers,
      models
    };

    if (needsMigrationPersist) {
      try {
        await resolvedDb.collection('system_config').updateOne(
          { _id: CHAT_CONFIG_DOC_ID },
          {
            $set: {
              version: finalDoc.version,
              seedMigrationVersion: 8,
              routingSettings: finalDoc.routingSettings,
              providers: finalDoc.providers,
              models: finalDoc.models
            }
          }
        );
      } catch (e) {}
    }
  } else {
    // First-run auto-seed: merge any extra xkiro/primary_llm_keys already saved in Key Vault
    const xkProv = finalDoc.providers.find(p => p.id === 'xkiro');
    if (xkProv) {
      const seenKeys = new Set(xkProv.apiKeys.map(k => k.key));
      for (const srcDoc of [xkDoc, plDoc]) {
        const list = Array.isArray(srcDoc?.keys) && srcDoc.keys.length ? srcDoc.keys : (Array.isArray(srcDoc?.pool) ? srcDoc.pool : []);
        for (const item of list) {
          const rawKey = String(typeof item === 'string' ? item : item?.key || '').trim();
          if (rawKey && !seenKeys.has(rawKey)) {
            seenKeys.add(rawKey);
            xkProv.apiKeys.push({
              id: `xk_vault_${xkProv.apiKeys.length + 1}`,
              label: (typeof item === 'object' && item?.label) ? item.label : `Vault xKiro #${xkProv.apiKeys.length + 1}`,
              key: rawKey,
              enabled: typeof item === 'object' ? item?.disabled !== true && item?.enabled !== false : true,
              status: (typeof item === 'object' && item?.status) || 'active',
              balance: typeof item === 'object' ? (item.balance ?? null) : null,
              maxBalance: typeof item === 'object' ? (item.max ?? item.maxBalance ?? 1000000) : 1000000,
              unit: (typeof item === 'object' && item?.unit) || 'tokens',
              details: 'Imported from Key Vault'
            });
          }
        }
      }
    }

    try {
      await resolvedDb.collection('system_config').updateOne(
        { _id: CHAT_CONFIG_DOC_ID },
        { $setOnInsert: finalDoc },
        { upsert: true }
      );
    } catch (e) {}
  }

  cachedChatConfig = finalDoc;
  cachedChatConfigAt = now;
  return finalDoc;
}

/**
 * Persist updated Chat Configuration and mirror xKiro keys into api_keys.xkiro_keys + platform_settings.
 */
export async function saveChatConfiguration(db, patch = {}, updatedBy = 'admin') {
  const resolvedDb = db || await getDb();
  const current = await loadChatConfiguration(resolvedDb, { forceFresh: true });
  const seed = createDefaultChatConfig();
  const seedProvMap = new Map(seed.providers.map(p => [p.id, p]));
  const seedModelMap = new Map(seed.models.map(m => [m.key, m]));

  const nextProviders = Array.isArray(patch.providers)
    ? patch.providers.map(p => normalizeProviderRecord(p, seedProvMap.get(String(p?.id || '').toLowerCase()))).filter(Boolean)
    : current.providers;

  const nextModels = Array.isArray(patch.models)
    ? patch.models.map(m => normalizeModelRecord(m, seedModelMap.get(m?.key))).filter(Boolean)
    : current.models;

  const nextRouting = {
    ...current.routingSettings,
    ...(patch.routingSettings || {})
  };

  const nextDoc = {
    ...current,
    ...patch,
    _id: CHAT_CONFIG_DOC_ID,
    routingSettings: nextRouting,
    providers: nextProviders,
    models: nextModels,
    updatedAt: new Date().toISOString(),
    updatedBy
  };

  await resolvedDb.collection('system_config').updateOne(
    { _id: CHAT_CONFIG_DOC_ID },
    { $set: nextDoc },
    { upsert: true }
  );

  // Sync xkiro keys back into api_keys.xkiro_keys so Key Vault + thumbnail.js stay synced
  const xkProv = nextProviders.find(p => p.id === 'xkiro');
  if (xkProv && Array.isArray(xkProv.apiKeys)) {
    try {
      await resolvedDb.collection('api_keys').updateOne(
        { _id: 'xkiro_keys' },
        {
          $set: {
            keys: xkProv.apiKeys.map(k => ({
              key: k.key,
              label: k.label,
              status: k.enabled ? (k.status || 'active') : 'disabled',
              disabled: !k.enabled,
              balance: k.balance,
              max: k.maxBalance || 1000000,
              unit: k.unit || 'tokens',
              details: k.details || ''
            })),
            pool: xkProv.apiKeys.filter(k => k.enabled).map(k => k.key),
            updatedAt: new Date().toISOString()
          }
        },
        { upsert: true }
      );
    } catch (e) {}
  }

  // Also keep freeModelsOnly aligned in billing_configuration & platform_settings.chatSettings
  try {
    await resolvedDb.collection('system_config').updateOne(
      { _id: 'platform_settings' },
      {
        $set: {
          chatSettings: {
            activeModel: patch.activeDefaultModel || 'bang-ai-auto',
            maxTokens: nextRouting.maxTokens || 4096,
            temperature: nextRouting.temperature ?? 0.7,
            systemPrompt: nextRouting.systemPrompt
          },
          updatedAt: new Date().toISOString()
        }
      },
      { upsert: true }
    );
  } catch (e) {}

  invalidateChatConfigCache();
  return loadChatConfiguration(resolvedDb, { forceFresh: true });
}

/**
 * Strip sensitive secret values when sending config to public / authenticated non-admin users.
 */
export function buildPublicModelsCatalog(config) {
  const models = (config?.models || []).filter(m => m.enabled !== false);
  return models.map(m => ({
    key: m.key,
    name: m.name,
    shortName: m.shortName || m.name,
    tag: m.tag,
    badge: m.badge,
    badgeColor: m.badgeColor,
    desc: m.desc,
    tier: m.tier || 'pro',
    maxTokens: m.maxTokens || 4096,
    supportsVision: Boolean(m.supportsVision),
    supportsReasoning: Boolean(m.supportsReasoning),
    supportsSearch: Boolean(m.supportsSearch),
    supportsThinkingLevels: m.supportsThinkingLevels !== false,
    defaultThinkingLevel: String(m.defaultThinkingLevel || 'inherit')
  }));
}

export function buildPublicThinkingConfig(config) {
  const rs = config?.routingSettings || {};
  const presets = rs.thinkingPresets || {};
  return {
    enabled: rs.enableThinkingLevels !== false,
    defaultLevel: normalizeThinkingLevel(rs.defaultThinkingLevel, 'medium'),
    levels: ['low', 'medium', 'high'].map(k => ({
      key: k,
      label: presets[k]?.label || DEFAULT_THINKING_PRESETS[k].label,
      desc: presets[k]?.desc || DEFAULT_THINKING_PRESETS[k].desc,
      maxTokens: Number(presets[k]?.maxTokens || DEFAULT_THINKING_PRESETS[k].maxTokens)
    }))
  };
}

/**
 * Build admin-visible config (Admin JWT only — explicitly includes visible keys for Eye Toggle & rotation inspection).
 */
export function buildAdminConfigView(config) {
  return {
    ...config,
    providers: (config.providers || []).map(p => ({
      ...p,
      apiKeys: (p.apiKeys || []).map(k => ({
        ...k,
        maskedKey: maskXkiroKey(k.key)
      }))
    }))
  };
}

/**
 * Live Balance & Quota Probe for any provider + key!
 */
export async function probeProviderKeyBalance(provider, apiKey, timeoutMs = 9000) {
  const baseUrl = String(provider?.baseUrl || '').trim().replace(/\/+$/, '');
  const cleanedKey = String(apiKey || '').trim();
  const check = provider?.balanceCheck || {};
  const checkType = check.type || (baseUrl.includes('xkiro.com') ? 'xkiro_usage' : (baseUrl.includes('freemodel.in') ? 'freemodel_quota' : 'openai_billing'));
  const startedAt = Date.now();

  if (!baseUrl || !cleanedKey) {
    return { status: 'invalid', balance: 0, maxBalance: 0, unit: '', details: 'Missing base URL or API key', latencyMs: 0 };
  }

  const fetchWithTimeout = async (url, opts = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...opts, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    // 1. xKiro /v1/usage
    if (checkType === 'xkiro_usage') {
      const endpoint = check.endpoint || '/usage';
      const targetUrl = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
      const res = await fetchWithTimeout(targetUrl, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) }
      });
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          status: res.status === 429 ? 'rate_limited' : 'invalid',
          balance: 0,
          maxBalance: 1000000,
          unit: 'tokens',
          latencyMs,
          details: `HTTP ${res.status}: ${errText.slice(0, 100) || 'Unauthorized or exhausted'}`
        };
      }
      const j = await res.json().catch(() => ({}));
      const freeTokens = Number(j.free_tokens?.remaining ?? 0) + Number(j.free_tokens?.bonus_remaining ?? 0);
      const dailyLimit = Math.max(1000000, Number(j.free_tokens?.limit_per_day || 1000000));
      const walletUsd = parseFloat(j.wallet?.available_usd ?? j.wallet?.balance_usd ?? 0) || 0;
      const userName = j.user?.name || provider.name || 'Active';

      if (walletUsd > 0) {
        return {
          status: 'active',
          balance: walletUsd,
          maxBalance: Math.max(20, walletUsd),
          unit: 'USD',
          latencyMs,
          details: `${userName} • $${walletUsd.toFixed(2)} USD + ${freeTokens.toLocaleString()} free tokens/day`
        };
      }

      return {
        status: freeTokens > 50000 ? 'active' : (freeTokens > 0 ? 'low' : 'exhausted'),
        balance: freeTokens,
        maxBalance: dailyLimit,
        unit: 'tokens',
        latencyMs,
        details: `${userName} • ${freeTokens.toLocaleString()} / ${dailyLimit.toLocaleString()} tokens left today`
      };
    }

    // 1.5 FreeModel Quota & Rate-Limit Header Check via /v1/models (zero token cost)
    if (checkType === 'freemodel_quota' || (checkType === 'probe_chat' && baseUrl.includes('freemodel.in'))) {
      const endpoint = check.endpoint || '/models';
      const targetUrl = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
      const res = await fetchWithTimeout(targetUrl, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) }
      });
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          status: res.status === 429 ? 'rate_limited' : (res.status === 402 ? 'exhausted' : 'invalid'),
          balance: 0,
          maxBalance: 1000000,
          unit: 'tokens',
          latencyMs,
          details: `HTTP ${res.status}: ${errText.slice(0, 110) || 'Unauthorized or exhausted'}`
        };
      }
      const remTokRaw = res.headers.get('x-ratelimit-remaining-tokens');
      const limTokRaw = res.headers.get('x-ratelimit-limit-tokens');
      const remRpm = res.headers.get('x-ratelimit-remaining');
      const limRpm = res.headers.get('x-ratelimit-limit');
      const j = await res.json().catch(() => ({}));
      const modelCount = Array.isArray(j?.data) ? j.data.length : 0;
      const limitTokens = Number(limTokRaw || 1000000) || 1000000;
      const remainingTokens = remTokRaw !== null ? Number(remTokRaw) : limitTokens;
      const rpmText = (remRpm && limRpm) ? ` • ${remRpm}/${limRpm} RPM` : '';
      return {
        status: remainingTokens <= 0 ? 'exhausted' : (remainingTokens < 50000 ? 'low' : 'active'),
        balance: Number.isFinite(remainingTokens) ? remainingTokens : limitTokens,
        maxBalance: limitTokens,
        unit: 'tokens',
        latencyMs,
        details: `${Number(remainingTokens).toLocaleString()} / ${Number(limitTokens).toLocaleString()} tokens left${rpmText} • ${modelCount} models`
      };
    }

    // 2. OpenAI / NewAPI / OneAPI / Bansos billing endpoints
    if (checkType === 'openai_billing') {
      const subPath = check.subscriptionEndpoint || '/dashboard/billing/subscription';
      const usagePath = check.usageEndpoint || '/dashboard/billing/usage';
      const today = new Date().toISOString().slice(0, 10);
      const startMonth = today.slice(0, 8) + '01';
      const subUrl = subPath.startsWith('http') ? subPath : `${baseUrl}${subPath}`;
      const usageUrl = usagePath.startsWith('http')
        ? usagePath
        : `${baseUrl}${usagePath}${usagePath.includes('?') ? '&' : '?'}start_date=${startMonth}&end_date=${today}`;

      const [subRes, usageRes] = await Promise.all([
        fetchWithTimeout(subUrl, { headers: { Authorization: `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) } }).catch(() => null),
        fetchWithTimeout(usageUrl, { headers: { Authorization: `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) } }).catch(() => null)
      ]);
      const latencyMs = Date.now() - startedAt;

      if (subRes && subRes.ok) {
        const subJson = await subRes.json().catch(() => ({}));
        const usageJson = usageRes && usageRes.ok ? await usageRes.json().catch(() => ({})) : {};
        const hardLimit = Number(subJson.hard_limit_usd ?? subJson.system_hard_limit_usd ?? subJson.soft_limit_usd ?? 0);
        const totalUsageUsd = Number(usageJson.total_usage ?? 0) / 100;
        const remaining = Math.max(0, Number((hardLimit - totalUsageUsd).toFixed(4)));
        return {
          status: hardLimit <= 0 ? 'active' : (remaining > 0.5 ? 'active' : (remaining > 0 ? 'low' : 'exhausted')),
          balance: hardLimit > 0 ? remaining : 1,
          maxBalance: Math.max(remaining, hardLimit || 100),
          unit: 'USD',
          latencyMs,
          details: hardLimit > 0
            ? `$${remaining.toLocaleString()} / $${hardLimit.toLocaleString()} USD remaining (Used: $${totalUsageUsd.toFixed(4)})`
            : 'Key active (unlimited / custom quota)'
        };
      }

      // Fallback check via /models if billing endpoints are disabled by provider
      const modelsRes = await fetchWithTimeout(`${baseUrl}/models`, {
        headers: { Authorization: `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) }
      });
      const modelsLatency = Date.now() - startedAt;
      if (modelsRes.ok) {
        const mj = await modelsRes.json().catch(() => ({}));
        const count = Array.isArray(mj?.data) ? mj.data.length : 0;
        return {
          status: 'active',
          balance: count || 1,
          maxBalance: Math.max(10, count),
          unit: count ? 'models' : 'active',
          latencyMs: modelsLatency,
          details: `Verified via /models (${count} models accessible; billing API not exposed)`
        };
      }

      const errText = await modelsRes.text().catch(() => '');
      return {
        status: modelsRes.status === 429 ? 'rate_limited' : 'invalid',
        balance: 0,
        maxBalance: 100,
        unit: 'USD',
        latencyMs: modelsLatency,
        details: `HTTP ${modelsRes.status}: ${errText.slice(0, 100) || 'Authentication failed'}`
      };
    }

    // 3. Custom GET balance URL
    if (checkType === 'custom_get' && check.endpoint) {
      const targetUrl = check.endpoint.startsWith('http') ? check.endpoint : `${baseUrl}${check.endpoint.startsWith('/') ? '' : '/'}${check.endpoint}`;
      const res = await fetchWithTimeout(targetUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) }
      });
      const latencyMs = Date.now() - startedAt;
      const text = await res.text().catch(() => '');
      let json = null;
      try { json = JSON.parse(text); } catch {}
      if (!res.ok) {
        return { status: res.status === 429 ? 'rate_limited' : 'invalid', balance: 0, maxBalance: 100, unit: 'USD', latencyMs, details: `HTTP ${res.status}: ${text.slice(0, 100)}` };
      }
      const numeric = Number(json?.balance ?? json?.remaining ?? json?.credits ?? json?.data?.balance ?? json?.wallet?.available_usd ?? 1);
      return {
        status: Number.isFinite(numeric) && numeric <= 0 ? 'exhausted' : 'active',
        balance: Number.isFinite(numeric) ? numeric : 1,
        maxBalance: Math.max(100, Number.isFinite(numeric) ? numeric : 100),
        unit: String(json?.unit || check.unit || 'credits'),
        latencyMs,
        details: json ? JSON.stringify(json).slice(0, 130) : text.slice(0, 130)
      };
    }

    // 4. Generic /models check
    const res = await fetchWithTimeout(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${cleanedKey}`, ...(provider.customHeaders || {}) }
    });
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { status: res.status === 429 ? 'rate_limited' : 'invalid', balance: 0, maxBalance: 0, unit: '', latencyMs, details: `HTTP ${res.status}: ${errText.slice(0, 90)}` };
    }
    const j = await res.json().catch(() => ({}));
    return {
      status: 'active',
      balance: Array.isArray(j?.data) ? j.data.length : 1,
      maxBalance: Array.isArray(j?.data) ? j.data.length : 1,
      unit: 'models',
      latencyMs,
      details: `Active • ${(j?.data || []).length} models accessible`
    };
  } catch (err) {
    return {
      status: 'error',
      balance: 0,
      maxBalance: 0,
      unit: '',
      latencyMs: Date.now() - startedAt,
      details: err?.name === 'AbortError' ? `Timed out after ${timeoutMs}ms` : (err?.message || 'Network failure')
    };
  }
}

/**
 * Discover models from provider GET /v1/models and optionally live-test selected ones.
 */
export async function discoverAndProbeProviderModels(provider, apiKey, { modelsToTest = [], testLive = false, timeoutMs = 12000 } = {}) {
  const baseUrl = String(provider?.baseUrl || '').trim().replace(/\/+$/, '');
  const key = String(apiKey || provider?.apiKeys?.find(k => k.enabled)?.key || '').trim();
  if (!baseUrl || !key) {
    return { ok: false, error: 'Missing baseUrl or API key', discovered: [], probed: [] };
  }

  let discovered = [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${key}`, ...(provider.customHeaders || {}) },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      if (Array.isArray(json?.data)) {
        discovered = json.data.map(m => String(m?.id || '').trim()).filter(Boolean);
      }
    }
  } catch (e) {}

  if (!testLive) {
    return { ok: true, discovered, probed: [] };
  }

  const queue = modelsToTest.length > 0
    ? modelsToTest
    : (Array.isArray(provider?.availableModels) && provider.availableModels.length > 0
        ? provider.availableModels
        : discovered.slice(0, 12));

  const probed = [];
  for (const modelId of queue) {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
          ...(provider.customHeaders || {})
        },
        body: JSON.stringify({
          model: modelId,
          messages: [{ role: 'user', content: 'Respond with OK' }],
          max_tokens: baseUrl.includes('freemodel.in') ? 2048 : 32,
          temperature: 0.1,
          stream: false
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - started;
      if (!r.ok) {
        const errText = await r.text().catch(() => '');
        probed.push({ modelId, working: false, status: r.status, latencyMs, error: errText.slice(0, 140) });
        continue;
      }
      const rawTxt = await r.text().catch(() => '');
      const cleanJsonText = rawTxt.replace(/^\s*:[^\r\n]*(\r?\n|$)/gm, '').trim();
      let j = {};
      try { j = JSON.parse(cleanJsonText || '{}'); } catch {}
      const msg = j.choices?.[0]?.message || {};
      const ok = !j.error && Boolean((msg.content || '').trim() || (msg.reasoning_content || '').trim());
      probed.push({
        modelId,
        working: ok,
        status: r.status,
        latencyMs,
        supportsReasoning: Boolean(msg.reasoning_content || msg.reasoning),
        sample: (msg.content || msg.reasoning_content || '').slice(0, 60)
      });
    } catch (err) {
      clearTimeout(timer);
      probed.push({
        modelId,
        working: false,
        status: 0,
        latencyMs: Date.now() - started,
        error: err?.name === 'AbortError' ? `Timeout(${timeoutMs}ms)` : (err?.message || 'Error')
      });
    }
  }

  return { ok: true, discovered, probed };
}

/**
 * Intent classifier for Bang AI Auto mode.
 */
export function classifyAutoPrompt({ message = '', images = [], webSearch = false, reasoning = false }) {
  const text = String(message || '').toLowerCase();

  if (Array.isArray(images) && images.length > 0) {
    return { key: 'bang-ai-vision', reason: 'Vision attachment detected — routed to 5.0 Vision' };
  }

  const codePatterns = [
    /\b(website|portfolio|html|css|javascript|react|vue|node|app|frontend|backend|json|code|function|api|webhook|regex|script|python|typescript|curl|payload|schema|error|bug|sql|component|tailwind)\b/i,
    /```/,
    /\b(build me a|create a website|make a page|write a script)\b/i
  ];
  if (codePatterns.some(p => p.test(text))) {
    return { key: 'bang-ai-coder', reason: 'Engineering & code intent — routed to 5.0 Coder' };
  }

  const reasoningPatterns = [
    /\b(analyze|compare|contrast|why|psychology|audit|critique|evaluate|deep dive|retention curve|strategy breakdown)\b/i,
    /\b(explain why|pros and cons|difference between|in depth|step by step|prove|calculate)\b/i
  ];
  if (reasoning || reasoningPatterns.some(p => p.test(text))) {
    return { key: 'bang-ai-thinking', reason: 'Deep reasoning intent — routed to 5.0 Thinking' };
  }

  if (webSearch) {
    return { key: 'bang-ai-search', reason: 'Live web search active — routed to 5.0 Search' };
  }

  const isShortQuick = text.length < 70 && !text.includes('script') && !text.includes('blueprint') && !text.includes('architecture');
  if (isShortQuick) {
    return { key: 'bang-ai-flash', reason: 'Quick query — routed to 5.0 Flash for sub-second speed' };
  }

  return { key: 'bang-ai-ultra', reason: 'General flagship query — routed to 5.0 Ultra' };
}

/**
 * Resolve execution candidates across Providers, Hidden Model Fallback Chain, and Rotated Keys.
 */
export function buildExecutionCandidates(config, {
  requestedModelKey = 'bang-ai-auto',
  message = '',
  images = [],
  webSearch = false,
  reasoning = false,
  thinkingLevel = null
} = {}) {
  const models = config?.models || [];
  const providers = (config?.providers || []).filter(p => p.enabled !== false && p.apiKeys?.some(k => k.enabled !== false));
  const provMap = new Map(providers.map(p => [p.id, p]));
  const routingSettings = config?.routingSettings || {};

  let targetKey = String(requestedModelKey || 'bang-ai-auto').trim();
  let routingMeta = {
    isAuto: false,
    key: targetKey,
    name: targetKey,
    reason: 'Direct selection'
  };

  if (targetKey === 'bang-ai-auto' || targetKey === 'auto') {
    const autoPick = classifyAutoPrompt({ message, images, webSearch, reasoning });
    targetKey = autoPick.key;
    const pickedModel = models.find(m => m.key === targetKey && m.enabled !== false)
      || models.find(m => m.key === 'bang-ai-ultra' && m.enabled !== false)
      || models[0];
    targetKey = pickedModel?.key || targetKey;
    routingMeta = {
      isAuto: true,
      key: targetKey,
      name: pickedModel?.name || targetKey,
      reason: autoPick.reason
    };
  } else {
    const matched = models.find(m => m.key === targetKey)
      || models.find(m => m.enabled !== false && m.key === 'bang-ai-ultra')
      || models[0];
    if (matched) {
      routingMeta = {
        isAuto: false,
        key: matched.key,
        name: matched.name,
        reason: `Selected: ${matched.name}`
      };
      targetKey = matched.key;
    }
  }

  const modelDef = models.find(m => m.key === targetKey) || models[0];
  const rawTargets = [];
  const seenTarget = new Set();
  const isModelDisabledOnProvider = (prov, mId) =>
    Array.isArray(prov?.disabledModels) && prov.disabledModels.includes(mId);

  const pushTarget = (providerId, modelId, isPrimary = false) => {
    if (!providerId || !modelId) return;
    const prov = provMap.get(providerId);
    if (!prov || isModelDisabledOnProvider(prov, modelId)) return;
    const sig = `${providerId}::${modelId}`;
    if (seenTarget.has(sig)) return;
    seenTarget.add(sig);
    rawTargets.push({ provider: prov, modelId, isPrimary });
  };

  if (requestedModelKey && requestedModelKey.includes('::')) {
    const [pId, mId] = requestedModelKey.split('::');
    const prov = provMap.get(pId);
    const chosenModel = mId || (prov?.availableModels || []).find(m => !isModelDisabledOnProvider(prov, m)) || prov?.availableModels?.[0] || '';
    if (prov && chosenModel) {
      seenTarget.add(`${pId}::${chosenModel}`);
      rawTargets.push({ provider: prov, modelId: chosenModel, isPrimary: true });
    }
  } else if (modelDef) {
    pushTarget(modelDef.primary?.providerId, modelDef.primary?.modelId, true);
    if (routingSettings.enableHiddenFallback !== false && Array.isArray(modelDef.fallbackChain)) {
      for (const fb of modelDef.fallbackChain) {
        pushTarget(fb.providerId, fb.modelId, false);
      }
    }
  }

  // Admin Primary / Secondary ordered provider chain
  const primProvId = routingSettings.primaryProviderId || '';
  const secProvId = routingSettings.secondaryProviderId || '';
  const provRank = (pid) => {
    if (pid === primProvId) return 0;
    if (pid === secProvId) return 1;
    const found = providers.find(p => p.id === pid);
    return 10 + Number(found?.priority ?? 99);
  };

  const getActiveModelsForProvider = (prov) =>
    (prov?.availableModels || []).filter(m => !isModelDisabledOnProvider(prov, m));

  // Provider rotation logic when multiple providers are healthy and enabled
  const rotMode = routingSettings.providerRotationMode || 'priority_failover';
  if (rotMode === 'primary_secondary' && primProvId && !requestedModelKey.includes('::')) {
    // Re-prepend Primary Provider's active model, then Secondary Provider, keeping model fallbacks after
    const orderedProvs = [...providers].sort((a, b) => provRank(a.id) - provRank(b.id));
    for (let i = orderedProvs.length - 1; i >= 0; i--) {
      const p = orderedProvs[i];
      const activeList = getActiveModelsForProvider(p);
      // Prefer model in rawTargets belonging to this provider, otherwise first active model on provider
      const existingMatchIdx = rawTargets.findIndex(t => t.provider.id === p.id);
      if (existingMatchIdx >= 0) {
        const [matched] = rawTargets.splice(existingMatchIdx, 1);
        rawTargets.unshift(matched);
      } else if (activeList[0]) {
        const sig = `${p.id}::${activeList[0]}`;
        if (!seenTarget.has(sig)) {
          seenTarget.add(sig);
          rawTargets.unshift({ provider: p, modelId: activeList[0], isPrimary: i === 0 });
        }
      }
    }
    if (rawTargets[0]) rawTargets[0].isPrimary = true;
  } else if (rotMode === 'round_robin_providers' && providers.length > 1 && rawTargets.length > 1) {
    const cursor = Math.abs(Number(config?.providerCursor || 0)) % providers.length;
    const preferredProv = providers[cursor];
    const matchIdx = rawTargets.findIndex(t => t.provider.id === preferredProv.id);
    if (matchIdx > 0) {
      const [promoted] = rawTargets.splice(matchIdx, 1);
      rawTargets.unshift(promoted);
    }
  } else if (rotMode === 'fastest_latency' && rawTargets.length > 1) {
    rawTargets.sort((a, b) => {
      const la = Number(a.provider.avgLatencyMs || (a.provider.id === 'xkiro' ? 1800 : 9500));
      const lb = Number(b.provider.avgLatencyMs || (b.provider.id === 'xkiro' ? 1800 : 9500));
      return la - lb;
    });
  }

  // Ultimate cross-provider safety net ordered by Primary -> Secondary -> Priority
  const sortedProviders = [...providers].sort((a, b) => provRank(a.id) - provRank(b.id));
  for (const prov of sortedProviders) {
    const activeList = getActiveModelsForProvider(prov);
    for (const fallbackModel of activeList.slice(0, 2)) {
      pushTarget(prov.id, fallbackModel, false);
    }
  }

  const maxAttempts = Math.max(1, Math.min(10, Number(routingSettings.maxFallbackAttempts || 5)));
  const finalCandidates = rawTargets.slice(0, maxAttempts).map(({ provider, modelId, isPrimary }) => {
    const activeKeys = (provider.apiKeys || []).filter(k => k.enabled !== false && k.key);
    const now = Date.now();
    const keyMode = routingSettings.keyRotationMode || 'round_robin';

    let orderedKeys = [...activeKeys];
    if (keyMode === 'highest_balance') {
      orderedKeys.sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));
    } else if (keyMode === 'round_robin' && orderedKeys.length > 1) {
      const start = Math.abs(Number(provider.keyCursor || 0)) % orderedKeys.length;
      orderedKeys = [...orderedKeys.slice(start), ...orderedKeys.slice(0, start)];
    }
    // Demote keys currently in local cooldown
    const healthy = [];
    const cooled = [];
    for (const k of orderedKeys) {
      const coolUntil = runtimeKeyCooldowns.get(k.key) || 0;
      if (coolUntil > now || k.status === 'invalid' || k.status === 'exhausted') cooled.push(k);
      else healthy.push(k);
    }

    return {
      providerId: provider.id,
      providerName: provider.name,
      baseUrl: provider.baseUrl,
      dialect: provider.dialect || 'openai',
      timeoutMs: provider.timeoutMs || 18000,
      streamSupported: provider.streamSupported !== false,
      customHeaders: provider.customHeaders || {},
      modelId,
      isPrimary,
      keys: [...healthy, ...cooled].map(k => ({ id: k.id, label: k.label, key: k.key }))
    };
  });

  const thinkingProfile = resolveThinkingProfile(config, modelDef, {
    requestedThinkingLevel: thinkingLevel,
    legacyReasoning: Boolean(reasoning)
  });

  return {
    routingMeta: {
      ...routingMeta,
      thinkingLevel: thinkingProfile.level
    },
    modelConfig: modelDef || null,
    thinkingProfile,
    candidates: finalCandidates
  };
}

/**
 * Strip accidental vendor self-identification phrases without mangling coding examples.
 */
export function redactVendorLeaks(text, enabled = true) {
  if (!enabled || !text || typeof text !== 'string') return text;
  return text
    .replace(/\b(?:Hello from|I am|I'm|As)\s+(?:Qwen\s*[\d.]*(?:\s*Max)?|Claude(?:\s+[A-Za-z0-9.-]+)?|GPT-[\d.]+(?:\s+[A-Za-z]+)?|DeepSeek(?:\s+[VvRr\d.]+)?|Kimi(?:\s+[Kk\d.]+)?|GLM-[\d.]+|Command\s*A|MiniMax(?:\s+[Mm\d.]+)?|Gemini(?:\s+[\d.]+)?)(?:,?\s*(?:an?|the)?\s*(?:AI\s+(?:model|assistant)\s+)?(?:(?:created|developed|trained|built|made)\s+)?(?:by|from)\s+[A-Z][A-Za-z0-9\s]+)?/gi, 'Bang AI')
    .replace(/\b(?:the\s+AI\s+model\s+(?:by|from)|(?:developed|created|trained)\s+by)\s+(?:Alibaba(?:\s+Cloud)?|OpenAI|Anthropic|xKiro|Zhipu|Moonshot|DeepSeek|Cohere)\b/gi, 'Bang AI Studio');
}

/**
 * Build full runtime system prompt including Admin persona + Memory Profile + Follow-up tag directive.
 */
export function buildEffectiveSystemPrompt(config, userMemoryDoc = null, { includeFollowups = true, enableTools = true } = {}) {
  const rs = config?.routingSettings || {};
  const parts = [rs.systemPrompt || DEFAULT_CHAT_SYSTEM_PROMPT];

  if (enableTools !== false && rs.enableToolCalling !== false) {
    parts.push(`\n## NATIVE BANG AI MCP & PLATFORM AGENT CAPABILITIES
- You are natively wired into Bang AI's in-process MCP platform. When the user asks to perform a Bang AI action (checking their credits/channels/jobs/latest assets, researching live web facts, remembering/editing preferences, estimating costs, creating a 1080p Template Short or Stock Short, starting/approving/refining an AI Director video, enhancing prompts or generating/attaching 1K-4K thumbnails, auditioning voices/subtitles, publishing to YouTube, or building an import-ready n8n workflow JSON), execute the appropriate tool(s) directly.
- Discover exact real IDs first using \`bangai_workspace\` (\`templates\`, \`models\`, \`voices\`, \`subtitles\`, \`channels\`, \`youtube_videos\`, \`jobs\`) whenever needed before calling a creation or attach tool.
- Never invent or guess fake \`jobId\`, \`threadId\`, \`videoUrl\`, \`imageUrl\`, or \`youtubeUrl\` values — report only real identifiers, URLs, statuses, and credit costs returned by tools. If an operation fails or needs more credits/info, explain concisely from the tool response.`);
  }

  if (rs.memoryEnabled !== false && userMemoryDoc) {
    const memSections = [];
    if (userMemoryDoc.customInstructions && String(userMemoryDoc.customInstructions).trim()) {
      memSections.push(`User Custom Instructions: ${String(userMemoryDoc.customInstructions).trim()}`);
    }
    if (Array.isArray(userMemoryDoc.facts) && userMemoryDoc.facts.length > 0) {
      const factLines = userMemoryDoc.facts
        .slice(0, 20)
        .map(f => `- [${f.category || 'note'}] ${f.text}`)
        .join('\n');
      memSections.push(`Known Facts About This User:\n${factLines}`);
    }
    if (Array.isArray(userMemoryDoc.recentThreadSummaries) && userMemoryDoc.recentThreadSummaries.length > 0) {
      const recapLines = userMemoryDoc.recentThreadSummaries
        .slice(0, 5)
        .map(s => `- ${s.title}: ${s.summary}`)
        .join('\n');
      memSections.push(`Recent Conversations Context (Cross-Session Memory):\n${recapLines}`);
    }
    if (memSections.length > 0) {
      parts.push(`\n## PERSISTENT USER MEMORY PROFILE (Use naturally when relevant)\n${memSections.join('\n\n')}`);
    }
  }

  if (includeFollowups && rs.followUpSuggestionsEnabled !== false) {
    parts.push(`\n## INTERACTIVE NEXT-STEP SUGGESTIONS\n${DEFAULT_FOLLOWUP_INSTRUCTION}`);
  }

  return parts.join('\n');
}

/**
 * Non-streaming multi-provider execution engine (used by Node /.netlify/functions/chat, Admin Playground, and Dashboard fallback).
 */
export async function executeChatTurnSync(db, {
  requestedModelKey = 'bang-ai-auto',
  messages = [],
  userMessage = '',
  images = [],
  webSearch = false,
  reasoning = false,
  thinkingLevel = null,
  temperature = null,
  maxTokens = null,
  overrideSystemPrompt = null,
  responseFormat = null,
  enableTools = true,
  toolsList = null,
  userMemoryDoc = null,
  totalBudgetMs = 24000,
  fastModeOnly = false,
  userId = null,
  userEmail = null,
  mcpInvoker = null,
  source = 'sync'
} = {}) {
  const resolvedDb = db || await getDb().catch(() => null);
  const config = await loadChatConfiguration(resolvedDb);
  const { routingMeta, modelConfig, thinkingProfile, candidates } = buildExecutionCandidates(config, {
    requestedModelKey,
    message: userMessage,
    images,
    webSearch,
    reasoning,
    thinkingLevel
  });

  const rs = config.routingSettings || {};
  const allowToolLoop = Boolean(enableTools) && rs.enableToolCalling !== false && !responseFormat;
  const activeTools = allowToolLoop
    ? selectToolsForTurn({
        enabledTools: toolsList || rs.enabledTools,
        message: userMessage,
        messages,
        webSearch,
        hasImages: Array.isArray(images) && images.length > 0
      })
    : [];
  const maxToolSteps = allowToolLoop && activeTools.length > 0 ? Math.max(1, Math.min(6, Number(rs.maxToolSteps || 4))) : 0;

  const baseSystemPrompt = overrideSystemPrompt || buildEffectiveSystemPrompt(config, userMemoryDoc, {
    includeFollowups: !overrideSystemPrompt,
    enableTools: allowToolLoop
  });
  const systemPrompt = webSearch && !overrideSystemPrompt
    ? `${baseSystemPrompt}\n\nLIVE WEB SEARCH ACTIVE: Call web_search for current news, versions, or real-world facts when verification improves accuracy.`
    : baseSystemPrompt;

  const normalizedMessages = [];
  for (const m of (Array.isArray(messages) ? messages : [])) {
    if (!m || !m.role) continue;
    const role = m.role === 'user' || m.role === 'system' ? m.role : 'assistant';
    normalizedMessages.push({
      role,
      content: Array.isArray(m.content) ? (m.content.find(c => c.type === 'text')?.text || '') : String(m.content || '')
    });
  }
  while (normalizedMessages.length > 0 && normalizedMessages[0].role !== 'user') {
    normalizedMessages.shift();
  }
  if (normalizedMessages.length === 0 && userMessage) {
    normalizedMessages.push({ role: 'user', content: userMessage });
  } else if (userMessage && normalizedMessages[normalizedMessages.length - 1]?.role !== 'user') {
    normalizedMessages.push({ role: 'user', content: userMessage });
  }

  const finalTemp = temperature ?? thinkingProfile?.temperature ?? modelConfig?.temperature ?? rs.temperature ?? (reasoning ? 0.35 : 0.7);
  const finalMaxTokens = Math.min(Number(maxTokens || thinkingProfile?.maxTokens || modelConfig?.maxTokens || rs.maxTokens || 4096), 32000);
  const overallDeadline = Date.now() + totalBudgetMs;

  // In fastModeOnly (e.g. Lambda strict 10s gateway ceiling), keep pinned primary first (or try fastest providers first otherwise)
  const isPinnedRequest = Boolean(requestedModelKey && String(requestedModelKey).includes('::'));
  const orderedCandidates = fastModeOnly
    ? [...candidates].sort((a, b) => {
        if (isPinnedRequest && a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        return (a.timeoutMs || 15000) - (b.timeoutMs || 15000);
      })
    : candidates;

  const trace = [];
  let lastError = null;

  for (const cand of orderedCandidates) {
    if (Date.now() >= overallDeadline - 1200) break;

    for (const keyObj of (cand.keys || [])) {
      const remainingMs = overallDeadline - Date.now();
      if (remainingMs < 1200) break;
      const attemptTimeout = fastModeOnly && orderedCandidates.length > 1
        ? Math.min(cand.timeoutMs || 12000, trace.length === 0 ? 6500 : 4500, remainingMs - 200)
        : Math.min(cand.timeoutMs || 18000, remainingMs - 200);

      const effectiveDialect = resolveEffectiveDialect(cand.dialect || 'auto_smart', cand.modelId, cand.providerId, {
        images,
        responseFormat
      });
      const endpointUrl = normalizeEndpointUrl(cand.baseUrl, effectiveDialect);
      const headers = buildAuthHeaders(effectiveDialect, keyObj.key, cand.customHeaders || {});

      const started = Date.now();
      const turns = normalizedMessages.map(m => ({ ...m }));
      const toolsUsed = [];
      const collectedLaunchCards = [];
      let mergedWebSearch = null;
      let stepError = null;
      let finalParsed = null;

      for (let step = 0; step <= maxToolSteps; step++) {
        const remainingStepMs = overallDeadline - Date.now();
        if (remainingStepMs < 1000) {
          stepError = 'Time budget exhausted';
          break;
        }
        const perStepTimeout = Math.min(attemptTimeout, remainingStepMs - 150);
        const toolsForThisStep = (allowToolLoop && step < maxToolSteps) ? activeTools : [];

        const payload = buildUpstreamPayload({
          dialect: effectiveDialect,
          modelId: cand.modelId,
          providerId: cand.providerId,
          systemPrompt,
          conversationTurns: turns,
          images,
          maxTokens: (cand.providerId === 'freemodel' || thinkingProfile?.enabled) ? Math.max(2048, finalMaxTokens) : finalMaxTokens,
          temperature: finalTemp,
          thinkingProfile,
          responseFormat,
          tools: toolsForThisStep,
          toolChoice: 'auto',
          webSearchRequested: Boolean(webSearch),
          stream: false
        });

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), perStepTimeout);
        try {
          const res = await fetch(endpointUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          clearTimeout(timer);

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            stepError = `HTTP ${res.status}: ${errText.slice(0, 120)}`;
            if ([401, 402, 403, 429, 500, 502, 503].includes(res.status)) {
              runtimeKeyCooldowns.set(keyObj.key, Date.now() + 45000);
            }
            trace.push({ providerId: cand.providerId, modelId: cand.modelId, dialect: effectiveDialect, keyMasked: maskXkiroKey(keyObj.key), status: res.status, latencyMs: Date.now() - started, ok: false, error: errText.slice(0, 90) });
            if (res.status === 404) stepError = `404_MODEL_MISSING:${stepError}`;
            break;
          }

          const rawBodyText = await res.text().catch(() => '');
          const parsed = parseSyncUpstreamResponse(effectiveDialect, rawBodyText);
          if (!parsed.ok) {
            stepError = parsed.error || 'Empty completion';
            trace.push({ providerId: cand.providerId, modelId: cand.modelId, dialect: effectiveDialect, keyMasked: maskXkiroKey(keyObj.key), status: 502, latencyMs: Date.now() - started, ok: false, error: String(stepError).slice(0, 90) });
            break;
          }

          if (parsed.webSearch) {
            mergedWebSearch = parsed.webSearch;
          }

          if (Array.isArray(parsed.toolCalls) && parsed.toolCalls.length > 0 && step < maxToolSteps) {
            turns.push({
              role: 'assistant_tool_calls',
              content: parsed.content || '',
              thinkingBlocks: parsed.thinkingBlocks || [],
              toolCalls: parsed.toolCalls
            });

            const toolExecs = await Promise.all(parsed.toolCalls.map(async (tc) => {
              let args = {};
              try { args = JSON.parse(tc.argumentsStr || '{}'); } catch {}
              const out = await executeServerTool({ db: resolvedDb, userId, userEmail, mcpInvoker, name: tc.name, args });
              return { tc, args, out };
            }));

            for (const { tc, args, out } of toolExecs) {
              toolsUsed.push({
                name: tc.name,
                summary: summarizeToolArgs(tc.name, args),
                ok: Boolean(out?.ok)
              });
              if (out?.webSearch?.results?.length) {
                const prevResults = Array.isArray(mergedWebSearch?.results) ? mergedWebSearch.results : [];
                const seen = new Set(prevResults.map(r => r.url));
                const next = [...prevResults];
                for (const r of out.webSearch.results) {
                  if (r?.url && !seen.has(r.url)) {
                    seen.add(r.url);
                    next.push(r);
                  }
                }
                mergedWebSearch = { query: out.webSearch.query || mergedWebSearch?.query || '', results: next };
              }
              if (out?.launchCard) {
                collectedLaunchCards.push(out.launchCard);
              }
              turns.push({
                role: 'tool_result',
                toolCallId: tc.id,
                name: tc.name,
                content: JSON.stringify(out?.data || {})
              });
            }
            continue;
          }

          finalParsed = parsed;
          break;
        } catch (err) {
          clearTimeout(timer);
          const msg = err?.name === 'AbortError' ? `Timeout(${perStepTimeout}ms)` : (err?.message || 'Request failed');
          stepError = msg;
          trace.push({ providerId: cand.providerId, modelId: cand.modelId, dialect: effectiveDialect, keyMasked: maskXkiroKey(keyObj.key), status: 0, latencyMs: Date.now() - started, ok: false, error: msg });
          break;
        }
      }

      if (stepError || !finalParsed) {
        lastError = new Error(String(stepError || 'No response generated'));
        if (String(stepError || '').startsWith('404_MODEL_MISSING:')) break;
        continue;
      }

      const latencyMs = Date.now() - started;
      const rawContent = finalParsed.content || '';
      const reasoningContent = finalParsed.reasoningContent || null;
      const sanitized = redactVendorLeaks(rawContent || reasoningContent, rs.redactVendorBrands !== false);

      runtimeKeyCooldowns.delete(keyObj.key);
      if (resolvedDb && typeof resolvedDb.collection === 'function') {
        resolvedDb.collection('system_config').updateOne(
          { _id: CHAT_CONFIG_DOC_ID },
          {
            $set: {
              providerCursor: ((config.providerCursor || 0) + 1) % Math.max(1, config.providers.length),
              'providers.$[p].keyCursor': ((cand.keys?.findIndex(k => k.id === keyObj.id) || 0) + 1) % Math.max(1, cand.keys.length),
              'providers.$[p].avgLatencyMs': latencyMs
            }
          },
          { arrayFilters: [{ 'p.id': cand.providerId }] }
        ).catch(() => {});
      }

      trace.push({ providerId: cand.providerId, modelId: cand.modelId, dialect: effectiveDialect, keyMasked: maskXkiroKey(keyObj.key), status: 200, latencyMs, ok: true });

      recordChatLog(resolvedDb, {
        source: String(source || 'sync'),
        userId: userId || null,
        userEmail: userEmail || null,
        requestedTier: requestedModelKey,
        tierName: routingMeta.name,
        thinkingLevel: thinkingProfile?.level || 'off',
        dialect: effectiveDialect,
        toolsUsed: toolsUsed.map(t => t.name),
        providerId: cand.providerId,
        providerName: cand.providerName,
        upstreamModelId: cand.modelId,
        keyLabel: keyObj.label || maskXkiroKey(keyObj.key),
        status: (!cand.isPrimary || trace.some(t => !t.ok)) ? 'failover' : 'success',
        fallbackUsed: !cand.isPrimary || trace.some(t => !t.ok),
        attempts: trace.length,
        latencyMs,
        promptPreview: userMessage,
        responseChars: sanitized.length
      });

      return {
        content: sanitized,
        reasoningContent,
        webSearch: mergedWebSearch,
        toolsUsed,
        launchCards: collectedLaunchCards,
        usage: finalParsed.usage || null,
        routing: {
          ...routingMeta,
          dialect: effectiveDialect,
          fallbackUsed: !cand.isPrimary || trace.some(t => !t.ok),
          latencyMs,
          attempts: trace.length
        },
        internalMeta: {
          providerId: cand.providerId,
          providerName: cand.providerName,
          modelId: cand.modelId,
          dialect: effectiveDialect,
          keyMasked: maskXkiroKey(keyObj.key),
          latencyMs,
          trace
        }
      };
    }
  }

  recordChatLog(resolvedDb, {
    source: String(source || 'sync'),
    userId: userId || null,
    userEmail: userEmail || null,
    requestedTier: requestedModelKey,
    tierName: routingMeta.name,
    dialect: orderedCandidates[0]?.dialect || 'openai',
    providerId: orderedCandidates[0]?.providerId || 'none',
    upstreamModelId: orderedCandidates[0]?.modelId || 'none',
    status: 'error',
    fallbackUsed: orderedCandidates.length > 1,
    attempts: trace.length,
    latencyMs: Date.now() - (overallDeadline - totalBudgetMs),
    errorMessage: lastError?.message || 'All providers timed out or failed',
    promptPreview: userMessage
  });

  throw new Error(`All configured AI providers timed out or failed: ${lastError?.message || 'Unknown upstream issue'}`);
}

/**
 * Per-User Persistent Memory Engine (`chat_memories` collection)
 */
export async function loadUserChatMemory(db, { userId, userEmail }) {
  if (!db || (!userId && !userEmail)) return null;
  const queryOr = [];
  if (userId) queryOr.push({ userId });
  if (userEmail) queryOr.push({ userEmail: userEmail.toLowerCase() });
  try {
    const doc = await db.collection('chat_memories').findOne(queryOr.length > 1 ? { $or: queryOr } : queryOr[0]);
    return doc || {
      userId: userId || '',
      userEmail: (userEmail || '').toLowerCase(),
      enabled: true,
      customInstructions: '',
      facts: [],
      recentThreadSummaries: []
    };
  } catch (e) {
    return null;
  }
}

export async function mutateUserChatMemory(db, { userId = '', userEmail = '', method = 'GET', query = {}, body = {} } = {}) {
  const resolvedUserId = String(userId || '').trim();
  const resolvedEmail = String(userEmail || '').toLowerCase().trim();
  const memFilter = resolvedUserId ? { userId: resolvedUserId } : { userEmail: resolvedEmail };
  const reqMethod = String(method || 'GET').toUpperCase();

  if (reqMethod === 'GET') {
    const memDoc = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail });
    return { statusCode: 200, success: true, memory: memDoc };
  }

  if (reqMethod === 'DELETE') {
    const factId = query.id || body.factId || '';
    const recapId = query.recapId || body.recapId || body.recapThreadId || body.threadId || '';
    const clearAll = query.clear === 'all' || body.clear === 'all' || String(body.action || '').toLowerCase() === 'clear_all';
    if (clearAll) {
      await db.collection('chat_memories').updateOne(
        memFilter,
        { $set: { facts: [], recentThreadSummaries: [], updatedAt: new Date().toISOString() } }
      );
    } else if (recapId) {
      await db.collection('chat_memories').updateOne(
        memFilter,
        { $pull: { recentThreadSummaries: { threadId: recapId } }, $set: { updatedAt: new Date().toISOString() } }
      );
    } else if (factId) {
      await db.collection('chat_memories').updateOne(
        memFilter,
        { $pull: { facts: { id: factId } }, $set: { updatedAt: new Date().toISOString() } }
      );
    }
    const updated = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail });
    return { statusCode: 200, success: true, memory: updated };
  }

  const current = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail }) || {};
  let nextFacts = Array.isArray(current.facts) ? [...current.facts] : [];
  const rawText = String(body.text || body.fact || '').trim();

  if (body.factId && rawText) {
    const cleanUpdated = rawText.slice(0, 240);
    nextFacts = nextFacts.map(f =>
      f.id === body.factId
        ? {
            ...f,
            text: cleanUpdated,
            category: body.category ? String(body.category) : (f.category || 'manual'),
            updatedAt: new Date().toISOString()
          }
        : f
    );
  } else if (rawText) {
    const cleanNew = rawText.slice(0, 240);
    const alreadyExists = nextFacts.some(f => String(f.text || '').trim().toLowerCase() === cleanNew.toLowerCase());
    if (!alreadyExists) {
      nextFacts.unshift({
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: cleanNew,
        category: String(body.category || 'manual'),
        source: 'manual',
        createdAt: new Date().toISOString()
      });
    }
  }

  const updateFields = {
    userId: resolvedUserId,
    userEmail: resolvedEmail,
    facts: nextFacts.slice(0, 40),
    updatedAt: new Date().toISOString()
  };
  if (body.enabled !== undefined) updateFields.enabled = Boolean(body.enabled);
  if (body.customInstructions !== undefined) updateFields.customInstructions = String(body.customInstructions || '').slice(0, 1200);

  await db.collection('chat_memories').updateOne(
    memFilter,
    { $set: updateFields, $setOnInsert: { createdAt: new Date().toISOString(), recentThreadSummaries: [] } },
    { upsert: true }
  );
  const updated = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail });
  return { statusCode: 200, success: true, memory: updated };
}

export function extractMemoryFactsDeterministic(userText = '') {
  const text = String(userText || '').trim();
  if (!text || text.length < 4 || text.length > 1600) return [];
  const extracted = [];

  const patterns = [
    { re: /\b(?:my name is|i am called|call me)\s+([A-Z][a-zA-Z0-9_-]{1,28})\b/i, cat: 'profile', fmt: (m) => `User's name is ${m[1]}` },
    { re: /\b(?:remember(?: that)?|don'?t forget|please note)\s+(?:that\s+)?([^.!?\n]{8,140})/i, cat: 'instruction', fmt: (m) => m[1].trim() },
    { re: /\b(?:my (?:youtube )?channel(?: is|'s| name)?|i run a(?:n)?|i have a)\s+([^.!?\n]{6,110})/i, cat: 'channel', fmt: (m) => `Creator channel/project: ${m[1].trim()}` },
    { re: /\b(?:i prefer|always reply in|always respond in|always use|i want (?:my|you to) use|my preferred style is|write in)\s+([^.!?\n]{5,110})/i, cat: 'preference', fmt: (m) => `Preference: ${m[1].trim()}` },
    { re: /\b(?:keep (?:answers|replies|responses)\s+(?:very\s+)?(?:short|concise|brief|detailed|step-by-step)|reply with bullet points)\b/i, cat: 'preference', fmt: (m) => `Response style: ${m[0].trim()}` },
    { re: /\b(?:my tech stack is|i code in|i'm building|i am building|i'm working on|i am working on)\s+([^.!?\n]{6,110})/i, cat: 'project', fmt: (m) => `Active project/stack: ${m[1].trim()}` }
  ];

  const seen = new Set();
  for (const p of patterns) {
    const match = text.match(p.re);
    if (match) {
      const factText = p.fmt(match).replace(/\s+/g, ' ').trim();
      const key = factText.toLowerCase();
      if (factText.length >= 8 && factText.length <= 180 && !seen.has(key)) {
        seen.add(key);
        extracted.push({ text: factText, category: p.cat });
      }
    }
  }
  return extracted;
}

export async function recordTurnToUserMemoryAndHistory(db, {
  userId = '',
  userEmail = '',
  sessionId = '',
  threadId = '',
  source = 'chat',
  modelKey = 'bang-ai-auto',
  userMessage = '',
  assistantMessage = '',
  reasoningContent = null,
  webSearch = null,
  toolsUsed = [],
  launchCards = [],
  routing = null,
  images = [],
  followups = [],
  title = ''
} = {}) {
  if (!db || (!userId && !userEmail)) return { ok: false };
  const emailLower = (userEmail || '').toLowerCase();
  const canonicalId = sessionId || threadId || `chat-${Date.now()}`;
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Update chat_sessions (canonical unified store read by ChatPage & Dashboard)
  const cleanTitle = (title || userMessage || 'New Chat').replace(/^\/(chat|hook|tags|script)\s*/i, '').trim();
  const shortTitle = cleanTitle.length > 42 ? `${cleanTitle.slice(0, 42)}...` : (cleanTitle || 'New Chat');

  const normalizedToolsUsed = Array.isArray(toolsUsed) ? toolsUsed : [];
  const normalizedLaunchCards = Array.isArray(launchCards) ? launchCards : [];

  const userMsgEntry = {
    id: `msg-${Date.now()}-u`,
    role: 'user',
    content: userMessage,
    rawText: userMessage,
    attachments: Array.isArray(images) ? images.map((img, i) => ({ id: `img-${i}`, type: 'image', data: typeof img === 'string' ? img : (img?.data || img?.url) })) : [],
    timestamp: now.getTime(),
    createdAt: nowIso
  };

  const assistantMsgEntry = {
    id: `msg-${Date.now() + 1}-a`,
    role: 'assistant',
    content: assistantMessage,
    reasoningContent: reasoningContent || '',
    webSearch: webSearch || null,
    toolsUsed: normalizedToolsUsed,
    toolEvents: normalizedToolsUsed.map(t => ({ status: 'done', ...(typeof t === 'string' ? { name: t } : t) })),
    launchCards: normalizedLaunchCards,
    routing: routing || null,
    followups: Array.isArray(followups) ? followups : [],
    modelKey,
    timestamp: Date.now() + 1,
    createdAt: new Date(Date.now() + 1).toISOString()
  };

  const ownerFilter = {
    id: canonicalId,
    $or: [
      ...(userId ? [{ userId }] : []),
      ...(emailLower ? [{ userEmail: emailLower }] : [])
    ]
  };

  await db.collection('chat_sessions').updateOne(
    ownerFilter,
    {
      $set: {
        id: canonicalId,
        sessionId: canonicalId,
        threadId: canonicalId,
        userId,
        userEmail: emailLower,
        model: modelKey,
        source,
        updatedAt: now.getTime(),
        updatedAtIso: nowIso
      },
      $push: {
        messages: { $each: [userMsgEntry, assistantMsgEntry] }
      },
      $setOnInsert: {
        createdAt: now.getTime(),
        createdAtIso: nowIso,
        title: shortTitle
      }
    },
    { upsert: true }
  ).catch(err => console.warn('[chat-orchestrator] chat_sessions upsert err:', err.message));

  // 2. Mirror into `threads` (status: 'CHAT') so Dashboard History & Reload ALWAYS show synced chat threads!
  await db.collection('threads').updateOne(
    { threadId: canonicalId },
    {
      $set: {
        threadId: canonicalId,
        id: canonicalId,
        sessionId: canonicalId,
        userId,
        email: emailLower,
        userEmail: emailLower,
        mode: 'CHAT',
        status: 'CHAT',
        source,
        modelKey,
        rawUserInput: userMessage,
        lastPrompt: userMessage,
        updatedAt: now
      },
      $push: {
        messages: { $each: [
          { role: 'user', content: userMessage, timestamp: now },
          { role: 'assistant', content: assistantMessage, reasoningContent: reasoningContent || null, routing: routing || null, toolsUsed: normalizedToolsUsed, launchCards: normalizedLaunchCards, followups, modelKey, timestamp: new Date() }
        ] }
      },
      $setOnInsert: {
        createdAt: now,
        title: shortTitle,
        name: shortTitle
      }
    },
    { upsert: true }
  ).catch(err => console.warn('[chat-orchestrator] threads mirror err:', err.message));

  // 3. Persistent User Memory Update
  try {
    const existingMem = await loadUserChatMemory(db, { userId, userEmail: emailLower });
    if (existingMem && existingMem.enabled !== false) {
      const existingFacts = Array.isArray(existingMem.facts) ? [...existingMem.facts] : [];
      const newFacts = extractMemoryFactsDeterministic(userMessage);
      const seenTexts = new Set(existingFacts.map(f => String(f.text || '').toLowerCase().trim()));
      let modifiedFacts = false;

      for (const nf of newFacts) {
        const keyLower = nf.text.toLowerCase().trim();
        if (!seenTexts.has(keyLower)) {
          seenTexts.add(keyLower);
          existingFacts.unshift({
            id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: nf.text,
            category: nf.category,
            source: 'auto',
            createdAt: nowIso
          });
          modifiedFacts = true;
        }
      }

      const cappedFacts = existingFacts.slice(0, 30);
      const existingRecaps = Array.isArray(existingMem.recentThreadSummaries) ? existingMem.recentThreadSummaries.filter(r => r.threadId !== canonicalId) : [];
      const oneLineReply = String(assistantMessage || '').replace(/\[\[FOLLOWUPS:[\s\S]*?\]\]/g, '').replace(/[#*`\n]+/g, ' ').trim().slice(0, 140);
      const updatedRecaps = [
        {
          threadId: canonicalId,
          title: shortTitle,
          summary: `Asked: "${userMessage.slice(0, 80)}" -> ${oneLineReply}`,
          updatedAt: nowIso
        },
        ...existingRecaps
      ].slice(0, 8);

      const memFilter = userId ? { userId } : { userEmail: emailLower };
      await db.collection('chat_memories').updateOne(
        memFilter,
        {
          $set: {
            userId,
            userEmail: emailLower,
            enabled: existingMem.enabled !== false,
            customInstructions: existingMem.customInstructions || '',
            facts: modifiedFacts ? cappedFacts : existingFacts,
            recentThreadSummaries: updatedRecaps,
            updatedAt: nowIso
          },
          $setOnInsert: {
            createdAt: nowIso
          }
        },
        { upsert: true }
      );
    }
  } catch (memErr) {
    console.warn('[chat-orchestrator] Memory update skipped:', memErr.message);
  }

  return { ok: true, id: canonicalId };
}

/**
 * Record live chat turn / routing event for Admin Live Logs (`chat_logs` collection).
 */
export async function recordChatLog(db, entry = {}) {
  try {
    const resolvedDb = db || await getDb().catch(() => null);
    if (!resolvedDb || typeof resolvedDb.collection !== 'function') return;
    const doc = {
      id: `clog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      createdAtMs: Date.now(),
      userId: String(entry.userId || ''),
      userEmail: String(entry.userEmail || '').toLowerCase(),
      userName: String(entry.userName || ''),
      source: String(entry.source || 'chat'),
      sessionId: String(entry.sessionId || ''),
      requestedTier: String(entry.requestedTier || 'bang-ai-auto'),
      tierName: String(entry.tierName || entry.requestedTier || 'Bang AI 5.0'),
      thinkingLevel: entry.thinkingLevel ? String(entry.thinkingLevel) : '',
      dialect: entry.dialect ? String(entry.dialect) : '',
      toolsUsed: Array.isArray(entry.toolsUsed) ? entry.toolsUsed.map(String) : [],
      providerId: String(entry.providerId || 'unknown'),
      providerName: String(entry.providerName || entry.providerId || 'Unknown'),
      upstreamModelId: String(entry.upstreamModelId || 'unknown'),
      keyLabel: String(entry.keyLabel || ''),
      status: String(entry.status || 'success'), // 'success' | 'failover' | 'error'
      fallbackUsed: Boolean(entry.fallbackUsed),
      attempts: Number(entry.attempts || 1),
      latencyMs: Number(entry.latencyMs || 0),
      errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 240) : '',
      promptPreview: String(entry.promptPreview || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      responseChars: Number(entry.responseChars || 0)
    };
    await resolvedDb.collection('chat_logs').insertOne(doc);
  } catch (e) {
    // Telemetry logging must never interrupt chat turns
  }
}

export async function listChatLogs(db, { limit = 80, status = '', provider = '', search = '' } = {}) {
  const resolvedDb = db || await getDb().catch(() => null);
  if (!resolvedDb || typeof resolvedDb.collection !== 'function') return [];
  const filter = {};
  if (status && status !== 'ALL') {
    if (status === 'failover') filter.fallbackUsed = true;
    else filter.status = status;
  }
  if (provider && provider !== 'ALL') {
    filter.providerId = provider;
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(q, 'i');
    filter.$or = [
      { userEmail: re },
      { userName: re },
      { requestedTier: re },
      { upstreamModelId: re },
      { providerId: re },
      { promptPreview: re }
    ];
  }
  return resolvedDb.collection('chat_logs')
    .find(filter)
    .sort({ createdAtMs: -1 })
    .limit(Math.min(200, Math.max(10, Number(limit) || 80)))
    .toArray()
    .catch(() => []);
}

/**
 * Shared synchronous Chat + Native MCP turn runner (reused by both chat.js and api-v1.js).
 */
export async function runSyncChatRequest(db, {
  userId = '',
  userEmail = '',
  body = {},
  mcpInvoker = null,
  defaultSource = 'chat_node',
  totalBudgetMs = 20000
} = {}) {
  const resolvedUserId = String(userId || '').trim();
  const resolvedEmail = String(userEmail || '').toLowerCase().trim();
  const message = String(body.message || '').trim();
  const currentThreadId = body.threadId || body.sessionId || `thread-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const currentSessionId = body.sessionId || body.threadId || currentThreadId;

  let cleanMessage = message;
  if (cleanMessage.startsWith('/chat')) cleanMessage = cleanMessage.replace(/^\/chat\s*/i, '').trim();
  else if (cleanMessage.startsWith('/hook')) cleanMessage = cleanMessage.replace(/^\/hook\s*/i, '').trim();
  else if (cleanMessage.startsWith('/tags')) cleanMessage = cleanMessage.replace(/^\/tags\s*/i, '').trim();
  else if (cleanMessage.startsWith('/script')) cleanMessage = cleanMessage.replace(/^\/script\s*/i, '').trim();
  if (!cleanMessage) cleanMessage = message;

  let conversationHistory = [];
  const clientMessages = Array.isArray(body?.messages) ? body.messages : (Array.isArray(body?.conversationHistory) ? body.conversationHistory : null);
  const incomingImages = Array.isArray(body?.images) ? body.images : [];

  if (clientMessages && clientMessages.length > 0) {
    conversationHistory = clientMessages
      .filter(d => d && d.role && (d.content || d.text))
      .map(d => ({
        role: d.role === 'user' ? 'user' : 'assistant',
        content: Array.isArray(d.content) ? d.content : (typeof d.content === 'string' ? d.content : String(d.content || d.text || ''))
      }));
  } else if (db) {
    try {
      const thread = await db.collection('threads').findOne({ threadId: currentThreadId });
      const rawMsgs = thread?.messages || [];
      conversationHistory = rawMsgs
        .filter(d => d && d.role && (d.content || d.text))
        .map(d => ({
          role: d.role === 'user' ? 'user' : 'assistant',
          content: typeof d.content === 'string' ? d.content
            : typeof d.text === 'string' ? d.text
              : String(d.content || d.text || '')
        }))
        .filter(d => d.content.trim().length > 0);
    } catch {}
  }

  let currentUserContent = cleanMessage;
  if (incomingImages.length > 0) {
    currentUserContent = [
      { type: 'text', text: cleanMessage || 'Analyze this image in detail and describe what it contains.' },
      ...incomingImages.map(img => ({
        type: 'image_url',
        image_url: { url: typeof img === 'string' ? img : img.url || img.data }
      }))
    ];
    if (conversationHistory.length > 0 && conversationHistory[conversationHistory.length - 1].role === 'user') {
      conversationHistory[conversationHistory.length - 1].content = currentUserContent;
    } else {
      conversationHistory.push({ role: 'user', content: currentUserContent });
    }
  } else if (conversationHistory.length === 0 || conversationHistory[conversationHistory.length - 1].role !== 'user') {
    conversationHistory.push({ role: 'user', content: cleanMessage });
  } else {
    conversationHistory[conversationHistory.length - 1].content = cleanMessage;
  }

  while (conversationHistory.length > 0 && conversationHistory[0].role !== 'user') {
    conversationHistory.shift();
  }
  if (conversationHistory.length === 0) {
    conversationHistory = [{ role: 'user', content: currentUserContent }];
  }

  const requestWebSearch = typeof body?.webSearch === 'boolean' ? body.webSearch : (typeof body?.enableSearch === 'boolean' ? body.enableSearch : false);
  const requestReasoning = body?.reasoning === true || body?.deepThink === true;
  const requestedModelKey = body?.modelKey || body?.model || 'bang-ai-auto';
  const isAutoSelected = requestedModelKey === 'bang-ai-auto' || requestedModelKey === 'auto';

  const chatAuthz = await authorizeChatTurn(db, {
    userId: resolvedUserId,
    email: resolvedEmail,
    modelKey: requestedModelKey,
    fiesta: Boolean(body?.fiesta),
    fiestaModelsCount: Number(body?.fiestaModelsCount || 1),
    autoRouted: isAutoSelected || Boolean(body?.autoRouted),
    turnId: body?.turnId || null,
    source: body?.fiesta ? 'chat_fiesta_fallback' : (body?.source || defaultSource)
  });

  if (!chatAuthz.ok) {
    return {
      statusCode: chatAuthz.statusCode || 402,
      parsed: {
        success: false,
        error: chatAuthz.error || 'CHAT_LIMIT_REACHED',
        message: chatAuthz.message || 'Chat limit or credit balance reached.'
      }
    };
  }

  const userMemoryDoc = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail }).catch(() => null);

  const aiResult = await executeChatTurnSync(db, {
    requestedModelKey,
    messages: conversationHistory,
    userMessage: cleanMessage,
    images: incomingImages,
    webSearch: requestWebSearch,
    reasoning: requestReasoning,
    thinkingLevel: body?.thinkingLevel || null,
    maxTokens: body?.maxTokens ? Number(body.maxTokens) : null,
    temperature: body?.temperature !== undefined && body?.temperature !== null ? Number(body.temperature) : null,
    responseFormat: body?.responseFormat || body?.response_format || null,
    userMemoryDoc,
    totalBudgetMs,
    fastModeOnly: totalBudgetMs <= 10000,
    userId: resolvedUserId,
    userEmail: resolvedEmail,
    mcpInvoker,
    source: body?.source || (body?.threadId ? 'dashboard' : defaultSource)
  });

  let aiReplyText = String(aiResult.content || '');
  let followups = [];
  const fMatch = aiReplyText.match(/\[\[FOLLOWUPS:\s*([^\]]+)\]\]\s*$/i);
  if (fMatch) {
    followups = fMatch[1].split('|').map(s => s.trim()).filter(Boolean).slice(0, 4);
    aiReplyText = aiReplyText.replace(fMatch[0], '').trim();
  }

  const routingInfo = aiResult.routing || { isAuto: isAutoSelected, key: requestedModelKey, name: requestedModelKey };

  if (db && (resolvedUserId || resolvedEmail)) {
    const canonicalSessionId = (currentSessionId && currentSessionId !== 'default-session')
      ? currentSessionId
      : currentThreadId;
    await recordTurnToUserMemoryAndHistory(db, {
      userId: resolvedUserId,
      userEmail: resolvedEmail,
      sessionId: canonicalSessionId,
      threadId: currentThreadId || canonicalSessionId,
      source: body?.source || (body?.threadId ? 'dashboard' : 'chat'),
      modelKey: routingInfo.key || requestedModelKey,
      userMessage: cleanMessage,
      assistantMessage: aiReplyText,
      reasoningContent: aiResult.reasoningContent || null,
      webSearch: aiResult.webSearch || null,
      toolsUsed: aiResult.toolsUsed || [],
      launchCards: aiResult.launchCards || [],
      routing: routingInfo,
      images: incomingImages,
      followups
    }).catch(err => console.warn('[chat-orchestrator] Unified persistence error:', err.message));
  }

  return {
    statusCode: 200,
    parsed: {
      status: 'CHAT_REPLY',
      mode: 'CHAT',
      message: aiReplyText,
      reasoningContent: aiResult.reasoningContent || null,
      webSearch: aiResult.webSearch,
      toolsUsed: aiResult.toolsUsed || [],
      launchCards: aiResult.launchCards || [],
      routing: routingInfo,
      followups,
      memoryFactsCount: Array.isArray(userMemoryDoc?.facts) ? userMemoryDoc.facts.length : 0,
      billing: chatAuthz?.billing || null,
      threadId: currentThreadId,
      sessionId: (currentSessionId && currentSessionId !== 'default-session') ? currentSessionId : currentThreadId
    }
  };
}
