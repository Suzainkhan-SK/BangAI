import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  FileSpreadsheet, Film, Captions, Video, CheckCircle2, ShieldCheck, Layers, SlidersHorizontal
} from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { audioEngine } from '../../audio/audioEngine';
import { usePrefersReducedMotion, useThemeMode } from './useLandingMotion';

gsap.registerPlugin(ScrollTrigger);

const TOTAL_FRAMES = 42;
const frameUrl = (idx) => `/landing/scrub/f${String(Math.max(1, Math.min(TOTAL_FRAMES, idx + 1))).padStart(2, '0')}.webp`;

const PIPELINE_ACTS = [
  {
    step: '01',
    icon: FileSpreadsheet,
    badge: 'ANTI-REPEAT SHEET GUARD',
    title: 'Topic Research & 5-Act Scripting',
    desc: 'Queries your connected Google Sheet log so automated channels never repeat topics, then builds a structured 5-scene storyboard with Hindi/English narration & 4K visual prompts.',
    telemetry: 'GOOGLE SHEETS DEDUP: ACTIVE · SCENES LOCKED: 05',
    metric: 'Zero Duplicate Stories',
    color: '#ff4f00',
    frameRange: [0, 9]
  },
  {
    step: '02',
    icon: Film,
    badge: '4K CINEMA & 23,858 VOICES',
    title: 'Parallel Visuals & Pitch-Locked Voiceover',
    desc: 'Synthesizes 23,858 Neural HD & Studio Pro voices (0.50x–4.00x pitch preserved) or native in-video dialogue alongside photorealistic vertical cinema frames.',
    telemetry: 'VOICE: 1.15X PITCH-LOCKED · RES: 1080×1920 @ 30FPS',
    metric: '1080p Full Stack / Native 480p',
    color: '#38bdf8',
    frameRange: [10, 21]
  },
  {
    step: '03',
    icon: Captions,
    badge: 'KINETIC WORD-SPACED CAPTIONS & -18DB DUCKING',
    title: 'Kinetic Subtitles & CC0 Mixdown',
    desc: 'Burns frame-accurate word-level pop/highlight/neon captions with selectable word spacing (Compact → Extra Wide), automatically ducking background stems by -18dB.',
    telemetry: 'CAPTION ENGINE: VIRAL POP · WORD GAP: WIDE · DUCK: -18DB',
    metric: '16+ Presets · Remix Clean 0%',
    color: '#f59e0b',
    frameRange: [22, 32]
  },
  {
    step: '04',
    icon: Video,
    badge: '20-CHANNEL OAUTH 2.0 & AUTO-REFUND',
    title: 'Direct Publish & Wallet Settlement',
    desc: 'Streams completed Shorts straight to up to 20 authorized YouTube channels, logs published URLs back to Sheets, and auto-refunds credits if any worker step fails.',
    telemetry: 'YOUTUBE OAUTH: VERIFIED · LEDGER PROTECTION: ON',
    metric: 'Auto-Refund Protection',
    color: '#10b981',
    frameRange: [33, 41]
  }
];

export default function PipelineScrollytelling() {
  const { isMobile } = useBreakpoint();
  const theme = useThemeMode();
  const isLight = theme === 'light';
  const reducedMotion = usePrefersReducedMotion();

  const sectionRef = useRef(null);
  const stagePinRef = useRef(null);
  const canvasRef = useRef(null);
  const phone3DRef = useRef(null);
  const sliderRef = useRef(null);
  const scrubLabelRef = useRef(null);
  const pctLabelRef = useRef(null);
  const imagesRef = useRef(new Array(TOTAL_FRAMES).fill(null));
  const lastActRef = useRef(0);

  const [activeAct, setActiveAct] = useState(0);
  const [frameIdx, setFrameIdx] = useState(0);
  const [scrollPct, setScrollPct] = useState(0);

  const drawFrame = (idx) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const findLoaded = (targetIdx) => {
      if (imagesRef.current[targetIdx]?.complete && imagesRef.current[targetIdx]?.naturalWidth > 0) {
        return imagesRef.current[targetIdx];
      }
      for (let d = 1; d < TOTAL_FRAMES; d++) {
        if (targetIdx - d >= 0 && imagesRef.current[targetIdx - d]?.naturalWidth > 0) return imagesRef.current[targetIdx - d];
        if (targetIdx + d < TOTAL_FRAMES && imagesRef.current[targetIdx + d]?.naturalWidth > 0) return imagesRef.current[targetIdx + d];
      }
      return null;
    };

    const img = findLoaded(idx);
    if (!img) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };

  // Lazy-load 42 extracted Bermuda Triangle video frames ONLY as section enters near-viewport
  useEffect(() => {
    let cancelled = false;
    let started = false;

    const loadFrame = (i) => {
      if (cancelled || imagesRef.current[i]) return;
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        if (!cancelled && (i === 0 || i === frameIdx)) {
          drawFrame(frameIdx);
        }
      };
      im.src = frameUrl(i);
      imagesRef.current[i] = im;
    };

    const kickPreload = () => {
      if (started || cancelled) return;
      started = true;
      [0, 10, 22, 33].forEach(loadFrame);
      setTimeout(() => {
        for (let i = 0; i < TOTAL_FRAMES; i++) loadFrame(i);
      }, 150);
    };

    // Load frame 0 poster right away; rest load seamlessly when approaching section
    loadFrame(0);
    const el = sectionRef.current;
    if (el && typeof IntersectionObserver !== 'undefined') {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            kickPreload();
            obs.disconnect();
          }
        },
        { rootMargin: '600px 0px' }
      );
      obs.observe(el);
      return () => {
        cancelled = true;
        obs.disconnect();
      };
    }
    kickPreload();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    drawFrame(frameIdx);
  }, [frameIdx]);

  // Desktop Pinned GSAP ScrollTrigger choreography (updates canvas + DOM refs directly -> zero per-pixel React re-renders)
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || !sectionRef.current || !stagePinRef.current) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 960px)', () => {
      const triggerEl = stagePinRef.current;
      const st = ScrollTrigger.create({
        trigger: triggerEl,
        start: 'top 74px',
        end: '+=1350',
        pin: true,
        pinSpacing: true,
        scrub: 0.45,
        anticipatePin: 1,
        onUpdate: (self) => {
          const p = Math.max(0, Math.min(1, self.progress));
          const nextFrame = Math.min(TOTAL_FRAMES - 1, Math.floor(p * TOTAL_FRAMES));
          const nextAct = Math.min(PIPELINE_ACTS.length - 1, Math.floor(p * PIPELINE_ACTS.length));
          const nextPct = Math.round(p * 100);

          drawFrame(nextFrame);
          if (sliderRef.current) sliderRef.current.value = String(nextFrame);
          if (scrubLabelRef.current) scrubLabelRef.current.textContent = `SCRUB FRAME ${nextFrame + 1}/${TOTAL_FRAMES}`;
          if (pctLabelRef.current) pctLabelRef.current.textContent = `${nextPct}%`;

          if (lastActRef.current !== nextAct) {
            lastActRef.current = nextAct;
            setFrameIdx(nextFrame);
            setScrollPct(nextPct);
            setActiveAct(nextAct);
          }

          if (phone3DRef.current) {
            const ry = -11 + p * 22;
            const rx = 5 - Math.sin(p * Math.PI) * 7;
            phone3DRef.current.style.transform = `perspective(1100px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
          }
        }
      });
      return () => st.kill();
    });

    return () => mm.revert();
  }, [reducedMotion]);

  const handleSelectAct = (idx) => {
    audioEngine.playSfx('click');
    setActiveAct(idx);
    const act = PIPELINE_ACTS[idx];
    const midFrame = Math.round((act.frameRange[0] + act.frameRange[1]) / 2);
    setFrameIdx(midFrame);
    setScrollPct(Math.round((midFrame / (TOTAL_FRAMES - 1)) * 100));
  };

  const current = PIPELINE_ACTS[activeAct] || PIPELINE_ACTS[0];

  return (
    <section
      id="features"
      ref={sectionRef}
      className="landing-section"
      style={{
        background: isLight
          ? 'linear-gradient(180deg, var(--bg-app) 0%, #f7f2eb 50%, var(--bg-app) 100%)'
          : 'linear-gradient(180deg, var(--bg-app) 0%, #0d1018 50%, var(--bg-app) 100%)'
      }}
    >
      <div className="container" style={{ maxWidth: '1200px' }}>
        <div style={{ maxWidth: '720px', marginBottom: isMobile ? '28px' : '40px' }}>
          <div className="landing-eyebrow">[02] // PINNED 3D CINEMA PIPELINE</div>
          <h2
            className="font-display"
            style={{
              fontSize: 'clamp(28px, 4.6vw, 44px)',
              fontWeight: 900,
              letterSpacing: '-0.03em',
              lineHeight: 1.08,
              margin: '0 0 12px',
              color: 'var(--text-primary)'
            }}
          >
            Scroll to Direct the Entire 75-Second Pipeline.
          </h2>
          <p style={{ fontSize: '15.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            Every stage from Google Sheets deduplication to real-time AI cinema assembly, kinetic caption spacing,
            and 20-channel YouTube publishing runs automatically under one immutable credit ledger.
          </p>
        </div>

        {/* Pinned Split 3D Stage */}
        <div
          ref={stagePinRef}
          style={{
            background: isLight ? 'rgba(255, 254, 251, 0.92)' : 'rgba(18, 21, 28, 0.88)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '24px',
            padding: isMobile ? '18px 14px' : '28px',
            boxShadow: 'var(--shadow-prompt)',
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.05fr 0.95fr',
            gap: isMobile ? '22px' : '32px',
            alignItems: 'center'
          }}
        >
          {/* Left: 4 Synchronized Pipeline Acts */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {PIPELINE_ACTS.map((act, idx) => {
              const Icon = act.icon;
              const active = activeAct === idx;
              return (
                <button
                  key={act.step}
                  type="button"
                  onClick={() => handleSelectAct(idx)}
                  style={{
                    textAlign: 'left',
                    padding: isMobile ? '13px 14px' : '15px 18px',
                    borderRadius: '15px',
                    cursor: 'pointer',
                    background: active
                      ? (isLight ? 'rgba(255, 79, 0, 0.08)' : 'rgba(255, 79, 0, 0.11)')
                      : 'var(--bg-input)',
                    border: `1.5px solid ${active ? act.color : 'var(--border-subtle)'}`,
                    transition: 'all 0.22s cubic-bezier(0.215, 0.61, 0.355, 1)',
                    transform: active && !isMobile ? 'translateX(6px)' : 'none'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      <span style={{
                        width: '26px', height: '26px', borderRadius: '8px',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        background: active ? act.color : 'var(--bg-card)',
                        color: active ? '#fff' : act.color,
                        fontFamily: "'JetBrains Mono', monospace", fontSize: '11px', fontWeight: 800
                      }}>
                        <Icon size={14} />
                      </span>
                      <span>{act.step} · {act.title}</span>
                    </span>
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: '12px',
                      fontWeight: 700,
                      color: active ? act.color : 'var(--text-secondary)'
                    }}>
                      {act.metric}
                    </span>
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                    {act.desc}
                  </p>
                </button>
              );
            })}

            {/* Direct interactive scrub slider (works on touch, reduced motion, or click!) */}
            <div style={{
              marginTop: '6px',
              padding: '12px 14px',
              borderRadius: '12px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <SlidersHorizontal size={14} color="#ff6d2b" style={{ flexShrink: 0 }} />
              <span ref={scrubLabelRef} style={{ fontSize: '11px', fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                SCRUB FRAME {frameIdx + 1}/{TOTAL_FRAMES}
              </span>
              <input
                ref={sliderRef}
                type="range"
                min={0}
                max={TOTAL_FRAMES - 1}
                defaultValue={frameIdx}
                className="landing-range"
                aria-label="Scrub cinema pipeline frame"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFrameIdx(val);
                  const pct = Math.round((val / (TOTAL_FRAMES - 1)) * 100);
                  setScrollPct(pct);
                  setActiveAct(Math.min(PIPELINE_ACTS.length - 1, Math.floor((val / TOTAL_FRAMES) * PIPELINE_ACTS.length)));
                }}
                style={{ flex: 1, accentColor: '#ff4f00', cursor: 'pointer' }}
              />
              <span ref={pctLabelRef} style={{ fontSize: '11px', fontWeight: 800, color: '#ff6d2b', minWidth: '34px', textAlign: 'right' }}>
                {scrollPct}%
              </span>
            </div>
          </div>

          {/* Right: 3D Exploded Tilted Phone Canvas Scrubbing Real Video Frames */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
            {/* Top floating telemetry caliper pill */}
            <div
              style={{
                padding: '6px 12px',
                borderRadius: '99px',
                background: isLight ? 'rgba(255,254,251,0.95)' : 'rgba(9,10,13,0.9)',
                border: `1px solid ${current.color}`,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '10.5px',
                fontWeight: 700,
                color: current.color,
                marginBottom: '14px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                boxShadow: `0 10px 26px -10px ${current.color}`
              }}
            >
              <Layers size={12} />
              <span>{current.telemetry}</span>
            </div>

            {/* 3D Perspective Bezel + Real Scrubbed Frame Canvas */}
            <div
              ref={phone3DRef}
              style={{
                width: isMobile ? '228px' : '258px',
                aspectRatio: '9 / 16',
                borderRadius: '28px',
                padding: '7px',
                background: isLight
                  ? 'linear-gradient(145deg, #2d241e 0%, #4b3d33 100%)'
                  : 'linear-gradient(145deg, #2c3345 0%, #10131c 100%)',
                boxShadow: '0 32px 68px -20px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,79,0,0.32)',
                position: 'relative',
                transformStyle: 'preserve-3d',
                transition: 'transform 0.14s ease-out'
              }}
            >
              <canvas
                ref={canvasRef}
                width={432}
                height={768}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'block',
                  borderRadius: '21px',
                  background: '#090a0d',
                  objectFit: 'cover'
                }}
              />

              {/* Exploded Z-axis status overlay pill */}
              <div
                style={{
                  position: 'absolute',
                  top: '16px',
                  left: '16px',
                  right: '16px',
                  padding: '8px 10px',
                  borderRadius: '11px',
                  background: 'rgba(9, 10, 13, 0.78)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '10px',
                  fontFamily: "'JetBrains Mono', monospace",
                  color: '#f8fafc',
                  pointerEvents: 'none'
                }}
              >
                <span style={{ color: current.color, fontWeight: 800 }}>ACT {current.step}</span>
                <span>BERMUDA_75S.MP4</span>
              </div>

              <div
                style={{
                  position: 'absolute',
                  bottom: '16px',
                  left: '16px',
                  right: '16px',
                  padding: '9px 11px',
                  borderRadius: '12px',
                  background: 'rgba(9, 10, 13, 0.82)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: '#f8fafc',
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  pointerEvents: 'none'
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}>
                  <CheckCircle2 size={12} color="#10b981" /> {current.badge}
                </span>
              </div>
            </div>

            <div style={{
              marginTop: '14px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontSize: '12px',
              color: 'var(--text-secondary)'
            }}>
              <ShieldCheck size={13} color="#10b981" />
              <span>Real 42-frame sequence scrubbed live from Bang AI output</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
