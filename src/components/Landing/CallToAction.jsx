import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { ScrollReveal } from './ScrollReveal';

export default function CallToAction({ onStartCreation }) {
  const { isMobile } = useBreakpoint();
  const [prompt, setPrompt] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    audioEngine.playSfx('boom');
    onStartCreation(prompt.trim() || 'Unsolved mysteries of the Bermuda Triangle Flight 19');
  };

  return (
    <section style={{ paddingTop: isMobile ? '56px' : '88px', paddingBottom: isMobile ? '56px' : '96px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '820px', textAlign: 'center' }}>
        <ScrollReveal variant="scale">
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '10px' }}>
            READY TO SHIP
          </div>
          <h2 className="font-display" style={{ fontSize: 'clamp(28px, 5.5vw, 46px)', fontWeight: 900, lineHeight: 1.08, letterSpacing: '-0.03em', margin: '0 0 14px', color: 'var(--text-primary)' }}>
            Generate Your Next Video Today
          </h2>
          <p style={{ fontSize: '15.5px', color: 'var(--text-secondary)', margin: '0 auto 28px', maxWidth: '580px', lineHeight: 1.6 }}>
            Start on Free Sandbox with 90 welcome Bang Credits. No credit card required.
          </p>

          <form
            onSubmit={handleSubmit}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)',
              borderRadius: '14px',
              padding: '8px 8px 8px 16px',
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              gap: '8px',
              marginBottom: '20px'
            }}
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter any video topic or story hook..."
              style={{ flex: 1, border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '14px', outline: 'none', padding: isMobile ? '8px' : '0' }}
            />
            <button type="submit" className="btn-glow" style={{ padding: '11px 22px', borderRadius: '10px', fontSize: '13.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}>
              <span>Launch Studio</span>
              <ArrowRight size={15} />
            </button>
          </form>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', flexWrap: 'wrap', fontSize: '12.5px', color: 'var(--text-muted)' }}>
            {['90 Welcome Bang Credits', '6 Active AI Templates', 'Auto-Refund Protection'].map((t, i) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Check size={13} color="#10b981" />
                <span>{t}</span>
              </span>
            ))}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
