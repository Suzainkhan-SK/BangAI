// Netlify Function: chat
// Path: /.netlify/functions/chat
// Dedicated Separation:
// - /video: Pure n8n Autonomous Workflow Pipeline (Topic Analyzer -> Strategy Engine -> Approval -> 5 Scenes -> Rendering)
// - /chat: Bang AI Conversational AI Assistant (Powered by xKiro Qwen3.8 Max with Live Web Search)
// - /refine: Bang AI Script Doctor Refinement

import crypto from 'crypto';
import { getDb } from './db.js';
import { verifyToken, getFreshGoogleToken } from './google-oauth.js';
import { getN8nConfig } from './n8n-config.js';
import {
  authorizeChatTurn,
  authorizeDirectorGeneration,
  authorizeDirectorRevision,
  reconcileGenerationRefund,
  findUserByIdentity,
  assertUserActive
} from './lib/billing-engine.js';
import {
  loadChatConfiguration,
  buildPublicModelsCatalog,
  buildPublicThinkingConfig,
  buildExecutionCandidates,
  buildEffectiveSystemPrompt,
  classifyAutoPrompt,
  executeChatTurnSync,
  loadUserChatMemory,
  recordTurnToUserMemoryAndHistory,
  redactVendorLeaks,
  recordChatLog
} from './lib/chat-orchestrator.js';
import {
  filterEnabledToolDefs,
  executeServerTool
} from './lib/chat-tools.js';

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'https://cmpunktg36.app.n8n.cloud/webhook/viral-shorts-ai';
const CHAT_JWT_SECRET = process.env.JWT_SECRET || 'bang-ai-jwt-production-secret-9a8b7c6d5e4f3a2b1c0';

function verifyEdgeBridgeToken(headers = {}, bearerToken = '') {
  const sigHeader = String(headers['x-bangai-edge-bridge'] || headers['X-Bangai-Edge-Bridge'] || '').trim();
  if (!sigHeader || !sigHeader.includes('.')) return false;
  const [tsStr, sig] = sigHeader.split('.');
  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 120000) return false;
  const payloadStr = `${ts}:${bearerToken.slice(-24)}`;
  const expected = crypto.createHmac('sha256', CHAT_JWT_SECRET).update(payloadStr).digest('hex');
  return sig === expected;
}

// Curated Top Verified Models for Bang AI Catalog (Synced with Admin Chat Manager + api-v1)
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

// Smart Router: Intelligently select best model based on prompt complexity, vision, code, or speed
export function autoRouteModel({ message, images = [], webSearch = false, reasoning = false }) {
  const picked = classifyAutoPrompt({ message, images, webSearch, reasoning });
  const cfg = BANG_AI_MODELS[picked.key] || BANG_AI_MODELS['bang-ai-ultra'];
  return {
    key: picked.key,
    id: cfg.id,
    name: cfg.name,
    reason: picked.reason,
    maxTokens: cfg.maxTokens || 3500
  };
}

async function callBangAI(systemPrompt, conversationHistory, options = {}) {
  const res = await executeChatTurnSync(null, {
    requestedModelKey: options.model || 'bang-ai-flash',
    overrideSystemPrompt: systemPrompt,
    messages: conversationHistory,
    maxTokens: options.maxTokens || 3500,
    temperature: options.temperature ?? 0.65,
    responseFormat: options.jsonMode ? { type: 'json_object' } : null,
    enableTools: Boolean(options.enableTools),
    totalBudgetMs: 9200,
    fastModeOnly: true,
    source: 'internal_helper'
  });
  return { content: res.content, reasoningContent: res.reasoningContent, routing: res.routing };
}



export const handler = async (event, context) => {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
      },
      body: ''
    };
  }

  const action = event.queryStringParameters?.action || '';

  // ─── Public Sanitized Bang AI Models Catalog ─────────────────────
  if (action === 'models' && event.httpMethod === 'GET') {
    try {
      const db = await getDb().catch(() => null);
      const config = await loadChatConfiguration(db);
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=15' },
        body: JSON.stringify({
          success: true,
          models: buildPublicModelsCatalog(config),
          thinkingConfig: buildPublicThinkingConfig(config),
          memoryEnabled: config?.routingSettings?.memoryEnabled !== false
        })
      };
    } catch (err) {
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ success: true, models: [] })
      };
    }
  }

  // ─── Per-User Persistent Chat Memory API ─────────────────────────
  if (action === 'memories') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);
    if (!user) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Unauthorized. Please sign in.' })
      };
    }
    const resolvedUserId = user.userId || user.id || '';
    const resolvedEmail = (user.email || '').toLowerCase();
    const memFilter = resolvedUserId ? { userId: resolvedUserId } : { userEmail: resolvedEmail };

    try {
      const db = await getDb();
      if (event.httpMethod === 'GET') {
        const memDoc = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail });
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, memory: memDoc })
        };
      }
      if (event.httpMethod === 'POST') {
        const body = JSON.parse(event.body || '{}');
        const current = await loadUserChatMemory(db, { userId: resolvedUserId, userEmail: resolvedEmail }) || {};
        let nextFacts = Array.isArray(current.facts) ? [...current.facts] : [];

        if (body.factId && body.text && String(body.text).trim()) {
          const cleanUpdated = String(body.text).trim().slice(0, 240);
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
        } else if (body.text && String(body.text).trim()) {
          const cleanNew = String(body.text).trim().slice(0, 240);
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
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, memory: updated })
        };
      }
      if (event.httpMethod === 'DELETE') {
        const factId = event.queryStringParameters?.id || '';
        const recapId = event.queryStringParameters?.recapId || '';
        const clearAll = event.queryStringParameters?.clear === 'all';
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
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, memory: updated })
        };
      }
    } catch (memErr) {
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: memErr.message })
      };
    }
  }

  // ─── Multi-Tenant Unified Chat Sessions Endpoint (MongoDB Atlas) ─────────
  if (action === 'sessions' || action === 'delete-session') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);

    if (!user) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Unauthorized. Please sign in.' })
      };
    }

    const resolvedUserId = user.userId || user.id || '';
    const resolvedEmail = (user.email || '').toLowerCase();

    try {
      const db = await getDb();
      if (!db) {
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessions: [] })
        };
      }

      if (typeof db.collection === 'function') {
        const userDoc = await findUserByIdentity(db, { userId: resolvedUserId, email: resolvedEmail });
        if (userDoc) {
          const activeCheck = assertUserActive(userDoc);
          if (!activeCheck.ok) {
            return {
              statusCode: 403,
              headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
              body: JSON.stringify({ error: activeCheck.message })
            };
          }
        }
      }

      // GET: Retrieve user's unified chat sessions (chat_sessions + synced dashboard CHAT threads)
      if (event.httpMethod === 'GET' && action === 'sessions') {
        const queryOr = [];
        if (resolvedUserId) queryOr.push({ userId: resolvedUserId });
        if (resolvedEmail) {
          queryOr.push({ userEmail: resolvedEmail });
          queryOr.push({ email: resolvedEmail });
        }

        const [rawSessions, dashboardChatThreads] = await Promise.all([
          db.collection('chat_sessions')
            .find(queryOr.length > 0 ? { $or: queryOr } : { userId: resolvedUserId })
            .sort({ updatedAt: -1 })
            .limit(100)
            .toArray(),
          db.collection('threads')
            .find({
              $and: [
                queryOr.length > 0 ? { $or: queryOr } : { userId: resolvedUserId },
                { $or: [{ mode: 'CHAT' }, { status: 'CHAT' }] }
              ]
            })
            .sort({ updatedAt: -1 })
            .limit(80)
            .toArray()
        ]);

        const mergedMap = new Map();
        for (const s of rawSessions) {
          if (!s?.id) continue;
          mergedMap.set(s.id, {
            ...s,
            updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : new Date(s.updatedAt || Date.now()).getTime(),
            createdAt: typeof s.createdAt === 'number' ? s.createdAt : new Date(s.createdAt || Date.now()).getTime()
          });
        }

        for (const t of dashboardChatThreads) {
          const tid = t.threadId || t.id;
          if (!tid || mergedMap.has(tid)) continue;
          const msgs = (Array.isArray(t.messages) ? t.messages : []).map((m, idx) => ({
            id: m.id || `migr-${tid}-${idx}`,
            role: m.role === 'user' ? 'user' : 'assistant',
            content: typeof m.content === 'string' ? m.content : String(m.content || ''),
            reasoningContent: m.reasoningContent || '',
            routing: m.routing || null,
            followups: m.followups || [],
            modelKey: m.modelKey || t.modelKey || 'bang-ai-auto',
            timestamp: m.timestamp ? new Date(m.timestamp).getTime() : Date.now()
          }));
          mergedMap.set(tid, {
            id: tid,
            sessionId: tid,
            threadId: tid,
            source: t.source || 'dashboard',
            title: t.title || t.name || t.rawUserInput || 'Dashboard Chat',
            model: t.modelKey || 'bang-ai-auto',
            pinned: Boolean(t.pinned),
            pinnedAt: t.pinnedAt || null,
            messages: msgs,
            createdAt: new Date(t.createdAt || Date.now()).getTime(),
            updatedAt: new Date(t.updatedAt || Date.now()).getTime()
          });
        }

        const sessions = Array.from(mergedMap.values()).sort((a, b) => {
          const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
          if (pinDiff !== 0) return pinDiff;
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        });

        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, sessions })
        };
      }

      // POST: Upsert user's chat sessions (and mirror to dashboard threads when messages exist)
      if (event.httpMethod === 'POST' && action === 'sessions') {
        const body = JSON.parse(event.body || '{}');
        const sessionList = Array.isArray(body.sessions) ? body.sessions : (body.session ? [body.session] : []);

        for (const s of sessionList) {
          if (!s || !s.id) continue;
          const updMs = typeof s.updatedAt === 'number' ? s.updatedAt : new Date(s.updatedAt || Date.now()).getTime();
          const crtMs = typeof s.createdAt === 'number' ? s.createdAt : new Date(s.createdAt || Date.now()).getTime();

          await db.collection('chat_sessions').updateOne(
            { id: s.id, $or: [{ userId: resolvedUserId }, { userEmail: resolvedEmail }] },
            {
              $set: {
                id: s.id,
                sessionId: s.id,
                threadId: s.id,
                userId: resolvedUserId,
                userEmail: resolvedEmail,
                title: s.title || 'New Chat',
                model: s.model || 'bang-ai-auto',
                source: s.source || 'chat',
                pinned: Boolean(s.pinned),
                pinnedAt: s.pinnedAt || null,
                messages: s.messages || [],
                updatedAt: updMs,
                updatedAtIso: new Date(updMs).toISOString()
              },
              $setOnInsert: {
                createdAt: crtMs,
                createdAtIso: new Date(crtMs).toISOString()
              }
            },
            { upsert: true }
          );

          await db.collection('threads').updateOne(
            { threadId: s.id, mode: 'CHAT' },
            {
              $set: {
                title: s.title || 'New Chat',
                name: s.title || 'New Chat',
                pinned: Boolean(s.pinned),
                pinnedAt: s.pinnedAt || null
              }
            }
          ).catch(() => { });
        }

        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, count: sessionList.length })
        };
      }

      // DELETE: Delete a user's chat session from both chat_sessions and threads
      if (event.httpMethod === 'DELETE' || action === 'delete-session') {
        const sessionId = event.queryStringParameters?.id || event.queryStringParameters?.sessionId;
        if (!sessionId) {
          return {
            statusCode: 400,
            headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Missing session ID to delete' })
          };
        }

        const ownerOr = [
          ...(resolvedUserId ? [{ userId: resolvedUserId }] : []),
          ...(resolvedEmail ? [{ userEmail: resolvedEmail }, { email: resolvedEmail }] : [])
        ];

        await Promise.all([
          db.collection('chat_sessions').deleteOne({ id: sessionId, $or: ownerOr }),
          db.collection('threads').deleteOne({ threadId: sessionId, mode: 'CHAT', $or: ownerOr })
        ]);
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, deletedId: sessionId })
        };
      }
    } catch (sessionErr) {
      console.error('[chat.js] Chat sessions error:', sessionErr);
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: sessionErr.message })
      };
    }
  }

  // ─── Edge Chat Authorization, Config & Memory Bootstrap (/api/chat) ──────
  if (action === 'authorize-chat' && event.httpMethod === 'POST') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);

    if (!user) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, error: 'UNAUTHORIZED', message: 'Please sign in to use Bang AI Chat.' })
      };
    }

    try {
      const payload = JSON.parse(event.body || '{}');
      const db = await getDb();
      const uid = user.userId || user.id || '';
      const emailLower = (user.email || '').toLowerCase();

      const authz = await authorizeChatTurn(db, {
        userId: uid,
        email: emailLower,
        modelKey: payload.modelKey || 'bang-ai-auto',
        fiesta: Boolean(payload.fiesta),
        fiestaModelsCount: Number(payload.fiestaModelsCount || 1),
        autoRouted: Boolean(payload.autoRouted),
        turnId: payload.turnId || null,
        source: payload.source || 'edge_chat'
      });

      if (!authz.ok) {
        return {
          statusCode: authz.statusCode || 403,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify(authz)
        };
      }

      const isEdgeBridge = verifyEdgeBridgeToken(event.headers, userToken);
      let runtimePlan = null;

      if (isEdgeBridge) {
        const [config, memDoc] = await Promise.all([
          loadChatConfiguration(db),
          loadUserChatMemory(db, { userId: uid, userEmail: emailLower })
        ]);
        const { routingMeta, modelConfig, thinkingProfile, candidates } = buildExecutionCandidates(config, {
          requestedModelKey: payload.modelKey || 'bang-ai-auto',
          message: payload.message || '',
          images: payload.images || [],
          webSearch: Boolean(payload.webSearch),
          reasoning: Boolean(payload.reasoning),
          thinkingLevel: payload.thinkingLevel || null
        });
        const baseSystemPrompt = buildEffectiveSystemPrompt(config, memDoc, { includeFollowups: true });
        const systemPrompt = payload.webSearch
          ? `${baseSystemPrompt}\n\nLIVE WEB SEARCH ACTIVE: Call web_search tool for recent facts, versions, or real-world events and cite verified URLs.`
          : baseSystemPrompt;
        const rs = config.routingSettings || {};
        const enableToolsFlag = rs.enableToolCalling !== false;
        runtimePlan = {
          routingMeta,
          systemPrompt,
          thinkingLevel: thinkingProfile.level,
          reasoningEffort: thinkingProfile.reasoningEffort,
          thinkingBudgetTokens: thinkingProfile.budgetTokens,
          maxTokens: Math.min(Number(thinkingProfile?.maxTokens || modelConfig?.maxTokens || rs.maxTokens || 4096), 32000),
          temperature: thinkingProfile?.temperature ?? modelConfig?.temperature ?? rs.temperature ?? (payload.reasoning ? 0.35 : 0.7),
          enableToolCalling: enableToolsFlag,
          maxToolSteps: Math.max(1, Math.min(3, Number(rs.maxToolSteps || 3))),
          toolDefs: enableToolsFlag ? filterEnabledToolDefs(rs.enabledTools) : [],
          redactVendorBrands: rs.redactVendorBrands !== false,
          memoryFactsCount: Array.isArray(memDoc?.facts) ? memDoc.facts.length : 0,
          candidates
        };
      }

      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...authz,
          userId: uid,
          userEmail: emailLower,
          ...(runtimePlan ? { runtimePlan } : {})
        })
      };
    } catch (err) {
      console.error('[chat.js] authorize-chat error:', err);
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, error: err.message })
      };
    }
  }

  // ─── Edge Turn Persistence, Logging & Memory Extraction Bridge ────
  if (action === 'commit-turn' && event.httpMethod === 'POST') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);
    if (!user) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, error: 'UNAUTHORIZED' })
      };
    }

    try {
      const payload = JSON.parse(event.body || '{}');
      const db = await getDb();
      const uid = user.userId || user.id || '';
      const emailLower = (user.email || '').toLowerCase();
      const logMeta = payload.logMeta || {};

      // Record live admin telemetry log (both success/failover and errors)
      await recordChatLog(db, {
        userId: uid,
        userEmail: emailLower,
        userName: user.name || emailLower.split('@')[0] || 'User',
        source: payload.source || 'chat',
        sessionId: payload.sessionId || payload.threadId || '',
        requestedTier: payload.routing?.requestedKey || payload.modelKey || 'bang-ai-auto',
        tierName: payload.routing?.name || payload.modelKey || 'Bang AI 5.0',
        thinkingLevel: payload.routing?.thinkingLevel || payload.thinkingLevel || '',
        dialect: logMeta.dialect || payload.routing?.dialect || '',
        toolsUsed: Array.isArray(payload.toolsUsed)
          ? payload.toolsUsed.map(t => (typeof t === 'string' ? t : t?.name)).filter(Boolean)
          : (Array.isArray(logMeta.toolsUsed) ? logMeta.toolsUsed : []),
        providerId: logMeta.providerId || 'edge',
        providerName: logMeta.providerName || logMeta.providerId || 'Edge Gateway',
        upstreamModelId: logMeta.upstreamModelId || 'auto',
        keyLabel: logMeta.keyLabel || '',
        status: payload.isErrorOnly
          ? 'error'
          : (payload.routing?.fallbackUsed ? 'failover' : 'success'),
        fallbackUsed: Boolean(payload.routing?.fallbackUsed),
        attempts: Number(payload.routing?.attempts || logMeta.attempts || 1),
        latencyMs: Number(payload.routing?.latencyMs || logMeta.latencyMs || 0),
        errorMessage: logMeta.errorMessage || '',
        promptPreview: payload.userMessage || '',
        responseChars: String(payload.assistantMessage || '').length
      });

      if (payload.isErrorOnly) {
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ ok: true, loggedError: true })
        };
      }

      const res = await recordTurnToUserMemoryAndHistory(db, {
        userId: uid,
        userEmail: emailLower,
        sessionId: payload.sessionId || payload.threadId,
        threadId: payload.threadId || payload.sessionId,
        source: payload.source || 'chat',
        modelKey: payload.modelKey || 'bang-ai-auto',
        userMessage: payload.userMessage || '',
        assistantMessage: payload.assistantMessage || '',
        reasoningContent: payload.reasoningContent || null,
        webSearch: payload.webSearch || null,
        routing: payload.routing || null,
        images: payload.images || [],
        followups: payload.followups || [],
        title: payload.title || ''
      });
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify(res)
      };
    } catch (err) {
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, error: err.message })
      };
    }
  }

  // ─── Edge Bridge Tool Runner (MongoDB studio context & server tools) ────
  if (action === 'run-tool' && event.httpMethod === 'POST') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);
    if (!user || !verifyEdgeBridgeToken(event.headers, userToken)) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, error: 'UNAUTHORIZED_BRIDGE' })
      };
    }
    try {
      const payload = JSON.parse(event.body || '{}');
      const db = await getDb();
      const uid = user.userId || user.id || '';
      const emailLower = (user.email || '').toLowerCase();
      const result = await executeServerTool({
        db,
        userId: uid,
        userEmail: emailLower,
        name: payload.name,
        args: payload.args || {}
      });
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify(result)
      };
    } catch (err) {
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, data: { error: err.message } })
      };
    }
  }

  // ─── Global User Recent Activities & Pinning Sync (/api/chat) ──────
  if (action === 'pin-session' && event.httpMethod === 'POST') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);
    if (!user) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }
    try {
      const payload = JSON.parse(event.body || '{}');
      const targetId = payload.id || payload.sessionId || payload.threadId;
      if (!targetId) {
        return { statusCode: 400, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'id required' }) };
      }
      const db = await getDb();
      const uid = user.userId || user.id || '';
      const emailLower = (user.email || '').toLowerCase();
      const ownerOr = [
        ...(uid ? [{ userId: uid }] : []),
        ...(emailLower ? [{ userEmail: emailLower }, { email: emailLower }] : [])
      ];
      const nextPinned = Boolean(payload.pinned);
      const pinnedAt = nextPinned ? Date.now() : null;
      await Promise.all([
        db.collection('chat_sessions').updateOne({ id: targetId, $or: ownerOr }, { $set: { pinned: nextPinned, pinnedAt } }),
        db.collection('threads').updateOne({ threadId: targetId, $or: ownerOr }, { $set: { pinned: nextPinned, pinnedAt } })
      ]);
      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ success: true, id: targetId, pinned: nextPinned, pinnedAt })
      };
    } catch (err) {
      return { statusCode: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: err.message }) };
    }
  }

  if (action === 'log-activity' && event.httpMethod === 'POST') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);
    if (!user) {
      return { statusCode: 401, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'Unauthorized' }) };
    }
    try {
      const payload = JSON.parse(event.body || '{}');
      const db = await getDb();
      const doc = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: user.userId || user.id || '',
        userEmail: (user.email || '').toLowerCase(),
        category: String(payload.category || 'export'),
        title: String(payload.title || 'Workspace Activity').slice(0, 120),
        subtitle: String(payload.subtitle || '').slice(0, 160),
        status: String(payload.status || 'COMPLETED'),
        route: String(payload.route || 'chat'),
        timestamp: Date.now(),
        createdAt: new Date().toISOString()
      };
      await db.collection('user_activities').insertOne(doc);
      return { statusCode: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ success: true, activity: doc }) };
    } catch (err) {
      return { statusCode: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: err.message }) };
    }
  }

  if (action === 'activities' && event.httpMethod === 'GET') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || event.queryStringParameters?.token;
    const user = verifyToken(userToken);
    if (!user) {
      return { statusCode: 401, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Unauthorized', activities: [] }) };
    }
    try {
      const db = await getDb();
      const uid = user.userId || user.id || '';
      const emailLower = (user.email || '').toLowerCase();
      const ownerOr = [
        ...(uid ? [{ userId: uid }] : []),
        ...(emailLower ? [{ userEmail: emailLower }, { email: emailLower }] : [])
      ];
      const ownerQuery = ownerOr.length > 0 ? { $or: ownerOr } : { userId: uid };
      const limit = Math.min(80, Math.max(15, Number(event.queryStringParameters?.limit || 40)));

      const [threads, chats, thumbs, stockJobs, tmplRuns, customActs, creditTxs] = await Promise.all([
        db.collection('threads').find(ownerQuery).sort({ updatedAt: -1 }).limit(25).toArray().catch(() => []),
        db.collection('chat_sessions').find(ownerQuery).sort({ updatedAt: -1 }).limit(25).toArray().catch(() => []),
        db.collection('thumbnail_jobs').find(ownerQuery).sort({ createdAt: -1 }).limit(15).toArray().catch(() => []),
        db.collection('stock_studio_jobs').find(ownerQuery).sort({ createdAt: -1 }).limit(15).toArray().catch(() => []),
        db.collection('template_generations').find(ownerQuery).sort({ createdAt: -1 }).limit(15).toArray().catch(() => []),
        db.collection('user_activities').find(ownerQuery).sort({ timestamp: -1 }).limit(20).toArray().catch(() => []),
        db.collection('credit_transactions').find(ownerQuery).sort({ timestamp: -1, createdAt: -1 }).limit(15).toArray().catch(() => [])
      ]);

      const activities = [];
      const toMs = (v) => {
        if (!v) return 0;
        if (typeof v === 'number') return v;
        const d = new Date(v).getTime();
        return Number.isFinite(d) ? d : 0;
      };

      const seenChatIds = new Set();
      for (const s of chats) {
        const sid = s.id || s.sessionId;
        if (!sid) continue;
        seenChatIds.add(sid);
        const lastMsg = Array.isArray(s.messages) && s.messages.length > 0 ? s.messages[s.messages.length - 1] : null;
        activities.push({
          id: `chat-${sid}`,
          category: s.source === 'chat_arena' ? 'arena' : 'chat',
          title: s.title || 'Bang AI Chat',
          subtitle: lastMsg?.content ? String(lastMsg.content).replace(/[#*`]/g, '').slice(0, 95) : `${(s.messages || []).length} messages`,
          status: s.pinned ? 'PINNED' : 'ACTIVE',
          pinned: Boolean(s.pinned),
          model: s.model || 'bang-ai-auto',
          route: `chat/${sid}`,
          timestamp: toMs(s.updatedAt || s.createdAt)
        });
      }

      for (const t of threads) {
        const tid = t.threadId || t.id;
        if (!tid) continue;
        const isChat = t.mode === 'CHAT' || t.status === 'CHAT';
        if (isChat && seenChatIds.has(tid)) continue;
        activities.push({
          id: `thread-${tid}`,
          category: isChat ? 'chat' : 'video',
          title: t.name || t.title || t.rawUserInput || (isChat ? 'Dashboard Chat' : 'Viral Video Generation'),
          subtitle: isChat
            ? `${(t.messages || []).length} messages • Dashboard Chat`
            : `${t.language || 'English'} • ${t.visualStyleId || 'Cinematic'}${t.youtubeUrl ? ' • Uploaded to YouTube' : ''}`,
          status: t.status || (isChat ? 'CHAT' : 'GENERATING'),
          pinned: Boolean(t.pinned),
          route: `dashboard/t/${tid}`,
          timestamp: toMs(t.updatedAt || t.createdAt)
        });
      }

      for (const th of thumbs) {
        activities.push({
          id: `thumb-${th.jobId || th._id}`,
          category: 'thumbnail',
          title: th.prompt || th.title || 'Thumbnail Generation',
          subtitle: `Thumbnail Studio • ${th.style || 'Ultra HD'}`,
          status: (th.status || 'COMPLETED').toUpperCase(),
          route: 'thumbnails',
          timestamp: toMs(th.updatedAt || th.createdAt)
        });
      }

      for (const st of stockJobs) {
        activities.push({
          id: `stock-${st.jobId || st._id}`,
          category: 'stock',
          title: st.title || st.topic || st.prompt || 'Stock Studio Render',
          subtitle: `Stock Video Studio • ${st.mode || 'Modal Pipeline'}`,
          status: (st.status || 'COMPLETED').toUpperCase(),
          route: 'basic-templates',
          timestamp: toMs(st.updatedAt || st.createdAt)
        });
      }

      for (const tg of tmplRuns) {
        activities.push({
          id: `tmpl-${tg._id || tg.jobId}`,
          category: 'template',
          title: tg.title || tg.templateName || tg.topic || 'AI Template 75s Run',
          subtitle: `AI Templates • ${tg.templateId || 'Automated'}`,
          status: (tg.status || 'COMPLETED').toUpperCase(),
          route: 'templates',
          timestamp: toMs(tg.updatedAt || tg.createdAt)
        });
      }

      for (const ca of customActs) {
        activities.push({
          id: ca.id || `act-${ca._id}`,
          category: ca.category || 'export',
          title: ca.title,
          subtitle: ca.subtitle || 'Bang AI Studio',
          status: ca.status || 'COMPLETED',
          route: ca.route || 'chat',
          timestamp: toMs(ca.timestamp || ca.createdAt)
        });
      }

      for (const tx of creditTxs) {
        activities.push({
          id: `tx-${tx.referenceId || tx._id}`,
          category: 'billing',
          title: tx.description || tx.feature || 'Credit Transaction',
          subtitle: `${tx.type || 'DEBIT'} • ${tx.amount ?? 0} credits`,
          status: (tx.status || 'SETTLED').toUpperCase(),
          route: 'wallet',
          timestamp: toMs(tx.timestamp || tx.createdAt)
        });
      }

      const sorted = activities
        .filter(a => a.timestamp > 0)
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit);

      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ success: true, activities: sorted })
      };
    } catch (err) {
      return { statusCode: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: err.message, activities: [] }) };
    }
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  try {
    const payload = JSON.parse(event.body || '{}');
    let { threadId, sessionId, message, mode = 'CHAT', settings = {} } = payload;
    const incomingImages = Array.isArray(payload?.images) ? payload.images : [];

    // Support image-only prompts (e.g. user attaches screenshot or photo without typing text)
    if ((!message || !message.trim()) && incomingImages.length > 0) {
      message = 'Analyze this image in detail and describe what it contains.';
    }

    if (!message || !message.trim()) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'Message or image attachment is required' })
      };
    }

    const currentThreadId = threadId || `thread-${Date.now()}`;
    const currentSessionId = sessionId || 'default-session';
    const now = new Date();

    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || settings.token || payload.token;
    const user = verifyToken(userToken);

    if (!user) {
      return {
        statusCode: 401,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'Unauthorized. Please sign in to create videos or use AI chat.' })
      };
    }

    const threadIdentity = {};
    const resolvedUserId = user.userId || user.id || settings.userId || '';
    const resolvedEmail = (user.email || settings.email || '').toLowerCase();
    if (resolvedUserId) threadIdentity.userId = resolvedUserId;
    if (resolvedEmail) { threadIdentity.email = resolvedEmail; threadIdentity.userEmail = resolvedEmail; }

    let safePrivacyStatus = 'public';

    // Detect language preference
    const rawLower = (message || '').toLowerCase();
    let detectedLanguage = settings.language || 'English';
    if (rawLower.includes('in english') || rawLower.includes('english only') || rawLower.includes('only english')) {
      detectedLanguage = 'English';
    } else if (rawLower.includes('in hindi') || rawLower.includes('hindi only') || rawLower.includes('only hindi')) {
      detectedLanguage = 'Hindi';
    } else if (rawLower.includes('in hinglish') || rawLower.includes('hinglish only')) {
      detectedLanguage = 'Hinglish';
    }

    let db = null;
    try {
      db = await getDb();
    } catch (e) {
      console.warn('MongoDB connection notice:', e.message);
    }

    if (db) {
      try {
        const userDoc = await findUserByIdentity(db, { userId: resolvedUserId, email: resolvedEmail });
        if (userDoc) {
          const activeCheck = assertUserActive(userDoc);
          if (!activeCheck.ok) {
            return {
              statusCode: 403,
              headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
              body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
            };
          }
        }
      } catch (banErr) { }
    }

    if (db && mode !== 'CHAT') {
      try {
        const userMsgObj = {
          threadId: currentThreadId,
          sessionId: currentSessionId,
          role: 'user',
          content: message.trim(),
          mode,
          timestamp: now
        };

        await db.collection('messages').insertOne(userMsgObj);

        await db.collection('threads').updateOne(
          { threadId: currentThreadId },
          {
            $set: {
              ...threadIdentity,
              threadId: currentThreadId,
              sessionId: currentSessionId,
              rawUserInput: message.trim(),
              lastPrompt: message.trim(),
              mode,
              language: detectedLanguage,
              privacyStatus: safePrivacyStatus,
              updatedAt: now
            },
            $push: {
              messages: userMsgObj
            },
            $setOnInsert: {
              createdAt: now,
              status: mode === 'VIDEO_GENERATION' ? 'GENERATING' : 'IDLE',
              title: message.trim().length > 35 ? (message.trim().substring(0, 35) + '...') : message.trim()
            }
          },
          { upsert: true }
        );
      } catch (e) { }
    }

    // ─── MODE A: SCRIPT DOCTOR / REFINEMENT (Claude Refines Story) ─────
    if (mode === 'REFINE_STORY') {
      let existingThread = null;
      let existingStory = null;
      if (db) {
        try {
          existingThread = await db.collection('threads').findOne({ threadId: currentThreadId });
          if (existingThread && existingThread.story) existingStory = existingThread.story;
        } catch (e) { }
      }

      const revAuthz = await authorizeDirectorRevision(db, {
        userId: resolvedUserId,
        email: resolvedEmail,
        threadDoc: existingThread,
        threadId: currentThreadId,
        action: 'REFINE_STORY',
        refineRound: Number(existingThread?.refineRound || 0) + 1,
        source: 'chat_refine'
      });

      if (!revAuthz.ok) {
        return {
          statusCode: revAuthz.statusCode || 402,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: false,
            error: revAuthz.error || 'REVISION_LIMIT_REACHED',
            message: revAuthz.message || 'Insufficient credits for extra story revision.'
          })
        };
      }

      const systemPrompt = `You are BangAI Master Script Doctor. 
A creator is refining an existing 75-second YouTube Short story.
${existingStory ? `Current Story Title: "${existingStory.suggestedTitle || ''}"\nCurrent Story Brief: "${existingStory.storyBrief || ''}"\nCurrent Hook: "${existingStory.viralHook || ''}"` : ''}

Creator Refinement Instructions: "${message.trim()}"

CRITICAL RULES:
1. Return ONLY a valid JSON object formatted EXACTLY as:
{
  "message": "Brief 1-sentence summary of changes made",
  "suggestedTitle": "Catchy YouTube Shorts title (max 50 chars) with 1 emoji",
  "viralHook": "Shocking 3-second opening hook line in ${detectedLanguage}",
  "storyBrief": "Detailed 5-scene story summary in ${detectedLanguage} reflecting creator requested changes",
  "genre": "Content genre/category",
  "tags": ["tag1", "tag2", "tag3", "tag4", "shorts", "viral"]
}
2. All text MUST be in ${detectedLanguage}. ${detectedLanguage === 'English' ? 'Pure English only — no Hindi or Romanized Hindi.' : ''}
3. Do NOT wrap in markdown code blocks or add preamble. Return ONLY the raw JSON object.`;

      let parsed = null;
      try {
        const aiRes = await executeChatTurnSync(db, {
          requestedModelKey: 'bang-ai-flash',
          overrideSystemPrompt: systemPrompt,
          userMessage: `Refine this story according to: ${message.trim()}`,
          maxTokens: 1600,
          temperature: 0.45,
          responseFormat: { type: 'json_object' },
          enableTools: false,
          totalBudgetMs: 9000,
          fastModeOnly: true,
          userId: resolvedUserId,
          userEmail: resolvedEmail,
          source: 'refine_story'
        });
        const cleanJson = aiRes.content.replace(/```json/g, '').replace(/```/g, '').trim();
        parsed = JSON.parse(cleanJson);
      } catch (err) {
        parsed = {
          message: 'Story refined according to your instructions.',
          suggestedTitle: (existingStory?.suggestedTitle || message.trim()).substring(0, 45),
          viralHook: `What you never knew about ${message.trim()}.`,
          storyBrief: `Refined story: ${message.trim()}`,
          genre: existingStory?.genre || 'Viral Short',
          tags: ['shorts', 'viral', 'trending']
        };
      }

      const updatedStory = {
        suggestedTitle: parsed.suggestedTitle || existingStory?.suggestedTitle || message.trim(),
        viralHook: parsed.viralHook || existingStory?.viralHook || '',
        storyBrief: parsed.storyBrief || existingStory?.storyBrief || '',
        genre: parsed.genre || existingStory?.genre || 'Viral Short',
        tags: parsed.tags || existingStory?.tags || ['shorts', 'viral'],
        language: detectedLanguage,
        status: 'READY_FOR_APPROVAL',
        approveUrl: null,
        timestamp: now.toISOString()
      };

      const assistantMsgObj = {
        threadId: currentThreadId,
        sessionId: currentSessionId,
        role: 'assistant',
        content: `✍️ **Script Doctor Refinement:**\n${parsed.message || 'Story adjusted.'}\n\n**New Hook:** "${parsed.viralHook}"`,
        story: updatedStory,
        status: 'READY_FOR_APPROVAL',
        mode: 'REFINE_STORY',
        timestamp: now
      };

      if (db) {
        try {
          await db.collection('messages').insertOne(assistantMsgObj);
          await db.collection('threads').updateOne(
            { threadId: currentThreadId },
            {
              $set: {
                title: updatedStory.suggestedTitle,
                story: updatedStory,
                status: 'READY_FOR_APPROVAL',
                updatedAt: now
              },
              $inc: { freeRevisionsUsed: 1 },
              $push: { messages: assistantMsgObj }
            },
            { upsert: true }
          );
        } catch (e) { }
      }

      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'STORY_REFINED',
          mode: 'REFINE_STORY',
          message: parsed.message,
          story: updatedStory,
          billing: revAuthz.billing || null,
          threadId: currentThreadId
        })
      };
    }

    // ─── MODE B: CONVERSATIONAL AI CHAT (Bang AI with Live Web Search) ───────────
    if (mode === 'CHAT') {
      // Clean command prefixes if user typed /chat, /hook, /tags, etc.
      let cleanMessage = message.trim();
      if (cleanMessage.startsWith('/chat')) {
        cleanMessage = cleanMessage.replace(/^\/chat\s*/i, '').trim();
      } else if (cleanMessage.startsWith('/hook')) {
        cleanMessage = cleanMessage.replace(/^\/hook\s*/i, '').trim();
      } else if (cleanMessage.startsWith('/tags')) {
        cleanMessage = cleanMessage.replace(/^\/tags\s*/i, '').trim();
      } else if (cleanMessage.startsWith('/script')) {
        cleanMessage = cleanMessage.replace(/^\/script\s*/i, '').trim();
      }
      if (!cleanMessage) cleanMessage = message.trim();

      // Build conversation history from client-provided messages or the thread's stored messages
      let conversationHistory = [];
      const clientMessages = Array.isArray(payload?.messages) ? payload.messages : (Array.isArray(payload?.conversationHistory) ? payload.conversationHistory : null);
      const incomingImages = Array.isArray(payload?.images) ? payload.images : [];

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
        } catch (e) {
          console.warn('[CHAT] History fetch error:', e.message);
        }
      }

      // Format current user message with text + vision images if supplied
      let currentUserContent = cleanMessage;
      if (incomingImages.length > 0) {
        currentUserContent = [
          { type: 'text', text: cleanMessage || 'Analyze this image in detail and describe what it contains.' },
          ...incomingImages.map(img => ({
            type: 'image_url',
            image_url: { url: typeof img === 'string' ? img : img.url || img.data }
          }))
        ];

        // Guarantee image is attached to the active user message
        if (conversationHistory.length > 0 && conversationHistory[conversationHistory.length - 1].role === 'user') {
          conversationHistory[conversationHistory.length - 1].content = currentUserContent;
        } else {
          conversationHistory.push({ role: 'user', content: currentUserContent });
        }
      } else {
        if (conversationHistory.length === 0 || conversationHistory[conversationHistory.length - 1].role !== 'user') {
          conversationHistory.push({ role: 'user', content: cleanMessage });
        } else {
          conversationHistory[conversationHistory.length - 1].content = cleanMessage;
        }
      }

      while (conversationHistory.length > 0 && conversationHistory[0].role !== 'user') {
        conversationHistory.shift();
      }

      if (conversationHistory.length === 0) {
        conversationHistory = [{ role: 'user', content: currentUserContent }];
      }

      const requestWebSearch = typeof payload?.webSearch === 'boolean' ? payload.webSearch : (typeof payload?.enableSearch === 'boolean' ? payload.enableSearch : false);
      const requestReasoning = payload?.reasoning === true || payload?.deepThink === true;
      const requestedModelKey = payload?.modelKey || payload?.model || 'bang-ai-auto';

      const isAutoSelected = requestedModelKey === 'bang-ai-auto' || requestedModelKey === 'auto';
      const chatAuthz = await authorizeChatTurn(db, {
        userId: resolvedUserId,
        email: resolvedEmail,
        modelKey: requestedModelKey,
        fiesta: Boolean(payload?.fiesta),
        fiestaModelsCount: Number(payload?.fiestaModelsCount || 1),
        autoRouted: isAutoSelected || Boolean(payload?.autoRouted),
        turnId: payload?.turnId || null,
        source: payload?.fiesta ? 'chat_fiesta_fallback' : (payload?.source || 'chat_node')
      });

      if (!chatAuthz.ok) {
        return {
          statusCode: chatAuthz.statusCode || 402,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: false,
            error: chatAuthz.error || 'CHAT_LIMIT_REACHED',
            message: chatAuthz.message || 'Chat limit or credit balance reached.'
          })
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
        thinkingLevel: payload?.thinkingLevel || null,
        maxTokens: payload?.maxTokens ? Number(payload.maxTokens) : null,
        temperature: payload?.temperature !== undefined && payload?.temperature !== null ? Number(payload.temperature) : null,
        responseFormat: payload?.responseFormat || payload?.response_format || null,
        userMemoryDoc,
        totalBudgetMs: 9200,
        fastModeOnly: true,
        userId: resolvedUserId,
        userEmail: resolvedEmail,
        source: payload?.source || (threadId ? 'dashboard' : 'chat_node')
      });

      // Extract optional [[FOLLOWUPS: ... | ... | ...]] footer cleanly
      let aiReplyText = String(aiResult.content || '');
      let followups = [];
      const fMatch = aiReplyText.match(/\[\[FOLLOWUPS:\s*([^\]]+)\]\]\s*$/i);
      if (fMatch) {
        followups = fMatch[1].split('|').map(s => s.trim()).filter(Boolean).slice(0, 4);
        aiReplyText = aiReplyText.replace(fMatch[0], '').trim();
      }

      const routingInfo = aiResult.routing || { isAuto: isAutoSelected, key: requestedModelKey, name: requestedModelKey };

      // Persist unified history + user memory cleanly across chat_sessions & dashboard threads
      if (db && (resolvedUserId || resolvedEmail)) {
        const canonicalSessionId = (currentSessionId && currentSessionId !== 'default-session')
          ? currentSessionId
          : currentThreadId;
        await recordTurnToUserMemoryAndHistory(db, {
          userId: resolvedUserId,
          userEmail: resolvedEmail,
          sessionId: canonicalSessionId,
          threadId: currentThreadId || canonicalSessionId,
          source: payload?.source || (threadId ? 'dashboard' : 'chat'),
          modelKey: routingInfo.key || requestedModelKey,
          userMessage: cleanMessage,
          assistantMessage: aiReplyText,
          reasoningContent: aiResult.reasoningContent || null,
          webSearch: aiResult.webSearch || null,
          routing: routingInfo,
          images: incomingImages,
          followups
        }).catch(err => console.warn('[chat.js] Unified persistence error:', err.message));
      }

      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        })
      };
    }

    // ─── MODE C: VIDEO GENERATION (PURE N8N AUTONOMOUS WORKFLOW) ───────
    // User requested: Let n8n RapidAPI key rotation generate EVERYTHING!
    // No Claude pre-generation. Directly dispatch to n8n Cloud webhook!
    const host = event.headers?.host || 'bangai.netlify.app';
    const callbackUrl = `https://${host}/.netlify/functions/story-approval`;

    // Dynamic Token Resolution
    let userYouTubeAccessToken = '';
    let userYouTubeChannelTitle = '';
    let userYouTubeChannelId = '';
    let userSheetAccessToken = '';
    let userSpreadsheetId = '';
    let userSheetName = 'Production Log';
    let targetChannel = null;

    if (user && db) {
      try {
        const uid = user.userId || user.id;
        const userDoc = await db.collection('users').findOne({
          $or: [
            { id: uid },
            { _id: uid },
            { userId: uid },
            { email: user.email ? user.email.toLowerCase() : '' }
          ]
        });

        if (userDoc) {
          // Channel
          const selectedChannelId = settings.selectedChannelId || settings.channelId;
          const channels = userDoc.youtubeChannels || [];
          targetChannel = selectedChannelId ? channels.find(c => c.channelId === selectedChannelId) : (channels.find(c => c.isDefault) || channels[0] || null);

          if (targetChannel && targetChannel.tokens) {
            userYouTubeAccessToken = await getFreshGoogleToken(targetChannel, 'youtubeChannels') || '';
            userYouTubeChannelTitle = targetChannel.channelTitle || '';
            userYouTubeChannelId = targetChannel.channelId || '';
          }

          // Sheet
          const selectedSheetId = settings.selectedSheetId || settings.sheetId;
          const sheets = userDoc.sheets || [];
          let targetSheet = selectedSheetId ? sheets.find(s => s.sheetId === selectedSheetId || s.spreadsheetId === selectedSheetId) : (sheets.find(s => s.isDefault) || sheets[0] || null);

          if (!targetSheet && userDoc.googleSheets?.connected) {
            targetSheet = {
              spreadsheetId: userDoc.googleSheets.spreadsheetId || '',
              sheetName: 'Production Log',
              tokens: userDoc.googleSheets.tokens || targetChannel?.tokens || null
            };
          }

          if (targetSheet) {
            const sheetTokenContainer = targetSheet.tokens ? targetSheet : targetChannel;
            if (sheetTokenContainer) {
              userSheetAccessToken = await getFreshGoogleToken(sheetTokenContainer, 'youtubeChannels') || '';
            }
            userSpreadsheetId = targetSheet.spreadsheetId || '';
            userSheetName = targetSheet.sheetName || 'Production Log';
          }
        }
      } catch (tokenErr) {
        console.warn('[chat.js] Token lookup warning:', tokenErr.message);
      }
    }

    if (settings.autoUploadToYouTube !== false && !userYouTubeAccessToken && targetChannel && settings.forceWithoutUpload !== true) {
      if (db) {
        await db.collection('threads').updateOne(
          { threadId: currentThreadId },
          { $set: { status: 'WORKFLOW_INACTIVE', errorMessage: `YouTube token expired for ${targetChannel.channelTitle || 'YouTube'}.`, updatedAt: now } }
        ).catch(() => { });
      }
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: 'YOUTUBE_TOKEN_EXPIRED',
          message: `Your YouTube connection for "${targetChannel.channelTitle || 'YouTube'}" has expired. Please reconnect your channel on BangAI before starting generation.`
        })
      };
    }

    // Reserve Bang Credits for AI Director (/video) BEFORE dispatching n8n Cloud pipeline
    const directorRefId = `dir_${currentThreadId}`;
    const dirAuthz = await authorizeDirectorGeneration(db, {
      userId: resolvedUserId,
      email: resolvedEmail,
      resolution: settings.resolution || '1080p',
      referenceId: directorRefId,
      source: 'web',
      metadata: { threadId: currentThreadId, mode: 'VIDEO_GENERATION' }
    });

    if (!dirAuthz.ok) {
      if (db) {
        await db.collection('threads').updateOne(
          { threadId: currentThreadId },
          { $set: { status: 'FAILED', errorMessage: dirAuthz.message || 'Insufficient credits.', updatedAt: now } }
        ).catch(() => { });
      }
      return {
        statusCode: dirAuthz.statusCode || 402,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: dirAuthz.error || 'INSUFFICIENT_CREDITS',
          message: dirAuthz.message || 'Insufficient Bang Credits for AI Video Director.'
        })
      };
    }

    const autoUploadToYouTube = settings.autoUploadToYouTube !== false && !!userYouTubeAccessToken;
    const autoLogToSheet = settings.autoLogToSheet !== false;

    const rawSettings = settings || {};
    const rawPrivacy = rawSettings.privacyStatus || rawSettings.privacy || '';
    const requestedPrivacy = String(rawPrivacy).toLowerCase();
    safePrivacyStatus = ['public', 'private', 'unlisted'].includes(requestedPrivacy)
      ? requestedPrivacy
      : (['public', 'private', 'unlisted'].includes(String(targetChannel?.defaultPrivacy || '').toLowerCase())
        ? String(targetChannel.defaultPrivacy).toLowerCase()
        : 'public');

    const webhookSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
    const n8nPayload = {
      prompt: message.trim(),
      rawUserInput: message.trim(),
      voiceId: settings.voiceId || 'adam',
      elevenLabsVoiceId: settings.elevenLabsVoiceId || '',
      voiceSpeed: (function () {
        const v = Number(settings.voiceSpeed);
        return isFinite(v) && v > 0 ? Math.max(0.5, Math.min(4, v)) : 1.10;
      })(),
      visualStyle: settings.visualStyle || 'Cinematic Realistic',
      language: detectedLanguage,
      autoUploadToYouTube: autoUploadToYouTube,
      userYouTubeAccessToken: userYouTubeAccessToken,
      userYouTubeChannelTitle: userYouTubeChannelTitle,
      userYouTubeChannelId: userYouTubeChannelId,
      autoLogToSheet: autoLogToSheet,
      userSheetAccessToken: userSheetAccessToken,
      userSpreadsheetId: userSpreadsheetId,
      userSheetName: userSheetName,
      subtitleSettings: settings.subtitleSettings || null,
      musicId: settings.musicId || 'mystery2',
      musicTrackUrl: settings.musicTrackUrl || '',
      musicVolume: (function () {
        const v = Number(settings.musicVolume);
        return isFinite(v) ? Math.max(0, Math.min(0.4, v)) : 0.08;
      })(),
      voiceVolume: (function () {
        const v = Number(settings.voiceVolume);
        return isFinite(v) ? Math.max(0, Math.min(2.0, v)) : 1.0;
      })(),
      privacyStatus: safePrivacyStatus,
      callbackUrl,
      threadId: currentThreadId,
      sessionId: currentSessionId,
      userId: resolvedUserId || 'anonymous',
      userEmail: resolvedEmail || '',
      webhookSecret: webhookSecret,
      timestamp: now.toISOString()
    };

    let n8nResponseOk = false;
    let n8nResponseStatus = 200;

    try {
      const n8nCfg = await getN8nConfig();
      const targetWebhookUrl = n8nCfg.webhooks?.viral_shorts || N8N_WEBHOOK_URL;
      const n8nRes = await fetch(targetWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret
        },
        body: JSON.stringify(n8nPayload)
      });

      n8nResponseOk = n8nRes.ok;
      n8nResponseStatus = n8nRes.status;
      console.log(`[Netlify] n8n Cloud webhook responded with HTTP ${n8nRes.status}`);
    } catch (dispatchErr) {
      console.error('[Netlify] n8n Webhook dispatch error:', dispatchErr.message);
      await reconcileGenerationRefund(db, {
        referenceId: directorRefId,
        reason: `n8n webhook network failure: ${dispatchErr.message}`
      }).catch(() => { });
      if (db) {
        await db.collection('threads').updateOne(
          { threadId: currentThreadId },
          { $set: { status: 'WORKFLOW_INACTIVE', errorMessage: dispatchErr.message, updatedAt: now } }
        ).catch(() => { });
      }
      return {
        statusCode: 502,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: 'N8N_UNREACHABLE',
          message: `Could not connect to Bang AI Engine: ${dispatchErr.message}`
        })
      };
    }

    if (!n8nResponseOk) {
      await reconcileGenerationRefund(db, {
        referenceId: directorRefId,
        reason: `Pipeline webhook returned HTTP ${n8nResponseStatus}`
      }).catch(() => { });
      if (db) {
        await db.collection('threads').updateOne(
          { threadId: currentThreadId },
          { $set: { status: 'WORKFLOW_INACTIVE', errorMessage: `Pipeline HTTP ${n8nResponseStatus}`, updatedAt: now } }
        ).catch(() => { });
      }
      return {
        statusCode: 502,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          success: false,
          error: 'WORKFLOW_INACTIVE',
          message: `Bang AI video engine returned HTTP ${n8nResponseStatus}. Please verify pipeline availability and try again.`
        })
      };
    }

    // Seed thread in persistent store immediately so polling works from the first second
    if (db) {
      try {
        await db.collection('threads').updateOne(
          { threadId: currentThreadId },
          {
            $set: {
              ...threadIdentity,
              threadId: currentThreadId,
              sessionId: currentSessionId,
              status: 'GENERATING',
              title: message.trim().substring(0, 60),
              rawUserInput: message.trim(),
              mode: 'VIDEO_GENERATION',
              language: detectedLanguage,
              privacyStatus: safePrivacyStatus,
              creditTxRef: directorRefId,
              creditCost: dirAuthz.creditCost,
              freeRevisionsUsed: 0,
              finalSettings: {
                voiceId: n8nPayload.voiceId,
                elevenLabsVoiceId: n8nPayload.elevenLabsVoiceId,
                voiceSpeed: n8nPayload.voiceSpeed,
                musicId: n8nPayload.musicId,
                musicTrackUrl: n8nPayload.musicTrackUrl,
                musicVolume: n8nPayload.musicVolume,
                subtitleSettings: n8nPayload.subtitleSettings,
                visualStyle: n8nPayload.visualStyle,
                language: n8nPayload.language,
                privacyStatus: n8nPayload.privacyStatus
              },
              updatedAt: now
            },
            $setOnInsert: { createdAt: now }
          },
          { upsert: true }
        );
      } catch (e) {
        console.warn('[Netlify] Could not seed thread in store:', e.message);
      }
    }

    // Return GENERATING status so frontend begins polling and displays live progress
    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        success: true,
        status: 'GENERATING',
        message: 'Prompt dispatched to Bang AI Cloud pipeline',
        threadId: currentThreadId,
        creditCost: dirAuthz.creditCost,
        billing: dirAuthz.billing || null,
        executionStarted: true
      })
    };


  } catch (err) {
    console.error('Chat Handler Error:', err);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: err.message || 'Internal Server Error' })
    };
  }
};
