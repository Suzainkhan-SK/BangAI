import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight, ArrowDown, Volume2, VolumeX,
  Sparkles, ShieldCheck, Captions, Play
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
    code: '01',
    label: 'World Mysteries',
    audioSrc: '/landing/voice-hindi-bermuda.mp3',
    videoSrc: '/landing/clip-bermuda.mp4',
    posterSrc: '/template-world-mysteries.jpg',
    captionWords: ['पाँच', 'बॉम्बर', 'विमान', 'गायब', 'हो', 'गए!'],
    voiceLabel: 'Hindi Mystery · 1.1x',
    promptOverride: 'Bermuda triangle mystery, Flight 19 disappearance in Hinglish'
  },
  {
    id: 'tatasteve',
    code: '02',
    label: 'Ocean Secrets',
    audioSrc: '/landing/voice-hindi-bermuda.mp3',
    videoSrc: '/landing/clip-ocean.mp4',
    posterSrc: '/template-last-24-hours.jpg',
    captionWords: ['गहरे', 'समुद्र', 'के', 'भीतर', 'का', 'रहस्य'],
    voiceLabel: 'Hindi Documentary · 1.0x',
    promptOverride: 'Deep ocean unexplained mysteries & underwater anomalies in Hindi'
  },
  {
    id: 'dragons',
    code: '03',
    label: 'AI Workflows',
    audioSrc: '/landing/voice-english-agi.mp3',
    videoSrc: '/landing/clip-agi.mp4',
    posterSrc: '/template-time-travel.jpg',
    captionWords: ['THE', 'ERA', 'OF', 'AUTONOMOUS', 'SHORTS'],
    voiceLabel: 'Studio English · 1.15x',
    promptOverride: 'Autonomous AI workflows transforming creative production studios'
  },
  {
    id: 'fruits',
    code: '04',
    label: 'Ghar Ki Kahani',
    audioSrc: '/landing/voice-english-agi.mp3',
    videoSrc: null,
    posterSrc: '/template-ghar-ki-kahani.jpg',
    captionWords: ['5-CAST', 'CHARACTER', 'LOCKED', 'EVERY', 'SCENE'],
    voiceLabel: 'Family Drama · 1.0x',
    promptOverride: 'Ghar Ki Kahani multi-cast family serial episode with Face Lock'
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
  const [heroPrompt, setHeroPrompt] = useState(HERO_PRESETS[0].promptOverride);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeWordIdx, setActiveWordIdx] = useState(0);

  const activePresetMeta = HERO_PRESETS[activePresetIdx] || HERO_PRESETS[0];
  const currentPreset = PRESETS[activePresetMeta.id] || PRESETS.bermuda;

  useEffect(() => {
    if (reducedMotion || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 18,
        opacity: 0.01,
        duration: 0.72,
        stagger: 0.075,
        ease: 'power3.out',
        clearProps: 'transform,opacity'
      });

      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
        }
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  useEffect(() => {
    if (reducedMotion) return;
    const words = activePresetMeta.captionWords || [];
    if (!words.length) return;
    setActiveWordIdx(0);
    const id = setInterval(() => {
      setActiveWordIdx((i) => (i + 1) % words.length);
    }, 520);
    return () => clearInterval(id);
  }, [activePresetIdx, reducedMotion]);

  const stopAnyVoice = () => {
    if (audioSampleRef.current) {
      try {
        audioSampleRef.current.pause();
        audioSampleRef.current.currentTime = 0;
      } catch { }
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
    setHeroPrompt(HERO_PRESETS[safeIdx].promptOverride || PRESETS[HERO_PRESETS[safeIdx].id]?.rawUserInput || '');
  };

  const handleCycleNext = () => {
    handleSelectIdx(activePresetIdx + 1);
  };

  const handleToggleVoice = () => {
    if (isPlayingAudio) {
      stopAnyVoice();
      return;
    }
    const leadScene = currentPreset?.scenes?.[0];
    const spokenText = leadScene?.voiceoverText || heroPrompt;
    if (activePresetMeta.audioSrc && typeof Audio !== 'undefined') {
      stopAnyVoice();
      const el = new Audio(activePresetMeta.audioSrc);
      audioSampleRef.current = el;
      el.onended = () => setIsPlayingAudio(false);
      el.onerror = () => setIsPlayingAudio(false);
      setIsPlayingAudio(true);
      el.play().catch(() => {
        if (spokenText) audioEngine.playVoice(currentPreset?.voiceId || 'adam', spokenText);
        setTimeout(() => setIsPlayingAudio(false), 3200);
      });
    } else if (spokenText) {
      setIsPlayingAudio(true);
      audioEngine.playVoice(currentPreset?.voiceId || 'adam', spokenText);
      setTimeout(() => setIsPlayingAudio(false), 3200);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    audioEngine.playSfx('boom');
    onStartCreation(heroPrompt.trim() || activePresetMeta.promptOverride);
  };

  return (
    <section
      id="hero"
      ref={sectionRef}
      style={{
        position: 'relative',
        background: 'var(--bg-app)',
        padding: isMobile ? '10px 10px 18px' : '12px 20px 22px',
        borderBottom: '1px solid var(--border-subtle)'
      }}
    >
      {/* Framed Obsidian Cinema Theater Container */}
      <div
        style={{
          position: 'relative',
          maxWidth: '1320px',
          margin: '0 auto',
          minHeight: isMobile ? 'auto' : 'min(790px, calc(100dvh - 88px))',
          borderRadius: isMobile ? '20px' : '26px',
          background: '#07080d',
          border: isLight ? '1px solid rgba(15, 23, 42, 0.16)' : '1px solid rgba(255, 255, 255, 0.09)',
          boxShadow: isLight
            ? '0 32px 72px -24px rgba(15, 23, 42, 0.25)'
            : '0 36px 84px -30px rgba(0, 0, 0, 0.85)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          color: '#f8fafc'
        }}
      >
        {/* Full-Bleed Atmospheric Shader + Exploded 3D Scene Stack (Desktop) */}
        {!isMobile && (
          <Suspense fallback={null}>
            <Hero3DCanvas
              activeIndex={activePresetIdx}
              scrollProgressRef={scrollProgressRef}
              onCycleNext={handleCycleNext}
            />
          </Suspense>
        )}

        {/* Top Hairline Architectural Spec Bar */}
        <div
          style={{
            position: 'relative',
            zIndex: 3,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            padding: isMobile ? '12px 16px' : '15px 36px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            background: 'rgba(7, 8, 13, 0.5)',
            backdropFilter: 'blur(8px)'
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 12px #10b981',
                flexShrink: 0
              }}
            />
            <span
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: isMobile ? '10.5px' : '11.5px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#e2e8f0'
              }}
            >
              [01] BANG AI PRODUCTION ENGINE · 90 FREE WELCOME CREDITS
            </span>
          </div>

          {!isMobile && (
            <span
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '11.5px',
                fontWeight: 600,
                letterSpacing: '0.07em',
                color: '#94a3b8'
              }}
            >
              7 PIPELINES · 593 BANG VISION · 23,858 VOICES · 0.50X–4.00X
            </span>
          )}
        </div>

        {/* Main 2-Zone Editorial & Unobstructed 3D Video Stage */}
        <div
          style={{
            position: 'relative',
            zIndex: 3,
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.06fr 0.94fr',
            gap: isMobile ? '22px' : '24px',
            alignItems: 'center',
            padding: isMobile ? '20px 16px 24px' : '26px 36px',
            flex: 1
          }}
        >
          {/* LEFT: Clean Editorial Command Center */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '15px' : '20px', maxWidth: '585px', minWidth: 0 }}>
            <h1
              className="font-display hero-stagger"
              style={{
                fontSize: isMobile ? 'clamp(30px, 8.2vw, 38px)' : 'clamp(40px, 4.0vw, 54px)',
                fontWeight: 900,
                lineHeight: 1.03,
                letterSpacing: '-0.038em',
                margin: 0,
                color: '#ffffff'
              }}
            >
              Write one idea.
              <br />
              <span
                style={{
                  fontStyle: 'italic',
                  background: 'linear-gradient(105deg, #ff5e1a 0%, #ffa463 60%, #fff4eb 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent'
                }}
              >
                Five directed scenes.
              </span>
              <br />
              Auto-published daily.
            </h1>

            <p
              className="hero-stagger"
              style={{
                fontSize: isMobile ? '14px' : '15.5px',
                color: '#cbd5e1',
                lineHeight: 1.6,
                margin: 0,
                maxWidth: '520px'
              }}
            >
              Autonomous 5-scene storytelling with Per-Channel Face Lock, 23,858 pitch-locked voices,
              word-spaced kinetic captions, 4K Bang Vision thumbnails, and 24-hour YouTube &amp; Sheets autopilot.
            </p>

            {/* Single Clean Studio Prompt Composer */}
            <form
              onSubmit={handleSubmit}
              className="hero-stagger"
              style={{
                background: 'rgba(255, 255, 255, 0.045)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                borderRadius: '16px',
                padding: isMobile ? '9px' : '7px 7px 7px 15px',
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                alignItems: isMobile ? 'stretch' : 'center',
                gap: '8px',
                backdropFilter: 'blur(12px)',
                boxShadow: '0 24px 50px -22px rgba(0, 0, 0, 0.78)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flex: 1, minWidth: 0 }}>
                <Sparkles size={15} color="#ff6a2b" style={{ flexShrink: 0 }} />
                <input
                  type="text"
                  value={heroPrompt}
                  onChange={(e) => setHeroPrompt(e.target.value)}
                  placeholder="Enter any mystery, biography, or viral Short topic..."
                  aria-label="Video prompt topic"
                  style={{
                    flex: 1,
                    border: 'none',
                    background: 'transparent',
                    color: '#ffffff',
                    fontSize: isMobile ? '13.5px' : '14px',
                    fontWeight: 500,
                    outline: 'none',
                    padding: isMobile ? '4px 0' : '4px 0',
                    minWidth: 0
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'flex-end', gap: '5px', flexShrink: 0 }}>
                <div
                  role="group"
                  aria-label="Aspect ratio"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '1px',
                    padding: '2px',
                    borderRadius: '8px',
                    background: 'rgba(0, 0, 0, 0.35)',
                    border: '1px solid rgba(255, 255, 255, 0.09)'
                  }}
                >
                  {['9:16', '16:9', '1:1'].map((ratio) => {
                    const active = aspectRatio === ratio;
                    return (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => {
                          audioEngine.playSfx('click');
                          setAspectRatio(ratio);
                        }}
                        style={{
                          padding: '4px 6px',
                          borderRadius: '6px',
                          border: 'none',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          fontFamily: "'JetBrains Mono', monospace",
                          cursor: 'pointer',
                          background: active ? 'rgba(255, 90, 31, 0.22)' : 'transparent',
                          color: active ? '#ff8b57' : '#94a3b8'
                        }}
                      >
                        {ratio}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  className="landing-btn-primary"
                  style={{
                    padding: isMobile ? '10px 14px' : '10px 16px',
                    borderRadius: '10px',
                    fontSize: isMobile ? '12.5px' : '13px',
                    fontWeight: 700,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <span>Create Short Free</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </form>

            {/* Pipeline Switcher + Live Synced Word Caption Preview (Never Overlaps 3D Screen) */}
            <div className="hero-stagger" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {isMobile ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                  {HERO_PRESETS.map((p, idx) => {
                    const active = activePresetIdx === idx;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectIdx(idx)}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '10px',
                          border: `1px solid ${active ? 'rgba(255, 90, 31, 0.55)' : 'rgba(255,255,255,0.1)'}`,
                          background: active ? 'rgba(255, 90, 31, 0.14)' : 'rgba(255,255,255,0.03)',
                          color: active ? '#ffffff' : '#94a3b8',
                          fontSize: '12px',
                          fontWeight: active ? 700 : 500,
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '10.5px', color: active ? '#ff6a2b' : '#64748b' }}>
                          {p.code}
                        </span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '10px' }}>
                  {HERO_PRESETS.map((p, idx) => {
                    const active = activePresetIdx === idx;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectIdx(idx)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: '4px 0',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '12.5px',
                          fontWeight: active ? 700 : 500,
                          color: active ? '#ffffff' : '#94a3b8',
                          position: 'relative',
                          transition: 'color 0.18s ease'
                        }}
                      >
                        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '11px', color: active ? '#ff6a2b' : '#64748b' }}>
                          {p.code}
                        </span>
                        <span>{p.label}</span>
                        {active && (
                          <span
                            style={{
                              position: 'absolute',
                              left: 0,
                              right: 0,
                              bottom: '-11px',
                              height: '2px',
                              background: '#ff5a1f',
                              borderRadius: '2px'
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Voice + Live Kinetic Caption Readout Strip */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  style={{
                    background: isPlayingAudio ? 'rgba(255, 90, 31, 0.16)' : 'rgba(255, 255, 255, 0.04)',
                    border: `1px solid ${isPlayingAudio ? 'rgba(255, 90, 31, 0.5)' : 'rgba(255, 255, 255, 0.12)'}`,
                    borderRadius: '99px',
                    padding: '6px 13px',
                    color: '#e2e8f0',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px'
                  }}
                >
                  {isPlayingAudio ? <VolumeX size={13} color="#ff6a2b" /> : <Volume2 size={13} color="#ff6a2b" />}
                  <span>{isPlayingAudio ? 'Stop Voice Sample' : `Hear Real Voice (${activePresetMeta.voiceLabel})`}</span>
                </button>

                {typeof onOpenDemoPreset === 'function' && (
                  <button
                    type="button"
                    onClick={() => onOpenDemoPreset(activePresetMeta.id)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#cbd5e1',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 0'
                    }}
                  >
                    <Play size={12} color="#ff6a2b" />
                    <span>Open 5-Scene Script</span>
                  </button>
                )}
              </div>

              {/* Clean Live Word-Spaced Caption Preview Bar + Critic Score */}
              {!isMobile && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '7px 12px',
                      borderRadius: '10px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)'
                    }}
                  >
                    <Captions size={13} color="#ff6a2b" />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12.5px', fontWeight: 700 }}>
                      {(activePresetMeta.captionWords || []).map((word, wIdx) => {
                        const isLit = wIdx === activeWordIdx;
                        return (
                          <span
                            key={`${word}-${wIdx}`}
                            style={{
                              padding: '1px 5px',
                              borderRadius: '4px',
                              background: isLit ? '#ff5a1f' : 'transparent',
                              color: isLit ? '#ffffff' : '#94a3b8',
                              transition: 'all 0.16s ease'
                            }}
                          >
                            {word}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '10.5px', fontWeight: 700, color: '#64748b' }}>
                    CRITIC {currentPreset?.criticScore || 96}% · CLICK 3D REEL TO CYCLE
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Completely Unobstructed Interactive 3D Stage */}
          {isMobile ? (
            <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
              <div
                style={{
                  width: '196px',
                  aspectRatio: '9 / 16',
                  borderRadius: '22px',
                  padding: '5px',
                  background: '#111622',
                  border: '1px solid rgba(255, 90, 31, 0.45)',
                  boxShadow: '0 24px 54px -16px rgba(0,0,0,0.85)',
                  position: 'relative',
                  overflow: 'hidden'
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
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '17px', display: 'block' }}
                  />
                ) : (
                  <img
                    src={activePresetMeta.posterSrc}
                    alt={activePresetMeta.label}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '17px', display: 'block' }}
                  />
                )}
              </div>
            </div>
          ) : (
            <div style={{ height: '490px', width: '100%', pointerEvents: 'none' }} aria-hidden="true" />
          )}
        </div>

        {/* Bottom Architectural Footer Rail */}
        {!isMobile && (
          <div
            style={{
              position: 'relative',
              zIndex: 3,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '13px 36px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              background: 'rgba(7, 8, 13, 0.52)',
              backdropFilter: 'blur(8px)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '11.5px',
              color: '#94a3b8'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={14} color="#10b981" />
              <span>AUTOMATIC CREDIT REFUND PROTECTION · UNIVERSAL ERROR SHIELD</span>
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
                gap: '7px',
                color: '#f8fafc',
                textDecoration: 'none',
                fontWeight: 700
              }}
            >
              <span>SCROLL TO EXPLODE 3D SCENE STACK</span>
              <ArrowDown size={13} color="#ff6a2b" />
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
