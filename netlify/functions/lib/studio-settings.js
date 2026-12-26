// Shared backend studio settings sanitizer & per-template resolver.
// Ensures manual template runs, 24h Autopilot cron/run-now, API v1, MCP, and Chat Mode
// follow one consistent precedence hierarchy:
//   explicitOverride -> user.settings.templateOverrides[templateId]
//   -> user.mcpPreferences.templateOverrides[templateId]
//   -> user.settings (Global Studio) -> user.mcpPreferences (Global) -> templateMeta defaults

import { resolveVoiceModel, parseAudioTagsFlag, isAzureVoiceId, DEFAULT_VOICE_MODEL } from './voice-tiers.js';
import { SUBTITLE_STYLES } from '../../../src/data/subtitleStyles.js';
import { normalizeSubtitlePosition } from '../../../src/lib/json2videoSubtitles.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const DEFAULT_TEMPLATE_EXECUTION_META = {
  'islamic-stories-60s-cinema': {
    preferTemplateDefaults: true,
    voiceId: 'MbS9nsh44HIwAcjGIOe2',
    elevenLabsVoiceId: 'MbS9nsh44HIwAcjGIOe2',
    voiceName: 'Aaditya K / Zurqan (Calm Deep)',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.06,
    enableAudioTags: false,
    musicId: 'none',
    musicVolume: 0,
    subtitleStyle: 'none',
    privacyStatus: 'private',
    subtitleSettings: { presetId: 'none', position: 'lower-middle' }
  },
  'could-you-survive': {
    voiceId: 'laTmoAT4stwoPzthxjZT',
    elevenLabsVoiceId: 'laTmoAT4stwoPzthxjZT',
    voiceName: 'David - The Movie Trailer',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.10,
    enableAudioTags: false,
    musicId: 'ambient',
    musicVolume: 0.09,
    subtitleStyle: 'zack-d-clean',
    subtitleSettings: { presetId: 'zack-d-clean', position: 'lower-middle' }
  },
  'kannada-survival-science': {
    preferTemplateDefaults: true,
    voiceId: 'ZP395Tqu6ul3fSRx4wAj',
    elevenLabsVoiceId: 'ZP395Tqu6ul3fSRx4wAj',
    voiceName: 'Bharadwaj - Deep, Immersive Narrator',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.08,
    enableAudioTags: false,
    musicId: 'ambient',
    musicVolume: 0.09,
    subtitleStyle: 'kannada-survival-pop',
    subtitleSettings: {
      presetId: 'kannada-survival-pop',
      animation: 'pop',
      style: 'pop',
      fontFamily: 'Noto Sans Kannada',
      fontSize: 74,
      bold: true,
      italic: false,
      wordColor: '#FFE500',
      lineColor: '#FFFFFF',
      outlineColor: '#000000',
      outlineWidth: 9,
      position: 'lower-middle',
      allCaps: false,
      transform: 'none',
      maxWordsPerLine: 3,
      wordSpacing: 'normal'
    }
  },
  'kannada-epic-mythology': {
    preferTemplateDefaults: true,
    voiceId: 'ZP395Tqu6ul3fSRx4wAj',
    elevenLabsVoiceId: 'ZP395Tqu6ul3fSRx4wAj',
    voiceName: 'Bharadwaj - Deep, Immersive Narrator',
    voiceModel: 'elevenlabs-v4',
    voiceSpeed: 1.08,
    enableAudioTags: false,
    musicId: 'epic',
    musicTrackUrl: 'https://bangai.netlify.app/music/epic.mp3',
    musicVolume: 0.09,
    subtitleStyle: 'kannada-survival-pop',
    subtitleSettings: {
      presetId: 'kannada-survival-pop',
      animation: 'pop',
      style: 'pop',
      fontFamily: 'Noto Sans Kannada',
      fontSize: 74,
      bold: true,
      italic: false,
      wordColor: '#FFE500',
      lineColor: '#FFFFFF',
      outlineColor: '#000000',
      outlineWidth: 9,
      position: 'lower-middle',
      allCaps: false,
      transform: 'none',
      maxWordsPerLine: 3,
      wordSpacing: 'normal'
    }
  }
};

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

export function sanitizeSubtitleSettingsObject(rawSubs) {
  if (!rawSubs || typeof rawSubs !== 'object' || Array.isArray(rawSubs)) return null;
  const clean = {};
  for (const [k, v] of Object.entries(rawSubs)) {
    if (!FORBIDDEN_KEYS.has(k)) clean[k] = v;
  }
  if (Object.keys(clean).length === 0) return null;
  if (clean.position !== undefined || clean.Position !== undefined) {
    clean.position = normalizeSubtitlePosition(clean.position ?? clean.Position);
    delete clean.Position;
  }
  const rawMarginY = clean.marginY ?? clean.margin_y ?? clean.margin?.y;
  if (rawMarginY !== undefined && rawMarginY !== null && rawMarginY !== '' && Number.isFinite(Number(rawMarginY))) {
    clean.marginY = Math.max(0, Math.min(960, Math.round(Number(rawMarginY))));
  }
  return clean;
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
    const cleanSubs = sanitizeSubtitleSettingsObject(input.subtitleSettings);
    if (cleanSubs) {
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
  if (merged.subtitleSettings !== undefined) {
    merged.subtitleSettings = sanitizeSubtitleSettingsObject(merged.subtitleSettings) || merged.subtitleSettings;
  }
  if (merged.defaultSubtitleSettings !== undefined) {
    merged.defaultSubtitleSettings = sanitizeSubtitleSettingsObject(merged.defaultSubtitleSettings) || merged.defaultSubtitleSettings;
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
  const effectiveMeta = {
    ...(DEFAULT_TEMPLATE_EXECUTION_META[templateId] || {}),
    ...(templateMeta && typeof templateMeta === 'object' ? templateMeta : {})
  };
  const us = (userDoc?.settings && typeof userDoc.settings === 'object') ? userDoc.settings : {};
  const mp = (userDoc?.mcpPreferences && typeof userDoc.mcpPreferences === 'object') ? userDoc.mcpPreferences : {};
  const exp = (explicitPayload && typeof explicitPayload === 'object') ? explicitPayload : {};

  // Use effectiveMeta wherever templateMeta was referenced below
  templateMeta = effectiveMeta;

  const tplOverride = sanitizeTemplateOverride(
    us.templateOverrides?.[templateId] || mp.templateOverrides?.[templateId] || {}
  ) || {};

  const globalSubs = sanitizeSubtitleSettingsObject(
    (us.subtitleSettings && typeof us.subtitleSettings === 'object')
      ? us.subtitleSettings
      : ((mp.defaultSubtitleSettings && typeof mp.defaultSubtitleSettings === 'object') ? mp.defaultSubtitleSettings : null)
  );
  const tplSubs = sanitizeSubtitleSettingsObject(
    (tplOverride.subtitleSettings && typeof tplOverride.subtitleSettings === 'object')
      ? tplOverride.subtitleSettings
      : null
  );
  const expSubs = sanitizeSubtitleSettingsObject(
    (exp.subtitleSettings && typeof exp.subtitleSettings === 'object')
      ? exp.subtitleSettings
      : null
  );

  const requestedExpPreset = String(exp.subtitleStyle || exp.subtitlePreset || expSubs?.presetId || '').trim();
  const matchedExpPreset = requestedExpPreset
    ? (SUBTITLE_STYLES.find(s => s.id === requestedExpPreset) || null)
    : null;
  const fallbackPresetId = String(tplOverride.subtitleStyle || us.subtitleStyle || mp.defaultSubtitleStyle || '').trim();
  const matchedFallbackPreset = (!tplSubs && !globalSubs && fallbackPresetId)
    ? (SUBTITLE_STYLES.find(s => s.id === fallbackPresetId) || null)
    : null;

  const preferTplDef = Boolean(templateMeta?.preferTemplateDefaults);
  const metaSubStyle = String(templateMeta?.subtitleStyle || '').trim();
  const matchedMetaPreset = metaSubStyle
    ? (SUBTITLE_STYLES.find(s => s.id === metaSubStyle) || null)
    : null;
  const baseSubLayer = preferTplDef
    ? (tplSubs || (matchedMetaPreset ? sanitizeSubtitleSettingsObject({ ...matchedMetaPreset, presetId: matchedMetaPreset.id }) : null) || templateMeta?.subtitleSettings || globalSubs || matchedFallbackPreset || null)
    : (tplSubs || globalSubs || matchedFallbackPreset || null);
  let resolvedSubtitleSettings = baseSubLayer || (matchedMetaPreset ? sanitizeSubtitleSettingsObject({ ...matchedMetaPreset, presetId: matchedMetaPreset.id }) : null);
  if (expSubs) {
    const usePresetAsBase = Boolean(
      matchedExpPreset
      && expSubs.presetId
      && expSubs.presetId !== baseSubLayer?.presetId
    );
    resolvedSubtitleSettings = sanitizeSubtitleSettingsObject({
      ...(usePresetAsBase ? matchedExpPreset : (baseSubLayer || matchedExpPreset || {})),
      ...expSubs
    });
  } else if (exp.subtitleStyle || exp.subtitlePreset) {
    resolvedSubtitleSettings = sanitizeSubtitleSettingsObject({
      ...(matchedExpPreset || baseSubLayer || {}),
      presetId: String(exp.subtitleStyle || exp.subtitlePreset).trim()
    });
  } else if (!tplSubs && tplOverride.subtitleStyle) {
    const tplStyleObj = SUBTITLE_STYLES.find(s => s.id === tplOverride.subtitleStyle) || null;
    if (tplStyleObj && tplOverride.subtitleStyle !== globalSubs?.presetId) {
      resolvedSubtitleSettings = sanitizeSubtitleSettingsObject({ ...tplStyleObj, presetId: tplStyleObj.id });
    }
  }

  const resolvedSubtitleStyle = String(
    exp.subtitleStyle
    || exp.subtitlePreset
    || resolvedSubtitleSettings?.presetId
    || tplOverride.subtitleStyle
    || (preferTplDef ? templateMeta?.subtitleStyle : '')
    || us.subtitleStyle
    || mp.defaultSubtitleStyle
    || templateMeta?.subtitleStyle
    || 'hormozi'
  ).trim();

  const resolvedUploadMode = (exp.uploadMode || tplOverride.uploadMode || us.uploadMode || mp.defaultUploadMode) === 'remix_ready'
    ? 'remix_ready'
    : 'standard';

  const rawPriv = String(
    exp.privacyStatus
    || exp.youtubePrivacy
    || tplOverride.privacyStatus
    || (preferTplDef && templateMeta?.privacyStatus ? templateMeta.privacyStatus : '')
    || us.privacyStatus
    || us.defaultPrivacy
    || mp.defaultPrivacyStatus
    || templateMeta?.privacyStatus
    || 'public'
  ).toLowerCase().trim();
  const resolvedPrivacyStatus = ['public', 'private', 'unlisted'].includes(rawPriv) ? rawPriv : 'public';

  const resolvedVoiceId = String(
    exp.voiceId
    || tplOverride.voiceId
    || (preferTplDef ? templateMeta?.voiceId : '')
    || us.voiceId
    || mp.defaultVoiceId
    || templateMeta?.voiceId
    || 'adam'
  ).trim();

  // Only inherit elevenLabsVoiceId from lower tier when the lower tier supplied the voiceId (avoid mismatched Azure vs EL IDs)
  let resolvedElevenLabsVoiceId = '';
  if (exp.voiceId || exp.elevenLabsVoiceId) {
    resolvedElevenLabsVoiceId = String(exp.elevenLabsVoiceId || '').trim();
  } else if (tplOverride.voiceId) {
    resolvedElevenLabsVoiceId = String(tplOverride.elevenLabsVoiceId || '').trim();
  } else if (preferTplDef && (templateMeta?.elevenLabsVoiceId || templateMeta?.voiceId)) {
    resolvedElevenLabsVoiceId = String(templateMeta.elevenLabsVoiceId || templateMeta.voiceId || '').trim();
  } else if (us.voiceId || mp.defaultVoiceId) {
    resolvedElevenLabsVoiceId = String(us.elevenLabsVoiceId || '').trim();
  } else if (templateMeta?.elevenLabsVoiceId || templateMeta?.voiceId) {
    resolvedElevenLabsVoiceId = String(templateMeta.elevenLabsVoiceId || templateMeta.voiceId || '').trim();
  }

  const resolvedVoiceName = String(
    exp.voiceName
    || (tplOverride.voiceId ? tplOverride.voiceName : '')
    || (preferTplDef && !tplOverride.voiceId ? (templateMeta?.voiceName || '') : '')
    || (!preferTplDef && us.voiceId ? us.voiceName : '')
    || (!exp.voiceId && !tplOverride.voiceId && !us.voiceId ? (templateMeta?.voiceName || '') : '')
    || ''
  ).trim();

  const metaSpeedFallback = Number.isFinite(Number(templateMeta?.voiceSpeed)) ? Number(templateMeta.voiceSpeed) : 1.20;
  const rawSpeed = exp.voiceSpeed ?? tplOverride.voiceSpeed ?? (preferTplDef ? templateMeta?.voiceSpeed : undefined) ?? us.voiceSpeed ?? mp.defaultVoiceSpeed ?? templateMeta?.voiceSpeed;
  const resolvedVoiceSpeed = rawSpeed !== undefined && rawSpeed !== null && rawSpeed !== ''
    ? clampVoiceSpeedBackend(rawSpeed, metaSpeedFallback)
    : metaSpeedFallback;

  const isAzureSelected = isAzureVoiceId(resolvedElevenLabsVoiceId || resolvedVoiceId) || exp.voiceProvider === 'azure';
  const rawVoiceModel = exp.voiceModel
    || exp.model
    || tplOverride.voiceModel
    || (preferTplDef ? templateMeta?.voiceModel : '')
    || us.voiceModel
    || mp.defaultVoiceModel
    || templateMeta?.voiceModel
    || DEFAULT_VOICE_MODEL;
  const resolvedVoiceModel = isAzureSelected
    ? 'azure'
    : resolveVoiceModel(rawVoiceModel, 'elevenlabs');

  const metaAudioTagsFallback = templateMeta?.enableAudioTags !== undefined ? Boolean(templateMeta.enableAudioTags) : true;
  const rawEnableAudioTags = exp.enableAudioTags !== undefined
    ? exp.enableAudioTags
    : (exp.audioTags !== undefined
      ? exp.audioTags
      : (tplOverride.enableAudioTags !== undefined
        ? tplOverride.enableAudioTags
        : (preferTplDef && templateMeta?.enableAudioTags !== undefined
          ? templateMeta.enableAudioTags
          : (us.enableAudioTags !== undefined
            ? us.enableAudioTags
            : (mp.defaultEnableAudioTags !== undefined ? mp.defaultEnableAudioTags : metaAudioTagsFallback)))));
  const resolvedEnableAudioTags = parseAudioTagsFlag(rawEnableAudioTags, metaAudioTagsFallback);

  const expHasMusic = exp.musicId !== undefined && exp.musicId !== null && exp.musicId !== '';
  const tplHasMusic = tplOverride.musicId !== undefined && tplOverride.musicId !== null && tplOverride.musicId !== '';
  const globalMusicId = us.musicId || mp.defaultMusicId || '';

  const candidateMusicId = expHasMusic
    ? exp.musicId
    : (tplHasMusic ? tplOverride.musicId : (preferTplDef && templateMeta?.musicId ? templateMeta.musicId : (globalMusicId || templateMeta?.musicId || 'cinematic')));

  const explicitZeroMusic = resolvedUploadMode === 'remix_ready'
    || candidateMusicId === 'none'
    || Number(exp.musicVolume) === 0
    || (!expHasMusic && tplHasMusic && Number(tplOverride.musicVolume) === 0);

  const resolvedMusicId = explicitZeroMusic ? 'none' : String(candidateMusicId || 'cinematic').trim();
  const fallbackGlobalMusicUrl = (preferTplDef && !tplHasMusic) ? '' : (globalMusicId ? (us.musicTrackUrl || mp.defaultMusicTrackUrl || '') : '');
  const resolvedMusicUrl = explicitZeroMusic
    ? ''
    : String(
        (expHasMusic ? (exp.musicTrackUrl || exp.musicUrl) : undefined)
        ?? (tplHasMusic ? (tplOverride.musicTrackUrl !== undefined ? tplOverride.musicTrackUrl : fallbackGlobalMusicUrl) : undefined)
        ?? fallbackGlobalMusicUrl
        ?? ''
      ).trim();

  const metaVolFallback = Number.isFinite(Number(templateMeta?.musicVolume)) ? Number(templateMeta.musicVolume) : 0.08;
  const rawVol = expHasMusic
    ? (exp.musicVolume ?? tplOverride.musicVolume ?? us.musicVolume ?? mp.defaultMusicVolume)
    : (tplHasMusic ? (tplOverride.musicVolume ?? (globalMusicId && !preferTplDef ? (us.musicVolume ?? mp.defaultMusicVolume) : metaVolFallback)) : (preferTplDef ? metaVolFallback : (globalMusicId ? (us.musicVolume ?? mp.defaultMusicVolume) : metaVolFallback)));
  const resolvedMusicVolume = explicitZeroMusic
    ? 0
    : clampMusicVolumeBackend(rawVol, metaVolFallback);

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
