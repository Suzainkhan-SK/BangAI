import React, { useState } from 'react';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { ScrollReveal } from './ScrollReveal';

export default function PlatformShowcase({ onSelectPreset }) {
  const { isMobile } = useBreakpoint();
  const [activeTab, setActiveTab] = useState('youtube');

  const channels = [
    {
      id: 'youtube',
      title: 'Direct YouTube OAuth 2.0',
      subtitle: 'Connect up to 20 channels and publish automatically.',
      points: [
        'Official Google OAuth refresh token management per channel',
        'Select per-channel recurring face lock personas',
        'Control Public / Unlisted / Private visibility defaults in Settings'
      ],
      metric: 'Up to 20 Channels',
      preset: 'bermuda'
    },
    {
      id: 'sheets',
      title: 'Google Sheets Anti-Repeat Guard',
      subtitle: 'Zero duplicate stories across automated channels.',
      points: [
        '1-Click auto-create structured Production Log inside Google Drive',
        'Logs Title, Story Brief, Visual Style, Video URL, and YouTube Link',
        'Templates check prior rows before scripting the next episode'
      ],
      metric: 'Auto-Synced Logs',
      preset: 'tatasteve'
    },
    {
      id: 'autopilot',
      title: '24-Hour Autonomous Autopilot',
      subtitle: 'Set your topic queue once — BangAI ships every day.',
      points: [
        'Runs both AI Templates & Bang AI Cloud Stock Studio on 24h schedules',
        'Distributed locking prevents double-runs or double credit charges',
        'Supports up to 10 concurrent autonomous slots on Studio Agency'
      ],
      metric: '24/7 Cloud Scheduler',
      preset: 'dragons'
    },
    {
      id: 'api',
      title: 'Developer REST API, MCP & Webhooks',
      subtitle: 'Trigger videos & thumbnails headlessly from code, automations, or AI agents.',
      points: [
        'Free Discovery API & read-only MCP; Templates & Jobs unlock on Starter (15 RPM)',
        'Pro unlocks 4K Thumbnails & AI Director; Agency unlocks Stock Studio & Chat',
        'HMAC-SHA256 signed job.completed & job.failed webhook callbacks'
      ],
      metric: 'bg_live_ Keys',
      preset: 'fruits'
    }
  ];

  const current = channels.find(c => c.id === activeTab) || channels[0];

  return (
    <section id="platforms" style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '1180px' }}>
        <ScrollReveal>
          <div style={{ maxWidth: '680px', marginBottom: '32px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
              DISTRIBUTION & AUTOMATION
            </div>
            <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 38px)', fontWeight: 800, letterSpacing: '-0.025em', margin: '0 0 10px' }}>
              Built for Autonomous Publishing
            </h2>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
              Every completed render connects directly to YouTube, Google Sheets, 24h cron automation, and developer webhooks.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={80}>
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: '20px',
            padding: isMobile ? '18px 14px' : '28px',
            display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '300px 1fr', gap: '24px', alignItems: 'start'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {channels.map((ch) => {
                const active = activeTab === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setActiveTab(ch.id); }}
                    style={{
                      textAlign: 'left', padding: '13px 14px', borderRadius: '12px', cursor: 'pointer',
                      background: active ? 'var(--bg-input)' : 'transparent',
                      border: `1px solid ${active ? '#ff4f00' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)'
                    }}
                  >
                    <div style={{ fontSize: '13.5px', fontWeight: 800, color: active ? '#ff6d2b' : 'var(--text-primary)' }}>{ch.title}</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>{ch.metric}</div>
                  </button>
                );
              })}
            </div>

            <div style={{ padding: isMobile ? '16px' : '24px', borderRadius: '14px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#10b981', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                {current.metric}
              </span>
              <h3 className="font-display" style={{ fontSize: '22px', fontWeight: 800, margin: '6px 0 8px' }}>{current.title}</h3>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: '0 0 18px' }}>{current.subtitle}</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
                {current.points.map((pt, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13.5px', color: 'var(--text-primary)' }}>
                    <CheckCircle2 size={15} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>{pt}</span>
                  </div>
                ))}
              </div>

              {typeof onSelectPreset === 'function' && (
                <button
                  type="button"
                  onClick={() => onSelectPreset(current.preset)}
                  className="btn-glow"
                  style={{ padding: '10px 18px', fontSize: '13px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '7px' }}
                >
                  <span>Try This Workflow</span>
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
