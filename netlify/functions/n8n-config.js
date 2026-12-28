// BangAI - Dynamic n8n Configuration Module
// Reads active n8n instance and webhooks dynamically from MongoDB Atlas
// Supports instant 14-day n8n account migration with zero rebuilds and zero downtime.

import { getDb } from './db.js';

let cachedConfig = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 60 * 1000; // Refresh from DB every 60 seconds

const DEFAULT_CONFIG = {
  activeInstance: 'https://cmpunktg39.app.n8n.cloud',
  apiKey: process.env.N8N_API_KEY || '',
  workflowId: 'NzR4AjwWniNUyqwd',
  errorWorkflowId: 'D1FRykhzajWawMWN',
  mcpToken: process.env.N8N_MCP_TOKEN || '',
  adminCredentials: {
    email: 'cmpunktg39@gmail.com',
    password: process.env.N8N_ADMIN_PASSWORD || '@Suzainkhan6361'
  },
  productionWorkflows: {
    viralShorts: 'NzR4AjwWniNUyqwd',
    worldMysteries: '4mPz7jVbayTXDDyT',
    last24Hours: 'XWhfsut7demFWBH4',
    horror3am: 'TX75gJoHbehKfXKE',
    timeTravelInfluencer: 'Ce1W6UXDQ55lZxdL',
    familyMicroDrama: '3vHrJytq52J2O5mb',
    islamicStoriesHindi: 'aMkhEhvtjm0vL4Ke',
    islamicStories60s: '7obh7Mrn5oRb4x55',
    islamicStories60sCinema: 'NlObKwtAYFxRE5ak',
    whatActuallyHappens: 'pNxOvAeGVWWpxJS2',
    couldYouSurvive: 'ErSE0VJUr7zV8eFk',
    kannadaSurvivalScience: 'om7i5TDJx2j5TWHg',
    kannadaEpicMythology: 'u9AMBoaPMOhOMmNm',
    errorHandler: 'D1FRykhzajWawMWN'
  },
  webhooks: {
    viral_shorts: process.env.N8N_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/viral-shorts-ai',
    story_approval: 'https://cmpunktg39.app.n8n.cloud/webhook/story-approval',
    youtube_upload: process.env.N8N_YOUTUBE_WEBHOOK_URL || 'https://cmpunktg39.app.n8n.cloud/webhook/viral-shorts-ai-youtube-upload',
    template_world_mysteries: 'https://cmpunktg39.app.n8n.cloud/webhook/template-world-mysteries',
    template_last_24_hours: 'https://cmpunktg39.app.n8n.cloud/webhook/template-last-24-hours',
    template_3am_horror: 'https://cmpunktg39.app.n8n.cloud/webhook/template-3am-horror',
    template_time_travel_influencer: 'https://cmpunktg39.app.n8n.cloud/webhook/template-time-travel-influencer',
    timeTravelInfluencer: 'https://cmpunktg39.app.n8n.cloud/webhook/template-time-travel-influencer',
    template_family_micro_drama: 'https://cmpunktg39.app.n8n.cloud/webhook/ghar-ki-kahani',
    familyMicroDrama: 'https://cmpunktg39.app.n8n.cloud/webhook/ghar-ki-kahani',
    template_islamic_stories: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-hindi',
    islamicStories: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-hindi',
    islamicStoriesHindi: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-hindi',
    template_islamic_stories_60s: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s',
    islamicStories60s: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s',
    template_islamic_stories_60s_cinema: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s-cinema',
    islamicStories60sCinema: 'https://cmpunktg39.app.n8n.cloud/webhook/islamic-stories-60s-cinema',
    template_what_actually_happens: 'https://cmpunktg39.app.n8n.cloud/webhook/what-actually-happens',
    whatActuallyHappens: 'https://cmpunktg39.app.n8n.cloud/webhook/what-actually-happens',
    template_could_you_survive: 'https://cmpunktg39.app.n8n.cloud/webhook/could-you-survive-45s',
    couldYouSurvive: 'https://cmpunktg39.app.n8n.cloud/webhook/could-you-survive-45s',
    template_kannada_survival_science: 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-survival-science-45s',
    kannadaSurvivalScience: 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-survival-science-45s',
    template_kannada_epic_mythology: 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-epic-mythology-45s',
    kannadaEpicMythology: 'https://cmpunktg39.app.n8n.cloud/webhook/kannada-epic-mythology-45s'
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
