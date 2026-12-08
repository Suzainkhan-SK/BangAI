// Netlify Edge Function: High-Speed Multi-Provider Streaming & Memory Proxy for Bang AI 5.0
// Runs at Edge locations globally with SSE keepalives, Admin-configured provider/key rotation,
// hidden model fallback chains, non-stream-to-SSE rescue, and automatic MongoDB memory persistence.

const FALLBACK_SECRET = 'bang-ai-jwt-production-secret-9a8b7c6d5e4f3a2b1c0';

const DEFAULT_FALLBACK_CANDIDATES = [
  {
    providerId: 'freemodel',
    providerName: 'FreeModel AI Hub',
    baseUrl: 'https://freemodel.in/v1',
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
  try {
    const bridgeSig = await createEdgeBridgeToken(bearerToken);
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

  // Build normalized conversation history
  const conversationHistory = [];
  if (Array.isArray(messages) && messages.length > 0) {
    for (const msg of messages) {
      if (msg && (msg.role === 'user' || msg.role === 'assistant')) {
        conversationHistory.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: Array.isArray(msg.content) ? msg.content : String(msg.content || '')
        });
      }
    }
  }
  while (conversationHistory.length > 0 && conversationHistory[0].role !== 'user') {
    conversationHistory.shift();
  }

  const incomingImages = Array.isArray(images) ? images : [];
  if (incomingImages.length > 0) {
    const visionContent = [
      { type: 'text', text: cleanMessage || 'Analyze this image in detail.' },
      ...incomingImages.map(img => ({
        type: 'image_url',
        image_url: { url: typeof img === 'string' ? img : (img.url || img.data) }
      }))
    ];
    if (conversationHistory.length > 0 && conversationHistory[conversationHistory.length - 1].role === 'user') {
      conversationHistory[conversationHistory.length - 1].content = visionContent;
    } else {
      conversationHistory.push({ role: 'user', content: visionContent });
    }
  } else if (conversationHistory.length === 0 && cleanMessage) {
    conversationHistory.push({ role: 'user', content: cleanMessage });
  } else if (cleanMessage && conversationHistory[conversationHistory.length - 1]?.role !== 'user') {
    conversationHistory.push({ role: 'user', content: cleanMessage });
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
      let webSearchResult = null;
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
        const preTokenBudgetMs = 58000;
        outerLoop:
        for (const cand of candidates) {
          if (!fullText && (Date.now() - startedAt) > preTokenBudgetMs) break;
          const keys = Array.isArray(cand.keys) ? cand.keys : [];
          for (const keyObj of keys) {
            if (!fullText && (Date.now() - startedAt) > preTokenBudgetMs) break outerLoop;
            attemptCount++;
            const isFreeModelCand = cand.providerId === 'freemodel' || String(cand.baseUrl || '').includes('freemodel.in');
            const payload = {
              model: cand.modelId,
              messages: [{ role: 'system', content: systemPrompt }, ...conversationHistory],
              max_tokens: (isFreeModelCand || thinkingEnabled) ? Math.max(2048, maxTokens) : maxTokens,
              temperature,
              stream: cand.streamSupported !== false
            };

            if (thinkingEnabled) {
              payload.reasoning_effort = reasoningEffort;
              if (cand.providerId === 'xkiro' || cand.dialect === 'anthropic') {
                payload.thinking = { type: 'enabled', budget_tokens: thinkingBudgetTokens };
              }
            }
            if (webSearch && cand.providerId === 'xkiro') {
              payload.web_search = { enable: true, count: 5 };
            }

            // Try primary mode (SSE streaming) with hard pre-token deadline (immune to : ping keepalives)
            // Once the first content/reasoning token arrives, allow full-power unlimited stream completion!
            const tryCall = async (useStream) => {
              const reqTimeout = Number(cand.timeoutMs || 18000);
              const firstByteLimitMs = useStream
                ? (cand.providerId === 'bansos' ? 18000 : Math.min(18000, Math.max(13000, reqTimeout)))
                : Math.min(24000, Math.max(reqTimeout, 18000));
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
              try {
                const res = await fetch(`${cand.baseUrl}/chat/completions`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${keyObj.key}`,
                    ...(cand.customHeaders || {})
                  },
                  body: JSON.stringify({ ...payload, stream: useStream }),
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
                  const cleanJsonStr = rawTxt.replace(/^\s*:[^\r\n]*(\r?\n|$)/gm, '').trim();
                  let j = {};
                  try { j = JSON.parse(cleanJsonStr || '{}'); } catch {}
                  if (j?.error?.message) {
                    return { ok: false, status: 502, error: String(j.error.message).slice(0, 100) };
                  }
                  const msg = j.choices?.[0]?.message || {};
                  const txt = String(msg.content || '').trim();
                  const rsn = String(msg.reasoning_content || msg.reasoning || '').trim();
                  if (!txt && !rsn) return { ok: false, status: 502, error: 'Empty completion' };
                  webSearchResult = msg.web_search || j.web_search || webSearchResult;
                  if (rsn) {
                    reasoningText += rsn;
                    sendDeltaChunk('', rsn);
                  }
                  if (txt) {
                    fullText += txt;
                    // Emit in crisp conversational bursts so non-stream fallback renders fluidly
                    const step = 48;
                    for (let idx = 0; idx < txt.length; idx += step) {
                      sendDeltaChunk(txt.slice(idx, idx + step), '');
                    }
                  }
                  return { ok: true };
                }

                // Parse SSE stream live
                if (!res.body) return { ok: false, status: 502, error: 'Missing stream body' };
                const reader = res.body.getReader();
                let buf = '';
                let gotAnyToken = false;
                let insideThink = false;

                let streamFatalError = null;
                // Strictly bound time waiting for the FIRST real token (so empty : ping comments can never stall 280s!)
                // Once tokens begin flowing, grant generous 45s per-chunk patience for massive full-power outputs.
                while (true) {
                  if (!gotAnyToken) {
                    const leftForFirstToken = preTokenDeadline - Date.now();
                    if (leftForFirstToken <= 0) {
                      ac.abort();
                      await reader.cancel().catch(() => {});
                      throw new Error(`No content received within ${firstByteLimitMs}ms`);
                    }
                  }
                  const readTimeoutMs = gotAnyToken
                    ? 45000
                    : Math.max(500, Math.min(firstByteLimitMs, preTokenDeadline - Date.now()));
                  let chunkTimer = null;
                  const readPromise = reader.read();
                  const timeoutPromise = new Promise((_, rej) => {
                    chunkTimer = setTimeout(() => rej(new Error(gotAnyToken ? 'Mid-stream idle timeout' : `Pre-token timeout (${firstByteLimitMs}ms)`)), readTimeoutMs);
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
                    const trimmed = line.trim();
                    if (!trimmed || trimmed.startsWith(':')) continue;
                    if (trimmed === 'data: [DONE]') continue;
                    if (!trimmed.startsWith('data: ')) continue;
                    try {
                      const json = JSON.parse(trimmed.slice(6));
                      if (json.error?.message) {
                        streamFatalError = json.error.message;
                        continue;
                      }
                      if (json.web_search) webSearchResult = json.web_search;
                      const choice = json.choices?.[0] || {};
                      const delta = choice.delta || {};
                      let c = delta.content || '';
                      let r = delta.reasoning_content || delta.reasoning || '';

                      // Extract inline <think>...</think> blocks seamlessly into Reasoning Accordion
                      if (c) {
                        if (c.includes('<think>')) {
                          const parts = c.split('<think>');
                          if (parts[0]) {
                            gotAnyToken = true;
                            disarmPreTokenTimer();
                            fullText += parts[0];
                            sendDeltaChunk(parts[0], '');
                          }
                          insideThink = true;
                          c = parts.slice(1).join('<think>');
                        }
                        if (insideThink) {
                          if (c.includes('</think>')) {
                            const endParts = c.split('</think>');
                            if (endParts[0]) {
                              gotAnyToken = true;
                              disarmPreTokenTimer();
                              reasoningText += endParts[0];
                              sendDeltaChunk('', endParts[0]);
                            }
                            insideThink = false;
                            c = endParts.slice(1).join('</think>');
                          } else {
                            if (c) {
                              gotAnyToken = true;
                              disarmPreTokenTimer();
                              reasoningText += c;
                              sendDeltaChunk('', c);
                            }
                            c = '';
                          }
                        }
                      }

                      if (r || c) {
                        gotAnyToken = true;
                        disarmPreTokenTimer();
                        if (r) reasoningText += r;
                        if (c) fullText += c;
                        sendDeltaChunk(c, r);
                      }
                    } catch (parseErr) {}
                  }
                }

                disarmPreTokenTimer();
                if (streamFatalError && !gotAnyToken) {
                  return { ok: false, status: 502, error: String(streamFatalError).slice(0, 100) };
                }

                if (!gotAnyToken || (!fullText.trim() && !reasoningText.trim())) {
                  return { ok: false, status: 502, error: 'Stream closed before emitting content' };
                }
                return { ok: true };
              } catch (err) {
                disarmPreTokenTimer();
                const msg = err?.name === 'AbortError' ? `Timeout(${firstByteLimitMs}ms)` : (err?.message || 'Upstream failed');
                return { ok: false, status: 0, error: msg };
              }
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
              routing: finalRouting,
              logMeta: {
                providerId: succeededCandidate?.providerId || 'unknown',
                providerName: succeededCandidate?.providerName || succeededCandidate?.providerId || 'Gateway',
                upstreamModelId: succeededCandidate?.modelId || 'auto',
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
