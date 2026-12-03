// template-quota.js — Shared Quota & Governance Enforcement Engine for AI Templates & Automations
// Enforces 24-Hour Rolling Window, Admin Panel Governance (dailyLimit, enforceDailyLimit), and Atomic User Quotas.

/**
 * Calculates a user's exact template generation quota and remaining allowance.
 * Used by 1-Click Template Generation, Autonomous 24-Hour Autopilot, and Admin Governance.
 */
export async function getUserTemplateQuota(db, user) {
  if (!db) {
    return {
      dailyLimit: 1,
      usedToday: 0,
      remaining: 1,
      isLimitReached: false,
      enforceDailyLimit: true,
      maintenanceMode: false,
      maintenanceNotice: '',
      limitWindow: '24h',
      nextResetTime: null,
      resetCountdownMs: 0
    };
  }

  const sysCol = db.collection('system_config');
  const configDoc = await sysCol.findOne({ _id: 'templates_configuration' }) || {};

  const enforceDailyLimit = configDoc.enforceDailyLimit !== false;
  const globalLimit = configDoc.dailyLimit !== undefined && configDoc.dailyLimit !== null
    ? Math.max(0, Number(configDoc.dailyLimit))
    : 1;
  const limitWindow = configDoc.limitWindow || '24h';
  const maintenanceMode = !!configDoc.maintenanceMode;
  const maintenanceNotice = configDoc.maintenanceNotice || 'AI Template generation is currently undergoing scheduled maintenance. Please check back shortly.';
  const globalResetAt = configDoc.globalResetAt ? new Date(configDoc.globalResetAt) : null;
  const disabledTemplates = Array.isArray(configDoc.templates)
    ? configDoc.templates.filter(t => t && t.status === 'PAUSED' && t.id).map(t => t.id)
    : [];

  if (!user) {
    return {
      authenticated: false,
      dailyLimit: globalLimit,
      usedToday: 0,
      remaining: globalLimit <= 0 ? 999 : globalLimit,
      isLimitReached: false,
      isCustomLimit: false,
      enforceDailyLimit,
      maintenanceMode,
      maintenanceNotice,
      limitWindow,
      disabledTemplates,
      nextResetTime: null,
      resetCountdownMs: 0
    };
  }

  const userId = String(user.userId || user.id || user._id || '');
  const userEmail = String(user.email || '').toLowerCase();

  // Check user document for custom limits or individual reset timestamp
  const userDoc = await db.collection('users').findOne({
    $or: [
      { id: userId },
      { _id: userId },
      { userId: userId },
      { email: userEmail }
    ]
  });

  const hasCustomLimit = Boolean(userDoc && userDoc.templateDailyLimit !== undefined && userDoc.templateDailyLimit !== null);
  const userDailyLimit = hasCustomLimit ? Math.max(0, Number(userDoc.templateDailyLimit)) : globalLimit;
  const userResetAt = userDoc?.templateLimitResetAt ? new Date(userDoc.templateLimitResetAt) : null;

  // Calculate window start
  let windowStart;
  if (limitWindow === 'calendar') {
    const now = new Date();
    windowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  } else {
    // 24-Hour Rolling Window
    windowStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
  }

  let effectiveStart = windowStart;
  if (globalResetAt && globalResetAt > effectiveStart) {
    effectiveStart = globalResetAt;
  }
  if (userResetAt && userResetAt > effectiveStart) {
    effectiveStart = userResetAt;
  }

  const identityOr = [];
  if (userId) identityOr.push({ userId });
  if (userEmail) identityOr.push({ userEmail });

  const query = {
    ...(identityOr.length > 0 ? { $or: identityOr } : { userEmail: '__none__' }),
    createdAt: { $gte: effectiveStart },
    resetByAdmin: { $ne: true },
    status: { $nin: ['failed', 'FAILED', 'RENDER_FAILED', 'EXECUTION_TIMEOUT'] },
    refunded: { $ne: true }
  };

  const usedToday = await db.collection('template_generations').countDocuments(query);
  const isUnlimited = userDailyLimit <= 0;
  const isLimitReached = !isUnlimited && enforceDailyLimit && usedToday >= userDailyLimit;
  const remaining = isUnlimited ? 999 : Math.max(0, userDailyLimit - usedToday);

  let nextResetTime = null;
  let resetCountdownMs = 0;

  if (isLimitReached) {
    if (limitWindow === 'calendar') {
      const now = new Date();
      nextResetTime = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    } else {
      const oldest = await db.collection('template_generations').findOne(query, { sort: { createdAt: 1 } });
      nextResetTime = oldest ? new Date(oldest.createdAt.getTime() + 24 * 60 * 60 * 1000) : new Date(Date.now() + 24 * 60 * 60 * 1000);
    }
    resetCountdownMs = Math.max(0, nextResetTime.getTime() - Date.now());
  }

  return {
    authenticated: true,
    userId,
    userEmail,
    dailyLimit: userDailyLimit,
    isCustomLimit: hasCustomLimit,
    usedToday,
    remaining,
    isLimitReached,
    enforceDailyLimit,
    maintenanceMode,
    maintenanceNotice,
    limitWindow,
    disabledTemplates,
    nextResetTime: nextResetTime ? nextResetTime.toISOString() : null,
    resetCountdownMs
  };
}

/**
 * Resolves Admin Template Governance state for a single template pipeline
 * (pause state & dynamic webhook override from templates_configuration).
 */
export async function resolveTemplateGovernance(db, templateId) {
  if (!db || !templateId) return { paused: false, webhook: null, n8nWorkflowId: null };
  try {
    const configDoc = await db.collection('system_config').findOne({ _id: 'templates_configuration' });
    const list = Array.isArray(configDoc?.templates) ? configDoc.templates : [];
    const match = list.find(t => t && t.id === templateId);
    if (!match) return { paused: false, webhook: null, n8nWorkflowId: null };
    return {
      paused: match.status === 'PAUSED',
      webhook: match.webhook || null,
      n8nWorkflowId: match.n8nWorkflowId || null,
      title: match.title || match.name || null
    };
  } catch {
    return { paused: false, webhook: null, n8nWorkflowId: null };
  }
}

/**
 * Computes exact effective trigger metadata combining a scheduled automation's nextRunAt
 * with real-time user daily quota & maintenance constraints.
 */
export function computeEffectiveNextRun(automation, quota) {
  const scheduledIso = automation?.nextRunAt ? new Date(automation.nextRunAt).toISOString() : null;
  if (!automation || automation.status !== 'ACTIVE') {
    return {
      scheduledNextRunAt: scheduledIso,
      effectiveNextRunAt: null,
      quotaBlocked: false,
      quotaBlockType: null,
      quotaBlockReason: ''
    };
  }

  const nowMs = Date.now();
  const schedMs = scheduledIso ? new Date(scheduledIso).getTime() : nowMs;
  const windowLabel = quota?.limitWindow === 'calendar' ? 'daily UTC' : 'rolling 24h';

  if (quota?.maintenanceMode) {
    const deferredMs = Math.max(nowMs + 30 * 60 * 1000, schedMs);
    return {
      scheduledNextRunAt: scheduledIso,
      effectiveNextRunAt: new Date(deferredMs).toISOString(),
      quotaBlocked: true,
      quotaBlockType: 'MAINTENANCE',
      quotaBlockReason: quota.maintenanceNotice || 'Paused temporarily during AI Templates platform maintenance.'
    };
  }

  if (quota?.isLimitReached && quota?.nextResetTime) {
    const resetMs = new Date(quota.nextResetTime).getTime();
    if (!Number.isNaN(resetMs) && (resetMs > schedMs || automation.quotaDeferred)) {
      const effectiveMs = Math.max(resetMs, schedMs);
      return {
        scheduledNextRunAt: scheduledIso,
        effectiveNextRunAt: new Date(effectiveMs).toISOString(),
        quotaBlocked: true,
        quotaBlockType: 'DAILY_LIMIT',
        quotaBlockReason: `Daily limit (${quota.usedToday}/${quota.dailyLimit} in ${windowLabel}) resets after ${automation.scheduleTime || 'your scheduled time'}. Queued to auto-fire once quota unlocks.`
      };
    }
  }

  if (automation.quotaDeferred && !quota?.isLimitReached) {
    // Quota recently unlocked — pending next immediate poll/cron cycle
    return {
      scheduledNextRunAt: scheduledIso,
      effectiveNextRunAt: new Date(nowMs).toISOString(),
      quotaBlocked: false,
      quotaBlockType: null,
      quotaBlockReason: ''
    };
  }

  return {
    scheduledNextRunAt: scheduledIso,
    effectiveNextRunAt: scheduledIso,
    quotaBlocked: false,
    quotaBlockType: null,
    quotaBlockReason: ''
  };
}

/**
 * Un-defers any ACTIVE automations that were paused/deferred waiting for daily quota
 * reset or maintenance completion, so they fire immediately on the next cycle.
 */
export async function wakeQuotaDeferredAutomations(db, { userId = null, userEmail = null, allUsers = false, reason = 'quota_unlocked' } = {}) {
  if (!db) return 0;
  try {
    const filter = {
      status: 'ACTIVE',
      $or: [{ quotaDeferred: true }, { maintenanceDeferred: true }]
    };

    if (!allUsers) {
      const idOr = [];
      if (userId) idOr.push({ userId: String(userId) });
      if (userEmail) idOr.push({ userEmail: String(userEmail).toLowerCase() });
      if (idOr.length === 0) return 0;
      filter.$and = [{ $or: idOr }];
    }

    const now = new Date();
    const res = await db.collection('template_automations').updateMany(
      filter,
      {
        $set: {
          quotaDeferred: false,
          maintenanceDeferred: false,
          nextRunAt: now,
          updatedAt: now
        },
        $push: {
          executionLogs: {
            $each: [{
              timestamp: now,
              status: reason,
              message: 'Quota or maintenance lock cleared — deferred schedule queued for immediate execution.'
            }],
            $slice: -30
          }
        }
      }
    );
    return res.modifiedCount || 0;
  } catch (err) {
    console.warn('[template-quota] wakeQuotaDeferredAutomations warning:', err.message);
    return 0;
  }
}
