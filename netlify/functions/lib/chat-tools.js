// Server-Side Agentic Tool Executor (Node.js Netlify Functions + MongoDB)
// Handles studio-aware tools (`get_user_studio_context`) and delegates web/launch tools
// cleanly to shared pure-ESM `web-tools.js` with zero duplicated search/fetch logic.

import { findUserByIdentity, resolveUserPlanId, getUserCreditBuckets } from './billing-engine.js';
import {
  AGENTIC_TOOL_DEFS,
  filterEnabledToolDefs,
  executeWebSearch,
  executeFetchWebpage,
  buildStudioLaunchResult,
  summarizeToolArgs
} from '../../edge-functions/lib/web-tools.js';

export {
  AGENTIC_TOOL_DEFS,
  filterEnabledToolDefs,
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

export async function executeServerTool({ db, userId, userEmail, name, args = {} }) {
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
  if (toolName === 'get_user_studio_context') {
    const data = await getUserStudioContextTool(db, { userId, userEmail, scope: parsedArgs.scope || 'all' });
    return { ok: Boolean(data.ok), data };
  }
  if (toolName === 'prepare_studio_launch') {
    const data = buildStudioLaunchResult(parsedArgs);
    return { ok: true, data, launchCard: data.launchCard };
  }
  return { ok: false, data: { error: `Unknown tool "${toolName}"` } };
}
