// Shared JWT Authorization Header extractor for Bang AI Netlify Functions
import { verifyToken } from '../google-oauth.js';
import { findUserByIdentity } from './billing-engine.js';

export function extractBearerToken(event) {
  const hdrs = event?.headers || {};
  const raw = hdrs.authorization || hdrs.Authorization || '';
  if (!raw) return '';
  return String(raw).replace(/^Bearer\s+/i, '').trim();
}

/**
 * Verifies the Bearer JWT from an incoming Netlify Function event.
 * Optionally confirms identity via MongoDB when db is passed.
 * Returns `{ userId, id, email, role, userDoc }` or `null`.
 */
export async function extractUserFromAuthHeader(event, db = null) {
  const token = extractBearerToken(event);
  if (!token) return null;

  const decoded = verifyToken(token);
  if (!decoded) return null;

  const userId = decoded.userId || decoded.id || decoded.sub || null;
  const email = decoded.email ? String(decoded.email).toLowerCase() : null;
  if (!userId && !email) return null;

  let userDoc = null;
  if (db) {
    userDoc = await findUserByIdentity(db, { userId, email }).catch(() => null);
  }

  return {
    userId: String(userDoc?.id || userDoc?._id || userId),
    id: String(userDoc?.id || userDoc?._id || userId),
    email: String(userDoc?.email || email || '').toLowerCase(),
    role: userDoc?.role || decoded.role || 'user',
    userDoc
  };
}
