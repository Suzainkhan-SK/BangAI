import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useBreakpoint } from '../../hooks/useMediaQuery';

export default function Footer({ onNavigate }) {
  const { isMobile } = useBreakpoint();

  const handleLink = (e, view) => {
    e.preventDefault();
    if (onNavigate) onNavigate(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer style={{ background: 'var(--bg-surface)', paddingTop: isMobile ? '44px' : '64px', paddingBottom: '36px' }}>
      <div className="container" style={{ maxWidth: '1180px' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1.5fr 1fr 1fr 1fr',
          gap: '32px',
          marginBottom: '44px'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <span className="font-display" style={{ fontSize: '18px', fontWeight: 900, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                Bang<span style={{ color: '#ff4f00' }}>AI</span>
              </span>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '280px', margin: '0 0 14px' }}>
              Autonomous AI Video & Publishing Studio: Templates, AI Director, Stock Studio, 4K Thumbnails & Developer API.
            </p>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '11.5px', fontWeight: 600, color: '#10b981', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', padding: '5px 10px', borderRadius: '99px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
              <span>Cloud Workers & API v1 Active</span>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>Product</div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '13px' }}>
              {[
                { label: 'AI Templates', view: 'templates' },
                { label: 'Stock Studio', view: 'basic-templates' },
                { label: 'Thumbnail Studio', view: 'thumbnails' },
                { label: 'Plans & Pricing', view: 'pricing' }
              ].map(l => (
                <li key={l.view}>
                  <a href={`#/${l.view}`} onClick={(e) => handleLink(e, l.view)} style={{ color: 'var(--text-secondary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: '28px', padding: '3px 0' }}>{l.label}</a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>Developers</div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '13px' }}>
              {[
                { label: 'REST API v1 Hub', view: 'api' },
                { label: 'Documentation (/docs)', view: 'docs' },
                { label: 'Credit Wallet', view: 'wallet' },
                { label: 'Studio Settings', view: 'settings' },
                { label: 'Profile & OAuth', view: 'profile' }
              ].map(l => (
                <li key={l.view}>
                  <a href={`#/${l.view}`} onClick={(e) => handleLink(e, l.view)} style={{ color: 'var(--text-secondary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: '28px', padding: '3px 0' }}>
                    <span>{l.label}</span>
                    <ArrowUpRight size={11} />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>Legal</div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '13px' }}>
              {[
                { label: 'About BangAI', view: 'about' },
                { label: 'Privacy Policy', view: 'privacy' },
                { label: 'Terms of Service', view: 'terms' },
                { label: 'Compliance & Security', view: 'compliance' }
              ].map(l => (
                <li key={l.view}>
                  <a href={`#/${l.view}`} onClick={(e) => handleLink(e, l.view)} style={{ color: 'var(--text-secondary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: '28px', padding: '3px 0' }}>{l.label}</a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div style={{ paddingTop: '20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
          <span>© 2026 BangAI Studio. All rights reserved.</span>
          <span>Powered by Bang Credits Dual-Bucket Economy</span>
        </div>
      </div>
    </footer>
  );
}
