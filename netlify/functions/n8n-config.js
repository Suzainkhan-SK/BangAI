// BangAI - Dynamic n8n Configuration Module
// Reads active n8n instance and webhooks dynamically from MongoDB Atlas
// Supports instant 14-day n8n account migration with zero rebuilds and zero downtime.

import { getDb } from './db.js';

let cachedConfig = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 60 * 1000; // Refresh from DB every 60 seconds

const DEFAULT_CONFIG = {
  activeInstance: 'https://cmpunktg36.app.n8n.cloud',
  apiKey: process.env.N8N_API_KEY || 'n8n_api_d07ac84c49c0e4b37d0025c7d8cb5c6d773a14f0',
  workflowId: '2ermdIJB2spqADin',
  errorWorkflowId: 'j1cODqhIcWmZGbTT',
  mcpToken: process.env.N8N_MCP_TOKEN || '',
  adminCredentials: {
    email: 'cmpunktg36@gmail.com',
    password: process.env.N8N_ADMIN_PASSWORD || '@Suzainkhan6361'
  },
  productionWorkflows: {
    viralShorts: '2ermdIJB2spqADin',
    worldMysteries: 'pZ6Kz20E9pR987QV',
    last24Hours: 'RsPaEiz5bi1Q2w8z',
    horror3am: 'AtjlnH3GuFelvkou',
    timeTravelInfluencer: 'WyTLaDtFXY1bEFsV',
    familyMicroDrama: '3E6YwakGmqrXAmMG',
    islamicStoriesHindi: 'DVNFKAyjUfUvbWTY',
    islamicStories60s: '5fOYDWSeMbzNNNZg',
    whatActuallyHappens: 'm17XL6azG7sQbxFP',
    errorHandler: 'j1cODqhIcWmZGbTT'
  },
  webhooks: {
    viral_shorts: process.env.N8N_WEBHOOK_URL || 'https://cmpunktg36.app.n8n.cloud/webhook/viral-shorts-ai',
    story_approval: 'https://cmpunktg36.app.n8n.cloud/webhook/story-approval',
    youtube_upload: process.env.N8N_YOUTUBE_WEBHOOK_URL || 'https://cmpunktg36.app.n8n.cloud/webhook/viral-shorts-ai-youtube-upload',
    template_world_mysteries: 'https://cmpunktg36.app.n8n.cloud/webhook/template-world-mysteries',
    template_last_24_hours: 'https://cmpunktg36.app.n8n.cloud/webhook/template-last-24-hours',
    template_3am_horror: 'https://cmpunktg36.app.n8n.cloud/webhook/template-3am-horror',
    template_time_travel_influencer: 'https://cmpunktg36.app.n8n.cloud/webhook/template-time-travel-influencer',
    timeTravelInfluencer: 'https://cmpunktg36.app.n8n.cloud/webhook/template-time-travel-influencer',
    template_family_micro_drama: 'https://cmpunktg36.app.n8n.cloud/webhook/ghar-ki-kahani',
    familyMicroDrama: 'https://cmpunktg36.app.n8n.cloud/webhook/ghar-ki-kahani',
    template_islamic_stories: 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-hindi',
    islamicStories: 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-hindi',
    islamicStoriesHindi: 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-hindi',
    template_islamic_stories_60s: 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-60s',
    islamicStories60s: 'https://cmpunktg36.app.n8n.cloud/webhook/islamic-stories-60s',
    template_what_actually_happens: 'https://cmpunktg36.app.n8n.cloud/webhook/what-actually-happens',
    whatActuallyHappens: 'https://cmpunktg36.app.n8n.cloud/webhook/what-actually-happens'
  }
};

export async function getN8nConfig() {
  const now = Date.now();
  if (cachedConfig && (now - lastFetchTime < CACHE_TTL_MS)) {
    return cachedConfig;
  }

  try {
    const db = await getDb();
    if (db) {
      const doc = await db.collection('system_config').findOne({ _id: 'n8n_configuration' });
      if (doc && doc.activeInstance) {
        cachedConfig = {
          activeInstance: doc.activeInstance,
          apiKey: doc.apiKey || DEFAULT_CONFIG.apiKey,
          workflowId: doc.workflowId || DEFAULT_CONFIG.workflowId,
          errorWorkflowId: doc.errorWorkflowId || doc.productionWorkflows?.errorHandler || DEFAULT_CONFIG.errorWorkflowId,
          mcpToken: doc.mcpToken || DEFAULT_CONFIG.mcpToken,
          adminCredentials: doc.adminCredentials || DEFAULT_CONFIG.adminCredentials,
          productionWorkflows: {
            ...DEFAULT_CONFIG.productionWorkflows,
            ...(doc.productionWorkflows || {})
          },
          webhooks: {
            ...DEFAULT_CONFIG.webhooks,
            ...(doc.webhooks || {})
          }
        };
        lastFetchTime = now;
        return cachedConfig;
      }
    }
  } catch (err) {
    console.warn('[n8n-config] Failed to fetch config from MongoDB, falling back to defaults:', err.message);
  }

  cachedConfig = DEFAULT_CONFIG;
  lastFetchTime = now;
  return cachedConfig;
}
