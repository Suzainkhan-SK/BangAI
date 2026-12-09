// Pure-ESM Web & Studio Tool Definitions and Lightweight Executors
// Safe for BOTH Netlify Edge (Deno) and Netlify Serverless Functions (Node.js)

export const AGENTIC_TOOL_DEFS = [
  {
    name: 'web_search',
    description:
      'Search the live web for up-to-date news, facts, software documentation, latest library/API releases, pricing, YouTube trends, or real-world events. Call this before answering questions about current facts, recent releases, or anything that may have changed.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Focused search query string (3-10 words works best).'
        },
        max_results: {
          type: 'number',
          description: 'Number of results to return (1-8, default 5).'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'fetch_webpage',
    description:
      'Fetch and extract readable plain text content from a specific public http/https webpage, documentation URL, GitHub release page, or article.',
    parameters: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Full public https:// or http:// URL to read.'
        }
      },
      required: ['url']
    }
  },
  {
    name: 'get_user_studio_context',
    description:
      'Read the signed-in creator account context on Bang AI: connected YouTube channels, Google Sheets logs, recent generated videos/thumbnails/templates, and plan/credits balance. Call this ONLY when the user asks about their own account, channels, sheets, credits, or recent creations.',
    parameters: {
      type: 'object',
      properties: {
        scope: {
          type: 'string',
          enum: ['all', 'channels', 'sheets', 'recent_threads', 'billing'],
          description: 'Which portion of creator workspace state to inspect.'
        }
      }
    }
  },
  {
    name: 'prepare_studio_launch',
    description:
      'Prepare an interactive 1-click launch card in the chat response so the user can jump directly into Bang AI Video Studio (/video), Thumbnail Studio, or Template Studio with a ready-to-run crafted prompt.',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          enum: ['video_studio', 'thumbnail_studio', 'template_studio'],
          description: 'Destination studio surface in Bang AI.'
        },
        title: {
          type: 'string',
          description: 'Short punchy card headline (3-8 words).'
        },
        prompt: {
          type: 'string',
          description: 'Ready-to-run creative prompt pre-filled for the chosen studio.'
        }
      },
      required: ['target', 'title', 'prompt']
    }
  }
];

export function filterEnabledToolDefs(enabledNames = null) {
  if (!Array.isArray(enabledNames)) return AGENTIC_TOOL_DEFS;
  const allow = new Set(enabledNames.map(n => String(n).trim()).filter(Boolean));
  return AGENTIC_TOOL_DEFS.filter(t => allow.has(t.name));
}

function decodeXmlEntities(str = '') {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXmlEntities(m[1]) : '';
}

function parseRssItems(xml = '', sourceName = 'Web', maxItems = 6) {
  const items = [];
  const itemMatches = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const itemXml of itemMatches) {
    if (items.length >= maxItems) break;
    const title = extractXmlTag(itemXml, 'title');
    let url = extractXmlTag(itemXml, 'link');
    const description = extractXmlTag(itemXml, 'description');
    const pubDate = extractXmlTag(itemXml, 'pubDate');
    if (!url) {
      const guidMatch = itemXml.match(/<guid[^>]*>(https?:\/\/[^<]+)<\/guid>/i);
      if (guidMatch) url = guidMatch[1].trim();
    }
    if (title && url && /^https?:\/\//i.test(url)) {
      items.push({
        title: title.slice(0, 160),
        url,
        snippet: description.slice(0, 320),
        source: sourceName,
        publishedAt: pubDate || null
      });
    }
  }
  return items;
}

export async function executeWebSearch(query, maxResults = 5, timeoutMs = 4500) {
  const cleanQuery = String(query || '').trim();
  const limit = Math.max(1, Math.min(8, Number(maxResults) || 5));
  if (!cleanQuery) {
    return { query: '', results: [], summary: 'Empty search query.' };
  }

  const headers = {
    'User-Agent': 'BangAI-Search/2.0 (+https://bangai.netlify.app)',
    'Accept': 'application/rss+xml, application/xml, application/json, text/xml;q=0.9'
  };

  const fetchRss = async (url, label) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return [];
    const txt = await r.text();
    return parseRssItems(txt, label, limit);
  };

  const fetchWiki = async () => {
    const u = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&srlimit=3&utf8=1&format=json`;
    const r = await fetch(u, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return [];
    const j = await r.json();
    return (j?.query?.search || []).map(item => ({
      title: String(item.title || '').trim(),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title || '').replace(/\s+/g, '_'))}`,
      snippet: decodeXmlEntities(item.snippet || ''),
      source: 'Wikipedia',
      publishedAt: item.timestamp || null
    }));
  };

  const settled = await Promise.allSettled([
    fetchRss(`https://www.bing.com/search?q=${encodeURIComponent(cleanQuery)}&format=rss`, 'Bing Search'),
    fetchRss(`https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-US&gl=US&ceid=US:en`, 'Google News'),
    fetchWiki()
  ]);

  const seenUrls = new Set();
  const combined = [];
  for (const s of settled) {
    if (s.status !== 'fulfilled' || !Array.isArray(s.value)) continue;
    for (const item of s.value) {
      if (!item?.url) continue;
      const key = item.url.replace(/#.*$/, '').toLowerCase();
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      combined.push(item);
      if (combined.length >= limit) break;
    }
    if (combined.length >= limit) break;
  }

  return {
    query: cleanQuery,
    results: combined,
    totalFound: combined.length
  };
}

function isPublicHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'Only http/https URLs are permitted' };
    const host = (u.hostname || '').toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '[::1]' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^fc00:|^fe80:|^::1$/i.test(host)
    ) {
      return { ok: false, reason: 'Private/local network addresses are blocked' };
    }
    return { ok: true, url: u.toString() };
  } catch {
    return { ok: false, reason: 'Malformed URL' };
  }
}

export async function executeFetchWebpage(rawUrl, timeoutMs = 4500) {
  const check = isPublicHttpUrl(rawUrl);
  if (!check.ok) {
    return { ok: false, url: String(rawUrl || ''), error: check.reason };
  }

  try {
    const res = await fetch(check.url, {
      headers: {
        'User-Agent': 'BangAI-Reader/1.0 (+https://bangai.netlify.app)',
        'Accept': 'text/html, text/plain, application/json, application/xml;q=0.9'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (!res.ok) {
      return { ok: false, url: check.url, status: res.status, error: `HTTP ${res.status}` };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();

    let title = '';
    let readable = '';
    if (contentType.includes('application/json')) {
      readable = rawText.slice(0, 6000);
    } else {
      const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      readable = rawText
        .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<\/(p|div|li|h[1-6]|tr|br|article|section)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 6500);
    }

    return {
      ok: true,
      url: res.url || check.url,
      title,
      excerpt: readable,
      charsReturned: readable.length
    };
  } catch (err) {
    return {
      ok: false,
      url: check.url,
      error: err?.name === 'TimeoutError' ? 'Timeout fetching URL' : (err?.message || 'Fetch error')
    };
  }
}

export function buildStudioLaunchResult(args = {}) {
  const validTargets = new Set(['video_studio', 'thumbnail_studio', 'template_studio']);
  const target = validTargets.has(args.target) ? args.target : 'video_studio';
  const routeMap = {
    video_studio: '#/dashboard',
    thumbnail_studio: '#/thumbnail-studio',
    template_studio: '#/templates'
  };
  return {
    ok: true,
    launchCard: {
      target,
      route: routeMap[target],
      title: String(args.title || 'Launch in Bang AI Studio').slice(0, 90),
      prompt: String(args.prompt || '').slice(0, 1200)
    }
  };
}

export function summarizeToolArgs(name, args = {}) {
  if (name === 'web_search') return String(args.query || 'Live web query').slice(0, 80);
  if (name === 'fetch_webpage') return String(args.url || '').replace(/^https?:\/\//i, '').slice(0, 70);
  if (name === 'get_user_studio_context') return `Scope: ${args.scope || 'all'}`;
  if (name === 'prepare_studio_launch') return String(args.title || args.target || 'Studio card').slice(0, 70);
  return '';
}
