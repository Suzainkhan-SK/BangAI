// adminService.js — Client-Side API Service for BangAI Admin Panel
// Communicates with /.netlify/functions/admin with signed master JWT authentication

const API_BASE = '/.netlify/functions/admin';

// Helper to get stored admin token
export function getAdminToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('bangai_admin_token') || null;
}

// Helper to set stored admin token
export function setAdminToken(token) {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem('bangai_admin_token', token);
  } else {
    localStorage.removeItem('bangai_admin_token');
  }
}

// Helper to make authenticated admin request
async function adminFetch(actionOrEndpoint, method = 'GET', body = null, params = {}) {
  const token = getAdminToken();
  const headers = {
    'Content-Type': 'application/json'
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Construct URL with query parameters properly
  const queryParams = new URLSearchParams();
  
  // Parse clean action and any inline parameters if passed as 'action&key=val'
  let cleanAction = String(actionOrEndpoint || '').trim();
  if (cleanAction.includes('&')) {
    const parts = cleanAction.split('&');
    cleanAction = parts[0].trim();
    for (let i = 1; i < parts.length; i++) {
      const [k, v] = parts[i].split('=');
      if (k) queryParams.set(k, decodeURIComponent(v || ''));
    }
  }

  queryParams.set('action', cleanAction);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      queryParams.set(k, String(v));
    }
  }

  const url = `${API_BASE}?${queryParams.toString()}`;
  const options = { method, headers };

  if (body && (method === 'POST' || method === 'PUT' || method === 'DELETE')) {
    options.body = JSON.stringify({ ...body, action: cleanAction });
  }

  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      if (res.status === 504) {
        return { success: false, error: 'Server gateway timeout (504). The external provider or AI took too long to respond. Please try again.' };
      }
      const errText = await res.text().catch(() => '');
      return { success: false, error: `Server error HTTP ${res.status}: ${errText.slice(0, 200)}` };
    }
    if (!contentType.includes('application/json')) {
      const rawText = await res.text().catch(() => '');
      return { success: false, error: `Invalid server response format: ${rawText.slice(0, 150)}` };
    }
    const data = await res.json();
    return data;
  } catch (err) {
    console.error(`[adminService] Error executing action '${cleanAction}':`, err);
    return { success: false, error: err.message };
  }
}

export const adminService = {
  // 1. Auth & Verification
  login: async (username, password) => {
    const res = await fetch(`${API_BASE}?action=login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', username, password })
    });
    const data = await res.json();
    if (data.success && data.token) {
      setAdminToken(data.token);
    }
    return data;
  },

  verify: async () => adminFetch('verify', 'GET'),
  logout: () => setAdminToken(null),

  // 2. Command Center Overview
  getDashboard: async () => adminFetch('get-dashboard', 'GET'),

  // 3. 1-Click 14-Day n8n Migration Hub
  getN8nConfig: async () => adminFetch('get-n8n-config', 'GET'),
  migrateN8n: async (newHost, email, password, mcpToken) =>
    adminFetch('migrate-n8n', 'POST', { newHost, email, password, mcpToken }),
  rollbackN8n: async () => adminFetch('rollback-n8n', 'POST'),

  // 4. Dynamic API Key Vault
  getKeys: async () => adminFetch('get-keys', 'GET'),
  saveKeys: async (provider, keys) => adminFetch('save-keys', 'POST', { provider, keys }),
  saveLlmModel: async (provider, model, defaultProvider) => adminFetch('save-llm-model', 'POST', { provider, model, defaultProvider }),
  probeKeyBalance: async (provider, apiKey = null, all = false) => adminFetch('probe-key-balance', 'POST', { provider, apiKey, all }),
  syncKeysNetlify: async () => adminFetch('sync-keys-netlify', 'POST'),
  syncKeysToModal: async () => adminFetch('sync-keys-to-modal', 'POST'),

  // 5. Workflow Node Manager
  getWorkflows: async (syncStatus = false) => adminFetch(`get-workflows${syncStatus ? '&syncStatus=true' : ''}`, 'GET'),
  saveWorkflowNodes: async (workflowId, nodeConfigs) =>
    adminFetch('save-workflow-nodes', 'POST', { workflowId, nodeConfigs }),
  appendVideoKeys: async (workflowId, newKeys, provider = 'primary') =>
    adminFetch('append-video-keys', 'POST', { workflowId, newKeys, provider }),
  removeVideoKeys: async (workflowId, keysToRemove, provider = 'primary') =>
    adminFetch('remove-video-keys', 'POST', { workflowId, keysToRemove, provider }),
  appendKieKeys: async (workflowId, newKeys) =>
    adminFetch('append-kie-keys', 'POST', { workflowId, newKeys, provider: 'primary' }),
  removeKieKeys: async (workflowId, keysToRemove) =>
    adminFetch('remove-kie-keys', 'POST', { workflowId, keysToRemove, provider: 'primary' }),
  appendBackupKeys: async (workflowId, newKeys) =>
    adminFetch('append-backup-keys', 'POST', { workflowId, newKeys, provider: 'backup' }),
  removeBackupKeys: async (workflowId, keysToRemove) =>
    adminFetch('remove-backup-keys', 'POST', { workflowId, keysToRemove, provider: 'backup' }),
  appendLlmKeys: async (workflowId, newKeys, targetGroup = 'all_primary') =>
    adminFetch('append-llm-keys', 'POST', { workflowId, newKeys, targetGroup }),
  removeLlmKeys: async (workflowId, keysToRemove, targetGroup = 'all_primary') =>
    adminFetch('remove-llm-keys', 'POST', { workflowId, keysToRemove, targetGroup }),
  appendJ2vKeys: async (workflowId, newKeys) =>
    adminFetch('append-j2v-keys', 'POST', { workflowId, newKeys }),
  removeJ2vKeys: async (workflowId, keysToRemove) =>
    adminFetch('remove-j2v-keys', 'POST', { workflowId, keysToRemove }),
  appendCloudConvertKeys: async (workflowId, newKeys) =>
    adminFetch('append-cloudconvert-keys', 'POST', { workflowId, newKeys }),
  removeCloudConvertKeys: async (workflowId, keysToRemove) =>
    adminFetch('remove-cloudconvert-keys', 'POST', { workflowId, keysToRemove }),
  appendZvidKeys: async (workflowId, newKeys) =>
    adminFetch('append-zvid-keys', 'POST', { workflowId, newKeys }),
  removeZvidKeys: async (workflowId, keysToRemove) =>
    adminFetch('remove-zvid-keys', 'POST', { workflowId, keysToRemove }),
  checkKeysBalance: async (service = 'all', workflowId = 'all') =>
    adminFetch('check-keys-balance', 'POST', { service, workflowId }),
  deleteExhaustedKeys: async (service = 'all', keysToDelete = [], targetWorkflows = 'all') =>
    adminFetch('delete-exhausted-keys', 'POST', { service, keysToDelete, targetWorkflows }),
  getKeyFailoverStatus: async (workflowId = 'all', service = 'all') =>
    adminFetch('get-key-failover-status', 'POST', { workflowId, service }),
  toggleKeyFailover: async (payload) =>
    adminFetch('toggle-key-failover', 'POST', payload),
  toggleWorkflowPublish: async (workflowId, publish) =>
    adminFetch('toggle-workflow-publish', 'POST', { workflowId, publish }),
  universalTogglePublish: async (publish) =>
    adminFetch('toggle-workflow-publish', 'POST', { workflowId: 'all', publish }),
  autoDetectWorkflowIds: async () =>
    adminFetch('auto-detect-workflow-ids', 'POST'),
  getCloudWorkflowStatus: async () =>
    adminFetch('get-cloud-workflow-status', 'GET'),

  // 6. Modal.com Dual-Cluster Hub
  getModalStatus: async () => adminFetch('get-modal-status', 'GET'),
  switchModalCluster: async (targetCluster, targetType = 'stock') => adminFetch('switch-modal-cluster', 'POST', { targetCluster, targetType }),
  pingModalCinema: async () => adminFetch('ping-modal-cinema', 'POST', {}),
  getCinemaConfig: async () => adminFetch('get-cinema-config', 'GET'),
  saveCinemaConfig: async (config) => adminFetch('save-cinema-config', 'POST', { config }),

  // 7. Platform Page Settings
  getPlatformSettings: async () => adminFetch('get-platform-settings', 'GET'),
  savePlatformSettings: async (settings) => adminFetch('save-platform-settings', 'POST', { settings }),

  // 7B. Thumbnail Studio & Multi-Provider Engine Governance
  getThumbnailConfig: async () => adminFetch('get-thumbnail-config', 'GET'),
  saveThumbnailConfig: async (config, keys) => adminFetch('save-thumbnail-config', 'POST', { config, keys }),
  testThumbnailGeneration: async (params) => adminFetch('test-thumbnail-generation', 'POST', params),
  checkThumbnailKeyBalance: async (payload) => adminFetch('check-thumbnail-key-balance', 'POST', payload),
  getThumbnailLogs: async (limit = 100) => adminFetch(`get-thumbnail-logs&limit=${limit}`, 'GET'),
  clearThumbnailLogs: async () => adminFetch('clear-thumbnail-logs', 'POST'),
  deleteThumbnailProvider: async (providerId) => adminFetch('delete-thumbnail-provider', 'POST', { providerId }),

  // AI Provider Architect
  askThumbnailAiArchitect: async (messages, context = {}) => adminFetch('thumbnail-ai-architect', 'POST', { messages, context }),
  applyArchitectProvider: async (providerConfig, apiKey, setAsPrimary = false) => adminFetch('apply-architect-provider', 'POST', { providerConfig, apiKey, setAsPrimary }),

  // Model Listing & Bulk Import
  fetchProviderModels: async (providerId, modelsListUrl, modelsListMethod = 'GET', modelsListPath = '', authHeaderType = 'Bearer', apiKey = null) =>
    adminFetch('fetch-provider-models', 'POST', { providerId, modelsListUrl, modelsListMethod, modelsListPath, authHeaderType, apiKey }),
  bulkAddThumbnailModels: async (models, defaultCredits = { '1K': 6, '2K': 10, '4K': 16 }, defaultProvider = 'kie.ai') =>
    adminFetch('bulk-add-thumbnail-models', 'POST', { models, defaultCredits, defaultProvider }),

  // 8. AI Templates Hub & Daily Limits Governance
  getTemplates: async () => adminFetch('get-templates', 'GET'),
  saveTemplate: async (template, blocklist) =>
    adminFetch('save-template', 'POST', { template, blocklist }),
  saveTemplateGovernance: async (settings) =>
    adminFetch('save-template-governance', 'POST', settings),
  resetUserTemplateLimit: async (userEmail, userId) =>
    adminFetch('reset-user-template-limit', 'POST', { userEmail, userId }),
  resetAllTemplateLimits: async () =>
    adminFetch('reset-all-template-limits', 'POST'),
  setUserTemplateOverride: async (userEmail, customLimit) =>
    adminFetch('set-user-template-override', 'POST', { userEmail, customLimit }),
  getTemplateGenerationLogs: async (limit = 100, userEmail = null, templateId = null) =>
    adminFetch('get-template-generation-logs', 'GET', null, { limit, userEmail, templateId }),
  deleteTemplate: async (templateId) =>
    adminFetch('delete-template', 'POST', { templateId }),

  // 8B. Autonomous 24-Hour Template Automations Governance
  getAllTemplateAutomations: async () =>
    adminFetch('get-all-template-automations', 'GET'),
  adminToggleAutomation: async (automationId, status) =>
    adminFetch('admin-toggle-automation', 'POST', { automationId, status }),
  adminRunAutomation: async (automationId) =>
    adminFetch('admin-run-automation', 'POST', { automationId }),
  adminUpdateAutomation: async (automationId, updates) =>
    adminFetch('admin-update-automation', 'POST', { automationId, updates }),
  adminDeleteAutomation: async (automationId) =>
    adminFetch('admin-delete-automation', 'POST', { automationId }),
  adminTriggerCron: async () =>
    adminFetch('admin-trigger-cron', 'POST'),

  // 9. Users & Quotas
  getUsers: async (limit = 100, search = '') => adminFetch('get-users', 'GET', null, search ? { limit, search } : { limit }),
  updateUserQuota: async (email, tier, credits, isBanned) =>
    adminFetch('update-user-quota', 'POST', { email, tier, credits, isBanned }),
  updateUser: async (userData) =>
    adminFetch('update-user', 'POST', userData),
  disconnectUserChannel: async (email, channelId) =>
    adminFetch('disconnect-user-channel', 'POST', { email, channelId }),
  setPrimaryUserChannel: async (email, channelId) =>
    adminFetch('set-primary-user-channel', 'POST', { email, channelId }),
  disconnectUserSheets: async (email) =>
    adminFetch('disconnect-user-sheets', 'POST', { email }),
  resetUserPassword: async (email, newPassword) =>
    adminFetch('reset-user-password', 'POST', { email, newPassword }),
  deleteUser: async (email) =>
    adminFetch('delete-user', 'POST', { email }),

  // 10. Telemetry & 14-Webhook Latency Ping & Telegram
  pingWebhooks: async () => adminFetch('ping-webhooks', 'POST'),
  sendTelegramAlert: async (botToken, chatId, message) =>
    adminFetch('send-telegram-alert', 'POST', { botToken, chatId, message }),

  // 11. Master Asset Vault & Pipeline
  getJobs: async (limit = 50) => adminFetch('get-jobs', 'GET', null, { limit }),

  // 12. Cloud Infrastructure & Database Visual Browser
  getInfraStatus: async () => adminFetch('get-infra-status', 'GET'),
  getCollectionDocs: async (collection) =>
    adminFetch('get-collection-docs', 'GET', null, { collection }),
  saveCollectionDoc: async (collection, document) =>
    adminFetch('save-collection-doc', 'POST', { collection, document }),
  exportDatabaseJson: async () => adminFetch('export-database-json', 'GET'),
  triggerNetlifyDeploy: async () => adminFetch('trigger-netlify-deploy', 'POST'),
  getNetlifyDeploys: async (perPage = 6) => adminFetch('get-netlify-deploys', 'GET', null, { per_page: perPage }),

  // 13. Enterprise Chat Manager & Multi-Provider Control Plane
  getChatManagerConfig: async () => adminFetch('get-chat-manager-config', 'GET'),
  saveChatManagerConfig: async (payload) => adminFetch('save-chat-manager-config', 'POST', payload),
  resetChatManagerDefaults: async () => adminFetch('reset-chat-manager-defaults', 'POST'),
  checkChatKeyBalance: async (payload) => adminFetch('check-chat-key-balance', 'POST', payload),
  probeChatProviderModels: async (payload) => adminFetch('probe-chat-provider-models', 'POST', payload),
  getChatMemories: async (limit = 40) => adminFetch('get-chat-memories', 'GET', null, { limit }),
  clearUserChatMemory: async (payload) => adminFetch('clear-user-chat-memory', 'POST', payload),
  getChatLogs: async ({ limit = 80, status = 'ALL', provider = 'ALL', search = '' } = {}) =>
    adminFetch('get-chat-logs', 'GET', null, { limit, status, provider, search }),
  clearChatLogs: async () => adminFetch('clear-chat-logs', 'POST'),
  testChatPrompt: async (model, systemPrompt, userPrompt, temperature, maxTokens) =>
    adminFetch('test-chat-prompt', 'POST', { model, systemPrompt, userPrompt, temperature, maxTokens }),

  // 14. Security Audit Logs & Password
  getAuditLogs: async () => adminFetch('get-audit-logs', 'GET'),
  changePassword: async (currentPassword, newPassword) =>
    adminFetch('change-password', 'POST', { currentPassword, newPassword }),

  // 15. Universal Error Detection & Recovery Management
  getErrorRecoverySettings: async () => adminFetch('get-error-recovery-settings', 'GET'),
  updateErrorRecoverySettings: async (settings) => adminFetch('update-error-recovery-settings', 'POST', settings),
  getFailedExecutions: async (limit = 30) => adminFetch('get-failed-executions', 'POST', { limit }),
  adminForceRetry: async (threadId) => adminFetch('admin-force-retry', 'POST', { threadId }),
  adminRefundQuota: async (userId, userEmail) => adminFetch('admin-refund-quota', 'POST', { userId, userEmail }),
  getProtectedWorkflows: async () => adminFetch('get-protected-workflows', 'GET'),
  toggleWorkflowProtection: async (workflowId, protect) => adminFetch('toggle-workflow-protection', 'POST', { workflowId, protect }),

  // 16. Real Stock Studio Management & Modal Cloud Synchronization
  getStockStudioDetails: async () => adminFetch('get-stock-studio-details', 'GET'),
  saveStockStudioDetails: async (settings) => adminFetch('save-stock-studio-details', 'POST', settings),
  syncModalClusterKeys: async () => adminFetch('sync-modal-cluster-keys', 'POST'),
  clearStockStudioCache: async () => adminFetch('clear-stock-studio-cache', 'POST'),

  // 16B. Autonomous 24-Hour Stock Studio Video Engine Governance
  getAllStockStudioAutomations: async () => adminFetch('get-all-stock-studio-automations', 'GET'),
  adminToggleStockStudioAutomation: async (automationId, status) =>
    adminFetch('admin-toggle-stock-studio-automation', 'POST', { automationId, status }),
  adminRunStockStudioAutomation: async (automationId) =>
    adminFetch('admin-run-stock-studio-automation', 'POST', { automationId }),
  adminUpdateStockStudioAutomation: async (automationId, updates) =>
    adminFetch('admin-update-stock-studio-automation', 'POST', { automationId, updates }),
  adminDeleteStockStudioAutomation: async (automationId) =>
    adminFetch('admin-delete-stock-studio-automation', 'POST', { automationId }),

  // 16C. Live Terminal Logs & Task Purging
  getStockStudioTaskLogs: async (taskId) => adminFetch('get-stock-studio-task-logs', 'GET', null, { taskId }),
  adminDeleteStockStudioTask: async (taskId) => adminFetch('admin-delete-stock-studio-task', 'POST', { taskId }),

  // 17. Subscriptions, Bang Credits & Pricing Control Plane
  getBillingConfig: async () => adminFetch('get-billing-config', 'GET'),
  saveBillingConfig: async (config) => adminFetch('save-billing-config', 'POST', { config }),
  resetBillingDefaults: async () => adminFetch('reset-billing-defaults', 'POST'),
  getCreditLedger: async ({ limit = 100, email = '', type = 'ALL', feature = 'ALL' } = {}) =>
    adminFetch('get-credit-ledger', 'GET', null, { limit, email, type, feature }),
  adminAdjustUserBilling: async (payload) => adminFetch('admin-adjust-user-billing', 'POST', payload),
  adminBulkMigrateUsersFree: async ({ preserveUnlimited = true, targetCredits = null } = {}) =>
    adminFetch('admin-bulk-migrate-users-free', 'POST', { preserveUnlimited, targetCredits }),

  // 18. Design Studio Control Plane (Keys, Music Vault/BYOM, Voices Tiers, Zvid Subtitles)
  getDesignStudioAdmin: async () => adminFetch('get-design-studio-admin', 'GET'),
  repairDesignKeys: async (service = 'all', purgeDead = false) =>
    adminFetch('repair-design-keys', 'POST', { service, purgeDead }),
  saveDesignStudioSettings: async (settings) =>
    adminFetch('save-design-studio-settings', 'POST', { settings }),
  uploadDesignMusic: async (payload) =>
    adminFetch('upload-design-music', 'POST', payload),
  saveDesignMusic: async (track) =>
    adminFetch('save-design-music', 'POST', { track }),
  deleteDesignMusic: async (id) =>
    adminFetch('delete-design-music', 'POST', { id }),
  purgeByomTrack: async (id) =>
    adminFetch('purge-byom-track', 'POST', { id }),
  saveDesignVoice: async (voice) =>
    adminFetch('save-design-voice', 'POST', { voice }),
  deleteDesignVoice: async (id) =>
    adminFetch('delete-design-voice', 'POST', { id }),
  saveDesignSubtitlePreset: async (preset) =>
    adminFetch('save-design-subtitle-preset', 'POST', { preset }),
  deleteDesignSubtitlePreset: async (id) =>
    adminFetch('delete-design-subtitle-preset', 'POST', { id }),
  validateZvidSubtitlePreset: async (preset, sampleText = '') =>
    adminFetch('validate-zvid-subtitle-preset', 'POST', { preset, sampleText }),
  renderZvidSubtitlePreview: async ({ preset, sampleText = '', backgroundColor = '#0F172A', jobId = '' }) =>
    adminFetch('render-zvid-subtitle-preview', 'POST', { preset, sampleText, backgroundColor, jobId }),
  auditionDesignVoice: async ({ voiceId, provider, previewUrl, text, speed }) =>
    adminFetch('audition-design-voice', 'POST', { voiceId, provider, previewUrl, text, ...(speed !== undefined ? { speed } : {}) })
};

