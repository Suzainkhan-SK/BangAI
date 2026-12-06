// Netlify Function: upload-music
// GET    /.netlify/functions/upload-music?id=<trackId>  -> Public HTTP 200/206 Range-capable audio stream (for browser, Zvid, Modal, n8n)
// GET    /.netlify/functions/upload-music?list=1        -> Authenticated user's BYOM uploaded tracks & storage config
// POST   /.netlify/functions/upload-music               -> Upload BYOM track (R2 Presigned PUT up to 30MB OR Netlify Blobs Day-1 up to 4.2MB)
// DELETE /.netlify/functions/upload-music?id=<trackId>  -> Delete user's own BYOM track

import crypto from 'crypto';
import { getDb } from './db.js';
import { extractUserFromAuthHeader } from './lib/auth.js';
import { findUserByIdentity, resolveUserPlanId, assertUserActive } from './lib/billing-engine.js';
import {
  getR2Config,
  createR2PresignedPutUrl,
  validateAudioBinary,
  storeAudioBlob,
  readAudioBlob,
  deleteAudioBlob,
  resolveSiteOrigin,
  MAX_BLOBS_UPLOAD_BYTES,
  MAX_R2_UPLOAD_BYTES
} from './lib/r2-storage.js';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS'
};

const BYOM_PLAN_CAPS = {
  free: 2,
  starter: 10,
  pro: 50,
  agency: 200
};

function sanitizeTrackName(rawName = 'Custom Track') {
  return String(rawName || 'Custom Track')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^a-zA-Z0-9\s\-_()&+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Custom BGM Track';
}

function buildStreamResponse(buffer, mimeType, event) {
  const total = buffer.length;
  const rangeHeader = event?.headers?.range || event?.headers?.Range || '';
  const baseHeaders = {
    'Content-Type': mimeType || 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    'Cache-Control': 'public, max-age=604800, immutable'
  };

  if (event.httpMethod === 'HEAD') {
    return {
      statusCode: 200,
      headers: { ...baseHeaders, 'Content-Length': String(total) },
      body: ''
    };
  }

  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    let start = startStr ? parseInt(startStr, 10) : 0;
    let end = endStr ? parseInt(endStr, 10) : total - 1;
    if (!Number.isFinite(start) || start < 0) start = 0;
    if (!Number.isFinite(end) || end >= total) end = total - 1;
    if (start > end || start >= total) {
      return {
        statusCode: 416,
        headers: { ...baseHeaders, 'Content-Range': `bytes */${total}` },
        body: ''
      };
    }
    const slice = buffer.subarray(start, end + 1);
    return {
      statusCode: 206,
      isBase64Encoded: true,
      headers: {
        ...baseHeaders,
        'Content-Length': String(slice.length),
        'Content-Range': `bytes ${start}-${end}/${total}`
      },
      body: slice.toString('base64')
    };
  }

  return {
    statusCode: 200,
    isBase64Encoded: true,
    headers: {
      ...baseHeaders,
      'Content-Length': String(total)
    },
    body: buffer.toString('base64')
  };
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  const db = await getDb().catch(() => null);

  // ─── 1. PUBLIC STREAM / HEAD BY TRACK ID ────────────────────────────────────
  if ((event.httpMethod === 'GET' || event.httpMethod === 'HEAD') && event.queryStringParameters?.id) {
    try {
      const trackId = String(event.queryStringParameters.id).trim();
      let trackDoc = null;
      if (db) {
        trackDoc = await db.collection('user_music_tracks').findOne({ id: trackId })
          || await db.collection('design_studio_music').findOne({ id: trackId });
      }

      const blobKey = trackDoc?.blobKey || trackId;
      if (trackDoc?.storageBackend === 'r2' && trackDoc?.audioUrl && !trackDoc.audioUrl.includes('upload-music?id=')) {
        return {
          statusCode: 302,
          headers: {
            Location: trackDoc.audioUrl,
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=3600'
          },
          body: ''
        };
      }

      const blob = await readAudioBlob({ event, db, blobKey });
      if (!blob?.buffer) {
        return {
          statusCode: 404,
          headers: JSON_HEADERS,
          body: JSON.stringify({ error: 'Audio track not found or removed.' })
        };
      }

      return buildStreamResponse(blob.buffer, trackDoc?.mimeType || blob.mimeType, event);
    } catch (err) {
      console.error('[upload-music STREAM] error:', err.message);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Failed to stream audio track' })
      };
    }
  }

  // ─── AUTHENTICATED ROUTES BELOW ─────────────────────────────────────────────
  const auth = await extractUserFromAuthHeader(event, db);
  if (!auth?.userId) {
    return {
      statusCode: 401,
      headers: JSON_HEADERS,
      body: JSON.stringify({ success: false, error: 'Sign in required to manage custom music tracks.' })
    };
  }
  if (!db) {
    return {
      statusCode: 503,
      headers: JSON_HEADERS,
      body: JSON.stringify({ success: false, error: 'Database unavailable' })
    };
  }

  const userDoc = await findUserByIdentity(db, { userId: auth.userId, email: auth.email });
  if (userDoc) {
    const activeCheck = assertUserActive(userDoc);
    if (!activeCheck.ok) {
      return {
        statusCode: activeCheck.statusCode || 403,
        headers: JSON_HEADERS,
        body: JSON.stringify({ success: false, error: activeCheck.message })
      };
    }
  }

  const uid = String(userDoc?.id || userDoc?._id || auth.userId);
  const planId = userDoc ? resolveUserPlanId(userDoc) : 'free';
  const maxByomTracks = userDoc?.unlimitedCredits ? 999 : (BYOM_PLAN_CAPS[planId] ?? 2);
  const r2Cfg = getR2Config();
  const siteOrigin = resolveSiteOrigin(event);

  // ─── 2. LIST USER'S BYOM TRACKS ─────────────────────────────────────────────
  if (event.httpMethod === 'GET') {
    const tracks = await db.collection('user_music_tracks')
      .find({ userId: uid, status: { $ne: 'deleted' } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        success: true,
        r2Configured: r2Cfg.configured,
        maxUploadBytes: r2Cfg.configured ? MAX_R2_UPLOAD_BYTES : MAX_BLOBS_UPLOAD_BYTES,
        maxTracks: maxByomTracks,
        usedTracks: tracks.length,
        tracks: tracks.map(t => ({
          id: t.id,
          name: t.name,
          mood: t.mood || 'Custom Upload',
          category: 'byom',
          source: 'byom',
          duration: t.duration || 'Custom',
          durationSec: t.durationSec || null,
          bpm: t.bpm || 'BYOM',
          audioUrl: t.audioUrl,
          previewUrl: t.audioUrl,
          storageBackend: t.storageBackend,
          fileSize: t.fileSize || 0,
          copyrightCleared: Boolean(t.copyrightCleared),
          createdAt: t.createdAt
        }))
      })
    };
  }

  // ─── 3. UPLOAD / PRESIGN / CONFIRM BYOM TRACK ───────────────────────────────
  if (event.httpMethod === 'POST') {
    try {
      const body = JSON.parse(event.body || '{}');
      const rawB64Input = body.audioBase64 || body.base64Data || body.data || '';
      const rawFilename = String(body.filename || body.fileName || 'track.mp3');
      const action = body.action || (rawB64Input ? 'upload' : (r2Cfg.configured ? 'presign' : 'upload'));

      if (action === 'confirm') {
        const trackId = String(body.trackId || '').trim();
        const existing = await db.collection('user_music_tracks').findOne({ id: trackId, userId: uid });
        if (!existing) {
          return { statusCode: 404, headers: JSON_HEADERS, body: JSON.stringify({ success: false, error: 'Track not found' }) };
        }
        await db.collection('user_music_tracks').updateOne(
          { id: trackId, userId: uid },
          {
            $set: {
              status: 'ready',
              durationSec: Number(body.durationSec || existing.durationSec || 30),
              duration: body.duration || existing.duration || 'Custom',
              updatedAt: new Date()
            }
          }
        );
        return {
          statusCode: 200,
          headers: JSON_HEADERS,
          body: JSON.stringify({
            success: true,
            track: {
              id: existing.id,
              name: existing.name,
              mood: existing.mood,
              category: 'byom',
              source: 'byom',
              duration: body.duration || existing.duration || 'Custom',
              durationSec: Number(body.durationSec || existing.durationSec || 30),
              audioUrl: existing.audioUrl,
              previewUrl: existing.audioUrl,
              copyrightCleared: true
            }
          })
        };
      }

      const isRightsConfirmed = body.attestedRights === true || body.rightsAttested === true;
      if (!isRightsConfirmed) {
        return {
          statusCode: 400,
          headers: JSON_HEADERS,
          body: JSON.stringify({
            success: false,
            error: 'Please confirm that you own the commercial rights or have a valid CC0/royalty-free license for this audio.'
          })
        };
      }

      const activeCount = await db.collection('user_music_tracks').countDocuments({ userId: uid, status: 'ready' });
      if (activeCount >= maxByomTracks) {
        return {
          statusCode: 403,
          headers: JSON_HEADERS,
          body: JSON.stringify({
            success: false,
            errorCode: 'BYOM_TRACK_LIMIT',
            error: `Your ${planId.toUpperCase()} plan allows up to ${maxByomTracks} saved custom music tracks. Delete an unused track or upgrade your plan.`
          })
        };
      }

      const trackId = `byom_${crypto.randomBytes(8).toString('hex')}`;
      const cleanTitle = sanitizeTrackName(body.name || rawFilename || 'Custom BGM');
      const moodLabel = String(body.mood || 'Personal Commercial / Custom').slice(0, 60);
      const durationSec = body.durationSec ? Math.round(Number(body.durationSec)) : null;
      const durationText = durationSec
        ? `${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}`
        : 'Custom';

      // Path A: Direct-to-Cloudflare-R2 Presigned PUT (up to 30MB)
      if (action === 'presign') {
        if (!r2Cfg.configured) {
          return {
            statusCode: 400,
            headers: JSON_HEADERS,
            body: JSON.stringify({
              success: false,
              error: 'Cloudflare R2 is not configured yet; upload audio directly (up to 4.2MB) instead.'
            })
          };
        }

        const fileSize = Number(body.fileSize || 0);
        if (fileSize > MAX_R2_UPLOAD_BYTES) {
          return {
            statusCode: 400,
            headers: JSON_HEADERS,
            body: JSON.stringify({ success: false, error: 'File exceeds maximum 30 MB limit.' })
          };
        }

        const ext = String(rawFilename || 'track.mp3').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
        const contentType = String(body.mimeType || 'audio/mpeg').startsWith('audio/') ? body.mimeType : 'audio/mpeg';
        const objectKey = `byom/${uid}/${trackId}.${ext}`;
        const signed = createR2PresignedPutUrl({ objectKey, contentType, expiresInSeconds: 300 });

        await db.collection('user_music_tracks').insertOne({
          id: trackId,
          userId: uid,
          userEmail: auth.email || '',
          name: cleanTitle,
          mood: moodLabel,
          category: 'byom',
          source: 'byom',
          duration: durationText,
          durationSec,
          fileSize,
          mimeType: contentType,
          storageBackend: 'r2',
          objectKey: signed.objectKey,
          audioUrl: signed.publicUrl,
          previewUrl: signed.publicUrl,
          copyrightCleared: true,
          status: 'pending',
          createdAt: new Date()
        });

        return {
          statusCode: 200,
          headers: JSON_HEADERS,
          body: JSON.stringify({
            success: true,
            mode: 'r2_presign',
            trackId,
            putUrl: signed.putUrl,
            publicUrl: signed.publicUrl,
            contentType,
            expiresIn: signed.expiresInSeconds
          })
        };
      }

      // Path B: Direct Day-1 Upload via Netlify Blobs / Mongo Buffer (up to 4.2MB)
      const rawB64 = String(rawB64Input || '').replace(/^data:[^;]+;base64,/, '').trim();
      if (!rawB64) {
        return {
          statusCode: 400,
          headers: JSON_HEADERS,
          body: JSON.stringify({ success: false, error: 'audioBase64 (or base64Data) payload is required.' })
        };
      }

      const buffer = Buffer.from(rawB64, 'base64');
      if (buffer.length > MAX_BLOBS_UPLOAD_BYTES) {
        return {
          statusCode: 413,
          headers: JSON_HEADERS,
          body: JSON.stringify({
            success: false,
            error: `File size ${(buffer.length / (1024 * 1024)).toFixed(2)} MB exceeds direct 4.2 MB upload limit${r2Cfg.configured ? ' — use R2 upload for up to 30 MB.' : '.'}`
          })
        };
      }

      const sigCheck = validateAudioBinary(buffer, rawFilename || 'track.mp3', body.mimeType || '');
      if (!sigCheck.valid) {
        return { statusCode: 400, headers: JSON_HEADERS, body: JSON.stringify({ success: false, error: sigCheck.error }) };
      }

      const blobKey = `byom_${uid}_${trackId}.${sigCheck.ext}`;
      const stored = await storeAudioBlob({
        event,
        db,
        blobKey,
        buffer,
        mimeType: sigCheck.mimeType
      });

      const streamUrl = `${siteOrigin}/.netlify/functions/upload-music?id=${encodeURIComponent(trackId)}`;
      const doc = {
        id: trackId,
        userId: uid,
        userEmail: auth.email || '',
        name: cleanTitle,
        mood: moodLabel,
        category: 'byom',
        source: 'byom',
        duration: durationText,
        durationSec,
        bpm: 'BYOM',
        fileSize: buffer.length,
        mimeType: sigCheck.mimeType,
        storageBackend: stored.backend,
        blobKey: stored.blobKey,
        audioUrl: streamUrl,
        previewUrl: streamUrl,
        copyrightCleared: true,
        status: 'ready',
        createdAt: new Date()
      };

      await db.collection('user_music_tracks').insertOne(doc);

      return {
        statusCode: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          success: true,
          mode: stored.backend,
          track: {
            id: doc.id,
            name: doc.name,
            mood: doc.mood,
            category: 'byom',
            source: 'byom',
            duration: doc.duration,
            durationSec: doc.durationSec,
            bpm: doc.bpm,
            audioUrl: doc.audioUrl,
            previewUrl: doc.previewUrl,
            fileSize: doc.fileSize,
            copyrightCleared: true,
            createdAt: doc.createdAt
          }
        })
      };
    } catch (err) {
      console.error('[upload-music POST] error:', err.message);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({ success: false, error: err.message || 'Upload failed' })
      };
    }
  }

  // ─── 4. DELETE USER'S BYOM TRACK ────────────────────────────────────────────
  if (event.httpMethod === 'DELETE') {
    const trackId = String(event.queryStringParameters?.id || '').trim();
    if (!trackId) {
      return { statusCode: 400, headers: JSON_HEADERS, body: JSON.stringify({ success: false, error: 'Track id is required' }) };
    }
    const trackDoc = await db.collection('user_music_tracks').findOne({ id: trackId, userId: uid });
    if (!trackDoc) {
      return { statusCode: 404, headers: JSON_HEADERS, body: JSON.stringify({ success: false, error: 'Custom track not found' }) };
    }
    if (trackDoc.blobKey) {
      await deleteAudioBlob({ event, db, blobKey: trackDoc.blobKey });
    }
    await db.collection('user_music_tracks').deleteOne({ id: trackId, userId: uid });
    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({ success: true, deletedId: trackId })
    };
  }

  return { statusCode: 405, headers: JSON_HEADERS, body: JSON.stringify({ error: 'Method Not Allowed' }) };
};
