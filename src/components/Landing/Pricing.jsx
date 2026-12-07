import React, { useState, useEffect } from 'react';
import { Check, ArrowRight, Sparkles } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import {
  DEFAULT_PUBLIC_PLANS,
  DEFAULT_TOPUP_PACKS,
  buildPlanFeatureBullets,
  fetchPublicBillingCatalog,
  formatCurrencyPrice
} from '../../utils/billingCatalog';
import { SpotlightCard } from './useLandingMotion';

export default function Pricing({ onSelectPlan }) {
  const { isMobile } = useBreakpoint();
  const [isYearly, setIsYearly] = useState(true);
  const [currency, setCurrency] = useState('INR');
  const [plans, setPlans] = useState(DEFAULT_PUBLIC_PLANS);
  const [topupPacks, setTopupPacks] = useState(DEFAULT_TOPUP_PACKS);

  useEffect(() => {
    let mounted = true;
    fetchPublicBillingCatalog().then((cat) => {
      if (!mounted) return;
      if (Array.isArray(cat?.plans) && cat.plans.length > 0) {
        setPlans(cat.plans.filter((p) => p.active !== false));
      }
      if (Array.isArray(cat?.topupPacks) && cat.topupPacks.length > 0) {
        setTopupPacks(cat.topupPacks);
      }
    });
    return () => { mounted = false; };
  }, []);

  return (
    <section id="pricing" className="landing-section">
      <div className="container" style={{ maxWidth: '1200px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '36px' }}>
          <div>
            <div className="landing-eyebrow">[08] // DUAL-BUCKET PRICING</div>
            <h2 className="font-display" style={{ fontSize: 'clamp(28px, 4.5vw, 40px)', fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 8px', color: 'var(--text-primary)' }}>
              Start Free With 90 Welcome Credits
            </h2>
            <p style={{ fontSize: '15px', color: 'var(--text-secondary)', margin: 0 }}>
              Scale cleanly across INR, USD, or USDT with rollover credits &amp; permanent pay-as-you-go Top-Up reserves.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '99px', padding: '3px' }}>
              {['INR', 'USD', 'USDT'].map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setCurrency(curr); }}
                  style={{
                    padding: '6px 13px',
                    borderRadius: '99px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    background: currency === curr ? 'var(--text-primary)' : 'transparent',
                    color: currency === curr ? 'var(--bg-app)' : 'var(--text-secondary)'
                  }}
                >
                  {curr}
                </button>
              ))}
            </div>
            <div style={{ display: 'inline-flex', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '99px', padding: '3px' }}>
              <button
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setIsYearly(false); }}
                style={{
                  padding: '6px 13px',
                  borderRadius: '99px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  background: !isYearly ? 'var(--text-primary)' : 'transparent',
                  color: !isYearly ? 'var(--bg-app)' : 'var(--text-secondary)'
                }}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setIsYearly(true); }}
                style={{
                  padding: '6px 13px',
                  borderRadius: '99px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  background: isYearly ? 'var(--text-primary)' : 'transparent',
                  color: isYearly ? 'var(--bg-app)' : 'var(--text-secondary)'
                }}
              >
                Annual -20%
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(255px, 1fr))', gap: '16px', marginBottom: '26px' }}>
          {plans.map((p) => {
            const pObj = p.pricing?.[currency] || p.pricing?.USD || { monthly: 0, annualMonthly: 0 };
            const val = isYearly ? Number(pObj.annualMonthly ?? pObj.monthly ?? 0) : Number(pObj.monthly ?? 0);
            const bullets = buildPlanFeatureBullets(p);
            const hl = Boolean(p.popular);

            return (
              <SpotlightCard
                key={p.id}
                tilt={!isMobile}
                style={{
                  background: hl ? 'linear-gradient(180deg, rgba(255,79,0,0.09) 0%, var(--bg-card) 45%)' : 'var(--bg-card)',
                  border: `1.5px solid ${hl ? '#ff4f00' : 'var(--border-subtle)'}`,
                  padding: '24px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '18px'
                }}
              >
                <div style={{ position: 'relative', zIndex: 1 }}>
                  <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.07em', color: hl ? '#ff6d2b' : 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    {p.badge || p.id}
                  </div>
                  <h3 className="font-display" style={{ fontSize: '21px', fontWeight: 800, margin: '0 0 6px', color: 'var(--text-primary)' }}>{p.name}</h3>
                  <div style={{ fontSize: '34px', fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--text-primary)' }}>
                    {formatCurrencyPrice(val, currency)}
                    <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-muted)' }}>
                      {val === 0 ? ' · one-time' : ' / mo'}
                    </span>
                  </div>
                  <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '14px 0' }} />
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {bullets.map((b, i) => (
                      <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        <Check size={14} color={hl ? '#ff6d2b' : '#10b981'} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan?.(p.id)}
                  className={hl ? 'landing-btn-primary' : 'btn-outline'}
                  style={{ position: 'relative', zIndex: 1, width: '100%', padding: '11px 14px', fontSize: '13px', fontWeight: 700, justifyContent: 'center' }}
                >
                  <span>{p.id === 'free' ? 'Start With 90 Cr' : `Choose ${p.name}`}</span>
                  <ArrowRight size={14} />
                </button>
              </SpotlightCard>
            );
          })}
        </div>

        {/* Non-Expiring Top-Up Packs Strip */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '16px',
          padding: isMobile ? '14px' : '16px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
            <Sparkles size={15} color="#ff6d2b" />
            <span>Need extra burst credits? Permanent Top-Up packs never expire:</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {topupPacks.map((pk) => {
              const price = pk.pricing?.[currency] ?? pk.pricing?.USD ?? 0;
              return (
                <button
                  key={pk.id}
                  type="button"
                  onClick={() => onSelectPlan?.(pk.id)}
                  className="landing-code-badge"
                  style={{ cursor: 'pointer', color: 'var(--text-primary)' }}
                >
                  {pk.name}: {pk.credits.toLocaleString()} Cr · {formatCurrencyPrice(price, currency)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
