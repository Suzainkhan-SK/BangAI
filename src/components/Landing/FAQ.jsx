import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { ScrollReveal } from './ScrollReveal';

const FAQS = [
  {
    q: 'What do I get immediately on the Free Sandbox plan?',
    a: 'Every new account receives 90 welcome Bang Credits to test AI Templates (World Mysteries, 3-AM Horror, Islamic Stories), AI Director (3 free story revisions), 1K AI Thumbnails, Stock Studio in Bang Credits mode (max 2 scenes), and 10 daily AI Chat messages.'
  },
  {
    q: 'Do unused credits roll over or expire?',
    a: 'Top-Up credit packs and welcome credits stay in your permanent Top-Up reserve and never expire. Monthly Subscription credits reset monthly (Creator Pro rolls over 15%, Studio Agency rolls over 25%) and are spent before your Top-Up bucket.'
  },
  {
    q: 'How does Stock Studio Dual-Mode (Bang Credits vs BYOK) work?',
    a: 'In Bang Credits mode, Bang AI GPU renders use platform compute (12 Cr Standard Voice, 22 Cr Studio Pro Voice, +8 Cr per 60s above 90s). Starting on Starter, BYOK mode lets you run your personal API keys at low GPU compute fees (2 Cr Starter, 1 Cr Pro, 0 Cr Agency).'
  },
  {
    q: 'Which plans include REST API, MCP & 24-Hour Autopilot?',
    a: 'Free Sandbox unlocks a 1-key discovery API + read-only MCP (15 RPM). Starter unlocks Templates & Jobs APIs + 1 Autopilot slot (15 RPM). Creator Pro unlocks Thumbnails, AI Director & 3 Autopilot slots (40 RPM). Studio Agency adds Stock Studio, Chat, 10 Autopilot slots (100 RPM), and HMAC Webhooks.'
  }
];

export default function FAQ() {
  const { isMobile } = useBreakpoint();
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <section id="faq" style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '880px' }}>
        <ScrollReveal>
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
              FAQ
            </div>
            <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 36px)', fontWeight: 800, letterSpacing: '-0.025em', margin: 0 }}>
              Frequently Asked Questions
            </h2>
          </div>
        </ScrollReveal>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <ScrollReveal key={idx} delay={idx * 50}>
                <div
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  style={{
                    background: 'var(--bg-card)',
                    border: `1px solid ${isOpen ? '#ff4f00' : 'var(--border-subtle)'}`,
                    borderRadius: '14px',
                    padding: '16px 20px',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: isOpen ? '#ff6d2b' : 'var(--text-primary)' }}>
                      {item.q}
                    </h3>
                    {isOpen ? <ChevronUp size={17} color="#ff6d2b" /> : <ChevronDown size={17} color="var(--text-muted)" />}
                  </div>
                  {isOpen && (
                    <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '10px 0 0' }}>
                      {item.a}
                    </p>
                  )}
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
