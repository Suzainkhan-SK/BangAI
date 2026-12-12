// Shared backend studio settings sanitizer & per-template resolver.
// Ensures manual template runs, 24h Autopilot cron/run-now, API v1, MCP, and Chat Mode
// follow one consistent precedence hierarchy:
//   explicitOverride -> user.settings.templateOverrides[templateId]
//   -> user.mcpPreferences.templateOverrides[templateId]
//   -> user.settings (Global Studio) -> user.mcpPreferences (Global) -> templateMeta defaults

import { resolveVoiceModel, parseAudioTagsFlag, isAzureVoiceId, DEFAULT_VOICE_MODEL } from './voice-tiers.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function clampVoiceSpeedBackend(val, fallback = 1.10) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(0.5, Math.min(4.0, Number(num.toFixed(2))));
}

export function clampMusicVolumeBackend(val, fallback = 0.08) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.max(0, Math.min(0.6, Number(num.toFixed(2))));
}

export function sanitizeTemplateOverride(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out = {};

  if (typeof input.voiceId === 'string' && input.voiceId.trim()) {
    out.voiceId = input.voiceId.trim().slice(0, 160);
  }
  if (typeof input.elevenLabsVoiceId === 'string') {
    out.elevenLabsVoiceId = input.elevenLabsVoiceId.trim().slice(0, 160);
  }
  if (typeof input.voiceName === 'string' && input.voiceName.trim()) {
    out.voiceName = input.voiceName.trim().slice(0, 160);
  }
  if (input.voiceModel !== undefined && input.voiceModel !== null && String(input.voiceModel).trim()) {
    const voiceHint = out.elevenLabsVoiceId || out.voiceId || input.voiceProvider || '';
    out.voiceModel = resolveVoiceModel(input.voiceModel, voiceHint);
  }
  if (input.enableAudioTags !== undefined || input.audioTags !== undefined) {
    out.enableAudioTags = parseAudioTagsFlag(
      input.enableAudioTags !== undefined ? input.enableAudioTags : input.audioTags,
      true
    );
  }
  if (input.voiceSpeed !== undefined && input.voiceSpeed !== null && input.voiceSpeed !== '') {
    out.voiceSpeed = clampVoiceSpeedBackend(input.voiceSpeed);
  }
  if (input.subtitleSettings && typeof input.subtitleSettings === 'object' && !Array.isArray(input.subtitleSettings)) {
    const cleanSubs = {};
    for (const [k, v] of Object.entries(input.subtitleSettings)) {
      if (!FORBIDDEN_KEYS.has(k)) cleanSubs[k] = v;
    }
    if (Object.keys(cleanSubs).length > 0) {
      out.subtitleSettings = cleanSubs;
    }
  }
  if (typeof input.subtitleStyle === 'string' && input.subtitleStyle.trim()) {
    out.subtitleStyle = input.subtitleStyle.trim().slice(0, 120);
    if (out.subtitleSettings && !out.subtitleSettings.presetId) {
      out.subtitleSettings.presetId = out.subtitleStyle;
    }
  }
  if (typeof input.musicId === 'string' && input.musicId.trim()) {
    out.musicId = input.musicId.trim().slice(0, 120);
  }
  if (typeof input.musicTrackUrl === 'string') {
    out.musicTrackUrl = input.musicTrackUrl.trim().slice(0, 1200);
  }
  if (input.musicVolume !== undefined && input.musicVolume !== null && input.musicVolume !== '') {
    out.musicVolume = clampMusicVolumeBackend(input.musicVolume);
  }
  if (input.uploadMode === 'remix_ready' || input.uploadMode === 'standard') {
    out.uploadMode = input.uploadMode;
    if (out.uploadMode === 'remix_ready') {
      out.musicId = 'none';
      out.musicTrackUrl = '';
      out.musicVolume = 0;
    }
  }
  if (typeof input.privacyStatus === 'string') {
    const priv = input.privacyStatus.toLowerCase().trim();
    if (['public', 'unlisted', 'private'].includes(priv)) {
      out.privacyStatus = priv;
    }
  }
  const rawChId = input.selectedChannelId !== undefined ? input.selectedChannelId : input.channelId;
  if (typeof rawChId === 'string' && rawChId.trim()) {
    out.selectedChannelId = rawChId.trim().slice(0, 160);
  }
  if (out.selectedChannelId && typeof input.channelTitle === 'string' && input.channelTitle.trim()) {
    out.channelTitle = input.channelTitle.trim().slice(0, 160);
  }

  if (out.musicId === 'none' || out.musicVolume === 0) {
    if (out.musicId === 'none') {
      out.musicTrackUrl = '';
      out.musicVolume = 0;
    }
  }

  if (Object.keys(out).length === 0) return null;
  out.updatedAt = typeof input.updatedAt === 'string' && input.updatedAt.trim()
    ? input.updatedAt.trim()
    : new Date().toISOString();
  return out;
}

export function sanitizeTemplateOverridesMap(rawMap = {}) {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
  const cleanMap = {};
  for (const [tplId, rawOverride] of Object.entries(rawMap)) {
    const cleanId = String(tplId || '').trim().slice(0, 80);
    if (!cleanId || FORBIDDEN_KEYS.has(cleanId)) continue;
    const clean = sanitizeTemplateOverride(rawOverride);
    if (clean) cleanMap[cleanId] = clean;
  }
  return cleanMap;
}

export function sanitizeUserSettingsPayload(raw = {}, existing = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const base = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};
  const merged = {};

  for (const [k, v] of Object.entries({ ...base, ...src })) {
    if (FORBIDDEN_KEYS.has(k) || k === 'templateOverrides') continue;
    merged[k] = v;
  }

  if (src.templateOverrides !== undefined) {
    if (src.templateOverrides === null) {
      merged.templateOverrides = {};
    } else if (typeof src.templateOverrides === 'object') {
      merged.templateOverrides = sanitizeTemplateOverridesMap(src.templateOverrides);
    }
  } else if (base.templateOverrides && typeof base.templateOverrides === 'object') {
    merged.templateOverrides = sanitizeTemplateOverridesMap(base.templateOverrides);
  }

  if (merged.voiceSpeed !== undefined) {
    merged.voiceSpeed = clampVoiceSpeedBackend(merged.voiceSpeed);
  }
  if (merged.voiceModel !== undefined) {
    const voiceHint = merged.elevenLabsVoiceId || merged.voiceId || merged.voiceProvider || '';
    merged.voiceModel = resolveVoiceModel(merged.voiceModel, voiceHint);
  }
  if (merged.enableAudioTags !== undefined || merged.audioTags !== undefined) {
    merged.enableAudioTags = parseAudioTagsFlag(
      merged.enableAudioTags !== undefined ? merged.enableAudioTags : merged.audioTags,
      true
    );
    delete merged.audioTags;
  }
  if (merged.musicVolume !== undefined) {
    merged.musicVolume = clampMusicVolumeBackend(merged.musicVolume);
  }

  return merged;
}

/**
 * Resolves effective studio settings for a template execution across Web, Autopilot, API v1, MCP & Chat Mode.
 */
export function resolveTemplateExecutionSettings({
  userDoc = null,
  templateId = 'world-mysteries',
  explicitPayload = {},
  templateMeta = {}
} = {}) {
  const us = (userDoc?.settings && typeof userDoc.settings === 'object') ? userDoc.settings : {};
  const mp = (userDoc?.mcpPreferences && typeof userDoc.mcpPreferences === 'object') ? userDoc.mcpPreferences : {};
  const exp = (explicitPayload && typeof explicitPayload === 'object') ? explicitPayload : {};

  const tplOverride = sanitizeTemplateOverride(
    us.templateOverrides?.[templateId] || mp.templateOverrides?.[templateId] || {}
  ) || {};

  const globalSubs = (us.subtitleSettings && typeof us.subtitleSettings === 'object')
    ? us.subtitleSettings
    : ((mp.defaultSubtitleSettings && typeof mp.defaultSubtitleSettings === 'object') ? mp.defaultSubtitleSettings : null);
  const tplSubs = (tplOverride.subtitleSettings && typeof tplOverride.subtitleSettings === 'object')
    ? tplOverride.subtitleSettings
    : null;
  const expSubs = (exp.subtitleSettings && typeof exp.subtitleSettings === 'object')
    ? exp.subtitleSettings
    : null;

  const resolvedSubtitleSettings = expSubs
    || (exp.subtitleStyle || exp.subtitlePreset
      ? { ...(tplSubs || globalSubs || {}), presetId: String(exp.subtitleStyle || exp.subtitlePreset).trim() }
      : (tplSubs || globalSubs || null));

  const resolvedSubtitleStyle = String(
    exp.subtitleStyle
    || exp.subtitlePreset
    || resolvedSubtitleSettings?.presetId
    || tplOverride.subtitleStyle
    || us.subtitleStyle
    || mp.defaultSubtitleStyle
    || 'hormozi'
  ).trim();

  const resolvedUploadMode = (exp.uploadMode || tplOverride.uploadMode || us.uploadMode || mp.defaultUploadMode) === 'remix_ready'
    ? 'remix_ready'
    : 'standard';

  const rawPriv = String(
    exp.privacyStatus
    || exp.youtubePrivacy
    || tplOverride.privacyStatus
    || us.privacyStatus
    || us.defaultPrivacy
    || mp.defaultPrivacyStatus
    || 'public'
  ).toLowerCase().trim();
  const resolvedPrivacyStatus = ['public', 'private', 'unlisted'].includes(rawPriv) ? rawPriv : 'public';

  const resolvedVoiceId = String(
    exp.voiceId
    || tplOverride.voiceId
    || us.voiceId
    || mp.defaultVoiceId
    || 'adam'
  ).trim();

  // Only inherit elevenLabsVoiceId from lower tier when the lower tier supplied the voiceId (avoid mismatched Azure vs EL IDs)
  let resolvedElevenLabsVoiceId = '';
  if (exp.voiceId || exp.elevenLabsVoiceId) {
    resolvedElevenLabsVoiceId = String(exp.elevenLabsVoiceId || '').trim();
  } else if (tplOverride.voiceId) {
    resolvedElevenLabsVoiceId = String(tplOverride.elevenLabsVoiceId || '').trim();
  } else if (us.voiceId || mp.defaultVoiceId) {
    resolvedElevenLabsVoiceId = String(us.elevenLabsVoiceId || '').trim();
  }

  const resolvedVoiceName = String(
    exp.voiceName
    || (tplOverride.voiceId ? tplOverride.voiceName : '')
    || (us.voiceId ? us.voiceName : '')
    || ''
  ).trim();

  const rawSpeed = exp.voiceSpeed ?? tplOverride.voiceSpeed ?? us.voiceSpeed ?? mp.defaultVoiceSpeed;
  const resolvedVoiceSpeed = rawSpeed !== undefined && rawSpeed !== null && rawSpeed !== ''
    ? clampVoiceSpeedBackend(rawSpeed, 1.20)
    : 1.20;

  const isAzureSelected = isAzureVoiceId(resolvedElevenLabsVoiceId || resolvedVoiceId) || exp.voiceProvider === 'azure';
  const rawVoiceModel = exp.voiceModel
    || exp.model
    || tplOverride.voiceModel
    || us.voiceModel
    || mp.defaultVoiceModel
    || DEFAULT_VOICE_MODEL;
  const resolvedVoiceModel = isAzureSelected
    ? 'azure'
    : resolveVoiceModel(rawVoiceModel, 'elevenlabs');

  const rawEnableAudioTags = exp.enableAudioTags !== undefined
    ? exp.enableAudioTags
    : (exp.audioTags !== undefined
      ? exp.audioTags
      : (tplOverride.enableAudioTags !== undefined
        ? tplOverride.enableAudioTags
        : (us.enableAudioTags !== undefined
          ? us.enableAudioTags
          : (mp.defaultEnableAudioTags !== undefined ? mp.defaultEnableAudioTags : true))));
  const resolvedEnableAudioTags = parseAudioTagsFlag(rawEnableAudioTags, true);

  const expHasMusic = exp.musicId !== undefined && exp.musicId !== null && exp.musicId !== '';
  const tplHasMusic = tplOverride.musicId !== undefined && tplOverride.musicId !== null && tplOverride.musicId !== '';
  const globalMusicId = us.musicId || mp.defaultMusicId || '';

  const candidateMusicId = expHasMusic
    ? exp.musicId
    : (tplHasMusic ? tplOverride.musicId : (globalMusicId || templateMeta?.musicId || 'cinematic'));

  const explicitZeroMusic = resolvedUploadMode === 'remix_ready'
    || candidateMusicId === 'none'
    || Number(exp.musicVolume) === 0
    || (!expHasMusic && tplHasMusic && Number(tplOverride.musicVolume) === 0);

  const resolvedMusicId = explicitZeroMusic ? 'none' : String(candidateMusicId || 'cinematic').trim();
  const fallbackGlobalMusicUrl = globalMusicId ? (us.musicTrackUrl || mp.defaultMusicTrackUrl || '') : '';
  const resolvedMusicUrl = explicitZeroMusic
    ? ''
    : String(
        (expHasMusic ? (exp.musicTrackUrl || exp.musicUrl) : undefined)
        ?? (tplHasMusic ? (tplOverride.musicTrackUrl !== undefined ? tplOverride.musicTrackUrl : fallbackGlobalMusicUrl) : undefined)
        ?? fallbackGlobalMusicUrl
        ?? ''
      ).trim();

  const rawVol = expHasMusic
    ? (exp.musicVolume ?? tplOverride.musicVolume ?? us.musicVolume ?? mp.defaultMusicVolume)
    : (tplHasMusic ? (tplOverride.musicVolume ?? (globalMusicId ? (us.musicVolume ?? mp.defaultMusicVolume) : undefined)) : (globalMusicId ? (us.musicVolume ?? mp.defaultMusicVolume) : 0.08));
  const resolvedMusicVolume = explicitZeroMusic
    ? 0
    : clampMusicVolumeBackend(rawVol, 0.08);

  const resolvedSelectedChannelId = String(
    exp.selectedChannelId
    || exp.channelId
    || tplOverride.selectedChannelId
    || tplOverride.channelId
    || ''
  ).trim();
  const resolvedChannelTitle = String(
    exp.channelTitle
    || (tplOverride.selectedChannelId ? tplOverride.channelTitle : '')
    || ''
  ).trim();

  return {
    voiceId: resolvedVoiceId,
    elevenLabsVoiceId: resolvedElevenLabsVoiceId,
    voiceName: resolvedVoiceName,
    voiceModel: resolvedVoiceModel,
    voiceProvider: resolvedVoiceModel === 'azure' ? 'azure' : 'elevenlabs',
    enableAudioTags: resolvedEnableAudioTags,
    voiceSpeed: resolvedVoiceSpeed,
    voiceVolume: exp.voiceVolume !== undefined ? Number(exp.voiceVolume) : 1.0,
    subtitleSettings: resolvedSubtitleSettings,
    subtitleStyle: resolvedSubtitleStyle,
    musicId: resolvedMusicId,
    musicTrackUrl: resolvedMusicUrl,
    musicVolume: resolvedMusicVolume,
    uploadMode: resolvedUploadMode,
    privacyStatus: resolvedPrivacyStatus,
    selectedChannelId: resolvedSelectedChannelId,
    channelTitle: resolvedChannelTitle,
    hasTemplateOverride: Object.keys(tplOverride).length > 0
  };
}
