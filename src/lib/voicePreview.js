/**
 * Robust Client-Side Voice Synthesis & High-Resilience Audio Playback Utility
 * Features:
 * 1. Web Audio API (AudioContext) gesture unlocking to bypass browser autoplay limits.
 * 2. Active silent keep-alive looping on HTMLAudioElement during render wait.
 * 3. Automatic failover: HTMLAudioElement -> Web Audio API decodeAudioData playback.
 * 4. Resilient serverless polling up to 90s for JSON2Video and ElevenLabs.
 */

import { getAuthToken, updateStoredUserBilling } from '../utils/authClient';
import {
  DEFAULT_VOICE_MODEL,
  resolveVoiceModelClient,
  supportsVoiceAudioTags,
  stripVoiceAudioTags
} from '../data/voices';

// 44-byte silent WAV data URI
const SILENT_AUDIO = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let globalAudioCtx = null;
let activeWebAudioSource = null;

/**
 * Unlocks or resumes the Web Audio API AudioContext during a user gesture (click/tap).
 * Once transitioned to 'running', it remains unlocked for the lifetime of the page.
 */
export function unlockAudioContext() {
  try {
    if (!globalAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        globalAudioCtx = new AudioCtx();
      }
    }
    if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
      globalAudioCtx.resume().catch(() => {});
    }
  } catch (e) {}
  return globalAudioCtx;
}

/**
 * Synchronously creates and primes an Audio element during a user click event.
 * Keeps the audio element actively playing a silent loop during the 10-25s render
 * so the browser's media session pipeline does not expire.
 */
export function createPrimedAudio() {
  unlockAudioContext();

  const audio = new Audio();
  try {
    audio.src = SILENT_AUDIO;
    audio.loop = true; // Stay in playing state during long renders
    const p = audio.play();
    if (p !== undefined) {
      p.catch(() => {});
    }
  } catch (e) {}
  return audio;
}

/**
 * Plays audio using Web Audio API buffer decoding.
 * Completely immune to HTML5 Audio autoplay policy once AudioContext is resumed.
 */
export async function playWithWebAudio(audioSrc, { volume = 1.0, onEnded, onTimeUpdate } = {}) {
  try {
    const ctx = unlockAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    let arrayBuffer = null;

    if (audioSrc.startsWith('data:')) {
      const base64Index = audioSrc.indexOf('base64,');
      const base64 = base64Index !== -1 ? audioSrc.substring(base64Index + 7) : audioSrc;
      const binaryStr = atob(base64);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      arrayBuffer = bytes.buffer;
    } else {
      const token = getAuthToken();
      const isSameOriginApi = audioSrc.startsWith('/.netlify/functions/');
      const res = await fetch(audioSrc, isSameOriginApi && token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status} loading audio buffer`);
      arrayBuffer = await res.arrayBuffer();
    }

    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    
    // Stop any previously playing web audio source
    if (activeWebAudioSource) {
      try { activeWebAudioSource.stop(); } catch (e) {}
      activeWebAudioSource = null;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1, Number(volume) || 1.0));

    source.connect(gainNode);
    gainNode.connect(ctx.destination);

    const startTime = ctx.currentTime;
    let timeInterval = null;

    if (typeof onTimeUpdate === 'function') {
      timeInterval = setInterval(() => {
        const elapsed = ctx.currentTime - startTime;
        if (elapsed <= audioBuffer.duration) {
          onTimeUpdate(elapsed, audioBuffer.duration);
        } else {
          clearInterval(timeInterval);
        }
      }, 100);
    }

    source.onended = () => {
      if (timeInterval) clearInterval(timeInterval);
      activeWebAudioSource = null;
      if (typeof onEnded === 'function') onEnded();
    };

    activeWebAudioSource = source;
    source.start(0);

    return {
      duration: audioBuffer.duration,
      stop: () => {
        if (timeInterval) clearInterval(timeInterval);
        try { source.stop(); } catch (e) {}
        activeWebAudioSource = null;
      }
    };
  } catch (err) {
    console.warn('[VoicePreview] Web Audio playback failed:', err.message);
    return false;
  }
}

/**
 * Synthesizes voice audio preview and polls until completed if asynchronous.
 * Supports up to 90s timeout to guarantee completion on a single tap.
 */
const VOICE_CLIENT_CACHE = new Map();
const VOICE_SAMPLE_CACHE = new Map();

export function base64ToBlobUrl(base64, mimeType = 'audio/mp4') {
  if (!base64) return null;
  const cleanB64 = String(base64).includes('base64,') ? String(base64).split('base64,')[1] : String(base64);
  const safeMime = mimeType === 'video/mp4' ? 'audio/mp4' : (mimeType || 'audio/mp4');
  const binaryStr = atob(cleanB64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: safeMime }));
}

async function resolveItemPlayableUrl(item, authToken) {
  if (!item) return null;
  if (item.audio) {
    return base64ToBlobUrl(item.audio, item.mimeType || 'audio/mp4');
  }
  if (item.streamUrl) {
    try {
      const res = await fetch(item.streamUrl, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 256) {
          return URL.createObjectURL(new Blob([blob], { type: 'audio/mp4' }));
        }
      }
    } catch (_) {}
  }
  return item.audioUrl || null;
}

export async function synthesizeVoicePreview({
  voiceId,
  text,
  speed = 1.10,
  provider,
  voiceModel,
  model,
  enableAudioTags = true,
  maxPollMs = 90000,
  pollIntervalMs = 1100,
  signal
}) {
  if (!voiceId || !text) {
    throw new Error('voiceId and text are required for voice synthesis');
  }

  const trimmedText = String(text).trim().substring(0, 520);
  const resolvedModel = resolveVoiceModelClient(voiceModel || model, provider === 'azure' ? 'azure' : voiceId);
  const allowTags = enableAudioTags !== false && supportsVoiceAudioTags(resolvedModel, voiceId);
  const synthText = allowTags ? trimmedText : (stripVoiceAudioTags(trimmedText) || trimmedText);
  const cacheKey = `${resolvedModel}:${voiceId}:${Number(speed || 1).toFixed(2)}:${allowTags ? 'tags' : 'plain'}:${synthText}`;
  if (VOICE_CLIENT_CACHE.has(cacheKey)) {
    return VOICE_CLIENT_CACHE.get(cacheKey);
  }

  const authToken = getAuthToken();

  const res = await fetch('/.netlify/functions/preview-voice', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
    },
    body: JSON.stringify({
      voiceId,
      text: synthText,
      speed,
      voiceModel: resolvedModel,
      enableAudioTags: enableAudioTags !== false,
      ...(provider ? { provider } : {})
    }),
    signal
  });

  const data = await res.json().catch(() => ({}));
  if (data.billing) {
    updateStoredUserBilling(data.billing);
  }
  if (!res.ok || !data.success) {
    throw new Error(data.message || data.error || `Voice preview request failed with HTTP ${res.status}`);
  }

  if (data.audio || data.audioUrl || data.streamUrl) {
    const src = await resolveItemPlayableUrl(data, authToken);
    if (src) {
      VOICE_CLIENT_CACHE.set(cacheKey, src);
      return src;
    }
  }

  if (data.project) {
    let projectId = data.project;
    const startTime = Date.now();

    while (Date.now() - startTime < maxPollMs) {
      if (signal?.aborted) {
        throw new Error('Synthesis cancelled by user');
      }

      await new Promise(resolve => setTimeout(resolve, pollIntervalMs));

      const pollUrl = `/.netlify/functions/preview-voice?project=${encodeURIComponent(projectId)}`;
      try {
        const pollRes = await fetch(pollUrl, {
          headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : undefined,
          signal
        });
        if (pollRes.ok) {
          const pollData = await pollRes.json().catch(() => ({}));
          if (pollData.billing) {
            updateStoredUserBilling(pollData.billing);
          }

          if (pollData.replaceProject && pollData.replaceProject !== projectId) {
            projectId = pollData.replaceProject;
            continue;
          }

          if (pollData.success && (pollData.audio || pollData.audioUrl || pollData.streamUrl) && pollData.status !== 'running' && pollData.status !== 'rendering') {
            const src = await resolveItemPlayableUrl(pollData, authToken);
            if (src) {
              VOICE_CLIENT_CACHE.set(cacheKey, src);
              return src;
            }
          }

          if (pollData.status === 'error') {
            const termErr = new Error(pollData.error || 'Voice rendering failed on server');
            termErr.terminal = true;
            throw termErr;
          }
        }
      } catch (err) {
        if (signal?.aborted || err.name === 'AbortError' || err.terminal) {
          throw err;
        }
        console.warn('[VoicePreview] Poll ping hiccup, retrying...', err.message);
      }
    }

    throw new Error('Voice preview rendering timed out. Please retry.');
  }

  throw new Error('No audio returned from voice synthesis service');
}

/**
 * Resolves a 100% playable audio URL for ANY voice's "Sample" button:
 * - Azure CDN (*.mp3): plays directly (CORS clean + audio/mpeg)
 * - GCS / ElevenLabs / broken 401/404/text-plain URLs: fetches via authenticated CORS-clean proxy or auto-synthesizes & caches!
 */
export async function fetchVoiceSampleAudio(voice, { speed = 1.05, voiceModel, enableAudioTags = true, text } = {}) {
  if (!voice) throw new Error('Voice object required');
  const voiceKey = voice.provider === 'azure' ? voice.id : (voice.elevenLabsId || voice.id);
  const provider = voice.provider || (voice.elevenLabsId === '' && /^[a-z]{2,3}-[A-Z]{2,}/.test(voice.id) ? 'azure' : 'elevenlabs');
  const resolvedModel = resolveVoiceModelClient(voiceModel, provider === 'azure' ? 'azure' : voiceKey);
  const hasCustomOverride = Boolean(text) || (resolvedModel !== DEFAULT_VOICE_MODEL && resolvedModel !== 'azure') || enableAudioTags === false;
  const cacheId = `${resolvedModel}:${enableAudioTags !== false ? '1' : '0'}:${voiceKey}:${Number(speed || 1.05).toFixed(2)}:${text || voice.previewUrl || ''}`;

  if (VOICE_SAMPLE_CACHE.has(cacheId)) {
    return VOICE_SAMPLE_CACHE.get(cacheId);
  }

  const rawUrl = String(voice.previewUrl || '').trim();
  if (!hasCustomOverride && rawUrl.startsWith('https://cdn.json2video.com/')) {
    VOICE_SAMPLE_CACHE.set(cacheId, rawUrl);
    return rawUrl;
  }

  const authToken = getAuthToken();

  // Check cache / CORS-safe same-origin binary sample proxy if GCS or known voice (when no custom model/tag override)
  if (authToken && !hasCustomOverride) {
    const qs = new URLSearchParams({ sampleVoiceId: voiceKey });
    if (rawUrl.startsWith('https://storage.googleapis.com/eleven-public-prod/')) {
      qs.set('sampleUrl', rawUrl);
    }
    try {
      const proxyRes = await fetch(`/.netlify/functions/preview-voice?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      if (proxyRes.ok) {
        const proxyData = await proxyRes.json().catch(() => ({}));
        if (proxyData?.audio) {
          const blobUrl = base64ToBlobUrl(proxyData.audio, proxyData.mimeType || 'audio/mpeg');
          if (blobUrl) {
            VOICE_SAMPLE_CACHE.set(cacheId, blobUrl);
            return blobUrl;
          }
        }
      }
    } catch (_) {}
  }

  // Fallback or custom engine/tag audition: synthesize via JSON2Video elevenlabs-v4 / selected model
  const isIndic = /hindi|marathi|nepali/i.test(voice.language || '') || String(voice.flag || '').includes('🇮🇳');
  const sampleText = String(text || voice.sampleText || '').trim() || (
    isIndic
      ? 'नमस्ते, यह बैंग एआई स्टूडियो की आवाज़ का एक सैंपल है।'
      : 'Hi there, experience studio-quality AI narration powered by Bang AI.'
  );

  const synthUrl = await synthesizeVoicePreview({
    voiceId: voiceKey,
    text: sampleText,
    speed,
    provider,
    voiceModel: resolvedModel,
    enableAudioTags
  });
  if (synthUrl) {
    VOICE_SAMPLE_CACHE.set(cacheId, synthUrl);
  }
  return synthUrl;
}

/**
 * Attaches audio source to primed audio element and plays safely.
 * If HTML5 Audio playback is rejected by browser policy, automatically
 * falls back to Web Audio API buffer playback.
 */
export function playPrimedAudio(audio, audioSrc, { volume = 1.0, onEnded, onError, onTimeUpdate } = {}) {
  unlockAudioContext();

  if (!audio) {
    audio = new Audio();
  }

  try {
    audio.pause();
    audio.loop = false;
    audio.src = audioSrc;
    audio.volume = Math.max(0, Math.min(1, Number(volume) || 1.0));

    if (typeof onEnded === 'function') audio.onended = onEnded;
    if (typeof onError === 'function') audio.onerror = onError;
    if (typeof onTimeUpdate === 'function') audio.ontimeupdate = onTimeUpdate;

    audio.load();

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(async (err) => {
        console.warn('[VoicePreview] HTMLAudio play failed, switching to Web Audio API fallback:', err.message);
        const webAudioSuccess = await playWithWebAudio(audioSrc, {
          volume,
          onEnded,
          onTimeUpdate: (currentTime, duration) => {
            if (typeof onTimeUpdate === 'function') {
              try { audio.currentTime = currentTime; } catch (_) {}
              onTimeUpdate();
            }
          }
        });
        if (!webAudioSuccess) {
          if (typeof onError === 'function') onError(err);
        }
      });
    }
  } catch (e) {
    console.warn('[VoicePreview] Playback exception, switching to Web Audio fallback:', e.message);
    playWithWebAudio(audioSrc, { volume, onEnded }).then(res => {
      if (!res && typeof onError === 'function') onError(e);
    });
  }

  return audio;
}
