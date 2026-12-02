// Netlify Function: terminate-execution
// Path: /.netlify/functions/terminate-execution
// Instantly terminates n8n Cloud execution and cancels active website generation

import { getDb } from './db.js';
import { verifyToken } from './google-oauth.js';
import { reconcileGenerationRefund, getBillingConfig, assertUserActive, findUserByIdentity } from './lib/billing-engine.js';

export const handler = async (event, context) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
      },
      body: ''
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/json'
  };

  try {
    const payload = JSON.parse(event.body || '{}');
    const { threadId, sessionId, approveUrl, reason = 'Creator clicked Stop / Terminate' } = payload;
    const now = new Date();
    const webhookSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';

    const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
    const userToken = authHeader.replace(/^Bearer\s+/i, '').trim() || payload.token;
    const authUser = verifyToken(userToken);
    if (!authUser) {
      return {
        statusCode: 401,
        headers: CORS,
        body: JSON.stringify({ success: false, error: 'UNAUTHORIZED', message: 'Please sign in to cancel generations.' })
      };
    }

    console.log(`[Netlify Terminate] Terminating execution for thread: ${threadId}, reason: "${reason}"`);

    let db = null;
    let effectiveApproveUrl = approveUrl;
    let threadDoc = null;

    try {
      db = await getDb();
      if (db && typeof db.collection === 'function') {
        const userDoc = await findUserByIdentity(db, {
          userId: authUser.userId || authUser.id,
          email: (authUser.email || '').toLowerCase()
        });
        if (userDoc) {
          const activeCheck = assertUserActive(userDoc);
          if (!activeCheck.ok) {
            return {
              statusCode: 403,
              headers: CORS,
              body: JSON.stringify({ success: false, error: activeCheck.error, message: activeCheck.message })
            };
          }
        }
      }

      if (!effectiveApproveUrl && threadId && db) {
        threadDoc = await db.collection('threads').findOne({ threadId });
        if (threadDoc) {
          const reqUid = authUser.userId || authUser.id;
          const reqEmail = (authUser.email || '').toLowerCase();
          const isAdmin = authUser.role === 'admin' || authUser.role === 'master_admin';
          const ownerMatch = (threadDoc.userId && reqUid && threadDoc.userId === reqUid) ||
                             (threadDoc.userEmail && reqEmail && threadDoc.userEmail.toLowerCase() === reqEmail);
          if (!isAdmin && (threadDoc.userId || threadDoc.userEmail) && !ownerMatch) {
            return {
              statusCode: 403,
              headers: CORS,
              body: JSON.stringify({ success: false, error: 'FORBIDDEN', message: 'You do not own this generation thread.' })
            };
          }
          effectiveApproveUrl = threadDoc.approveUrl || threadDoc.resumeUrl || threadDoc.story?.approveUrl || threadDoc.story?.resumeUrl || threadDoc.cancelUrl;
        }
      } else if (threadId && db) {
        threadDoc = await db.collection('threads').findOne({ threadId });
      }
    } catch (e) {}

    // 1. If an active n8n resume webhook exists, send cancellation signal
    if (effectiveApproveUrl) {
      try {
        const sep = effectiveApproveUrl.includes('?') ? '&' : '?';
        const cancelTarget = effectiveApproveUrl.includes('approval=')
          ? effectiveApproveUrl.replace(/approval=[^&]+/, 'approval=no&action=CANCEL')
          : `${effectiveApproveUrl}${sep}approval=no&action=CANCEL`;

        console.log('[Netlify Terminate] Dispatching cancellation to n8n webhook:', cancelTarget);
        await fetch(cancelTarget, { 
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-webhook-secret': webhookSecret
          },
          body: JSON.stringify({ approval: 'no', action: 'CANCEL', threadId, sessionId, reason, webhookSecret })
        }).catch(async () => {
          // Fallback to GET
          return fetch(cancelTarget, { 
            method: 'GET',
            headers: { 'x-webhook-secret': webhookSecret }
          });
        });
      } catch (webhookErr) {
        console.warn('[Netlify Terminate] Webhook cancel warning (non-fatal):', webhookErr.message);
      }
    }

    // 2. Stage-1 Safe Partial Refund if terminated before Stage 2 render started
    let refundRes = null;
    if (db && threadId) {
      const prevStatus = String(threadDoc?.status || '').toUpperCase();
      const eligibleForStage1Refund = ['GENERATING', 'STARTED', 'READY_FOR_APPROVAL', ''].includes(prevStatus) && !String(threadId).startsWith('thread-template-');
      if (eligibleForStage1Refund) {
        try {
          const cfg = await getBillingConfig(db);
          const stage1Refund = Number(cfg.features?.director?.stage1CancelRefundCredits ?? 70);
          refundRes = await reconcileGenerationRefund(db, {
            threadId,
            partialAmount: stage1Refund,
            reason: `Stage 1 execution terminated: ${reason}`
          });
        } catch (rfErr) {
          console.warn('[Netlify Terminate] Stage-1 refund warning:', rfErr.message);
        }
      }
    }

    // 3. Update thread status in MongoDB to CANCELLED
    if (db && threadId) {
      try {
        await db.collection('threads').updateOne(
          { threadId },
          {
            $set: {
              status: 'CANCELLED',
              'story.approveUrl': null,
              errorMessage: reason,
              updatedAt: now
            },
            $push: {
              messages: {
                role: 'assistant',
                content: `⏹️ **Generation Cancelled:** ${reason}`,
                timestamp: now
              }
            }
          },
          { upsert: true }
        );
      } catch (dbErr) {
        console.warn('[Netlify Terminate] DB update warning:', dbErr.message);
      }
    }

    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({
        success: true,
        status: 'CANCELLED',
        message: 'Generation terminated successfully.',
        refundedAmount: refundRes?.refundedAmount || 0,
        threadId
      })
    };
  } catch (err) {
    console.error('[Netlify Terminate Error]:', err);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: err.message || 'Internal Server Error' })
    };
  }
};
