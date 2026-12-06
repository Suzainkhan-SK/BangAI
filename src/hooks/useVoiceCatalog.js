import { useState, useEffect, useCallback } from 'react';
import { JSON2VIDEO_VOICES, loadJson2VideoVoices, getAllVoices, VOICES as STATIC_VOICES } from '../data/voices';
import { fetchDesignStudioCatalog } from './useDesignStudioCatalog';

export function useVoiceCatalog() {
  const [ready, setReady] = useState(JSON2VIDEO_VOICES.length > 0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([
        loadJson2VideoVoices(),
        fetchDesignStudioCatalog(false)
      ]);
      setReady(true);
    } catch (e) {
      setError(e.message || 'Failed to load voice catalog');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (JSON2VIDEO_VOICES.length === 0) {
      load();
    } else {
      fetchDesignStudioCatalog(false);
    }
  }, [load]);

  return {
    ready,
    loading,
    error,
    reload: load,
    premiumVoices: JSON2VIDEO_VOICES,
    staticVoices: STATIC_VOICES,
    getAllVoices
  };
}
