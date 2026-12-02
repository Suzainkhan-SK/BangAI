// Netlify Scheduled Function: template-cron
// Automatically triggered by Netlify scheduler every 15 minutes.
// Invokes the template-automation engine to process due runs.

import { handler as templateHandler } from './template-automation.js';

export const handler = async (event, context) => {
  console.log('[template-cron] Triggered by Netlify scheduler');
  const cronSecret = process.env.SHORTSAI_WEBHOOK_SECRET || 's-vshorts-sec-9a8b7c6d5e4f3a2b1c0';
  const syntheticEvent = {
    httpMethod: 'POST',
    _isInternalCron: true,
    headers: {
      'x-nf-event': 'schedule',
      'x-cron-secret': cronSecret,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ action: 'cron-runner' })
  };
  return templateHandler(syntheticEvent, context);
};
