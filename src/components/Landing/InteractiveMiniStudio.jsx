import React, { useEffect, useRef, useState } from 'react';
import { Mic2, Captions, Music2, Play, Pause, Volume2, VolumeX, Sparkles } from 'lucide-react';
import SubtitleLivePreview from '../Studio/SubtitleLivePreview';
import { SUBTITLE_STYLES } from '../../data/subtitleStyles';
import { MUSIC_TRACKS } from '../../data/musicTracks';
import { VOICE_SPEED_PRESETS } from '../../data/voices';
import { WORD_SPACING_OPTIONS } from '../../lib/json2videoSubtitles';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { SpotlightCard } from './useLandingMotion';

const VOICE_SAMPLES = [
  {
    id: 'hindi-bermuda',
    label: 'Hindi Mystery Narrator',
    engine: 'Bang Neural HD',
    badge: 'BERMUDA SHORT',
    src: '/landing/voice-hindi-bermuda.mp3',
    line: 'पाँच दिसंबर 1945 को अमेरिकी नौसेना के पांच विमान बरमूडा ट्रायंगल के ऊपर गायब हो गए।'
  },
  {
    id: 'english-agi',
    label: 'English Tech Documentary',
    engine: 'Studio Pro Voice',
    badge: 'AGI DOCU',
    src: '/landing/voice-english-agi.mp3',
    line: 'The era of artificial general intelligence has arrived, transforming autonomous workflows.'
  }
];

const FEATURED_SUBTITLE_IDS = [
  'mrbeast-viral',
  'alex-hormozi',
  'beast-neon-bounce',
  'one-word-punch',
  'vox-editorial'
];

const SUBTITLE_DISPLAY_NAMES = {
  'mrbeast-viral': 'Bang Viral Pop',
  'alex-hormozi': 'Executive Contrast',
  'beast-neon-bounce': 'Cyber Neon Bounce',
  'one-word-punch': 'One-Word Punch',
  'vox-editorial': 'Editorial Bar'
};

const FEATURED_MUSIC_IDS = ['mystery2', 'synth', 'indian', 'ambient'];

export default function InteractiveMiniStudio() {
  const { isMobile } = useBreakpoint();

  // Voice calibrator state
  const [selectedVoiceId, setSelectedVoiceId] = useState(VOICE_SAMPLES[0].id);
  const [voiceSpeed, setVoiceSpeed] = useState(1.1);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const voiceAudioRef = useRef(null);

  // Subtitle tester state
  const [subPresetId, setSubPresetId] = useState('mrbeast-viral');
  const [wordSpacing, setWordSpacing] = useState('normal');
  const [subLang, setSubLang] = useState('en');

  // Music stem state
  const [musicId, setMusicId] = useState('mystery2');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [duckSim, setDuckSim] = useState(false);
  const musicAudioRef = useRef(null);

  const activeVoice = VOICE_SAMPLES.find((v) => v.id === selectedVoiceId) || VOICE_SAMPLES[0];
  const activeSubStyle = SUBTITLE_STYLES.find((s) => s.id === subPresetId) || SUBTITLE_STYLES[0];
  const featuredMusic = MUSIC_TRACKS.filter((m) => FEATURED_MUSIC_IDS.includes(m.id));
  const activeMusic = featuredMusic.find((m) => m.id === musicId) || featuredMusic[0];

  const stopVoiceAudio = () => {
    if (voiceAudioRef.current) {
      try {
        voiceAudioRef.current.pause();
        voiceAudioRef.current.currentTime = 0;
      } catch {}
    }
    setVoicePlaying(false);
  };

  const stopMusicAudio = () => {
    if (musicAudioRef.current) {
      try {
        musicAudioRef.current.pause();
        musicAudioRef.current.currentTime = 0;
      } catch {}
    }
    setMusicPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopVoiceAudio();
      stopMusicAudio();
    };
  }, []);

  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.playbackRate = voiceSpeed;
      voiceAudioRef.current.preservesPitch = true;
    }
  }, [voiceSpeed]);

  useEffect(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = duckSim ? 0.14 : 0.72;
    }
  }, [duckSim]);

  const handleToggleVoicePlay = () => {
    if (voicePlaying) {
      stopVoiceAudio();
      return;
    }
    stopVoiceAudio();
    const el = new Audio(activeVoice.src);
    el.playbackRate = voiceSpeed;
    el.preservesPitch = true;
    el.onended = () => setVoicePlaying(false);
    el.onerror = () => setVoicePlaying(false);
    voiceAudioRef.current = el;
    setVoicePlaying(true);
    el.play().catch(() => setVoicePlaying(false));
  };

  const handleToggleMusicPlay = (track = activeMusic) => {
    const localUrl = `/music/${track.id}.mp3`;
    if (musicPlaying && track.id === musicId) {
      stopMusicAudio();
      return;
    }
    stopMusicAudio();
    setMusicId(track.id);
    const el = new Audio(localUrl);
    el.volume = duckSim ? 0.14 : 0.72;
    el.onended = () => setMusicPlaying(false);
    el.onerror = () => setMusicPlaying(false);
    musicAudioRef.current = el;
    setMusicPlaying(true);
    el.play().catch(() => setMusicPlaying(false));
  };

  return (
    <section className="landing-section">
      <div className="container" style={{ maxWidth: '1200px' }}>
        <div style={{ maxWidth: '720px', marginBottom: '36px' }}>
          <div className="landing-eyebrow">[03] // ZERO-LOGIN DESIGN STUDIO SANDBOX</div>
          <h2
            className="font-display"
            style={{
              fontSize: 'clamp(28px, 4.5vw, 42px)',
              fontWeight: 900,
              letterSpacing: '-0.03em',
              margin: '0 0 12px',
              color: 'var(--text-primary)'
            }}
          >
            Test Voice Speeds, Kinetic Captions &amp; Music Live.
          </h2>
          <p style={{ fontSize: '15.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            Before creating an account, audition real Bang AI output quality right in the browser — from pitch-preserved
            0.50x–4.00x narration to word-spaced kinetic captions and auto-ducked CC0 stems.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.05fr 0.95fr',
            gap: '20px',
            alignItems: 'stretch'
          }}
        >
          {/* Left Column: Voice Speed Calibrator + CC0 Music Vault */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Card A: Real Voice Speed Calibrator */}
            <SpotlightCard style={{ padding: isMobile ? '18px' : '24px' }}>
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    <Mic2 size={16} color="#ff4f00" />
                    <span>23,800+ Neural Voices · Pitch-Preserved Speed</span>
                  </div>
                  <span className="landing-code-badge" style={{ color: '#10b981' }}>
                    {voiceSpeed.toFixed(2)}× ACTIVE
                  </span>
                </div>

                {/* Voice Switcher */}
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
                  {VOICE_SAMPLES.map((vs) => {
                    const active = vs.id === selectedVoiceId;
                    return (
                      <button
                        key={vs.id}
                        type="button"
                        onClick={() => {
                          audioEngine.playSfx('click');
                          stopVoiceAudio();
                          setSelectedVoiceId(vs.id);
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '12px',
                          borderRadius: '12px',
                          cursor: 'pointer',
                          background: active ? 'rgba(255,79,0,0.09)' : 'var(--bg-input)',
                          border: `1px solid ${active ? '#ff4f00' : 'var(--border-subtle)'}`,
                          color: 'var(--text-primary)'
                        }}
                      >
                        <div style={{ fontSize: '12px', fontWeight: 800, color: '#ff6d2b', marginBottom: '3px' }}>{vs.badge}</div>
                        <div style={{ fontSize: '13.5px', fontWeight: 700 }}>{vs.label}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{vs.engine}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Line & Play Button */}
                <div style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45, flex: 1 }}>
                    “{activeVoice.line}”
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleVoicePlay}
                    className="landing-btn-primary"
                    style={{ padding: '9px 14px', borderRadius: '10px', fontSize: '12.5px', flexShrink: 0 }}
                  >
                    {voicePlaying ? <Pause size={14} /> : <Play size={14} />}
                    <span>{voicePlaying ? 'Pause' : 'Play'}</span>
                  </button>
                </div>

                {/* Speed Calibrator Pills (0.50x to 4.00x real HTML5 playbackRate) */}
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' }}>
                    SPEED CALIBRATION (PRESERVES VOCAL PITCH):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {VOICE_SPEED_PRESETS.map((sp) => {
                      const active = Math.abs(voiceSpeed - sp.val) < 0.01;
                      return (
                        <button
                          key={sp.val}
                          type="button"
                          onClick={() => {
                            audioEngine.playSfx('click');
                            setVoiceSpeed(sp.val);
                          }}
                          style={{
                            padding: '6px 11px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: active ? '#c93800' : 'var(--bg-input)',
                            color: active ? '#fff' : 'var(--text-secondary)',
                            border: `1px solid ${active ? '#c93800' : 'var(--border-subtle)'}`
                          }}
                        >
                          {sp.label} <span style={{ opacity: 0.75, fontSize: '10px' }}>{sp.tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </SpotlightCard>

            {/* Card B: Self-Hosted CC0 Music & -18dB Ducking Mixer */}
            <SpotlightCard style={{ padding: isMobile ? '18px' : '24px', flex: 1 }}>
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    <Music2 size={16} color="var(--accent-cyan)" />
                    <span>Zero-Copyright Music Vault + BYOM</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDuckSim((p) => !p)}
                    className="btn-outline"
                    style={{
                      padding: '4px 10px',
                      fontSize: '11px',
                      borderColor: duckSim ? '#10b981' : undefined,
                      color: duckSim ? '#10b981' : undefined
                    }}
                  >
                    {duckSim ? <VolumeX size={12} /> : <Volume2 size={12} />}
                    <span>{duckSim ? '-18dB Voice Duck ON' : 'Test -18dB Ducking'}</span>
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '8px' }}>
                  {featuredMusic.map((tr) => {
                    const isCurrent = tr.id === musicId;
                    const playingThis = musicPlaying && isCurrent;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => handleToggleMusicPlay(tr)}
                        style={{
                          textAlign: 'left',
                          padding: '11px 12px',
                          borderRadius: '12px',
                          cursor: 'pointer',
                          background: isCurrent ? 'rgba(56,189,248,0.08)' : 'var(--bg-input)',
                          border: `1px solid ${isCurrent ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {tr.name}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {tr.genre} · {tr.tempo}
                          </div>
                        </div>
                        <span style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '99px',
                          background: playingThis ? '#ff4f00' : 'var(--bg-card)',
                          color: playingThis ? '#fff' : 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          {playingThis ? <Pause size={12} /> : <Play size={12} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </SpotlightCard>
          </div>

          {/* Right Column: Live Kinetic Subtitle Simulator */}
          <SpotlightCard style={{ padding: isMobile ? '18px' : '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                <Captions size={16} color="#ff4f00" />
                <span>Live Kinetic Subtitle Simulator</span>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                {['en', 'hi'].map((lng) => (
                  <button
                    key={lng}
                    type="button"
                    onClick={() => setSubLang(lng)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: subLang === lng ? '#ff4f00' : 'var(--bg-input)',
                      color: subLang === lng ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    {lng === 'en' ? 'English Hook' : 'Hindi Devanagari'}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {SUBTITLE_STYLES.filter((s) => FEATURED_SUBTITLE_IDS.includes(s.id)).map((st) => {
                  const active = st.id === subPresetId;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setSubPresetId(st.id);
                      }}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '99px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: active ? 'var(--text-primary)' : 'var(--bg-input)',
                        color: active ? 'var(--bg-app)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                      }}
                    >
                      {SUBTITLE_DISPLAY_NAMES[st.id] || st.name}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginRight: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Sparkles size={11} color="#ff6d2b" /> Word Spacing:
                </span>
                {WORD_SPACING_OPTIONS.map((opt) => {
                  const active = wordSpacing === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playSfx('click');
                        setWordSpacing(opt.id);
                      }}
                      style={{
                        padding: '4px 9px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: active ? 'rgba(255,79,0,0.14)' : 'var(--bg-input)',
                        color: active ? '#ff6d2b' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'rgba(255,79,0,0.45)' : 'var(--border-subtle)'}`
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Embedded SubtitleLivePreview Canvas */}
            <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'center', paddingTop: '4px' }}>
              <SubtitleLivePreview
                compact
                customFrameWidth={isMobile ? 212 : 228}
                presetName={SUBTITLE_DISPLAY_NAMES[activeSubStyle.id] || activeSubStyle.name}
                subtitleSettings={{ ...activeSubStyle, wordSpacing }}
                text={
                  subLang === 'hi'
                    ? 'पाँच दिसंबर उन्नीस सौ पैंतालीस को पाँच विमान अचानक गायब हो गए'
                    : 'Animated word-spaced subtitles skyrocket viewer retention on every Short!'
                }
              />
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
