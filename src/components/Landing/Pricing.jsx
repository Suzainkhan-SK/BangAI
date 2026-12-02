import React, { useState, useEffect } from 'react';
import { Check, Sparkles, ArrowRight } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import {
  DEFAULT_PUBLIC_PLANS,
  buildPlanFeatureBullets,
  fetchPublicBillingCatalog,
  formatCurrencyPrice
} from '../../utils/billingCatalog';

export default function Pricing({ onSelectPlan }) {
  const { isMobile } = useBreakpoint();
  const [isYearly, setIsYearly] = useState(true);
  const [currency, setCurrency] = useState('INR');
  const [plans, setPlans] = useState(DEFAULT_PUBLIC_PLANS);

  useEffect(() => {
    let mounted = true;
    fetchPublicBillingCatalog().then((cat) => {
      if (mounted && Array.isArray(cat?.plans) && cat.plans.length > 0) {
        setPlans(cat.plans.filter(p => p.active !== false));
      }
    });
    return () => { mounted = false; };
  }, []);

  return (
    <section id="pricing" style={{
      paddingTop: isMobile ? '48px' : '80px',
      paddingBottom: isMobile ? '48px' : '80px',
      borderTop: '1px solid var(--border-subtle)'
    }}>
      <div className="container">
        {/* Header */}
        <div style={{ textAlign: 'center', maxWidth: '680px', margin: '0 auto 36px auto' }}>
          <span className="badge badge-brand" style={{ marginBottom: '12px' }}>
            <Sparkles size={13} />
            <span>Flexible Bang Credits • Global & India Pricing</span>
          </span>
          <h2 className="font-display" style={{
            fontSize: 'clamp(26px, 5vw, 38px)',
            fontWeight: 800,
            letterSpacing: '-0.02em',
            marginBottom: '14px',
            color: 'var(--text-primary)'
          }}>
            Simple, Transparent Plans for Every Creator
          </h2>
          <p style={{ fontSize: isMobile ? '14px' : '16px', color: 'var(--text-secondary)' }}>
            Start free with 90 welcome Bang Credits. Upgrade for Autopilot channels, 4K Thumbnails, BYOK Stock Studio & Developer API access.
          </p>

          {/* Currency + Billing Cycle Switchers */}
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '24px' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              background: 'var(--bg-input)',
              padding: '4px',
              borderRadius: '12px',
              border: '1px solid var(--border-subtle)'
            }}>
              {['INR', 'USD', 'USDT'].map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setCurrency(curr); }}
                  style={{
                    background: currency === curr ? 'var(--accent-primary)' : 'transparent',
                    color: currency === curr ? '#ffffff' : 'var(--text-secondary)',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {curr === 'INR' ? '₹ INR' : (curr === 'USD' ? '$ USD' : '₮ USDT')}
                </button>
              ))}
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--bg-input)',
              padding: '4px 6px',
              borderRadius: '12px',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setIsYearly(false); }}
                style={{
                  background: !isYearly ? 'var(--grad-primary)' : 'transparent',
                  color: !isYearly ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 14px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setIsYearly(true); }}
                style={{
                  background: isYearly ? 'var(--grad-primary)' : 'transparent',
                  color: isYearly ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 14px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span>Annual</span>
                <span style={{ background: '#10b981', color: '#fff', fontSize: '10px', padding: '2px 6px', borderRadius: '5px', fontWeight: 800 }}>
                  SAVE 20%
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 4-Tier Pricing Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(265px, 100%), 1fr))',
          gap: isMobile ? '16px' : '20px',
          alignItems: 'stretch',
          maxWidth: '1220px',
          margin: '0 auto'
        }}>
          {plans.map((plan) => {
            const pObj = plan.pricing?.[currency] || plan.pricing?.USD || { monthly: 0, annualMonthly: 0 };
            const unitPrice = isYearly ? Number(pObj.annualMonthly ?? pObj.monthly ?? 0) : Number(pObj.monthly ?? 0);
            const bullets = buildPlanFeatureBullets(plan);
            return (
              <div
                key={plan.id}
                className="saas-card"
                style={{
                  padding: isMobile ? '22px 18px' : '26px 22px',
                  borderRadius: '22px',
                  border: plan.popular ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: 'var(--bg-card)',
                  boxShadow: plan.popular ? 'var(--shadow-glow)' : 'var(--shadow-card)',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                {plan.popular && (
                  <div style={{
                    position: 'absolute',
                    top: '-12px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'var(--grad-primary)',
                    color: '#ffffff',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    padding: '3px 12px',
                    borderRadius: '20px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em'
                  }}>
                    {plan.badge}
                  </div>
                )}

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>{plan.name}</h3>
                    {!plan.popular && (
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: 700 }}>{plan.badge}</span>
                    )}
                  </div>

                  <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '18px', minHeight: '38px' }}>
                    {plan.tagline}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '20px' }}>
                    <span style={{ fontSize: '36px', fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>
                      {unitPrice === 0 ? (currency === 'INR' ? '₹0' : '$0') : formatCurrencyPrice(unitPrice, currency)}
                    </span>
                    <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                      {unitPrice === 0 ? '/forever' : '/month'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
                    {bullets.map((feat, fIdx) => (
                      <div key={fIdx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                        <Check size={15} color="#38bdf8" style={{ marginTop: '2px', flexShrink: 0 }} />
                        <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playSfx('boom');
                    if (onSelectPlan) onSelectPlan(plan);
                  }}
                  className={plan.popular ? 'btn-glow' : 'btn-outline'}
                  style={{ width: '100%', justifyContent: 'center', padding: '11px 16px', fontSize: '13.5px', fontWeight: 700, borderRadius: '12px' }}
                >
                  <span>{plan.id === 'free' ? 'Start Free Sandbox' : `Choose ${plan.name}`}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
