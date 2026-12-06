import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://suzainkhan8360_db_user:3bvuvLwwzo7kd4OH@viral-shorts-ai-studio.shfhvsw.mongodb.net/viral-shorts-ai-studio?retryWrites=true&w=majority';

const FLAG_MAP = {
  en: '🇺🇸', es: '🇪🇸', hi: '🇮🇳', de: '🇩🇪', tr: '🇹🇷', pt: '🇧🇷', fr: '🇫🇷',
  ko: '🇰🇷', ja: '🇯🇵', ar: '🇸🇦', vi: '🇻🇳', ru: '🇷🇺', pl: '🇵🇱', it: '🇮🇹',
  zh: '🇨🇳', id: '🇮🇩', nl: '🇳🇱', fil: '🇵🇭', ta: '🇮🇳', uk: '🇺🇦', ro: '🇷🇴',
  cs: '🇨🇿', mr: '🇮🇳', ms: '🇲🇾', sv: '🇸🇪', bn: '🇮🇳', te: '🇮🇳', th: '🇹🇭',
  hu: '🇭🇺', kn: '🇮🇳', el: '🇬🇷', da: '🇩🇰', fa: '🇮🇷', ml: '🇮🇳', fi: '🇫🇮',
  hr: '🇭🇷', no: '🇳🇴', gu: '🇮🇳', sk: '🇸🇰', uz: '🇺🇿', bg: '🇧🇬', or: '🇮🇳',
  ca: '🇪🇸', ur: '🇵🇰', ne: '🇳🇵', pa: '🇮🇳', he: '🇮🇱', az: '🇦🇿', sr: '🇷🇸',
  af: '🇿🇦', sw: '🇰🇪', yue: '🇭🇰'
};

function mapBangCategory(rawUseCase = '', rawCat = '') {
  const s = `${rawUseCase} ${rawCat}`.toLowerCase();
  if (/social_media|viral|tiktok|shorts|advertisement|ads/.test(s)) return 'viral';
  if (/narrative|story|audiobook/.test(s)) return 'storytelling';
  if (/educational|education|news|documentary|learning/.test(s)) return 'educational';
  if (/entertainment|podcast|tv/.test(s)) return 'entertainment';
  if (/character|animation/.test(s)) return 'characters';
  return 'conversational';
}

const CAT_COLORS = {
  viral: '#6366F1',
  storytelling: '#8B5CF6',
  conversational: '#10B981',
  educational: '#06B6D4',
  entertainment: '#EC4899',
  characters: '#F97316'
};

// Core 21 curated IDs featured on Free & Starter
const CORE_HERO_IDS = new Set([
  'pNInz6obpgDQGcFmaJgB', // Adam
  'FGY2WhTYpPnrIDTdsKH5', // Laura
  'TX3LPaxmHKxFdv7VOQHJ', // Liam
  'nPczCjzI2devNBz1zQrb', // Brian
  'JBFqnCBsd6RMkjVDRZzb', // George
  'onwK4e9ZLuTAKqWW03F9', // Daniel
  'pFZP5JQG7iQjIQuC4Bku', // Lily
  'EXAVITQu4vr4xnSDxMaL', // Sarah
  'cgSgspJ2msm6clMCkdW9', // Jessica
  'CwhRBWXzGAHq8TQ4Fs17', // Roger
  '21m00Tcm4TlvDq8ikWAM', // Rachel
  'IKne3meq5aSn9XLyUdCD', // Charlie
  'SAz9YHcvj6GT2YYXdXww', // River
  'bIHbv24MWmeRgasZH58o', // Will
  'cjVigY5qzO86Huf0OWal', // Eric
  'iP95p4xoKVk53GoZ742B', // Chris
  'Xb7hH8MSUJpSbSDYk0k2', // Alice
  'XrExE9yKIg1WjnnlVkGX', // Matilda
  'hpp4J3VqNfWAUOO0d1Us', // Bella
  'pqHfZKP75CvOlQylNhV4', // Bill
  'N2lVS1w4EtoT3dr4eOWO', // Callum
  'SOYHLrjzK2X1ezoPC6cr'  // Harry
]);

const FEATURED_HINDI_IDS = new Set([
  'MbS9nsh44HIwAcjGIOe2', // Aaditya K
  '4TtQOFdD5CTAMJR5jZen', // Aarush
  'RKshBIkZ7DwU6YNPq5Jd', // Aahir
  'DQuoFsZ3oda1diTerwpq', // Aaditya Kapur
  '3LeCGabFP6aWC1JfuN45', // Gaurav P.
  '1tyCkDKmBd1gCvRcimhT', // Amitabh
  '4BoDaQ6aygOP6fpsUmJe', // Raghav
  'K24eC7JpUgk8zMtQYrpV'  // Viraj
]);

async function fetchJson(url, keyPool, startIndex = 0) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const apiKey = keyPool[(startIndex + attempt - 1) % keyPool.length];
    try {
      const res = await fetch(url, {
        headers: { 'x-api-key': apiKey },
        signal: AbortSignal.timeout(15000)
      });
      if (res.ok) return await res.json();
      if (res.status === 400 || res.status === 404) {
        const err = new Error(`HTTP_${res.status}`);
        err.noRetry = true;
        throw err;
      }
      const waitMs = res.status === 429 ? 1200 * attempt : 500 * attempt;
      await new Promise(r => setTimeout(r, waitMs));
    } catch (e) {
      if (e.noRetry || attempt === 4) throw e;
      await new Promise(r => setTimeout(r, 600 * attempt));
    }
  }
  throw new Error(`Failed to fetch ${url}`);
}

async function fetchQuerySlice(baseQuery, keyPool, allMap, concurrency = 6) {
  const sep = baseQuery.includes('?') ? '&' : '?';
  const first = await fetchJson(`https://api.json2video.com/v2/voices${baseQuery}`, keyPool, 0);
  for (const v of first.voices || []) {
    if (v && v.id) allMap.set(v.id, v);
  }
  const total = Math.min(Number(first.total || first.voices?.length || 0), 10000);
  const offsets = [];
  for (let o = 30; o < total; o += 30) offsets.push(o);
  let seq = 1;
  for (let i = 0; i < offsets.length; i += concurrency) {
    const chunk = offsets.slice(i, i + concurrency);
    await Promise.all(chunk.map(async (o) => {
      const cur = Buffer.from(JSON.stringify({ o })).toString('base64url');
      try {
        const page = await fetchJson(`https://api.json2video.com/v2/voices${baseQuery}${sep}cursor=${cur}`, keyPool, seq++);
        for (const v of page.voices || []) {
          if (v && v.id) allMap.set(v.id, v);
        }
      } catch (_) {
        // Ignore end-of-cursor boundaries gracefully
      }
    }));
  }
  return first;
}

async function main() {
  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db('viral-shorts-ai-studio');
  const j2vDoc = await db.collection('api_keys').findOne({ _id: 'json2video_keys' });
  const pool = [...new Set([...(j2vDoc?.pool || []), ...(j2vDoc?.keys || [])]
    .map(k => (typeof k === 'string' ? k : k?.key))
    .filter(Boolean))];

  // Pick up to 12 working keys to rotate across for gentle rate-limit avoidance
  const workingKeys = [];
  for (const k of pool) {
    const r = await fetch('https://api.json2video.com/v2/account', {
      headers: { 'x-api-key': k },
      signal: AbortSignal.timeout(8000)
    }).catch(() => null);
    if (r?.ok) {
      workingKeys.push(k);
      if (workingKeys.length >= 12) break;
    }
  }
  if (workingKeys.length === 0) throw new Error('No working JSON2Video key found');
  console.log(`Using ${workingKeys.length} live JSON2Video keys for rotation.`);

  const allMap = new Map();

  // Pass 1: Fetch first 10,000 unfiltered voices + catalogue totals
  const first = await fetchQuerySlice('', workingKeys, allMap, 8);
  const catalogueTotal = first.total || first.catalogue?.voices || 24000;
  console.log(`Pass 1 unfiltered done: ${allMap.size} unique (live catalogue total: ${catalogueTotal}, built_at: ${first.catalogue?.built_at})`);

  // Pass 2: Fetch 100% of Azure Neural voices
  await fetchQuerySlice('?provider=azure', workingKeys, allMap, 6);
  console.log(`Pass 2 azure done: ${allMap.size} unique`);

  // Pass 3: Discover all language codes + fetch remaining >10k tail via language shards (sharding gender if language > 10k)
  const langSet = new Set(Object.keys(FLAG_MAP));
  for (const v of allMap.values()) {
    if (v.language) langSet.add(String(v.language).toLowerCase());
  }
  const langs = [...langSet];
  for (const lc of langs) {
    try {
      const probe = await fetchJson(`https://api.json2video.com/v2/voices?language=${encodeURIComponent(lc)}`, workingKeys, 0);
      for (const v of probe.voices || []) {
        if (v && v.id) allMap.set(v.id, v);
      }
      const lTotal = Number(probe.total || 0);
      if (lTotal === 0) continue;
      if (lTotal > 10000) {
        for (const g of ['male', 'female', 'neutral']) {
          await fetchQuerySlice(`?language=${encodeURIComponent(lc)}&gender=${g}`, workingKeys, allMap, 8);
        }
      } else {
        await fetchQuerySlice(`?language=${encodeURIComponent(lc)}`, workingKeys, allMap, 8);
      }
    } catch (_) {}
  }

  console.log(`Total unique voices fetched across all shards: ${allMap.size} / ${catalogueTotal}`);

  const rawList = Array.from(allMap.values());
  const stats = { total: rawList.length, azure: 0, elevenlabs: 0, freeAllowedTrue: 0, freeAllowedFalse: 0, tiers: { free: 0, starter: 0, pro: 0, vip: 0 } };

  // Pre-sort ElevenLabs voices by popularity descending so starter quota gets best voices across languages
  const elSorted = rawList
    .filter(v => v.provider !== 'azure' && v.free_users_allowed !== false)
    .sort((a, b) => (Number(b.popularity || 0) - Number(a.popularity || 0)) || (a.name || '').localeCompare(b.name || ''));

  const starterIdSet = new Set([...CORE_HERO_IDS, ...FEATURED_HINDI_IDS]);
  // Give balanced allocation to top languages in Starter (e.g. first 3200 free-allowed ElevenLabs voices)
  const langQuota = {};
  for (const v of elSorted) {
    if (starterIdSet.size >= 3000) break;
    const lc = (v.language || 'en').toLowerCase();
    const maxForLang = lc === 'en' ? 1200 : (lc === 'hi' ? 600 : 120);
    if ((langQuota[lc] || 0) < maxForLang) {
      starterIdSet.add(v.id);
      langQuota[lc] = (langQuota[lc] || 0) + 1;
    }
  }

  const compact = rawList.map(v => {
    const provider = v.provider === 'azure' ? 'azure' : 'elevenlabs';
    const freeAllowed = v.free_users_allowed !== false;
    const cat = mapBangCategory(v.use_case || (v.use_cases || [])[0] || '', v.category || '');
    const langCode = String(v.language || 'en').toLowerCase();
    const langName = v.language_name || 'English';
    const flagEmoji = FLAG_MAP[langCode] || '🌍';

    let tier = 'pro';
    if (!freeAllowed) {
      tier = 'vip';
    } else if (provider === 'azure' || CORE_HERO_IDS.has(v.id)) {
      tier = 'free';
    } else if (starterIdSet.has(v.id)) {
      tier = 'starter';
    }

    if (provider === 'azure') stats.azure++;
    else stats.elevenlabs++;
    if (freeAllowed) stats.freeAllowedTrue++;
    else stats.freeAllowedFalse++;
    stats.tiers[tier] = (stats.tiers[tier] || 0) + 1;

    const cleanName = String(v.name || v.short_name || v.id).trim();
    const cleanShort = String(v.short_name || '').trim();
    const desc = String(v.description || '').trim().slice(0, 120);
    const out = {
      id: v.id,
      name: cleanName,
      provider,
      category: cat,
      tier,
      freeAllowed,
      gender: v.gender ? (v.gender[0].toUpperCase() + v.gender.slice(1).toLowerCase()) : 'Universal',
      language: langName,
      langCode,
      accent: v.accent || 'Standard',
      useCase: v.use_case || (v.use_cases || [])[0] || cat,
      flag: `${flagEmoji} ${langName}`
    };
    if (provider === 'elevenlabs') out.elevenLabsId = v.id;
    if (cleanShort && cleanShort !== cleanName) out.shortName = cleanShort;
    if (v.category && v.category !== 'library' && v.category !== 'neural') out.j2vCategory = v.category;
    if (v.rate != null && ((provider === 'azure' && v.rate !== 0) || (provider !== 'azure' && v.rate !== 1))) out.rate = v.rate;
    if (v.locale) out.locale = v.locale;
    if (desc) out.description = desc;
    if (v.preview_url) out.previewUrl = v.preview_url;
    if (Number(v.popularity || 0) > 0) out.popularity = Number(v.popularity);
    return out;
  });

  // Sort: Featured Core & Free Azure -> Starter -> Pro -> VIP
  const rankTier = { free: 1, starter: 2, pro: 3, vip: 4 };
  compact.sort((a, b) => {
    const aHero = CORE_HERO_IDS.has(a.id) ? 0 : (FEATURED_HINDI_IDS.has(a.id) ? 1 : 2);
    const bHero = CORE_HERO_IDS.has(b.id) ? 0 : (FEATURED_HINDI_IDS.has(b.id) ? 1 : 2);
    if (aHero !== bHero) return aHero - bHero;
    if (rankTier[a.tier] !== rankTier[b.tier]) return rankTier[a.tier] - rankTier[b.tier];
    return ((b.popularity || 0) - (a.popularity || 0)) || a.name.localeCompare(b.name);
  });

  // Compute language facets for frontend dropdown cleanly
  const langCounts = {};
  for (const v of compact) {
    if (!v.freeAllowed) continue; // Count playable voices accurately
    langCounts[v.language] = langCounts[v.language] || { id: v.language, label: v.language, flag: FLAG_MAP[v.langCode] || '🌍', count: 0 };
    langCounts[v.language].count++;
  }
  const topLanguages = Object.values(langCounts).sort((a, b) => b.count - a.count);

  const outPath = path.resolve(process.cwd(), 'public/data/json2videoVoices.json');
  const metaPath = path.resolve(process.cwd(), 'src/data/voiceCatalogMeta.json');
  const serverIndexPath = path.resolve(process.cwd(), 'netlify/functions/lib/voice-tiers-index.json');
  fs.writeFileSync(outPath, JSON.stringify(compact));
  fs.writeFileSync(metaPath, JSON.stringify({
    syncedAt: new Date().toISOString(),
    catalogueBuiltAt: first.catalogue?.built_at || null,
    stats,
    languages: topLanguages
  }, null, 2));
  fs.writeFileSync(serverIndexPath, JSON.stringify({
    syncedAt: new Date().toISOString(),
    stats,
    coreHeroIds: [...CORE_HERO_IDS],
    starterIds: compact.filter(v => v.tier === 'starter').map(v => v.id),
    vipIds: compact.filter(v => !v.freeAllowed).map(v => v.id),
    azureIds: compact.filter(v => v.provider === 'azure').map(v => v.id)
  }));

  const bytes = fs.statSync(outPath).size;
  const idxBytes = fs.statSync(serverIndexPath).size;
  console.log('SYNC COMPLETE:', { ...stats, outBytes: bytes, outMB: (bytes / (1024 * 1024)).toFixed(2), idxKB: (idxBytes / 1024).toFixed(1), languageCount: topLanguages.length });

  await client.close();
}

main().catch(e => { console.error(e); process.exit(1); });
