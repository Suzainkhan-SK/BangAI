import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://suzainkhan8360_db_user:3bvuvLwwzo7kd4OH@viral-shorts-ai-studio.shfhvsw.mongodb.net/viral-shorts-ai-studio?retryWrites=true&w=majority';

const FALLBACK_J2V = [
  '5RBJDXZfAjfT1CSJ6F18DlZ7hvACfw7hfCtEdC1p', 'tA9Kml9h7e08F425E2l0d5N6n2d9k5n1s1v2M4a2',
  'i8s6k2N0b8f0Q5P2O4A4a9O5s9F8v8b2r7n2L9Q5', 'k4f2J2y1m7b8V6M2G7A7P7j2Z2t6J5e4C3Q7I8M2',
  'M8x1o0S8Q9j3M3T4X9t1d3F0x1W5G3z1U0p0d8Z7', 'x2e4z3A3F5H2R3P7A2y0U4T7P7O4R4U6v3d9y3O1',
  'u3f0b6K3D4E9c2x3T5V0N3T7a2e2U3G3X8Z5T6B9', 'Z7f1x5z2O6c7R7R0Y8B5m2w3J3R4C4e4J3o0a6D9',
  'z1Z9t5W3K8c7T9X4O5Z1O7d8z7W5N9R2w4v7T6H4', 'U6c8O8e7L6V8W4Y4H9C5w0L1y2k4V7R5Y3Q9D6J9',
  'X0v4d8C2X4X9d5H1T1W7D6E1C7G4W8v0c7Y4C4Z8', 'f8Z1p4R4N9Z2b3X7K6E0V0H4b3Y3H7L1I2t9D4f9'
];

async function main() {
  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db('viral-shorts-ai-studio');

  // 1. Audit & clean Zvid keys
  const zvidDoc = await db.collection('api_keys').findOne({ _id: 'zvid_keys' });
  const rawZvid = [...new Set([...(zvidDoc?.pool || []), ...(zvidDoc?.keys || [])]
    .map(k => (typeof k === 'string' ? k : k?.key))
    .filter(Boolean))];

  const keptZvid = [];
  const purgedZvid = [];
  for (const k of rawZvid) {
    try {
      const r = await fetch('https://api.zvid.io/api/credits/balance', {
        headers: { 'x-api-key': k },
        signal: AbortSignal.timeout(8000)
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && typeof data.balance === 'number') {
        keptZvid.push({ key: k, balance: data.balance, status: 'active' });
        console.log('ZVID OK:', `${k.slice(0, 12)}...`, 'balance =', data.balance);
      } else {
        const code = String(data?.error || data?.code || `HTTP_${r.status}`);
        const msg = String(data?.message || '');
        if (r.status === 401 || r.status === 403 || code.includes('SUSPENDED') || msg.toLowerCase().includes('suspended')) {
          purgedZvid.push({ key: k, status: r.status, error: code, message: msg });
          console.log('ZVID PURGED (suspended/invalid):', `${k.slice(0, 12)}...`, r.status, code);
        } else {
          keptZvid.push({ key: k, balance: 0, status: 'warning', error: code });
          console.log('ZVID WARN:', `${k.slice(0, 12)}...`, r.status, data);
        }
      }
    } catch (e) {
      keptZvid.push({ key: k, balance: null, status: 'error', error: e.message });
    }
  }

  keptZvid.sort((a, b) => (b.balance || 0) - (a.balance || 0));
  const newZvidPool = keptZvid.map(x => x.key);
  await db.collection('api_keys').updateOne(
    { _id: 'zvid_keys' },
    {
      $set: {
        pool: newZvidPool,
        keys: newZvidPool,
        keyMeta: keptZvid,
        lastCleanedAt: new Date(),
        updatedAt: new Date()
      },
      ...(purgedZvid.length > 0 ? { $push: { purgedLog: { $each: purgedZvid.map(p => ({ ...p, purgedAt: new Date() })), $slice: -20 } } } : {})
    }
  );
  console.log('ZVID UPDATED:', { kept: newZvidPool.length, purged: purgedZvid.length });

  // 2. Audit & clean JSON2Video keys via free /v2/account
  const j2vDoc = await db.collection('api_keys').findOne({ _id: 'json2video_keys' });
  const rawJ2v = [...new Set([...(j2vDoc?.pool || []), ...(j2vDoc?.keys || []), ...FALLBACK_J2V]
    .map(k => (typeof k === 'string' ? k : k?.key))
    .filter(Boolean))];

  const healthyJ2v = [];
  const lowJ2v = [];
  const deadJ2v = [];
  let hasPaidKey = false;

  for (let i = 0; i < rawJ2v.length; i += 6) {
    const chunk = rawJ2v.slice(i, i + 6);
    await Promise.all(chunk.map(async (k) => {
      try {
        const r = await fetch('https://api.json2video.com/v2/account', {
          headers: { 'x-api-key': k },
          signal: AbortSignal.timeout(8000)
        });
        if (r.status === 401 || r.status === 403) {
          deadJ2v.push({ key: k, reason: `HTTP_${r.status}` });
          return;
        }
        const d = await r.json().catch(() => ({}));
        const sec = Number(d?.remaining_quota?.time ?? -1);
        const planId = Number(d?.plan_id || 0);
        if (planId > 0) hasPaidKey = true;
        if (sec <= 0) {
          deadJ2v.push({ key: k, reason: '0s_quota', planName: d?.plan_name || 'Free' });
        } else if (sec < 5) {
          lowJ2v.push({ key: k, seconds: sec, planId, planName: d?.plan_name || 'Free' });
        } else {
          healthyJ2v.push({ key: k, seconds: sec, planId, planName: d?.plan_name || 'Free', pausedReason: d?.paused_reason || null });
        }
      } catch (e) {
        lowJ2v.push({ key: k, seconds: 5, reason: e.message });
      }
    }));
  }

  // Sort healthy keys: paid keys first, then highest remaining seconds first!
  healthyJ2v.sort((a, b) => (b.planId - a.planId) || (b.seconds - a.seconds));
  lowJ2v.sort((a, b) => (b.seconds - a.seconds));
  const cleanedJ2v = [...healthyJ2v, ...lowJ2v];
  const cleanedPool = cleanedJ2v.map(x => x.key);

  await db.collection('api_keys').updateOne(
    { _id: 'json2video_keys' },
    {
      $set: {
        pool: cleanedPool,
        keys: cleanedPool,
        hasPaidKey,
        keyMeta: cleanedJ2v.slice(0, 120),
        lastCleanedAt: new Date(),
        updatedAt: new Date()
      },
      ...(deadJ2v.length > 0 ? { $push: { purgedLog: { $each: deadJ2v.map(p => ({ ...p, purgedAt: new Date() })), $slice: -50 } } } : {})
    }
  );
  console.log('J2V UPDATED:', {
    totalChecked: rawJ2v.length,
    healthy5Plus: healthyJ2v.length,
    low1to4s: lowJ2v.length,
    purgedDeadOrZero: deadJ2v.length,
    hasPaidKey,
    top5Sec: healthyJ2v.slice(0, 5).map(x => `${x.key.slice(0, 8)}=${x.seconds}s`)
  });

  await client.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
