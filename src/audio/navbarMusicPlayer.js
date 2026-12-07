import { MUSIC_TRACKS } from '../data/musicTracks.js';

export const DEFAULT_NAVBAR_MUSIC_SETTINGS = {
  enabled: true,
  playOrder: 'shuffle',
  loopPlaylist: true,
  volume: 0.32,
  sourceMode: 'all_library',
  selectedTrackIds: []
};

function normalizeAudioUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  if (typeof window !== 'undefined' && url.startsWith('https://bangai.netlify.app/music/')) {
    return url.replace('https://bangai.netlify.app', '');
  }
  return url;
}

export function resolveNavbarPlaylist({ adminMusic = [], settings = {} } = {}) {
  const cfg = {
    ...DEFAULT_NAVBAR_MUSIC_SETTINGS,
    ...(settings?.navbarMusic && typeof settings.navbarMusic === 'object' ? settings.navbarMusic : {})
  };
  const disabledSet = new Set(Array.isArray(settings?.disabledMusicIds) ? settings.disabledMusicIds : []);

  const builtInPlayable = MUSIC_TRACKS
    .filter((t) => t && t.id && t.id !== 'none' && t.audioUrl && !disabledSet.has(t.id))
    .map((t) => ({
      id: t.id,
      name: t.name,
      audioUrl: normalizeAudioUrl(t.audioUrl),
      source: 'builtin'
    }));

  const adminPlayable = (Array.isArray(adminMusic) ? adminMusic : [])
    .filter((m) => m && m.id && (m.audioUrl || m.previewUrl) && !disabledSet.has(m.id))
    .map((m) => ({
      id: m.id,
      name: m.name || 'Studio Track',
      audioUrl: normalizeAudioUrl(m.audioUrl || m.previewUrl),
      source: 'admin_vault'
    }));

  const seen = new Set();
  const dedupe = (items) => {
    const out = [];
    for (const item of items) {
      if (!item?.audioUrl || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  };

  if (cfg.sourceMode === 'builtin_only') {
    return dedupe(builtInPlayable);
  }
  if (cfg.sourceMode === 'admin_vault_only') {
    const adminOnly = dedupe(adminPlayable);
    return adminOnly.length > 0 ? adminOnly : dedupe(builtInPlayable);
  }
  if (cfg.sourceMode === 'custom_selection') {
    const wanted = new Set(Array.isArray(cfg.selectedTrackIds) ? cfg.selectedTrackIds : []);
    const all = dedupe([...adminPlayable, ...builtInPlayable]);
    const picked = all.filter((t) => wanted.has(t.id));
    return picked.length > 0 ? picked : all;
  }

  return dedupe([...adminPlayable, ...builtInPlayable]);
}

function shuffleArray(items, avoidFirstId = null) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.length > 1 && avoidFirstId && copy[0]?.id === avoidFirstId) {
    const swapIdx = 1 + Math.floor(Math.random() * (copy.length - 1));
    [copy[0], copy[swapIdx]] = [copy[swapIdx], copy[0]];
  }
  return copy;
}

class NavbarMusicPlayer {
  constructor() {
    this.audio = null;
    this.isPlaying = false;
    this.currentTrack = null;
    this.playlist = [];
    this.queue = [];
    this.queueIdx = -1;
    this.consecutiveErrors = 0;
    this.config = { ...DEFAULT_NAVBAR_MUSIC_SETTINGS };
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    const state = this.getState();
    this.listeners.forEach((fn) => {
      try { fn(state); } catch (_) {}
    });
  }

  getState() {
    return {
      isPlaying: this.isPlaying,
      currentTrack: this.currentTrack,
      trackCount: this.playlist.length,
      config: this.config
    };
  }

  ensureAudio() {
    if (this.audio || typeof Audio === 'undefined') return this.audio;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.volume = this.config.volume;

    audio.addEventListener('ended', () => {
      this.consecutiveErrors = 0;
      if (!this.isPlaying) return;
      this.playNext(true);
    });

    audio.addEventListener('error', () => {
      if (!this.isPlaying) return;
      this.consecutiveErrors += 1;
      if (this.consecutiveErrors < Math.max(1, this.playlist.length)) {
        this.playNext(true);
      } else {
        this.stop();
      }
    });

    this.audio = audio;
    return audio;
  }

  configure({ adminMusic = [], settings = {} } = {}) {
    const prevOrder = this.config.playOrder;
    const prevMode = this.config.sourceMode;
    const prevSel = JSON.stringify(this.config.selectedTrackIds || []);

    const nextCfg = {
      ...DEFAULT_NAVBAR_MUSIC_SETTINGS,
      ...(settings?.navbarMusic && typeof settings.navbarMusic === 'object' ? settings.navbarMusic : {})
    };
    nextCfg.volume = Math.min(1, Math.max(0.05, Number(nextCfg.volume ?? 0.32)));
    this.config = nextCfg;

    if (this.audio) {
      this.audio.volume = nextCfg.volume;
    }

    const nextPlaylist = resolveNavbarPlaylist({ adminMusic, settings });
    this.playlist = nextPlaylist;

    if (!nextCfg.enabled && this.isPlaying) {
      this.stop();
      return;
    }

    const poolChanged =
      prevOrder !== nextCfg.playOrder ||
      prevMode !== nextCfg.sourceMode ||
      prevSel !== JSON.stringify(nextCfg.selectedTrackIds || []);

    if (poolChanged || this.queue.length === 0) {
      this.rebuildQueue(this.currentTrack?.id || null);
    }

    this.notify();
  }

  rebuildQueue(avoidFirstId = null) {
    if (!this.playlist.length) {
      this.queue = [];
      this.queueIdx = -1;
      return;
    }
    this.queue = this.config.playOrder === 'sequential'
      ? [...this.playlist]
      : shuffleArray(this.playlist, avoidFirstId);
    this.queueIdx = 0;
  }

  playTrack(track) {
    if (!track?.audioUrl) return;
    const audio = this.ensureAudio();
    if (!audio) return;

    this.currentTrack = track;
    this.isPlaying = true;
    audio.volume = this.config.volume;
    audio.src = track.audioUrl;
    audio.currentTime = 0;
    this.notify();

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Blocked until direct user interaction
        this.isPlaying = false;
        this.notify();
      });
    }
  }

  playNext(fromEnded = false) {
    if (!this.playlist.length) {
      this.playlist = resolveNavbarPlaylist({});
    }
    if (!this.playlist.length) {
      this.stop();
      return;
    }

    if (this.queue.length === 0) {
      this.rebuildQueue(this.currentTrack?.id || null);
    } else if (fromEnded) {
      this.queueIdx += 1;
      if (this.queueIdx >= this.queue.length) {
        if (!this.config.loopPlaylist) {
          this.stop();
          return;
        }
        this.rebuildQueue(this.currentTrack?.id || null);
      }
    }

    const nextTrack = this.queue[this.queueIdx] || this.playlist[0];
    this.playTrack(nextTrack);
  }

  start() {
    this.consecutiveErrors = 0;
    if (!this.playlist.length) {
      this.playlist = resolveNavbarPlaylist({});
    }
    if (!this.playlist.length) return;
    this.rebuildQueue(this.currentTrack?.id || null);
    this.playNext(false);
  }

  stop() {
    this.isPlaying = false;
    this.consecutiveErrors = 0;
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch (_) {}
    }
    this.notify();
  }

  toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }
}

export const navbarMusicPlayer = new NavbarMusicPlayer();
