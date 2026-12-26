import React, { useEffect, useRef } from 'react';
import { usePrefersReducedMotion, useThemeMode } from './useLandingMotion';
import { audioEngine } from '../../audio/audioEngine';

const STORY_REEL_STRIP = [
  {
    title: 'World Mysteries & Paranormal',
    genre: 'INVESTIGATIVE SHORTS',
    thumb: '/template-world-mysteries.jpg'
  },
  {
    title: 'Historical 24-Hour Deep Dives',
    genre: 'DOCUMENTARY SERIES',
    thumb: '/template-last-24-hours.jpg'
  },
  {
    title: '3-AM Midnight Suspense',
    genre: 'ATMOSPHERIC HORROR',
    thumb: '/template-3am-horror.jpg'
  },
  {
    title: 'Time Travel Creator Chronicles',
    genre: 'PERSONA SERIAL',
    thumb: '/template-time-travel.jpg'
  },
  {
    title: 'Ghar Ki Kahani Family Serials',
    genre: '5-CAST DRAMA',
    thumb: '/template-ghar-ki-kahani.jpg'
  },
  {
    title: 'Sacred Islamic Heritage Tales',
    genre: 'VERIFIED STORIES',
    thumb: '/template-islamic-stories.jpg'
  },
  {
    title: 'What Actually Happens 3D Sims',
    genre: '45S PHYSICS BREAKDOWN',
    thumb: '/template-what-actually-happens.jpg'
  },
  {
    title: 'Could You Survive? 3D Tactical',
    genre: '45S TACTICAL SURVIVAL',
    thumb: '/template-could-you-survive.jpg'
  },
  {
    title: 'Kannada Survival & Science 3D',
    genre: '45S KANNADA PHYSICS',
    thumb: '/template-kannada-survival-science.jpg'
  },
  {
    title: 'Kannada Epic Mythology & Puranas',
    genre: '45S KANNADA MYTHOLOGY',
    thumb: '/template-kannada-epic-mythology.jpg'
  },
  {
    title: 'Cinematic High-CTR Thumbnails',
    genre: '4K KEYFRAME ART',
    thumb: '/landing/vision-nano-ultra.webp'
  }
];

const CREATOR_CRAFT_WORDS = [
  'Hindi & Hinglish Native Narration',
  '83 Global Storytelling Languages',
  'Scroll-Stopping First-3s Hooks',
  'Consistent Character Casts',
  'Word-Synced Kinetic Captions',
  'Mood-Ducked Cinema Soundtracks',
  'Vertical 9:16 & Widescreen 16:9',
  'Daily Hands-Free Publishing'
];

export default function MarqueeTicker({ velocityRef }) {
  const reduced = usePrefersReducedMotion();
  const theme = useThemeMode();
  const isLight = theme === 'light';
  const topRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    let raf = 0;
    let running = false;
    let lastRate = 1;

    const applyRate = (rate) => {
      if (Math.abs(rate - lastRate) < 0.02) return;
      lastRate = rate;
      topRef.current?.getAnimations?.().forEach((a) => { a.playbackRate = rate; });
      bottomRef.current?.getAnimations?.().forEach((a) => { a.playbackRate = rate; });
    };

    const tick = () => {
      const v = Math.min(2.4, Math.abs(velocityRef?.current || 0) * 0.08);
      const rate = 1 + v;
      applyRate(rate);
      if (v > 0.02) {
        raf = requestAnimationFrame(tick);
      } else {
        applyRate(1);
        running = false;
      }
    };

    const wakeOnScroll = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('scroll', wakeOnScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', wakeOnScroll);
      cancelAnimationFrame(raf);
    };
  }, [reduced, velocityRef]);

  const topItems = [...STORY_REEL_STRIP, ...STORY_REEL_STRIP];
  const bottomItems = [...CREATOR_CRAFT_WORDS, ...CREATOR_CRAFT_WORDS];

  const handleJumpShowcase = () => {
    audioEngine.playSfx?.('click');
    document.querySelector('#showcase')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Creator storytelling formats and studio capabilities"
      style={{
        position: 'relative',
        background: isLight
          ? 'linear-gradient(180deg, #faf7f2 0%, #f5efe6 100%)'
          : 'linear-gradient(180deg, #0b0d13 0%, #10131c 100%)',
        borderBottom: '1px solid var(--border-subtle)',
        padding: '22px 0 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        overflow: 'hidden'
      }}
    >
      {/* Lane 1: Visual Cinema Filmstrip — Real Artwork + Editorial Genre Titles */}
      <div className="marquee-container">
        <div
          ref={topRef}
          className="marquee-track"
          style={{ gap: '28px', alignItems: 'center' }}
        >
          {topItems.map((item, idx) => (
            <button
              key={`film-${idx}`}
              type="button"
              onClick={handleJumpShowcase}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '14px',
                padding: '6px 14px 6px 6px',
                borderRadius: '14px',
                background: isLight ? 'rgba(255, 254, 251, 0.78)' : 'rgba(255, 255, 255, 0.03)',
                border: isLight ? '1px solid rgba(32, 21, 21, 0.09)' : '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: isLight
                  ? '0 6px 20px -12px rgba(32, 21, 21, 0.14)'
                  : '0 8px 24px -14px rgba(0, 0, 0, 0.65)',
                cursor: 'pointer',
                transition: 'transform 0.2s ease, border-color 0.2s ease',
                flexShrink: 0,
                textAlign: 'left'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#ff4f00';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = isLight ? 'rgba(32, 21, 21, 0.09)' : 'rgba(255, 255, 255, 0.08)';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <div
                style={{
                  width: '36px',
                  height: '50px',
                  borderRadius: '9px',
                  overflow: 'hidden',
                  flexShrink: 0,
                  background: '#090a0d',
                  border: '1px solid rgba(255, 79, 0, 0.28)'
                }}
              >
                <img
                  src={item.thumb}
                  alt={item.title}
                  decoding="async"
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block'
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingRight: '4px' }}>
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    color: '#ff5a1f'
                  }}
                >
                  {item.genre}
                </span>
                <span
                  className="font-display"
                  style={{
                    fontSize: '15.5px',
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: 'var(--text-primary)'
                  }}
                >
                  {item.title}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Lane 2: Clean Editorial Craft Ribbon (Zero Capsule Pill Clutter) */}
      <div
        className="marquee-container"
        style={{
          borderTop: isLight ? '1px solid rgba(32, 21, 21, 0.07)' : '1px solid rgba(255, 255, 255, 0.06)',
          paddingTop: '14px'
        }}
      >
        <div
          ref={bottomRef}
          className="marquee-track-reverse"
          style={{ gap: '22px', alignItems: 'center' }}
        >
          {bottomItems.map((label, idx) => (
            <div
              key={`craft-${idx}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '22px',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '11.5px',
                fontWeight: 600,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: 'var(--text-secondary)'
              }}
            >
              <span>{label}</span>
              <span
                aria-hidden="true"
                style={{
                  width: '5px',
                  height: '5px',
                  transform: 'rotate(45deg)',
                  background: idx % 2 === 0 ? '#ff4f00' : 'var(--accent-cyan)',
                  opacity: 0.85,
                  flexShrink: 0
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
