// Netlify Function: oauth-mcp
// OAuth 2.1 + RFC 7591 Dynamic Client Registration + RFC 9728 / RFC 8414 Metadata
// Enables 1-click "Add to Claude.ai", Google Gemini Custom MCP, and ChatGPT Connectors.

import crypto from 'node:crypto';
import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
import {
  findUserByIdentity,
  assertUserActive,
  getBillingConfig,
  resolveUserPlanId,
  getPlanMeta,
  ALL_API_SCOPES
} from './lib/billing-engine.js';

function resolveOrigin(event) {
  const proto = String(event.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(event.headers?.host || 'bangai.netlify.app').split(',')[0].trim();
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return 'https://bangai.netlify.app';
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

function hashOAuthToken(raw) {
  return crypto.createHash('sha256').update(String(raw || '').trim()).digest('hex');
}

function parseFormOrJsonBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : String(event.body);
  const ct = String(event.headers?.['content-type'] || event.headers?.['Content-Type'] || '').toLowerCase();
  if (ct.includes('application/x-www-form-urlencoded') || (!raw.trim().startsWith('{') && raw.includes('='))) {
    const sp = new URLSearchParams(raw);
    const out = {};
    for (const [k, v] of sp.entries()) out[k] = v;
    return out;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function isAllowedRedirectUri(rawUri) {
  if (!rawUri || typeof rawUri !== 'string') return false;
  try {
    const u = new URL(rawUri);
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]')) return true;
    // Allow desktop editor custom callback schemes (Cursor / VS Code / Claude Desktop)
    if (['cursor:', 'vscode:', 'claude:', 'windsurf:'].includes(u.protocol)) return true;
    return false;
  } catch {
    return false;
  }
}

function isKnownTrustedRedirectHost(rawUri) {
  try {
    const u = new URL(rawUri);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    return /(?:^|\.)(?:claude\.ai|anthropic\.com|chatgpt\.com|openai\.com|googleusercontent\.com|gemini\.google\.com|google\.com|cursor\.sh|codeium\.com|windsurf\.com|n8n\.cloud|n8n\.io|bangai\.netlify\.app)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

function verifyPkceS256(verifier, expectedChallenge) {
  if (!verifier || !expectedChallenge) return false;
  const computed = crypto.createHash('sha256').update(String(verifier)).digest('base64url');
  const a = Buffer.from(computed);
  const b = Buffer.from(String(expectedChallenge));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

let oauthIndexesReady = false;
async function ensureOAuthIndexes(db) {
  if (!db || oauthIndexesReady || typeof db.collection !== 'function') return;
  try {
    await Promise.all([
      db.collection('oauth_codes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {}),
      db.collection('oauth_tokens').createIndex({ accessTokenHash: 1 }, { unique: true }).catch(() => {}),
      db.collection('oauth_tokens').createIndex({ refreshTokenHash: 1 }).catch(() => {})
    ]);
    oauthIndexesReady = true;
  } catch {}
}

export const handler = async (event) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: cors, body: '' };
  }

  const origin = resolveOrigin(event);
  const query = event.queryStringParameters || {};
  const pathStr = String(event.path || '');
  let action = String(query.action || '').trim();
  if (!action) {
    if (pathStr.includes('oauth-protected-resource')) action = 'protected-resource';
    else if (pathStr.includes('oauth-authorization-server') || pathStr.includes('openid-configuration')) action = 'authorization-server';
    else if (pathStr.endsWith('/register')) action = 'register';
    else if (pathStr.endsWith('/token')) action = 'token';
    else if (pathStr.endsWith('/revoke')) action = 'revoke';
  }

  // ── 1) RFC 9728 Protected Resource Metadata ────────────────────────────────
  if (action === 'protected-resource') {
    return {
      statusCode: 200,
      headers: { ...cors, 'Cache-Control': 'public, max-age=300' },
      body: JSON.stringify({
        resource: `${origin}/mcp`,
        authorization_servers: [origin],
        bearer_methods_supported: ['header'],
        scopes_supported: ['mcp:read', 'mcp:tools', ...ALL_API_SCOPES],
        resource_name: 'Bang AI Studio & Video Automation MCP',
        resource_documentation: `${origin}/docs/mcp-overview`
      })
    };
  }

  // ── 2) RFC 8414 Authorization Server Metadata ──────────────────────────────
  if (action === 'authorization-server') {
    return {
      statusCode: 200,
      headers: { ...cors, 'Cache-Control': 'public, max-age=300' },
      body: JSON.stringify({
        issuer: origin,
        authorization_endpoint: `${origin}/oauth/authorize`,
        token_endpoint: `${origin}/oauth/token`,
        registration_endpoint: `${origin}/oauth/register`,
        revocation_endpoint: `${origin}/oauth/revoke`,
        scopes_supported: ['mcp:read', 'mcp:tools', 'offline_access', ...ALL_API_SCOPES],
        response_types_supported: ['code'],
        response_modes_supported: ['query'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
        code_challenge_methods_supported: ['S256'],
        client_id_metadata_document_supported: true,
        service_documentation: `${origin}/docs/mcp-overview`
      })
    };
  }

  const db = await getDb();
  if (!db) {
    return { statusCode: 503, headers: cors, body: JSON.stringify({ error: 'server_error', error_description: 'Database unavailable.' }) };
  }
  await ensureOAuthIndexes(db);

  // ── 3) RFC 7591 Dynamic Client Registration ────────────────────────────────
  if (action === 'register' && event.httpMethod === 'POST') {
    const body = parseFormOrJsonBody(event);
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter(isAllowedRedirectUri) : [];
    if (redirectUris.length === 0) {
      return {
        statusCode: 400,
        headers: cors,
        body: JSON.stringify({ error: 'invalid_redirect_uri', error_description: 'At least one valid https or localhost redirect_uri is required.' })
      };
    }

    const clientId = `bg_client_${crypto.randomBytes(12).toString('hex')}`;
    const authMethod = String(body.token_endpoint_auth_method || 'none');
    const needsSecret = authMethod === 'client_secret_post' || authMethod === 'client_secret_basic';
    const clientSecret = needsSecret ? `bg_csec_${crypto.randomBytes(20).toString('hex')}` : undefined;
    const clientName = String(body.client_name || 'AI Assistant Connector').trim().slice(0, 80);

    await db.collection('oauth_clients').insertOne({
      _id: clientId,
      clientId,
      ...(clientSecret ? { clientSecretHash: hashOAuthToken(clientSecret) } : {}),
      clientName,
      redirectUris,
      grantTypes: Array.isArray(body.grant_types) ? body.grant_types : ['authorization_code', 'refresh_token'],
      responseTypes: Array.isArray(body.response_types) ? body.response_types : ['code'],
      tokenEndpointAuthMethod: authMethod,
      scope: String(body.scope || 'mcp:read mcp:tools'),
      createdAt: new Date().toISOString()
    });

    return {
      statusCode: 201,
      headers: cors,
      body: JSON.stringify({
        client_id: clientId,
        ...(clientSecret ? { client_secret: clientSecret, client_secret_expires_at: 0 } : {}),
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: clientName,
        redirect_uris: redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: authMethod
      })
    };
  }

  // ── 4) Client Lookup for Consent UI ────────────────────────────────────────
  if (action === 'client-info' && event.httpMethod === 'GET') {
    const clientId = String(query.client_id || '').trim();
    const redirectUri = String(query.redirect_uri || '').trim();
    const doc = clientId ? await db.collection('oauth_clients').findOne({ clientId }) : null;
    if (doc) {
      const redirectOk = redirectUri ? doc.redirectUris.includes(redirectUri) : true;
      return {
        statusCode: 200,
        headers: cors,
        body: JSON.stringify({
          ok: redirectOk,
          clientName: doc.clientName,
          clientId: doc.clientId,
          redirectValid: redirectOk,
          trusted: true
        })
      };
    }

    // Support URL-based CIMD or pre-recognized AI platform callbacks
    const fallbackValid = isAllowedRedirectUri(redirectUri) && isKnownTrustedRedirectHost(redirectUri);
    let derivedName = 'External AI Client';
    try {
      const host = new URL(redirectUri).hostname;
      if (host.includes('claude.ai')) derivedName = 'Claude.ai';
      else if (host.includes('chatgpt.com') || host.includes('openai.com')) derivedName = 'ChatGPT';
      else if (host.includes('google')) derivedName = 'Google Gemini';
      else if (host.includes('cursor')) derivedName = 'Cursor';
    } catch {}

    return {
      statusCode: 200,
      headers: cors,
      body: JSON.stringify({
        ok: fallbackValid,
        clientName: derivedName,
        clientId: clientId || 'public_mcp_client',
        redirectValid: fallbackValid,
        trusted: fallbackValid
      })
    };
  }

  // ── 5) Issue Authorization Code from Verified Consent Screen ───────────────
  if (action === 'authorize' && event.httpMethod === 'POST') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = verifyToken(bearer);
    if (!verified) {
      return { statusCode: 401, headers: cors, body: JSON.stringify({ error: 'unauthorized', error_description: 'Please sign in to Bang AI first.' }) };
    }

    const userDoc = await findUserByIdentity(db, {
      userId: verified.userId || verified.id,
      email: (verified.email || '').toLowerCase()
    });
    if (!userDoc) {
      return { statusCode: 404, headers: cors, body: JSON.stringify({ error: 'user_not_found' }) };
    }
    const activeCheck = assertUserActive(userDoc);
    if (!activeCheck.ok) {
      return { statusCode: 403, headers: cors, body: JSON.stringify({ error: 'access_denied', error_description: activeCheck.message }) };
    }

    const body = parseFormOrJsonBody(event);
    const clientId = String(body.client_id || '').trim();
    const redirectUri = String(body.redirect_uri || '').trim();
    const codeChallenge = String(body.code_challenge || '').trim();
    const challengeMethod = String(body.code_challenge_method || 'S256').toUpperCase();
    const state = String(body.state || '');
    const requestedScope = String(body.scope || 'mcp:read mcp:tools');

    if (!isAllowedRedirectUri(redirectUri)) {
      return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_redirect_uri', error_description: 'Invalid OAuth callback URL.' }) };
    }

    const clientDoc = clientId ? await db.collection('oauth_clients').findOne({ clientId }) : null;
    if (clientDoc) {
      if (!clientDoc.redirectUris.includes(redirectUri)) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_redirect_uri', error_description: 'Redirect URI does not match registered client.' }) };
      }
    } else if (!isKnownTrustedRedirectHost(redirectUri)) {
      return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'unregistered_client', error_description: 'OAuth client must register dynamically or use an approved AI connector callback.' }) };
    }

    if (codeChallenge && challengeMethod !== 'S256') {
      return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_request', error_description: 'Only S256 PKCE is supported.' }) };
    }

    const code = `bg_code_${crypto.randomBytes(20).toString('hex')}`;
    const uid = userDoc.id || String(userDoc._id);
    const uEmail = String(userDoc.email || '').toLowerCase();
    const cfg = await getBillingConfig(db);
    const planId = resolveUserPlanId(userDoc);
    const planMeta = getPlanMeta(cfg, planId);

    await db.collection('oauth_codes').insertOne({
      _id: code,
      codeHash: hashOAuthToken(code),
      clientId: clientId || 'trusted_connector',
      clientName: clientDoc?.clientName || body.client_name || 'Connected AI Assistant',
      userId: uid,
      userEmail: uEmail,
      redirectUri,
      codeChallenge: codeChallenge || null,
      scope: requestedScope,
      planAtAuth: planMeta.name,
      used: false,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    });

    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    if (state) target.searchParams.set('state', state);

    return {
      statusCode: 200,
      headers: cors,
      body: JSON.stringify({ ok: true, redirectTo: target.toString() })
    };
  }

  // ── 6) Token Exchange & Refresh (POST /oauth/token) ────────────────────────
  if (action === 'token' && event.httpMethod === 'POST') {
    const body = parseFormOrJsonBody(event);
    const grantType = String(body.grant_type || '').trim();

    let clientId = String(body.client_id || '').trim();
    let clientSecret = String(body.client_secret || '').trim();
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    if (authHeader.startsWith('Basic ')) {
      try {
        const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf8');
        const idx = decoded.indexOf(':');
        if (idx > -1) {
          clientId = clientId || decodeURIComponent(decoded.slice(0, idx));
          clientSecret = clientSecret || decodeURIComponent(decoded.slice(idx + 1));
        }
      } catch {}
    }

    if (grantType === 'authorization_code') {
      const code = String(body.code || '').trim();
      const redirectUri = String(body.redirect_uri || '').trim();
      const codeVerifier = String(body.code_verifier || '').trim();
      if (!code) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_request', error_description: 'Missing authorization code.' }) };
      }

      const codeHash = hashOAuthToken(code);
      const claimed = await db.collection('oauth_codes').findOneAndUpdate(
        { codeHash, used: { $ne: true }, expiresAt: { $gt: new Date() } },
        { $set: { used: true, usedAt: new Date().toISOString() } },
        { returnDocument: 'before' }
      );
      const doc = claimed?.value !== undefined ? claimed.value : claimed;
      if (!doc) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_grant', error_description: 'Authorization code is invalid, expired, or already used.' }) };
      }

      if (redirectUri && doc.redirectUri !== redirectUri) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_grant', error_description: 'redirect_uri mismatch.' }) };
      }
      if (doc.codeChallenge && !verifyPkceS256(codeVerifier, doc.codeChallenge)) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_grant', error_description: 'PKCE code_verifier verification failed.' }) };
      }

      const accessToken = `bgm_at_${crypto.randomBytes(24).toString('hex')}`;
      const refreshToken = `bgm_rt_${crypto.randomBytes(24).toString('hex')}`;
      const now = new Date();
      const expiresIn = 7 * 24 * 60 * 60;

      await db.collection('oauth_tokens').insertOne({
        _id: `tok_${crypto.randomBytes(8).toString('hex')}`,
        accessTokenHash: hashOAuthToken(accessToken),
        refreshTokenHash: hashOAuthToken(refreshToken),
        userId: doc.userId,
        userEmail: doc.userEmail,
        clientId: clientId || doc.clientId,
        clientName: doc.clientName || 'Connected AI Assistant',
        scope: doc.scope || 'mcp:read mcp:tools',
        revokedAt: null,
        expiresAt: new Date(now.getTime() + expiresIn * 1000),
        refreshExpiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
        lastUsedAt: null,
        createdAt: now.toISOString()
      });

      return {
        statusCode: 200,
        headers: cors,
        body: JSON.stringify({
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: refreshToken,
          scope: doc.scope || 'mcp:read mcp:tools'
        })
      };
    }

    if (grantType === 'refresh_token') {
      const refreshToken = String(body.refresh_token || '').trim();
      if (!refreshToken) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_request', error_description: 'Missing refresh_token.' }) };
      }
      const existing = await db.collection('oauth_tokens').findOne({
        refreshTokenHash: hashOAuthToken(refreshToken),
        revokedAt: null,
        refreshExpiresAt: { $gt: new Date() }
      });
      if (!existing) {
        return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_grant', error_description: 'Refresh token invalid or revoked.' }) };
      }

      const nextAccess = `bgm_at_${crypto.randomBytes(24).toString('hex')}`;
      const nextRefresh = `bgm_rt_${crypto.randomBytes(24).toString('hex')}`;
      const expiresIn = 7 * 24 * 60 * 60;
      await db.collection('oauth_tokens').updateOne(
        { _id: existing._id },
        {
          $set: {
            accessTokenHash: hashOAuthToken(nextAccess),
            refreshTokenHash: hashOAuthToken(nextRefresh),
            expiresAt: new Date(Date.now() + expiresIn * 1000),
            lastUsedAt: new Date().toISOString()
          }
        }
      );

      return {
        statusCode: 200,
        headers: cors,
        body: JSON.stringify({
          access_token: nextAccess,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: nextRefresh,
          scope: existing.scope || 'mcp:read mcp:tools'
        })
      };
    }

    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'unsupported_grant_type' }) };
  }

  // ── 7) Revoke & Connected Apps Management ──────────────────────────────────
  if (action === 'revoke' && event.httpMethod === 'POST') {
    const body = parseFormOrJsonBody(event);
    const token = String(body.token || '').trim();
    if (token) {
      const th = hashOAuthToken(token);
      await db.collection('oauth_tokens').updateMany(
        { $or: [{ accessTokenHash: th }, { refreshTokenHash: th }] },
        { $set: { revokedAt: new Date().toISOString() } }
      ).catch(() => {});
    }
    return { statusCode: 200, headers: cors, body: JSON.stringify({ revoked: true }) };
  }

  if (action === 'connections') {
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = verifyToken(bearer);
    if (!verified) return { statusCode: 401, headers: cors, body: JSON.stringify({ success: false, error: 'UNAUTHORIZED' }) };
    const uid = String(verified.userId || verified.id || '');

    if (event.httpMethod === 'GET') {
      const docs = await db.collection('oauth_tokens')
        .find({ userId: uid, revokedAt: null })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray();
      return {
        statusCode: 200,
        headers: cors,
        body: JSON.stringify({
          success: true,
          connections: docs.map(d => ({
            id: String(d._id),
            clientName: d.clientName || 'AI Assistant',
            scope: d.scope || '',
            createdAt: d.createdAt,
            lastUsedAt: d.lastUsedAt || null
          }))
        })
      };
    }

    if (event.httpMethod === 'POST' || event.httpMethod === 'DELETE') {
      const body = parseFormOrJsonBody(event);
      const id = String(query.id || body.id || '').trim();
      await db.collection('oauth_tokens').updateOne(
        { _id: id, userId: uid },
        { $set: { revokedAt: new Date().toISOString() } }
      );
      return { statusCode: 200, headers: cors, body: JSON.stringify({ success: true }) };
    }
  }

  return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'invalid_request' }) };
};
