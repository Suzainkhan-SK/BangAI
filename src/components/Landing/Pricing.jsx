import React, { useState, useEffect } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { useBreakpoint } from '../../hooks/useMediaQuery';
import {
  DEFAULT_PUBLIC_PLANS,
  buildPlanFeatureBullets,
  fetchPublicBillingCatalog,
  formatCurrencyPrice
} from '../../utils/billingCatalog';
import { ScrollReveal } from './ScrollReveal';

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
    <section id="pricing" style={{ paddingTop: isMobile ? '52px' : '88px', paddingBottom: isMobile ? '52px' : '88px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="container" style={{ maxWidth: '1180px' }}>
        <ScrollReveal>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', marginBottom: '36px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#ff6d2b', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
                PRICING
              </div>
              <h2 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 38px)', fontWeight: 800, letterSpacing: '-0.025em', margin: '0 0 8px' }}>
                Start Free with 90 Welcome Credits
              </h2>
              <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', margin: 0 }}>
                Upgrade seamlessly as you unlock 24h Autopilots, BYOK Stock Studio & Developer API keys.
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
                      padding: '6px 12px', borderRadius: '99px', border: 'none', cursor: 'pointer',
                      fontSize: '11.5px', fontWeight: 700,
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
                    padding: '6px 12px', borderRadius: '99px', border: 'none', cursor: 'pointer', fontSize: '11.5px', fontWeight: 700,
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
                    padding: '6px 12px', borderRadius: '99px', border: 'none', cursor: 'pointer', fontSize: '11.5px', fontWeight: 700,
                    background: isYearly ? 'var(--text-primary)' : 'transparent',
                    color: isYearly ? 'var(--bg-app)' : 'var(--text-secondary)'
                  }}
                >
                  Annual -20%
                </button>
              </div>
            </div>
          </div>
        </ScrollReveal>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
          {plans.map((p, idx) => {
            const pObj = p.pricing?.[currency] || p.pricing?.USD || { monthly: 0, annualMonthly: 0 };
            const val = isYearly ? Number(pObj.annualMonthly ?? pObj.monthly ?? 0) : Number(pObj.monthly ?? 0);
            const bullets = buildPlanFeatureBullets(p);
            const hl = Boolean(p.popular);

            return (
              <ScrollReveal key={p.id} delay={idx * 65}>
                <div style={{
                  background: hl ? 'linear-gradient(180deg, rgba(255,79,0,0.08) 0%, var(--bg-card) 45%)' : 'var(--bg-card)',
                  border: `1.5px solid ${hl ? '#ff4f00' : 'var(--border-subtle)'}`,
                  borderRadius: '18px', padding: '24px 20px', height: '100%',
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '18px'
                }}>
                  <div>
                    <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.06em', color: hl ? '#ff6d2b' : 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                      {p.badge || p.id}
                    </div>
                    <h3 className="font-display" style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 6px' }}>{p.name}</h3>
                    <div style={{ fontSize: '32px', fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--text-primary)' }}>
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
                    className={hl ? 'btn-glow' : 'btn-outline'}
                    style={{ width: '100%', padding: '10px 14px', fontSize: '13px', fontWeight: 700, justifyContent: 'center', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <span>{p.id === 'free' ? 'Start With 90 Cr' : `Choose ${p.name}`}</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
