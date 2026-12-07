import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight, Monitor, Smartphone, Square,
  Volume2, VolumeX, Sparkles, Layers, Film, ShieldCheck, Check, Play
} from 'lucide-react';
import { PRESETS } from '../../data/presets';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { usePrefersReducedMotion, useThemeMode, SpotlightCard } from './useLandingMotion';

gsap.registerPlugin(ScrollTrigger);

const Hero3DCanvas = lazy(() => import('./Hero3DCanvas'));

const PRESET_MEDIA = {
  bermuda: {
    icon: '🛸',
    label: 'World Mysteries',
    videoSrc: '/landing/clip-bermuda.mp4',
    posterSrc: '/template-world-mysteries.jpg',
    audioSrc: '/landing/voice-hindi-bermuda.mp3',
    caption: 'Real 75s Hindi Mystery Render'
  },
  tatasteve: {
    icon: '⏳',
    label: 'Last 24 Hours',
    videoSrc: '/landing/clip-ocean.mp4',
    posterSrc: '/template-last-24-hours.jpg',
    audioSrc: '/landing/voice-hindi-bermuda.mp3',
    caption: 'Documentary Storyboard Render'
  },
  dragons: {
    icon: '🐉',
    label: 'Mythological CGI',
    videoSrc: '/landing/clip-agi.mp4',
    posterSrc: '/template-time-travel.jpg',
    audioSrc: '/landing/voice-english-agi.mp3',
    caption: 'CGI & Sci-Fi Render Output'
  },
  fruits: {
    icon: '🍍',
    label: 'Stylized 3D',
    videoSrc: '/landing/clip-agi.mp4',
    posterSrc: '/template-ghar-ki-kahani.jpg',
    audioSrc: '/landing/voice-english-agi.mp3',
    caption: 'Expressive Character Pipeline'
  }
};

export default function Hero({ onStartCreation, onOpenDemoPreset }) {
  const { isMobile } = useBreakpoint();
  const theme = useThemeMode();
  const isLight = theme === 'light';
  const reducedMotion = usePrefersReducedMotion();

  const sectionRef = useRef(null);
  const scrollProgressRef = useRef(0);
  const audioSampleRef = useRef(null);

  const [activePreset, setActivePreset] = useState('bermuda');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [heroPrompt, setHeroPrompt] = useState(PRESETS.bermuda?.rawUserInput || '');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);

  const currentPreset = PRESETS[activePreset] || PRESETS.bermuda;
  const scenes = currentPreset?.scenes || [];
  const currentScene = scenes[activeSceneIdx] || scenes[0];
  const mediaMeta = PRESET_MEDIA[activePreset] || PRESET_MEDIA.bermuda;

  useEffect(() => {
    if (!scenes.length) return;
    const timer = setInterval(() => {
      setActiveSceneIdx((prev) => (prev + 1) % scenes.length);
    }, 4600);
    return () => clearInterval(timer);
  }, [activePreset, scenes.length]);

  useEffect(() => {
    if (reducedMotion || !sectionRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 18,
        opacity: 0.01,
        duration: 0.72,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      });

      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top top',
        end: 'bottom top',
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
        }
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const stopAnyVoice = () => {
    if (audioSampleRef.current) {
      try {
        audioSampleRef.current.pause();
        audioSampleRef.current.currentTime = 0;
      } catch {}
    }
    audioEngine.stopVoice?.();
    setIsPlayingAudio(false);
  };

  useEffect(() => {
    return () => stopAnyVoice();
  }, []);

  const handlePresetSelect = (id) => {
    audioEngine.playSfx('click');
    stopAnyVoice();
    setActivePreset(id);
    setHeroPrompt(PRESETS[id]?.rawUserInput || '');
    setActiveSceneIdx(0);
  };

  const handleToggleVoice = () => {
    if (isPlayingAudio) {
      stopAnyVoice();
      return;
    }

    const spokenText = currentScene?.voiceoverText || currentPreset?.rawUserInput;
    if (mediaMeta.audioSrc && typeof Audio !== 'undefined') {
      stopAnyVoice();
      const el = new Audio(mediaMeta.audioSrc);
      audioSampleRef.current = el;
      el.onended = () => setIsPlayingAudio(false);
      el.onerror = () => {
        if (spokenText) {
          audioEngine.playVoice(currentPreset.voiceId || 'adam', spokenText);
        }
        setIsPlayingAudio(false);
      };
      setIsPlayingAudio(true);
      el.play().catch(() => {
        if (spokenText) {
          audioEngine.playVoice(currentPreset.voiceId || 'adam', spokenText);
        }
        setTimeout(() => setIsPlayingAudio(false), 3200);
      });
    } else if (spokenText) {
      setIsPlayingAudio(true);
      audioEngine.playVoice(currentPreset.voiceId || 'adam', spokenText);
      setTimeout(() => setIsPlayingAudio(false), 3500);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    audioEngine.playSfx('boom');
    onStartCreation(heroPrompt.trim() || currentPreset?.rawUserInput || 'World mysteries 5-scene cinematic video');
  };

  const stageMaskBg = isLight
    ? 'radial-gradient(ellipse 52% 48% at 50% 24%, rgba(255, 254, 251, 0.74) 0%, rgba(255, 254, 251, 0.35) 55%, rgba(255, 254, 251, 0) 100%)'
    : 'radial-gradient(ellipse 52% 48% at 50% 24%, rgba(9, 10, 13, 0.68) 0%, rgba(9, 10, 13, 0.30) 55%, rgba(9, 10, 13, 0) 100%)';

  return (
    <section
      id="hero"
      ref={sectionRef}
      style={{
        position: 'relative',
        paddingTop: isMobile ? '34px' : '58px',
        paddingBottom: isMobile ? '48px' : '84px',
        borderBottom: '1px solid var(--border-subtle)',
        overflow: 'hidden'
      }}
    >
      {/* Real-time 3D WebGL Neural Lens + Orbiting 9:16 Video Shards */}
      <Suspense fallback={null}>
        <Hero3DCanvas
          isLight={isLight}
          scrollProgressRef={scrollProgressRef}
          isMobile={isMobile}
        />
      </Suspense>

      {/* High-contrast optical readability vignette above 3D scene */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: stageMaskBg,
          pointerEvents: 'none',
          zIndex: 2
        }}
      />

      <div className="container" style={{ position: 'relative', zIndex: 3, maxWidth: '1200px' }}>
        {/* Precision Telemetry Header Bar (Awwwards Architectural Mood) */}
        <div
          className="hero-stagger"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '11px',
            color: 'var(--text-muted)',
            marginBottom: '26px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border-subtle)'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 10px #10b981' }} />
            <span>[01] AUTONOMOUS AI VIDEO ENGINE · 90 WELCOME CREDITS</span>
          </span>
          <span>7 TEMPLATES · 23,800+ VOICES (0.50X–4.00X) · OAUTH 2.1 MCP</span>
        </div>

        {/* Center Editorial Display Headline & Command Input */}
        <div style={{ textAlign: 'center', maxWidth: '880px', margin: '0 auto 42px' }}>
          <h1
            className="font-display hero-stagger"
            style={{
              fontSize: 'clamp(36px, 6.2vw, 68px)',
              fontWeight: 900,
              lineHeight: 1.01,
              letterSpacing: '-0.038em',
              color: 'var(--text-primary)',
              margin: '0 0 18px'
            }}
          >
            From One Prompt to
            <br />
            <span className="grad-text">Published Viral Shorts.</span>
          </h1>

          <p
            className="hero-stagger"
            style={{
              fontSize: isMobile ? '15px' : '17.5px',
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
              maxWidth: '660px',
              margin: '0 auto 28px'
            }}
          >
            7 autonomous 5-scene AI templates, Stock Studio BYOK, 4K Vision I2I thumbnails,
            Zvid word-spaced subtitles, and 24-hour YouTube &amp; Sheets autopilot in one workspace.
          </p>

          {/* Elevated Glass Command Input */}
          <form
            onSubmit={handleSubmit}
            className="hero-stagger"
            style={{
              background: isLight ? 'rgba(255, 254, 251, 0.92)' : 'rgba(18, 21, 28, 0.86)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              border: '1px solid var(--border-medium)',
              borderRadius: '18px',
              padding: isMobile ? '10px' : '10px 10px 10px 18px',
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              alignItems: isMobile ? 'stretch' : 'center',
              gap: '10px',
              boxShadow: '0 24px 64px -24px rgba(255, 79, 0, 0.32), var(--shadow-card)',
              marginBottom: '16px'
            }}
          >
            <Sparkles size={17} color="#ff4f00" style={{ flexShrink: 0, display: isMobile ? 'none' : 'block' }} />
            <input
              type="text"
              value={heroPrompt}
              onChange={(e) => setHeroPrompt(e.target.value)}
              placeholder="Enter any topic — e.g. Bermuda Triangle Flight 19 mystery in Hinglish..."
              aria-label="Video topic prompt"
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                color: 'var(--text-primary)',
                fontSize: '14.5px',
                fontWeight: 500,
                outline: 'none',
                padding: isMobile ? '8px' : '6px 0'
              }}
            />
            <button
              type="submit"
              className="landing-btn-primary"
              style={{
                padding: '13px 24px',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: 700,
                whiteSpace: 'nowrap'
              }}
            >
              <span>Create Free Video</span>
              <ArrowRight size={16} />
            </button>
          </form>

          {/* Format + Preset Quick Pills */}
          <div className="hero-stagger" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            {Object.entries(PRESET_MEDIA).map(([id, meta]) => (
              <button
                key={id}
                type="button"
                onClick={() => handlePresetSelect(id)}
                style={{
                  padding: '7px 13px',
                  borderRadius: '99px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: activePreset === id ? 'var(--text-primary)' : 'var(--bg-card)',
                  color: activePreset === id ? 'var(--bg-app)' : 'var(--text-secondary)',
                  border: `1px solid ${activePreset === id ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.18s ease'
                }}
              >
                <span>{meta.icon}</span>
                <span>{meta.label}</span>
              </button>
            ))}

            <span aria-hidden="true" style={{ color: 'var(--border-medium)', margin: '0 2px' }}>|</span>

            {[
              { id: '9:16', icon: Smartphone },
              { id: '16:9', icon: Monitor },
              { id: '1:1', icon: Square }
            ].map((fmt) => {
              const Icon = fmt.icon;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setAspectRatio(fmt.id); }}
                  style={{
                    padding: '7px 11px',
                    borderRadius: '99px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: aspectRatio === fmt.id ? 'rgba(255,79,0,0.14)' : 'var(--bg-card)',
                    color: aspectRatio === fmt.id ? '#ff6d2b' : 'var(--text-secondary)',
                    border: `1px solid ${aspectRatio === fmt.id ? 'rgba(255,79,0,0.45)' : 'var(--border-subtle)'}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Icon size={12} />
                  <span>{fmt.id}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Spatial 3D Spotlight Glass Director + Real Rendered Preview */}
        <SpotlightCard
          className="hero-stagger"
          tilt={!isMobile}
          style={{
            background: isLight ? 'rgba(248, 244, 240, 0.88)' : 'rgba(18, 21, 28, 0.86)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            padding: isMobile ? '16px' : '26px',
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.35fr 0.65fr',
            gap: '24px',
            alignItems: 'center'
          }}
        >
          {/* Left: Interactive 5-Scene Director Inspector */}
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="landing-code-badge" style={{ color: '#ff6d2b', borderColor: 'rgba(255,79,0,0.38)' }}>
                  ACT {currentScene?.sceneNumber ?? activeSceneIdx + 1} / {scenes.length || 5}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {currentPreset?.name || currentPreset?.title}
                </span>
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  · {currentScene?.cameraMotion || 'Cinema Dolly'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className="btn-outline"
                  style={{ padding: '6px 12px', fontSize: '12px', borderColor: isPlayingAudio ? '#ff4f00' : undefined }}
                >
                  {isPlayingAudio ? <VolumeX size={13} color="#ff6d2b" /> : <Volume2 size={13} color="#ff6d2b" />}
                  <span>{isPlayingAudio ? 'Stop Sample' : 'Hear Real Voice'}</span>
                </button>
                {typeof onOpenDemoPreset === 'function' && (
                  <button
                    type="button"
                    onClick={() => onOpenDemoPreset(activePreset)}
                    className="btn-outline"
                    style={{ padding: '6px 12px', fontSize: '12px' }}
                  >
                    <Play size={12} />
                    <span>Open in Studio</span>
                  </button>
                )}
              </div>
            </div>

            <div style={{ padding: '14px 16px', borderRadius: '13px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#ff6d2b', letterSpacing: '0.06em', marginBottom: '5px' }}>
                VOICEOVER SCRIPT ({currentPreset?.language || 'Hinglish'})
              </div>
              <div style={{ fontSize: '14px', lineHeight: 1.58, color: 'var(--text-primary)', fontWeight: 600 }}>
                “{currentScene?.voiceoverText || currentPreset?.viralHook || currentPreset?.rawUserInput}”
              </div>
            </div>

            <div style={{ padding: '14px 16px', borderRadius: '13px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--accent-cyan)', letterSpacing: '0.06em', marginBottom: '5px' }}>
                VISUAL DIRECTOR PROMPT ({aspectRatio})
              </div>
              <div style={{ fontSize: '12px', lineHeight: 1.55, color: 'var(--text-secondary)', fontFamily: "'JetBrains Mono', monospace" }}>
                {currentScene?.videoPrompt || 'Photorealistic 5-scene vertical film synthesis with synchronized voiceover & Zvid captions.'}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {scenes.map((sc, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveSceneIdx(i)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: activeSceneIdx === i ? '#c93800' : 'var(--bg-input)',
                      color: activeSceneIdx === i ? '#fff' : 'var(--text-secondary)',
                      border: `1px solid ${activeSceneIdx === i ? '#c93800' : 'var(--border-subtle)'}`
                    }}
                  >
                    Act {i + 1}
                  </button>
                ))}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ShieldCheck size={13} color="#10b981" /> Auto-Refund Guard
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={13} color="#10b981" /> {currentPreset?.criticScore || 96}/100 Critic
                </span>
              </div>
            </div>
          </div>

          {/* Right: Real Rendered 9:16 Vertical Preview Frame */}
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div
              style={{
                width: isMobile ? '196px' : '212px',
                aspectRatio: '9 / 16',
                borderRadius: '24px',
                padding: '6px',
                background: isLight
                  ? 'linear-gradient(145deg, #29221d, #55483d)'
                  : 'linear-gradient(145deg, #2d3446, #11141c)',
                boxShadow: '0 26px 52px -16px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,79,0,0.28)',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <video
                key={mediaMeta.videoSrc}
                src={mediaMeta.videoSrc}
                poster={mediaMeta.posterSrc}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  borderRadius: '18px',
                  display: 'block',
                  background: '#090a0d'
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '14px',
                  left: '14px',
                  right: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  pointerEvents: 'none'
                }}
              >
                <span style={{
                  fontSize: '9.5px',
                  fontWeight: 800,
                  fontFamily: "'JetBrains Mono', monospace",
                  padding: '3px 7px',
                  borderRadius: '99px',
                  background: 'rgba(9,10,13,0.78)',
                  color: '#f8fafc',
                  border: '1px solid rgba(255,255,255,0.18)'
                }}>
                  REAL OUTPUT
                </span>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  fontFamily: "'JetBrains Mono', monospace",
                  padding: '3px 7px',
                  borderRadius: '99px',
                  background: '#b83200',
                  color: '#fff'
                }}>
                  1080×1920
                </span>
              </div>
              <div
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  left: '14px',
                  right: '14px',
                  padding: '6px 9px',
                  borderRadius: '10px',
                  background: 'rgba(9,10,13,0.75)',
                  backdropFilter: 'blur(8px)',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  color: '#f8fafc',
                  textAlign: 'center',
                  pointerEvents: 'none'
                }}
              >
                {mediaMeta.caption}
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
