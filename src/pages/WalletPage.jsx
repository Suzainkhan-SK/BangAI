import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet, Zap, Coins, ArrowUpRight, RefreshCw, Download, Tag, CheckCircle2,
  AlertCircle, ShieldCheck, Layers, Film, Sparkles, Image as ImageIcon,
  MessageSquare, Code2, Radio, Clock, Lock, Check, X, TrendingUp
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { getAuthToken, updateStoredUserBilling } from '../utils/authClient';
import { useBreakpoint } from '../hooks/useMediaQuery';
import {
  DEFAULT_TOPUP_PACKS,
  fetchPublicBillingCatalog,
  formatCurrencyPrice
} from '../utils/billingCatalog';

export default function WalletPage({ user, onNavigate }) {
  const { isMobile } = useBreakpoint();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [summary, setSummary] = useState(null);
  const [topupPacks, setTopupPacks] = useState(DEFAULT_TOPUP_PACKS);
  const [currency, setCurrency] = useState('INR');
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [errorMsg, setErrorMsg] = useState('');

  // Top-up estimator modal state
  const [selectedPack, setSelectedPack] = useState(null);
  const [promoCode, setPromoCode] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [estimating, setEstimating] = useState(false);

  const loadWalletData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const token = getAuthToken();
      const [sumRes, catRes] = await Promise.all([
        fetch('/.netlify/functions/billing?action=summary', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }),
        fetchPublicBillingCatalog()
      ]);

      if (catRes?.topupPacks?.length) {
        setTopupPacks(catRes.topupPacks);
      }

      const sumData = await sumRes.json().catch(() => ({}));
      if (sumRes.ok && sumData?.success) {
        setSummary(sumData);
        if (sumData.billing) updateStoredUserBilling(sumData.billing);
      } else if (!sumRes.ok) {
        setErrorMsg(sumData.message || sumData.error || 'Could not load wallet summary.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Network error while fetching wallet telemetry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadWalletData(false);
  }, []);

  const runPackEstimate = async (pack, codeOverride = promoCode) => {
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
          itemType: 'topup',
          itemId: pack.id,
          currency,
          promoCode: codeOverride
        })
      });
      const data = await res.json().catch(() => ({}));
      setEstimate(data);
    } catch (err) {
      setEstimate({ success: false, error: err.message });
    } finally {
      setEstimating(false);
    }
  };

  const handleOpenPackEstimator = (pack) => {
    audioEngine.playSfx('click');
    setSelectedPack(pack);
    setPromoCode('');
    setEstimate(null);
    runPackEstimate(pack, '');
  };

  const credits = summary?.credits || {
    subscription: Number(user?.subscriptionCredits ?? 0),
    topup: Number(user?.topupCredits ?? user?.credits ?? 90),
    total: Number(user?.credits ?? 90),
    unlimited: Boolean(user?.unlimitedCredits),
    spentThisMonth: 0,
    refundedThisMonth: 0,
    shadowTrackedThisMonth: 0
  };

  const plan = summary?.plan || { id: user?.planId || 'free', name: user?.plan || 'Free Sandbox', badge: 'SANDBOX', monthlyCredits: 0 };
  const usage = summary?.usage || {};
  const ent = summary?.entitlements || user?.planEntitlements || {};
  const txs = summary?.recentTransactions || [];

  const filteredTxs = useMemo(() => {
    if (txTypeFilter === 'ALL') return txs;
    return txs.filter(t => t.type === txTypeFilter);
  }, [txs, txTypeFilter]);

  const totalBucketSum = Math.max(1, Number(credits.subscription || 0) + Number(credits.topup || 0));
  const subPct = Math.round((Number(credits.subscription || 0) / totalBucketSum) * 100);
  const topupPct = 100 - subPct;

  const handleExportLedgerCsv = () => {
    if (!filteredTxs.length) return;
    audioEngine.playSfx('click');
    const headers = ['Timestamp', 'Type', 'Feature', 'Delta', 'IntendedShadow', 'BalanceAfter', 'ReferenceId'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      headers.join(','),
      ...filteredTxs.map(tx => [
        tx.createdAt || '',
        tx.type || '',
        tx.feature || tx.source || '',
        tx.amount ?? 0,
        tx.intendedAmount ?? '',
        tx.balanceAfter ?? '',
        tx.referenceId || tx._id || ''
      ].map(esc).join(','))
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangai-wallet-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px'
  };

  return (
    <div style={{ maxWidth: '1120px', margin: '0 auto', padding: isMobile ? '20px 14px 72px' : '36px 24px 96px', width: '100%' }}>
      {/* Top Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end',
        flexWrap: 'wrap', gap: '16px', marginBottom: '28px'
      }}>
        <div>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '7px',
            padding: '5px 12px', borderRadius: '99px',
            background: 'rgba(255, 79, 0, 0.1)', border: '1px solid rgba(255, 79, 0, 0.28)',
            color: '#ff6d2b', fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.03em',
            marginBottom: '10px'
          }}>
            <Wallet size={13} />
            <span>BANG CREDITS WALLET</span>
          </div>
          <h1 className="font-display" style={{ fontSize: 'clamp(24px, 4vw, 34px)', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Credits, Usage & Top-Up Packs
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: '6px 0 0' }}>
            Monthly subscription credits are spent before non-expiring Top-Up credits. Failed jobs refund automatically.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => loadWalletData(true)}
            disabled={refreshing}
            style={{
              padding: '9px 14px', borderRadius: '10px',
              background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)', fontSize: '12.5px', fontWeight: 600,
              display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer'
            }}
          >
            <RefreshCw size={13} className={refreshing ? 'spin-animation' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh Balance'}</span>
          </button>

          {typeof onNavigate === 'function' && (
            <button
              type="button"
              onClick={() => { audioEngine.playSfx('click'); onNavigate('pricing'); }}
              className="btn-glow"
              style={{
                padding: '9px 16px', borderRadius: '10px', fontSize: '12.5px', fontWeight: 700,
                display: 'inline-flex', alignItems: 'center', gap: '6px'
              }}
            >
              <span>Compare Plans</span>
              <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div style={{
          padding: '12px 16px', borderRadius: '12px', marginBottom: '20px',
          background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)',
          color: '#fca5a5', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Dual-Bucket Hero Balance Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1.45fr 1fr 1fr',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {/* Total Spendable Hero Card */}
        <div style={{
          ...cardSurface,
          padding: '24px',
          background: 'linear-gradient(145deg, rgba(255,79,0,0.09) 0%, var(--bg-card) 60%)',
          borderColor: 'rgba(255,79,0,0.28)',
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '18px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                Total Available Balance
              </div>
              <div style={{ fontSize: '42px', fontWeight: 900, lineHeight: 1.05, marginTop: '6px', letterSpacing: '-0.03em', color: 'var(--text-primary)', fontFamily: "'Space Grotesk', sans-serif" }}>
                {loading ? '—' : (credits.unlimited ? '∞' : Number(credits.total || 0).toLocaleString())}
                {!credits.unlimited && <span style={{ fontSize: '16px', fontWeight: 700, color: '#ff6d2b', marginLeft: '6px' }}>Cr</span>}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={{
                display: 'inline-block', padding: '4px 10px', borderRadius: '99px',
                background: 'var(--bg-input)', border: '1px solid var(--border-medium)',
                fontSize: '11.5px', fontWeight: 800, color: 'var(--text-primary)'
              }}>
                {plan.name || 'Free Sandbox'}
              </span>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '6px' }}>
                Billing: <strong style={{ color: summary?.enforcementMode === 'enforced' ? '#10b981' : '#f59e0b' }}>
                  {summary?.enforcementMode === 'enforced' ? 'Enforced' : 'Shadow Preview'}
                </strong>
              </div>
            </div>
          </div>

          {/* Split proportion bar */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <span>Monthly Bucket: <strong style={{ color: '#38bdf8' }}>{Number(credits.subscription || 0).toLocaleString()} Cr</strong></span>
              <span>Non-Expiring Top-Up: <strong style={{ color: '#10b981' }}>{Number(credits.topup || 0).toLocaleString()} Cr</strong></span>
            </div>
            <div style={{ height: '7px', borderRadius: '99px', background: 'var(--bg-input)', overflow: 'hidden', display: 'flex' }}>
              <div style={{ width: `${subPct}%`, background: '#38bdf8', transition: 'width 0.4s ease' }} />
              <div style={{ width: `${topupPct}%`, background: '#10b981', transition: 'width 0.4s ease' }} />
            </div>
          </div>
        </div>

        {/* Monthly Subscription Bucket */}
        <div style={{ ...cardSurface, padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#38bdf8' }}>Monthly Allowance</span>
              <Clock size={15} color="#38bdf8" />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--text-primary)' }}>
              {Number(credits.subscription || 0).toLocaleString()} <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>Cr</span>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '12px', lineHeight: 1.5 }}>
            Consumed first on every run. {ent?.rolloverPercent ? `Up to ${ent.rolloverPercent}% rolls over monthly.` : 'Upgrading unlocks monthly rollover.'}
          </div>
        </div>

        {/* Non-Expiring Top-Up Bucket */}
        <div style={{ ...cardSurface, padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#10b981' }}>Top-Up Reserve</span>
              <ShieldCheck size={15} color="#10b981" />
            </div>
            <div style={{ fontSize: '28px', fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--text-primary)' }}>
              {Number(credits.topup || 0).toLocaleString()} <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>Cr</span>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '12px', lineHeight: 1.5 }}>
            Includes welcome bonus & booster packs. <strong>Never expires</strong> across billing cycles.
          </div>
        </div>
      </div>

      {/* Real Monthly Telemetry Strip */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '12px',
        marginBottom: '28px'
      }}>
        {[
          { label: 'Templates Run', val: usage.templatesThisMonth ?? 0, icon: Zap, color: '#ff6d2b' },
          { label: 'AI Director Runs', val: usage.directorRunsThisMonth ?? 0, icon: Film, color: '#38bdf8' },
          { label: 'Thumbnails', val: usage.thumbnailsThisMonth ?? 0, icon: ImageIcon, color: '#a855f7' },
          { label: 'Stock Studio', val: usage.stockRunsThisMonth ?? 0, icon: Layers, color: '#10b981' },
          { label: 'Chat Today', val: `${usage.chatUsedToday ?? 0}/${usage.chatDailyCap ?? 10}`, icon: MessageSquare, color: '#f59e0b' },
          { label: 'Spent (Month)', val: `${credits.spentThisMonth ?? 0} Cr`, icon: TrendingUp, color: 'var(--text-primary)' },
          { label: 'Auto-Refunds', val: `+${credits.refundedThisMonth ?? 0} Cr`, icon: CheckCircle2, color: '#10b981' }
        ].map((item, i) => {
          const Icon = item.icon;
          return (
            <div key={i} style={{ ...cardSurface, padding: '14px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>
                <Icon size={13} color={item.color} />
                <span>{item.label}</span>
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '6px', fontFamily: "'Space Grotesk', sans-serif" }}>
                {item.val}
              </div>
            </div>
          );
        })}
      </div>

      {/* Plan Entitlements Summary Bar */}
      <div style={{ ...cardSurface, padding: '18px 22px', marginBottom: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
          <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
            Active Entitlements on {plan.name}
          </span>
          {ent?.stockStudio?.topupBonusPercent > 0 || summary?.billing?.topupBonusPercent > 0 ? (
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#10b981' }}>
              +{summary?.billing?.topupBonusPercent || 0}% Bonus Credits on All Top-Up Packs
            </span>
          ) : null}
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(5, 1fr)',
          gap: '10px',
          fontSize: '12px'
        }}>
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Thumbnails Max</div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>{ent?.thumbnails?.maxResolution || '1K'} Ultra</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Stock Scenes</div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>Max {ent?.stockStudio?.maxParagraphs || 2} scenes</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>BYOK Mode</div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
              {ent?.stockStudio?.allowByok ? `${ent.stockStudio.byokRemainingThisMonth ?? 0}/${ent.stockStudio.byokMonthlyCap} left` : 'Starter+ only'}
            </div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>24h Autopilot</div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>{ent?.autopilot?.maxActiveSlots ?? 0} Active Slots</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>REST API</div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
              {ent?.api?.enabled ? `${ent.api.rpm} RPM · ${(ent.api.allowedScopes || []).length} scopes` : 'Starter+'}
            </div>
          </div>
        </div>
      </div>

      {/* Pay-As-You-Go Top-Up Packs */}
      <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '24px', marginBottom: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div>
            <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Coins size={18} color="#10b981" />
              <span>Pay-As-You-Go Top-Up Booster Packs</span>
            </h2>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              Stored in your permanent Top-Up bucket. Zero monthly expiry.
            </p>
          </div>

          <div style={{ display: 'inline-flex', background: 'var(--bg-input)', padding: '3px', borderRadius: '99px', border: '1px solid var(--border-subtle)' }}>
            {['INR', 'USD', 'USDT'].map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setCurrency(curr); }}
                style={{
                  padding: '5px 12px', borderRadius: '99px', border: 'none', cursor: 'pointer',
                  fontSize: '11.5px', fontWeight: 700,
                  background: currency === curr ? 'var(--text-primary)' : 'transparent',
                  color: currency === curr ? 'var(--bg-app)' : 'var(--text-secondary)'
                }}
              >
                {curr}
              </button>
            ))}
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px'
        }}>
          {topupPacks.map((pack) => {
            const priceVal = Number(pack.pricing?.[currency] ?? pack.pricing?.USD ?? 0);
            return (
              <div
                key={pack.id}
                style={{
                  padding: '18px', borderRadius: '14px',
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px'
                }}
              >
                <div>
                  <span style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.05em', color: '#10b981' }}>
                    {pack.badge || 'BOOSTER PACK'}
                  </span>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                    {pack.name}
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, color: '#ff6d2b', margin: '8px 0 2px', fontFamily: "'Space Grotesk', sans-serif" }}>
                    +{Number(pack.credits || 0).toLocaleString()} <span style={{ fontSize: '13px', fontWeight: 700 }}>Cr</span>
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {formatCurrencyPrice(priceVal, currency)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenPackEstimator(pack)}
                  className="btn-outline"
                  style={{ width: '100%', padding: '9px 12px', fontSize: '12.5px', justifyContent: 'center' }}
                >
                  Estimate & Apply Promo
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filterable Personal Credit Ledger */}
      <div style={{ ...cardSurface, padding: isMobile ? '18px 14px' : '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h2 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>
              Credit Transactions Ledger
            </h2>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '3px 0 0' }}>
              Every credit debit, automatic failure refund, signup bonus, and admin credit grant.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value)}
              style={{
                padding: '7px 12px', borderRadius: '8px',
                background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600
              }}
            >
              <option value="ALL">All Types</option>
              <option value="debit_reserve">Debits (Enforced)</option>
              <option value="shadow_debit">Shadow Preview</option>
              <option value="refund">Automatic Refunds</option>
              <option value="subscription_grant">Plan Grants</option>
              <option value="admin_adjust">Admin Adjustments</option>
              <option value="signup_bonus">Welcome Bonus</option>
            </select>

            <button
              type="button"
              onClick={handleExportLedgerCsv}
              disabled={filteredTxs.length === 0}
              className="btn-outline"
              style={{ padding: '7px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
            Loading wallet transactions...
          </div>
        ) : filteredTxs.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '13px' }}>
            No credit transactions match the current filter.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left', minWidth: '580px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '10px 8px' }}>Time</th>
                  <th style={{ padding: '10px 8px' }}>Type</th>
                  <th style={{ padding: '10px 8px' }}>Feature</th>
                  <th style={{ padding: '10px 8px' }}>Delta</th>
                  <th style={{ padding: '10px 8px' }}>Balance</th>
                  <th style={{ padding: '10px 8px' }}>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredTxs.map((tx) => {
                  const amt = Number(tx.amount || 0);
                  const isShadow = tx.type === 'shadow_debit';
                  return (
                    <tr key={tx._id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 8px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {tx.createdAt ? new Date(tx.createdAt).toLocaleString() : '—'}
                      </td>
                      <td style={{ padding: '10px 8px', fontFamily: 'JetBrains Mono, monospace', fontSize: '11.5px' }}>
                        {tx.type}
                      </td>
                      <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                        {tx.feature || tx.source || '—'}
                      </td>
                      <td style={{
                        padding: '10px 8px',
                        fontWeight: 800,
                        color: isShadow ? '#f59e0b' : (amt > 0 ? '#10b981' : '#f87171')
                      }}>
                        {isShadow ? `${tx.intendedAmount ?? 0} Cr (shadow)` : `${amt > 0 ? '+' : ''}${amt} Cr`}
                      </td>
                      <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                        {tx.balanceAfter ?? '—'} Cr
                      </td>
                      <td style={{ padding: '10px 8px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {tx.metadata?.reason || tx.referenceId || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top-Up & Promo Estimator Modal */}
      {selectedPack && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{ ...cardSurface, maxWidth: '460px', width: '100%', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Top-Up Estimator · {selectedPack.name}</h3>
              <button type="button" onClick={() => setSelectedPack(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => { e.preventDefault(); runPackEstimate(selectedPack, promoCode); }}
              style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}
            >
              <input
                type="text"
                placeholder="Promo code (optional)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                style={{
                  flex: 1, background: 'var(--bg-input)', border: '1px solid var(--border-medium)',
                  borderRadius: '10px', padding: '9px 12px', fontSize: '13px', color: 'var(--text-primary)'
                }}
              />
              <button type="submit" disabled={estimating} className="btn-outline" style={{ padding: '9px 14px', fontSize: '12.5px' }}>
                {estimating ? '...' : 'Apply'}
              </button>
            </form>

            {estimate && (
              <div style={{
                padding: '14px', borderRadius: '12px', marginBottom: '16px',
                background: estimate.success ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
                border: `1px solid ${estimate.success ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                fontSize: '13px'
              }}>
                {estimate.success ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Amount ({estimate.currency}):</span>
                      <strong>{formatCurrencyPrice(estimate.finalAmount, estimate.currency)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span>Pack Credits:</span>
                      <strong>+{estimate.baseCredits} Cr</strong>
                    </div>
                    {estimate.tierBonusCredits > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#10b981', marginBottom: '4px' }}>
                        <span>Tier Loyalty Bonus ({estimate.topupBonusPercent}%):</span>
                        <strong>+{estimate.tierBonusCredits} Cr</strong>
                      </div>
                    )}
                    {estimate.bonusCredits > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#10b981', marginBottom: '4px' }}>
                        <span>Promo Bonus ({estimate.appliedPromo?.code}):</span>
                        <strong>+{estimate.bonusCredits} Cr</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '6px', marginTop: '6px', fontWeight: 800 }}>
                      <span>Total Added to Wallet:</span>
                      <span style={{ color: '#ff6d2b' }}>+{estimate.totalCredits} Cr</span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '8px', lineHeight: 1.45 }}>
                      Direct Razorpay / Stripe / USDT gateway checkout is being finalized. Contact Admin in the meantime to activate top-up packs immediately.
                    </div>
                  </>
                ) : (
                  <div style={{ color: '#ef4444' }}>{estimate.message || estimate.error}</div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setSelectedPack(null)} className="btn-outline" style={{ padding: '8px 16px', fontSize: '12.5px' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
