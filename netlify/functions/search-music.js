// Netlify Function: search-music
// GET /.netlify/functions/search-music?q=cinematic&mood=epic&source=all
// Searches verified commercial-safe (CC0 / BangAI CDN / Admin Vault / user BYOM) music tracks.
// Removes dead archive.org URLs and non-commercial Jamendo CC-BY-NC defaults.

import { getDb } from './db.js';
import { extractUserFromAuthHeader } from './lib/auth.js';
import { getFreesoundApiKey } from './api-keys.js';
import { resolveSiteOrigin } from './lib/r2-storage.js';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS'
};

function buildSelfHostedTracks(origin = 'https://bangai.netlify.app') {
  const base = `${origin.replace(/\/+$/, '')}/music`;
  return [
    { id: 'mystery2', name: 'Midnight Mystery', artist: 'BangAI Studio', mood: 'Dark & Tense', category: 'dark', duration: '2:27', durationSec: 147, bpm: '110 BPM', audioUrl: `${base}/mystery2.mp3`, previewUrl: `${base}/mystery2.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'synth', name: 'Cyberpunk Synthwave', artist: 'BangAI Studio', mood: 'Upbeat & Sci-Fi', category: 'epic', duration: '1:53', durationSec: 113, bpm: '122 BPM', audioUrl: `${base}/synth.mp3`, previewUrl: `${base}/synth.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'ambient', name: 'Celestial Ambient', artist: 'BangAI Studio', mood: 'Deep & Calm', category: 'chill', duration: '3:16', durationSec: 196, bpm: '85 BPM', audioUrl: `${base}/ambient.mp3`, previewUrl: `${base}/ambient.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'action', name: 'Heroic Action Drums', artist: 'BangAI Studio', mood: 'High Energy & Intense', category: 'epic', duration: '2:13', durationSec: 133, bpm: '140 BPM', audioUrl: `${base}/action.mp3`, previewUrl: `${base}/action.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'piano', name: 'Emotional Piano Strings', artist: 'BangAI Studio', mood: 'Story & Heartfelt', category: 'emotional', duration: '2:13', durationSec: 133, bpm: '72 BPM', audioUrl: `${base}/piano.mp3`, previewUrl: `${base}/piano.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'playful', name: 'Upbeat Playful Pop', artist: 'BangAI Studio', mood: 'Fun & Cartoon', category: 'upbeat', duration: '2:13', durationSec: 133, bpm: '118 BPM', audioUrl: `${base}/playful.mp3`, previewUrl: `${base}/playful.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'indian', name: 'Desi Flute Fusion', artist: 'BangAI Studio', mood: 'Cultural & Heritage', category: 'epic', duration: '0:15', durationSec: 15, bpm: '105 BPM', audioUrl: `${base}/indian.mp3`, previewUrl: `${base}/indian.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'epic', name: 'Epic Mythic Action', artist: 'BangAI Studio', mood: 'Mythological & Heroic', category: 'epic', duration: '2:13', durationSec: 133, bpm: '130 BPM', audioUrl: `${base}/epic.mp3`, previewUrl: `${base}/epic.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true },
    { id: 'corporate', name: 'Clean Tech Corporate', artist: 'BangAI Studio', mood: 'Finance & AI News', category: 'professional', duration: '1:46', durationSec: 106, bpm: '108 BPM', audioUrl: `${base}/corporate.mp3`, previewUrl: `${base}/corporate.mp3`, source: 'bangai_cdn', license: 'Commercial-Safe', copyrightCleared: true }
  ];
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function normalizeText(str = '') {
  return String(str).toLowerCase().trim();
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers: HEADERS, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  const params = event.queryStringParameters || {};
  const searchQuery = String(params.q || params.query || '').trim();
  const mood = String(params.mood || '').trim();
  const source = String(params.source || 'all').trim().toLowerCase(); // 'all' | 'curated' | 'openverse' | 'freesound' | 'byom'
  const siteOrigin = resolveSiteOrigin(event);
  const db = await getDb().catch(() => null);
  const auth = await extractUserFromAuthHeader(event, db).catch(() => null);

  let tracks = [];
  const stats = { curated: 0, adminVault: 0, byom: 0, openverseCc0: 0, freesoundCc0: 0 };

  try {
    // 1. Admin Vault + User BYOM + Self-Hosted CDN tracks
    const selfHosted = buildSelfHostedTracks(siteOrigin);
    let adminVault = [];
    let byomTracks = [];

    if (db) {
      const [admDocs, userDocs] = await Promise.all([
        db.collection('design_studio_music').find({ enabled: { $ne: false } }).sort({ featured: -1, createdAt: -1 }).toArray(),
        auth?.userId
          ? db.collection('user_music_tracks').find({ userId: String(auth.userId), status: 'ready' }).sort({ createdAt: -1 }).toArray()
          : Promise.resolve([])
      ]);
      adminVault = admDocs.map(m => ({
        id: m.id,
        name: m.name,
        artist: m.artist || 'BangAI Vault',
        mood: m.mood || 'Commercial-Safe',
        category: m.category || 'viral',
        duration: m.duration || 'Custom',
        durationSec: m.durationSec || null,
        bpm: m.bpm || 'Studio',
        audioUrl: m.audioUrl,
        previewUrl: m.previewUrl || m.audioUrl,
        license: m.license || 'CC0 / Commercial-Safe',
        copyrightCleared: m.copyrightCleared !== false,
        source: 'admin_vault'
      }));
      byomTracks = userDocs.map(t => ({
        id: t.id,
        name: t.name,
        artist: 'My Library',
        mood: t.mood || 'BYOM Custom',
        category: 'byom',
        duration: t.duration || 'Custom',
        durationSec: t.durationSec || null,
        bpm: 'BYOM',
        audioUrl: t.audioUrl,
        previewUrl: t.audioUrl,
        license: 'User Commercial Upload',
        copyrightCleared: Boolean(t.copyrightCleared),
        source: 'byom'
      }));
    }

    if (source !== 'openverse' && source !== 'freesound') {
      const localPool = [...byomTracks, ...adminVault, ...selfHosted];
      const qLower = normalizeText(searchQuery);
      const moodLower = normalizeText(mood);
      const filteredLocal = localPool.filter(t => {
        if (source === 'byom' && t.source !== 'byom') return false;
        if (moodLower && moodLower !== 'all') {
          const blob = `${t.mood} ${t.category}`.toLowerCase();
          if (!blob.includes(moodLower)) return false;
        }
        if (qLower) {
          const blob = `${t.name} ${t.mood} ${t.category} ${t.artist || ''}`.toLowerCase();
          if (!blob.includes(qLower)) return false;
        }
        return true;
      });
      for (const t of filteredLocal) {
        if (t.source === 'byom') stats.byom++;
        else if (t.source === 'admin_vault') stats.adminVault++;
        else stats.curated++;
      }
      tracks.push(...filteredLocal);
    }

    // 2. Openverse Audio API (CC0 / Public Domain Mark — Commercial Safe, Zero API Key Needed)
    if (source === 'all' || source === 'openverse') {
      const effectiveQuery = searchQuery || mood || 'ambient';
      const ovTerms = `${effectiveQuery} music`.trim();
      const ovUrl = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(ovTerms)}&license=cc0,pdm&page_size=20`;
      const ovFallbackUrl = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(effectiveQuery)}&license=cc0,pdm&page_size=20`;

      const fetchOpenverse = async (url) => {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'BangAI-Studio/2.0 (https://bangai.netlify.app)' },
          signal: AbortSignal.timeout(7000)
        });
        if (!res.ok) return [];
        const json = await res.json().catch(() => ({}));
        return Array.isArray(json.results) ? json.results : [];
      };

      try {
        let ovResults = await fetchOpenverse(ovUrl);
        if (ovResults.length < 4 && effectiveQuery) {
          const extra = await fetchOpenverse(ovFallbackUrl);
          const seen = new Set(ovResults.map(r => r.id));
          for (const item of extra) {
            if (!seen.has(item.id)) ovResults.push(item);
          }
        }

        // Prefer >=10s BGM tracks first; fall back to >=5s if scarce
        let longEnough = ovResults.filter(r => r.url && Number(r.duration || 0) >= 10000);
        if (longEnough.length === 0) {
          longEnough = ovResults.filter(r => r.url && Number(r.duration || 0) >= 5000);
        }

        const mappedOv = longEnough.slice(0, 15).map(item => {
          const sec = Math.round(Number(item.duration || 0) / 1000);
          return {
            id: `openverse_${item.id}`,
            name: String(item.title || 'CC0 Instrumental').replace(/\.(mp3|wav|ogg|flac)$/i, '').slice(0, 75),
            artist: item.creator || 'CC0 Creator',
            mood: (item.genres?.[0] || item.audio_set?.title || mood || 'CC0 Royalty-Free'),
            category: 'cc0',
            duration: formatDuration(sec),
            durationSec: sec,
            bpm: 'CC0',
            audioUrl: item.url,
            previewUrl: item.url,
            license: item.license === 'pdm' ? 'Public Domain (PDM)' : 'CC0 (Zero Attribution)',
            copyrightCleared: true,
            source: 'openverse_cc0'
          };
        });
        stats.openverseCc0 = mappedOv.length;
        tracks.push(...mappedOv);
      } catch (ovErr) {
        console.warn('[search-music] Openverse lookup notice:', ovErr.message);
      }
    }

    // 3. Freesound API v2 (optional env var FREESOUND_API_KEY — strictly CC0 >=15s music!)
    const fsKey = getFreesoundApiKey();
    if (fsKey && (source === 'all' || source === 'freesound')) {
      try {
        const fsQuery = encodeURIComponent(searchQuery || mood || 'cinematic music');
        const fsFilter = encodeURIComponent('license:"Creative Commons 0" duration:[15 TO 600]');
        const fsUrl = `https://freesound.org/apiv2/search/text/?query=${fsQuery}&filter=${fsFilter}&fields=id,name,duration,username,previews,license,tags&page_size=12&token=${encodeURIComponent(fsKey)}`;
        const fsRes = await fetch(fsUrl, { signal: AbortSignal.timeout(6500) });
        if (fsRes.ok) {
          const fsJson = await fsRes.json().catch(() => ({}));
          const mappedFs = (fsJson.results || [])
            .filter(r => r.previews?.['preview-hq-mp3'])
            .map(r => {
              const sec = Math.round(Number(r.duration || 0));
              const streamUrl = r.previews['preview-hq-mp3'];
              return {
                id: `freesound_${r.id}`,
                name: String(r.name || 'Freesound CC0 Track').replace(/\.(mp3|wav|ogg|flac)$/i, '').slice(0, 75),
                artist: r.username || 'Freesound CC0',
                mood: (r.tags || []).slice(0, 2).join(' · ') || 'CC0 Studio',
                category: 'cc0',
                duration: formatDuration(sec),
                durationSec: sec,
                bpm: 'CC0 HQ',
                audioUrl: streamUrl,
                previewUrl: streamUrl,
                license: 'CC0 (Zero Attribution)',
                copyrightCleared: true,
                source: 'freesound_cc0'
              };
            });
          stats.freesoundCc0 = mappedFs.length;
          tracks.push(...mappedFs);
        }
      } catch (fsErr) {
        console.warn('[search-music] Freesound lookup notice:', fsErr.message);
      }
    }

    // Deduplicate by audioUrl if both sources returned identical Freesound CDN clip
    const seenUrls = new Set();
    const deduped = [];
    for (const t of tracks) {
      const key = t.audioUrl ? t.audioUrl : t.id;
      if (!seenUrls.has(key)) {
        seenUrls.add(key);
        deduped.push(t);
      }
    }

    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        success: true,
        tracks: deduped,
        total: deduped.length,
        sources: stats
      })
    };
  } catch (err) {
    console.error('[search-music] Error:', err.message);
    const fallbackTracks = buildSelfHostedTracks(siteOrigin);
    return {
      statusCode: 200,
      headers: HEADERS,
      body: JSON.stringify({
        success: true,
        tracks: fallbackTracks,
        total: fallbackTracks.length,
        fallback: true
      })
    };
  }
};
