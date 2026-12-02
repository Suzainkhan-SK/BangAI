// Netlify Scheduled Function: stock-studio-cron
// Automatically triggered by Netlify scheduler every 15 minutes.
// Invokes the stock-studio-automation engine to process due 24h autonomous runs.

import { handler as stockStudioHandler } from './stock-studio-automation.js';

export const handler = async (event, context) => {
  console.log('[stock-studio-cron] Triggered by Netlify scheduler');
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
  return stockStudioHandler(syntheticEvent, context);
};
