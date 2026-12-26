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
  BANG_AI_MODELS,
  loadChatConfiguration,
  buildPublicModelsCatalog,
  buildPublicThinkingConfig,
  buildExecutionCandidates,
  buildEffectiveSystemPrompt,
  classifyAutoPrompt,
  executeChatTurnSync,
  loadUserChatMemory,
  mutateUserChatMemory,
  runSyncChatRequest,
  recordTurnToUserMemoryAndHistory,
  redactVendorLeaks,
  recordChatLog
} from './lib/chat-orchestrator.js';
import { sanitizeSubtitleSettingsObject } from './lib/studio-settings.js';
import {
  selectToolsForTurn,
  executeServerTool
} from './lib/chat-tools.js';
import { createMcpTurnInvoker } from './api-v1.js';
import { resolveVoiceModel, parseAudioTagsFlag } from './lib/voice-tiers.js';

export { BANG_AI_MODELS };

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'https://cmpunktg37.app.n8n.cloud/webhook/viral-shorts-ai';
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

// Curated Top Verified Models re-exported cleanly from chat-orchestrator.js above.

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
      let body = {};
      if (event.httpMethod === 'POST') {
        body = JSON.parse(event.body || '{}');
      }
      const memResult = await mutateUserChatMemory(db, {
        userId: resolvedUserId,
        userEmail: resolvedEmail,
        method: event.httpMethod,
        query: event.queryStringParameters || {},
        body
      });
      return {
        statusCode: memResult.statusCode || 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ success: true, memory: memResult.memory })
      };
    } catch (memErr) {
      return {
        statusCode: 500,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: memErr.message })
      };
    }
  }

  // ─── Multi-Tenant Unified Chat Sessions Endpoint (MongoDB Atlas) ─────────
  const buildOwnerFilter = (resolvedUserId, resolvedEmail) => {
    const ownerOr = [
      ...(resolvedUserId ? [{ userId: resolvedUserId }] : []),
      ...(resolvedEmail ? [{ userEmail: resolvedEmail }, { email: resolvedEmail }] : [])
    ];
    return {
      ownerOr,
      ownerQuery: ownerOr.length > 0 ? { $or: ownerOr } : { userId: resolvedUserId }
    };
  };

  const toMillis = (v, fallback = Date.now()) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (!v) return fallback;
    const ms = new Date(v).getTime();
    return Number.isFinite(ms) ? ms : fallback;
  };

  const sanitizeSessionForResponse = (sessionDoc, canonicalId) => {
    const rawMsgs = Array.isArray(sessionDoc?.messages) ? sessionDoc.messages : [];
    let remainingInlineImageBudget = 2200000; // Keep total inline image bytes comfortably below 6 MB Lambda ceiling

    // Walk newest-to-oldest so recent screenshots stay inline first, older/excess ones stream via ?action=attachment
    const cleanedMsgs = new Array(rawMsgs.length);
    for (let idx = rawMsgs.length - 1; idx >= 0; idx--) {
      const m = rawMsgs[idx] || {};
      const nextMsg = { ...m };

      if (nextMsg.rawText && nextMsg.rawText === nextMsg.content) {
        delete nextMsg.rawText;
      }

      if (typeof nextMsg.content === 'string' && nextMsg.content.length > 100000) {
        const sample = nextMsg.content.slice(0, 4000);
        const replacementChars = (sample.match(/\uFFFD/g) || []).length;
        const looksBinary = sample.includes('PK\u0003\u0004') || replacementChars > 25;
        if (looksBinary) {
          const headerLine = sample.split('\n')[0] || 'File Attachment';
          const tailNote = nextMsg.content
            .slice(-1500)
            .split('\n')
            .map((line) => line.trim())
            .filter((t) => t && !t.includes('\uFFFD') && !/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(t))
            .slice(-4)
            .join('\n')
            .slice(0, 600);
          nextMsg.content = `${headerLine}\n\n_[Binary file preview trimmed from history for fast loading]_${tailNote ? `\n\n${tailNote}` : ''}`;
          if (nextMsg.rawText && nextMsg.rawText.length > 8000) {
            delete nextMsg.rawText;
          }
        }
      }

      if (Array.isArray(nextMsg.attachments) && nextMsg.attachments.length > 0) {
        nextMsg.attachments = nextMsg.attachments.map((att, attIdx) => {
          if (!att || typeof att !== 'object') return att;
          if (typeof att.data === 'string' && att.data.startsWith('data:')) {
            const len = att.data.length;
            if (len > 450000 || remainingInlineImageBudget - len < 0) {
              return {
                ...att,
                data: null,
                attachmentUrl: `/.netlify/functions/chat?action=attachment&sessionId=${encodeURIComponent(canonicalId)}&msgIdx=${idx}&attIdx=${attIdx}`
              };
            }
            remainingInlineImageBudget -= len;
          }
          return att;
        });
      }

      cleanedMsgs[idx] = nextMsg;
    }

    return {
      ...sessionDoc,
      id: canonicalId,
      sessionId: canonicalId,
      threadId: canonicalId,
      messages: cleanedMsgs,
      messageCount: cleanedMsgs.length,
      messagesLoaded: true,
      summaryOnly: false,
      createdAt: toMillis(sessionDoc?.createdAt),
      updatedAt: toMillis(sessionDoc?.updatedAt)
    };
  };

  if (action === 'sessions' || action === 'session' || action === 'attachment' || action === 'delete-session') {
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
    const { ownerOr, ownerQuery } = buildOwnerFilter(resolvedUserId, resolvedEmail);

    try {
      const db = await getDb();
      if (!db) {
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify(action === 'session' ? { success: true, session: null } : { sessions: [] })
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

      // GET single conversation by ID (with automatic attachment URL offloading to stay well below 6 MB)
      if (event.httpMethod === 'GET' && action === 'session') {
        const targetId = String(event.queryStringParameters?.id || event.queryStringParameters?.sessionId || '').trim();
        if (!targetId) {
          return {
            statusCode: 400,
            headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Missing session ID' })
          };
        }

        const [rawSession, threadDoc] = await Promise.all([
          db.collection('chat_sessions').findOne({
            $and: [ownerQuery, { $or: [{ id: targetId }, { sessionId: targetId }, { threadId: targetId }] }]
          }),
          db.collection('threads').findOne({
            $and: [ownerQuery, { $or: [{ threadId: targetId }, { id: targetId }] }, { $or: [{ mode: 'CHAT' }, { status: 'CHAT' }] }]
          })
        ]);

        if (!rawSession && !threadDoc) {
          return {
            statusCode: 404,
            headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Session not found' })
          };
        }

        let baseSession = rawSession;
        if ((!baseSession || !Array.isArray(baseSession.messages) || baseSession.messages.length === 0) && threadDoc) {
          const msgs = (Array.isArray(threadDoc.messages) ? threadDoc.messages : []).map((m, idx) => ({
            id: m.id || `migr-${targetId}-${idx}`,
            role: m.role === 'user' ? 'user' : 'assistant',
            content: typeof m.content === 'string' ? m.content : String(m.content || ''),
            reasoningContent: m.reasoningContent || '',
            routing: m.routing || null,
            webSearch: m.webSearch || null,
            toolEvents: m.toolEvents || [],
            launchCards: m.launchCards || [],
            followups: m.followups || [],
            modelKey: m.modelKey || threadDoc.modelKey || 'bang-ai-auto',
            timestamp: toMillis(m.timestamp)
          }));
          baseSession = {
            ...(baseSession || {}),
            id: targetId,
            sessionId: targetId,
            threadId: targetId,
            source: baseSession?.source || threadDoc.source || 'dashboard',
            title: baseSession?.title || threadDoc.title || threadDoc.name || threadDoc.rawUserInput || 'Dashboard Chat',
            model: baseSession?.model || threadDoc.modelKey || 'bang-ai-auto',
            pinned: Boolean(baseSession?.pinned ?? threadDoc.pinned),
            pinnedAt: baseSession?.pinnedAt || threadDoc.pinnedAt || null,
            messages: msgs,
            createdAt: toMillis(baseSession?.createdAt ?? threadDoc.createdAt),
            updatedAt: toMillis(baseSession?.updatedAt ?? threadDoc.updatedAt)
          };
        }

        const sanitized = sanitizeSessionForResponse(baseSession, targetId);
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          body: JSON.stringify({ success: true, session: sanitized })
        };
      }

      // GET binary/image attachment lazily so oversized multi-screenshot chats never exceed 6 MB
      if (event.httpMethod === 'GET' && action === 'attachment') {
        const targetId = String(event.queryStringParameters?.sessionId || event.queryStringParameters?.id || '').trim();
        const msgIdx = Number(event.queryStringParameters?.msgIdx);
        const attIdx = Number(event.queryStringParameters?.attIdx ?? 0);
        const msgId = String(event.queryStringParameters?.msgId || '').trim();
        if (!targetId) {
          return { statusCode: 400, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Missing sessionId' };
        }

        const sessCol = db.collection('chat_sessions');
        const doc = await sessCol.findOne({
          $and: [ownerQuery, { $or: [{ id: targetId }, { sessionId: targetId }, { threadId: targetId }] }]
        });
        if (!doc || !Array.isArray(doc.messages)) {
          return { statusCode: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Attachment not found' };
        }

        const msg = msgId
          ? doc.messages.find((m) => m?.id === msgId)
          : (Number.isInteger(msgIdx) && msgIdx >= 0 ? doc.messages[msgIdx] : null);
        const att = msg && Array.isArray(msg.attachments) ? msg.attachments[attIdx] : null;
        const dataStr = typeof att?.data === 'string' ? att.data : '';
        const match = dataStr.match(/^data:([^;]+);base64,(.+)$/s);
        if (!match) {
          return { statusCode: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Binary attachment unavailable' };
        }

        const mime = match[1] || 'application/octet-stream';
        const b64 = match[2];
        const decodedLen = Buffer.from(b64, 'base64').length;
        if (decodedLen > 5800000) {
          return { statusCode: 413, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Attachment too large' };
        }

        return {
          statusCode: 200,
          isBase64Encoded: true,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Content-Type': mime,
            'Cache-Control': 'private, max-age=3600'
          },
          body: b64
        };
      }

      // GET: Retrieve user's lightweight unified chat session summaries (chat_sessions + dashboard CHAT threads)
      // Keeps payload small (<25 KB even with heavy base64 images) so Netlify 6 MB limit is never hit.
      if (event.httpMethod === 'GET' && action === 'sessions') {
        const sessCol = db.collection('chat_sessions');
        const threadCol = db.collection('threads');

        const fetchSessionSummaries = async () => {
          if (typeof sessCol.aggregate === 'function') {
            return sessCol.aggregate([
              { $match: ownerQuery },
              { $sort: { pinned: -1, updatedAt: -1 } },
              { $limit: 100 },
              {
                $project: {
                  _id: 0,
                  id: 1,
                  sessionId: 1,
                  threadId: 1,
                  source: 1,
                  title: 1,
                  model: 1,
                  pinned: 1,
                  pinnedAt: 1,
                  createdAt: 1,
                  updatedAt: 1,
                  messageCount: { $size: { $ifNull: ['$messages', []] } },
                  lastMessagePreview: {
                    $let: {
                      vars: { last: { $arrayElemAt: [{ $ifNull: ['$messages', []] }, -1] } },
                      in: {
                        $cond: [
                          { $eq: [{ $type: '$$last.content' }, 'string'] },
                          { $substrCP: ['$$last.content', 0, 160] },
                          ''
                        ]
                      }
                    }
                  }
                }
              }
            ]).toArray();
          }
          return sessCol.find(ownerQuery).sort({ updatedAt: -1 }).limit(100).toArray();
        };

        const fetchThreadSummaries = async () => {
          const threadMatch = { $and: [ownerQuery, { $or: [{ mode: 'CHAT' }, { status: 'CHAT' }] }] };
          if (typeof threadCol.aggregate === 'function') {
            return threadCol.aggregate([
              { $match: threadMatch },
              { $sort: { pinned: -1, updatedAt: -1 } },
              { $limit: 80 },
              {
                $project: {
                  _id: 0,
                  threadId: 1,
                  id: 1,
                  source: 1,
                  title: 1,
                  name: 1,
                  rawUserInput: { $cond: [{ $eq: [{ $type: '$rawUserInput' }, 'string'] }, { $substrCP: ['$rawUserInput', 0, 100] }, ''] },
                  modelKey: 1,
                  pinned: 1,
                  pinnedAt: 1,
                  createdAt: 1,
                  updatedAt: 1,
                  messageCount: { $size: { $ifNull: ['$messages', []] } },
                  lastMessagePreview: {
                    $let: {
                      vars: { last: { $arrayElemAt: [{ $ifNull: ['$messages', []] }, -1] } },
                      in: {
                        $cond: [
                          { $eq: [{ $type: '$$last.content' }, 'string'] },
                          { $substrCP: ['$$last.content', 0, 160] },
                          ''
                        ]
                      }
                    }
                  }
                }
              }
            ]).toArray();
          }
          return threadCol.find(threadMatch).sort({ updatedAt: -1 }).limit(80).toArray();
        };

        const [rawSessions, dashboardChatThreads] = await Promise.all([
          fetchSessionSummaries(),
          fetchThreadSummaries()
        ]);

        const mergedMap = new Map();
        for (const s of rawSessions) {
          const sid = s?.id || s?.sessionId;
          if (!sid) continue;
          const msgsArr = Array.isArray(s.messages) ? s.messages : [];
          const msgCount = Number.isFinite(Number(s.messageCount)) ? Number(s.messageCount) : msgsArr.length;
          const preview = typeof s.lastMessagePreview === 'string'
            ? s.lastMessagePreview
            : String(msgsArr[msgsArr.length - 1]?.content || '').slice(0, 160);
          mergedMap.set(sid, {
            id: sid,
            sessionId: sid,
            threadId: s.threadId || sid,
            source: s.source || 'chat',
            title: s.title || 'New Chat',
            model: s.model || 'bang-ai-auto',
            pinned: Boolean(s.pinned),
            pinnedAt: s.pinnedAt || null,
            messageCount: msgCount,
            lastMessagePreview: preview.replace(/\s+/g, ' ').trim(),
            summaryOnly: true,
            messagesLoaded: false,
            messages: [],
            updatedAt: toMillis(s.updatedAt),
            createdAt: toMillis(s.createdAt)
          });
        }

        for (const t of dashboardChatThreads) {
          const tid = t.threadId || t.id;
          if (!tid || mergedMap.has(tid)) continue;
          const msgsArr = Array.isArray(t.messages) ? t.messages : [];
          const msgCount = Number.isFinite(Number(t.messageCount)) ? Number(t.messageCount) : msgsArr.length;
          const preview = typeof t.lastMessagePreview === 'string'
            ? t.lastMessagePreview
            : String(msgsArr[msgsArr.length - 1]?.content || '').slice(0, 160);
          mergedMap.set(tid, {
            id: tid,
            sessionId: tid,
            threadId: tid,
            source: t.source || 'dashboard',
            title: t.title || t.name || t.rawUserInput || 'Dashboard Chat',
            model: t.modelKey || 'bang-ai-auto',
            pinned: Boolean(t.pinned),
            pinnedAt: t.pinnedAt || null,
            messageCount: msgCount,
            lastMessagePreview: preview.replace(/\s+/g, ' ').trim(),
            summaryOnly: true,
            messagesLoaded: false,
            messages: [],
            createdAt: toMillis(t.createdAt),
            updatedAt: toMillis(t.updatedAt)
          });
        }

        const sessions = Array.from(mergedMap.values()).sort((a, b) => {
          const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
          if (pinDiff !== 0) return pinDiff;
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        });

        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
          body: JSON.stringify({ success: true, sessions, summaryMode: true })
        };
      }

      // POST: Upsert user's chat sessions (metadata-safe when renaming unloaded/summaryOnly sessions)
      if (event.httpMethod === 'POST' && action === 'sessions') {
        const body = JSON.parse(event.body || '{}');
        const sessionList = Array.isArray(body.sessions) ? body.sessions : (body.session ? [body.session] : []);

        for (const s of sessionList) {
          if (!s || !s.id) continue;
          const updMs = toMillis(s.updatedAt);
          const crtMs = toMillis(s.createdAt);

          const metadataSet = {
            id: s.id,
            sessionId: s.id,
            threadId: s.id,
            userId: resolvedUserId,
            userEmail: resolvedEmail,
            title: s.title || 'New Chat',
            updatedAt: updMs,
            updatedAtIso: new Date(updMs).toISOString()
          };
          if (s.model) metadataSet.model = s.model;
          if (s.source) metadataSet.source = s.source;
          if (typeof s.pinned === 'boolean') {
            metadataSet.pinned = s.pinned;
            metadataSet.pinnedAt = s.pinnedAt || null;
          }

          const hasFullMessages = !s.metadataOnly && !s.summaryOnly && Array.isArray(s.messages) && s.messages.length > 0;
          const hasOffloadedAttachment = hasFullMessages && s.messages.some(
            (m) => Array.isArray(m?.attachments) && m.attachments.some((a) => a && !a.data && a.attachmentUrl)
          );
          if (hasFullMessages && !hasOffloadedAttachment) {
            metadataSet.messages = s.messages;
          }

          await db.collection('chat_sessions').updateOne(
            { id: s.id, $or: ownerOr },
            {
              $set: metadataSet,
              $setOnInsert: {
                createdAt: crtMs,
                createdAtIso: new Date(crtMs).toISOString(),
                ...(!metadataSet.messages ? { messages: [] } : {})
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
                ...(typeof s.pinned === 'boolean' ? { pinned: s.pinned, pinnedAt: s.pinnedAt || null } : {})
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
        const rs = config.routingSettings || {};
        const enableToolsFlag = rs.enableToolCalling !== false;
        const baseSystemPrompt = buildEffectiveSystemPrompt(config, memDoc, { includeFollowups: true, enableTools: enableToolsFlag });
        const systemPrompt = payload.webSearch
          ? `${baseSystemPrompt}\n\nLIVE WEB SEARCH ACTIVE: Call web_search tool for recent facts, versions, or real-world events and cite verified URLs.`
          : baseSystemPrompt;
        const selectedTools = enableToolsFlag
          ? selectToolsForTurn({
              enabledTools: rs.enabledTools,
              message: payload.message || '',
              messages: Array.isArray(payload.messages) ? payload.messages : [],
              webSearch: Boolean(payload.webSearch),
              hasImages: Array.isArray(payload.images) && payload.images.length > 0
            })
          : [];
        runtimePlan = {
          routingMeta,
          systemPrompt,
          thinkingLevel: thinkingProfile.level,
          reasoningEffort: thinkingProfile.reasoningEffort,
          thinkingBudgetTokens: thinkingProfile.budgetTokens,
          maxTokens: Math.min(Number(thinkingProfile?.maxTokens || modelConfig?.maxTokens || rs.maxTokens || 4096), 32000),
          temperature: thinkingProfile?.temperature ?? modelConfig?.temperature ?? rs.temperature ?? (payload.reasoning ? 0.35 : 0.7),
          enableToolCalling: enableToolsFlag,
          maxToolSteps: Math.max(1, Math.min(6, Number(rs.maxToolSteps || 4))),
          toolDefs: selectedTools,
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
        toolsUsed: Array.isArray(payload.toolsUsed) ? payload.toolsUsed : [],
        launchCards: Array.isArray(payload.launchCards) ? payload.launchCards : [],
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
      const reqOrigin = `https://${event.headers?.host || 'bangai.netlify.app'}`;
      const mcpInvoker = createMcpTurnInvoker({ db, rawToken: userToken, origin: reqOrigin });

      if (Array.isArray(payload.calls)) {
        const results = await Promise.all(payload.calls.map(c =>
          executeServerTool({
            db,
            userId: uid,
            userEmail: emailLower,
            rawToken: userToken,
            origin: reqOrigin,
            mcpInvoker,
            name: c?.name,
            args: c?.args || {}
          })
        ));
        return {
          statusCode: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ ok: true, results })
        };
      }

      const result = await executeServerTool({
        db,
        userId: uid,
        userEmail: emailLower,
        rawToken: userToken,
        origin: reqOrigin,
        mcpInvoker,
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
      const limit = Math.min(200, Math.max(20, Number(event.queryStringParameters?.limit || 80)));

      const [threads, chats, thumbs, stockJobs, tmplRuns, customActs, creditTxs, liveUserDoc] = await Promise.all([
        db.collection('threads').find(ownerQuery, { projection: { 'messages.attachments.data': 0 } }).sort({ updatedAt: -1, createdAt: -1 }).limit(50).toArray().catch(() => []),
        db.collection('chat_sessions').find(ownerQuery, { projection: { 'messages.attachments.data': 0, 'messages.rawText': 0 } }).sort({ updatedAt: -1, createdAt: -1 }).limit(50).toArray().catch(() => []),
        db.collection('thumbnail_jobs').find(ownerQuery).sort({ createdAt: -1 }).limit(40).toArray().catch(() => []),
        db.collection('stock_studio_jobs').find(ownerQuery).sort({ createdAt: -1 }).limit(40).toArray().catch(() => []),
        db.collection('template_generations').find(ownerQuery).sort({ updatedAt: -1, createdAt: -1 }).limit(50).toArray().catch(() => []),
        db.collection('user_activities').find(ownerQuery).sort({ timestamp: -1, createdAt: -1 }).limit(40).toArray().catch(() => []),
        db.collection('credit_transactions').find(ownerQuery).sort({ createdAt: -1, timestamp: -1 }).limit(100).toArray().catch(() => []),
        findUserByIdentity(db, { userId: uid, email: emailLower }).catch(() => null)
      ]);

      const TEMPLATE_LABELS = {
        'world-mysteries': 'World Mysteries & Paranormal',
        'last-24-hours': 'Last 24 Hours [True Stories]',
        '3am-horror': '3-AM Horror & Paranormal',
        'time-travel-influencer': 'Time Travel Influencer',
        'family-micro-drama': 'Ghar Ki Kahani [Drama]',
        'islamic-stories-hindi': 'Islamic Stories [Hindi]',
        'islamic-stories-60s': 'Islamic Stories 60s',
        'islamic-stories-60s-cinema': 'Islamic Stories 60s — Film-Grade Cinema',
        'what-actually-happens': 'What Actually Happens [3D Sim]',
        'could-you-survive': 'Could You Survive? [3D Tactical Survival]',
        'kannada-survival-science': 'Kannada Survival & Science [3D Simulation]',
        'kannada-epic-mythology': 'Kannada Epic Mythology & Puranas [3D Cinematic]'
      };

      const humanizeFeature = (featureRaw, descRaw) => {
        if (descRaw && !/^[a-z0-9_-]+$/i.test(descRaw.trim())) return String(descRaw).trim();
        const key = String(featureRaw || descRaw || 'Credit Transaction').trim();
        if (key.startsWith('template_')) {
          const tplKey = key.replace(/^template_/, '');
          return `AI Template · ${TEMPLATE_LABELS[tplKey] || tplKey.replace(/-/g, ' ')}`;
        }
        const map = {
          thumbnail_generation: 'Thumbnail Studio Render',
          thumbnail_upscale: 'Thumbnail Upscale',
          stock_studio: 'Stock Video Studio Render',
          stock_studio_autopilot: 'Stock Studio Autopilot',
          director_generation: 'AI Video Director Production',
          director_refine: 'Director Scene Refine',
          chat: 'Bang AI Chat Usage',
          topup: 'Credit Wallet Top-Up',
          subscription_grant: 'Monthly Plan Credit Grant',
          refund: 'Automatic Credit Refund'
        };
        if (map[key]) return map[key];
        return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
      };

      const humanizeTxType = (typeRaw) => {
        const map = {
          debit_reserve: 'Reserved',
          debit_commit: 'Settled',
          shadow_debit: 'Tracked Usage',
          credit_refund: 'Refunded',
          refund: 'Refunded',
          topup: 'Top-Up',
          subscription_grant: 'Plan Grant',
          admin_adjust: 'Admin Adjustment'
        };
        return map[String(typeRaw || '').toLowerCase()] || String(typeRaw || 'DEBIT').toUpperCase();
      };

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
        const msgs = Array.isArray(s.messages) ? s.messages : [];
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        const msgPreview = lastMsg?.content
          ? String(lastMsg.content).replace(/[#*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140)
          : `${msgs.length} messages`;
        activities.push({
          id: `chat-${sid}`,
          category: s.source === 'chat_arena' ? 'arena' : 'chat',
          title: s.title || (s.source === 'chat_arena' ? 'Model Arena Comparison' : 'Bang AI Chat'),
          subtitle: msgPreview,
          status: s.pinned ? 'PINNED' : 'COMPLETED',
          pinned: Boolean(s.pinned),
          model: s.model || '',
          thinkingLevel: s.thinkingLevel || '',
          messageCount: msgs.length,
          route: `chat/${sid}`,
          timestamp: toMs(s.updatedAt || s.createdAt)
        });
      }

      const threadById = new Map();
      for (const t of threads) {
        const tid = t.threadId || t.id;
        if (tid) threadById.set(tid, t);
      }

      const mergedThreadIds = new Set();
      for (const tg of tmplRuns) {
        const thr = tg.threadId ? threadById.get(tg.threadId) : null;
        if (tg.threadId && thr) mergedThreadIds.add(tg.threadId);
        const tplId = tg.templateId || thr?.templateId || '';
        const tplLabel = tg.templateName || thr?.templateName || TEMPLATE_LABELS[tplId] || 'AI Template Video';
        const ytUrl = tg.youtubeUrl || thr?.youtubeUrl || '';
        const videoUrl = tg.videoUrl || thr?.videoUrl || '';
        const chTitle = thr?.channelTitle || tg.channelTitle || '';
        const topic = tg.topic || thr?.rawUserInput || '';
        const thumbUrl = tg.customThumbnailUrl || thr?.scenes?.[0]?.imageUrl || '';
        const rawStatus = String(thr?.status || tg.status || 'COMPLETED').toUpperCase();
        const uploadStatus = String(tg.uploadStatus || thr?.uploadStatus || (ytUrl ? 'UPLOADED' : '')).toUpperCase();

        const displayTitle = thr?.title || tg.title || topic || tplLabel;
        const cleanTopic = topic && topic !== displayTitle ? topic : '';
        const modeTag = tg.source === 'autopilot' ? '24h Autopilot' : '1-Click Run';
        const subParts = [
          (!displayTitle.toLowerCase().includes(tplLabel.toLowerCase().slice(0, 12)) ? tplLabel : modeTag),
          cleanTopic ? cleanTopic.slice(0, 95) : null,
          chTitle ? `Channel: ${chTitle}` : null
        ].filter(Boolean);

        activities.push({
          id: `tmpl-${tg.threadId || tg._id || tg.jobId}`,
          category: 'template',
          title: displayTitle,
          subtitle: subParts.join(' • '),
          topic,
          templateId: tplId,
          templateName: tplLabel,
          channelTitle: chTitle,
          youtubeUrl: ytUrl,
          videoUrl,
          thumbnailUrl: thumbUrl,
          creditCost: tg.creditCost ?? thr?.creditCost ?? null,
          uploadStatus: uploadStatus || null,
          status: uploadStatus === 'FAILED' ? 'UPLOAD_FAILED' : rawStatus,
          errorMessage: tg.errorMessage || thr?.errorMessage || thr?.detailedError || '',
          route: tg.threadId ? `dashboard/t/${tg.threadId}` : 'templates',
          timestamp: toMs(thr?.updatedAt || tg.updatedAt || tg.createdAt)
        });
      }

      for (const t of threads) {
        const tid = t.threadId || t.id;
        if (!tid || mergedThreadIds.has(tid)) continue;
        const isChat = t.mode === 'CHAT' || t.status === 'CHAT';
        if (isChat && seenChatIds.has(tid)) continue;
        const isTemplate = Boolean(t.templateId);
        const tplLabel = t.templateName || TEMPLATE_LABELS[t.templateId] || '';
        activities.push({
          id: `thread-${tid}`,
          category: isChat ? 'chat' : (isTemplate ? 'template' : 'video'),
          title: t.name || t.title || t.rawUserInput || (isChat ? 'Dashboard Chat' : (tplLabel || 'Viral Video Production')),
          subtitle: isChat
            ? `${(t.messages || []).length} messages • Dashboard Chat`
            : `${tplLabel ? `${tplLabel} • ` : ''}${t.language || 'English'} • ${t.visualStyleId || 'Cinematic'}${t.channelTitle ? ` • 📺 ${t.channelTitle}` : ''}${t.youtubeUrl ? ' • YouTube Live' : ''}`,
          topic: t.rawUserInput || '',
          templateId: t.templateId || '',
          channelTitle: t.channelTitle || '',
          youtubeUrl: t.youtubeUrl || '',
          videoUrl: t.videoUrl || '',
          thumbnailUrl: t.scenes?.[0]?.imageUrl || '',
          scenesCount: Array.isArray(t.scenes) ? t.scenes.length : 0,
          creditCost: t.creditCost ?? null,
          pinned: Boolean(t.pinned),
          status: (t.status || (isChat ? 'CHAT' : 'GENERATING')).toUpperCase(),
          errorMessage: t.errorMessage || t.detailedError || '',
          route: `dashboard/t/${tid}`,
          timestamp: toMs(t.updatedAt || t.createdAt)
        });
      }

      for (const th of thumbs) {
        const modelLabel = th.resolvedModel || th.modelId || 'Thumbnail AI';
        activities.push({
          id: `thumb-${th.taskId || th.jobId || th._id}`,
          category: 'thumbnail',
          title: th.prompt ? String(th.prompt).slice(0, 120) : (th.title || 'Ultra-HD YouTube Thumbnail'),
          subtitle: `${modelLabel}${th.providerUsed ? ` • ${th.providerUsed}` : ''}${th.resolution ? ` • ${th.resolution}` : ''}`,
          topic: th.prompt || '',
          model: modelLabel,
          provider: th.providerUsed || '',
          thumbnailUrl: th.resultUrl || '',
          creditCost: th.creditCost ?? null,
          status: (th.status || 'COMPLETED').toUpperCase(),
          errorMessage: th.errorMessage || '',
          route: 'thumbnails',
          timestamp: toMs(th.settledAt || th.updatedAt || th.createdAt)
        });
      }

      for (const st of stockJobs) {
        activities.push({
          id: `stock-${st.taskId || st.jobId || st._id}`,
          category: 'stock',
          title: st.topic || st.title || st.prompt || 'Stock Video Studio Render',
          subtitle: `Stock Studio${st.paragraphCount ? ` • ${st.paragraphCount} scenes` : ''}${st.durationSeconds ? ` • ${Math.round(st.durationSeconds)}s` : ''}`,
          topic: st.topic || st.prompt || '',
          youtubeUrl: st.youtubeUrl || '',
          videoUrl: st.videoUrl || '',
          creditCost: st.creditCost ?? null,
          status: (st.status || 'COMPLETED').toUpperCase(),
          errorMessage: st.errorMessage || '',
          route: 'basic-templates',
          timestamp: toMs(st.settledAt || st.updatedAt || st.createdAt)
        });
      }

      for (const ca of customActs) {
        activities.push({
          id: ca.id || `act-${ca._id}`,
          category: ca.category || 'export',
          title: ca.title,
          subtitle: ca.subtitle || 'Bang AI Studio Export',
          status: String(ca.status || 'COMPLETED').toUpperCase(),
          metadata: ca.metadata || null,
          route: ca.route || 'chat',
          timestamp: toMs(ca.timestamp || ca.createdAt)
        });
      }

      const refundedRefs = new Set(
        creditTxs
          .filter(t => /refund/i.test(t.type || '') && t.referenceId)
          .map(t => String(t.referenceId))
      );

      for (const tx of creditTxs) {
        const amt = Number(tx.amount ?? 0);
        const isRefund = /refund/i.test(tx.type || '');
        const isTopup = /topup|grant/i.test(tx.type || '');
        const isDebitReserve = tx.type === 'debit_reserve';
        const refWasRefunded = isDebitReserve && tx.referenceId && refundedRefs.has(String(tx.referenceId));
        const cleanTitle = humanizeFeature(tx.feature, tx.description);
        const typeLabel = refWasRefunded
          ? 'Charged (Auto-Refunded)'
          : (isDebitReserve ? 'Credits Used' : humanizeTxType(tx.type));
        const signedCredits = `${amt > 0 ? '+' : ''}${amt} Credits`;
        const reason = tx.metadata?.reason ? String(tx.metadata.reason) : '';
        activities.push({
          id: `tx-${tx.referenceId || tx._id}-${tx.type || ''}`,
          category: 'billing',
          title: cleanTitle,
          subtitle: `${typeLabel} • ${signedCredits}${tx.balanceAfter !== undefined && tx.balanceAfter !== null ? ` • Balance: ${tx.balanceAfter}` : ''}${reason ? ` • ${reason}` : ''}`,
          creditDelta: amt,
          balanceAfter: tx.balanceAfter ?? null,
          txType: tx.type || '',
          feature: tx.feature || '',
          referenceId: tx.referenceId || '',
          errorMessage: isRefund ? reason : '',
          status: isRefund ? 'REFUNDED' : (isTopup ? 'CREDITED' : (refWasRefunded ? 'REFUNDED' : 'SETTLED')),
          route: 'wallet',
          timestamp: toMs(tx.timestamp || tx.createdAt)
        });
      }

      const sortedAll = activities
        .filter(a => a.timestamp > 0)
        .sort((a, b) => b.timestamp - a.timestamp);

      // Compute exact credits used across all ledger debits (billing-engine records debits via debit_reserve)
      const debitedRefSeen = new Set();
      let ledgerSpent = 0;
      let ledgerRefunded = 0;
      let ledgerTopup = 0;
      for (const tx of creditTxs) {
        const amt = Number(tx.amount ?? 0);
        const tType = String(tx.type || '').toLowerCase();
        if (tType === 'debit_reserve' || tType === 'debit_commit' || amt < 0) {
          const refKey = String(tx.referenceId || tx._id || Math.random());
          if (!debitedRefSeen.has(refKey)) {
            debitedRefSeen.add(refKey);
            ledgerSpent += Math.abs(amt);
          }
        } else if (tType.includes('refund')) {
          ledgerRefunded += Math.abs(amt);
        } else if (tType.includes('topup') || tType.includes('grant')) {
          ledgerTopup += Math.abs(amt);
        }
      }

      const currentBalance = liveUserDoc
        ? (Math.max(0, Number(liveUserDoc.subscriptionCredits ?? 0)) + Math.max(0, Number(liveUserDoc.topupCredits ?? liveUserDoc.credits ?? 0)))
        : null;

      const summary = sortedAll.reduce((acc, a) => {
        acc.total += 1;
        acc.byCategory[a.category] = (acc.byCategory[a.category] || 0) + 1;
        if (a.pinned) acc.pinned += 1;
        if (a.youtubeUrl) acc.youtubePublished += 1;
        if (['COMPLETED', 'UPLOADED', 'PINNED', 'CREDITED', 'SETTLED'].includes(a.status)) acc.completed += 1;
        if (['FAILED', 'RENDER_FAILED', 'UPLOAD_FAILED', 'EXECUTION_TIMEOUT'].includes(a.status)) acc.failed += 1;
        return acc;
      }, {
        total: 0,
        byCategory: {},
        pinned: 0,
        youtubePublished: 0,
        completed: 0,
        failed: 0,
        creditsSpent: ledgerSpent,
        creditsRefunded: ledgerRefunded,
        creditsNetUsed: Math.max(0, ledgerSpent - ledgerRefunded),
        creditsTopup: ledgerTopup,
        currentBalance
      });

      return {
        statusCode: 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ success: true, activities: sortedAll.slice(0, limit), summary })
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

    // ─── MODE B: CONVERSATIONAL AI CHAT (Bang AI with Live Web Search & Native MCP Tools) ───────────
    if (mode === 'CHAT') {
      const reqOrigin = `https://${event.headers?.host || 'bangai.netlify.app'}`;
      const mcpInvoker = createMcpTurnInvoker({ db, rawToken: userToken, origin: reqOrigin });
      const syncOut = await runSyncChatRequest(db, {
        userId: resolvedUserId,
        userEmail: resolvedEmail,
        body: payload,
        mcpInvoker,
        defaultSource: payload?.source || (threadId ? 'dashboard' : 'chat_node'),
        totalBudgetMs: 9200
      });
      return {
        statusCode: syncOut.statusCode || 200,
        headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
        body: JSON.stringify(syncOut.parsed)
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
    let userSettingsFallback = {};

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
          userSettingsFallback = (userDoc.settings && typeof userDoc.settings === 'object') ? userDoc.settings : {};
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
    const resolvedVoiceModel = resolveVoiceModel(
      rawSettings.voiceModel || rawSettings.model || userSettingsFallback.voiceModel,
      rawSettings.voiceProvider || settings.elevenLabsVoiceId || settings.voiceId || userSettingsFallback.voiceId
    );
    const resolvedEnableAudioTags = parseAudioTagsFlag(
      rawSettings.enableAudioTags !== undefined
        ? rawSettings.enableAudioTags
        : (rawSettings.audioTags !== undefined ? rawSettings.audioTags : userSettingsFallback.enableAudioTags),
      true
    );
    const n8nPayload = {
      prompt: message.trim(),
      rawUserInput: message.trim(),
      voiceId: settings.voiceId || 'adam',
      elevenLabsVoiceId: settings.elevenLabsVoiceId || '',
      voiceProvider: resolvedVoiceModel === 'azure' ? 'azure' : 'elevenlabs',
      voiceModel: resolvedVoiceModel,
      enableAudioTags: resolvedEnableAudioTags,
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
      subtitleSettings: sanitizeSubtitleSettingsObject(settings.subtitleSettings) || null,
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
                voiceProvider: n8nPayload.voiceProvider,
                voiceModel: n8nPayload.voiceModel,
                enableAudioTags: n8nPayload.enableAudioTags,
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
