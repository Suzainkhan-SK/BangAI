import { getDb } from './db.js';
import { getUnifiedWebsiteVoicesAsync, queryUnifiedVoices } from './lib/full-voice-catalog.js';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'public, max-age=300'
};

function resolvePublicOrigin(event) {
  const proto = String(event?.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(event?.headers?.host || 'bangai.netlify.app').split(',')[0].trim();
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return 'https://bangai.netlify.app';
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }

  try {
    const db = await getDb().catch(() => null);
    const origin = resolvePublicOrigin(event);
    const query = event.queryStringParameters || {};
    const catalog = await getUnifiedWebsiteVoicesAsync({ origin, db });
    const result = queryUnifiedVoices({
      voices: catalog.voices,
      summary: catalog.summary,
      query
    });

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        success: true,
        ...result,
        count: result.total,
        source: 'json2video_unified',
        liveCatalogueNote: `Full ${result.totalAvailable.toLocaleString()}-voice Azure Neural & Studio catalog across ${result.catalogSummary?.languageCount || 85} languages. Use offset/limit/language/provider/tier/gender/accent/q or compact=true to paginate, or download raw catalog at /data/json2videoVoices.json`
      })
    };
  } catch (err) {
    console.error('[list-voices] Error:', err.message);
    return {
      statusCode: 500,
      headers: HEADERS,
      body: JSON.stringify({ error: 'Failed to load voices catalog', voices: [] })
    };
  }
};
