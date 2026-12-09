// Shared Bang AI Chat Catalog, SSE Stream Engine & Followup Extractor
// Used identically by Standalone ChatPage (#/chat) and Dashboard Chat Mode (#/dashboard)

export const DEFAULT_THINKING_LEVELS = [
  { key: 'low', label: 'Low', desc: 'Fast and efficient' },
  { key: 'medium', label: 'Medium', desc: 'Balanced depth' },
  { key: 'high', label: 'High', desc: 'Extra thorough' }
];

export const DEFAULT_THINKING_CONFIG = {
  enabled: true,
  defaultLevel: 'medium',
  levels: DEFAULT_THINKING_LEVELS
};

export function normalizeClientThinkingLevel(raw, fallback = 'medium') {
  const v = String(raw ?? '').trim().toLowerCase();
  return ['off', 'low', 'medium', 'high'].includes(v) ? v : fallback;
}

export function getStoredThinkingLevel(fallback = 'medium') {
  try {
    const saved = localStorage.getItem('bangai_thinking_level');
    return saved ? normalizeClientThinkingLevel(saved, fallback) : fallback;
  } catch {
    return fallback;
  }
}

export function saveStoredThinkingLevel(level) {
  try {
    const norm = normalizeClientThinkingLevel(level, 'medium');
    localStorage.setItem('bangai_thinking_level', norm);
    return norm;
  } catch {
    return normalizeClientThinkingLevel(level, 'medium');
  }
}

export const DEFAULT_BANG_AI_MODELS = [
  {
    key: 'bang-ai-auto',
    name: 'Bang AI 5.0 Auto',
    shortName: '5.0 Auto',
    tag: 'Auto • Smart Router',
    badge: 'AUTO',
    badgeColor: 'linear-gradient(135deg, #10b981, #06b6d4)',
    desc: 'Smart router picks the fastest or deepest engine dynamically per prompt.',
    tier: 'free',
    maxTokens: 4096,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'medium'
  },
  {
    key: 'bang-ai-apex',
    name: 'Bang AI 5.0 Apex',
    shortName: '5.0 Apex',
    tag: 'Frontier • Deep Intelligence',
    badge: 'APEX',
    badgeColor: 'linear-gradient(135deg, #f97316, #ec4899)',
    desc: 'Frontier flagship for complex architecture, long-form strategy, and maximum depth.',
    tier: 'pro',
    maxTokens: 6000,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'high'
  },
  {
    key: 'bang-ai-ultra',
    name: 'Bang AI 5.0 Ultra',
    shortName: '5.0 Ultra',
    tag: '1M Context • Flagship',
    badge: 'ULTRA',
    badgeColor: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
    desc: 'High-speed flagship with 1M context, rich writing, and coding mastery.',
    tier: 'free',
    maxTokens: 4096,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'medium'
  },
  {
    key: 'bang-ai-thinking',
    name: 'Bang AI 5.0 Thinking',
    shortName: '5.0 Thinking',
    tag: 'Chain-of-Thought • Logic',
    badge: 'THINKING',
    badgeColor: 'linear-gradient(135deg, #a855f7, #ec4899)',
    desc: 'Deliberate step-by-step reasoning engine for math, logic proofs & deep audits.',
    tier: 'pro',
    maxTokens: 4096,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'high'
  },
  {
    key: 'bang-ai-search',
    name: 'Bang AI 5.0 Search',
    shortName: '5.0 Search',
    tag: 'Live Web • Real-Time Citations',
    badge: 'LIVE WEB',
    badgeColor: 'linear-gradient(135deg, #0284c7, #38bdf8)',
    desc: 'Real-time live web browsing, breaking news & viral trend analysis.',
    tier: 'free',
    maxTokens: 3500,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'low'
  },
  {
    key: 'bang-ai-flash',
    name: 'Bang AI 5.0 Flash',
    shortName: '5.0 Flash',
    tag: 'Instant • Sub-1s Speed',
    badge: 'FASTEST',
    badgeColor: 'linear-gradient(135deg, #f59e0b, #ef4444)',
    desc: 'Sub-second generation for instant hooks, brainstorming & rapid drafts.',
    tier: 'free',
    maxTokens: 2048,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'low'
  },
  {
    key: 'bang-ai-coder',
    name: 'Bang AI 5.0 Coder',
    shortName: '5.0 Coder',
    tag: 'Full Apps • Code & Canvas',
    badge: 'CODER',
    badgeColor: 'linear-gradient(135deg, #059669, #10b981)',
    desc: 'Complete apps, interactive websites, n8n workflows & clean code.',
    tier: 'pro',
    maxTokens: 6000,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'high'
  },
  {
    key: 'bang-ai-vision',
    name: 'Bang AI 5.0 Vision',
    shortName: '5.0 Vision',
    tag: 'Vision • Multimodal',
    badge: 'VISION',
    badgeColor: 'linear-gradient(135deg, #3b82f6, #6366f1)',
    desc: 'Analyze images, screenshots, thumbnails & visual compositions.',
    tier: 'pro',
    maxTokens: 2048,
    supportsThinkingLevels: true,
    defaultThinkingLevel: 'medium'
  }
];

let cachedPublicModels = null;
let cachedPublicThinkingConfig = null;
let cachedPublicModelsAt = 0;

export async function fetchPublicChatConfig() {
  if (cachedPublicModels && cachedPublicThinkingConfig && Date.now() - cachedPublicModelsAt < 30000) {
    return { models: cachedPublicModels, thinkingConfig: cachedPublicThinkingConfig };
  }
  try {
    const res = await fetch('/.netlify/functions/chat?action=models');
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.models) && data.models.length > 0) {
        cachedPublicModels = data.models;
        cachedPublicThinkingConfig = data.thinkingConfig || DEFAULT_THINKING_CONFIG;
        cachedPublicModelsAt = Date.now();
        return { models: cachedPublicModels, thinkingConfig: cachedPublicThinkingConfig };
      }
    }
  } catch (e) {}
  return { models: DEFAULT_BANG_AI_MODELS, thinkingConfig: DEFAULT_THINKING_CONFIG };
}

export async function fetchPublicChatModels() {
  const cfg = await fetchPublicChatConfig();
  return cfg.models || DEFAULT_BANG_AI_MODELS;
}

export function stripFollowupFooter(text = '') {
  if (!text || typeof text !== 'string') return { cleanText: '', followups: [] };
  const completeMatch = text.match(/\[\[FOLLOWUPS:\s*([^\]]+)\]\]\s*$/i);
  if (completeMatch) {
    const followups = completeMatch[1]
      .split('|')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    return {
      cleanText: text.replace(completeMatch[0], '').trimEnd(),
      followups
    };
  }
  // Hide incomplete trailing tag while streaming tokens
  const partialIdx = text.lastIndexOf('[[FOLLOWUPS');
  if (partialIdx >= 0 && text.length - partialIdx < 240) {
    return {
      cleanText: text.slice(0, partialIdx).trimEnd(),
      followups: []
    };
  }
  return { cleanText: text, followups: [] };
}

/**
 * Unified Bang AI Streaming Chat Runner (used by ChatPage & Dashboard /chat)
 */
export async function executeBangAIChatStream({
  token,
  payload,
  stopRef = null,
  onRouting = null,
  onBilling = null,
  onToolEvent = null,
  onToken = null,
  onDone = null
}) {
  const startTime = Date.now();
  let streamSucceeded = false;
  let targetText = '';
  let targetReasoning = '';
  let emittedLen = 0;
  let emittedReasonLen = 0;
  let routingMeta = null;
  let webSearchMeta = null;
  let toolEvents = [];
  let launchCards = [];
  let followups = [];
  let sessionIdOut = payload?.sessionId || payload?.threadId || '';

  const emitProgressNow = () => {
    if (typeof onToken !== 'function') return;
    const shownRaw = targetText.slice(0, emittedLen);
    const { cleanText } = stripFollowupFooter(shownRaw);
    onToken({
      content: cleanText,
      reasoningContent: targetReasoning.slice(0, emittedReasonLen),
      routing: routingMeta,
      toolEvents: [...toolEvents]
    });
  };

  let pumperTimer = null;
  const ensurePumper = () => {
    if (pumperTimer) return;
    pumperTimer = setInterval(() => {
      if (stopRef?.current) {
        clearInterval(pumperTimer);
        pumperTimer = null;
        return;
      }
      let changed = false;
      if (emittedReasonLen < targetReasoning.length) {
        const rBacklog = targetReasoning.length - emittedReasonLen;
        const rStep = Math.max(4, Math.ceil(rBacklog / 6));
        emittedReasonLen = Math.min(targetReasoning.length, emittedReasonLen + rStep);
        changed = true;
      }
      if (emittedLen < targetText.length) {
        const backlog = targetText.length - emittedLen;
        let step = backlog <= 24 ? Math.min(backlog, 4) : backlog <= 140 ? Math.ceil(backlog / 7) : Math.min(72, Math.ceil(backlog / 10));
        // Snap lightly to space boundary for crisp word rhythm
        if (emittedLen + step < targetText.length && step >= 4) {
          const nextSpace = targetText.indexOf(' ', emittedLen + step);
          if (nextSpace > 0 && nextSpace - (emittedLen + step) <= 6) {
            step = nextSpace - emittedLen + 1;
          }
        }
        emittedLen = Math.min(targetText.length, emittedLen + step);
        changed = true;
      }
      if (changed) {
        emitProgressNow();
      } else if (emittedLen >= targetText.length && emittedReasonLen >= targetReasoning.length) {
        clearInterval(pumperTimer);
        pumperTimer = null;
      }
    }, 18);
  };

  const drainSmoothlyBeforeDone = async (maxWaitMs = 450) => {
    const drainUntil = Date.now() + maxWaitMs;
    while (!stopRef?.current && emittedLen < targetText.length && Date.now() < drainUntil) {
      ensurePumper();
      await new Promise((r) => setTimeout(r, 24));
    }
    if (pumperTimer) {
      clearInterval(pumperTimer);
      pumperTimer = null;
    }
    emittedLen = targetText.length;
    emittedReasonLen = targetReasoning.length;
  };

  let edgeErrMsg = null;
  // 1. Primary path: Global Edge Function SSE Stream (/api/chat)
  try {
    const streamRes = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });

    if (!streamRes.ok && [400, 401, 402, 403, 429].includes(streamRes.status)) {
      const errData = await streamRes.json().catch(() => ({}));
      const authErr = new Error(errData.message || errData.error || `Request blocked (HTTP ${streamRes.status})`);
      authErr.isAuthOrBillingBlock = true;
      throw authErr;
    }

    if (streamRes.ok && streamRes.body) {
      const routingHeader = streamRes.headers.get('x-bangai-routing');
      if (routingHeader) {
        try {
          routingMeta = JSON.parse(decodeURIComponent(routingHeader));
          if (typeof onRouting === 'function') onRouting(routingMeta);
        } catch (e) {}
      }
      const billingHeader = streamRes.headers.get('x-bangai-billing');
      if (billingHeader && typeof onBilling === 'function') {
        try { onBilling(JSON.parse(decodeURIComponent(billingHeader))); } catch (e) {}
      }
      const sessHeader = streamRes.headers.get('x-bangai-session');
      if (sessHeader) {
        try { sessionIdOut = decodeURIComponent(sessHeader); } catch (e) {}
      }

      const reader = streamRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamErrMessage = null;

      while (true) {
        if (stopRef?.current) {
          await reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':') || trimmed === 'data: [DONE]') continue;
          if (!trimmed.startsWith('data: ')) continue;

          try {
            const json = JSON.parse(trimmed.slice(6));
            if (json.error?.message) {
              streamErrMessage = json.error.message;
              continue;
            }
            if (json.bangai_tool) {
              const bt = json.bangai_tool;
              const matchIdx = toolEvents.findIndex(
                t => t.name === bt.name && t.summary === bt.summary
              );
              if (matchIdx >= 0) {
                toolEvents = toolEvents.map((t, i) => (i === matchIdx ? { ...t, ...bt } : t));
              } else {
                toolEvents = [...toolEvents, bt];
              }
              if (typeof onToolEvent === 'function') onToolEvent([...toolEvents]);
              emitProgressNow();
              continue;
            }
            if (json.bangai_done) {
              const bd = json.bangai_done;
              if (bd.cleanContent) targetText = bd.cleanContent;
              if (Array.isArray(bd.followups)) followups = bd.followups;
              if (bd.routing) routingMeta = bd.routing;
              if (bd.webSearch) webSearchMeta = bd.webSearch;
              if (Array.isArray(bd.toolsUsed) && bd.toolsUsed.length > 0) {
                toolEvents = bd.toolsUsed.map(t => ({ status: 'done', ...t }));
              }
              if (Array.isArray(bd.launchCards)) launchCards = bd.launchCards;
              if (bd.sessionId) sessionIdOut = bd.sessionId;
              continue;
            }

            const delta = json.choices?.[0]?.delta?.content || '';
            const reasoningDelta = json.choices?.[0]?.delta?.reasoning_content || '';
            if (reasoningDelta) targetReasoning += reasoningDelta;
            if (delta) targetText += delta;

            if (delta || reasoningDelta) {
              streamSucceeded = true;
              ensurePumper();
            }
          } catch (e) {}
        }
      }

      if (streamSucceeded) {
        await drainSmoothlyBeforeDone(420);
        const parsedFinal = stripFollowupFooter(targetText);
        const finalFollowups = followups.length > 0 ? followups : parsedFinal.followups;
        const result = {
          content: parsedFinal.cleanText,
          reasoningContent: targetReasoning,
          followups: finalFollowups,
          routing: routingMeta,
          webSearch: webSearchMeta,
          toolEvents: [...toolEvents],
          launchCards: [...launchCards],
          sessionId: sessionIdOut,
          thoughtDuration: `${Math.max(1, Math.round((Date.now() - startTime) / 1000))}s`
        };
        if (typeof onDone === 'function') onDone(result);
        return result;
      }

      if (streamErrMessage) {
        edgeErrMsg = streamErrMessage;
        console.warn('[chatCatalog] Edge SSE upstream reported error:', streamErrMessage);
        if ((payload?.message || '').length > 500 || payload?.thinkingLevel === 'high') {
          const heavyErr = new Error(streamErrMessage);
          heavyErr.isAuthOrBillingBlock = true; // Avoid masking full-power Edge timeout with 9s Lambda limit
          throw heavyErr;
        }
      }
    }
  } catch (edgeErr) {
    if (pumperTimer) {
      clearInterval(pumperTimer);
      pumperTimer = null;
    }
    if (edgeErr?.isAuthOrBillingBlock) throw edgeErr;
    console.warn('[chatCatalog] Edge stream unavailable, falling back to serverless function:', edgeErr.message);
  }

  // 2. Resilient Node Serverless Fallback (/.netlify/functions/chat)
  if (stopRef?.current) {
    if (pumperTimer) {
      clearInterval(pumperTimer);
      pumperTimer = null;
    }
    return {
      content: stripFollowupFooter(targetText).cleanText || 'Generation stopped.',
      reasoningContent: targetReasoning,
      followups: [],
      routing: routingMeta,
      webSearch: webSearchMeta,
      sessionId: sessionIdOut,
      thoughtDuration: `${Math.max(1, Math.round((Date.now() - startTime) / 1000))}s`
    };
  }

  const res = await fetch('/.netlify/functions/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(payload)
  });

  const rawText = await res.text();
  let data = {};
  try {
    data = JSON.parse(rawText);
  } catch (e) {
    throw new Error(`Server responded with HTTP ${res.status}. Please retry in a moment.`);
  }

  if (data?.billing && typeof onBilling === 'function') {
    onBilling(data.billing);
  }

  if (!res.ok || data.success === false || data.error) {
    throw new Error(data.message || data.error || edgeErrMsg || `Server responded with HTTP ${res.status}`);
  }

  const parsedFallback = stripFollowupFooter(data.message || '');
  const cleanReply = parsedFallback.cleanText || 'No response returned.';
  routingMeta = data.routing || routingMeta;
  if (data.reasoningContent) targetReasoning = data.reasoningContent;
  targetText = cleanReply;

  // Fluid smooth reveal for Node fallback so answers glide onto screen like ChatGPT
  await drainSmoothlyBeforeDone(Math.min(550, Math.max(180, Math.round(cleanReply.length * 0.45))));

  const result = {
    content: cleanReply,
    reasoningContent: data.reasoningContent || '',
    followups: Array.isArray(data.followups) && data.followups.length > 0 ? data.followups : parsedFallback.followups,
    routing: routingMeta,
    webSearch: data.webSearch || null,
    toolEvents: Array.isArray(data.toolsUsed) ? data.toolsUsed.map(t => ({ status: 'done', ...t })) : [],
    launchCards: Array.isArray(data.launchCards) ? data.launchCards : [],
    sessionId: data.sessionId || sessionIdOut,
    thoughtDuration: `${Math.max(1, Math.round((Date.now() - startTime) / 1000))}s`
  };
  if (typeof onDone === 'function') onDone(result);
  return result;
}
