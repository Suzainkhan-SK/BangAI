import React from 'react';
import { Film, Cpu, ShieldCheck, Layers, Zap, Code2 } from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { ScrollReveal } from './ScrollReveal';

const USE_CASES = [
  {
    icon: Film,
    tag: 'Faceless Mystery & History Channels',
    title: 'Daily 75s+ Multi-Scene Shorts',
    desc: 'Run World Mysteries, Last 24 Hours, or 3-AM Horror with automatic Google Sheets topic deduplication and direct YouTube scheduling.'
  },
  {
    icon: Zap,
    tag: 'Hindi & Serial Storytelling',
    title: 'Native Voice & Character Continuity',
    desc: 'Keep recurring faces and 5-cast character consistency across Time Travel Influencer, Ghar Ki Kahani, and Islamic Stories.'
  },
  {
    icon: Layers,
    tag: 'High-Volume Stock Creators',
    title: 'Cloud Stock Studio + BYOK',
    desc: 'Generate rapid Stock Footage Shorts via Bang Credits (12–22 Cr) or switch to BYOK keys on Starter+ (2 Cr / 1 Cr / 0 Cr platform fee).'
  },
  {
    icon: Cpu,
    tag: 'Developers & Automation Agencies',
    title: 'REST API + HMAC Event Webhooks',
    desc: 'Integrate BangAI video pipelines, 4K thumbnails, and AI Chat directly into custom pipelines or internal apps with API keys and credit tracking.'
  },
  {
    icon: ShieldCheck,
    tag: 'Guaranteed Render Fairness',
    title: 'Dual Credit Buckets & Auto-Refunds',
    desc: 'Monthly subscription credits spend before permanent Top-Up packs. Failed generations refund automatically to your wallet ledger.'
  },
  {
    icon: Code2,
    tag: 'Complete Creative Toolbelt',
    title: 'Chat, Fiesta Arena & Design Labs',
    desc: 'Brainstorm hooks in BangAI Chat or Fiesta multi-model mode, test studio voices, and tune captions before launching full renders.'
  }
];

export default function Testimonials() {
  const { isMobile } = useBreakpoint();

  return (
    <section style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '1180px' }}>
        <ScrollReveal>
          <div style={{ maxWidth: '680px', marginBottom: '36px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
              BUILT FOR EVERY CREATOR WORKFLOW
            </div>
            <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 38px)', fontWeight: 800, letterSpacing: '-0.025em', margin: '0 0 10px' }}>
              Real Production Workflows Supported Out of the Box
            </h2>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
              No inflated metrics — just the production pipelines engineered directly inside BangAI.
            </p>
          </div>
        </ScrollReveal>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '16px' }}>
          {USE_CASES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={idx} delay={idx * 65}>
                <div style={{
                  background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '18px',
                  padding: '22px', height: '100%', display: 'flex', flexDirection: 'column', gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', fontWeight: 700, color: '#ff6d2b' }}>
                    <Icon size={15} />
                    <span>{item.tag}</span>
                  </div>
                  <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    {item.title}
                  </h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
