import React, { useState } from 'react';
import {
  Sparkles, Layers, Mic2, Image as ImageIcon, Bot, Film,
  CheckCircle2, ArrowRight, Radio, Code2
} from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { audioEngine } from '../../audio/audioEngine';
import { ScrollReveal } from './ScrollReveal';

export default function BentoGrid() {
  const { isMobile } = useBreakpoint();
  const [activeStage, setActiveStage] = useState(0);

  const stages = [
    {
      step: '01',
      title: 'Research & Anti-Repeat Guard',
      badge: 'Sheet Lock',
      detail: 'Queries your connected Google Sheet log so automated channels never repeat topics, while scripting 5 structured scenes.',
      output: 'Scene hooks, visual cues & Devanagari/English narration locked cleanly.'
    },
    {
      step: '02',
      title: 'Parallel Visuals, Voice & Captions',
      badge: '75s+ Master',
      detail: 'Synthesizes Bang AI Neural Voice dialogue, stock footage / AI motion clips, and dynamic burned-in subtitles in your chosen aspect ratio.',
      output: '1080p Full Stack or 480p Native Voice assembly with -18dB audio ducking.'
    },
    {
      step: '03',
      title: 'Credit Settlement & Auto-Upload',
      badge: 'OAuth 2.0',
      detail: 'Streams completed Shorts directly to your selected YouTube channel and logs links back to Sheets. Failed jobs auto-refund.',
      output: 'Published URL + immutable ledger row recorded inside your Credit Wallet.'
    }
  ];

  const templatesList = [
    { icon: '🛸', id: 'world-mysteries', name: 'World Mysteries & Paranormal', specs: '75s+ · 5 Scenes · 1080p', cr: '65 Cr' },
    { icon: '⏳', id: 'last-24-hours', name: 'Last 24 Hours [True Stories]', specs: '75s+ · 5 Scenes · 1080p', cr: '65 Cr' },
    { icon: '👻', id: '3am-horror', name: '3-AM Horror & Paranormal', specs: '75s+ · 5 Scenes · 1080p', cr: '65 Cr' },
    { icon: '🧭', id: 'time-travel-influencer', name: 'Time Travel Influencer [Native Voice]', specs: '75s · 5 Scenes · Native Audio', cr: '45 Cr' },
    { icon: '🎭', id: 'family-micro-drama', name: 'Ghar Ki Kahani [Family Drama]', specs: '75s · 5 Scenes · Serial Drama', cr: '45 Cr' },
    { icon: '🕌', id: 'islamic-stories-hindi', name: 'Islamic Stories [Hindi]', specs: '75s · 5 Scenes · Sacred Guard', cr: '70 Cr' },
    { icon: '🕌', id: 'islamic-stories-60s', name: 'Islamic Stories 60s [Hindi]', specs: '60s · 4 Scenes · 1080p', cr: '60 Cr' },
    { icon: '🎬', id: 'islamic-stories-60s-cinema', name: 'Islamic Stories 60s — Film-Grade Cinema', specs: '60s · 4 Scenes · Film Grade v2', cr: '65 Cr' },
    { icon: '🔬', id: 'what-actually-happens', name: 'What Actually Happens [3D Sim]', specs: '45s · 4 Scenes · English', cr: '50 Cr' },
    { icon: '🧭', id: 'could-you-survive', name: 'Could You Survive? [3D Survival]', specs: '45s · 4 Scenes · English', cr: '50 Cr' },
    { icon: '🛡️', id: 'kannada-survival-science', name: 'Kannada Survival & Science [3D Sim]', specs: '45s · 4 Scenes · ಕನ್ನಡ', cr: '50 Cr' },
    { icon: '🔱', id: 'kannada-epic-mythology', name: 'Kannada Epic Mythology & Puranas [3D]', specs: '45s · 4 Scenes · ಕನ್ನಡ', cr: '50 Cr' }
  ];

  const cardStyle = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px',
    padding: isMobile ? '20px 16px' : '26px'
  };

  return (
    <section id="features" style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '1180px' }}>
        <ScrollReveal>
          <div style={{ maxWidth: '700px', marginBottom: '40px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
              UNIFIED PRODUCTION SYSTEM
            </div>
            <h2 className="font-display" style={{ fontSize: 'clamp(28px, 4.5vw, 42px)', fontWeight: 800, letterSpacing: '-0.025em', margin: '0 0 12px', color: 'var(--text-primary)' }}>
              One Pipeline. Six Specialized Studios.
            </h2>
            <p style={{ fontSize: '15.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
              Every studio inside BangAI shares one dual-bucket Bang Credits wallet, your connected YouTube channels, and automatic failure protection.
            </p>
          </div>
        </ScrollReveal>

        {/* Scroll-Animated Sticky-Style Interactive 3-Step Pipeline */}
        <ScrollReveal delay={80}>
          <div style={{ ...cardStyle, marginBottom: '20px', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1.1fr', gap: '24px', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {stages.map((st, idx) => {
                const active = activeStage === idx;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setActiveStage(idx); }}
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '12px',
                      cursor: 'pointer',
                      background: active ? 'rgba(255,79,0,0.09)' : 'var(--bg-input)',
                      border: `1px solid ${active ? 'rgba(255,79,0,0.45)' : 'var(--border-subtle)'}`,
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                        <span style={{ color: '#ff6d2b', fontFamily: 'JetBrains Mono, monospace', marginRight: '8px' }}>{st.step}</span>
                        {st.title}
                      </span>
                      <span style={{ fontSize: '10.5px', fontWeight: 700, color: active ? '#ff6d2b' : 'var(--text-muted)' }}>{st.badge}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{st.detail}</div>
                  </button>
                );
              })}
            </div>

            <div style={{ padding: '22px', borderRadius: '14px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#10b981', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Stage {stages[activeStage].step} Output
                </div>
                <h3 className="font-display" style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 8px', color: 'var(--text-primary)' }}>
                  {stages[activeStage].title}
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                  {stages[activeStage].output}
                </p>
              </div>
              <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                <CheckCircle2 size={14} color="#10b981" />
                <span>Tracked live via threads, API jobs & Wallet ledger</span>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* All 6 Active Flagship Templates (100% Real) */}
        <ScrollReveal delay={120}>
          <div style={{ ...cardStyle, marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <div>
                <h3 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>
                  All 6 Active One-Click AI Video Templates
                </h3>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  3 Flagship templates included on Free Sandbox · All 6 unlocked on Starter+
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '12px' }}>
              {templatesList.map((tpl) => (
                <div
                  key={tpl.id}
                  style={{
                    padding: '14px',
                    borderRadius: '12px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {tpl.icon} {tpl.name}
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: '#ff6d2b', whiteSpace: 'nowrap' }}>{tpl.cr}</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{tpl.specs}</div>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        {/* 4 Studio Capability Bento Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: '16px' }}>
          {[
            {
              icon: Film, color: '#38bdf8', title: 'AI Director & Stock Studio',
              desc: 'Custom 5-scene AI Director storyboard approvals (75 Cr 1080p / 95 Cr 4K) plus Bang Cloud Stock Studio with Bang Credits (12/22 Cr) or BYOK keys on Starter+.'
            },
            {
              icon: ImageIcon, color: '#a855f7', title: '4K Thumbnail & Design Studios',
              desc: 'Generate T2I & I2I viral YouTube thumbnails up to 4K alongside cached Voice Matrix and Subtitle typography testing labs.'
            },
            {
              icon: Bot, color: '#10b981', title: 'Chat Mode & BangAI Fiesta',
              desc: 'Daily free AI Chat scriptwriting on all plans (10–1,000 msgs/day) and multi-model Fiesta side-by-side comparison starting on Creator Pro.'
            },
            {
              icon: Code2, color: '#ff6d2b', title: 'REST API v1, MCP & Webhooks',
              desc: 'Start free with Discovery API & read-only MCP (15 RPM), unlock Templates on Starter (15 RPM), Pro (40 RPM), or Agency at 100 RPM with HMAC webhooks.'
            }
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={idx} delay={idx * 70}>
                <div style={{ ...cardStyle, height: '100%' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                    <Icon size={17} color={item.color} />
                  </div>
                  <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 6px', color: 'var(--text-primary)' }}>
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
