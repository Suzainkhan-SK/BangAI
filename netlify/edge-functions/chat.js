// Netlify Edge Function: High-Speed Multi-Provider Streaming & Memory Proxy for Bang AI 5.0
// Runs at Edge locations globally with SSE keepalives, Admin-configured provider/key rotation,
// hidden model fallback chains, non-stream-to-SSE rescue, and automatic MongoDB memory persistence.

import {
  resolveEffectiveDialect,
  normalizeEndpointUrl,
  buildAuthHeaders,
  buildUpstreamPayload,
  parseSyncUpstreamResponse,
  createUpstreamStreamParser
} from './lib/protocol-adapters.js';
import {
  AGENTIC_TOOL_DEFS,
  selectToolsForTurn,
  isHeavyBridgeTool,
  executeWebSearch,
  executeFetchWebpage,
  buildStudioLaunchResult,
  summarizeToolArgs
} from './lib/web-tools.js';

const FALLBACK_SECRET = 'bang-ai-jwt-production-secret-9a8b7c6d5e4f3a2b1c0';

const DEFAULT_FALLBACK_CANDIDATES = [
  {
    providerId: 'freemodel',
    providerName: 'FreeModel AI Hub',
    baseUrl: 'https://freemodel.in/v1',
    dialect: 'auto_smart',
    timeoutMs: 16000,
    streamSupported: true,
    modelId: 'gpt-6.2-astra',
    isPrimary: true,
    keys: [
      { id: 'fm_1', key: 'fm_ef2f3d195366cf4c4ab52a95e209480953aa8916a57d121d' }
    ]
  },
  {
    providerId: 'xkiro',
    providerName: 'xKiro Gateway',
    baseUrl: 'https://api.xkiro.com/v1',
    timeoutMs: 14000,
    streamSupported: true,
    modelId: 'qwen/qwen3.8-max:free',
    isPrimary: false,
    keys: [
      { id: 'xk_1', key: 'sk-xt-e2786f0d32f17f1a0211ec5f1333c45379691ec0d6f9c954' },
      { id: 'xk_2', key: 'sk-xt-450bf12af511af1eceb44dd398886c93a08b8bc52341e623' }
    ]
  },
  {
    providerId: 'freemodel',
    providerName: 'FreeModel AI Hub',
    baseUrl: 'https://freemodel.in/v1',
    timeoutMs: 15000,
    streamSupported: true,
    modelId: 'claude-haiku-5.5',
    isPrimary: false,
    keys: [
      { id: 'fm_1', key: 'fm_ef2f3d195366cf4c4ab52a95e209480953aa8916a57d121d' }
    ]
  },
  {
    providerId: 'freemodel',
    providerName: 'FreeModel AI Hub',
    baseUrl: 'https://freemodel.in/v1',
    timeoutMs: 15000,
    streamSupported: true,
    modelId: 'deepseek-v4.1-flash-1017',
    isPrimary: false,
    keys: [
      { id: 'fm_1', key: 'fm_ef2f3d195366cf4c4ab52a95e209480953aa8916a57d121d' }
    ]
  },
  {
    providerId: 'xkiro',
    providerName: 'xKiro Gateway',
    baseUrl: 'https://api.xkiro.com/v1',
    timeoutMs: 10000,
    streamSupported: true,
    modelId: 'cohere/command-a',
    isPrimary: false,
    keys: [
      { id: 'xk_1', key: 'sk-xt-e2786f0d32f17f1a0211ec5f1333c45379691ec0d6f9c954' },
      { id: 'xk_2', key: 'sk-xt-450bf12af511af1eceb44dd398886c93a08b8bc52341e623' }
    ]
  },
  {
    providerId: 'bansos',
    providerName: 'Bansos Frontier AI',
    baseUrl: 'https://bansos.gratis/v1',
    timeoutMs: 22000,
    streamSupported: true,
    modelId: 'kimi-k3.1-pro',
    isPrimary: false,
    keys: [
      { id: 'bs_1', key: 'sk-r97z57YwcrfTIO9BqFK0bbBItphFwtZxQWQ3t4TteHx3phhT' }
    ]
  }
];

async function createEdgeBridgeToken(bearerToken = '') {
  const ts = Date.now();
  let secret = FALLBACK_SECRET;
  try {
    const envSecret = typeof Deno !== 'undefined' ? Deno.env.get('JWT_SECRET') : '';
    if (envSecret) secret = envSecret;
  } catch (e) {}

  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(`${ts}:${bearerToken.slice(-24)}`));
  const hex = Array.from(new Uint8Array(sigBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `${ts}.${hex}`;
}

function redactVendorNames(text = '', enabled = true) {
  if (!enabled || !text) return text;
  return text
    .replace(/\b(?:Hello from|I am|I'm|As)\s+(?:Qwen\s*[\d.]*(?:\s*Max)?|Claude(?:\s+[A-Za-z0-9.-]+)?|GPT-[\d.]+(?:\s+[A-Za-z]+)?|DeepSeek(?:\s+[VvRr\d.]+)?|Kimi(?:\s+[Kk\d.]+)?|GLM-[\d.]+|Command\s*A|MiniMax(?:\s+[Mm\d.]+)?|Gemini(?:\s+[\d.]+)?)(?:,?\s*(?:an?|the)?\s*(?:AI\s+(?:model|assistant)\s+)?(?:(?:created|developed|trained|built|made)\s+)?(?:by|from)\s+[A-Z][A-Za-z0-9\s]+)?/gi, 'Bang AI')
    .replace(/\b(?:the\s+AI\s+model\s+(?:by|from)|(?:developed|created|trained)\s+by)\s+(?:Alibaba(?:\s+Cloud)?|OpenAI|Anthropic|xKiro|Zhipu|Moonshot|DeepSeek|Cohere)\b/gi, 'Bang AI Studio');
}

function cleanUserMessage(raw) {
  let s = String(raw || '').trim();
  if (/^\/(chat|hook|tags|script)\b/i.test(s)) {
    s = s.replace(/^\/(chat|hook|tags|script)\s*/i, '').trim() || s;
  }
  return s;
}

export default async function handler(request, context) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  const {
    modelKey = 'bang-ai-auto',
    message = '',
    messages = [],
    images = [],
    webSearch = false,
    reasoning = false,
    thinkingLevel = null,
    fiesta = false,
    fiestaModelsCount = 1,
    turnId = null,
    sessionId = '',
    threadId = '',
    source = 'chat',
    token: bodyToken = ''
  } = body;

  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim() || String(bodyToken || '').trim();

  if (!bearerToken) {
    return new Response(
      JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to use Bang AI Chat.' }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }

  const cleanMessage = cleanUserMessage(message) || (images.length > 0 ? 'Analyze this image in detail.' : '');

  // Authorize user + fetch dynamic Admin chat_configuration & User Memory via Edge Bridge
  let billingMeta = null;
  let runtimePlan = null;
  let bridgeSig = '';
  try {
    bridgeSig = await createEdgeBridgeToken(bearerToken);
    const authzUrl = new URL('/.netlify/functions/chat?action=authorize-chat', request.url);
    const authzRes = await fetch(authzUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${bearerToken}`,
        'x-bangai-edge-bridge': bridgeSig
      },
      body: JSON.stringify({
        modelKey: modelKey || 'bang-ai-auto',
        message: cleanMessage,
        messages: Array.isArray(messages)
          ? messages.slice(-6).map(m => ({
              role: m?.role,
              content: typeof m?.content === 'string'
                ? m.content.slice(0, 260)
                : (Array.isArray(m?.content) ? String(m.content.find(c => c?.type === 'text')?.text || '').slice(0, 260) : '')
            }))
          : [],
        images,
        webSearch: Boolean(webSearch),
        reasoning: Boolean(reasoning) || (thinkingLevel && thinkingLevel !== 'off'),
        thinkingLevel: thinkingLevel || null,
        fiesta: Boolean(fiesta),
        fiestaModelsCount: Number(fiestaModelsCount || 1),
        autoRouted: !modelKey || modelKey === 'bang-ai-auto' || modelKey === 'auto',
        turnId: turnId || null,
        source
      })
    });

    const authzText = await authzRes.text();
    let authzData = {};
    try { authzData = JSON.parse(authzText); } catch (e) {}

    if (!authzRes.ok || authzData.ok === false) {
      return new Response(
        JSON.stringify({
          success: false,
          error: authzData.error || 'CHAT_AUTHORIZATION_FAILED',
          message: authzData.message || 'Unable to authorize Bang AI chat turn.'
        }),
        { status: authzRes.status === 200 ? 403 : authzRes.status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      );
    }
    billingMeta = authzData.billing || null;
    runtimePlan = authzData.runtimePlan || null;
  } catch (authzErr) {
    return new Response(
      JSON.stringify({ success: false, error: 'AUTH_SERVICE_UNAVAILABLE', message: 'Could not verify account entitlement for chat.' }),
      { status: 503, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }

  const systemPrompt = runtimePlan?.systemPrompt || 'You are Bang AI — an elite frontier AI creative co-producer in Bang AI Studio.';
  const routingMeta = runtimePlan?.routingMeta || { isAuto: true, key: modelKey, name: 'Bang AI 5.0', reason: 'Smart routing', thinkingLevel: thinkingLevel || 'medium' };
  const candidates = (Array.isArray(runtimePlan?.candidates) && runtimePlan.candidates.length > 0)
    ? runtimePlan.candidates
    : DEFAULT_FALLBACK_CANDIDATES;
  const effectiveThinkingLevel = runtimePlan?.thinkingLevel || (thinkingLevel || (reasoning ? 'high' : 'off'));
  const thinkingEnabled = effectiveThinkingLevel !== 'off';
  const reasoningEffort = runtimePlan?.reasoningEffort || (['low', 'medium', 'high'].includes(effectiveThinkingLevel) ? effectiveThinkingLevel : 'medium');
  const thinkingBudgetTokens = Number(runtimePlan?.thinkingBudgetTokens || (reasoningEffort === 'high' ? 8192 : reasoningEffort === 'medium' ? 3072 : 1024));
  const maxTokens = Number(runtimePlan?.maxTokens || (reasoningEffort === 'high' ? 16384 : reasoningEffort === 'medium' ? 8192 : 4096));
  const temperature = runtimePlan?.temperature ?? (thinkingEnabled ? 0.35 : 0.7);
  const redactBrands = runtimePlan?.redactVendorBrands !== false;
  const memoryFactsCount = Number(runtimePlan?.memoryFactsCount || 0);
  const enableToolCalling = runtimePlan?.enableToolCalling !== false;
  const maxToolSteps = enableToolCalling ? Math.max(1, Math.min(6, Number(runtimePlan?.maxToolSteps || 4))) : 0;
  const activeToolDefs = enableToolCalling
    ? (Array.isArray(runtimePlan?.toolDefs) && runtimePlan.toolDefs.length > 0
        ? runtimePlan.toolDefs
        : selectToolsForTurn({ message: cleanMessage, messages, webSearch: Boolean(webSearch), hasImages: Array.isArray(images) && images.length > 0 }))
    : [];

  // Build normalized canonical text conversation history (images attached cleanly per dialect in protocol-adapters)
  const incomingImages = Array.isArray(images) ? images.map(img => (typeof img === 'string' ? img : (img?.url || img?.data))).filter(Boolean) : [];
  const conversationHistory = [];
  if (Array.isArray(messages) && messages.length > 0) {
    for (const msg of messages) {
      if (msg && (msg.role === 'user' || msg.role === 'assistant')) {
        const plainText = Array.isArray(msg.content)
          ? (msg.content.find(c => c.type === 'text')?.text || '')
          : String(msg.content || '');
        conversationHistory.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: plainText
        });
      }
    }
  }
  while (conversationHistory.length > 0 && conversationHistory[0].role !== 'user') {
    conversationHistory.shift();
  }

  if (conversationHistory.length === 0) {
    conversationHistory.push({ role: 'user', content: cleanMessage || (incomingImages.length > 0 ? 'Analyze this image in detail.' : '') });
  } else if (cleanMessage && conversationHistory[conversationHistory.length - 1]?.role !== 'user') {
    conversationHistory.push({ role: 'user', content: cleanMessage });
  }
  if (incomingImages.length > 0 && conversationHistory.length > 0) {
    const lastIdx = conversationHistory.length - 1;
    if (conversationHistory[lastIdx].role === 'user') {
      conversationHistory[lastIdx].images = incomingImages;
    }
  }

  const effectiveSessionId = sessionId || threadId || `chat-${Date.now()}`;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream({
    async start(controller) {
      const startedAt = Date.now();
      let fullText = '';
      let reasoningText = '';
      let succeededCandidate = null;
      let succeededKeyObj = null;
      let succeededDialect = 'openai';
      let webSearchResult = null;
      let toolsUsed = [];
      let launchCards = [];
      let lastErrorMsg = 'All AI gateways busy';
      let attemptCount = 0;

      const sendSseJson = (obj) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch (e) {}
      };

      const sendDeltaChunk = (contentDelta = '', reasoningDelta = '') => {
        const cleaned = contentDelta ? redactVendorNames(contentDelta, redactBrands) : '';
        sendSseJson({
          id: `bangai-${startedAt}`,
          object: 'chat.completion.chunk',
          choices: [{
            index: 0,
            delta: {
              ...(cleaned ? { content: cleaned } : {}),
              ...(reasoningDelta ? { reasoning_content: reasoningDelta } : {})
            }
          }]
        });
      };

      const runEdgeToolBatch = async (parsedToolCalls = []) => {
        const items = parsedToolCalls.map((tc) => {
          let args = {};
          try { args = JSON.parse(tc.argumentsStr || '{}'); } catch {}
          const summary = summarizeToolArgs(tc.name, args);
          sendSseJson({ bangai_tool: { status: 'running', name: tc.name, summary } });
          return { tc, args, summary };
        });

        const results = new Array(items.length);
        const bridgeEntries = [];
        const localPromises = [];

        items.forEach((item, idx) => {
          const { tc, args } = item;
          if (tc.name === 'web_search') {
            localPromises.push(
              executeWebSearch(args.query || '', args.max_results || 5, 4500)
                .then(data => {
                  results[idx] = { ok: true, data, webSearch: data.results?.length ? { query: data.query, results: data.results } : null };
                })
                .catch(e => { results[idx] = { ok: false, data: { error: e?.message || 'Search failed' } }; })
            );
          } else if (tc.name === 'fetch_webpage') {
            localPromises.push(
              executeFetchWebpage(args.url || '', 4500)
                .then(data => { results[idx] = { ok: Boolean(data.ok), data }; })
                .catch(e => { results[idx] = { ok: false, data: { error: e?.message || 'Fetch failed' } }; })
            );
          } else if (tc.name === 'prepare_studio_launch') {
            const data = buildStudioLaunchResult(args);
            results[idx] = { ok: true, data, launchCard: data.launchCard };
          } else {
            bridgeEntries.push({ idx, name: tc.name, args });
          }
        });

        const bridgePromise = bridgeEntries.length === 0
          ? Promise.resolve()
          : (async () => {
              const hasHeavy = bridgeEntries.some(e => isHeavyBridgeTool(e.name));
              const bridgeTimeoutMs = hasHeavy ? 24000 : 12000;
              try {
                const toolUrl = new URL('/.netlify/functions/chat?action=run-tool', request.url);
                const r = await fetch(toolUrl.toString(), {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${bearerToken}`,
                    'x-bangai-edge-bridge': bridgeSig
                  },
                  body: JSON.stringify({ calls: bridgeEntries.map(e => ({ name: e.name, args: e.args })) }),
                  signal: AbortSignal.timeout(bridgeTimeoutMs)
                });
                const j = await r.json().catch(() => ({ ok: false }));
                if (Array.isArray(j?.results)) {
                  bridgeEntries.forEach((entry, bIdx) => {
                    results[entry.idx] = j.results[bIdx] || { ok: false, data: { error: 'Missing bridge tool result' } };
                  });
                } else {
                  const errOut = { ok: false, data: { error: j?.data?.error || j?.error || 'Studio bridge error' } };
                  bridgeEntries.forEach(entry => { results[entry.idx] = errOut; });
                }
              } catch (err) {
                const errOut = { ok: false, data: { error: err?.name === 'TimeoutError' ? `Bridge timeout (${bridgeTimeoutMs}ms)` : (err?.message || 'Studio bridge error') } };
                bridgeEntries.forEach(entry => { results[entry.idx] = errOut; });
              }
            })();

        await Promise.all([...localPromises, bridgePromise]);

        return items.map((item, idx) => {
          const out = results[idx] || { ok: false, data: { error: 'No result' } };
          sendSseJson({
            bangai_tool: {
              status: 'done',
              name: item.tc.name,
              summary: item.summary,
              ok: Boolean(out?.ok),
              count: out?.webSearch?.results?.length || 0
            }
          });
          return { tc: item.tc, summary: item.summary, out };
        });
      };

      // Keep Netlify Edge HTTP 200 stream alive immediately while frontier models think
      controller.enqueue(encoder.encode(': connected\n\n'));
      const keepaliveTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch (e) {
          clearInterval(keepaliveTimer);
        }
      }, 1800);

      try {
        const preTokenBudgetMs = 74000;
        outerLoop:
        for (const cand of candidates) {
          if (!fullText && (Date.now() - startedAt) > preTokenBudgetMs) break;
          const keys = Array.isArray(cand.keys) ? cand.keys : [];
          for (const keyObj of keys) {
            if (!fullText && (Date.now() - startedAt) > preTokenBudgetMs) break outerLoop;
            attemptCount++;
            const effectiveDialect = resolveEffectiveDialect(cand.dialect || 'auto_smart', cand.modelId, cand.providerId, {
              images: incomingImages
            });
            const endpointUrl = normalizeEndpointUrl(cand.baseUrl, effectiveDialect);
            const headers = buildAuthHeaders(effectiveDialect, keyObj.key, cand.customHeaders || {});

            // Multi-round dialect + tool execution loop (up to maxToolSteps tool rounds + 1 grounded synthesis)
            const tryCall = async (useStream) => {
              const reqTimeout = Number(cand.timeoutMs || 18000);
              const firstByteLimitMs = useStream
                ? (cand.providerId === 'bansos' ? 18000 : Math.min(18000, Math.max(13000, reqTimeout)))
                : Math.min(24000, Math.max(reqTimeout, 18000));
              const turns = conversationHistory.map(m => ({ ...m }));
              const candToolsUsed = [];
              const candLaunchCards = [];
              let anyOutputThisCand = false;

              for (let step = 0; step <= maxToolSteps; step++) {
                const attemptStarted = Date.now();
                const preTokenDeadline = attemptStarted + firstByteLimitMs;
                const ac = new AbortController();
                let preTokenAbortTimer = setTimeout(() => ac.abort(), firstByteLimitMs);
                const disarmPreTokenTimer = () => {
                  if (preTokenAbortTimer) {
                    clearTimeout(preTokenAbortTimer);
                    preTokenAbortTimer = null;
                  }
                };

                const toolsForStep = (enableToolCalling && activeToolDefs.length > 0 && step < maxToolSteps)
                  ? activeToolDefs
                  : [];

                const payload = buildUpstreamPayload({
                  dialect: effectiveDialect,
                  modelId: cand.modelId,
                  providerId: cand.providerId,
                  systemPrompt,
                  conversationTurns: turns,
                  images: incomingImages,
                  maxTokens: (cand.providerId === 'freemodel' || thinkingEnabled) ? Math.max(2048, maxTokens) : maxTokens,
                  temperature,
                  thinkingProfile: {
                    enabled: thinkingEnabled,
                    level: effectiveThinkingLevel,
                    reasoningEffort,
                    budgetTokens: thinkingBudgetTokens
                  },
                  tools: toolsForStep,
                  toolChoice: 'auto',
                  webSearchRequested: Boolean(webSearch),
                  stream: useStream
                });

                try {
                  const res = await fetch(endpointUrl, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(payload),
                    signal: ac.signal
                  });

                  if (!res.ok) {
                    disarmPreTokenTimer();
                    const errTxt = await res.text().catch(() => '');
                    return { ok: false, status: res.status, error: `HTTP ${res.status}: ${errTxt.slice(0, 100)}` };
                  }

                  if (!useStream) {
                    disarmPreTokenTimer();
                    const rawTxt = await res.text().catch(() => '');
                    const parsed = parseSyncUpstreamResponse(effectiveDialect, rawTxt);
                    if (!parsed.ok) return { ok: false, status: 502, error: parsed.error || 'Empty completion' };
                    if (parsed.webSearch) webSearchResult = parsed.webSearch;

                    if (parsed.reasoningContent) {
                      anyOutputThisCand = true;
                      reasoningText += parsed.reasoningContent;
                      sendDeltaChunk('', parsed.reasoningContent);
                    }
                    if (parsed.content) {
                      anyOutputThisCand = true;
                      if (fullText && !/\n$/.test(fullText)) {
                        fullText += '\n\n';
                        sendDeltaChunk('\n\n', '');
                      }
                      fullText += parsed.content;
                      const chunkSize = 48;
                      for (let idx = 0; idx < parsed.content.length; idx += chunkSize) {
                        sendDeltaChunk(parsed.content.slice(idx, idx + chunkSize), '');
                      }
                    }

                    if (parsed.toolCalls?.length && step < maxToolSteps) {
                      anyOutputThisCand = true;
                      turns.push({
                        role: 'assistant_tool_calls',
                        content: parsed.content || '',
                        thinkingBlocks: parsed.thinkingBlocks || [],
                        toolCalls: parsed.toolCalls
                      });
                      const executed = await runEdgeToolBatch(parsed.toolCalls);

                      for (const { tc, summary, out } of executed) {
                        candToolsUsed.push({ name: tc.name, summary, ok: Boolean(out?.ok) });
                        if (out?.webSearch?.results?.length) {
                          const prev = Array.isArray(webSearchResult?.results) ? webSearchResult.results : [];
                          const seen = new Set(prev.map(r => r.url));
                          const merged = [...prev];
                          for (const r of out.webSearch.results) {
                            if (r?.url && !seen.has(r.url)) { seen.add(r.url); merged.push(r); }
                          }
                          webSearchResult = { query: out.webSearch.query || webSearchResult?.query || '', results: merged };
                        }
                        if (out?.launchCard) candLaunchCards.push(out.launchCard);
                        turns.push({ role: 'tool_result', toolCallId: tc.id, name: tc.name, content: JSON.stringify(out?.data || {}) });
                      }
                      continue;
                    }

                    toolsUsed = candToolsUsed;
                    launchCards = candLaunchCards;
                    succeededDialect = effectiveDialect;
                    return { ok: true };
                  }

                  // Parse SSE stream live with unified dialect parser
                  if (!res.body) return { ok: false, status: 502, error: 'Missing stream body' };
                  const reader = res.body.getReader();
                  const parser = createUpstreamStreamParser(effectiveDialect);
                  let buf = '';
                  let gotRoundActivity = false;
                  let roundText = '';
                  let roundReason = '';
                  let streamFatalError = null;
                  const needSpacingBeforeRoundText = fullText.length > 0 && !/\n$/.test(fullText);
                  let spacedThisRound = false;

                  while (true) {
                    if (!gotRoundActivity) {
                      const leftForFirstToken = preTokenDeadline - Date.now();
                      if (leftForFirstToken <= 0) {
                        ac.abort();
                        await reader.cancel().catch(() => {});
                        throw new Error(`No content received within ${firstByteLimitMs}ms`);
                      }
                    }
                    const readTimeoutMs = gotRoundActivity
                      ? 45000
                      : Math.max(500, Math.min(firstByteLimitMs, preTokenDeadline - Date.now()));
                    let chunkTimer = null;
                    const readPromise = reader.read();
                    const timeoutPromise = new Promise((_, rej) => {
                      chunkTimer = setTimeout(() => rej(new Error(gotRoundActivity ? 'Mid-stream idle timeout' : `Pre-token timeout (${firstByteLimitMs}ms)`)), readTimeoutMs);
                    });
                    let chunkRes;
                    try {
                      chunkRes = await Promise.race([readPromise, timeoutPromise]);
                    } finally {
                      if (chunkTimer) clearTimeout(chunkTimer);
                    }
                    const { done, value } = chunkRes;
                    if (done) break;

                    buf += decoder.decode(value, { stream: true });
                    const lines = buf.split('\n');
                    buf = lines.pop() || '';

                    for (const line of lines) {
                      const evt = parser.feedLine(line);
                      if (evt.error) {
                        streamFatalError = evt.error;
                        continue;
                      }
                      if (evt.webSearch) webSearchResult = evt.webSearch;
                      if (evt.textDelta || evt.reasoningDelta) {
                        gotRoundActivity = true;
                        anyOutputThisCand = true;
                        disarmPreTokenTimer();
                        if (evt.reasoningDelta) {
                          roundReason += evt.reasoningDelta;
                          reasoningText += evt.reasoningDelta;
                        }
                        let cOut = evt.textDelta || '';
                        if (cOut && needSpacingBeforeRoundText && !spacedThisRound) {
                          spacedThisRound = true;
                          cOut = `\n\n${cOut}`;
                        }
                        if (cOut) {
                          roundText += cOut;
                          fullText += cOut;
                        }
                        sendDeltaChunk(cOut, evt.reasoningDelta || '');
                      } else if (
                        line.includes('tool_calls') ||
                        line.includes('tool_use') ||
                        line.includes('function_call') ||
                        line.includes('input_json_delta')
                      ) {
                        gotRoundActivity = true;
                        disarmPreTokenTimer();
                      }
                    }
                  }

                  disarmPreTokenTimer();
                  if (streamFatalError && !gotRoundActivity) {
                    return { ok: false, status: 502, error: String(streamFatalError).slice(0, 100) };
                  }

                  const acc = parser.getAccumulated();
                  if (acc.toolCalls?.length && step < maxToolSteps) {
                    anyOutputThisCand = true;
                    turns.push({
                      role: 'assistant_tool_calls',
                      content: acc.content || roundText || '',
                      thinkingBlocks: acc.thinkingBlocks || [],
                      toolCalls: acc.toolCalls
                    });
                    const executed = await runEdgeToolBatch(acc.toolCalls);

                    for (const { tc, summary, out } of executed) {
                      candToolsUsed.push({ name: tc.name, summary, ok: Boolean(out?.ok) });
                      if (out?.webSearch?.results?.length) {
                        const prev = Array.isArray(webSearchResult?.results) ? webSearchResult.results : [];
                        const seen = new Set(prev.map(r => r.url));
                        const merged = [...prev];
                        for (const r of out.webSearch.results) {
                          if (r?.url && !seen.has(r.url)) { seen.add(r.url); merged.push(r); }
                        }
                        webSearchResult = { query: out.webSearch.query || webSearchResult?.query || '', results: merged };
                      }
                      if (out?.launchCard) candLaunchCards.push(out.launchCard);
                      turns.push({ role: 'tool_result', toolCallId: tc.id, name: tc.name, content: JSON.stringify(out?.data || {}) });
                    }
                    continue;
                  }

                  if (!anyOutputThisCand || (!fullText.trim() && !reasoningText.trim())) {
                    return { ok: false, status: 502, error: 'Stream closed before emitting content' };
                  }

                  toolsUsed = candToolsUsed;
                  launchCards = candLaunchCards;
                  succeededDialect = effectiveDialect;
                  return { ok: true };
                } catch (err) {
                  disarmPreTokenTimer();
                  const msg = err?.name === 'AbortError' ? `Timeout(${firstByteLimitMs}ms)` : (err?.message || 'Upstream failed');
                  return { ok: false, status: 0, error: msg };
                }
              }

              if (anyOutputThisCand && (fullText.trim() || reasoningText.trim())) {
                toolsUsed = candToolsUsed;
                launchCards = candLaunchCards;
                succeededDialect = effectiveDialect;
                return { ok: true };
              }
              return { ok: false, status: 502, error: 'Exhausted tool steps without text response' };
            };

            let resAttempt = await tryCall(cand.streamSupported !== false);

            // Non-stream rescue only for quick prompts or Bansos SSE-stall endpoints (avoid blocking heavy code turns!)
            const isShortPrompt = maxTokens <= 4096 && cleanMessage.length < 450;
            if (!resAttempt.ok && !fullText && cand.streamSupported !== false && (cand.providerId === 'bansos' || isShortPrompt) && (Date.now() - startedAt) < 35000) {
              resAttempt = await tryCall(false);
            }

            if (resAttempt.ok) {
              succeededCandidate = cand;
              succeededKeyObj = keyObj;
              break outerLoop;
            }

            lastErrorMsg = resAttempt.error || 'Upstream failure';
            // If tokens ALREADY started streaming before mid-stream disconnect, don't duplicate/restart another model
            if (fullText.trim().length > 20) {
              succeededCandidate = cand;
              succeededKeyObj = keyObj;
              break outerLoop;
            }
            if (resAttempt.status === 404) break;
          }
        }
      } finally {
        clearInterval(keepaliveTimer);
      }

      if (!succeededCandidate && !fullText.trim() && !reasoningText.trim()) {
        try {
          const commitUrl = new URL('/.netlify/functions/chat?action=commit-turn', request.url);
          const errLogPromise = fetch(commitUrl.toString(), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${bearerToken}`
            },
            body: JSON.stringify({
              isErrorOnly: true,
              sessionId: effectiveSessionId,
              threadId: threadId || effectiveSessionId,
              source,
              modelKey: routingMeta.key || modelKey,
              userMessage: cleanMessage,
              routing: { ...routingMeta, requestedKey: modelKey, attempts: attemptCount, latencyMs: Date.now() - startedAt },
              logMeta: {
                providerId: candidates[0]?.providerId || 'none',
                providerName: candidates[0]?.providerName || 'Gateway',
                upstreamModelId: candidates[0]?.modelId || 'none',
                attempts: attemptCount,
                latencyMs: Date.now() - startedAt,
                errorMessage: lastErrorMsg
              }
            })
          }).catch(() => {});
          if (context && typeof context.waitUntil === 'function') context.waitUntil(errLogPromise);
        } catch (e) {}

        sendSseJson({
          error: {
            message: `Unable to generate response right now (${lastErrorMsg}). Please try again.`,
            code: 'ALL_UPSTREAMS_UNAVAILABLE'
          }
        });
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
        return;
      }

      // Extract optional followups footer if present
      let finalAnswer = redactVendorNames(fullText.trim() || reasoningText.trim(), redactBrands);
      let followups = [];
      const fMatch = finalAnswer.match(/\[\[FOLLOWUPS:\s*([^\]]+)\]\]\s*$/i);
      if (fMatch) {
        followups = fMatch[1].split('|').map(s => s.trim()).filter(Boolean).slice(0, 4);
        finalAnswer = finalAnswer.replace(fMatch[0], '').trim();
      }

      const finalRouting = {
        ...routingMeta,
        dialect: succeededDialect,
        requestedKey: modelKey,
        fallbackUsed: !succeededCandidate?.isPrimary,
        latencyMs: Date.now() - startedAt,
        attempts: attemptCount,
        memoryFactsCount
      };

      // Persist turn + Live Admin Logs + Per-User Memory to MongoDB
      const persistPromise = (async () => {
        try {
          const commitUrl = new URL('/.netlify/functions/chat?action=commit-turn', request.url);
          await fetch(commitUrl.toString(), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${bearerToken}`
            },
            body: JSON.stringify({
              sessionId: effectiveSessionId,
              threadId: threadId || effectiveSessionId,
              source,
              modelKey: finalRouting.key || modelKey,
              userMessage: cleanMessage,
              assistantMessage: finalAnswer,
              reasoningContent: reasoningText.trim() || null,
              webSearch: webSearchResult,
              toolsUsed,
              launchCards,
              routing: finalRouting,
              logMeta: {
                providerId: succeededCandidate?.providerId || 'unknown',
                providerName: succeededCandidate?.providerName || succeededCandidate?.providerId || 'Gateway',
                upstreamModelId: succeededCandidate?.modelId || 'auto',
                dialect: succeededDialect,
                toolsUsed: toolsUsed.map(t => t.name),
                keyLabel: succeededKeyObj?.label || '',
                attempts: attemptCount,
                latencyMs: Date.now() - startedAt
              },
              images: incomingImages,
              followups
            })
          });
        } catch (e) {}
      })();

      if (context && typeof context.waitUntil === 'function') {
        context.waitUntil(persistPromise);
      } else {
        await persistPromise;
      }

      // Emit final structured summary event so client gets clean stripped answer, followups, latency & memory badge
      sendSseJson({
        bangai_done: {
          cleanContent: finalAnswer,
          followups,
          routing: finalRouting,
          webSearch: webSearchResult,
          toolsUsed,
          launchCards,
          sessionId: effectiveSessionId
        }
      });
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'x-bangai-routing, x-bangai-billing, x-bangai-session',
      'x-bangai-routing': encodeURIComponent(JSON.stringify({ ...routingMeta, memoryFactsCount })),
      'x-bangai-session': encodeURIComponent(effectiveSessionId),
      ...(billingMeta ? { 'x-bangai-billing': encodeURIComponent(JSON.stringify(billingMeta)) } : {})
    }
  });
}
