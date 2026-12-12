import React, { useState, useEffect, useMemo } from 'react';
import StudioLab from '../components/Studio/StudioLab';
import AppShell from '../components/Layout/AppShell';
import {
  useVideoSettings,
  resolveEffectiveTemplateSettings,
  getCustomizedTemplateIds
} from '../state/videoSettings';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getVoiceById, getAllVoices } from '../data/voices';
import { TEMPLATE_PROFILES, getTemplateProfile } from '../data/templateProfiles';
import { getAuthToken } from '../utils/authClient';

function buildStudioRoute(tab, scopeId, returnTo) {
  const params = new URLSearchParams();
  if (scopeId && scopeId !== 'global') params.set('template', scopeId);
  if (returnTo && returnTo !== 'dashboard') params.set('returnTo', returnTo);
  const qs = params.toString();
  return qs ? `studio/${tab}?${qs}` : `studio/${tab}`;
}

export default function StudioPage({
  tab = 'voices',
  routeQuery = {},
  user,
  currentRoutePath = 'studio/voices',
  collapsed = false,
  onToggleCollapse,
  onNavigate
}) {
  const {
    settings,
    updateSettings,
    updateTemplateSettings,
    resetTemplateSettings,
    syncAllTemplatesToGlobal,
    flushSettingsSync
  } = useVideoSettings();
  const { isMobile } = useBreakpoint();
  const [channels, setChannels] = useState([]);

  useEffect(() => {
    if (!user) {
      setChannels([]);
      return;
    }
    let cancelled = false;
    const token = getAuthToken();
    fetch('/.netlify/functions/google-oauth?action=channels', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelled && Array.isArray(data?.channels)) {
          setChannels(data.channels);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  const initialTemplateParam = routeQuery?.template && getTemplateProfile(routeQuery.template)
    ? routeQuery.template
    : 'global';
  const [scopeId, setScopeId] = useState(initialTemplateParam);

  useEffect(() => {
    const nextFromRoute = routeQuery?.template && getTemplateProfile(routeQuery.template)
      ? routeQuery.template
      : 'global';
    setScopeId(nextFromRoute);
  }, [routeQuery?.template]);

  const returnTo = routeQuery?.returnTo || (scopeId !== 'global' ? 'templates' : 'dashboard');

  const isGlobalScope = scopeId === 'global';
  const effectiveSettings = useMemo(() => (
    isGlobalScope ? settings : resolveEffectiveTemplateSettings(settings, scopeId)
  ), [isGlobalScope, settings, scopeId]);

  const customizedTemplateIds = useMemo(
    () => getCustomizedTemplateIds(settings),
    [settings]
  );

  const writeForActiveScope = (patch, opts = {}) => {
    if (isGlobalScope) {
      updateSettings(patch, opts);
    } else {
      updateTemplateSettings(scopeId, patch, opts);
    }
  };

  const navigateReturnDestination = (targetTpl = scopeId) => {
    if (typeof onNavigate !== 'function') return;
    if (returnTo === 'templates') {
      const tpl = targetTpl && targetTpl !== 'global' ? targetTpl : '';
      onNavigate(tpl ? `templates?highlight=${encodeURIComponent(tpl)}` : 'templates');
      return;
    }
    if (returnTo === 'settings') {
      onNavigate('settings');
      return;
    }
    onNavigate('dashboard');
  };

  const handleScopeChange = (nextScopeId) => {
    const resolvedScope = nextScopeId && getTemplateProfile(nextScopeId) ? nextScopeId : 'global';
    setScopeId(resolvedScope);
    if (typeof onNavigate === 'function') {
      const nextReturn = routeQuery?.returnTo || (resolvedScope !== 'global' ? 'templates' : 'dashboard');
      onNavigate(buildStudioRoute(tab, resolvedScope, nextReturn));
    }
  };

  const handleApplySettings = async (appliedPatch = {}) => {
    if (isGlobalScope) {
      updateSettings(appliedPatch, { immediate: true });
    } else if (appliedPatch && Object.keys(appliedPatch).length > 0) {
      updateTemplateSettings(scopeId, appliedPatch, { immediate: true });
    } else {
      await flushSettingsSync();
    }
    navigateReturnDestination(scopeId);
  };

  const handleClose = async () => {
    await flushSettingsSync().catch(() => null);
    navigateReturnDestination(scopeId);
  };

  const handleTabChange = (newTab) => {
    if (typeof onNavigate === 'function') {
      onNavigate(buildStudioRoute(newTab, scopeId, returnTo));
    }
  };

  const handleApplyToAllTemplates = async (allPatch) => {
    syncAllTemplatesToGlobal(allPatch, { immediate: true });
  };

  const handleResetScopeToGlobal = (groups = null) => {
    if (!isGlobalScope) {
      resetTemplateSettings(scopeId, groups, { immediate: true });
    }
  };

  return (
    <AppShell
      user={user}
      currentRoutePath={currentRoutePath}
      onNavigate={onNavigate}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
    >
      <div style={{
        flex: 1,
        width: '100%',
        height: isMobile ? 'auto' : '100%',
        minHeight: 0,
        overflowY: isMobile ? 'visible' : 'auto',
        WebkitOverflowScrolling: 'touch'
      }}>
        <StudioLab
          user={user}
          initialTab={tab}
          onTabChange={handleTabChange}
          scopeId={scopeId}
          onScopeChange={handleScopeChange}
          templateProfiles={TEMPLATE_PROFILES}
          customizedTemplateIds={customizedTemplateIds}
          overrideGroups={effectiveSettings?.overrideGroups || {}}
          channels={channels}
          selectedTemplateChannelId={!isGlobalScope && effectiveSettings?.overrideGroups?.channel ? (effectiveSettings?.selectedChannelId || '') : ''}
          onSelectTemplateChannel={(channelId) => {
            if (isGlobalScope) return;
            if (!channelId || channelId === '__inherit__') {
              resetTemplateSettings(scopeId, ['channel'], { immediate: true });
              return;
            }
            const ch = channels.find(c => c.channelId === channelId);
            updateTemplateSettings(scopeId, {
              selectedChannelId: channelId,
              channelTitle: ch?.channelTitle || ch?.title || ''
            }, { immediate: true });
          }}
          onResetScopeToGlobal={handleResetScopeToGlobal}
          onApplyToAllTemplates={handleApplyToAllTemplates}
          returnTo={returnTo}
          selectedVoiceId={effectiveSettings.voiceId}
          onSelectVoice={(voiceId, elVoiceId, explicitName) => {
            const chosen = getVoiceById(voiceId) || getAllVoices().find(v => v.id === voiceId || v.elevenLabsId === voiceId);
            const isAzure = chosen?.provider === 'azure' || /^[a-z]{2,3}-[A-Z]{2,}-.*Neural$/i.test(chosen?.id || voiceId || '');
            writeForActiveScope({
              voiceId: chosen?.id || voiceId,
              elevenLabsVoiceId: isAzure ? '' : (elVoiceId || chosen?.elevenLabsId || chosen?.id || voiceId),
              voiceName: chosen?.name || explicitName || ''
            });
          }}
          voiceSpeed={effectiveSettings.voiceSpeed}
          onVoiceSpeedChange={(voiceSpeed) => writeForActiveScope({ voiceSpeed })}
          voiceModel={effectiveSettings.voiceModel}
          onVoiceModelChange={(voiceModel) => writeForActiveScope({ voiceModel })}
          enableAudioTags={effectiveSettings.enableAudioTags}
          onEnableAudioTagsChange={(enableAudioTags) => writeForActiveScope({ enableAudioTags })}
          subtitleSettings={effectiveSettings.subtitleSettings}
          onSubtitleChange={(subtitleSettings) => writeForActiveScope({ subtitleSettings })}
          selectedMusicId={effectiveSettings.musicId}
          onSelectMusic={(musicId, musicTrackUrl) => writeForActiveScope({
            musicId,
            ...(musicTrackUrl !== undefined ? { musicTrackUrl } : {})
          })}
          musicVolume={effectiveSettings.musicVolume}
          onMusicVolumeChange={(musicVolume) => writeForActiveScope({ musicVolume })}
          uploadMode={effectiveSettings.uploadMode}
          onUploadModeChange={(uploadMode) => writeForActiveScope({ uploadMode })}
          privacyStatus={effectiveSettings.privacyStatus}
          onPrivacyStatusChange={(privacyStatus) => writeForActiveScope({ privacyStatus })}
          onApplySettingsToVideo={handleApplySettings}
          onClose={handleClose}
        />
      </div>
    </AppShell>
  );
}
