// Netlify Function: billing
// Path: /.netlify/functions/billing
// Public pricing catalog + authenticated user billing summary, promo estimator,
// Developer API key CRUD (bg_live_...), and live HMAC-signed webhook test pings.

import crypto from 'crypto';
import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
import {
  PLAN_ORDER,
  getBillingConfig,
  getPlanMeta,
  resolveUserPlanId,
  getUserUsageSummary,
  createUserApiKey,
  revokeUserApiKey,
  listUserApiKeys,
  deliverDeveloperWebhook,
  findUserByIdentity,
  assertUserActive
} from './lib/billing-engine.js';

export const handler = async (event) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: '' };
  }

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      body = {};
    }
  }

  const query = event.queryStringParameters || {};
  const action = String(query.action || body.action || 'catalog').trim();

  try {
    const db = await getDb();
    if (!db) {
      return { statusCode: 503, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'DATABASE_UNAVAILABLE' }) };
    }

    // 1) PUBLIC PRICING & FEATURES CATALOG (No PII / No secrets)
    if (action === 'catalog') {
      const cfg = await getBillingConfig(db);
      const plans = PLAN_ORDER.map((id) => cfg.plans?.[id]).filter(Boolean);
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          enforcementMode: cfg.enforcementMode || 'shadow',
          globalPromoMultiplier: Number(cfg.globalPromoMultiplier ?? 1),
          freeSignupCredits: Number(cfg.freeSignupCredits ?? 90),
          plans,
          topupPacks: Array.isArray(cfg.topupPacks) ? cfg.topupPacks.filter(p => p.active !== false) : [],
          features: cfg.features || {},
          paymentGatewayReady: false,
          paymentNote: 'Automated Razorpay / Stripe / USDT payment gateway checkout will be enabled next. Contact Admin for manual tier or top-up activation.'
        })
      };
    }

    // 2) PROMO CODE & PRICE ESTIMATOR (INR / USD / USDT)
    if (action === 'estimate-checkout') {
      const cfg = await getBillingConfig(db);
      const currency = ['INR', 'USD', 'USDT'].includes(String(body.currency || '').toUpperCase())
        ? String(body.currency).toUpperCase()
        : 'INR';
      const itemType = body.itemType === 'topup' ? 'topup' : 'plan';
      const itemId = String(body.itemId || 'starter').trim();
      const cycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';
      const codeInput = String(body.promoCode || '').trim().toUpperCase();

      let baseAmount = 0;
      let baseCredits = 0;
      let tierBonusCredits = 0;
      let topupBonusPercent = 0;
      let itemName = '';

      // Optional authenticated user context so topupBonusPercent reflects their real tier
      const optAuthHeader = event.headers?.authorization || event.headers?.Authorization || '';
      const optBearer = optAuthHeader.startsWith('Bearer ') ? optAuthHeader.slice(7).trim() : '';
      const optVerified = optBearer ? verifyToken(optBearer) : null;
      if (optVerified) {
        const optUser = await findUserByIdentity(db, {
          userId: String(optVerified.userId || optVerified.id || ''),
          email: String(optVerified.email || '').toLowerCase()
        });
        if (optUser) {
          const userPlan = getPlanMeta(cfg, resolveUserPlanId(optUser));
          topupBonusPercent = Math.max(0, Number(userPlan?.topupBonusPercent || 0));
        }
      }

      if (itemType === 'topup') {
        const pack = (cfg.topupPacks || []).find(p => p.id === itemId && p.active !== false);
        if (!pack) {
          return { statusCode: 404, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'Top-up pack not found or inactive' }) };
        }
        baseAmount = Number(pack.pricing?.[currency] ?? pack.pricing?.USD ?? 0);
        baseCredits = Number(pack.credits || 0);
        tierBonusCredits = Math.round(baseCredits * (topupBonusPercent / 100));
        itemName = pack.name;
      } else {
        const plan = cfg.plans?.[itemId];
        if (!plan || plan.active === false) {
          return { statusCode: 404, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'Plan not found or inactive' }) };
        }
        const priceObj = plan.pricing?.[currency] || plan.pricing?.USD || { monthly: 0, annualMonthly: 0 };
        baseAmount = cycle === 'annual' ? Number(priceObj.annualMonthly || 0) * 12 : Number(priceObj.monthly || 0);
        baseCredits = Number(plan.monthlyCredits || plan.signupBonusCredits || 0);
        itemName = plan.name;
      }

      let appliedPromo = null;
      let discountPercent = 0;
      let bonusCredits = 0;
      if (codeInput) {
        const foundPromo = (cfg.promoCodes || []).find(p => String(p.code || '').toUpperCase() === codeInput && p.active !== false);
        if (!foundPromo) {
          return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'INVALID_PROMO', message: `Promo code "${codeInput}" is invalid or inactive.` }) };
        }
        if (foundPromo.expiresAt) {
          const expMs = new Date(foundPromo.expiresAt).getTime();
          if (isFinite(expMs) && Date.now() > expMs) {
            return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'PROMO_EXPIRED', message: `Promo code "${codeInput}" has expired.` }) };
          }
        }
        if (foundPromo.currencyScope && String(foundPromo.currencyScope).toUpperCase() !== 'ALL' && String(foundPromo.currencyScope).toUpperCase() !== currency) {
          return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'PROMO_CURRENCY_MISMATCH', message: `Promo "${codeInput}" is valid only for ${String(foundPromo.currencyScope).toUpperCase()} checkouts.` }) };
        }
        if (Array.isArray(foundPromo.applicablePlans) && foundPromo.applicablePlans.length > 0 && !foundPromo.applicablePlans.includes(itemId)) {
          return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'PROMO_NOT_APPLICABLE', message: `Promo "${codeInput}" does not apply to ${itemName}.` }) };
        }
        if (foundPromo.maxUses && Number(foundPromo.usedCount || 0) >= Number(foundPromo.maxUses)) {
          return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'PROMO_EXHAUSTED', message: `Promo code "${codeInput}" has reached its redemption limit.` }) };
        }
        discountPercent = Math.min(100, Math.max(0, Number(foundPromo.discountPercent || 0)));
        bonusCredits = Math.max(0, Number(foundPromo.bonusCredits || 0));
        appliedPromo = { code: foundPromo.code, discountPercent, bonusCredits };
      }

      const finalAmount = Math.max(0, Number((baseAmount * (1 - discountPercent / 100)).toFixed(currency === 'INR' ? 0 : 2)));
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          itemType,
          itemId,
          itemName,
          currency,
          billingCycle: itemType === 'plan' ? cycle : 'one_time',
          baseAmount,
          finalAmount,
          baseCredits,
          tierBonusCredits,
          topupBonusPercent,
          bonusCredits,
          totalCredits: baseCredits + tierBonusCredits + bonusCredits,
          appliedPromo,
          paymentGatewayReady: false,
          message: 'Preview calculated. Automated payment gateway checkout is coming next — Admin can apply this tier or credit pack directly from Billing Control.'
        })
      };
    }

    // All remaining endpoints require verified user JWT
    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verifiedUser = verifyToken(bearer || body.token || '');
    if (!verifiedUser) {
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to access billing & developer keys.' })
      };
    }

    const uid = String(verifiedUser.userId || verifiedUser.id || '');
    const email = String(verifiedUser.email || '').toLowerCase();
    const userDoc = await findUserByIdentity(db, { userId: uid, email });
    if (!userDoc) {
      return { statusCode: 404, headers: corsHeaders, body: JSON.stringify({ success: false, error: 'USER_NOT_FOUND' }) };
    }
    const activeCheck = assertUserActive(userDoc);
    if (!activeCheck.ok) {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
      };
    }
    const resolvedUid = userDoc.id || String(userDoc._id);

    // 3) USER LIVE USAGE SUMMARY + CREDIT LEDGER
    if (action === 'summary') {
      const summary = await getUserUsageSummary(db, { userId: resolvedUid, email });
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, ...summary })
      };
    }

    // 4) DEVELOPER API KEYS CRUD (Starter+)
    if (action === 'api-keys') {
      const keys = await listUserApiKeys(db, resolvedUid);
      return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ success: true, keys }) };
    }

    if (action === 'create-api-key' && event.httpMethod === 'POST') {
      const created = await createUserApiKey(db, {
        userId: resolvedUid,
        email,
        name: body.name || 'Production Key',
        scopes: Array.isArray(body.scopes) ? body.scopes : null
      });
      if (!created.ok) {
        return { statusCode: created.statusCode || 403, headers: corsHeaders, body: JSON.stringify({ success: false, ...created }) };
      }
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          apiKey: created.apiKey,
          keyMeta: created.keyMeta,
          keys: created.keys,
          message: 'Developer API key created. Copy it now — it will never be displayed again.'
        })
      };
    }

    if ((action === 'revoke-api-key' || action === 'delete-api-key') && (event.httpMethod === 'POST' || event.httpMethod === 'DELETE')) {
      const keyId = query.keyId || body.keyId;
      const rev = await revokeUserApiKey(db, { userId: resolvedUid, keyId });
      if (!rev.ok) {
        return { statusCode: rev.statusCode || 400, headers: corsHeaders, body: JSON.stringify({ success: false, ...rev }) };
      }
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, revokedKeyId: keyId, keys: rev.keys })
      };
    }

    // 5) REAL WEBHOOK SECRET ROTATION & PING TEST
    if (action === 'rotate-webhook-secret' && event.httpMethod === 'POST') {
      const nextSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
      await db.collection('users').updateOne(
        { _id: userDoc._id },
        {
          $set: {
            'settings.webhookSecret': nextSecret,
            updatedAt: new Date().toISOString()
          }
        }
      );
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          webhookSecret: nextSecret,
          message: 'Generated fresh HMAC-SHA256 webhook signing secret.'
        })
      };
    }

    if (action === 'test-webhook' && event.httpMethod === 'POST') {
      const delivery = await deliverDeveloperWebhook(db, {
        userId: resolvedUid,
        email,
        eventName: 'bangai.webhook.test',
        payload: {
          message: 'Live Bang AI Cloud Event Webhook verification ping',
          userId: resolvedUid,
          timestamp: new Date().toISOString()
        },
        explicitWebhookUrl: body.webhookUrl || null,
        overrideSecret: body.webhookSecret || null,
        testMode: true
      });
      return {
        statusCode: delivery.ok ? 200 : (delivery.statusCode && delivery.statusCode >= 400 ? delivery.statusCode : 400),
        headers: corsHeaders,
        body: JSON.stringify({
          success: Boolean(delivery.ok),
          ...delivery
        })
      };
    }

    if (action === 'webhook-logs') {
      const logs = await db.collection('webhook_deliveries')
        .find({ userId: resolvedUid })
        .sort({ createdAt: -1 })
        .limit(25)
        .toArray()
        .catch(() => []);
      const s = userDoc.settings || {};
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          webhookUrl: s.webhookUrl || '',
          webhookSecret: s.webhookSecret || '',
          webhookEvents: Array.isArray(s.webhookEvents) ? s.webhookEvents : ['job.completed', 'job.failed'],
          logs: logs.map(l => ({
            id: String(l._id || ''),
            event: l.event || '',
            targetUrl: l.targetUrl || '',
            statusCode: l.statusCode ?? 0,
            ok: Boolean(l.ok),
            latencyMs: l.latencyMs ?? 0,
            testMode: Boolean(l.testMode),
            createdAt: l.createdAt || null
          }))
        })
      };
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ success: false, error: `Unknown billing action: ${action}` })
    };
  } catch (err) {
    console.error('[billing.js] Error:', err);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ success: false, error: err.message || 'Internal billing server error' })
    };
  }
};
