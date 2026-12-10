import React from 'react';
import {
  ShieldCheck,
  Film,
  Mic2,
  Music,
  Type,
  Sparkles,
  Award,
  FileCheck,
  Layers,
  Lock,
  KeyRound,
  Coins,
  Image as ImageIcon
} from 'lucide-react';
import { useBreakpoint } from '../hooks/useMediaQuery';
import LegalPageShell from '../components/Layout/LegalPageShell';

export default function CompliancePage({ onNavigateToLanding, onNavigateToDashboard }) {
  const { isMobile } = useBreakpoint();

  const cardStyle = {
    padding: isMobile ? '20px' : '28px',
    borderRadius: '16px',
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    marginBottom: '28px'
  };

  const licenses = [
    {
      title: 'Autonomous AI Templates (8 Live Pipelines)',
      provider: 'De Novo 4-Scene & 5-Scene Narrative Architecture',
      icon: Layers,
      color: '#8b5cf6',
      badge: 'YPP Monetization Safe',
      description:
        'All 8 live workflows—World Mysteries, What Actually Happens [3D Simulation] (45s English), Last 24 Hours, 3-AM Horror, Time Travel Influencer, Ghar Ki Kahani [Hindi], Islamic Stories [Hindi] (75s), and Islamic Stories 60s [Hindi]—construct original transformative scripts with anti-repeat story tracking and Sacred Guard source validation.'
    },
    {
      title: 'AI Director & 4K Thumbnail Vision',
      provider: 'Bang AI Visual & Prompt Architecture',
      icon: ImageIcon,
      color: '#ff4f00',
      badge: '100% Commercial Ownership',
      description:
        'Video scenes rendered through AI Director and 1K–4K Text-to-Image / Image-to-Image thumbnails generated via Thumbnail Studio belong to you for commercial YouTube, TikTok, Reels, client campaigns, and brand publishing with zero royalties.'
    },
    {
      title: 'Licensed Stock Footage & Hybrid B-Roll',
      provider: 'Pexels & Pixabay Commercial API Licenses',
      icon: Film,
      color: '#3b82f6',
      badge: 'Royalty-Free Commercial',
      description:
        'Visual b-roll assembled via Stock Studio originates from commercial stock media APIs cleared for worldwide commercial distribution, modification, and social monetization alongside your own BYOK keys.'
    },
    {
      title: 'Neural Speech & Broadcast Voiceovers',
      provider: 'Bang AI HD Studio Voice Engines',
      icon: Mic2,
      color: '#06b6d4',
      badge: 'Broadcast Cleared',
      description:
        'Studio narration across Design Studio, Stock Studio, and AI Templates pairs commercial speech pipelines with dynamic pacing and multi-language Hindi/English delivery cleared for creator monetization.'
    },
    {
      title: 'Typography & Kinetic Subtitles',
      provider: 'SIL Open Font License (OFL) & Devanagari Unicode',
      icon: Type,
      color: '#10b981',
      badge: 'Permissive Commercial Use',
      description:
        'Animated word-by-word and progressive subtitles (supporting Latin scripts plus Devanagari Hindi Unicode rendering) rely on permissive SIL OFL and Google Font standards free from per-view licensing fees.'
    },
    {
      title: 'Soundtracks & Dynamic Speech Ducking',
      provider: 'Curated Royalty-Free Audio Stems (-18dB Mixing)',
      icon: Music,
      color: '#f59e0b',
      badge: 'Content ID Safe',
      description:
        'Included background music stems are royalty-free tracks mixed with automated voice ducking so speech clarity stays crisp without unexpected third-party Content ID claims.'
    }
  ];

  const securityControls = [
    {
      icon: Lock,
      color: '#10b981',
      title: 'Zero-Leak Server Key Vaults',
      text: 'Upstream LLM, vision, voice, and video vendor keys reside exclusively inside MongoDB Atlas vaults behind Netlify Serverless Functions—never bundled into browser JavaScript.'
    },
    {
      icon: KeyRound,
      color: '#6366f1',
      title: 'SHA-256 Developer Keys & OAuth Isolation',
      text: 'REST API v1 keys (/api/v1/*) are stored solely as one-way SHA-256 hashes with scope and RPM limits; Google OAuth YouTube/Sheet tokens stay bound strictly to your user ID and purge on Disconnect.'
    },
    {
      icon: Coins,
      color: '#f59e0b',
      title: 'Atomic Idempotent Credit Ledger',
      text: 'Every deduction and automatic failed-job refund executes atomically via immutable credit_transactions records keyed by unique referenceId tokens to prevent double charges.'
    },
    {
      icon: ShieldCheck,
      color: '#3b82f6',
      title: 'Encrypted Transport & Account Control',
      text: 'All traffic enforces HTTPS/TLS 1.3 and HMAC-SHA256 JWT authentication. Profile provides instant self-service JSON Data Export, OAuth Disconnect, and hard Account Deletion.'
    }
  ];

  return (
    <LegalPageShell
      activeId="compliance"
      badgeIcon={Award}
      badgeLabel="Compliance, Licensing & Security • Updated Dec 2026"
      accentColor="#10b981"
      title="Compliance, Commercial Rights & Security"
      subtitle={
        <>
          <strong>Last Updated:</strong> December 2, 2026 — Commercial copyright clearance, YouTube monetization safety,
          synthetic media transparency, and BangAI platform security architecture.
        </>
      }
      onNavigateToLanding={onNavigateToLanding}
      onNavigateToDashboard={onNavigateToDashboard}
    >
      {/* Guaranteed Commercial Freedom Card */}
      <div style={{
        padding: '24px',
        borderRadius: '16px',
        background: 'rgba(16, 185, 129, 0.06)',
        border: '1.5px solid rgba(16, 185, 129, 0.28)',
        marginBottom: '32px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <FileCheck size={22} color="#10b981" />
          <h3 style={{ fontSize: '17px', fontWeight: 700, color: '#10b981', margin: 0 }}>
            Official Commercial Clearance & White-Label Ownership
          </h3>
        </div>
        <p style={{ fontSize: '14px', lineHeight: 1.65, color: 'var(--text-secondary)', margin: 0 }}>
          Outputs created inside BangAI—including AI Templates, AI Director videos, Stock Studio renders, and 4K Thumbnails—are
          white-label transformative works. You hold full commercial rights to publish, monetize, sponsor, or license finished
          MP4 and image exports worldwide with zero ongoing royalty fees owed to BangAI.
        </p>
      </div>

      {/* Asset License Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
        gap: '18px',
        marginBottom: '36px'
      }}>
        {licenses.map((item) => {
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
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: `${item.color}18`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Icon size={18} color={item.color} />
                </div>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: `${item.color}18`,
                  color: item.color,
                  border: `1px solid ${item.color}35`,
                  whiteSpace: 'nowrap'
                }}>
                  {item.badge}
                </span>
              </div>

              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                  {item.title}
                </h3>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {item.provider}
                </div>
              </div>

              <p style={{ fontSize: '13.5px', lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>
                {item.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Platform Security Architecture */}
      <section className="saas-card" style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
          <Sparkles size={18} color="#3b82f6" />
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            Platform Security & Infrastructure Controls
          </h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '14px' }}>
          {securityControls.map((ctrl) => {
            const CtrlIcon = ctrl.icon;
            return (
              <div
                key={ctrl.title}
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  background: 'var(--bg-app)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <CtrlIcon size={16} color={ctrl.color} />
                  <strong style={{ fontSize: '14px', color: 'var(--text-primary)' }}>{ctrl.title}</strong>
                </div>
                <p style={{ fontSize: '13px', lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>
                  {ctrl.text}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Avoiding Reused Content on YouTube */}
      <section className="saas-card" style={cardStyle}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
          How BangAI Supports YouTube Partner Program Originality Standards
        </h2>
        <p style={{ fontSize: '14px', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
          YouTube evaluates monetization eligibility around genuine creative commentary and transformative production rather than repetitive automation.
          BangAI builds transformative originality directly into each pipeline:
        </p>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px', marginBottom: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
          <li>
            <strong style={{ color: 'var(--text-primary)' }}>Original Multi-Scene Screenplays:</strong> Every 4-scene (60s) and 5-scene (75s+) script is crafted de novo with unique hooks and anti-repeat story tracking.
          </li>
          <li>
            <strong style={{ color: 'var(--text-primary)' }}>Dynamic Visual Pacing:</strong> Scene cuts, motion framing, and b-roll transitions shift cleanly across scenes to avoid static looping slideshows.
          </li>
          <li>
            <strong style={{ color: 'var(--text-primary)' }}>Synchronized Kinetic Subtitles:</strong> Custom word-by-word and progressive typography enhances viewer retention and accessibility.
          </li>
          <li>
            <strong style={{ color: 'var(--text-primary)' }}>Multi-Track Audio Mastering:</strong> Balanced voice synthesis paired with -18dB ducked royalty-free stems delivers broadcast-clean audio.
          </li>
        </ul>
      </section>

      {/* YouTube Synthetic & AI Content Disclosure Guidance */}
      <section className="saas-card" style={cardStyle}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
          YouTube Synthetic & Generative AI Disclosure Compliance
        </h2>
        <p style={{ fontSize: '14px', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
          YouTube requires creators to disclose realistic altered or synthetic media. BangAI streamlines compliance at publish time:
        </p>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px', marginBottom: 0, fontSize: '14px', color: 'var(--text-secondary)' }}>
          <li>
            <strong style={{ color: 'var(--text-primary)' }}>Official Altered-Content Flagging:</strong> Automated YouTube uploads support YouTube&apos;s official <code>containsSyntheticMedia</code> declaration flag where applicable.
          </li>
          <li>
            <strong style={{ color: 'var(--text-primary)' }}>Monetization Compatibility:</strong> Properly disclosed synthetic creative storytelling remains fully eligible for YouTube Partner Program monetization.
          </li>
        </ul>
      </section>

      {/* Safe Creator Practices */}
      <section className="saas-card" style={{ ...cardStyle, marginBottom: 0 }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Best Practices for Strike-Free Publishing
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          <p style={{ margin: 0 }}>
            1. <strong>Avoid Third-Party Copyrighted Audio or Lyrics:</strong> Do not paste copyrighted song lyrics, movie scripts, or proprietary brand footage into prompts.
          </p>
          <p style={{ margin: 0 }}>
            2. <strong>Preview Before Public Publishing:</strong> Review scripts, subtitles, cultural/religious accuracy, and audio levels (or upload Unlisted/Private first) before setting Public.
          </p>
          <p style={{ margin: 0 }}>
            3. <strong>Follow Platform Community Guidelines:</strong> Ensure custom topics and thumbnails comply with YouTube, Instagram, and TikTok policies.
          </p>
        </div>
      </section>
    </LegalPageShell>
  );
}
