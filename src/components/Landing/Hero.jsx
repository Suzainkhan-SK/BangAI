import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight, ArrowDown, Monitor, Smartphone, Square,
  Volume2, VolumeX, Sparkles, Play, ChevronDown, ChevronUp, ShieldCheck
} from 'lucide-react';
import { PRESETS } from '../../data/presets';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { usePrefersReducedMotion, useThemeMode } from './useLandingMotion';

gsap.registerPlugin(ScrollTrigger);

const Hero3DCanvas = lazy(() => import('./Hero3DCanvas'));

const HERO_PRESETS = [
  {
    id: 'bermuda',
    label: 'World Mysteries',
    audioSrc: '/landing/voice-hindi-bermuda.mp3',
    videoSrc: '/landing/clip-bermuda.mp4',
    posterSrc: '/template-world-mysteries.jpg'
  },
  {
    id: 'tatasteve',
    label: 'Last 24 Hours',
    audioSrc: '/landing/voice-hindi-bermuda.mp3',
    videoSrc: '/landing/clip-ocean.mp4',
    posterSrc: '/template-last-24-hours.jpg'
  },
  {
    id: 'dragons',
    label: 'Mythological CGI',
    audioSrc: '/landing/voice-english-agi.mp3',
    videoSrc: '/landing/clip-agi.mp4',
    posterSrc: '/template-time-travel.jpg'
  },
  {
    id: 'fruits',
    label: 'Stylized 3D',
    audioSrc: '/landing/voice-english-agi.mp3',
    videoSrc: null,
    posterSrc: '/template-ghar-ki-kahani.jpg'
  }
];

export default function Hero({ onStartCreation, onOpenDemoPreset }) {
  const { isMobile } = useBreakpoint();
  const theme = useThemeMode();
  const isLight = theme === 'light';
  const reducedMotion = usePrefersReducedMotion();

  const sectionRef = useRef(null);
  const scrollProgressRef = useRef(0);
  const audioSampleRef = useRef(null);

  const [activePresetIdx, setActivePresetIdx] = useState(0);
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [heroPrompt, setHeroPrompt] = useState(PRESETS.bermuda?.rawUserInput || '');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [scriptDrawerOpen, setScriptDrawerOpen] = useState(false);

  const activePresetMeta = HERO_PRESETS[activePresetIdx] || HERO_PRESETS[0];
  const currentPreset = PRESETS[activePresetMeta.id] || PRESETS.bermuda;
  const scenes = currentPreset?.scenes || [];
  const leadScene = scenes[0];

  useEffect(() => {
    if (reducedMotion || !sectionRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.hero-anim-in', {
        y: 16,
        opacity: 0.01,
        duration: 0.72,
        stagger: 0.07,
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

  const handleSelectIdx = (idx) => {
    const safeIdx = ((idx % HERO_PRESETS.length) + HERO_PRESETS.length) % HERO_PRESETS.length;
    audioEngine.playSfx('click');
    stopAnyVoice();
    setActivePresetIdx(safeIdx);
    const key = HERO_PRESETS[safeIdx].id;
    setHeroPrompt(PRESETS[key]?.rawUserInput || '');
  };

  const handleToggleVoice = () => {
    if (isPlayingAudio) {
      stopAnyVoice();
      return;
    }
    const spokenText = leadScene?.voiceoverText || currentPreset?.rawUserInput;
    if (activePresetMeta.audioSrc && typeof Audio !== 'undefined') {
      stopAnyVoice();
      const el = new Audio(activePresetMeta.audioSrc);
      audioSampleRef.current = el;
      el.onended = () => setIsPlayingAudio(false);
      el.onerror = () => setIsPlayingAudio(false);
      setIsPlayingAudio(true);
      el.play().catch(() => {
        if (spokenText) audioEngine.playVoice(currentPreset.voiceId || 'adam', spokenText);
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

  return (
    <section
      id="hero"
      ref={sectionRef}
      style={{
        position: 'relative',
        minHeight: isMobile ? 'auto' : 'calc(100dvh - var(--nav-h, 58px))',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingTop: isMobile ? '28px' : '38px',
        paddingBottom: isMobile ? '36px' : '28px',
        borderBottom: '1px solid var(--border-subtle)',
        background: isLight
          ? 'radial-gradient(ellipse 75% 65% at 72% 48%, rgba(255, 79, 0, 0.065) 0%, #fffefb 68%)'
          : 'radial-gradient(ellipse 75% 65% at 72% 48%, rgba(255, 79, 0, 0.10) 0%, #090a0d 68%)',
        overflow: 'hidden'
      }}
    >
      <div
        className="container"
        style={{
          position: 'relative',
          zIndex: 2,
          maxWidth: '1240px',
          width: '100%',
          margin: 'auto'
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.04fr 0.96fr',
            gap: isMobile ? '30px' : '36px',
            alignItems: 'center'
          }}
        >
          {/* LEFT: Clean Uncluttered Editorial Command Center (Zero Overlapping Shapes) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
            <div className="hero-anim-in" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '5px 12px',
                  borderRadius: '99px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--text-primary)'
                }}
              >
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981' }} />
                <span>90 WELCOME CREDITS FREE</span>
              </span>
              <span
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--text-secondary)'
                }}
              >
                11 TEMPLATES · 23,858 VOICES · OAUTH 2.1 MCP
              </span>
            </div>

            <h1
              className="font-display hero-anim-in"
              style={{
                fontSize: isMobile ? 'clamp(34px, 9vw, 44px)' : 'clamp(42px, 4.4vw, 62px)',
                fontWeight: 900,
                lineHeight: 1.03,
                letterSpacing: '-0.038em',
                color: 'var(--text-primary)',
                margin: 0
              }}
            >
              From One Prompt to
              <br />
              <span style={{ color: '#ff4f00' }}>Published Viral Shorts.</span>
            </h1>

            <p
              className="hero-anim-in"
              style={{
                fontSize: isMobile ? '15px' : '16.5px',
                color: 'var(--text-secondary)',
                lineHeight: 1.62,
                maxWidth: '540px',
                margin: 0
              }}
            >
              Autonomous 5-scene AI storytelling, pitch-locked Studio voices (0.50x–4.00x),
              Bang AI word-spaced subtitles, 4K thumbnails, and 24-hour YouTube &amp; Google Sheets publishing.
            </p>

            {/* Primary Prompt Input Bar */}
            <form
              onSubmit={handleSubmit}
              className="hero-anim-in"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-medium)',
                borderRadius: '16px',
                padding: isMobile ? '10px' : '8px 8px 8px 16px',
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                alignItems: isMobile ? 'stretch' : 'center',
                gap: '10px',
                boxShadow: isLight
                  ? '0 18px 42px -20px rgba(32, 21, 21, 0.14)'
                  : '0 22px 54px -22px rgba(0, 0, 0, 0.75)'
              }}
            >
              <Sparkles size={17} color="#ff4f00" style={{ flexShrink: 0, display: isMobile ? 'none' : 'block' }} />
              <input
                type="text"
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                placeholder="Describe a mystery, historical event, or Short topic..."
                aria-label="Video topic prompt"
                style={{
                  flex: 1,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  fontSize: '14.5px',
                  fontWeight: 500,
                  outline: 'none',
                  padding: isMobile ? '8px' : '4px 0',
                  minWidth: 0
                }}
              />
              <button
                type="submit"
                className="landing-btn-primary"
                style={{
                  padding: '12px 20px',
                  borderRadius: '11px',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  whiteSpace: 'nowrap'
                }}
              >
                <span>Create Free Video</span>
                <ArrowRight size={15} />
              </button>
            </form>

            {/* Quick Template + Aspect Ratio Bar (Rotates the 3D Stage Live!) */}
            <div className="hero-anim-in" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                {HERO_PRESETS.map((p, idx) => {
                  const active = activePresetIdx === idx;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectIdx(idx)}
                      style={{
                        padding: '6px 11px',
                        borderRadius: '99px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: active ? 'var(--text-primary)' : 'var(--bg-card)',
                        color: active ? 'var(--bg-app)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--text-primary)' : 'var(--border-subtle)'}`,
                        transition: 'all 0.18s ease'
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                {[
                  { id: '9:16', icon: Smartphone },
                  { id: '16:9', icon: Monitor },
                  { id: '1:1', icon: Square }
                ].map((fmt) => {
                  const Icon = fmt.icon;
                  const active = aspectRatio === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => { audioEngine.playSfx('click'); setAspectRatio(fmt.id); }}
                      style={{
                        padding: '6px 9px',
                        borderRadius: '99px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: active ? 'rgba(255,79,0,0.12)' : 'transparent',
                        color: active ? '#ff4f00' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'rgba(255,79,0,0.45)' : 'var(--border-subtle)'}`,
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

            {/* Compact Live Voice + Storyboard Strip (Collapsible so Hero Stays Razor Clean) */}
            <div
              className="hero-anim-in"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <span className="landing-code-badge" style={{ color: '#ff4f00', borderColor: 'rgba(255,79,0,0.38)' }}>
                    SCENE {leadScene?.sceneNumber || 1}/{scenes.length || 5}
                  </span>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {currentPreset?.name || currentPreset?.title}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    className="btn-outline"
                    style={{ padding: '5px 10px', fontSize: '12px', borderColor: isPlayingAudio ? '#ff4f00' : undefined }}
                  >
                    {isPlayingAudio ? <VolumeX size={13} color="#ff4f00" /> : <Volume2 size={13} color="#ff4f00" />}
                    <span>{isPlayingAudio ? 'Stop' : 'Hear Voice'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScriptDrawerOpen((o) => !o)}
                    className="btn-outline"
                    style={{ padding: '5px 10px', fontSize: '12px' }}
                  >
                    <span>Script &amp; Prompt</span>
                    {scriptDrawerOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>

                  {typeof onOpenDemoPreset === 'function' && (
                    <button
                      type="button"
                      onClick={() => onOpenDemoPreset(activePresetMeta.id)}
                      className="btn-outline"
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                    >
                      <Play size={12} />
                      <span>Open</span>
                    </button>
                  )}
                </div>
              </div>

              {scriptDrawerOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                    “{leadScene?.voiceoverText || currentPreset?.viralHook || currentPreset?.rawUserInput}”
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.45 }}>
                    [{aspectRatio}] {leadScene?.videoPrompt}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Unobstructed Interactive 3D Spatial Reel Carousel */}
          <div style={{ position: 'relative', height: isMobile ? '360px' : '540px', width: '100%' }}>
            {isMobile ? (
              <div style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <div
                  style={{
                    width: '204px',
                    aspectRatio: '9 / 16',
                    borderRadius: '22px',
                    padding: '6px',
                    background: isLight ? '#2a2420' : '#141720',
                    boxShadow: '0 24px 54px -16px rgba(0,0,0,0.45)',
                    border: '1px solid rgba(255,79,0,0.4)'
                  }}
                >
                  {activePresetMeta.videoSrc ? (
                    <video
                      key={activePresetMeta.videoSrc}
                      src={activePresetMeta.videoSrc}
                      poster={activePresetMeta.posterSrc}
                      autoPlay
                      muted
                      loop
                      playsInline
                      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '16px', display: 'block' }}
                    />
                  ) : (
                    <img
                      src={activePresetMeta.posterSrc}
                      alt={activePresetMeta.label}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '16px', display: 'block' }}
                    />
                  )}
                </div>
              </div>
            ) : (
              <Suspense fallback={null}>
                <Hero3DCanvas
                  isLight={isLight}
                  activeIndex={activePresetIdx}
                  scrollProgressRef={scrollProgressRef}
                  onSelectSlide={handleSelectIdx}
                />
              </Suspense>
            )}

            {/* Clean Architectural Stage Caption */}
            {!isMobile && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '6px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '5px 12px',
                  borderRadius: '99px',
                  background: isLight ? 'rgba(255,254,251,0.9)' : 'rgba(18,21,28,0.86)',
                  border: '1px solid var(--border-subtle)',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none'
                }}
              >
                <span style={{ color: '#ff4f00' }}>●</span>
                <span>CLICK ANY 3D REEL OR PRESET TO ROTATE ({activePresetMeta.label.toUpperCase()})</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Viewport Metadata Rail (Oryzo / ZIRKA Architectural Signature) */}
      {!isMobile && (
        <div
          className="container"
          style={{
            position: 'relative',
            zIndex: 2,
            maxWidth: '1240px',
            width: '100%',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: '14px',
            borderTop: '1px solid var(--border-subtle)',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '12px',
            color: 'var(--text-secondary)'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={14} color="#10b981" />
            <span>AUTOMATIC CREDIT REFUND PROTECTION · ZERO INFLATED METRICS</span>
          </span>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              document.querySelector('#features')?.scrollIntoView({ behavior: 'smooth' });
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--text-primary)',
              textDecoration: 'none',
              fontWeight: 700
            }}
          >
            <span>SCROLL TO DIRECT PIPELINE</span>
            <ArrowDown size={13} color="#ff4f00" />
          </a>
        </div>
      )}
    </section>
  );
}
