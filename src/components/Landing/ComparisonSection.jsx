import React from 'react';
import { Check, X } from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { ScrollReveal } from './ScrollReveal';

export default function ComparisonSection() {
  const { isMobile } = useBreakpoint();

  const rows = [
    { feature: 'Script, Scene Prompts & Voice Synthesis', traditional: 'Manual hiring & multiple apps', bangai: 'Unified 5-scene AI pipeline' },
    { feature: 'Recurring Channel Face Lock', traditional: 'Inconsistent character renders', bangai: 'Per-channel & family cast lock' },
    { feature: 'Stock Footage Rendering Cost', traditional: 'Fixed high agency overhead', bangai: 'Bang Credits or Starter+ BYOK keys' },
    { feature: 'Failed Render Protection', traditional: 'Lost API spend & manual retries', bangai: 'Automatic credit & BYOK slot refund' },
    { feature: 'YouTube & Google Sheets Sync', traditional: 'Manual downloads & spreadsheets', bangai: 'Direct OAuth upload & auto-logging' },
    { feature: 'Headless API & Webhooks', traditional: 'Not included', bangai: 'Free Discovery + REST /api/v1/* + MCP' }
  ];

  return (
    <section style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '1040px' }}>
        <ScrollReveal>
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 36px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
              WORKFLOW COMPARISON
            </div>
            <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 36px)', fontWeight: 800, letterSpacing: '-0.025em', margin: 0 }}>
              Fragmented Tools vs BangAI Studio
            </h2>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={80}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '18px', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '580px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '12px' }}>
                  <th style={{ padding: '14px 18px', width: '36%' }}>Capability</th>
                  <th style={{ padding: '14px 18px', width: '32%' }}>Manual / Stitched Tools</th>
                  <th style={{ padding: '14px 18px', width: '32%', color: '#ff6d2b' }}>BangAI Studio Platform</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} style={{ borderBottom: i === rows.length - 1 ? 'none' : '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '14px 18px', fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{r.feature}</td>
                    <td style={{ padding: '14px 18px', fontSize: '13px', color: 'var(--text-muted)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <X size={14} color="#ef4444" />
                        <span>{r.traditional}</span>
                      </span>
                    </td>
                    <td style={{ padding: '14px 18px', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <Check size={14} color="#10b981" />
                        <span>{r.bangai}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
