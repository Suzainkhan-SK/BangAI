import React from 'react';
import { Check, X, ShieldCheck, Coins, RefreshCw, Sparkles } from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { SpotlightCard } from './useLandingMotion';

const COMPARISON_ROWS = [
  {
    feature: 'Script, 4K Prompts & Voiceover Synthesis',
    traditional: 'Manual research + separate writing & TTS apps',
    bangai: '7 autonomous 5-scene AI templates + 23,800+ voices (0.50x–4.00x)'
  },
  {
    feature: 'Recurring Channel & Family Character Lock',
    traditional: 'Inconsistent random characters across Shorts',
    bangai: 'Saved per-channel face personas & 5-cast continuity'
  },
  {
    feature: 'Kinetic Captions & Music Ducking',
    traditional: 'Manual timeline editing + copyright strikes',
    bangai: '16+ Kinetic presets + Word Spacing + CC0 / BYOM (-18dB ducking)'
  },
  {
    feature: 'Stock Video Generation Flexibility',
    traditional: 'Locked high per-minute cloud fees',
    bangai: 'Bang Credits or personal BYOK keys (2 / 1 / 0 Cr fee)'
  },
  {
    feature: 'Failed Render Cost Protection',
    traditional: 'Lost API spend & manual support tickets',
    bangai: 'Automatic credit & monthly BYOK slot refund ledger'
  },
  {
    feature: 'YouTube Upload, Sheets Dedup & AI Agents',
    traditional: 'Manual downloads, spreadsheets & no API',
    bangai: '20-Channel OAuth + Auto Sheets + REST API v1 + OAuth 2.1 MCP'
  }
];

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    badge: 'ZERO WASTED CREDITS',
    title: 'Automatic Failure Refunds',
    desc: 'Every video pipeline reserves credits against an immutable ledger. Any worker failure refunds credits and BYOK slots automatically.'
  },
  {
    icon: Coins,
    badge: 'DUAL-BUCKET ECONOMY',
    title: 'Monthly First, Top-Ups Forever',
    desc: 'Bang AI spends expiring monthly credits before permanent Top-Up packs. Starter Pro & Agency even roll over 15%–25% unused monthly credits.'
  },
  {
    icon: RefreshCw,
    badge: 'ANTI-REPEAT LOCK',
    title: 'Verified Topic Deduplication',
    desc: 'Automated 24h channels cross-check your Google Sheets log prior to scripting so identical stories never publish twice.'
  }
];

export default function ComparisonSection() {
  const { isMobile } = useBreakpoint();

  return (
    <section className="landing-section">
      <div className="container" style={{ maxWidth: '1200px' }}>
        {/* Honest Architecture Trust Pillars */}
        <div style={{ maxWidth: '680px', marginBottom: '32px' }}>
          <div className="landing-eyebrow">[07] // TRUST ARCHITECTURE &amp; ECONOMY</div>
          <h2 className="font-display" style={{ fontSize: 'clamp(28px, 4.5vw, 40px)', fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 10px', color: 'var(--text-primary)' }}>
            Engineered for Reliability — Zero Inflated Metrics
          </h2>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            Instead of fabricated view counts, Bang AI earns creator trust through deterministic protections built straight into the billing and render pipeline.
          </p>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
          gap: '16px',
          marginBottom: isMobile ? '44px' : '64px'
        }}>
          {TRUST_PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <SpotlightCard key={idx} style={{ padding: '22px' }}>
                <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#ff6d2b', fontFamily: "'JetBrains Mono', monospace" }}>
                      {item.badge}
                    </span>
                    <Icon size={17} color="#10b981" />
                  </div>
                  <h3 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    {item.title}
                  </h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.58, margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
              </SpotlightCard>
            );
          })}
        </div>

        {/* Comparison Table */}
        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 28px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#ff6d2b', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '6px' }}>
            MANUAL STACK VS BANG AI STUDIO
          </div>
          <h3 className="font-display" style={{ fontSize: 'clamp(22px, 3.8vw, 32px)', fontWeight: 900, letterSpacing: '-0.025em', margin: 0, color: 'var(--text-primary)' }}>
            Replace 6 Separate Subscriptions With One Pipeline
          </h3>
        </div>

        <SpotlightCard tilt={false} style={{ padding: 0 }}>
          <div style={{ position: 'relative', zIndex: 1, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '640px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '12px' }}>
                  <th style={{ padding: '16px 20px', width: '32%' }}>Workflow Stage</th>
                  <th style={{ padding: '16px 20px', width: '32%' }}>Manual / Stitched Tools</th>
                  <th style={{ padding: '16px 20px', width: '36%', color: '#ff6d2b', fontWeight: 800 }}>
                    <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                    Bang AI Autonomous Platform
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((r, i) => (
                  <tr key={i} style={{ borderBottom: i === COMPARISON_ROWS.length - 1 ? 'none' : '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '15px 20px', fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{r.feature}</td>
                    <td style={{ padding: '15px 20px', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <X size={14} color="#ef4444" style={{ flexShrink: 0 }} />
                        <span>{r.traditional}</span>
                      </span>
                    </td>
                    <td style={{ padding: '15px 20px', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <Check size={14} color="#10b981" style={{ flexShrink: 0 }} />
                        <span>{r.bangai}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
