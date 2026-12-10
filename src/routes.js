// src/routes.js
// Single source of truth for BangAI application routes

export const ROUTES = [
  { path: '',                      view: 'landing',          private: false },
  { path: 'login',                 view: 'login',            private: false },
  { path: 'register',              view: 'register',         private: false },
  { path: 'pricing',               view: 'pricing',          private: false },
  { path: 'api',                   view: 'api',              private: false },
  { path: 'docs',                  view: 'docs',             private: false },
  { path: 'docs/:docSlug',         view: 'docs',             private: false, param: 'docSlug' },
  { path: 'oauth/authorize',       view: 'oauth-authorize',  private: false },
  { path: 'mcp/authorize',         view: 'oauth-authorize',  private: false },
  { path: 'dashboard',             view: 'dashboard',        private: true  },
  { path: 'dashboard/t/:threadId', view: 'dashboard',        private: true, param: 'threadId' },
  { path: 'studio',                view: 'studio',           private: true, redirect: 'studio/voices' },
  { path: 'studio/voices',         view: 'studio-voices',    private: true, tab: 'voices' },
  { path: 'studio/subtitles',      view: 'studio-subtitles', private: true, tab: 'subtitles' },
  { path: 'studio/music',          view: 'studio-music',     private: true, tab: 'music' },
  { path: 'music',                 view: 'studio-music',     private: true, tab: 'music' },
  { path: 'templates',             view: 'templates',        private: true  },
  { path: 'basic-templates',       view: 'basic-templates',  private: true  },
  { path: 'thumbnails',            view: 'thumbnails',       private: true  },
  { path: 'thumbnail-studio',      view: 'thumbnails',       private: true, redirect: 'thumbnails' },
  { path: 'chat',                  view: 'chat',             private: true  },
  { path: 'chat/:chatId',          view: 'chat',             private: true, param: 'chatId' },
  { path: 'profile',               view: 'profile',          private: true  },
  { path: 'wallet',                view: 'wallet',           private: true  },
  { path: 'activities',            view: 'activities',       private: true  },
  { path: 'recent-activities',     view: 'activities',       private: true, redirect: 'activities' },
  { path: 'settings',              view: 'settings',         private: true  },
  { path: 'admin',                 view: 'admin',            private: false },
  { path: 'admin/:adminPage',      view: 'admin',            private: false, param: 'adminPage' },
  { path: 'privacy',               view: 'privacy',          private: false },
  { path: 'terms',                 view: 'terms',            private: false },
  { path: 'compliance',            view: 'compliance',       private: false },
  { path: 'about',                 view: 'about',            private: false }
];

export function extractRouteSearch(rawHashOrPath) {
  const str = String(rawHashOrPath || '');
  const qIdx = str.indexOf('?');
  if (qIdx === -1) return { search: '', query: {} };
  const rawSearch = str.slice(qIdx);
  const query = {};
  try {
    const sp = new URLSearchParams(rawSearch.slice(1));
    for (const [k, v] of sp.entries()) {
      query[k] = v;
    }
  } catch (_) {}
  return { search: rawSearch === '?' ? '' : rawSearch, query };
}

export function normalizeRoutePath(rawHashOrPath) {
  return String(rawHashOrPath || '').replace(/^#/, '').replace(/^\/+/, '').split('?')[0].toLowerCase().trim();
}

export function matchRoute(rawHash) {
  const cleanPath = normalizeRoutePath(rawHash);
  const { search, query } = extractRouteSearch(rawHash);
  let matched = ROUTES.find(r => r.path === cleanPath);

  if (!matched && cleanPath) matched = ROUTES.find(r => r.view === cleanPath);

  // Single trailing-param routes, e.g. 'dashboard/t/:threadId'
  if (!matched && cleanPath) {
    const parts = cleanPath.split('/');
    matched = ROUTES.find(r => {
      const tpl = r.path.split('/');
      if (!r.param || tpl.length !== parts.length) return false;
      return tpl.every((seg, i) => seg.startsWith(':') || seg === parts[i]);
    });
    if (matched) {
      const tpl = matched.path.split('/');
      const params = {};
      tpl.forEach((seg, i) => { if (seg.startsWith(':')) params[seg.slice(1)] = parts[i]; });
      return { ...matched, path: cleanPath, params, search, query };
    }
  }

  if (matched && matched.redirect) {
    const target = ROUTES.find(r => r.path === matched.redirect);
    if (target) return { ...target, search, query };
  }

  return matched ? { ...matched, search, query } : null;
}
