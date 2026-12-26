import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowRight, Play, Volume2, VolumeX, X, Layers, Sparkles, SlidersHorizontal, ExternalLink, Image as ImageIcon
} from 'lucide-react';
import { PRESETS } from '../../data/presets';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { SpotlightCard, useThemeMode } from './useLandingMotion';

const FLAGSHIP_TEMPLATES = [
  {
    id: 'world-mysteries',
    presetKey: 'bermuda',
    category: 'mysteries',
    emoji: '🛸',
    title: 'World Mysteries & Paranormal',
    desc: 'Self-researches unrepeated mysteries with Sheets deduplication, scripts 5 scenes, and renders photorealistic 1080p Shorts.',
    specs: '75s+ · 5 Scenes · 1080p',
    credits: '65 Cr',
    color: '#6366f1',
    poster: '/template-world-mysteries.jpg',
    videoLoop: '/landing/clip-bermuda.mp4',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: 'r3LTM0G7BTc',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc'
  },
  {
    id: 'last-24-hours',
    presetKey: 'tatasteve',
    category: 'stories',
    emoji: '⏳',
    title: 'Last 24 Hours [True Stories]',
    desc: 'Dramatic final-24-hour historical breakdowns with empathetic voiceover and cohesive archival visuals.',
    specs: '75s+ · 5 Scenes · 1080p',
    credits: '65 Cr',
    color: '#f59e0b',
    poster: '/template-last-24-hours.jpg',
    videoLoop: '/landing/clip-ocean.mp4',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: '1ySvtrgDTnE',
    youtubeUrl: 'https://youtube.com/shorts/1ySvtrgDTnE'
  },
  {
    id: '3am-horror',
    presetKey: 'bermuda',
    category: 'horror',
    emoji: '👻',
    title: '3-AM Horror & Paranormal',
    desc: 'Bone-chilling psychological terror with chiaroscuro lighting, eerie soundscapes, and vertical suspense framing.',
    specs: '75s+ · 5 Scenes · 1080p',
    credits: '65 Cr',
    color: '#ef4444',
    poster: '/template-3am-horror.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: 'vOb4jIQkAOY',
    youtubeUrl: 'https://youtube.com/shorts/vOb4jIQkAOY'
  },
  {
    id: 'time-travel-influencer',
    presetKey: 'dragons',
    category: 'stories',
    emoji: '🧭',
    title: 'Time Travel Influencer',
    desc: 'Native Hindi dialogue POV traveler moving across historical eras with character & face lock continuity.',
    specs: '75s · 5 Scenes · 480p Native',
    credits: '45 Cr',
    color: '#10b981',
    poster: '/template-time-travel.jpg',
    videoLoop: '/landing/clip-agi.mp4',
    audioSample: '/landing/voice-english-agi.mp3',
    youtubeId: 'Xt0hPq-z7Dk',
    youtubeUrl: 'https://www.youtube.com/shorts/Xt0hPq-z7Dk'
  },
  {
    id: 'family-micro-drama',
    presetKey: 'tatasteve',
    category: 'stories',
    emoji: '🎭',
    title: 'Ghar Ki Kahani [Family Drama]',
    desc: 'Serial Pune micro-drama supporting 5 recurring saved cast members, Devanagari dialogue, and serialized plot hooks.',
    specs: '75s · 5 Scenes · Serial',
    credits: '45 Cr',
    color: '#e11d48',
    poster: '/template-ghar-ki-kahani.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: 'Xt0hPq-z7Dk',
    youtubeUrl: 'https://www.youtube.com/shorts/Xt0hPq-z7Dk'
  },
  {
    id: 'islamic-stories-hindi',
    presetKey: 'bermuda',
    category: 'mysteries',
    emoji: '🕌',
    title: 'Islamic Stories [Hindi 75s]',
    desc: 'Verified Quranic & Sahih Hadith narration, full honorifics, sacred luminous figures rule, and Sheet library memory.',
    specs: '75s · 5 Scenes · 1080p',
    credits: '70 Cr',
    color: '#059669',
    poster: '/template-islamic-stories.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: 'r3LTM0G7BTc',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc'
  },
  {
    id: 'islamic-stories-60s',
    presetKey: 'bermuda',
    category: 'mysteries',
    emoji: '🕌',
    title: 'Islamic Stories 60s [Hindi]',
    desc: 'Fast-paced 4-scene 60-second sacred storytelling built for high retention and daily automated uploads.',
    specs: '60s · 4 Scenes · 1080p',
    credits: '60 Cr',
    color: '#0d9488',
    poster: '/template-islamic-stories.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: 'r3LTM0G7BTc',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc'
  },
  {
    id: 'islamic-stories-60s-cinema',
    presetKey: 'bermuda',
    category: 'mysteries',
    emoji: '🎬',
    title: 'Islamic Stories 60s — Film-Grade Cinema',
    desc: 'Experimental v2.0 film-grade pipeline: Character reference lock, Whisper sync, Foley audio, 4 themes & 3 Hinglish thumbnails.',
    specs: '60s · 4 Scenes · Film Grade v2',
    credits: '65 Cr',
    color: '#d97706',
    poster: '/template-islamic-cinema.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: 'r3LTM0G7BTc',
    youtubeUrl: 'https://youtube.com/shorts/r3LTM0G7BTc'
  },
  {
    id: 'what-actually-happens',
    presetKey: 'bermuda',
    category: 'mysteries',
    emoji: '🔬',
    title: 'What Actually Happens [3D Sim]',
    desc: '45-second English photorealistic 3D physics & biological simulation Shorts across 4 scenes (16 rapid cuts).',
    specs: '45s · 4 Scenes · 1080p',
    credits: '50 Cr',
    color: '#06b6d4',
    poster: '/template-what-actually-happens.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3',
    youtubeId: '_diBDczz3fo',
    youtubeUrl: 'https://www.youtube.com/shorts/_diBDczz3fo'
  },
  {
    id: 'could-you-survive',
    presetKey: 'bermuda',
    category: 'survival',
    emoji: '🧭',
    title: 'Could You Survive? [3D Tactical]',
    desc: '45-second English stylized 3D tactical survival simulation Shorts across 4 scenes (8 cohesive shots) with 30 verified scenarios.',
    specs: '45s · 4 Scenes · 1080p',
    credits: '50 Cr',
    color: '#f97316',
    poster: '/template-could-you-survive.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3'
  },
  {
    id: 'kannada-survival-science',
    presetKey: 'bermuda',
    category: 'survival',
    emoji: '🛡️',
    title: 'Kannada Survival & Science [3D Sim]',
    desc: '45-second pure Kannada (ಕನ್ನಡ) stylized 3D CGI survival & physics simulation Shorts across 4 scenes with Bharadwaj voiceover & Noto Sans Kannada subtitles.',
    specs: '45s · 4 Scenes · 1080p',
    credits: '50 Cr',
    color: '#10b981',
    poster: '/template-kannada-survival-science.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3'
  },
  {
    id: 'kannada-epic-mythology',
    presetKey: 'bermuda',
    category: 'mysteries',
    emoji: '🔱',
    title: 'Kannada Epic Mythology & Puranas [3D]',
    desc: '45-second pure Kannada (ಕನ್ನಡ) epic 3D mythological CGI Shorts across 4 scenes (8 cohesive shots) covering Mahabharata, Ramayana & Puranas with Bharadwaj narration & Noto Sans Kannada subtitles.',
    specs: '45s · 4 Scenes · 1080p',
    credits: '50 Cr',
    color: '#f59e0b',
    poster: '/template-kannada-epic-mythology.jpg',
    audioSample: '/landing/voice-hindi-bermuda.mp3'
  }
];

const VISION_GALLERY = [
  {
    id: 'nano-ultra',
    model: 'Bang Vision Cinema Ultra',
    mode: 'T2I · 4K Resolution',
    src: '/landing/vision-nano-ultra.webp',
    caption: 'High-contrast viral vault composition generated directly from prompt.'
  },
  {
    id: 'gpt-image-2',
    model: 'Bang Vision Bilingual Pro',
    mode: 'T2I · Bilingual Devanagari',
    src: '/landing/vision-gpt2-t2i.webp',
    caption: 'Crisp bilingual Hindi typography integrated seamlessly into moody scenes.'
  },
  {
    id: 'wan-27-pro',
    model: 'Bang Vision Documentary 4K',
    mode: 'T2I · Documentary Diagram',
    src: '/landing/vision-wan-pro.webp',
    caption: 'Precision investigative map overlays + studio host lighting.'
  },
  {
    id: 'gpt-flare',
    model: 'Bang Vision Flare Ultra',
    mode: 'T2I · Action & Mystery',
    src: '/landing/vision-gptflare-ultra.webp',
    caption: 'Dramatic flashlight rays & volumetric dungeon atmosphere at 4K.'
  }
];

export default function Showcase({ onSelectPreset }) {
  const { isMobile } = useBreakpoint();
  const theme = useThemeMode();
  const isLight = theme === 'light';

  const [filter, setFilter] = useState('all');
  const [playingId, setPlayingId] = useState(null);
  const [hoveredCardId, setHoveredCardId] = useState(null);
  const [modalTemplate, setModalTemplate] = useState(null);
  const [sliderPos, setSliderPos] = useState(52);
  const [selectedVisionId, setSelectedVisionId] = useState(VISION_GALLERY[0].id);

  const audioRef = useRef(null);

  const visibleCards = filter === 'all'
    ? FLAGSHIP_TEMPLATES
    : FLAGSHIP_TEMPLATES.filter((c) => c.category === filter);

  const activeVision = VISION_GALLERY.find((v) => v.id === selectedVisionId) || VISION_GALLERY[0];

  const stopVoice = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {}
    }
    audioEngine.stopVoice?.();
    setPlayingId(null);
  };

  useEffect(() => {
    return () => stopVoice();
  }, []);

  const handleToggleVoice = (card) => {
    if (playingId === card.id) {
      stopVoice();
      return;
    }
    stopVoice();
    if (card.audioSample) {
      const el = new Audio(card.audioSample);
      el.onended = () => setPlayingId(null);
      el.onerror = () => setPlayingId(null);
      audioRef.current = el;
      setPlayingId(card.id);
      el.play().catch(() => setPlayingId(null));
    } else {
      const preset = PRESETS[card.presetKey] || PRESETS.bermuda;
      const sampleText = preset?.scenes?.[0]?.voiceoverText || card.desc;
      setPlayingId(card.id);
      audioEngine.playVoice('adam', sampleText);
      setTimeout(() => setPlayingId(null), 3500);
    }
  };

  return (
    <section id="showcase" className="landing-section">
      <div className="container" style={{ maxWidth: '1200px' }}>
        {/* Part 1 Header: All 11 Flagship Templates */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '32px' }}>
          <div>
            <div className="landing-eyebrow">[04] // ALL 11 FLAGSHIP TEMPLATES</div>
            <h2 className="font-display" style={{ fontSize: 'clamp(28px, 4.5vw, 42px)', fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 8px', color: 'var(--text-primary)' }}>
              Built-In Viral Formats Ready to Launch
            </h2>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', margin: 0 }}>
              Every template combines automated scripting, consistent style prompts, voice synthesis, and YouTube upload.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All Formats (11)' },
              { id: 'mysteries', label: 'Mysteries & Sacred' },
              { id: 'survival', label: 'Survival & 3D' },
              { id: 'stories', label: 'Stories & Drama' },
              { id: 'horror', label: 'Horror' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setFilter(tab.id); }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '99px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: filter === tab.id ? 'var(--text-primary)' : 'var(--bg-card)',
                  color: filter === tab.id ? 'var(--bg-app)' : 'var(--text-secondary)',
                  border: `1px solid ${filter === tab.id ? 'var(--text-primary)' : 'var(--border-subtle)'}`
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 9 Template Spatial Spotlight Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(310px, 1fr))',
          gap: '18px',
          marginBottom: isMobile ? '52px' : '76px'
        }}>
          {visibleCards.map((card) => {
            const isPlaying = playingId === card.id;
            return (
              <SpotlightCard
                key={card.id}
                tilt={!isMobile}
                style={{
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '14px'
                }}
              >
                <div style={{ position: 'relative', zIndex: 1 }}>
                  {/* 16:10 Framed Poster / Hover MP4 Preview Header (zero offscreen video decode waste) */}
                  <div
                    onMouseEnter={() => card.videoLoop && setHoveredCardId(card.id)}
                    onMouseLeave={() => setHoveredCardId(null)}
                    style={{
                    position: 'relative',
                    height: '180px',
                    borderRadius: '14px',
                    overflow: 'hidden',
                    marginBottom: '14px',
                    border: '1px solid var(--border-subtle)',
                    background: '#090a0d'
                  }}>
                    {card.videoLoop && hoveredCardId === card.id ? (
                      <video
                        src={card.videoLoop}
                        poster={card.poster}
                        autoPlay
                        muted
                        loop
                        playsInline
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    ) : (
                      <img
                        src={card.poster}
                        alt={card.title}
                        loading="lazy"
                        decoding="async"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    )}
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(180deg, rgba(9,10,13,0.12) 0%, rgba(9,10,13,0.82) 100%)',
                      pointerEvents: 'none'
                    }} />
                    <div style={{
                      position: 'absolute',
                      top: '10px',
                      left: '10px',
                      right: '10px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        fontFamily: "'JetBrains Mono', monospace",
                        padding: '3px 8px',
                        borderRadius: '99px',
                        background: 'rgba(9,10,13,0.78)',
                        color: '#f8fafc',
                        border: '1px solid rgba(255,255,255,0.16)'
                      }}>
                        {card.emoji} {card.specs}
                      </span>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        fontFamily: "'JetBrains Mono', monospace",
                        padding: '3px 8px',
                        borderRadius: '99px',
                        background: card.color,
                        color: '#fff'
                      }}>
                        {card.credits}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => { audioEngine.playSfx('click'); setModalTemplate(card); }}
                      style={{
                        position: 'absolute',
                        bottom: '10px',
                        right: '10px',
                        padding: '5px 10px',
                        borderRadius: '99px',
                        background: 'rgba(255, 255, 255, 0.92)',
                        color: '#090a0d',
                        border: 'none',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <Play size={11} fill="#090a0d" /> Watch Demo
                    </button>
                  </div>

                  <h3 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                    {card.title}
                  </h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
                    {card.desc}
                  </p>
                </div>

                <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => handleToggleVoice(card)}
                    className="btn-outline"
                    style={{ padding: '7px 11px', fontSize: '11.5px', borderColor: isPlaying ? '#ff4f00' : undefined }}
                  >
                    {isPlaying ? <VolumeX size={13} color="#ff6d2b" /> : <Volume2 size={13} />}
                    <span>{isPlaying ? 'Stop' : 'Sample Audio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPreset?.(card.id)}
                    className="landing-btn-primary"
                    style={{ padding: '8px 14px', fontSize: '12.5px', borderRadius: '10px' }}
                  >
                    <span>Launch</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
        </div>

        {/* Part 2: 4K Vision AI Studio — Draggable Face-Lock + Multi-Model Switcher */}
        <div style={{
          paddingTop: isMobile ? '36px' : '52px',
          borderTop: '1px solid var(--border-subtle)'
        }}>
          <div style={{ maxWidth: '680px', marginBottom: '28px' }}>
            <div className="landing-eyebrow">[05] // 4K VISION STUDIO · T2I &amp; I2I FACE LOCK</div>
            <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 900, letterSpacing: '-0.025em', margin: '0 0 8px', color: 'var(--text-primary)' }}>
              Consistent Character Identity Across Every Thumbnail &amp; Scene
            </h2>
            <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
              Upload one creator reference portrait and lock facial consistency across dramatic 16:9 YouTube covers,
              or synthesize bilingual 4K artwork across flagship T2I &amp; I2I vision engines.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
            gap: '20px',
            alignItems: 'stretch'
          }}>
            {/* Left: Draggable Before/After Face-Lock Comparison */}
            <SpotlightCard style={{ padding: isMobile ? '16px' : '22px' }}>
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    <Layers size={15} color="#ff4f00" />
                    <span>Reference Portrait ↔ 4K I2I Thumbnail</span>
                  </span>
                  <span className="landing-code-badge">DRAG COMPARE</span>
                </div>

                <div style={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '16 / 9',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-subtle)',
                  background: '#090a0d',
                  userSelect: 'none'
                }}>
                  {/* After Image (Full 16:9 I2I Thumbnail) */}
                  <img
                    src="/landing/vision-seedream-i2i.webp"
                    alt="4K Bang Vision Face-Lock Thumbnail Output"
                    loading="lazy"
                    decoding="async"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  {/* Before Image (Reference Portrait clipped to sliderPos%) */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                      background: isLight ? '#ede7df' : '#11141c'
                    }}
                  >
                    <img
                      src="/landing/vision-creator-ref.webp"
                      alt="Original Creator Reference Photo"
                      loading="lazy"
                      decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  {/* Divider Handle Line */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${sliderPos}%`,
                      width: '2px',
                      background: '#ff4f00',
                      boxShadow: '0 0 12px rgba(255,79,0,0.8)',
                      transform: 'translateX(-1px)',
                      pointerEvents: 'none'
                    }}
                  />
                  <div style={{ position: 'absolute', top: '10px', left: '10px', padding: '3px 8px', borderRadius: '99px', background: 'rgba(9,10,13,0.78)', color: '#fff', fontSize: '10px', fontWeight: 700 }}>
                    INPUT PORTRAIT
                  </div>
                  <div style={{ position: 'absolute', top: '10px', right: '10px', padding: '3px 8px', borderRadius: '99px', background: 'rgba(255,79,0,0.9)', color: '#fff', fontSize: '10px', fontWeight: 700 }}>
                    4K I2I OUTPUT
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <SlidersHorizontal size={14} color="#ff6d2b" />
                  <input
                    type="range"
                    min={8}
                    max={92}
                    value={sliderPos}
                    className="landing-range"
                    aria-label="Compare reference photo and 4K AI thumbnail output"
                    onChange={(e) => setSliderPos(Number(e.target.value))}
                    style={{ flex: 1, accentColor: '#ff4f00', cursor: 'pointer' }}
                  />
                  <span style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-muted)' }}>
                    {sliderPos}%
                  </span>
                </div>
              </div>
            </SpotlightCard>

            {/* Right: 4K Model Output Switcher */}
            <SpotlightCard style={{ padding: isMobile ? '16px' : '22px' }}>
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    <ImageIcon size={15} color="var(--accent-cyan)" />
                    <span>Multi-Model Vision Arena ({activeVision.mode})</span>
                  </span>
                  <span className="landing-code-badge" style={{ color: '#10b981' }}>1-CLICK YT ATTACH</span>
                </div>

                <div style={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '16 / 9',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  border: '1px solid var(--border-subtle)',
                  background: '#090a0d'
                }}>
                  <img
                    key={activeVision.id}
                    src={activeVision.src}
                    alt={activeVision.model}
                    loading="lazy"
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  <div style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    padding: '10px 14px',
                    background: 'linear-gradient(180deg, transparent 0%, rgba(9,10,13,0.9) 100%)',
                    color: '#f8fafc',
                    fontSize: '12px',
                    fontWeight: 600
                  }}>
                    <Sparkles size={12} color="#ff6d2b" style={{ marginRight: '6px', verticalAlign: 'middle' }} />
                    {activeVision.caption}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {VISION_GALLERY.map((vg) => {
                    const active = vg.id === selectedVisionId;
                    return (
                      <button
                        key={vg.id}
                        type="button"
                        onClick={() => { audioEngine.playSfx('click'); setSelectedVisionId(vg.id); }}
                        style={{
                          padding: '6px 11px',
                          borderRadius: '99px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          background: active ? '#ff4f00' : 'var(--bg-input)',
                          color: active ? '#fff' : 'var(--text-secondary)',
                          border: `1px solid ${active ? '#ff4f00' : 'var(--border-subtle)'}`
                        }}
                      >
                        {vg.model}
                      </button>
                    );
                  })}
                </div>
              </div>
            </SpotlightCard>
          </div>
        </div>
      </div>

      {/* Inline Shorts Theater Modal (Keeps Visitor on Bang AI!) */}
      {modalTemplate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${modalTemplate.title} preview`}
          onClick={() => setModalTemplate(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999,
            background: 'rgba(9, 10, 13, 0.84)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '410px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              borderRadius: '22px',
              padding: '16px',
              boxShadow: '0 32px 72px rgba(0,0,0,0.75)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {modalTemplate.emoji} {modalTemplate.title}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  {modalTemplate.specs} · {modalTemplate.credits}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close video modal"
                onClick={() => setModalTemplate(null)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '99px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ width: '100%', aspectRatio: '9 / 16', borderRadius: '16px', overflow: 'hidden', background: '#000', marginBottom: '12px' }}>
              {modalTemplate.videoLoop ? (
                <video
                  src={modalTemplate.videoLoop}
                  poster={modalTemplate.poster}
                  controls
                  autoPlay
                  loop
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              ) : (
                <iframe
                  title={modalTemplate.title}
                  src={`https://www.youtube-nocookie.com/embed/${modalTemplate.youtubeId}?autoplay=1&rel=0`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
                />
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <a
                href={modalTemplate.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline"
                style={{ flex: 1, justifyContent: 'center', fontSize: '12px', padding: '9px 12px' }}
              >
                <span>Open on YouTube</span>
                <ExternalLink size={12} />
              </a>
              <button
                type="button"
                onClick={() => {
                  const id = modalTemplate.id;
                  setModalTemplate(null);
                  onSelectPreset?.(id);
                }}
                className="btn-glow"
                style={{ flex: 1, justifyContent: 'center', fontSize: '12px', padding: '9px 12px' }}
              >
                <span>Run Template</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
