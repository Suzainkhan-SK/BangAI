import React from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';

const LEGAL_NAV_LINKS = [
  { id: 'about', label: 'About BangAI', hash: '#/about' },
  { id: 'privacy', label: 'Privacy Policy', hash: '#/privacy' },
  { id: 'terms', label: 'Terms of Service', hash: '#/terms' },
  { id: 'compliance', label: 'Compliance & Security', hash: '#/compliance' }
];

/** Shared layout shell and legal cross-navigation for BangAI public documentation pages. */
export default function LegalPageShell({
  activeId,
  badgeIcon: BadgeIcon,
  badgeLabel,
  accentColor = '#3b82f6',
  title,
  subtitle,
  centerHero = false,
  onNavigateToLanding,
  onNavigateToDashboard,
  children
}) {
  const { isMobile } = useBreakpoint();

  const handleBack = () => {
    audioEngine.playSfx('click');
    if (onNavigateToLanding) {
      onNavigateToLanding();
    } else if (onNavigateToDashboard) {
      onNavigateToDashboard();
    } else {
      window.location.hash = '';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div style={{
      width: '100%',
      minHeight: 'calc(100vh - var(--nav-h, 58px))',
      background: 'var(--bg-app)',
      color: 'var(--text-primary)',
      paddingTop: isMobile ? '28px' : '48px',
      paddingBottom: '80px',
      position: 'relative',
      overflowY: 'visible'
    }}>
      <div className="container" style={{ maxWidth: '920px' }}>
        <button
          type="button"
          onClick={handleBack}
          className="admin-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 16px',
            borderRadius: '10px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
            marginBottom: '32px'
          }}
        >
          <ArrowLeft size={15} />
          <span>Back to Home</span>
        </button>

        <div style={{ marginBottom: '36px', textAlign: centerHero ? 'center' : 'left' }}>
          {badgeLabel && (
            <div className="glow-pill" style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 16px',
              borderRadius: '999px',
              background: `${accentColor}14`,
              border: `1px solid ${accentColor}40`,
              marginBottom: '16px'
            }}>
              {BadgeIcon && <BadgeIcon size={14} color={accentColor} />}
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                color: accentColor,
                letterSpacing: '0.05em',
                textTransform: 'uppercase'
              }}>
                {badgeLabel}
              </span>
            </div>
          )}

          <h1 className="font-display" style={{
            fontSize: centerHero ? 'clamp(32px, 5.5vw, 48px)' : 'clamp(30px, 5vw, 42px)',
            fontWeight: 800,
            letterSpacing: '-0.03em',
            marginBottom: '14px',
            color: 'var(--text-primary)'
          }}>
            {title}
          </h1>

          {subtitle && (
            <div style={{
              fontSize: centerHero ? '16.5px' : '14.5px',
              color: 'var(--text-secondary)',
              maxWidth: centerHero ? '740px' : 'none',
              margin: centerHero ? '0 auto' : 0,
              lineHeight: 1.65
            }}>
              {subtitle}
            </div>
          )}
        </div>

        {children}

        {/* Shared Legal Document Cross-Links Footer */}
        <div style={{
          marginTop: '48px',
          padding: isMobile ? '20px' : '24px 28px',
          borderRadius: '16px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            {LEGAL_NAV_LINKS.map((item) => {
              const isActive = item.id === activeId;
              return (
                <a
                  key={item.id}
                  href={item.hash}
                  onClick={() => {
                    audioEngine.playSfx('click');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    fontWeight: isActive ? 700 : 600,
                    textDecoration: 'none',
                    color: isActive ? accentColor : 'var(--text-secondary)',
                    background: isActive ? `${accentColor}14` : 'var(--bg-app)',
                    border: isActive ? `1px solid ${accentColor}44` : '1px solid var(--border-subtle)'
                  }}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <a
            href="mailto:support@bangai.netlify.app"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              textDecoration: 'none'
            }}
          >
            <Mail size={14} color={accentColor} />
            <span>support@bangai.netlify.app</span>
          </a>
        </div>
      </div>
    </div>
  );
}
