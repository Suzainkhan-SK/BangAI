import React, { useState } from 'react';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { SpotlightCard } from './useLandingMotion';

export default function CallToAction({ onStartCreation }) {
  const { isMobile } = useBreakpoint();
  const [prompt, setPrompt] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    audioEngine.playSfx('boom');
    onStartCreation(prompt.trim() || 'Unsolved mysteries of the Bermuda Triangle Flight 19');
  };

  return (
    <section className="landing-section">
      <div className="container" style={{ maxWidth: '880px' }}>
        <SpotlightCard
          tilt={!isMobile}
          style={{
            padding: isMobile ? '28px 18px' : '48px 36px',
            textAlign: 'center',
            background: 'linear-gradient(145deg, rgba(255,79,0,0.09) 0%, var(--bg-card) 55%)'
          }}
        >
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div className="landing-eyebrow">[10] // LAUNCH STUDIO NOW</div>
            <h2 className="font-display" style={{ fontSize: 'clamp(28px, 5vw, 46px)', fontWeight: 900, lineHeight: 1.08, letterSpacing: '-0.03em', margin: '0 0 12px', color: 'var(--text-primary)' }}>
              Turn Your Next Idea Into a Published Short Today
            </h2>
            <p style={{ fontSize: '15.5px', color: 'var(--text-secondary)', margin: '0 auto 28px', maxWidth: '580px', lineHeight: 1.6 }}>
              Start immediately on Free Sandbox with 90 welcome Bang Credits. No credit card required.
            </p>

            <form
              onSubmit={handleSubmit}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-medium)',
                borderRadius: '15px',
                padding: '8px 8px 8px 16px',
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                alignItems: isMobile ? 'stretch' : 'center',
                gap: '8px',
                marginBottom: '22px'
              }}
            >
              <Sparkles size={16} color="#ff4f00" style={{ flexShrink: 0, display: isMobile ? 'none' : 'block' }} />
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Enter any video topic, mystery, or story hook..."
                aria-label="Closing prompt input"
                style={{ flex: 1, border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '14px', outline: 'none', padding: isMobile ? '8px' : '0' }}
              />
              <button type="submit" className="landing-btn-primary" style={{ padding: '12px 22px', borderRadius: '11px', fontSize: '13.5px', fontWeight: 700, justifyContent: 'center' }}>
                <span>Launch Studio</span>
                <ArrowRight size={15} />
              </button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', flexWrap: 'wrap', fontSize: '12.5px', color: 'var(--text-muted)' }}>
              {['90 Welcome Credits', '8 Active AI Templates', 'Auto-Refund Protection', 'OAuth 2.1 MCP'].map((t, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Check size={13} color="#10b981" />
                  <span>{t}</span>
                </span>
              ))}
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
