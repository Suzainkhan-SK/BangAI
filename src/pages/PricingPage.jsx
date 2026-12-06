import React, { useState, useEffect } from 'react';
import {
  Check, Sparkles, Zap, ArrowRight, HelpCircle, ChevronDown,
  ChevronUp, Coins, Minus, Tag, X, Wallet
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken } from '../utils/authClient';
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

  // Live checkout & promo estimator modal
  const [selectedCheckout, setSelectedCheckout] = useState(null);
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
  const currentUserPlanObj = catalog.plans.find(p => p.id === currentPlanId);
  const userTopupBonusPct = Number(currentUserPlanObj?.topupBonusPercent || 0);

  const runEstimate = async (item, codeOverride = promoCode) => {
    setEstimating(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/.netlify/functions/billing?action=estimate-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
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
    setPromoCode('');
    setEstimateResult(null);
    runEstimate(item, '');
  };

  const handleTopupSelect = (pack) => {
    audioEngine.playSfx('click');
    const item = { itemType: 'topup', itemId: pack.id, name: pack.name };
    setSelectedCheckout(item);
    setPromoCode('');
    setEstimateResult(null);
    runEstimate(item, '');
  };

  const planById = Object.fromEntries(catalog.plans.map(p => [p.id, p]));
  const pFree = planById.free || DEFAULT_PUBLIC_PLANS[0];
  const pStarter = planById.starter || DEFAULT_PUBLIC_PLANS[1];
  const pPro = planById.pro || DEFAULT_PUBLIC_PLANS[2];
  const pAgency = planById.agency || DEFAULT_PUBLIC_PLANS[3];

  const comparisonSections = [
    {
      category: 'Bang Credits & Allowance',
      rows: [
        {
          name: 'Credits Included',
          free: `${pFree.signupBonusCredits ?? 90} Welcome`,
          starter: `${(pStarter.monthlyCredits ?? 350).toLocaleString()} / mo`,
          pro: `${(pPro.monthlyCredits ?? 1350).toLocaleString()} / mo`,
          agency: `${(pAgency.monthlyCredits ?? 4200).toLocaleString()} / mo`
        },
        {
          name: 'Monthly Rollover',
          free: false,
          starter: pStarter.rolloverPercent ? `${pStarter.rolloverPercent}% Cap` : false,
          pro: pPro.rolloverPercent ? `${pPro.rolloverPercent}% Cap` : false,
          agency: pAgency.rolloverPercent ? `${pAgency.rolloverPercent}% Cap` : false
        },
        {
          name: 'Top-Up Loyalty Bonus',
          free: false,
          starter: pStarter.topupBonusPercent ? `+${pStarter.topupBonusPercent}%` : false,
          pro: pPro.topupBonusPercent ? `+${pPro.topupBonusPercent}%` : false,
          agency: pAgency.topupBonusPercent ? `+${pAgency.topupBonusPercent}%` : false
        },
        {
          name: 'AI Templates Library',
          free: `${(pFree.templatesAllowed || []).includes('all') ? 'All 7' : `${(pFree.templatesAllowed || []).length} Starter`}`,
          starter: (pStarter.templatesAllowed || []).includes('all') ? 'All 7 Unlocked' : `${(pStarter.templatesAllowed || []).length}`,
          pro: 'All 7 Unlocked',
          agency: 'All 7 Unlocked'
        },
        {
          name: 'AI Director Free Revisions',
          free: `${pFree.director?.maxFreeRevisions ?? 3} Revisions`,
          starter: `${pStarter.director?.maxFreeRevisions ?? 3} Revisions`,
          pro: `${pPro.director?.maxFreeRevisions ?? 5} Revisions`,
          agency: `${pAgency.director?.maxFreeRevisions ?? 99} Revisions`
        }
      ]
    },
    {
      category: 'Stock Studio, Thumbnails & Design Lab',
      rows: [
        {
          name: 'Stock Studio BYOK Fee & Cap',
          free: pFree.stockStudio?.allowByok ? `${pFree.stockStudio.byokFeePerRender} Cr · ${pFree.stockStudio.byokMonthlyCap}/mo` : 'Bang Credits only',
          starter: pStarter.stockStudio?.allowByok ? `${pStarter.stockStudio.byokFeePerRender} Cr · ${pStarter.stockStudio.byokMonthlyCap}/mo` : 'Locked',
          pro: pPro.stockStudio?.allowByok ? `${pPro.stockStudio.byokFeePerRender} Cr · ${pPro.stockStudio.byokMonthlyCap}/mo` : 'Locked',
          agency: pAgency.stockStudio?.allowByok ? `${Number(pAgency.stockStudio.byokFeePerRender || 0) === 0 ? '0 Cr Free' : `${pAgency.stockStudio.byokFeePerRender} Cr`} · ${pAgency.stockStudio.byokMonthlyCap}/mo` : 'Locked'
        },
        {
          name: 'Max Stock Scenes (Paragraphs)',
          free: `Max ${pFree.stockStudio?.maxParagraphs ?? 2}`,
          starter: `Max ${pStarter.stockStudio?.maxParagraphs ?? 3}`,
          pro: `Max ${pPro.stockStudio?.maxParagraphs ?? 6}`,
          agency: `Max ${pAgency.stockStudio?.maxParagraphs ?? 10}`
        },
        {
          name: 'Thumbnail Resolution Max',
          free: pFree.thumbnails?.maxResolution || '1K',
          starter: pStarter.thumbnails?.maxResolution || '2K',
          pro: pPro.thumbnails?.maxResolution || '4K',
          agency: pAgency.thumbnails?.maxResolution || '4K'
        },
        {
          name: 'Voice / Subtitle Previews / Day',
          free: `${pFree.designStudio?.voicePreviewDailyCap ?? 5} / ${pFree.designStudio?.subtitlePreviewDailyCap ?? 1}`,
          starter: `${pStarter.designStudio?.voicePreviewDailyCap ?? 25} / ${pStarter.designStudio?.subtitlePreviewDailyCap ?? 5}`,
          pro: `${pPro.designStudio?.voicePreviewDailyCap ?? 100} / ${pPro.designStudio?.subtitlePreviewDailyCap ?? 25}`,
          agency: `${pAgency.designStudio?.voicePreviewDailyCap ?? 300} / ${pAgency.designStudio?.subtitlePreviewDailyCap ?? 75}`
        },
        {
          name: 'Unified Voice Library Access',
          free: `${(pFree.designStudio?.voiceTierCounts?.basic ?? 679).toLocaleString()}+ (Azure Neural & Hero)`,
          starter: `${(pStarter.designStudio?.voiceTierCounts?.standard ?? 3650).toLocaleString()}+ (+Hindi & World)`,
          pro: `${(pPro.designStudio?.voiceTierCounts?.pro ?? 17885).toLocaleString()}+ (Full Studio)`,
          agency: `${(pAgency.designStudio?.voiceTierCounts?.pro ?? 17885).toLocaleString()}+ (Full Studio)`
        },
        {
          name: 'Custom Music Uploads (BYOM)',
          free: '2 Saved Tracks',
          starter: '10 Saved Tracks',
          pro: '50 Saved Tracks',
          agency: '200 Saved Tracks'
        },
        {
          name: 'Zvid Subtitles & Shorts Remix Ready',
          free: '16 Presets + Remix Ready',
          starter: '16 Presets + Remix Ready',
          pro: '16 Presets + Remix Ready',
          agency: '16 Presets + Remix Ready'
        }
      ]
    },
    {
      category: 'Chat, 24h Autopilot & REST API',
      rows: [
        {
          name: 'Chat Daily Messages',
          free: `${pFree.chat?.dailyMessages ?? 10} / day`,
          starter: `${pStarter.chat?.dailyMessages ?? 50} / day`,
          pro: `${pPro.chat?.dailyMessages ?? 250} / day`,
          agency: `${pAgency.chat?.dailyMessages ?? 1000} / day`
        },
        {
          name: 'BangAI Fiesta Arena',
          free: pFree.chat?.fiestaAllowed ? `${pFree.chat.fiestaMaxModels} Models` : false,
          starter: pStarter.chat?.fiestaAllowed ? `${pStarter.chat.fiestaMaxModels} Models` : false,
          pro: pPro.chat?.fiestaAllowed ? `${pPro.chat.fiestaMaxModels} Models` : false,
          agency: pAgency.chat?.fiestaAllowed ? `${pAgency.chat.fiestaMaxModels} Models` : false
        },
        {
          name: 'Active 24h Autopilot Slots',
          free: `${pFree.autopilot?.maxActiveSlots ?? 0} Slots`,
          starter: `${pStarter.autopilot?.maxActiveSlots ?? 1} Slot`,
          pro: `${pPro.autopilot?.maxActiveSlots ?? 3} Slots`,
          agency: `${pAgency.autopilot?.maxActiveSlots ?? 10} Slots`
        },
        {
          name: 'Developer REST API (/api/v1/* & MCP)',
          free: pFree.api?.enabled ? `${pFree.api.rpm} RPM (Discovery & MCP Read)` : false,
          starter: pStarter.api?.enabled ? `${pStarter.api.rpm} RPM (Templates, Uploads & Jobs)` : false,
          pro: pPro.api?.enabled ? `${pPro.api.rpm} RPM (+Thumbnails & Director)` : false,
          agency: pAgency.api?.enabled ? `${pAgency.api.rpm} RPM (Full Studio + Chat)` : false
        },
        {
          name: 'Signed HMAC Webhooks',
          free: Boolean(pFree.api?.webhooksEnabled),
          starter: Boolean(pStarter.api?.webhooksEnabled),
          pro: Boolean(pPro.api?.webhooksEnabled),
          agency: Boolean(pAgency.api?.webhooksEnabled)
        }
      ]
    }
  ];

  const faqs = [
    {
      q: 'How do monthly Subscription credits differ from Top-Up credits?',
      a: 'Subscription credits reset monthly (with 15% rollover on Creator Pro and 25% on Studio Agency). Top-Up credit packs never expire and are only spent after your monthly bucket reaches zero.'
    },
    {
      q: 'What happens if an AI render or Stock Studio task fails?',
      a: 'BangAI automatically refunds reserved credits for failed Generations, Thumbnails, AI Director renders, and Stock Studio jobs (and restores BYOK monthly slots on failed BYOK runs).'
    },
    {
      q: 'Where does Developer API & MCP access begin?',
      a: 'Free Sandbox gives you 1 API key (15 RPM) for catalog discovery, cost estimation, and read-only MCP. Starter unlocks Templates, Media Upload & Jobs (15 RPM). Creator Pro adds 4K Thumbnails & AI Director (40 RPM). Studio Agency adds Stock Studio, Chat & HMAC Webhooks (100 RPM).'
    },
    {
      q: 'Can I preview costs in INR, USD, or USDT?',
      a: 'Yes — toggle INR, USD, or USDT above and click any tier or top-up pack to preview exact totals including tier loyalty bonuses and coupon codes.'
    }
  ];

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px'
  };

  return (
    <div style={{ maxWidth: '1220px', margin: '0 auto', padding: isMobile ? '24px 14px 72px' : '48px 24px 96px', width: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '20px', marginBottom: '36px' }}>
        <div style={{ maxWidth: '680px' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '5px 12px',
            borderRadius: '99px', background: 'rgba(255,79,0,0.1)', border: '1px solid rgba(255,79,0,0.28)',
            color: '#ff6d2b', fontSize: '11.5px', fontWeight: 700, marginBottom: '12px'
          }}>
            <Sparkles size={13} />
            <span>TRANSPARENT CREDIT ECONOMY</span>
          </div>
          <h1 className="font-display" style={{ fontSize: 'clamp(28px, 5vw, 44px)', fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 10px', color: 'var(--text-primary)' }}>
            Scale Video Production Without Friction
          </h1>
          <p style={{ fontSize: '15px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            One credit wallet across AI Templates, AI Director, 4K Thumbnails, Stock Studio, Voice & Subtitle Labs, Chat Arena & REST API.
          </p>
        </div>

        {/* Currency, Interval & Wallet shortcut */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: isMobile ? 'stretch' : 'flex-end', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '99px', padding: '3px' }}>
              {['INR', 'USD', 'USDT'].map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => { audioEngine.playSfx('click'); setCurrency(curr); }}
                  style={{
                    padding: '6px 12px', borderRadius: '99px', border: 'none', cursor: 'pointer',
                    fontSize: '12px', fontWeight: 700,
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
                onClick={() => { audioEngine.playSfx('click'); setIsAnnual(false); }}
                style={{
                  padding: '6px 14px', borderRadius: '99px', border: 'none', cursor: 'pointer',
                  fontSize: '12px', fontWeight: 700,
                  background: !isAnnual ? 'var(--text-primary)' : 'transparent',
                  color: !isAnnual ? 'var(--bg-app)' : 'var(--text-secondary)'
                }}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setIsAnnual(true); }}
                style={{
                  padding: '6px 14px', borderRadius: '99px', border: 'none', cursor: 'pointer',
                  fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px',
                  background: isAnnual ? 'var(--text-primary)' : 'transparent',
                  color: isAnnual ? 'var(--bg-app)' : 'var(--text-secondary)'
                }}
              >
                <span>Annual</span>
                <span style={{ fontSize: '10px', background: '#10b981', color: '#fff', padding: '1px 6px', borderRadius: '99px', fontWeight: 800 }}>-20%</span>
              </button>
            </div>
          </div>

          {user && typeof onNavigate === 'function' && (
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="btn-outline"
              style={{ padding: '7px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}
            >
              <Wallet size={13} color="#ff6d2b" />
              <span>Your Wallet: {user.unlimitedCredits ? '∞' : (user.credits ?? 90)} Cr →</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Plan Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '18px',
        marginBottom: '48px'
      }}>
        {catalog.plans.map((plan) => {
          const pObj = plan.pricing?.[currency] || plan.pricing?.USD || { monthly: 0, annualMonthly: 0 };
          const priceVal = isAnnual ? Number(pObj.annualMonthly ?? pObj.monthly ?? 0) : Number(pObj.monthly ?? 0);
          const isCurrent = user && currentPlanId === plan.id;
          const bullets = buildPlanFeatureBullets(plan);
          const highlighted = Boolean(plan.popular);

          return (
            <div
              key={plan.id}
              style={{
                ...cardSurface,
                padding: '26px 22px',
                position: 'relative',
                display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                border: highlighted ? '1.5px solid #ff4f00' : (isCurrent ? '1.5px solid #10b981' : '1px solid var(--border-subtle)'),
                background: highlighted
                  ? 'linear-gradient(180deg, rgba(255,79,0,0.08) 0%, var(--bg-card) 48%)'
                  : 'var(--bg-card)'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <span style={{
                    fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.06em',
                    color: highlighted ? '#ff6d2b' : 'var(--text-muted)', textTransform: 'uppercase'
                  }}>
                    {plan.badge || plan.id}
                  </span>
                  {isCurrent && (
                    <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#10b981', background: 'rgba(16,185,129,0.12)', padding: '2px 8px', borderRadius: '99px' }}>
                      Active Plan
                    </span>
                  )}
                </div>

                <h2 className="font-display" style={{ fontSize: '21px', fontWeight: 800, margin: '0 0 6px', color: 'var(--text-primary)' }}>
                  {plan.name}
                </h2>
                <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, minHeight: '38px', margin: '0 0 18px' }}>
                  {plan.tagline}
                </p>

                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                    <span style={{ fontSize: '34px', fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--text-primary)' }}>
                      {priceVal === 0 ? formatCurrencyPrice(0, currency) : formatCurrencyPrice(priceVal, currency)}
                    </span>
                    <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {priceVal === 0 ? ' · one-time' : ' / mo'}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                    {plan.id === 'free'
                      ? `${plan.signupBonusCredits ?? 90} welcome credits included`
                      : `${(plan.monthlyCredits ?? 0).toLocaleString()} credits/mo${isAnnual ? ' · billed annually' : ''}`}
                  </div>
                </div>

                <div style={{ height: '1px', background: 'var(--border-subtle)', marginBottom: '16px' }} />

                <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 22px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                  {bullets.map((b, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      <Check size={14} color={highlighted ? '#ff6d2b' : '#10b981'} style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handlePlanSelect(plan)}
                className={highlighted ? 'btn-glow' : 'btn-outline'}
                style={{ width: '100%', padding: '11px 16px', fontSize: '13px', fontWeight: 700, justifyContent: 'center', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <span>
                  {isCurrent ? 'Active Tier' : (plan.id === 'free' ? (user ? 'Open Dashboard' : 'Start With 90 Cr Free') : `Preview ${plan.name}`)}
                </span>
                <ArrowRight size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Top-Up Booster Packs */}
      <div style={{ ...cardSurface, padding: isMobile ? '20px 14px' : '28px', marginBottom: '48px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div>
            <h2 className="font-display" style={{ fontSize: '20px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Coins size={18} color="#10b981" />
              <span>Pay-As-You-Go Credit Top-Ups</span>
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Non-expiring reserve credits. {userTopupBonusPct > 0 ? `Your current tier adds +${userTopupBonusPct}% bonus credits automatically.` : 'Pro (+5%) and Agency (+10%) receive automatic bonus credits.'}
            </p>
          </div>
          {user && typeof onNavigate === 'function' && (
            <button type="button" onClick={() => onNavigate('wallet')} className="btn-outline" style={{ padding: '7px 13px', fontSize: '12px' }}>
              View Wallet & Ledger →
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {catalog.topupPacks.map((pack) => {
            const amt = Number(pack.pricing?.[currency] ?? pack.pricing?.USD ?? 0);
            const loyaltyExtra = Math.round(Number(pack.credits || 0) * (userTopupBonusPct / 100));
            return (
              <div key={pack.id} style={{ padding: '18px', borderRadius: '14px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 800, color: '#10b981', letterSpacing: '0.05em' }}>{pack.badge || 'TOP-UP'}</span>
                  <div style={{ fontSize: '16px', fontWeight: 800, marginTop: '4px' }}>{pack.name}</div>
                  <div style={{ fontSize: '24px', fontWeight: 900, color: '#ff6d2b', margin: '6px 0 2px', fontFamily: "'Space Grotesk', sans-serif" }}>
                    +{Number(pack.credits || 0).toLocaleString()} Cr
                    {loyaltyExtra > 0 && <span style={{ fontSize: '12px', color: '#10b981', marginLeft: '6px' }}>+{loyaltyExtra} bonus</span>}
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 800 }}>{formatCurrencyPrice(amt, currency)}</div>
                </div>
                <button type="button" onClick={() => handleTopupSelect(pack)} className="btn-outline" style={{ width: '100%', padding: '8px 12px', fontSize: '12px', justifyContent: 'center' }}>
                  Apply Promo & Estimate
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full Comparison Matrix */}
      <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '28px', marginBottom: '48px' }}>
        <h2 className="font-display" style={{ fontSize: '21px', fontWeight: 800, margin: '0 0 6px' }}>
          Plan Capabilities Matrix
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 20px' }}>
          All figures below match your live Admin Billing Configuration in MongoDB Atlas.
        </p>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '660px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '12px' }}>
                <th style={{ padding: '10px 12px', width: '32%' }}>Capability</th>
                <th style={{ padding: '10px 8px', textAlign: 'center' }}>Free</th>
                <th style={{ padding: '10px 8px', textAlign: 'center' }}>Starter</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', color: '#ff6d2b' }}>Creator Pro</th>
                <th style={{ padding: '10px 8px', textAlign: 'center' }}>Studio Agency</th>
              </tr>
            </thead>
            <tbody>
              {comparisonSections.map((sec, sIdx) => (
                <React.Fragment key={sIdx}>
                  <tr style={{ background: 'var(--bg-input)' }}>
                    <td colSpan={5} style={{ padding: '8px 12px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                      {sec.category}
                    </td>
                  </tr>
                  {sec.rows.map((row, rIdx) => (
                    <tr key={rIdx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 12px', fontSize: '12.5px', fontWeight: 600 }}>{row.name}</td>
                      {['free', 'starter', 'pro', 'agency'].map(col => (
                        <td key={col} style={{ padding: '10px 8px', fontSize: '12px', textAlign: 'center', color: col === 'pro' ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                          {typeof row[col] === 'boolean'
                            ? (row[col] ? <Check size={14} color="#10b981" style={{ margin: '0 auto' }} /> : <Minus size={14} color="var(--text-muted)" style={{ margin: '0 auto' }} />)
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
      <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', fontWeight: 700, color: '#ff6d2b', marginBottom: '6px' }}>
          <HelpCircle size={14} />
          <span>BILLING FAQ</span>
        </div>
        <h2 className="font-display" style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 18px' }}>Common Questions</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {faqs.map((f, i) => {
            const isOpen = openFaq === i;
            return (
              <div
                key={i}
                onClick={() => setOpenFaq(isOpen ? -1 : i)}
                style={{
                  padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
                  background: 'var(--bg-input)',
                  border: `1px solid ${isOpen ? '#ff4f00' : 'var(--border-subtle)'}`
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: isOpen ? '#ff6d2b' : 'var(--text-primary)' }}>{f.q}</span>
                  {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
                {isOpen && (
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: '10px 0 0' }}>{f.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Promo & Price Estimator Modal */}
      {selectedCheckout && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ ...cardSurface, maxWidth: '460px', width: '100%', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Checkout Preview · {selectedCheckout.name}</h3>
              <button type="button" onClick={() => setSelectedCheckout(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); runEstimate(selectedCheckout, promoCode); }} style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
              <input
                type="text"
                placeholder="Promo code (optional)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                style={{ flex: 1, padding: '9px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              <button type="submit" disabled={estimating} className="btn-outline" style={{ padding: '9px 14px', fontSize: '12.5px' }}>
                {estimating ? '...' : 'Apply'}
              </button>
            </form>
            {estimateResult && (
              <div style={{
                padding: '14px', borderRadius: '12px', marginBottom: '14px', fontSize: '13px',
                background: estimateResult.success ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
                border: `1px solid ${estimateResult.success ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`
              }}>
                {estimateResult.success ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Total Payable ({estimateResult.currency}):</span>
                      <strong>{formatCurrencyPrice(estimateResult.finalAmount, estimateResult.currency)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Credits Granted:</span>
                      <strong style={{ color: '#ff6d2b' }}>+{estimateResult.totalCredits} Cr</strong>
                    </div>
                    {estimateResult.tierBonusCredits > 0 && (
                      <div style={{ fontSize: '11.5px', color: '#10b981' }}>
                        Includes +{estimateResult.tierBonusCredits} Cr loyalty bonus ({estimateResult.topupBonusPercent}%)
                      </div>
                    )}
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px', lineHeight: 1.45 }}>
                      Automated Razorpay / Stripe / USDT payment gateway checkout is being finalized. Admins can activate your selected plan directly in Billing Control.
                    </div>
                  </>
                ) : (
                  <div style={{ color: '#f87171' }}>{estimateResult.message || estimateResult.error}</div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setSelectedCheckout(null)} className="btn-outline" style={{ padding: '8px 16px', fontSize: '12.5px' }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
