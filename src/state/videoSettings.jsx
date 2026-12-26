import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { DEFAULT_MUSIC_ID, resolveMusicId } from '../data/musicTracks.js';
import { DEFAULT_VOICE_MODEL, resolveVoiceModelClient } from '../data/voices.js';
import { migrateSubtitleSettings } from '../lib/json2videoSubtitles.js';
import { getTemplateProfile } from '../data/templateProfiles.js';
import { getAuthToken, getStoredUser, updateUserSettings } from '../utils/authClient.js';

const STORAGE_KEY = 'bangai_video_settings_v1';

export const DEFAULT_VIDEO_SETTINGS = {
  settingsVersion: 6,
  voiceId: 'adam',
  elevenLabsVoiceId: '',
  voiceName: 'Adam',
  voiceModel: DEFAULT_VOICE_MODEL,
  enableAudioTags: true,
  voiceSpeed: 1.10,
  styleId: 'cinematic',
  visualStyle: 'Cinematic Realistic',
  language: 'Hinglish',
  musicId: DEFAULT_MUSIC_ID,
  musicTrackUrl: '',
  musicVolume: 0.08,
  uploadMode: 'standard', // 'standard' | 'remix_ready'
  privacyStatus: 'public',
  subtitleSettings: {
    presetId: 'mrbeast-viral',
    animation: 'pop',
    style: 'pop',
    direction: 'up',
    fontFamily: 'Poppins',
    fontSize: 78,
    bold: true,
    italic: false,
    transform: 'uppercase',
    wordColor: '#FFE600',
    activeWordBackground: '',
    activeWordRadius: 8,
    lineColor: '#FFFFFF',
    outlineColor: '#000000',
    outlineWidth: 10,
    shadowColor: '#000000',
    shadowOffset: 0,
    boxColor: '',
    backgroundOpacity: 0,
    backgroundPadding: 12,
    backgroundRadius: 10,
    position: 'bottom-center',
    allCaps: true,
    maxWordsPerLine: 3,
    wordSpacing: 'normal'
  },
  templateOverrides: {},
  updatedAt: ''
};

export function sanitizeTemplateOverride(input, baseSettings = DEFAULT_VIDEO_SETTINGS) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const ov = {};

  if (typeof input.voiceId === 'string' && input.voiceId.trim()) {
    ov.voiceId = input.voiceId.trim();
  }
  if (typeof input.elevenLabsVoiceId === 'string') {
    ov.elevenLabsVoiceId = input.elevenLabsVoiceId.trim();
  } else if (ov.voiceId && /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(ov.voiceId)) {
    ov.elevenLabsVoiceId = '';
  }
  if (typeof input.voiceName === 'string' && input.voiceName.trim()) {
    ov.voiceName = input.voiceName.trim();
  }
  if (typeof input.voiceModel === 'string' && input.voiceModel.trim()) {
    const reqModel = input.voiceModel.trim().toLowerCase();
    if (reqModel === 'azure' && /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(ov.voiceId || input.voiceId || '')) {
      ov.voiceModel = 'azure';
    } else if (reqModel !== 'azure') {
      ov.voiceModel = resolveVoiceModelClient(reqModel, 'elevenlabs');
    }
  }
  if (input.enableAudioTags !== undefined && input.enableAudioTags !== null && input.enableAudioTags !== '') {
    ov.enableAudioTags = !(input.enableAudioTags === false || input.enableAudioTags === 'false' || input.enableAudioTags === 0 || input.enableAudioTags === '0');
  }

  if (input.voiceSpeed !== undefined && input.voiceSpeed !== null && input.voiceSpeed !== '') {
    const rawSpeed = Number(input.voiceSpeed);
    if (isFinite(rawSpeed) && rawSpeed > 0) {
      ov.voiceSpeed = Math.max(0.5, Math.min(4, Number(rawSpeed.toFixed(2))));
    }
  }

  if (input.subtitleSettings && typeof input.subtitleSettings === 'object' && !Array.isArray(input.subtitleSettings)) {
    ov.subtitleSettings = migrateSubtitleSettings({
      ...DEFAULT_VIDEO_SETTINGS.subtitleSettings,
      ...(baseSettings?.subtitleSettings || {}),
      ...input.subtitleSettings
    });
  }

  if (input.uploadMode === 'remix_ready' || input.uploadMode === 'standard') {
    ov.uploadMode = input.uploadMode;
  }

  if (input.privacyStatus !== undefined) {
    const rawPrivacy = String(input.privacyStatus || '').toLowerCase().trim();
    if (['public', 'private', 'unlisted'].includes(rawPrivacy)) {
      ov.privacyStatus = rawPrivacy;
    }
  }

  const rawChId = input.selectedChannelId !== undefined ? input.selectedChannelId : input.channelId;
  if (typeof rawChId === 'string' && rawChId.trim()) {
    ov.selectedChannelId = rawChId.trim();
  }
  if (ov.selectedChannelId && typeof input.channelTitle === 'string' && input.channelTitle.trim()) {
    ov.channelTitle = input.channelTitle.trim();
  }

  if (input.musicId !== undefined && input.musicId !== null && String(input.musicId).trim() !== '') {
    ov.musicId = resolveMusicId(String(input.musicId).trim());
  }
  if (input.musicTrackUrl !== undefined) {
    ov.musicTrackUrl = String(input.musicTrackUrl || '').trim();
  }
  if (input.musicVolume !== undefined && input.musicVolume !== null && input.musicVolume !== '') {
    const rawVol = Number(input.musicVolume);
    if (isFinite(rawVol) && rawVol >= 0) {
      ov.musicVolume = Math.max(0, Math.min(0.4, Number(rawVol.toFixed(2))));
    }
  }

  if (ov.uploadMode === 'remix_ready' || ov.musicId === 'none' || ov.musicVolume === 0) {
    if (ov.uploadMode === 'remix_ready' || ov.musicId === 'none') {
      ov.musicId = 'none';
      ov.musicTrackUrl = '';
      ov.musicVolume = 0;
    }
  }

  const meaningfulKeys = Object.keys(ov).filter((k) => k !== 'updatedAt');
  if (meaningfulKeys.length === 0) return null;

  ov.updatedAt = typeof input.updatedAt === 'string' && input.updatedAt.trim()
    ? input.updatedAt
    : new Date().toISOString();
  return ov;
}

export function sanitizeTemplateOverridesMap(rawMap, baseSettings = DEFAULT_VIDEO_SETTINGS) {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
  const next = {};
  for (const [tplId, rawOv] of Object.entries(rawMap)) {
    const key = String(tplId || '').trim();
    if (!key) continue;
    const clean = sanitizeTemplateOverride(rawOv, baseSettings);
    if (clean) next[key] = clean;
  }
  return next;
}

export function sanitizeVideoSettings(input) {
  const raw = input && typeof input === 'object' ? input : {};

  // Voice Speed clamp 0.5 - 4.0 (default 1.10)
  const rawSpeed = Number(raw.voiceSpeed);
  const voiceSpeed = isFinite(rawSpeed) && rawSpeed > 0 ? Math.max(0.5, Math.min(4, Number(rawSpeed.toFixed(2)))) : 1.10;

  // Music Volume clamp 0 - 0.4 with isFinite (default 0.08)
  const rawVol = Number(raw.musicVolume);
  const musicVolume = isFinite(rawVol) ? Math.max(0, Math.min(0.4, Number(rawVol.toFixed(2)))) : 0.08;

  // Upload Mode & Privacy Status whitelist
  const uploadMode = raw.uploadMode === 'remix_ready' ? 'remix_ready' : 'standard';
  const rawPrivacy = String(raw.privacyStatus || raw.privacy || '').toLowerCase().trim();
  const privacyStatus = ['public', 'private', 'unlisted'].includes(rawPrivacy) ? rawPrivacy : 'public';

  // Subtitle Settings with migration helper
  const rawSubs = raw.subtitleSettings && typeof raw.subtitleSettings === 'object' ? raw.subtitleSettings : DEFAULT_VIDEO_SETTINGS.subtitleSettings;
  const subtitleSettings = migrateSubtitleSettings({
    ...DEFAULT_VIDEO_SETTINGS.subtitleSettings,
    ...rawSubs
  });

  const base = {
    settingsVersion: Number(raw.settingsVersion) || 6,
    voiceId: raw.voiceId || DEFAULT_VIDEO_SETTINGS.voiceId,
    elevenLabsVoiceId: raw.elevenLabsVoiceId || '',
    voiceName: raw.voiceName || '',
    voiceModel: resolveVoiceModelClient(raw.voiceModel, raw.voiceModel === 'azure' ? raw.voiceId : 'elevenlabs'),
    enableAudioTags: raw.enableAudioTags === undefined ? true : !(raw.enableAudioTags === false || raw.enableAudioTags === 'false' || raw.enableAudioTags === 0 || raw.enableAudioTags === '0'),
    voiceSpeed,
    styleId: raw.styleId || DEFAULT_VIDEO_SETTINGS.styleId,
    visualStyle: raw.visualStyle || DEFAULT_VIDEO_SETTINGS.visualStyle,
    language: raw.language || DEFAULT_VIDEO_SETTINGS.language,
    musicId: uploadMode === 'remix_ready' ? 'none' : resolveMusicId(raw.musicId || DEFAULT_VIDEO_SETTINGS.musicId),
    musicTrackUrl: uploadMode === 'remix_ready' ? '' : (raw.musicTrackUrl || ''),
    musicVolume: uploadMode === 'remix_ready' ? 0 : musicVolume,
    uploadMode,
    privacyStatus,
    subtitleSettings,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : ''
  };

  const templateOverrides = sanitizeTemplateOverridesMap(raw.templateOverrides, base);

  return {
    ...base,
    templateOverrides
  };
}

/**
 * Resolves effective Studio configuration for a specific AI Template (per-template override -> Global Studio).
 * Note: Global settings (for AI Video Director) are unaffected by templateOverrides.
 */
export function resolveEffectiveTemplateSettings(settings, templateId) {
  const safeGlobal = sanitizeVideoSettings(settings || DEFAULT_VIDEO_SETTINGS);
  const cleanId = String(templateId || '').trim();
  const profile = cleanId ? getTemplateProfile(cleanId) : null;
  const useTplDef = Boolean(profile?.preferTemplateDefaults);
  const baseGlobal = useTplDef
    ? sanitizeVideoSettings({
        ...safeGlobal,
        voiceId: profile.defaultVoiceId || safeGlobal.voiceId,
        elevenLabsVoiceId: profile.defaultVoiceId || '',
        voiceName: profile.defaultVoiceName || safeGlobal.voiceName,
        voiceModel: profile.defaultVoiceModel || safeGlobal.voiceModel,
        voiceSpeed: profile.defaultVoiceSpeed ?? safeGlobal.voiceSpeed,
        enableAudioTags: profile.defaultEnableAudioTags !== undefined ? profile.defaultEnableAudioTags : safeGlobal.enableAudioTags,
        subtitleSettings: profile.defaultSubtitleSettings || safeGlobal.subtitleSettings,
        musicId: profile.defaultMusicId || safeGlobal.musicId,
        musicTrackUrl: profile.defaultMusicTrackUrl || '',
        musicVolume: profile.defaultMusicVolume ?? safeGlobal.musicVolume,
        privacyStatus: profile.defaultPrivacyStatus || safeGlobal.privacyStatus
      })
    : safeGlobal;
  const ov = cleanId && safeGlobal.templateOverrides?.[cleanId]
    ? safeGlobal.templateOverrides[cleanId]
    : null;

  if (!ov) {
    return {
      ...baseGlobal,
      templateId: cleanId || null,
      hasOverride: false,
      override: null,
      overrideGroups: {
        voice: false,
        voiceEngine: false,
        speed: false,
        subtitles: false,
        music: false,
        publish: false,
        channel: false
      },
      effectiveVoiceModel: /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(baseGlobal.voiceId || '') ? 'azure' : (baseGlobal.voiceModel || DEFAULT_VOICE_MODEL),
      selectedChannelId: '',
      channelTitle: ''
    };
  }

  const hasVoiceOv = Boolean(ov.voiceId);
  const hasVoiceEngineOv = ov.voiceModel !== undefined || ov.enableAudioTags !== undefined;
  const hasSpeedOv = ov.voiceSpeed !== undefined && ov.voiceSpeed !== null;
  const hasSubOv = Boolean(ov.subtitleSettings && typeof ov.subtitleSettings === 'object');
  const hasMusicOv = Boolean(ov.musicId !== undefined || ov.musicVolume !== undefined || ov.uploadMode === 'remix_ready');
  const hasPublishOv = Boolean(ov.uploadMode !== undefined || ov.privacyStatus !== undefined);
  const hasChannelOv = Boolean(ov.selectedChannelId);

  const effectiveUploadMode = ov.uploadMode || baseGlobal.uploadMode;
  const effectiveMusicId = effectiveUploadMode === 'remix_ready'
    ? 'none'
    : (ov.musicId !== undefined ? ov.musicId : baseGlobal.musicId);
  const effectiveIsNone = effectiveMusicId === 'none';

  const effectiveVoiceId = hasVoiceOv ? ov.voiceId : baseGlobal.voiceId;
  const isEffAzure = /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(effectiveVoiceId || '');
  const effectiveVoiceModel = isEffAzure
    ? 'azure'
    : resolveVoiceModelClient(ov.voiceModel || baseGlobal.voiceModel, 'elevenlabs');

  return {
    ...baseGlobal,
    templateId: cleanId,
    voiceId: effectiveVoiceId,
    elevenLabsVoiceId: hasVoiceOv ? (ov.elevenLabsVoiceId || '') : baseGlobal.elevenLabsVoiceId,
    voiceName: hasVoiceOv ? (ov.voiceName || '') : (baseGlobal.voiceName || ''),
    voiceModel: ov.voiceModel || baseGlobal.voiceModel || DEFAULT_VOICE_MODEL,
    effectiveVoiceModel,
    enableAudioTags: ov.enableAudioTags !== undefined ? ov.enableAudioTags : (baseGlobal.enableAudioTags !== false),
    voiceSpeed: hasSpeedOv ? ov.voiceSpeed : baseGlobal.voiceSpeed,
    subtitleSettings: hasSubOv ? ov.subtitleSettings : baseGlobal.subtitleSettings,
    musicId: effectiveMusicId,
    musicTrackUrl: effectiveIsNone ? '' : (ov.musicId !== undefined ? (ov.musicTrackUrl || '') : baseGlobal.musicTrackUrl),
    musicVolume: effectiveIsNone ? 0 : (ov.musicVolume !== undefined ? ov.musicVolume : baseGlobal.musicVolume),
    uploadMode: effectiveUploadMode,
    privacyStatus: ov.privacyStatus || baseGlobal.privacyStatus,
    selectedChannelId: hasChannelOv ? ov.selectedChannelId : '',
    channelTitle: hasChannelOv ? (ov.channelTitle || '') : '',
    hasOverride: hasVoiceOv || hasVoiceEngineOv || hasSpeedOv || hasSubOv || hasMusicOv || hasPublishOv || hasChannelOv,
    override: ov,
    overrideGroups: {
      voice: hasVoiceOv,
      voiceEngine: hasVoiceEngineOv,
      speed: hasSpeedOv,
      subtitles: hasSubOv,
      music: hasMusicOv,
      publish: hasPublishOv,
      channel: hasChannelOv
    }
  };
}

export function resolveAllTemplateSettingsMap(settings, templateIds = []) {
  const safeGlobal = sanitizeVideoSettings(settings || DEFAULT_VIDEO_SETTINGS);
  const map = {};
  for (const tid of templateIds || []) {
    const cleanId = String(tid || '').trim();
    if (!cleanId) continue;
    map[cleanId] = resolveEffectiveTemplateSettings(safeGlobal, cleanId);
  }
  return map;
}

export function getCustomizedTemplateIds(settings) {
  const map = settings?.templateOverrides;
  if (!map || typeof map !== 'object') return [];
  return Object.keys(map).filter((id) => map[id] && Object.keys(map[id]).some((k) => k !== 'updatedAt'));
}

function buildSyncSignature(settingsObj) {
  if (!settingsObj || typeof settingsObj !== 'object') return '';
  const copy = { ...sanitizeVideoSettings(settingsObj) };
  delete copy.updatedAt;
  if (copy.templateOverrides && typeof copy.templateOverrides === 'object') {
    const cleanOv = {};
    for (const [k, v] of Object.entries(copy.templateOverrides)) {
      if (!v || typeof v !== 'object') continue;
      const ovCopy = { ...v };
      delete ovCopy.updatedAt;
      cleanOv[k] = ovCopy;
    }
    copy.templateOverrides = cleanOv;
  }
  return JSON.stringify(copy);
}

function buildRemoteSettingsPayload(sanitized) {
  const {
    settingsVersion,
    voiceId,
    elevenLabsVoiceId,
    voiceName,
    voiceModel,
    enableAudioTags,
    voiceSpeed,
    styleId,
    visualStyle,
    language,
    musicId,
    musicTrackUrl,
    musicVolume,
    uploadMode,
    privacyStatus,
    subtitleSettings,
    templateOverrides,
    updatedAt
  } = sanitized;
  return {
    settingsVersion,
    voiceId,
    elevenLabsVoiceId,
    voiceName,
    voiceModel: voiceModel || DEFAULT_VOICE_MODEL,
    enableAudioTags: enableAudioTags !== false,
    voiceSpeed,
    styleId,
    visualStyle,
    language,
    musicId,
    musicTrackUrl,
    musicVolume,
    uploadMode,
    privacyStatus,
    subtitleSettings,
    templateOverrides: templateOverrides || {},
    updatedAt: updatedAt || new Date().toISOString()
  };
}

function loadInitialSettings() {
  if (typeof window === 'undefined') return DEFAULT_VIDEO_SETTINGS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        const storedVer = Number(parsed.settingsVersion) || 1;
        if (storedVer < 2 && Number(parsed.voiceSpeed).toFixed(2) === '1.30') {
          parsed.voiceSpeed = 1.10;
        }
        if (storedVer < 3 && parsed.subtitleSettings) {
          delete parsed.subtitleSettings.position;
        }
        parsed.settingsVersion = Math.max(storedVer, 6);
        const sanitized = sanitizeVideoSettings(parsed);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
        } catch (_) {}
        return sanitized;
      }
    }
    const storedUser = getStoredUser();
    if (storedUser?.settings && typeof storedUser.settings === 'object') {
      const hydrated = sanitizeVideoSettings(storedUser.settings);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated));
      } catch (_) {}
      return hydrated;
    }
  } catch (e) {
    console.warn('[videoSettings] Failed to parse saved settings, falling back to defaults:', e.message);
  }
  return DEFAULT_VIDEO_SETTINGS;
}

const VideoSettingsContext = createContext(null);

export function VideoSettingsProvider({ children }) {
  const [settings, setSettingsState] = useState(loadInitialSettings);
  const [syncStatus, setSyncStatus] = useState('idle');
  const debounceRef = useRef(null);
  const pendingPayloadRef = useRef(null);
  const lastSyncedSigRef = useRef('');
  const ownerIdRef = useRef((() => {
    const u = getStoredUser();
    return u ? String(u.id || u.userId || u._id || u.email || '') : '';
  })());
  const localEditAtRef = useRef(0);

  const persistRemoteNow = useCallback(async (sanitized) => {
    const token = getAuthToken();
    if (!token || !sanitized) return null;
    const sig = buildSyncSignature(sanitized);
    if (sig && sig === lastSyncedSigRef.current) return null;

    setSyncStatus('syncing');
    try {
      const payload = buildRemoteSettingsPayload(sanitized);
      lastSyncedSigRef.current = sig;
      const updatedUser = await updateUserSettings(payload, { replaceSettings: false });
      setSyncStatus('synced');
      return updatedUser;
    } catch (e) {
      setSyncStatus('error');
      console.warn('[videoSettings] Remote settings sync skipped/failed:', e.message);
      return null;
    }
  }, []);

  const scheduleRemoteSync = useCallback((sanitized, immediate = false) => {
    pendingPayloadRef.current = sanitized;
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (!getAuthToken()) return Promise.resolve(null);
    if (immediate) {
      const p = pendingPayloadRef.current;
      pendingPayloadRef.current = null;
      return persistRemoteNow(p);
    }
    debounceRef.current = setTimeout(() => {
      const p = pendingPayloadRef.current;
      pendingPayloadRef.current = null;
      debounceRef.current = null;
      if (p) persistRemoteNow(p);
    }, 350);
    return Promise.resolve(null);
  }, [persistRemoteNow]);

  const flushSettingsSync = useCallback(async () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const p = pendingPayloadRef.current || settings;
    pendingPayloadRef.current = null;
    return persistRemoteNow(p);
  }, [persistRemoteNow, settings]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Hydrate cleanly when session verifies, logs in, logs out, or user settings update externally
  useEffect(() => {
    const handleUserUpdate = (e) => {
      const nextUser = e?.detail || getStoredUser();
      if (!nextUser) {
        ownerIdRef.current = '';
        lastSyncedSigRef.current = '';
        return;
      }
      const nextOwnerId = String(nextUser.id || nextUser.userId || nextUser._id || nextUser.email || '');
      const ownerChanged = nextOwnerId && ownerIdRef.current && nextOwnerId !== ownerIdRef.current;
      ownerIdRef.current = nextOwnerId;

      if (!nextUser.settings || typeof nextUser.settings !== 'object') {
        if (ownerChanged) {
          setSettingsState(DEFAULT_VIDEO_SETTINGS);
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_VIDEO_SETTINGS)); } catch (_) {}
        }
        return;
      }

      const incoming = sanitizeVideoSettings(nextUser.settings);
      const incomingSig = buildSyncSignature(incoming);
      if (incomingSig === lastSyncedSigRef.current && !ownerChanged) return;

      // Avoid overwriting brand-new local edits in flight (<1.5s old) unless switching accounts
      const msSinceLocalEdit = Date.now() - localEditAtRef.current;
      if (!ownerChanged && msSinceLocalEdit < 1500 && pendingPayloadRef.current) return;

      setSettingsState((prev) => {
        const prevSig = buildSyncSignature(prev);
        if (!ownerChanged && prevSig === incomingSig) {
          lastSyncedSigRef.current = incomingSig;
          return prev;
        }
        const serverMs = incoming.updatedAt ? new Date(incoming.updatedAt).getTime() : 0;
        const localMs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
        const shouldPreferIncoming = ownerChanged || !localMs || serverMs >= localMs || !Object.keys(prev.templateOverrides || {}).length;
        if (!shouldPreferIncoming) return prev;

        lastSyncedSigRef.current = incomingSig;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(incoming)); } catch (_) {}
        return incoming;
      });
    };

    // Initial hydration from cached user if needed
    const initUser = getStoredUser();
    if (initUser?.settings) {
      handleUserUpdate({ detail: initUser });
    }

    window.addEventListener('bangai:user-updated', handleUserUpdate);
    return () => window.removeEventListener('bangai:user-updated', handleUserUpdate);
  }, []);

  const commitState = useCallback((updaterFn, opts = {}) => {
    let nextResolved = null;
    localEditAtRef.current = Date.now();
    setSettingsState((prev) => {
      const merged = updaterFn(prev);
      const sanitized = sanitizeVideoSettings({
        ...merged,
        updatedAt: new Date().toISOString()
      });
      nextResolved = sanitized;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      } catch (e) {
        console.warn('[videoSettings] Could not persist settings to localStorage:', e.message);
      }
      return sanitized;
    });
    if (nextResolved && !opts.skipRemote) {
      scheduleRemoteSync(nextResolved, Boolean(opts.immediate));
    }
    return nextResolved;
  }, [scheduleRemoteSync]);

  const updateSettings = useCallback((newPartial, opts = {}) => {
    commitState((prev) => {
      const next = typeof newPartial === 'function' ? newPartial(prev) : { ...prev, ...newPartial };
      return {
        ...next,
        templateOverrides: next.templateOverrides !== undefined ? next.templateOverrides : (prev.templateOverrides || {})
      };
    }, opts);
  }, [commitState]);

  const updateTemplateSettings = useCallback((templateId, partial, opts = {}) => {
    const cleanId = String(templateId || '').trim();
    if (!cleanId) return;
    commitState((prev) => {
      const prevOverrides = prev.templateOverrides && typeof prev.templateOverrides === 'object'
        ? { ...prev.templateOverrides }
        : {};
      const existingOv = prevOverrides[cleanId] && typeof prevOverrides[cleanId] === 'object'
        ? { ...prevOverrides[cleanId] }
        : {};
      const patch = typeof partial === 'function' ? partial(existingOv, prev) : (partial || {});
      const mergedOv = { ...existingOv, ...patch, updatedAt: new Date().toISOString() };
      const sanitizedOv = sanitizeTemplateOverride(mergedOv, prev);

      if (sanitizedOv) {
        prevOverrides[cleanId] = sanitizedOv;
      } else {
        delete prevOverrides[cleanId];
      }

      return {
        ...prev,
        templateOverrides: prevOverrides
      };
    }, opts);
  }, [commitState]);

  const resetTemplateSettings = useCallback((templateId, groups = null, opts = {}) => {
    const cleanId = String(templateId || '').trim();
    if (!cleanId) return;
    commitState((prev) => {
      const prevOverrides = prev.templateOverrides && typeof prev.templateOverrides === 'object'
        ? { ...prev.templateOverrides }
        : {};
      const existingOv = prevOverrides[cleanId];
      if (!existingOv) return prev;

      if (!Array.isArray(groups) || groups.length === 0) {
        delete prevOverrides[cleanId];
      } else {
        const nextOv = { ...existingOv };
        if (groups.includes('voice')) {
          delete nextOv.voiceId;
          delete nextOv.elevenLabsVoiceId;
          delete nextOv.voiceName;
        }
        if (groups.includes('voiceEngine') || groups.includes('voice')) {
          delete nextOv.voiceModel;
          delete nextOv.enableAudioTags;
        }
        if (groups.includes('speed')) {
          delete nextOv.voiceSpeed;
        }
        if (groups.includes('subtitles')) {
          delete nextOv.subtitleSettings;
        }
        if (groups.includes('music')) {
          delete nextOv.musicId;
          delete nextOv.musicTrackUrl;
          delete nextOv.musicVolume;
        }
        if (groups.includes('publish')) {
          delete nextOv.uploadMode;
          delete nextOv.privacyStatus;
        }
        if (groups.includes('channel')) {
          delete nextOv.selectedChannelId;
          delete nextOv.channelTitle;
        }
        const sanitizedOv = sanitizeTemplateOverride(nextOv, prev);
        if (sanitizedOv) prevOverrides[cleanId] = sanitizedOv;
        else delete prevOverrides[cleanId];
      }

      return {
        ...prev,
        templateOverrides: prevOverrides
      };
    }, { immediate: opts.immediate ?? true, ...opts });
  }, [commitState]);

  const syncAllTemplatesToGlobal = useCallback((globalPatch = null, opts = {}) => {
    commitState((prev) => ({
      ...prev,
      ...(globalPatch && typeof globalPatch === 'object' ? globalPatch : {}),
      templateOverrides: {}
    }), { immediate: opts.immediate ?? true, ...opts });
  }, [commitState]);

  const resetSettings = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
    localEditAtRef.current = Date.now();
    const def = { ...DEFAULT_VIDEO_SETTINGS, updatedAt: new Date().toISOString() };
    setSettingsState(def);
    scheduleRemoteSync(def, true);
  }, [scheduleRemoteSync]);

  return (
    <VideoSettingsContext.Provider
      value={{
        settings,
        updateSettings,
        updateTemplateSettings,
        resetTemplateSettings,
        syncAllTemplatesToGlobal,
        resetSettings,
        flushSettingsSync,
        syncStatus
      }}
    >
      {children}
    </VideoSettingsContext.Provider>
  );
}

export function useVideoSettings() {
  const context = useContext(VideoSettingsContext);
  if (!context) {
    throw new Error('useVideoSettings must be used within a VideoSettingsProvider');
  }
  return context;
}
