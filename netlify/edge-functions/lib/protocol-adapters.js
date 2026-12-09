// Pure-ESM Multi-Dialect Protocol Adapter Engine
// Translates unified Bang AI chat turns, tools, thinking settings & response formats cleanly across:
//   - openai            -> POST /chat/completions
//   - openai_responses  -> POST /responses
//   - anthropic         -> POST /messages
//   - auto_smart        -> Dynamically picks optimal wire dialect per upstream model & provider
// Zero Node built-in dependencies so both Netlify Edge (Deno) and Serverless Functions (Node) run identically.

const NATIVE_MULTI_DIALECT_PROVIDERS = new Set(['freemodel', 'bansos', 'anthropic', 'openai']);

export function resolveEffectiveDialect(configuredDialect = 'auto_smart', modelId = '', providerId = '', opts = {}) {
  const cfg = String(configuredDialect || 'openai').toLowerCase().trim();
  const pid = String(providerId || '').toLowerCase().trim();
  const mid = String(modelId || '').toLowerCase().trim();
  const hasExplicitJsonFormat = Boolean(opts.responseFormat && opts.responseFormat.type);

  if (cfg === 'openai' || cfg === 'openai_responses' || cfg === 'anthropic') {
    // Even if provider is configured as openai_responses, fall back to openai /chat/completions
    // if upstream model isn't GPT/o-series and response_format json_object was explicitly requested
    if (hasExplicitJsonFormat && cfg === 'openai_responses' && !NATIVE_MULTI_DIALECT_PROVIDERS.has(pid)) {
      return 'openai';
    }
    return cfg;
  }

  // auto_smart (or auto): only switch to Anthropic/Responses on providers confirmed to support all 3 wire paths
  // (or custom providers configured with auto_smart whose baseUrl isn't locked to xkiro)
  const canMultiDialect = NATIVE_MULTI_DIALECT_PROVIDERS.has(pid) || (cfg === 'auto_smart' && !pid.includes('xkiro'));
  if (!canMultiDialect) {
    return 'openai';
  }

  if (hasExplicitJsonFormat) {
    // Standard /chat/completions has rock-solid response_format: { type: 'json_object' } across models
    return 'openai';
  }

  if (/^claude-/i.test(mid)) {
    return 'anthropic';
  }
  if (/^(gpt-6|gpt-5|gpt-4\.1|o1|o3|o4)/i.test(mid) && !(Array.isArray(opts.images) && opts.images.length > 0)) {
    return 'openai_responses';
  }
  return 'openai';
}

export function normalizeEndpointUrl(baseUrl = '', dialect = 'openai') {
  let clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  clean = clean
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/responses$/i, '')
    .replace(/\/messages$/i, '')
    .replace(/\/+$/, '');

  if (dialect === 'anthropic') {
    if (!/\/v\d+$/i.test(clean) && /anthropic\.com$/i.test(clean)) {
      return `${clean}/v1/messages`;
    }
    return `${clean}/messages`;
  }
  if (dialect === 'openai_responses') {
    return `${clean}/responses`;
  }
  return `${clean}/chat/completions`;
}

export function buildAuthHeaders(dialect = 'openai', apiKey = '', customHeaders = {}) {
  const baseHeaders = { 'Content-Type': 'application/json' };
  const extras = { ...(customHeaders || {}) };

  if (dialect === 'anthropic') {
    // Strip Authorization header if x-api-key takes precedence for native Anthropic wire format
    delete extras.Authorization;
    delete extras.authorization;
    return {
      ...baseHeaders,
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      ...extras
    };
  }

  return {
    ...baseHeaders,
    'Authorization': `Bearer ${apiKey}`,
    ...extras
  };
}

export function toDialectTools(dialect = 'openai', toolDefs = []) {
  if (!Array.isArray(toolDefs) || toolDefs.length === 0) return [];
  if (dialect === 'anthropic') {
    return toolDefs.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters || { type: 'object', properties: {} }
    }));
  }
  if (dialect === 'openai_responses') {
    return toolDefs.map(t => ({
      type: 'function',
      name: t.name,
      description: t.description,
      parameters: t.parameters || { type: 'object', properties: {} }
    }));
  }
  return toolDefs.map(t => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters || { type: 'object', properties: {} }
    }
  }));
}

function parseDataImageUri(url = '') {
  const m = String(url || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) return null;
  return { mediaType: m[1], data: m[2] };
}

function buildUserContentOpenAI(text, images = []) {
  const imgs = Array.isArray(images) ? images.filter(Boolean).slice(0, 4) : [];
  if (imgs.length === 0) return String(text || '');
  return [
    { type: 'text', text: String(text || 'Analyze these images carefully.') },
    ...imgs.map(url => ({ type: 'image_url', image_url: { url } }))
  ];
}

function buildUserContentResponses(text, images = []) {
  const imgs = Array.isArray(images) ? images.filter(Boolean).slice(0, 4) : [];
  if (imgs.length === 0) return String(text || '');
  return [
    { type: 'input_text', text: String(text || 'Analyze these images carefully.') },
    ...imgs.map(url => ({ type: 'input_image', image_url: url }))
  ];
}

function buildUserContentAnthropic(text, images = []) {
  const imgs = Array.isArray(images) ? images.filter(Boolean).slice(0, 4) : [];
  const blocks = [];
  for (const imgUrl of imgs) {
    const parsed = parseDataImageUri(imgUrl);
    if (parsed) {
      blocks.push({
        type: 'image',
        source: { type: 'base64', media_type: parsed.mediaType, data: parsed.data }
      });
    } else if (/^https?:\/\//i.test(String(imgUrl || ''))) {
      blocks.push({
        type: 'image',
        source: { type: 'url', url: imgUrl }
      });
    }
  }
  blocks.push({ type: 'text', text: String(text || 'Analyze these images carefully.') });
  return blocks;
}

export function buildUpstreamPayload({
  dialect = 'openai',
  modelId = '',
  providerId = '',
  systemPrompt = '',
  conversationTurns = [],
  images = [],
  maxTokens = 8192,
  temperature = 0.65,
  thinkingProfile = {},
  responseFormat = null,
  tools = [],
  toolChoice = 'auto',
  webSearchRequested = false,
  stream = true
}) {
  const midLower = String(modelId || '').toLowerCase();
  const thinkEnabled = Boolean(thinkingProfile?.enabled);
  const lastUserIdx = (() => {
    for (let i = conversationTurns.length - 1; i >= 0; i--) {
      if (conversationTurns[i]?.role === 'user') return i;
    }
    return -1;
  })();

  // ── 1. ANTHROPIC MESSAGES DIALECT (/v1/messages) ─────────────────────
  if (dialect === 'anthropic') {
    const antMsgs = [];
    const pushAnt = (role, contentBlocks) => {
      const blocks = Array.isArray(contentBlocks) ? contentBlocks : [{ type: 'text', text: String(contentBlocks || '') }];
      if (blocks.length === 0) return;
      const last = antMsgs[antMsgs.length - 1];
      if (last && last.role === role) {
        last.content = [...(Array.isArray(last.content) ? last.content : [{ type: 'text', text: String(last.content) }]), ...blocks];
      } else {
        antMsgs.push({ role, content: blocks });
      }
    };

    for (let i = 0; i < conversationTurns.length; i++) {
      const t = conversationTurns[i];
      if (!t || t.role === 'system') continue;
      if (t.role === 'user') {
        const turnImgs = i === lastUserIdx ? (t.images || images) : t.images;
        pushAnt('user', buildUserContentAnthropic(t.content || '', turnImgs));
      } else if (t.role === 'assistant') {
        pushAnt('assistant', [{ type: 'text', text: String(t.content || '') }]);
      } else if (t.role === 'assistant_tool_calls') {
        const blocks = [];
        if (Array.isArray(t.thinkingBlocks) && t.thinkingBlocks.length > 0) {
          for (const tb of t.thinkingBlocks) {
            if (tb.thinking && tb.signature) {
              blocks.push({ type: 'thinking', thinking: tb.thinking, signature: tb.signature });
            }
          }
        }
        if (t.content) blocks.push({ type: 'text', text: String(t.content) });
        for (const tc of t.toolCalls || []) {
          let parsedInput = {};
          try { parsedInput = JSON.parse(tc.argumentsStr || '{}'); } catch {}
          blocks.push({ type: 'tool_use', id: tc.id, name: tc.name, input: parsedInput });
        }
        pushAnt('assistant', blocks);
      } else if (t.role === 'tool_result') {
        pushAnt('user', [{
          type: 'tool_result',
          tool_use_id: t.toolCallId,
          content: String(t.content || '')
        }]);
      }
    }

    let finalSystem = String(systemPrompt || '').trim();
    if (responseFormat?.type === 'json_object') {
      finalSystem = `${finalSystem}\n\nSTRICT OUTPUT RULE: Return ONLY valid raw JSON with zero markdown backticks or surrounding text.`.trim();
    }

    const isClaudeModel = /^claude-/i.test(midLower);
    const budget = Math.max(1024, Math.min(Number(thinkingProfile?.budgetTokens || 4096), 12000));
    const effMax = thinkEnabled && isClaudeModel
      ? Math.max(Number(maxTokens || 8192), budget + 2048)
      : Number(maxTokens || 8192);

    const payload = {
      model: modelId,
      ...(finalSystem ? { system: finalSystem } : {}),
      messages: antMsgs,
      max_tokens: effMax,
      stream: Boolean(stream)
    };

    if (thinkEnabled && isClaudeModel) {
      payload.thinking = { type: 'enabled', budget_tokens: budget };
      // Anthropic disallows non-1 temperature when extended thinking is active
    } else if (typeof temperature === 'number') {
      payload.temperature = temperature;
    }

    const mappedTools = toDialectTools('anthropic', tools);
    if (mappedTools.length > 0) {
      payload.tools = mappedTools;
      if (toolChoice && toolChoice !== 'auto') {
        payload.tool_choice = typeof toolChoice === 'string' ? { type: toolChoice } : toolChoice;
      }
    }
    return payload;
  }

  // ── 2. OPENAI RESPONSES DIALECT (/v1/responses) ──────────────────────
  if (dialect === 'openai_responses') {
    const inputItems = [];
    for (let i = 0; i < conversationTurns.length; i++) {
      const t = conversationTurns[i];
      if (!t || t.role === 'system') continue;
      if (t.role === 'user') {
        const turnImgs = i === lastUserIdx ? (t.images || images) : t.images;
        inputItems.push({ role: 'user', content: buildUserContentResponses(t.content || '', turnImgs) });
      } else if (t.role === 'assistant') {
        inputItems.push({ role: 'assistant', content: String(t.content || '') });
      } else if (t.role === 'assistant_tool_calls') {
        if (t.content) inputItems.push({ role: 'assistant', content: String(t.content) });
        for (const tc of t.toolCalls || []) {
          inputItems.push({
            type: 'function_call',
            call_id: tc.id,
            name: tc.name,
            arguments: tc.argumentsStr || '{}'
          });
        }
      } else if (t.role === 'tool_result') {
        inputItems.push({
          type: 'function_call_output',
          call_id: t.toolCallId,
          output: String(t.content || '')
        });
      }
    }

    const payload = {
      model: modelId,
      ...(systemPrompt ? { instructions: systemPrompt } : {}),
      input: inputItems,
      max_output_tokens: Number(maxTokens || 8192),
      stream: Boolean(stream)
    };

    if (thinkEnabled) {
      payload.reasoning = { effort: thinkingProfile?.reasoningEffort || 'high' };
    } else if (typeof temperature === 'number') {
      payload.temperature = temperature;
    }

    if (responseFormat?.type === 'json_object') {
      payload.text = { format: { type: 'json_object' } };
    }

    const mappedTools = toDialectTools('openai_responses', tools);
    if (mappedTools.length > 0) {
      payload.tools = mappedTools;
      payload.tool_choice = toolChoice || 'auto';
    }
    return payload;
  }

  // ── 3. OPENAI CHAT COMPLETIONS DIALECT (/v1/chat/completions) ────────
  const oaiMsgs = [];
  if (systemPrompt) {
    oaiMsgs.push({ role: 'system', content: systemPrompt });
  }
  for (let i = 0; i < conversationTurns.length; i++) {
    const t = conversationTurns[i];
    if (!t || t.role === 'system') continue;
    if (t.role === 'user') {
      const turnImgs = i === lastUserIdx ? (t.images || images) : t.images;
      oaiMsgs.push({ role: 'user', content: buildUserContentOpenAI(t.content || '', turnImgs) });
    } else if (t.role === 'assistant') {
      oaiMsgs.push({ role: 'assistant', content: String(t.content || '') });
    } else if (t.role === 'assistant_tool_calls') {
      oaiMsgs.push({
        role: 'assistant',
        content: t.content || null,
        tool_calls: (t.toolCalls || []).map(tc => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: tc.argumentsStr || '{}' }
        }))
      });
    } else if (t.role === 'tool_result') {
      oaiMsgs.push({
        role: 'tool',
        tool_call_id: t.toolCallId,
        name: t.name,
        content: String(t.content || '')
      });
    }
  }

  const payload = {
    model: modelId,
    messages: oaiMsgs,
    max_tokens: Number(maxTokens || 8192),
    temperature: Number(typeof temperature === 'number' ? temperature : 0.65),
    stream: Boolean(stream)
  };

  if (responseFormat && typeof responseFormat === 'object') {
    payload.response_format = responseFormat;
  }

  const isXkiro = String(providerId || '').toLowerCase() === 'xkiro';
  if (isXkiro && webSearchRequested) {
    payload.web_search = true;
  }

  if (thinkEnabled) {
    const isOaiReasoning = /^(gpt-|o1|o3|o4|grok-)/i.test(midLower);
    const isDeepSeek = /deepseek|glm|qwen|kimi/i.test(midLower);
    if (isXkiro) {
      payload.reasoning = true;
      payload.reasoning_effort = thinkingProfile?.reasoningEffort || 'high';
    } else if (isOaiReasoning) {
      payload.reasoning_effort = thinkingProfile?.reasoningEffort || 'high';
    } else if (/^claude-/i.test(midLower)) {
      payload.reasoning_effort = thinkingProfile?.reasoningEffort || 'high';
    } else if (isDeepSeek) {
      payload.reasoning_effort = thinkingProfile?.reasoningEffort || 'high';
      payload.enable_thinking = true;
    }
  }

  const mappedTools = toDialectTools('openai', tools);
  if (mappedTools.length > 0) {
    payload.tools = mappedTools;
    payload.tool_choice = toolChoice || 'auto';
  }

  return payload;
}

export function stripSseKeepaliveLines(rawText = '') {
  return String(rawText || '').replace(/^\s*:[^\r\n]*(\r?\n|$)/gm, '').trim();
}

export function parseSyncUpstreamResponse(dialect = 'openai', rawText = '') {
  const cleanJsonStr = stripSseKeepaliveLines(rawText);
  let json = {};
  try {
    json = JSON.parse(cleanJsonStr || '{}');
  } catch {
    return { ok: false, error: 'Invalid JSON response from upstream gateway' };
  }

  if (json?.error?.message || json?.error?.code === 'empty_answer') {
    return {
      ok: false,
      error: String(json?.error?.message || json?.error?.code || 'Upstream returned error payload')
    };
  }

  // ── Anthropic Messages Sync Response ──
  if (dialect === 'anthropic' || json?.type === 'message') {
    const blocks = Array.isArray(json.content) ? json.content : [];
    const textParts = [];
    const thinkingParts = [];
    const thinkingBlocks = [];
    const toolCalls = [];

    for (const blk of blocks) {
      if (!blk) continue;
      if (blk.type === 'text' && blk.text) textParts.push(blk.text);
      if (blk.type === 'thinking' && blk.thinking) {
        thinkingParts.push(blk.thinking);
        thinkingBlocks.push({ thinking: blk.thinking, signature: blk.signature || '' });
      }
      if (blk.type === 'tool_use') {
        toolCalls.push({
          id: blk.id || `toolu_${Math.random().toString(36).slice(2, 10)}`,
          name: blk.name || '',
          argumentsStr: typeof blk.input === 'string' ? blk.input : JSON.stringify(blk.input || {})
        });
      }
    }

    const content = textParts.join('').trim();
    const reasoningContent = thinkingParts.join('\n').trim() || null;
    if (!content && !reasoningContent && toolCalls.length === 0) {
      return { ok: false, error: 'Empty completion returned by Anthropic endpoint' };
    }
    return { ok: true, content, reasoningContent, thinkingBlocks, toolCalls, webSearch: null, usage: json.usage || null };
  }

  // ── OpenAI Responses Sync Response ──
  if (dialect === 'openai_responses' || json?.object === 'response' || Array.isArray(json?.output)) {
    if (json.status === 'failed' || json.error) {
      return { ok: false, error: json.error?.message || 'Responses API execution failed' };
    }
    const outputItems = Array.isArray(json.output) ? json.output : [];
    const textParts = [];
    const reasoningParts = [];
    const toolCalls = [];

    for (const item of outputItems) {
      if (!item) continue;
      if (item.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if ((c.type === 'output_text' || c.type === 'text') && c.text) textParts.push(c.text);
        }
      } else if (item.type === 'reasoning') {
        if (Array.isArray(item.summary)) {
          for (const s of item.summary) {
            if (s?.text) reasoningParts.push(s.text);
          }
        }
      } else if (item.type === 'function_call') {
        toolCalls.push({
          id: item.call_id || item.id || `call_${Math.random().toString(36).slice(2, 10)}`,
          name: item.name || '',
          argumentsStr: typeof item.arguments === 'string' ? item.arguments : JSON.stringify(item.arguments || {})
        });
      }
    }

    if (textParts.length === 0 && typeof json.output_text === 'string' && json.output_text) {
      textParts.push(json.output_text);
    }

    const content = textParts.join('').trim();
    const reasoningContent = reasoningParts.join('\n').trim() || null;
    if (!content && !reasoningContent && toolCalls.length === 0) {
      return { ok: false, error: 'Empty output returned by Responses API' };
    }
    return { ok: true, content, reasoningContent, thinkingBlocks: [], toolCalls, webSearch: null, usage: json.usage || null };
  }

  // ── OpenAI Chat Completions Sync Response ──
  const msg = json.choices?.[0]?.message || {};
  const content = String(msg.content || '').trim();
  const reasoningContent = String(msg.reasoning_content || msg.reasoning || '').trim() || null;
  const rawCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
  const toolCalls = rawCalls.map((tc, i) => ({
    id: tc.id || `call_${i}_${Math.random().toString(36).slice(2, 8)}`,
    name: tc.function?.name || tc.name || '',
    argumentsStr: typeof tc.function?.arguments === 'string'
      ? tc.function.arguments
      : JSON.stringify(tc.function?.arguments || {})
  })).filter(tc => tc.name);

  if (!content && !reasoningContent && toolCalls.length === 0) {
    return { ok: false, error: 'Empty completion returned' };
  }
  return {
    ok: true,
    content,
    reasoningContent,
    thinkingBlocks: [],
    toolCalls,
    webSearch: msg.web_search || json.web_search || null,
    usage: json.usage || null
  };
}

export function createUpstreamStreamParser(dialect = 'openai') {
  let content = '';
  let reasoningContent = '';
  let webSearch = null;
  let insideThinkTag = false;
  const openAiToolMap = new Map();
  const antBlockMap = new Map();
  const rspFuncMap = new Map();

  const finalizeToolCalls = () => {
    if (dialect === 'anthropic') {
      const list = [];
      for (const blk of antBlockMap.values()) {
        if (blk.type === 'tool_use' && blk.name) {
          list.push({
            id: blk.id || `toolu_${Math.random().toString(36).slice(2, 8)}`,
            name: blk.name,
            argumentsStr: blk.partialJson || JSON.stringify(blk.input || {})
          });
        }
      }
      return list;
    }
    if (dialect === 'openai_responses') {
      const list = [];
      for (const fn of rspFuncMap.values()) {
        if (fn.name) {
          list.push({
            id: fn.call_id || fn.id || `call_${Math.random().toString(36).slice(2, 8)}`,
            name: fn.name,
            argumentsStr: fn.argumentsStr || '{}'
          });
        }
      }
      return list;
    }
    return Array.from(openAiToolMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, tc]) => ({
        id: tc.id || `call_${Math.random().toString(36).slice(2, 8)}`,
        name: tc.name || '',
        argumentsStr: tc.argumentsStr || '{}'
      }))
      .filter(tc => tc.name);
  };

  const getThinkingBlocks = () => {
    const out = [];
    for (const blk of antBlockMap.values()) {
      if (blk.type === 'thinking' && blk.thinking) {
        out.push({ thinking: blk.thinking, signature: blk.signature || '' });
      }
    }
    return out;
  };

  return {
    feedLine(rawLine) {
      const trimmed = String(rawLine || '').trim();
      if (!trimmed || trimmed.startsWith(':') || trimmed.startsWith('event:')) {
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false };
      }
      if (trimmed === 'data: [DONE]') {
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: true };
      }
      if (!trimmed.startsWith('data:')) {
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false };
      }

      const jsonStr = trimmed.replace(/^data:\s*/, '').trim();
      if (!jsonStr || jsonStr === '[DONE]') {
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: jsonStr === '[DONE]' };
      }

      let j = null;
      try { j = JSON.parse(jsonStr); } catch { return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false }; }

      if (j?.error?.message) {
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: String(j.error.message), done: false };
      }

      // ── 1. Anthropic Messages SSE ──
      if (dialect === 'anthropic') {
        if (j.type === 'content_block_start' && typeof j.index === 'number') {
          const cb = j.content_block || {};
          antBlockMap.set(j.index, {
            type: cb.type || 'text',
            id: cb.id || '',
            name: cb.name || '',
            input: cb.input || null,
            partialJson: '',
            thinking: cb.thinking || '',
            signature: cb.signature || ''
          });
          return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false };
        }
        if (j.type === 'content_block_delta' && typeof j.index === 'number') {
          const blk = antBlockMap.get(j.index) || { type: 'text', partialJson: '', thinking: '', signature: '' };
          const d = j.delta || {};
          if (d.type === 'text_delta' && d.text) {
            content += d.text;
            return { textDelta: d.text, reasoningDelta: '', webSearch: null, error: null, done: false };
          }
          if (d.type === 'thinking_delta' && d.thinking) {
            blk.thinking += d.thinking;
            antBlockMap.set(j.index, blk);
            reasoningContent += d.thinking;
            return { textDelta: '', reasoningDelta: d.thinking, webSearch: null, error: null, done: false };
          }
          if (d.type === 'signature_delta' && d.signature) {
            blk.signature += d.signature;
            antBlockMap.set(j.index, blk);
          }
          if (d.type === 'input_json_delta' && d.partial_json) {
            blk.partialJson += d.partial_json;
            antBlockMap.set(j.index, blk);
          }
          return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false };
        }
        if (j.type === 'message_stop') {
          return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: true };
        }
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false };
      }

      // ── 2. OpenAI Responses SSE ──
      if (dialect === 'openai_responses') {
        if (j.type === 'response.output_text.delta' && typeof j.delta === 'string') {
          content += j.delta;
          return { textDelta: j.delta, reasoningDelta: '', webSearch: null, error: null, done: false };
        }
        if ((j.type === 'response.reasoning_summary_text.delta' || j.type === 'response.reasoning_text.delta') && typeof j.delta === 'string') {
          reasoningContent += j.delta;
          return { textDelta: '', reasoningDelta: j.delta, webSearch: null, error: null, done: false };
        }
        if (j.type === 'response.output_item.added' && j.item?.type === 'function_call') {
          const key = j.item.id || String(j.output_index ?? rspFuncMap.size);
          rspFuncMap.set(key, {
            id: j.item.id || '',
            call_id: j.item.call_id || j.item.id || '',
            name: j.item.name || '',
            argumentsStr: typeof j.item.arguments === 'string' ? j.item.arguments : ''
          });
        }
        if (j.type === 'response.function_call_arguments.delta' && typeof j.delta === 'string') {
          const key = j.item_id || String(j.output_index ?? '');
          const cur = rspFuncMap.get(key);
          if (cur) cur.argumentsStr += j.delta;
        }
        if (j.type === 'response.function_call_arguments.done' && typeof j.arguments === 'string') {
          const key = j.item_id || String(j.output_index ?? '');
          const cur = rspFuncMap.get(key);
          if (cur) cur.argumentsStr = j.arguments;
        }
        if (j.type === 'response.output_item.done' && j.item?.type === 'function_call') {
          const key = j.item.id || String(j.output_index ?? '');
          rspFuncMap.set(key, {
            id: j.item.id || '',
            call_id: j.item.call_id || j.item.id || '',
            name: j.item.name || '',
            argumentsStr: typeof j.item.arguments === 'string' ? j.item.arguments : JSON.stringify(j.item.arguments || {})
          });
        }
        if (j.type === 'response.failed') {
          return { textDelta: '', reasoningDelta: '', webSearch: null, error: j.response?.error?.message || 'Responses stream failed', done: false };
        }
        if (j.type === 'response.completed') {
          return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: true };
        }
        return { textDelta: '', reasoningDelta: '', webSearch: null, error: null, done: false };
      }

      // ── 3. OpenAI Chat Completions SSE ──
      if (j.web_search) webSearch = j.web_search;
      const choice = j.choices?.[0] || {};
      const delta = choice.delta || {};

      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls) {
          const idx = typeof tc.index === 'number' ? tc.index : 0;
          const prev = openAiToolMap.get(idx) || { id: '', name: '', argumentsStr: '' };
          if (tc.id) prev.id = tc.id;
          if (tc.function?.name) prev.name += tc.function.name;
          if (typeof tc.function?.arguments === 'string') prev.argumentsStr += tc.function.arguments;
          openAiToolMap.set(idx, prev);
        }
      }

      let cDelta = delta.content || '';
      let rDelta = delta.reasoning_content || delta.reasoning || '';

      if (cDelta && (cDelta.includes('<think>') || cDelta.includes('</think>') || insideThinkTag)) {
        let remaining = cDelta;
        let cleanC = '';
        while (remaining.length > 0) {
          if (insideThinkTag) {
            const closeIdx = remaining.indexOf('</think>');
            if (closeIdx === -1) {
              rDelta += remaining;
              remaining = '';
            } else {
              rDelta += remaining.slice(0, closeIdx);
              insideThinkTag = false;
              remaining = remaining.slice(closeIdx + 8);
            }
          } else {
            const openIdx = remaining.indexOf('<think>');
            if (openIdx === -1) {
              cleanC += remaining;
              remaining = '';
            } else {
              cleanC += remaining.slice(0, openIdx);
              insideThinkTag = true;
              remaining = remaining.slice(openIdx + 7);
            }
          }
        }
        cDelta = cleanC;
      }

      if (cDelta) content += cDelta;
      if (rDelta) reasoningContent += rDelta;

      return {
        textDelta: cDelta,
        reasoningDelta: rDelta,
        webSearch: j.web_search || null,
        error: null,
        done: Boolean(choice.finish_reason && choice.finish_reason !== 'tool_calls')
      };
    },
    getAccumulated() {
      return {
        content,
        reasoningContent,
        webSearch,
        toolCalls: finalizeToolCalls(),
        thinkingBlocks: getThinkingBlocks()
      };
    }
  };
}
