import { useState, useEffect, useCallback } from 'react';
import { getAuthToken } from '../utils/authClient';
import { setAdminCustomVoices } from '../data/voices';
import { mergeMusicCatalog } from '../data/musicTracks';
import { mergeSubtitlePresets } from '../data/subtitleStyles';

let sharedCatalogCache = null;
let sharedCatalogPromise = null;
const listeners = new Set();

function notifyListeners(data) {
  listeners.forEach((fn) => {
    try { fn(data); } catch (_) {}
  });
}

export async function fetchDesignStudioCatalog(force = false) {
  if (!force && sharedCatalogCache) return sharedCatalogCache;
  if (!force && sharedCatalogPromise) return sharedCatalogPromise;

  sharedCatalogPromise = (async () => {
    try {
      const token = getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch('/.netlify/functions/design-studio-catalog', { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        if (Array.isArray(data.voices)) {
          setAdminCustomVoices(data.voices);
        }
        sharedCatalogCache = data;
        notifyListeners(data);
        return data;
      }
    } catch (err) {
      console.warn('[useDesignStudioCatalog] fetch warning:', err.message);
    } finally {
      sharedCatalogPromise = null;
    }
    return sharedCatalogCache;
  })();

  return sharedCatalogPromise;
}

export function invalidateDesignStudioCatalog() {
  sharedCatalogCache = null;
  return fetchDesignStudioCatalog(true);
}

export function useDesignStudioCatalog() {
  const [catalog, setCatalog] = useState(sharedCatalogCache);
  const [loading, setLoading] = useState(!sharedCatalogCache);

  const reload = useCallback(async () => {
    setLoading(true);
    const data = await fetchDesignStudioCatalog(true);
    setCatalog(data);
    setLoading(false);
    return data;
  }, []);

  useEffect(() => {
    const onUpdate = (next) => setCatalog(next);
    listeners.add(onUpdate);

    if (!sharedCatalogCache) {
      fetchDesignStudioCatalog(false).then((data) => {
        if (data) setCatalog(data);
        setLoading(false);
      });
    } else {
      setLoading(false);
    }

    return () => listeners.delete(onUpdate);
  }, []);

  const disabledMusic = catalog?.settings?.disabledMusicIds || [];
  const disabledSubtitles = catalog?.settings?.disabledSubtitleIds || [];
  const allMusicTracks = mergeMusicCatalog({
    adminMusic: catalog?.music || [],
    byomMusic: catalog?.byomMusic || [],
    disabledIds: disabledMusic
  });
  const allSubtitlePresets = mergeSubtitlePresets(catalog?.subtitlePresets || [], disabledSubtitles);

  return {
    loading,
    reload,
    adminMusic: catalog?.music || [],
    byomMusic: catalog?.byomMusic || [],
    allMusicTracks,
    adminVoices: catalog?.voices || [],
    adminSubtitles: catalog?.subtitlePresets || [],
    allSubtitlePresets,
    settings: catalog?.settings || {},
    capabilities: catalog?.capabilities || {
      hasPaidVoiceKey: false,
      r2Configured: false,
      freesoundConfigured: false,
      maxUploadBytes: Math.floor(4.2 * 1024 * 1024)
    }
  };
}
