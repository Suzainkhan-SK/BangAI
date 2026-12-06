// Shared BYOM & Admin Audio Storage Engine (Cloudflare R2 SigV4 Presigned PUT + Day-1 Netlify Blobs + Magic-Byte Validator)
import crypto from 'crypto';
import { connectLambda, getStore } from '@netlify/blobs';

export const ALLOWED_AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'webm']);
export const EXTENSION_TO_MIME = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  webm: 'audio/webm'
};

export const MAX_BLOBS_UPLOAD_BYTES = Math.floor(4.2 * 1024 * 1024); // Safe inside Netlify 6MB base64 JSON limit
export const MAX_R2_UPLOAD_BYTES = 30 * 1024 * 1024; // 30MB direct-to-R2 PUT limit

export function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = (process.env.R2_BUCKET_NAME || '').trim();
  const publicBaseUrl = (process.env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');

  const configured = Boolean(accountId && accessKeyId && secretAccessKey && bucket && publicBaseUrl);
  return {
    configured,
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl,
    endpointHost: accountId ? `${accountId}.r2.cloudflarestorage.com` : ''
  };
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

/**
 * Pure Node crypto AWS SigV4 Presigned PUT URL for Cloudflare R2 (zero heavy SDK bloat).
 */
export function createR2PresignedPutUrl({
  objectKey,
  contentType = 'audio/mpeg',
  expiresInSeconds = 300
}) {
  const cfg = getR2Config();
  if (!cfg.configured) {
    throw new Error('Cloudflare R2 environment variables are not configured');
  }

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const host = cfg.endpointHost;
  const cleanKey = String(objectKey).replace(/^\/+/, '');
  const encodedPath = `/${encodeRfc3986(cfg.bucket)}/${cleanKey.split('/').map(encodeRfc3986).join('/')}`;

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const signedHeaders = 'content-type;host';
  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresInSeconds),
    'X-Amz-SignedHeaders': signedHeaders
  });

  // Sort query parameters lexicographically per AWS SigV4 spec
  const sortedEntries = [...queryParams.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuerystring = sortedEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const canonicalRequest = [
    'PUT',
    encodedPath,
    canonicalQuerystring,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD'
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const putUrl = `https://${host}${encodedPath}?${canonicalQuerystring}&X-Amz-Signature=${signature}`;
  const publicUrl = `${cfg.publicBaseUrl}/${cleanKey}`;

  return { putUrl, publicUrl, objectKey: cleanKey, expiresInSeconds };
}

/**
 * Validate uploaded audio file extension, size, and binary magic bytes (blocks masqueraded HTML/scripts).
 */
export function validateAudioBinary(buffer, filename = '', declaredMime = '') {
  if (!buffer || buffer.length < 16) {
    return { valid: false, error: 'Audio payload is empty or corrupted.' };
  }

  const ext = String(filename.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (ext && !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
    return { valid: false, error: `Unsupported extension .${ext}. Allowed: MP3, WAV, M4A, AAC, OGG, FLAC.` };
  }

  // Reject HTML / SVG / executable payloads
  const headAscii = buffer.subarray(0, 64).toString('utf8').trim().toLowerCase();
  if (headAscii.startsWith('<html') || headAscii.startsWith('<!doctype') || headAscii.startsWith('<svg') || headAscii.startsWith('{') || headAscii.startsWith('#!')) {
    return { valid: false, error: 'Uploaded content does not appear to be valid audio.' };
  }

  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];

  const isId3Mp3 = b0 === 0x49 && b1 === 0x44 && b2 === 0x33; // "ID3"
  const isMpegFrame = b0 === 0xFF && (b1 & 0xE0) === 0xE0; // MP3/AAC ADTS sync word
  const isRiffWav = b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46; // "RIFF"
  const isOgg = b0 === 0x4F && b1 === 0x67 && b2 === 0x67 && b3 === 0x53; // "OggS"
  const isFlac = b0 === 0x66 && b1 === 0x4C && b2 === 0x61 && b3 === 0x43; // "fLaC"
  const isFtypM4a = buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  const isWebm = b0 === 0x1A && b1 === 0x45 && b2 === 0xDF && b3 === 0xA3; // EBML

  if (!isId3Mp3 && !isMpegFrame && !isRiffWav && !isOgg && !isFlac && !isFtypM4a && !isWebm) {
    return { valid: false, error: 'Unrecognized audio signature. Please upload a real MP3, WAV, M4A, OGG, AAC, or FLAC file.' };
  }

  const normalizedMime = EXTENSION_TO_MIME[ext] || (String(declaredMime || '').startsWith('audio/') ? declaredMime : 'audio/mpeg');
  return {
    valid: true,
    ext: ext || 'mp3',
    mimeType: normalizedMime
  };
}

/**
 * Store binary audio in Netlify Blobs (Day-1 production default), falling back cleanly to MongoDB Binary buffer in local dev.
 */
export async function storeAudioBlob({ event, db, blobKey, buffer, mimeType }) {
  // Attempt Netlify Blobs first when running in Netlify runtime
  if (event?.blobs) {
    try {
      connectLambda(event);
      const store = getStore({ name: 'bangai-bgm', consistency: 'strong' });
      await store.set(blobKey, buffer, {
        metadata: { mimeType, size: buffer.length, uploadedAt: new Date().toISOString() }
      });
      return { backend: 'netlify_blobs', blobKey };
    } catch (err) {
      console.warn('[r2-storage] Netlify Blobs store warning, falling back to MongoDB buffer:', err.message);
    }
  }

  if (db) {
    await db.collection('design_music_blobs').updateOne(
      { _id: blobKey },
      {
        $set: {
          _id: blobKey,
          mimeType,
          size: buffer.length,
          data: buffer,
          createdAt: new Date()
        }
      },
      { upsert: true }
    );
    return { backend: 'mongo_blob', blobKey };
  }

  throw new Error('No audio storage backend available.');
}

/**
 * Read binary audio from Netlify Blobs or MongoDB Binary fallback.
 */
export async function readAudioBlob({ event, db, blobKey }) {
  if (event?.blobs) {
    try {
      connectLambda(event);
      const store = getStore({ name: 'bangai-bgm', consistency: 'strong' });
      const res = await store.getWithMetadata(blobKey, { type: 'arrayBuffer' });
      if (res && res.data) {
        return {
          buffer: Buffer.from(res.data),
          mimeType: res.metadata?.mimeType || 'audio/mpeg'
        };
      }
    } catch (_) {}
  }

  if (db) {
    const doc = await db.collection('design_music_blobs').findOne({ _id: blobKey });
    if (doc?.data) {
      const raw = Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data.buffer || doc.data);
      return {
        buffer: raw,
        mimeType: doc.mimeType || 'audio/mpeg'
      };
    }
  }

  return null;
}

export async function deleteAudioBlob({ event, db, blobKey }) {
  if (!blobKey) return;
  if (event?.blobs) {
    try {
      connectLambda(event);
      const store = getStore({ name: 'bangai-bgm' });
      await store.delete(blobKey);
    } catch (_) {}
  }
  if (db) {
    await db.collection('design_music_blobs').deleteOne({ _id: blobKey }).catch(() => {});
  }
}

/**
 * Derive public base origin reliably across Netlify deploys & custom domains.
 */
export function resolveSiteOrigin(event) {
  const envUrl = (process.env.URL || process.env.DEPLOY_PRIME_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl.startsWith('http')) return envUrl;
  const proto = event?.headers?.['x-forwarded-proto'] || 'https';
  const host = event?.headers?.['x-forwarded-host'] || event?.headers?.host || 'bangai.netlify.app';
  return `${proto}://${host}`;
}
