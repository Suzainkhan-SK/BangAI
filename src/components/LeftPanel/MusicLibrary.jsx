import React, { useState, useRef, useEffect } from 'react';
import { Music, Play, Square, Volume2, Sliders, Check, Search, ShieldCheck, VolumeX, Volume1, Mic2, X } from 'lucide-react';
import { mergeMusicCatalog, getMusicTrackById } from '../../data/musicTracks';
import { useDesignStudioCatalog } from '../../hooks/useDesignStudioCatalog';

export default function MusicLibrary({ selectedMusicId, onSelectMusic, volume: propVolume, onVolumeChange }) {
  const { allMusicTracks } = useDesignStudioCatalog();
  const [playingTrackId, setPlayingTrackId] = useState(null);
  const [ducking, setDucking] = useState(18);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [localVolume, setLocalVolume] = useState(propVolume !== undefined ? propVolume : 0.15);
  const audioRef = useRef(null);

  const currentVolume = propVolume !== undefined ? propVolume : localVolume;

  const handleVolumeUpdate = (newVol) => {
    const clamped = Math.max(0, Math.min(1, parseFloat(newVol) || 0));
    setLocalVolume(clamped);
    if (onVolumeChange) onVolumeChange(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  };

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Sync volume in real-time
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = currentVolume;
    }
  }, [currentVolume]);

  // Combined track list (Dynamic Admin Vault + BYOM + Studio + local filter)
  const rawTracks = showSearch && searchResults.length > 0
    ? mergeMusicCatalog({ adminMusic: searchResults, byomMusic: allMusicTracks.filter(t => t.source === 'byom') })
    : allMusicTracks;
  const qLower = searchQuery.trim().toLowerCase();
  const allTracks = qLower
    ? rawTracks.filter(t => `${t.name || ''} ${t.artist || ''} ${t.genre || ''} ${t.moodLabel || t.mood || ''}`.toLowerCase().includes(qLower))
    : rawTracks;
  const activeTrack = getMusicTrackById(selectedMusicId, allMusicTracks);

  const handleTogglePlay = (e, track) => {
    e.stopPropagation();

    // If "No Background Music", don't play audio
    if (!track.audioUrl && !track.previewUrl) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingTrackId(null);
      if (onSelectMusic) onSelectMusic(track.id, '');
      return;
    }

    // If already playing this track, stop
    if (playingTrackId === track.id) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingTrackId(null);
      return;
    }

    // Stop any current audio
    if (audioRef.current) {
      audioRef.current.pause();
    }

    const audioUrl = track.previewUrl || track.audioUrl;
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.volume = currentVolume;
      audioRef.current = audio;
      setPlayingTrackId(track.id);

      audio.play().catch(err => {
        console.warn('Music play failed:', err);
        setPlayingTrackId(null);
      });

      audio.onended = () => {
        setPlayingTrackId(null);
        audioRef.current = null;
      };

      audio.onerror = () => {
        setPlayingTrackId(null);
        audioRef.current = null;
      };
    }
  };

  return (
    <div className="glass-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <style>{`@keyframes leftEqBounce { 0%, 100% { height: 28%; } 50% { height: 95%; } }`}</style>

      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            width: '28px', height: '28px', borderRadius: '8px',
            background: 'rgba(6, 182, 212, 0.16)', border: '1px solid rgba(6, 182, 212, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Music size={15} color="#67e8f9" />
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '14px', lineHeight: 1.2 }}>
              Adaptive BGM Sound Score
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              Active: <strong style={{ color: '#22d3ee' }}>{activeTrack?.name || 'None'}</strong>
            </div>
          </div>
        </div>
        <span className="badge-pill badge-emerald" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '9.5px' }}>
          <ShieldCheck size={11} /> Content ID Free
        </span>
      </div>

      {/* Quick Filter Input */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Search size={12} color="var(--text-muted)" style={{ position: 'absolute', left: '10px' }} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter soundtracks (mystery, synth, calm)..."
          style={{
            width: '100%', background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border-subtle)', borderRadius: '8px',
            padding: '6px 26px 6px 28px', color: 'var(--text-primary)', fontSize: '11px', outline: 'none'
          }}
        />
        {searchQuery && (
          <button type="button" onClick={() => setSearchQuery('')}
            style={{ position: 'absolute', right: '8px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}>
            <X size={12} />
          </button>
        )}
      </div>

      {/* Track List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '235px', overflowY: 'auto', paddingRight: '4px' }}>
        {allTracks.map((track) => {
          const isSelected = selectedMusicId === track.id;
          const isPlaying = playingTrackId === track.id;
          const isPureVoiceover = track.id === 'none';
          const trackColor = track.color || '#06b6d4';

          return (
            <div
              key={track.id}
              onClick={() => onSelectMusic && onSelectMusic(track.id, track.audioUrl || '')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: '10px',
                background: isSelected ? `linear-gradient(135deg, ${trackColor}1e, rgba(6,182,212,0.08))` : 'rgba(255, 255, 255, 0.03)',
                border: `1.5px solid ${isSelected ? trackColor : 'var(--border-subtle)'}`,
                borderLeft: `3.5px solid ${trackColor}`,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: isSelected ? `0 4px 14px ${trackColor}20` : 'none'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flex: 1, minWidth: 0 }}>
                {!isPureVoiceover && (
                  <button
                    type="button"
                    onClick={(e) => handleTogglePlay(e, track)}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '7px',
                      background: isPlaying ? trackColor : 'rgba(255, 255, 255, 0.08)',
                      border: 'none',
                      color: isPlaying ? '#000' : 'var(--text-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    {isPlaying ? (
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '1.5px', height: '11px' }}>
                        <span style={{ width: '2px', background: '#000', borderRadius: '1px', animation: 'leftEqBounce 0.6s ease-in-out infinite' }} />
                        <span style={{ width: '2px', background: '#000', borderRadius: '1px', animation: 'leftEqBounce 0.45s ease-in-out infinite 0.15s' }} />
                        <span style={{ width: '2px', background: '#000', borderRadius: '1px', animation: 'leftEqBounce 0.7s ease-in-out infinite 0.25s' }} />
                      </div>
                    ) : <Play size={10} fill="currentColor" />}
                  </button>
                )}

                {isPureVoiceover && (
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '7px',
                    background: 'rgba(99, 102, 241, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Mic2 size={13} color="#a5b4fc" />
                  </div>
                )}

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {track.name}
                  </div>
                  <div style={{ fontSize: '9.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span>{track.genre || track.moodLabel}</span>
                    <span>•</span>
                    <span style={{ color: track.source === 'byom' ? '#a5b4fc' : '#34d399', fontWeight: 700 }}>
                      {track.source === 'byom' ? 'BYOM' : isPureVoiceover ? 'Remix Safe' : 'CC0'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Selection Checkmark & Duration */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '1px 5px', borderRadius: '4px' }}>{track.duration}</span>
                {isSelected && (
                  <div style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: trackColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Check size={11} color="#000" strokeWidth={3} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Volume & Ducking Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Volume2 size={12} color="var(--accent-cyan)" />
              Sound Volume
            </span>
            <span style={{ color: '#fff', fontWeight: 800, background: 'rgba(6,182,212,0.15)', padding: '1px 6px', borderRadius: '4px' }}>
              {Math.round(currentVolume * 100)}%
            </span>
          </div>
          
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={currentVolume}
            onChange={(e) => handleVolumeUpdate(e.target.value)}
            style={{ width: '100%', accentColor: 'var(--accent-cyan)', cursor: 'pointer', height: '5px' }}
          />

          {/* Quick Volume Preset Pills */}
          <div style={{ display: 'flex', gap: '4px', marginTop: '6px', justifyContent: 'space-between' }}>
            {[
              { label: 'Mute', val: 0 },
              { label: '10%', val: 0.10 },
              { label: '20%', val: 0.20 },
              { label: '35%', val: 0.35 },
              { label: '50%', val: 0.50 }
            ].map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => handleVolumeUpdate(p.val)}
                style={{
                  background: Math.abs(currentVolume - p.val) < 0.03 ? 'rgba(6,182,212,0.25)' : 'rgba(255,255,255,0.05)',
                  border: `1px solid ${Math.abs(currentVolume - p.val) < 0.03 ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
                  color: Math.abs(currentVolume - p.val) < 0.03 ? 'var(--accent-cyan)' : 'var(--text-muted)',
                  borderRadius: '5px',
                  padding: '2px 6px',
                  fontSize: '9.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
