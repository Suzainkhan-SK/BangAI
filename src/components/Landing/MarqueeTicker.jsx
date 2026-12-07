import React, { useEffect, useRef } from 'react';
import { usePrefersReducedMotion } from './useLandingMotion';

const ROW_TOP = [
  '7 Flagship AI Templates',
  '23,858 Neural & Studio Voices',
  '0.50x–4.00x Pitch-Locked Speed',
  '16+ Kinetic Word-Spaced Captions',
  '4K Vision T2I & I2I Face Lock',
  'Stock Studio BYOK (2 / 1 / 0 Cr)'
];

const ROW_BOTTOM = [
  '20-Channel YouTube OAuth 2.0',
  'Google Sheets Anti-Repeat Guard',
  '24-Hour Autonomous Autopilot',
  'Bang AI 4.5 Fiesta Multi-Model Chat',
  'REST API v1 & OAuth 2.1 MCP',
  'Automatic Credit Refund Protection'
];

export default function MarqueeTicker({ velocityRef }) {
  const reduced = usePrefersReducedMotion();
  const topRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    let raf = 0;
    const syncRate = () => {
      const v = Math.min(2.6, Math.abs(velocityRef?.current || 0) * 0.08);
      const rate = 1 + v;
      if (topRef.current) {
        topRef.current.getAnimations?.().forEach((a) => { a.playbackRate = rate; });
      }
      if (bottomRef.current) {
        bottomRef.current.getAnimations?.().forEach((a) => { a.playbackRate = rate; });
      }
      raf = requestAnimationFrame(syncRate);
    };
    raf = requestAnimationFrame(syncRate);
    return () => cancelAnimationFrame(raf);
  }, [reduced, velocityRef]);

  const topItems = [...ROW_TOP, ...ROW_TOP];
  const bottomItems = [...ROW_BOTTOM, ...ROW_BOTTOM];

  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
        padding: '18px 0',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        overflow: 'hidden'
      }}
    >
      <div className="marquee-container">
        <div ref={topRef} className="marquee-track">
          {topItems.map((text, idx) => (
            <div key={`t-${idx}`} className="marquee-pill">
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ff4f00', flexShrink: 0 }} />
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="marquee-container">
        <div ref={bottomRef} className="marquee-track-reverse">
          {bottomItems.map((text, idx) => (
            <div key={`b-${idx}`} className="marquee-pill" style={{ fontSize: '12px', opacity: 0.92 }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent-cyan)', flexShrink: 0 }} />
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
