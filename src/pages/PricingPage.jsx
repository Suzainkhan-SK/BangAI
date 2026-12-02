import React, { useState, useEffect } from 'react';
import {
  Check, Sparkles, Zap, ShieldCheck, ArrowRight, HelpCircle,
  ChevronDown, ChevronUp, CreditCard, Coins, Minus, Tag, X, Lock
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import {
  DEFAULT_PUBLIC_PLANS,
  DEFAULT_TOPUP_PACKS,
  buildPlanFeatureBullets,
  fetchPublicBillingCatalog,
  formatCurrencyPrice
} from '../utils/billingCatalog';

export default function PricingPage({ user, onNavigateToRegister, onNavigateToDashboard, onSelectPlan, onNavigate }) {
  const { isMobile } = useBreakpoint();
  const [isAnnual, setIsAnnual] = useState(true);
  const [currency, setCurrency] = useState('INR');
  const [openFaq, setOpenFaq] = useState(0);
  const [catalog, setCatalog] = useState({
    enforcementMode: 'shadow',
    globalPromoMultiplier: 1,
    plans: DEFAULT_PUBLIC_PLANS,
    topupPacks: DEFAULT_TOPUP_PACKS
  });

  // Live checkout / promo estimator modal
  const [selectedCheckout, setSelectedCheckout] = useState(null); // { itemType: 'plan'|'topup', itemId, name }
  const [promoCode, setPromoCode] = useState('');
  const [estimateResult, setEstimateResult] = useState(null);
  const [estimating, setEstimating] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchPublicBillingCatalog().then((data) => {
      if (mounted && data) {
        setCatalog({
          enforcementMode: data.enforcementMode || 'shadow',
          globalPromoMultiplier: Number(data.globalPromoMultiplier ?? 1),
          plans: Array.isArray(data.plans) && data.plans.length > 0 ? data.plans.filter(p => p.active !== false) : DEFAULT_PUBLIC_PLANS,
          topupPacks: Array.isArray(data.topupPacks) && data.topupPacks.length > 0 ? data.topupPacks : DEFAULT_TOPUP_PACKS
        });
      }
    });
    return () => { mounted = false; };
  }, []);

  const currentPlanId = user?.planId || 'free';

  const runEstimate = async (item, codeOverride = promoCode) => {
    setEstimating(true);
    try {
      const res = await fetch('/.netlify/functions/billing?action=estimate-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemType: item.itemType,
          itemId: item.itemId,
          currency,
          billingCycle: isAnnual ? 'annual' : 'monthly',
          promoCode: codeOverride
        })
      });
      const data = await res.json().catch(() => ({}));
      setEstimateResult(data);
    } catch (err) {
      setEstimateResult({ success: false, error: err.message });
    } finally {
      setEstimating(false);
    }
  };

  const handlePlanSelect = (plan) => {
    audioEngine.playSfx('boom');
    if (onSelectPlan) {
      onSelectPlan(plan.id);
      return;
    }
    if (plan.id === 'free') {
      if (user && onNavigateToDashboard) onNavigateToDashboard();
      else if (onNavigateToRegister) onNavigateToRegister();
      return;
    }
    const item = { itemType: 'plan', itemId: plan.id, name: plan.name };
    setSelectedCheckout(item);
    setEstimateResult(null);
    runEstimate(item, '');
  };

  const handleTopupSelect = (pack) => {
    audioEngine.playSfx('click');
    const item = { itemType: 'topup', itemId: pack.id, name: pack.name };
    setSelectedCheckout(item);
    setEstimateResult(null);
    runEstimate(item, '');
  };

  const comparisonSections = [
    {
      category: 'Bang Credits & AI Generation Quota',
      rows: [
        { name: 'Bang Credits Allowance', free: '90 (Signup)', starter: '350 / mo', pro: '1,350 / mo', agency: '4,200 / mo' },
        { name: 'Unused Credit Rollover', free: false, starter: false, pro: '15% Cap', agency: '25% Cap' },
        { name: 'Top-Up Bonus Credits', free: false, starter: false, pro: '+5% Bonus', agency: '+10% Bonus' },
        { name: 'AI Templates Access', free: '3 Core', starter: 'All 6 Templates', pro: 'All 6 Templates', agency: 'All 6 Templates' },
        { name: 'AI Director Free Story Revisions', free: '3 Revisions', starter: '3 Revisions', pro: '5 Revisions', agency: '99 Revisions' }
      ]
    },
    {
      category: 'Stock Studio, Thumbnails & Design Lab',
      rows: [
        { name: 'Stock Studio Credit Modes', free: 'Bang Credits only', starter: 'Bang Cr + BYOK', pro: 'Bang Cr + BYOK', agency: 'Bang Cr + BYOK' },
        { name: 'BYOK Compute Fee & Monthly Cap', free: 'Locked', starter: '2 Cr · 30/mo', pro: '1 Cr · 100/mo', agency: '0 Cr Free · 200/mo' },
        { name: 'Stock Script Scenes (Paragraphs)', free: 'Max 2 scenes', starter: 'Max 3 scenes', pro: 'Max 6 scenes', agency: 'Max 10 scenes' },
        { name: 'AI Thumbnail Max Resolution', free: '1K Standard', starter: '2K High-Def', pro: '4K Master HD', agency: '4K Master HD' },
        { name: 'Design Studio (Voice / Sub Previews/Day)', free: '5 / 1 (150 ch)', starter: '25 / 5 (350 ch)', pro: '100 / 25 (520 ch)', agency: '300 / 75 (Custom WM)' }
      ]
    },
    {
      category: 'Chat Mode, Autopilot & Developer API',
      rows: [
        { name: 'Chat Daily Messages', free: '10 / day', starter: '50 / day', pro: '250 / day', agency: '1,000 / day (0 Cr overflow)' },
        { name: 'BangAI Fiesta Multi-Model Arena', free: false, starter: false, pro: '3 Models', agency: '5 Models' },
        { name: 'Active 24h Autopilot Slots', free: '0 (Manual only)', starter: '1 Active Slot', pro: '3 Active Slots', agency: '10 Active Slots' },
        { name: 'Developer REST API (/api/v1/*)', free: false, starter: 'Templates & Jobs (5 RPM)', pro: '+Thumbnails & Director (20 RPM)', agency: 'Full + Stock + Chat (60 RPM)' },
        { name: 'HMAC Signed Event Webhooks', free: false, starter: false, pro: false, agency: true }
      ]
    }
  ];

  const faqs = [
    {
      q: 'How do Bang Credits work across different AI studios?',
      a: 'Subscription credits reset monthly (with rollover on Pro & Agency), while Top-Up credit packs never expire and are consumed only after your monthly subscription bucket. If a render fails or times out, reserved credits are automatically refunded.'
    },
    {
      q: 'What is Stock Studio Dual-Mode (Bang Credits vs BYOK)?',
      a: 'Bang API Credits Mode renders using platform system keys (12 Cr EdgeTTS, 22 Cr Paid Voice, +8 Cr per 60s above 90s). Starting on Starter, BYOK Mode lets you connect your own API keys at just 2 Cr (Starter), 1 Cr (Pro), or 0 Cr (Agency) platform fee.'
    },
    {
      q: 'Which plans unlock the Developer REST API (/api/v1/*)?',
      a: 'API access starts directly on the Starter plan (scoped to AI Templates and Job Status polling at 5 RPM). Creator Pro expands access to AI Thumbnails & AI Director (20 RPM), and Studio Agency unlocks all endpoints including Stock Studio, Chat, and signed Webhooks (60 RPM).'
    },
    {
      q: 'Can I preview costs in INR, USD, or USDT?',
      a: 'Yes! Switch between ₹ INR, $ USD, and ₮ USDT above. Automated payment gateway checkout will be enabled in the next rollout; admins can also grant plans or top-ups immediately via Billing Control.'
    }
  ];

  return (
    <div style={{ maxWidth: '1220px', margin: '0 auto', padding: isMobile ? '24px 12px 60px 12px' : '44px 24px 90px 24px' }}>
      {/* HEADER */}
      <div style={{ textAlign: 'center', maxWidth: '800px', margin: isMobile ? '0 auto 28px auto' : '0 auto 44px auto' }}>
        <div className="glow-pill" style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 16px',
          borderRadius: '999px',
          background: 'rgba(255, 79, 0, 0.08)',
          border: '1px solid rgba(255, 79, 0, 0.25)',
          marginBottom: '14px'
        }}>
          <Sparkles size={14} color="var(--accent-primary)" />
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Bang Credits Economy • India & Global Pricing
          </span>
        </div>

        <h1 className="font-display" style={{
          fontSize: 'clamp(26px, 5.5vw, 44px)',
          fontWeight: 900,
          letterSpacing: '-0.03em',
          marginBottom: '14px',
          color: 'var(--text-primary)'
        }}>
          Plans Built for <span className="grad-text">Autonomous Video Scale</span>
        </h1>
        <p style={{ fontSize: isMobile ? '14px' : '15.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          One unified Bang Credits wallet across AI Templates, AI Director, 4K Thumbnail Studio, Design Lab, Chat Arena & Stock Studio — with API access starting on Starter.
        </p>

        {catalog.globalPromoMultiplier !== 1 && (
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            marginTop: '10px',
            padding: '4px 12px',
            borderRadius: '999px',
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#10b981',
            fontSize: '12px',
            fontWeight: 700
          }}>
            <Zap size={13} /> Active Global Credit Multiplier: {catalog.globalPromoMultiplier}x
          </div>
        )}

        {/* Currency + Monthly/Annual Controls */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '24px' }}>
          <div style={{ display: 'inline-flex', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '999px', padding: '4px', gap: '4px' }}>
            {['INR', 'USD', 'USDT'].map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setCurrency(curr); }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  border: 'none',
                  background: currency === curr ? 'var(--accent-primary)' : 'transparent',
                  color: currency === curr ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {curr === 'INR' ? '🇮🇳 ₹ INR' : (curr === 'USD' ? '🇺🇸 $ USD' : '🪙 USDT')}
              </button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '999px', padding: '4px', gap: '4px' }}>
            <button
              type="button"
              onClick={() => { audioEngine.playSfx('click'); setIsAnnual(false); }}
              style={{
                padding: '7px 16px',
                borderRadius: '999px',
                border: 'none',
                background: !isAnnual ? 'var(--accent-primary)' : 'transparent',
                color: !isAnnual ? '#ffffff' : 'var(--text-secondary)',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => { audioEngine.playSfx('click'); setIsAnnual(true); }}
              style={{
                padding: '7px 16px',
                borderRadius: '999px',
                border: 'none',
                background: isAnnual ? 'var(--accent-primary)' : 'transparent',
                color: isAnnual ? '#ffffff' : 'var(--text-secondary)',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <span>Annual</span>
              <span style={{ fontSize: '10px', background: '#10b981', color: '#fff', padding: '2px 7px', borderRadius: '99px', fontWeight: 800 }}>
                SAVE 20%
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 SUBSCRIPTION PLAN CARDS */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(min(270px, 100%), 1fr))',
        gap: isMobile ? '16px' : '20px',
        marginBottom: isMobile ? '40px' : '56px',
        alignItems: 'stretch'
      }}>
        {catalog.plans.map((plan) => {
          const pObj = plan.pricing?.[currency] || plan.pricing?.USD || { monthly: 0, annualMonthly: 0 };
          const priceVal = isAnnual ? Number(pObj.annualMonthly ?? pObj.monthly ?? 0) : Number(pObj.monthly ?? 0);
          const isCurrent = user && currentPlanId === plan.id;
          const bullets = buildPlanFeatureBullets(plan);

          return (
            <div
              key={plan.id}
              className="saas-card"
              style={{
                borderRadius: '22px',
                padding: isMobile ? '22px 18px' : '28px 22px',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: plan.popular ? '2px solid var(--accent-primary)' : (isCurrent ? '2px solid #10b981' : '1px solid var(--border-subtle)'),
                boxShadow: plan.popular ? 'var(--shadow-glow)' : 'var(--shadow-card)',
                background: 'var(--bg-card)'
              }}
            >
              {plan.popular && (
                <div style={{
                  position: 'absolute',
                  top: '-13px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'var(--accent-primary)',
                  color: '#ffffff',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '4px 12px',
                  borderRadius: '99px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em'
                }}>
                  {plan.badge}
                </div>
              )}

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '6px' }}>
                  <h3 className="font-display" style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    {plan.name}
                  </h3>
                  <span style={{
                    fontSize: '10.5px',
                    color: isCurrent ? '#10b981' : 'var(--text-muted)',
                    background: isCurrent ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-pill)',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    fontWeight: 700
                  }}>
                    {isCurrent ? 'CURRENT PLAN' : plan.badge}
                  </span>
                </div>

                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '18px', minHeight: '36px', lineHeight: 1.45 }}>
                  {plan.tagline}
                </p>

                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '20px' }}>
                  <span className="font-display" style={{ fontSize: '36px', fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>
                    {priceVal === 0 ? (currency === 'INR' ? '₹0' : '$0') : formatCurrencyPrice(priceVal, currency)}
                  </span>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                    {priceVal === 0 ? '/forever' : (isAnnual ? '/mo (billed yearly)' : '/month')}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                  {bullets.map((f, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                      <Check size={15} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handlePlanSelect(plan)}
                className={plan.popular ? 'btn-glow' : 'btn-outline'}
                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: '13.5px', fontWeight: 700, marginTop: '24px' }}
              >
                <span>{isCurrent ? 'Open Dashboard' : (plan.id === 'free' ? 'Start Free Sandbox' : `Select ${plan.name}`)}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          );
        })}
      </div>

      {/* PAY-AS-YOU-GO TOP-UP PACKS */}
      <div className="saas-card" style={{ padding: isMobile ? '20px 16px' : '30px', borderRadius: '22px', marginBottom: isMobile ? '40px' : '56px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '20px' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#f59e0b', fontSize: '12px', fontWeight: 800, marginBottom: '4px' }}>
              <Coins size={15} /> NON-EXPIRING TOP-UP BUCKET
            </div>
            <h2 className="font-display" style={{ fontSize: '22px', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
              Bang Credit Booster Packs
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
              Top-Up credits never expire and sit safely alongside your monthly subscription bucket (Pro gets +5% bonus, Agency gets +10% bonus).
            </p>
          </div>
          {user && typeof onNavigate === 'function' && (
            <button type="button" onClick={() => onNavigate('profile')} className="btn-outline" style={{ fontSize: '12.5px', padding: '8px 14px' }}>
              View My Wallet ({user.credits ?? 90} Cr) →
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {catalog.topupPacks.map((pack) => {
            const packPrice = pack.pricing?.[currency] ?? pack.pricing?.USD ?? 0;
            return (
              <div key={pack.id} style={{ padding: '18px', borderRadius: '16px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>{pack.name}</span>
                    <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 7px', borderRadius: '6px', background: 'rgba(255, 79, 0, 0.14)', color: '#ff4f00' }}>
                      {pack.badge}
                    </span>
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, color: '#10b981' }}>
                    +{Number(pack.credits || 0).toLocaleString()} <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-muted)' }}>Credits</span>
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                    {formatCurrencyPrice(packPrice, currency)}
                  </div>
                </div>
                <button type="button" onClick={() => handleTopupSelect(pack)} className="btn-outline" style={{ width: '100%', justifyContent: 'center', padding: '9px', fontSize: '12.5px', fontWeight: 700 }}>
                  <CreditCard size={14} /> Preview Top-Up
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* PROMO & CHECKOUT ESTIMATOR MODAL */}
      {selectedCheckout && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backdropFilter: 'blur(4px)' }}>
          <div className="saas-card" style={{ width: '100%', maxWidth: '480px', padding: '24px', borderRadius: '20px', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', position: 'relative' }}>
            <button type="button" onClick={() => setSelectedCheckout(null)} style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={18} />
            </button>
            <h3 className="font-display" style={{ margin: '0 0 6px 0', fontSize: '19px', fontWeight: 800 }}>
              {selectedCheckout.itemType === 'topup' ? 'Top-Up Credit Pack' : 'Upgrade Plan'}: {selectedCheckout.name}
            </h3>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '0 0 16px 0' }}>
              Apply a promo code to calculate live {currency} totals.
            </p>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder="Enter promo code (e.g. LAUNCH25)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                style={{ flex: 1, padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              <button type="button" disabled={estimating} onClick={() => runEstimate(selectedCheckout, promoCode)} className="btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px', fontWeight: 700 }}>
                <Tag size={14} /> Apply
              </button>
            </div>

            {estimateResult && (
              <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', marginBottom: '16px', fontSize: '13px' }}>
                {estimateResult.success ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span>Total Receivable Credits:</span>
                      <strong style={{ color: '#10b981' }}>{estimateResult.totalCredits?.toLocaleString()} Cr</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span>Payable Amount ({estimateResult.currency}):</span>
                      <strong style={{ fontSize: '16px' }}>{formatCurrencyPrice(estimateResult.finalAmount, estimateResult.currency)}</strong>
                    </div>
                    {estimateResult.appliedPromo && (
                      <div style={{ fontSize: '12px', color: '#10b981', marginTop: '4px' }}>
                        Promo <strong>{estimateResult.appliedPromo.code}</strong> applied: {estimateResult.appliedPromo.discountPercent}% off + {estimateResult.appliedPromo.bonusCredits} bonus Cr
                      </div>
                    )}
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
                      <Lock size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>{estimateResult.message}</span>
                    </div>
                  </>
                ) : (
                  <div style={{ color: '#ef4444' }}>{estimateResult.message || estimateResult.error}</div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setSelectedCheckout(null)} className="btn-outline" style={{ padding: '8px 16px', fontSize: '12.5px' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED FEATURE COMPARISON MATRIX */}
      <div className="saas-card" style={{ padding: isMobile ? '20px 14px' : '32px', borderRadius: '22px', marginBottom: isMobile ? '40px' : '56px' }}>
        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 28px auto' }}>
          <h2 className="font-display" style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '6px' }}>
            Full 4-Tier Capability Breakdown
          </h2>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Synced directly with your live Admin Billing Configuration.
          </p>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '680px' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border-medium)' }}>
                <th style={{ padding: '12px 14px', fontSize: '13.5px', fontWeight: 800, width: '32%' }}>Feature</th>
                <th style={{ padding: '12px 10px', fontSize: '12.5px', fontWeight: 800, textAlign: 'center' }}>Free Sandbox</th>
                <th style={{ padding: '12px 10px', fontSize: '12.5px', fontWeight: 800, textAlign: 'center' }}>Starter</th>
                <th style={{ padding: '12px 10px', fontSize: '12.5px', fontWeight: 800, textAlign: 'center', color: 'var(--accent-primary)' }}>Creator Pro</th>
                <th style={{ padding: '12px 10px', fontSize: '12.5px', fontWeight: 800, textAlign: 'center' }}>Studio Agency</th>
              </tr>
            </thead>
            <tbody>
              {comparisonSections.map((sec, secIdx) => (
                <React.Fragment key={secIdx}>
                  <tr style={{ background: 'var(--bg-input)' }}>
                    <td colSpan={5} style={{ padding: '9px 14px', fontSize: '11.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      {sec.category}
                    </td>
                  </tr>
                  {sec.rows.map((row, rowIdx) => (
                    <tr key={rowIdx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '11px 14px', fontSize: '12.5px', fontWeight: 500 }}>{row.name}</td>
                      {['free', 'starter', 'pro', 'agency'].map((col) => (
                        <td key={col} style={{ padding: '11px 8px', fontSize: '12px', textAlign: 'center', color: col === 'pro' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: col === 'pro' || col === 'agency' ? 600 : 400 }}>
                          {typeof row[col] === 'boolean'
                            ? (row[col] ? <Check size={15} color="#10b981" style={{ margin: '0 auto' }} /> : <Minus size={15} color="var(--text-muted)" style={{ margin: '0 auto' }} />)
                            : row[col]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* FAQ */}
      <div className="saas-card" style={{ padding: isMobile ? '20px 14px' : '32px', borderRadius: '22px' }}>
        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 24px auto' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--accent-primary)', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
            <HelpCircle size={15} /> PRICING & CREDITS FAQ
          </div>
          <h2 className="font-display" style={{ fontSize: '22px', fontWeight: 800, margin: 0 }}>Frequently Asked Questions</h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '820px', margin: '0 auto' }}>
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                onClick={() => { audioEngine.playSfx('click'); setOpenFaq(isOpen ? -1 : idx); }}
                style={{
                  background: isOpen ? 'var(--bg-elevated)' : 'var(--bg-input)',
                  border: `1.5px solid ${isOpen ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                  borderRadius: '14px',
                  padding: '16px 18px',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <h3 style={{ fontSize: '14.5px', fontWeight: 700, color: isOpen ? 'var(--accent-primary)' : 'var(--text-primary)', margin: 0 }}>
                    {faq.q}
                  </h3>
                  {isOpen ? <ChevronUp size={17} color="var(--accent-primary)" /> : <ChevronDown size={17} color="var(--text-muted)" />}
                </div>
                {isOpen && (
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6, marginTop: '10px', marginBottom: 0 }}>
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
