import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { audioEngine } from '../../audio/audioEngine';

const FAQS = [
  {
    q: 'What do I get immediately on the Free Sandbox plan?',
    a: 'Every new account receives 90 non-expiring welcome Bang Credits to test starter AI Templates (World Mysteries, 3-AM Horror, Islamic Stories 75s & 60s), AI Director (3 free story revisions), 1K AI Thumbnails, Stock Studio in Bang Credits mode (max 2 scenes), Design Studio samples, read-only MCP, and 10 daily AI Chat messages.'
  },
  {
    q: 'How do Design Studio voice speeds (0.50x–4.00x) and kinetic word spacing work?',
    a: 'All 23,858 Neural HD and Studio Pro voices across 83 languages support smooth pitch-preserved pacing from 0.50x to 4.00x inside Design Studio, AI Templates, and Automation setup. Bang AI kinetic subtitles also let you pick Compact, Balanced, Wide, or Extra Wide word spacing so animated words never crowd or collide.'
  },
  {
    q: 'Do unused credits roll over or expire?',
    a: 'Top-Up credit packs and welcome credits stay in your permanent Top-Up reserve and never expire. Monthly Subscription credits reset monthly (Creator Pro rolls over 15%, Studio Agency rolls over 25%) and are spent before your permanent reserve.'
  },
  {
    q: 'How does Stock Studio Dual-Mode (Bang Credits vs BYOK) work?',
    a: 'In Bang Credits mode, Bang AI GPU renders use platform compute (12 Cr Standard Voice, 22 Cr Studio Pro Voice, +8 Cr per 60s above 90s). Starting on Starter, BYOK mode lets you run personal keys at minimal compute fees (2 Cr Starter, 1 Cr Creator Pro, 0 Cr Studio Agency).'
  },
  {
    q: 'Which plans include REST API, OAuth 2.1 MCP & 24-Hour Autopilot?',
    a: 'Free Sandbox unlocks a 1-key discovery API + read-only MCP (15 RPM). Starter unlocks Templates & Jobs APIs + 1 Autopilot slot (15 RPM). Creator Pro unlocks 4K Thumbnails, AI Director & 3 Autopilot slots (40 RPM). Studio Agency adds Stock Studio, Chat, 10 Autopilot slots (100 RPM), and HMAC Webhooks.'
  }
];

export default function FAQ() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <section id="faq" className="landing-section">
      <div className="container" style={{ maxWidth: '880px' }}>
        <div style={{ textAlign: 'center', marginBottom: '34px' }}>
          <div className="landing-eyebrow">[09] // FAQ</div>
          <h2 className="font-display" style={{ fontSize: 'clamp(28px, 4.5vw, 38px)', fontWeight: 900, letterSpacing: '-0.03em', margin: 0, color: 'var(--text-primary)' }}>
            Frequently Asked Questions
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={idx}
                style={{
                  background: 'var(--bg-card)',
                  border: `1px solid ${isOpen ? '#ff4f00' : 'var(--border-subtle)'}`,
                  borderRadius: '15px',
                  overflow: 'hidden',
                  transition: 'border-color 0.2s ease'
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('click');
                    setOpenIdx(isOpen ? -1 : idx);
                  }}
                  aria-expanded={isOpen}
                  style={{
                    width: '100%',
                    padding: '17px 20px',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    textAlign: 'left'
                  }}
                >
                  <span style={{ fontSize: '15px', fontWeight: 700, color: isOpen ? '#ff6d2b' : 'var(--text-primary)' }}>
                    {item.q}
                  </span>
                  <ChevronDown
                    size={17}
                    color={isOpen ? '#ff6d2b' : 'var(--text-muted)'}
                    style={{
                      flexShrink: 0,
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.22s ease'
                    }}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.215, 0.61, 0.355, 1] }}
                      style={{ overflow: 'hidden' }}
                    >
                      <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.62, margin: 0, padding: '0 20px 18px' }}>
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
