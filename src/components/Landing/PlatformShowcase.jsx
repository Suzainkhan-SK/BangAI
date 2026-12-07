import React, { useEffect, useRef, useState } from 'react';
import createGlobe from 'cobe';
import {
  CheckCircle2, ArrowRight, Globe2, Terminal, Cpu, Sparkles, Radio, Code2, BookOpen
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import { SpotlightCard, usePrefersReducedMotion, useThemeMode } from './useLandingMotion';

const PLATFORM_TABS = [
  {
    id: 'youtube',
    title: 'Direct YouTube OAuth 2.0',
    badge: 'UP TO 20 CHANNELS',
    subtitle: 'Connect up to 20 YouTube channels with official refresh tokens & per-channel recurring character locks.',
    points: [
      'Official Google OAuth 2.0 offline token management per channel',
      'Per-channel face lock personas + privacy defaults (Public / Unlisted / Private)',
      '1-Click auto-attach generated 4K thumbnails cleanly onto uploaded Shorts'
    ],
    codeLang: 'OAUTH 2.0 + YOUTUBE DATA API',
    code: `POST /api/v1/jobs/publish
{
  "jobId": "job_98f2a_bermuda",
  "channelSlot": 1,
  "visibility": "public",
  "attachThumbnailId": "thumb_4k_vision",
  "sheetsLogSync": true
}`,
    preset: 'world-mysteries'
  },
  {
    id: 'mcp',
    title: 'OAuth 2.1 MCP Server (/mcp)',
    badge: 'AI ASSISTANTS · AGENTS · IDES',
    subtitle: 'Native remote Model Context Protocol endpoint with dynamic client registration & PKCE authorization.',
    points: [
      'Read-only discovery tools unlocked even on Free Sandbox (15 RPM)',
      'Trigger templates, inspect Design Studio voices & track async render progress from AI agents',
      'Clean scoped consent screen at /oauth/authorize & /mcp/authorize'
    ],
    codeLang: 'MCP SERVER ENDPOINT',
    code: `{
  "mcpServers": {
    "bangai": {
      "url": "https://bangai.netlify.app/mcp",
      "oauth": "/oauth/authorize",
      "scopes": ["read", "templates", "jobs"]
    }
  }
}`,
    preset: 'last-24-hours'
  },
  {
    id: 'rest',
    title: 'REST API v1 & HMAC Webhooks',
    badge: 'BG_LIVE_ KEYS · 100 RPM',
    subtitle: 'Programmatic headless pipelines for Stock Studio, AI Templates, 4K Vision, and Bang AI Chat.',
    points: [
      'Starter: Templates & Jobs (15 RPM) · Pro: Thumbnails & Director (40 RPM)',
      'Agency: Full Stock Studio + Fiesta + 10 Autopilots (100 RPM)',
      'HMAC-SHA256 signed job.completed & job.failed webhooks'
    ],
    codeLang: 'CURL // HEADLESS GENERATE',
    code: `curl -X POST https://bangai.netlify.app/api/v1/templates/generate \\
  -H "Authorization: Bearer bg_live_xxxxxxxx" \\
  -d '{
    "template": "world-mysteries",
    "topic": "Dyatlov Pass Anomaly",
    "voiceSpeed": 1.15,
    "subtitleStyle": "bang-viral-pop"
  }'`,
    preset: '3am-horror'
  },
  {
    id: 'byok',
    title: 'Stock Studio BYOK + 24h Autopilot',
    badge: '2 CR / 1 CR / 0 CR BYOK',
    subtitle: 'Run rapid Stock Shorts on Bang Credits OR plug in your personal API keys with distributed 24h cron locks.',
    points: [
      'Starter BYOK: 2 Cr · Creator Pro BYOK: 1 Cr · Studio Agency BYOK: 0 Cr compute fee',
      'Google Sheets topic deduplication prevents duplicate uploads automatically',
      'Automatic credit & monthly BYOK slot refund on failed worker steps'
    ],
    codeLang: 'AUTOPILOT SCHEDULE WORKER',
    code: `{
  "autopilotSlot": "slot_03_mysteries",
  "cadence": "every_24h",
  "mode": "byok_personal_keys",
  "platformFeeCredits": 0,
  "antiRepeatSheet": "Production_Log_v2"
}`,
    preset: 'time-travel-influencer'
  }
];

function GlobalCobeGlobe({ isLight }) {
  const canvasRef = useRef(null);
  const pointerInteracting = useRef(null);
  const phiRef = useRef(0.6);
  const velocityOffsetRef = useRef(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let globe = null;
    let rafId = 0;
    let inView = true;

    try {
      const c = document.createElement('canvas');
      if (!c.getContext('webgl') && !c.getContext('webgl2')) return;
    } catch {
      return;
    }

    const size = Math.min(380, Math.max(250, canvas.parentElement?.clientWidth || 340));

    const isLowPower = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4;
    const dpr = isLowPower ? 1 : Math.min(1.25, window.devicePixelRatio || 1);

    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: Math.round(size * dpr),
        height: Math.round(size * dpr),
        phi: phiRef.current,
        theta: 0.26,
        dark: isLight ? 0 : 1,
        diffuse: 1.55,
        mapSamples: isLowPower ? 7500 : 11000,
        mapBrightness: isLight ? 5.2 : 9.2,
        mapBaseBrightness: isLight ? 0.14 : 0.12,
        baseColor: isLight ? [0.92, 0.89, 0.85] : [0.24, 0.28, 0.38],
        markerColor: [1, 0.38, 0.08],
        glowColor: isLight ? [1, 0.82, 0.72] : [0.32, 0.16, 0.1],
        arcColor: [1, 0.44, 0.14],
        arcWidth: 0.72,
        arcHeight: 0.28,
        markerElevation: 0.04,
        markers: [
          { location: [19.076, 72.8777], size: 0.08 },   // Mumbai
          { location: [37.7749, -122.4194], size: 0.07 }, // US West
          { location: [40.7128, -74.006], size: 0.06 },   // US East
          { location: [51.5074, -0.1278], size: 0.06 },   // London
          { location: [50.1109, 8.6821], size: 0.05 },    // Frankfurt
          { location: [35.6762, 139.6503], size: 0.06 }   // Tokyo
        ],
        arcs: [
          { from: [19.076, 72.8777], to: [40.7128, -74.006] },
          { from: [19.076, 72.8777], to: [51.5074, -0.1278] },
          { from: [37.7749, -122.4194], to: [35.6762, 139.6503] },
          { from: [50.1109, 8.6821], to: [19.076, 72.8777] }
        ]
      });
    } catch {
      return;
    }

    let running = false;
    const startLoop = () => {
      if (!running && globe) {
        running = true;
        rafId = requestAnimationFrame(animate);
      }
    };
    const stopLoop = () => {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const obs = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          inView = entries[0]?.isIntersecting ?? false;
          if (inView) startLoop();
          else stopLoop();
        }, { threshold: 0.05 })
      : null;
    if (obs && canvas.parentElement) obs.observe(canvas.parentElement);

    const animate = () => {
      if (!inView || !globe) {
        running = false;
        rafId = 0;
        return;
      }
      if (!reduced && pointerInteracting.current === null) {
        phiRef.current += 0.0042 + velocityOffsetRef.current;
        velocityOffsetRef.current *= 0.92;
      }
      globe.update({
        phi: phiRef.current,
        dark: isLight ? 0 : 1,
        mapBrightness: isLight ? 5.2 : 9.2,
        baseColor: isLight ? [0.92, 0.89, 0.85] : [0.24, 0.28, 0.38],
        glowColor: isLight ? [1, 0.82, 0.72] : [0.32, 0.16, 0.1]
      });
      rafId = requestAnimationFrame(animate);
    };

    return () => {
      stopLoop();
      obs?.disconnect?.();
      globe?.destroy?.();
    };
  }, [isLight, reduced]);

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      maxWidth: '340px',
      margin: '0 auto',
      aspectRatio: '1 / 1',
      borderRadius: '999px',
      background: isLight
        ? 'radial-gradient(circle, rgba(255,79,0,0.08) 0%, rgba(24,99,220,0.04) 55%, transparent 72%)'
        : 'radial-gradient(circle, rgba(255,79,0,0.18) 0%, rgba(56,189,248,0.06) 55%, transparent 72%)'
    }}>
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => { pointerInteracting.current = e.clientX; }}
        onPointerUp={() => { pointerInteracting.current = null; }}
        onPointerOut={() => { pointerInteracting.current = null; }}
        onPointerMove={(e) => {
          if (pointerInteracting.current !== null) {
            const dx = e.clientX - pointerInteracting.current;
            pointerInteracting.current = e.clientX;
            phiRef.current += dx * 0.009;
            velocityOffsetRef.current = dx * 0.0015;
          }
        }}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: 'grab',
          touchAction: 'none'
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '6px',
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '4px 10px',
          borderRadius: '99px',
          background: isLight ? 'rgba(255,254,251,0.92)' : 'rgba(9,10,13,0.85)',
          border: '1px solid var(--border-subtle)',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '10px',
          fontWeight: 700,
          color: 'var(--text-muted)',
          whiteSpace: 'nowrap',
          pointerEvents: 'none'
        }}
      >
        DRAG TO ORBIT · 6 GLOBAL EDGE NODES
      </div>
    </div>
  );
}

export default function PlatformShowcase({ onSelectPreset, onNavigate }) {
  const { isMobile } = useBreakpoint();
  const theme = useThemeMode();
  const isLight = theme === 'light';
  const [activeTab, setActiveTab] = useState('youtube');

  const current = PLATFORM_TABS.find((t) => t.id === activeTab) || PLATFORM_TABS[0];

  return (
    <section id="platforms" className="landing-section">
      <div className="container" style={{ maxWidth: '1200px' }}>
        {/* Dual-Engine Highlight Strip: Stock Studio + Bang AI 4.5 Fiesta */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '18px', marginBottom: isMobile ? '44px' : '64px' }}>
          <SpotlightCard style={{ padding: isMobile ? '20px' : '26px' }}>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span className="landing-code-badge" style={{ color: '#ff6d2b', borderColor: 'rgba(255,79,0,0.4)' }}>
                  DUAL-MODE ENGINE
                </span>
                <Radio size={17} color="#ff6d2b" />
              </div>
              <h3 className="font-display" style={{ fontSize: '21px', fontWeight: 900, margin: '0 0 8px', color: 'var(--text-primary)' }}>
                Bang Cloud Stock Studio + BYOK
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 14px' }}>
                Generate rapid multi-scene Stock Footage Shorts via Bang Credits (12 Cr Standard · 22 Cr Pro Voice)
                or connect your personal API keys starting on Starter for 2 Cr / 1 Cr / 0 Cr GPU compute fees.
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {['Cloud Stock Vault HD', '10 Paragraphs / Job', '24h BYOK Autopilot', 'Auto Slot Refunds'].map((tag) => (
                  <span key={tag} className="landing-code-badge">{tag}</span>
                ))}
              </div>
            </div>
          </SpotlightCard>

          <SpotlightCard style={{ padding: isMobile ? '20px' : '26px' }}>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span className="landing-code-badge" style={{ color: 'var(--accent-cyan)', borderColor: 'rgba(56,189,248,0.4)' }}>
                  BANG AI 4.5 FIESTA
                </span>
                <Cpu size={17} color="var(--accent-cyan)" />
              </div>
              <h3 className="font-display" style={{ fontSize: '21px', fontWeight: 900, margin: '0 0 8px', color: 'var(--text-primary)' }}>
                Multi-Model Story &amp; Script Brainstorm Arena
              </h3>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 14px' }}>
                Compare up to 5 top frontier AI models side-by-side inside Bang AI Fiesta to sharpen viral hooks,
                audit Retention Curves, and push approved scripts straight into templates in 1 click.
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {['Up to 5 Parallel Models', '10 Free Msgs/Day', '1-Click To Template', 'Memory Context'].map((tag) => (
                  <span key={tag} className="landing-code-badge">{tag}</span>
                ))}
              </div>
            </div>
          </SpotlightCard>
        </div>

        {/* Global Infrastructure: Cobe 3D Globe + Interactive API/MCP Hub */}
        <div style={{ maxWidth: '720px', marginBottom: '32px' }}>
          <div className="landing-eyebrow">[06] // GLOBAL DISTRIBUTION &amp; DEVELOPER STACK</div>
          <h2 className="font-display" style={{ fontSize: 'clamp(28px, 4.5vw, 42px)', fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 10px', color: 'var(--text-primary)' }}>
            Publish Worldwide &amp; Automate via API or MCP
          </h2>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            Every generated video connects seamlessly to YouTube OAuth channels, Google Sheets deduplication,
            and headless REST / MCP agents.
          </p>
        </div>

        <SpotlightCard tilt={false} style={{ padding: isMobile ? '18px 14px' : '28px' }}>
          <div style={{
            position: 'relative',
            zIndex: 1,
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '340px 1fr',
            gap: '28px',
            alignItems: 'center'
          }}>
            {/* Left: Interactive 3D Cobe Globe + Navigation Links */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
              <GlobalCobeGlobe isLight={isLight} />
              <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                <button
                  type="button"
                  onClick={() => onNavigate?.('api')}
                  className="btn-outline"
                  style={{ flex: 1, justifyContent: 'center', fontSize: '12px', padding: '9px 10px' }}
                >
                  <Code2 size={14} /> REST API Hub
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.('docs')}
                  className="btn-outline"
                  style={{ flex: 1, justifyContent: 'center', fontSize: '12px', padding: '9px 10px' }}
                >
                  <BookOpen size={14} /> Read /docs
                </button>
              </div>
            </div>

            {/* Right: Interactive Architecture Switcher + Live Code Specimen */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {PLATFORM_TABS.map((t) => {
                  const active = t.id === activeTab;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => { audioEngine.playSfx('click'); setActiveTab(t.id); }}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '11px',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: active ? '#c93800' : 'var(--bg-input)',
                        color: active ? '#fff' : 'var(--text-secondary)',
                        border: `1px solid ${active ? '#c93800' : 'var(--border-subtle)'}`
                      }}
                    >
                      {t.title}
                    </button>
                  );
                })}
              </div>

              <div style={{
                padding: isMobile ? '16px' : '22px',
                borderRadius: '16px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', letterSpacing: '0.07em' }}>
                    {current.badge}
                  </span>
                  <span className="landing-code-badge">{current.codeLang}</span>
                </div>
                <h3 className="font-display" style={{ fontSize: '21px', fontWeight: 800, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                  {current.title}
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '0 0 16px', lineHeight: 1.55 }}>
                  {current.subtitle}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                  {current.points.map((pt, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px', color: 'var(--text-primary)' }}>
                      <CheckCircle2 size={15} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>

                <pre
                  style={{
                    margin: '0 0 16px',
                    padding: '14px',
                    borderRadius: '12px',
                    background: isLight ? '#181412' : '#08090c',
                    color: '#e2e8f0',
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '11.5px',
                    lineHeight: 1.55,
                    overflowX: 'auto',
                    border: '1px solid rgba(255,255,255,0.08)'
                  }}
                >
                  <code>{current.code}</code>
                </pre>

                <button
                  type="button"
                  onClick={() => onSelectPreset?.(current.preset)}
                  className="landing-btn-primary"
                  style={{ padding: '10px 18px', fontSize: '13px', borderRadius: '11px' }}
                >
                  <span>Try With 90 Free Credits</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
