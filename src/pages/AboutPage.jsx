import React from 'react';
import {
  Sparkles,
  Cpu,
  Layers,
  Film,
  ShieldCheck,
  Globe2,
  ArrowRight,
  CheckCircle2,
  Wand2,
  Coins
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import LegalPageShell from '../components/Layout/LegalPageShell';

export default function AboutPage({ onNavigateToLanding, onNavigateToDashboard, onNavigateToRegister }) {
  const { isMobile } = useBreakpoint();

  const handleAction = () => {
    audioEngine.playSfx('boom');
    if (onNavigateToRegister) {
      onNavigateToRegister();
    } else if (onNavigateToDashboard) {
      onNavigateToDashboard();
    } else {
      window.location.hash = '#/register';
    }
  };

  const pillars = [
    {
      icon: Layers,
      color: '#8b5cf6',
      title: '8 Live Autonomous AI Templates',
      description:
        'Deploy World Mysteries, What Actually Happens [3D Sim], Last 24 Hours, 3-AM Horror, Time Travel Influencer, Ghar Ki Kahani [Hindi], Islamic Stories [Hindi] (75s), and Islamic Stories 60s [Hindi] with anti-repeat story libraries, multi-part series tracking, Sacred Guard factual verification, and 24-hour cron Autopilot.'
    },
    {
      icon: Sparkles,
      color: '#ff4f00',
      title: 'AI Director & Bang AI 5.0 Chat',
      description:
        'Write bespoke 5-act video screenplays with interactive Script Doctor revisions before final rendering, or collaborate inside Bang AI 5.0 Chat (with selectable Thinking Levels and persistent cross-session memory) and multi-perspective Arena powered by Bang AI proprietary neural pipelines.'
    },
    {
      icon: Cpu,
      color: '#3b82f6',
      title: 'Stock Studio & Bang AI Cloud Renderers',
      description:
        'Assemble commercial stock b-roll (Pexels & Pixabay), neural voiceovers, and kinetic subtitles on dual Bang AI GPU/CPU clusters with automated failover, supporting both Bang Credits and Bring-Your-Own-Key (BYOK) compute modes.'
    },
    {
      icon: Wand2,
      color: '#ec4899',
      title: '4K Thumbnail Vision & Design Studio',
      description:
        'Create Text-to-Image and Image-to-Image thumbnails up to 4K resolution across multiple vision providers with Bang AI Prompt Enhancement, alongside Design Studio voiceover and animated subtitle previews.'
    },
    {
      icon: Globe2,
      color: '#10b981',
      title: 'Google OAuth Channels & Sheets Vault',
      description:
        'Connect multiple YouTube channels and Google Sheets via official Google OAuth 2.0 to support 1-click uploads, synthetic-content disclosure flags, automated series logs, and hands-free Autopilot publishing.'
    },
    {
      icon: Coins,
      color: '#f59e0b',
      title: 'Dual-Bucket Credits & REST API v1',
      description:
        'Predictable Bang Credits billing (monthly subscription credits plus non-expiring top-up packs) with atomic reservations and automatic refunds on failed jobs, paired with scoped REST API v1 keys (/api/v1/*) and webhooks.'
    }
  ];

  const stats = [
    { label: 'Live AI Templates', value: '8 Workflows' },
    { label: 'Free Sandbox Bonus', value: '90 Credits' },
    { label: 'Thumbnail Ceiling', value: 'Up to 4K' },
    { label: 'Developer Endpoints', value: 'REST API v1' }
  ];

  return (
    <LegalPageShell
      activeId="about"
      badgeIcon={Sparkles}
      badgeLabel="About BangAI Studio • Updated Dec 2026"
      accentColor="#6366f1"
      title="The Autonomous Creator & Video Automation Platform"
      centerHero
      subtitle={
        <>
          BangAI empowers creators, faceless media brands, and agencies to script, voice, design, render,
          thumbnail, and publish <strong>studio-grade short-form and long-form videos</strong> from one unified workspace.
        </>
      }
      onNavigateToLanding={onNavigateToLanding}
      onNavigateToDashboard={onNavigateToDashboard}
    >
      {/* Vision Card (Theme-Aware for Light & Dark Modes) */}
      <div style={{
        padding: isMobile ? '24px' : '34px',
        borderRadius: '20px',
        background: 'var(--bg-card)',
        backgroundImage: 'linear-gradient(135deg, rgba(99, 102, 241, 0.10) 0%, rgba(255, 79, 0, 0.05) 100%)',
        border: '1px solid var(--border-subtle)',
        marginBottom: '28px'
      }}>
        <h2 style={{ fontSize: '21px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Our Vision: Full-Stack Autonomous Production
        </h2>
        <p style={{ fontSize: '15px', lineHeight: 1.7, color: 'var(--text-secondary)', margin: 0 }}>
          Daily publishing across YouTube Shorts, Instagram Reels, and TikTok normally demands hours of topic research,
          screenwriting, voice acting, stock sourcing, subtitle timing, thumbnail design, and manual uploading. BangAI unifies
          every step—<strong>AI Templates</strong>, <strong>AI Director</strong>, <strong>Stock Studio</strong>,{' '}
          <strong>Design Studio</strong>, <strong>4K Thumbnail Studio</strong>, <strong>24h Autopilot</strong>, and{' '}
          <strong>REST API v1</strong>—on fault-tolerant serverless and cloud-GPU pipelines so you launch ideas in minutes.
        </p>
      </div>

      {/* Platform Snapshot Bar */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
        gap: '12px',
        marginBottom: '44px'
      }}>
        {stats.map((s) => (
          <div
            key={s.label}
            style={{
              padding: '16px',
              borderRadius: '14px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>{s.value}</div>
            <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', marginTop: '3px' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Architecture Pillars Grid */}
      <div style={{ marginBottom: '44px' }}>
        <h2 style={{ fontSize: '23px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '22px', textAlign: 'center' }}>
          Production Suite & Cloud Architecture
        </h2>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
          gap: '18px'
        }}>
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="saas-card"
                style={{
                  padding: '24px',
                  borderRadius: '16px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: `${item.color}18`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Icon size={20} color={item.color} />
                </div>

                <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  {item.title}
                </h3>

                <p style={{ fontSize: '14px', lineHeight: 1.65, color: 'var(--text-secondary)', margin: 0 }}>
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Core Promises */}
      <section className="saas-card" style={{
        padding: isMobile ? '22px' : '30px',
        borderRadius: '16px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        marginBottom: '44px'
      }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>
          The BangAI Creator Guarantee
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Full Commercial Rights:</strong> Retain ownership and YPP monetization freedom over your rendered videos, thumbnails, and scripts.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Automatic Failed-Job Refunds:</strong> Reserved credits are automatically refunded to your wallet if a downstream render or vision job fails.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Zero Client Key Exposure:</strong> All AI, voice, and vision calls route through server-side vaults; developer API keys are SHA-256 hashed.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Multi-Plan Scalability:</strong> Start free on Free Sandbox (90 welcome credits) and scale seamlessly into Starter, Creator Pro, or Studio Agency.
            </div>
          </div>
        </div>
      </section>

      {/* CTA Launch Box */}
      <div style={{
        textAlign: 'center',
        padding: isMobile ? '30px 20px' : '42px 32px',
        borderRadius: '20px',
        background: 'var(--bg-card)',
        backgroundImage: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(139, 92, 246, 0.06) 100%)',
        border: '1.5px solid rgba(99, 102, 241, 0.28)'
      }}>
        <h2 style={{ fontSize: '23px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px' }}>
          Ready to Build Your Automated Studio?
        </h2>
        <p style={{ fontSize: '15px', color: 'var(--text-secondary)', maxWidth: '540px', margin: '0 auto 22px auto' }}>
          Start with 90 Free Sandbox credits across AI Templates, AI Director, 4K Thumbnails, and Bang AI Chat.
        </p>
        <button
          type="button"
          onClick={handleAction}
          className="btn btn-primary"
          style={{
            padding: '12px 28px',
            fontSize: '15px',
            fontWeight: 700,
            borderRadius: '12px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            cursor: 'pointer'
          }}
        >
          <span>Start Creating Now</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </LegalPageShell>
  );
}
