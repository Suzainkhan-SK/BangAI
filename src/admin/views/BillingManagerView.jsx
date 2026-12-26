import React, { useState, useEffect, useMemo } from 'react';
import { adminService } from '../adminService';

const TEMPLATE_KEYS = [
  'world-mysteries',
  'last-24-hours',
  '3am-horror',
  'time-travel-influencer',
  'family-micro-drama',
  'islamic-stories-hindi',
  'islamic-stories-60s',
  'islamic-stories-60s-cinema',
  'what-actually-happens',
  'could-you-survive',
  'kannada-survival-science',
  'kannada-epic-mythology'
];

const API_SCOPE_OPTIONS = [
  { id: 'templates', label: 'AI Templates' },
  { id: 'thumbnails', label: 'Thumbnails' },
  { id: 'video_director', label: 'AI Director (/video)' },
  { id: 'stock_studio', label: 'Stock Studio' },
  { id: 'chat', label: 'BangAI Chat' },
  { id: 'jobs', label: 'Job Status & Webhooks' }
];

const PLAN_IDS = ['free', 'starter', 'pro', 'agency'];

export default function BillingManagerView() {
  const [activeTab, setActiveTab] = useState('plans'); // 'plans' | 'costs' | 'topups' | 'ledger' | 'users'
  const [config, setConfig] = useState(null);
  const [thumbModels, setThumbModels] = useState([]);
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [ledgerRows, setLedgerRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Ledger filters
  const [ledgerEmail, setLedgerEmail] = useState('');
  const [ledgerType, setLedgerType] = useState('ALL');
  const [ledgerFeature, setLedgerFeature] = useState('ALL');
  const [loadingLedger, setLoadingLedger] = useState(false);

  // User override state
  const [userSearch, setUserSearch] = useState('');
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [overrideError, setOverrideError] = useState('');
  const [userOverrideForm, setUserOverrideForm] = useState({
    planId: 'free',
    setSubscriptionCredits: 0,
    setTopupCredits: 90,
    unlimitedCredits: false,
    isBanned: false,
    banReason: '',
    reason: 'Admin Billing Control Adjustment'
  });

  // Promo creation draft
  const [newPromo, setNewPromo] = useState({
    code: '',
    discountPercent: 20,
    bonusCredits: 50,
    currencyScope: 'ALL',
    maxUses: 100,
    expiresAt: ''
  });

  // Migration confirm
  const [preserveUnlimitedOnMigrate, setPreserveUnlimitedOnMigrate] = useState(true);
  const [migratingUsers, setMigratingUsers] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 5000);
  };

  const loadBillingData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [cfgRes, usersRes] = await Promise.all([
        adminService.getBillingConfig(),
        adminService.getUsers(200)
      ]);
      if (cfgRes.success && cfgRes.config) {
        setConfig(cfgRes.config);
        setThumbModels(cfgRes.thumbnailModels || []);
        setStats(cfgRes.stats || null);
        setDirty(false);
      } else {
        setErrorMsg(cfgRes.error || 'Failed to load billing configuration');
      }
      if (usersRes.success && Array.isArray(usersRes.data)) {
        setUsers(usersRes.data);
      }
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadLedger = async () => {
    setLoadingLedger(true);
    setErrorMsg('');
    try {
      const res = await adminService.getCreditLedger({
        limit: 150,
        email: ledgerEmail,
        type: ledgerType,
        feature: ledgerFeature
      });
      if (res.success) {
        setLedgerRows(res.rows || []);
      } else {
        setErrorMsg(res.error || 'Failed to query ledger');
      }
    } catch (e) {
      setErrorMsg(e.message || 'Failed to query ledger');
    } finally {
      setLoadingLedger(false);
    }
  };

  const handleExportLedgerCsv = () => {
    if (!ledgerRows.length) return;
    const headers = ['Timestamp', 'UserEmail', 'Type', 'ShadowMode', 'Feature', 'Delta', 'BalanceBefore', 'BalanceAfter', 'Reason', 'ReferenceId'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      headers.join(','),
      ...ledgerRows.map(tx => [
        tx.createdAt || '',
        tx.userEmail || tx.userId || '',
        tx.type || '',
        tx.shadowMode ? 'true' : 'false',
        tx.feature || '',
        tx.amount ?? 0,
        tx.balanceBefore ?? '',
        tx.balanceAfter ?? '',
        tx.metadata?.reason || '',
        tx.referenceId || tx._id || ''
      ].map(esc).join(','))
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangai-credit-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSearchUsers = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setSearchingUsers(true);
    setErrorMsg('');
    try {
      const res = await adminService.getUsers(200, userSearch.trim());
      if (res.success && Array.isArray(res.data)) {
        setUsers(res.data);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to search users');
    } finally {
      setSearchingUsers(false);
    }
  };

  useEffect(() => {
    loadBillingData();
  }, []);

  useEffect(() => {
    if (activeTab === 'ledger') {
      loadLedger();
    }
  }, [activeTab]);

  const mutateConfig = (updater) => {
    setConfig(prev => {
      if (!prev) return prev;
      const clone = JSON.parse(JSON.stringify(prev));
      updater(clone);
      return clone;
    });
    setDirty(true);
  };

  const handleSaveConfig = async () => {
    if (!config) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await adminService.saveBillingConfig(config);
      if (res.success && res.config) {
        setConfig(res.config);
        setDirty(false);
        showToast('✅ All Billing Plans, Credit Prices & Entitlements saved live to MongoDB Atlas!');
        loadBillingData();
      } else {
        setErrorMsg(res.error || 'Failed to save billing config');
      }
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!window.confirm('Reset ALL Billing Plans, Credit Costs & Packs back to factory defaults?')) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await adminService.resetBillingDefaults();
      if (res.success && res.config) {
        setConfig(res.config);
        setDirty(false);
        showToast('🔄 Reset billing configuration to factory defaults.');
      } else {
        setErrorMsg(res.error || 'Reset failed');
      }
    } catch (e) {
      setErrorMsg(e.message || 'Reset failed');
    } finally {
      setSaving(false);
    }
  };

  // Live Gross Margin Simulator calculations
  const marginAnalysis = useMemo(() => {
    if (!config) return null;
    const ca = config.costAssumptions || {};
    const usdToInr = Number(ca.usdToInr || 86);
    const kie5ClipsUsd = Number(ca.kieVideoClipUsd || 0.08) * 5 + Number(ca.kieImageUsd || 0.02);
    const fullStackCostUsd = kie5ClipsUsd + Number(ca.elevenLabsPerVideoUsd || 0.08) + Number(ca.json2VideoPerMinUsd || 0.10) * 1.25 + Number(ca.zvidPerVideoUsd || 0.03);
    const nativeStackCostUsd = kie5ClipsUsd + Number(ca.zvidPerVideoUsd || 0.03);
    const stockEdgeCostUsd = Number(ca.modalPerMinUsd || 0.025) * 1.2 + 0.01;

    const templateWorstCostUsd = fullStackCostUsd;
    const islamicCredits = Number(config.features?.templates?.['islamic-stories-hindi']?.credits || 70);
    const worldCredits = Number(config.features?.templates?.['world-mysteries']?.credits || 65);
    const minCostPerCreditInr = (templateWorstCostUsd * usdToInr) / Math.max(1, worldCredits);

    const planMargins = PLAN_IDS.filter(id => id !== 'free').map(pid => {
      const p = config.plans?.[pid];
      if (!p) return null;
      const inrPrice = Number(p.pricing?.INR?.monthly || 0);
      const usdPrice = Number(p.pricing?.USD?.monthly || 0);
      const cr = Math.max(1, Number(p.monthlyCredits || 1));
      const inrPerCr = inrPrice / cr;
      const usdPerCr = usdPrice / cr;
      const worstCaseApiInr = cr * minCostPerCreditInr;
      const grossMarginInrPct = inrPrice > 0 ? ((inrPrice - worstCaseApiInr) / inrPrice) * 100 : 0;
      const grossMarginUsdPct = usdPrice > 0 ? ((usdPrice - (cr * (templateWorstCostUsd / Math.max(1, worldCredits)))) / usdPrice) * 100 : 0;
      return {
        id: pid,
        name: p.name,
        inrPrice,
        usdPrice,
        credits: cr,
        inrPerCr,
        usdPerCr,
        worstCaseApiInr,
        grossMarginInrPct,
        grossMarginUsdPct
      };
    }).filter(Boolean);

    return {
      usdToInr,
      fullStackCostUsd,
      nativeStackCostUsd,
      stockEdgeCostUsd,
      islamicCredits,
      worldCredits,
      minCostPerCreditInr,
      planMargins
    };
  }, [config]);

  const handleOpenUserOverride = (u) => {
    setOverrideError('');
    setEditingUser(u);
    setUserOverrideForm({
      planId: u.planId || 'free',
      setSubscriptionCredits: Number(u.subscriptionCredits || 0),
      setTopupCredits: Number(u.topupCredits ?? u.credits ?? 90),
      unlimitedCredits: Boolean(u.unlimitedCredits),
      isBanned: Boolean(u.isBanned),
      banReason: u.banReason || '',
      reason: 'Admin Billing Control Adjustment'
    });
  };

  const handleSaveUserOverride = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    setOverrideError('');
    try {
      const res = await adminService.adminAdjustUserBilling({
        email: editingUser.email,
        userId: editingUser.id,
        ...userOverrideForm
      });
      if (res.success) {
        showToast(`✅ ${res.message}`);
        setEditingUser(null);
        loadBillingData();
      } else {
        setOverrideError(res.error || 'Failed updating user billing');
      }
    } catch (err) {
      setOverrideError(err.message || 'Failed updating user billing');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkMigrateToFree = async () => {
    if (!window.confirm(`Convert all existing users to Free Sandbox with ${config?.freeSignupCredits ?? 90} credits?`)) return;
    setMigratingUsers(true);
    setErrorMsg('');
    try {
      const res = await adminService.adminBulkMigrateUsersFree({
        preserveUnlimited: preserveUnlimitedOnMigrate,
        targetCredits: Number(config?.freeSignupCredits ?? 90)
      });
      if (res.success) {
        showToast(`✅ ${res.message}`);
        loadBillingData();
      } else {
        setErrorMsg(res.error || 'Bulk migration failed');
      }
    } catch (e) {
      setErrorMsg(e.message || 'Bulk migration failed');
    } finally {
      setMigratingUsers(false);
    }
  };

  const handleAddPromo = (e) => {
    e.preventDefault();
    const cleanCode = newPromo.code.trim().toUpperCase();
    if (!cleanCode) return;
    mutateConfig(c => {
      if (!Array.isArray(c.promoCodes)) c.promoCodes = [];
      c.promoCodes = c.promoCodes.filter(p => p.code !== cleanCode);
      c.promoCodes.push({
        code: cleanCode,
        discountPercent: Number(newPromo.discountPercent || 0),
        bonusCredits: Number(newPromo.bonusCredits || 0),
        currencyScope: newPromo.currencyScope || 'ALL',
        maxUses: Number(newPromo.maxUses || 100),
        usedCount: 0,
        expiresAt: newPromo.expiresAt || null,
        active: true
      });
    });
    setNewPromo({ code: '', discountPercent: 20, bonusCredits: 50, currencyScope: 'ALL', maxUses: 100, expiresAt: '' });
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      (u.email || '').toLowerCase().includes(q) ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.plan || '').toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  if (loading && !config) {
    return (
      <div className="admin-view-container">
        <div className="admin-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
          Loading BangAI Billing, Plans & Credits Control Plane...
        </div>
      </div>
    );
  }

  return (
    <div className="admin-view-container">
      {/* Header */}
      <div className="admin-view-header">
        <div>
          <h1 className="admin-view-title">Billing, Plans & Bang Credits Control</h1>
          <p className="admin-view-desc">
            Centralized monetization control plane. Edit INR / USD / USDT plan prices, feature credit rates, API scopes, Stock Studio BYOK rules, coupons & live ledger in real time.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" onClick={loadBillingData} className="admin-btn admin-btn-secondary">
            🔄 Refresh
          </button>
          <button type="button" onClick={handleResetDefaults} disabled={saving} className="admin-btn admin-btn-danger">
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSaveConfig}
            disabled={saving}
            className="admin-btn admin-btn-primary"
            style={{ boxShadow: dirty ? '0 0 22px rgba(6, 182, 212, 0.55)' : undefined }}
          >
            {saving ? 'Saving...' : dirty ? '💾 Save Unsaved Changes *' : '💾 Save All Config'}
          </button>
        </div>
      </div>

      {toast && (
        <div style={{
          padding: '12px 16px', borderRadius: '10px',
          background: 'rgba(16, 185, 129, 0.14)', border: '1px solid rgba(16, 185, 129, 0.35)',
          color: '#10b981', fontWeight: 600, fontSize: '13.5px'
        }}>
          {toast}
        </div>
      )}

      {errorMsg && (
        <div style={{
          padding: '12px 16px', borderRadius: '10px',
          background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)',
          color: '#ef4444', fontWeight: 600, fontSize: '13.5px'
        }}>
          ⚠️ {errorMsg}
        </div>
      )}

      {/* Top KPI & Live Mode Switch */}
      <div className="admin-grid-4">
        <div className="admin-kpi-card">
          <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 700 }}>ENFORCEMENT MODE</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{
              fontSize: '18px', fontWeight: 800,
              color: config?.enforcementMode === 'enforced' ? 'var(--admin-accent-green)' : 'var(--admin-accent-amber)'
            }}>
              {config?.enforcementMode === 'enforced' ? 'ENFORCED (LIVE)' : 'SHADOW (SAFE TEST)'}
            </span>
            <select
              className="admin-select"
              style={{ width: 'auto', padding: '5px 10px', fontSize: '12px' }}
              value={config?.enforcementMode || 'shadow'}
              onChange={(e) => mutateConfig(c => { c.enforcementMode = e.target.value; })}
            >
              <option value="shadow">Shadow Mode</option>
              <option value="enforced">Enforced Live</option>
            </select>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
            {config?.enforcementMode === 'shadow'
              ? 'Logs usage in ledger without blocking users.'
              : 'Actively reserves credits & enforces tier gates.'}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 700 }}>PROMO MULTIPLIER & BONUS</div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Multiplier</span>
              <input
                type="number"
                step="0.05"
                min="0"
                max="3"
                className="admin-input"
                style={{ padding: '6px 8px', width: '78px' }}
                value={config?.globalPromoMultiplier ?? 1}
                onChange={(e) => mutateConfig(c => { c.globalPromoMultiplier = Number(e.target.value); })}
              />
            </div>
            <div>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Signup Cr</span>
              <input
                type="number"
                min="0"
                className="admin-input"
                style={{ padding: '6px 8px', width: '82px' }}
                value={config?.freeSignupCredits ?? 90}
                onChange={(e) => mutateConfig(c => {
                  const val = Math.max(0, Number(e.target.value));
                  c.freeSignupCredits = val;
                  if (c.plans?.free) c.plans.free.signupBonusCredits = val;
                })}
              />
            </div>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
            1.0x = normal · 0.5x = 50% off credit burn
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 700 }}>USER TIER DISTRIBUTION</div>
          <div style={{ fontSize: '20px', fontWeight: 800 }}>
            {stats?.totalUsers || users.length} Accounts
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
            Free: {stats?.planCounts?.free ?? 0} · Starter: {stats?.planCounts?.starter ?? 0} · Pro: {stats?.planCounts?.pro ?? 0} · Agency: {stats?.planCounts?.agency ?? 0}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 700 }}>CIRCULATING CREDITS</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--admin-accent-cyan)' }}>
            {(stats?.totalCirculatingCredits ?? 0).toLocaleString()} ⚡
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
            Ledger Tx: {stats?.ledgerCount ?? 0} · Unlimited: {stats?.unlimitedCount ?? 0} · Banned: {stats?.bannedCount ?? 0}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderBottom: '1px solid var(--admin-border-glass)', paddingBottom: '12px' }}>
        {[
          { id: 'plans', label: '💳 Plans & Tiers (INR / USD / USDT)' },
          { id: 'costs', label: '⚡ Feature Credits & Margin Lab' },
          { id: 'topups', label: '🪙 Top-Ups, Promos & Guards' },
          { id: 'ledger', label: '📒 Live Credit Ledger' },
          { id: 'users', label: '👥 User Billing Override & Migration' }
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`admin-btn ${activeTab === t.id ? 'admin-btn-primary' : 'admin-btn-secondary'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PLANS & TIERS */}
      {activeTab === 'plans' && config?.plans && (
        <div className="admin-grid-2">
          {PLAN_IDS.map((pid) => {
            const p = config.plans[pid];
            if (!p) return null;
            return (
              <div key={pid} className="admin-card" style={{ gap: '14px', borderColor: p.popular ? 'rgba(6, 182, 212, 0.5)' : undefined }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--admin-accent-cyan)', fontWeight: 700, textTransform: 'uppercase' }}>
                      Plan ID: {pid}
                    </div>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ fontWeight: 800, fontSize: '16px', padding: '6px 10px', marginTop: '4px' }}
                      value={p.name || ''}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].name = e.target.value; })}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
                    <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={p.active !== false}
                        onChange={(e) => mutateConfig(c => { c.plans[pid].active = e.target.checked; })}
                      />
                      Active
                    </label>
                    <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(p.popular)}
                        onChange={(e) => mutateConfig(c => { c.plans[pid].popular = e.target.checked; })}
                      />
                      Popular Badge
                    </label>
                  </div>
                </div>

                {/* Multi-Currency Pricing */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', padding: '12px', borderRadius: '12px', background: 'var(--admin-bg-elevated)' }}>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>INR (₹/mo)</label>
                    <input
                      type="number"
                      className="admin-input"
                      value={p.pricing?.INR?.monthly ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].pricing.INR.monthly = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>USD ($/mo)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="admin-input"
                      value={p.pricing?.USD?.monthly ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].pricing.USD.monthly = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>USDT (/mo)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="admin-input"
                      value={p.pricing?.USDT?.monthly ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].pricing.USDT.monthly = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Annual INR/mo</label>
                    <input
                      type="number"
                      className="admin-input"
                      value={p.pricing?.INR?.annualMonthly ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].pricing.INR.annualMonthly = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Annual USD/mo</label>
                    <input
                      type="number"
                      step="0.1"
                      className="admin-input"
                      value={p.pricing?.USD?.annualMonthly ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].pricing.USD.annualMonthly = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Annual USDT/mo</label>
                    <input
                      type="number"
                      step="0.1"
                      className="admin-input"
                      value={p.pricing?.USDT?.annualMonthly ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].pricing.USDT.annualMonthly = Number(e.target.value); })}
                    />
                  </div>
                </div>

                {/* Credits & Quotas */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                      {pid === 'free' ? 'Signup Credits' : 'Monthly Credits'}
                    </label>
                    <input
                      type="number"
                      className="admin-input"
                      value={pid === 'free' ? (p.signupBonusCredits ?? 90) : (p.monthlyCredits ?? 0)}
                      onChange={(e) => mutateConfig(c => {
                        const v = Math.max(0, Number(e.target.value));
                        if (pid === 'free') {
                          c.plans.free.signupBonusCredits = v;
                          c.freeSignupCredits = v;
                        } else {
                          c.plans[pid].monthlyCredits = v;
                        }
                      })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Rollover %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className="admin-input"
                      value={p.rolloverPercent ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].rolloverPercent = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Top-Up Bonus %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className="admin-input"
                      value={p.topupBonusPercent ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].topupBonusPercent = Number(e.target.value); })}
                    />
                  </div>
                </div>

                {/* Feature Entitlements */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Chat Msgs / Day</label>
                    <input
                      type="number"
                      className="admin-input"
                      value={p.chat?.dailyMessages ?? 10}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].chat.dailyMessages = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Max Thumb Res</label>
                    <select
                      className="admin-select"
                      value={p.thumbnails?.maxResolution || '1K'}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].thumbnails.maxResolution = e.target.value; })}
                    >
                      <option value="1K">1K</option>
                      <option value="2K">2K</option>
                      <option value="4K">4K</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', paddingTop: '14px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(p.thumbnails?.allowYoutubeAttach)}
                        onChange={(e) => mutateConfig(c => {
                          if (!c.plans[pid].thumbnails) c.plans[pid].thumbnails = {};
                          c.plans[pid].thumbnails.allowYoutubeAttach = e.target.checked;
                        })}
                      />
                      1-Click YT Attach
                    </label>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Design Studio</label>
                    <select
                      className="admin-select"
                      value={p.designStudio?.level || 'basic'}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].designStudio.level = e.target.value; })}
                    >
                      <option value="basic">Basic (679 Azure Neural + Core)</option>
                      <option value="standard">Standard (3,000+ Hindi & Creators)</option>
                      <option value="pro">Pro (23,800+ Full Studio)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Autopilot Slots</label>
                    <input
                      type="number"
                      min="0"
                      className="admin-input"
                      value={p.autopilot?.maxActiveSlots ?? 0}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].autopilot.maxActiveSlots = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>YT Channels Cap</label>
                    <input
                      type="number"
                      min="1"
                      className="admin-input"
                      value={p.limits?.maxYoutubeChannels ?? 1}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].limits.maxYoutubeChannels = Number(e.target.value); })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Director Free Revs</label>
                    <input
                      type="number"
                      min="0"
                      className="admin-input"
                      value={p.director?.maxFreeRevisions ?? 3}
                      onChange={(e) => mutateConfig(c => { c.plans[pid].director.maxFreeRevisions = Number(e.target.value); })}
                    />
                  </div>
                </div>

                {/* Stock Studio & BYOK */}
                <div style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--admin-border-glass)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700 }}>🎥 Stock Studio & BYOK Controls</span>
                    <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(p.stockStudio?.allowByok)}
                        onChange={(e) => mutateConfig(c => {
                          c.plans[pid].stockStudio.allowByok = e.target.checked;
                          if (e.target.checked && c.plans[pid].stockStudio.byokFeePerRender === null) {
                            c.plans[pid].stockStudio.byokFeePerRender = 2;
                          }
                        })}
                      />
                      BYOK Unlocked
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Max Paragraphs</label>
                      <input
                        type="number"
                        min="1"
                        className="admin-input"
                        value={p.stockStudio?.maxParagraphs ?? 2}
                        onChange={(e) => mutateConfig(c => { c.plans[pid].stockStudio.maxParagraphs = Number(e.target.value); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>BYOK Fee (Cr)</label>
                      <input
                        type="number"
                        min="0"
                        disabled={!p.stockStudio?.allowByok}
                        className="admin-input"
                        value={p.stockStudio?.byokFeePerRender ?? 0}
                        onChange={(e) => mutateConfig(c => { c.plans[pid].stockStudio.byokFeePerRender = Number(e.target.value); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>BYOK Mo Cap</label>
                      <input
                        type="number"
                        min="0"
                        disabled={!p.stockStudio?.allowByok}
                        className="admin-input"
                        value={p.stockStudio?.byokMonthlyCap ?? 0}
                        onChange={(e) => mutateConfig(c => { c.plans[pid].stockStudio.byokMonthlyCap = Number(e.target.value); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Max Workers</label>
                      <input
                        type="number"
                        min="1"
                        className="admin-input"
                        value={p.stockStudio?.maxConcurrentJobs ?? 1}
                        onChange={(e) => mutateConfig(c => { c.plans[pid].stockStudio.maxConcurrentJobs = Number(e.target.value); })}
                      />
                    </div>
                  </div>
                </div>

                {/* Developer API Controls */}
                <div style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--admin-border-glass)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700 }}>🔌 Developer REST API (/v1/*)</span>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(p.api?.enabled)}
                          onChange={(e) => mutateConfig(c => { c.plans[pid].api.enabled = e.target.checked; })}
                        />
                        API Enabled
                      </label>
                      <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          disabled={!p.api?.enabled}
                          checked={Boolean(p.api?.webhooksEnabled)}
                          onChange={(e) => mutateConfig(c => { c.plans[pid].api.webhooksEnabled = e.target.checked; })}
                        />
                        Webhooks
                      </label>
                    </div>
                  </div>
                  {p.api?.enabled && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <div>
                          <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Rate Limit (RPM)</label>
                          <input
                            type="number"
                            min="1"
                            className="admin-input"
                            value={p.api?.rpm ?? 5}
                            onChange={(e) => mutateConfig(c => { c.plans[pid].api.rpm = Number(e.target.value); })}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Max API Keys</label>
                          <input
                            type="number"
                            min="1"
                            className="admin-input"
                            value={p.api?.maxKeys ?? 1}
                            onChange={(e) => mutateConfig(c => { c.plans[pid].api.maxKeys = Number(e.target.value); })}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {API_SCOPE_OPTIONS.map(sc => {
                          const has = (p.api?.allowedScopes || []).includes(sc.id);
                          return (
                            <label key={sc.id} style={{ fontSize: '11.5px', display: 'flex', gap: '4px', alignItems: 'center', cursor: 'pointer', padding: '3px 8px', borderRadius: '6px', background: has ? 'rgba(6,182,212,0.16)' : 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                              <input
                                type="checkbox"
                                checked={has}
                                onChange={(e) => mutateConfig(c => {
                                  const set = new Set(c.plans[pid].api.allowedScopes || []);
                                  if (e.target.checked) set.add(sc.id);
                                  else set.delete(sc.id);
                                  c.plans[pid].api.allowedScopes = Array.from(set);
                                })}
                              />
                              {sc.label}
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: FEATURE CREDITS & MARGIN LAB */}
      {activeTab === 'costs' && config?.features && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Margin Simulator */}
          {marginAnalysis && (
            <div className="admin-card" style={{ borderColor: 'rgba(16, 185, 129, 0.35)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>📊 Real-Time Margin & API Break-Even Simulator</h3>
                  <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>
                    Worst-case full-stack 75s video est cost: <strong>${marginAnalysis.fullStackCostUsd.toFixed(2)} (₹{(marginAnalysis.fullStackCostUsd * marginAnalysis.usdToInr).toFixed(0)})</strong> · Native 480p: <strong>${marginAnalysis.nativeStackCostUsd.toFixed(2)}</strong> · Stock Short: <strong>${marginAnalysis.stockEdgeCostUsd.toFixed(2)}</strong>
                  </div>
                </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <label style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>USD→INR Rate:</label>
                      <input
                        type="number"
                        className="admin-input"
                        style={{ width: '76px', padding: '5px 8px' }}
                        value={config.costAssumptions?.usdToInr ?? 86}
                        onChange={(e) => mutateConfig(c => { c.costAssumptions.usdToInr = Number(e.target.value); })}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '8px', marginBottom: '12px' }}>
                    {[
                      ['kieVideoClipUsd', 'Kie Video Clip ($)'],
                      ['kieImageUsd', 'Kie Image ($)'],
                      ['elevenLabsPerVideoUsd', 'ElevenLabs/Vid ($)'],
                      ['json2VideoPerMinUsd', 'J2V / Min ($)'],
                      ['zvidPerVideoUsd', 'Zvid/Merge ($)'],
                      ['modalPerMinUsd', 'Modal GPU/Min ($)']
                    ].map(([k, lbl]) => (
                      <div key={k}>
                        <label style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>{lbl}</label>
                        <input
                          type="number"
                          step="0.005"
                          className="admin-input"
                          style={{ padding: '5px 8px' }}
                          value={config.costAssumptions?.[k] ?? 0}
                          onChange={(e) => mutateConfig(c => {
                            if (!c.costAssumptions) c.costAssumptions = {};
                            c.costAssumptions[k] = Number(e.target.value);
                          })}
                        />
                      </div>
                    ))}
                  </div>
              <div className="admin-grid-3">
                {marginAnalysis.planMargins.map(pm => (
                  <div key={pm.id} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                    <div style={{ fontWeight: 800, fontSize: '14px' }}>{pm.name} (₹{pm.inrPrice} / ${pm.usdPrice})</div>
                    <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', marginTop: '4px' }}>
                      {pm.credits} Cr → <strong>₹{pm.inrPerCr.toFixed(2)}/Cr</strong> · <strong>${pm.usdPerCr.toFixed(4)}/Cr</strong>
                    </div>
                    <div style={{
                      fontSize: '12.5px', fontWeight: 700, marginTop: '6px',
                      color: pm.grossMarginInrPct >= 20 ? 'var(--admin-accent-green)' : (pm.grossMarginInrPct > 0 ? 'var(--admin-accent-amber)' : 'var(--admin-accent-red)')
                    }}>
                      Worst-Case Gross Margin: {pm.grossMarginInrPct.toFixed(1)}% (INR) / {pm.grossMarginUsdPct.toFixed(1)}% (USD)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Templates Credit Schedule */}
          <div className="admin-card">
            <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: 800 }}>⚡ AI Templates Credit Schedule</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {TEMPLATE_KEYS.map(slug => {
                const t = config.features.templates[slug] || { label: slug, credits: 65, minPlan: 'free', enabled: true };
                return (
                  <div key={slug} style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 100px 130px 80px', gap: '12px', alignItems: 'center', padding: '10px 12px', borderRadius: '10px', background: 'var(--admin-bg-elevated)' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{t.label}</div>
                      <code style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>{slug}</code>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>{t.upstreamProfile}</div>
                    <div>
                      <label style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>Credits</label>
                      <input
                        type="number"
                        min="0"
                        className="admin-input"
                        style={{ padding: '6px 8px' }}
                        value={t.credits ?? 65}
                        onChange={(e) => mutateConfig(c => { c.features.templates[slug].credits = Math.max(0, Number(e.target.value)); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>Min Tier</label>
                      <select
                        className="admin-select"
                        style={{ padding: '6px 8px' }}
                        value={t.minPlan || 'free'}
                        onChange={(e) => mutateConfig(c => { c.features.templates[slug].minPlan = e.target.value; })}
                      >
                        {PLAN_IDS.map(pid => <option key={pid} value={pid}>{pid.toUpperCase()}</option>)}
                      </select>
                    </div>
                    <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={t.enabled !== false}
                        onChange={(e) => mutateConfig(c => { c.features.templates[slug].enabled = e.target.checked; })}
                      />
                      Active
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Director, Stock Studio, Chat, Design, Thumbnails */}
          <div className="admin-grid-2">
            {/* AI Director */}
            <div className="admin-card" style={{ gap: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>🎬 Dashboard AI Director (/video)</h3>
              <div className="admin-grid-2">
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Base 1080p Credits</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.director.baseCredits ?? 75}
                    onChange={(e) => mutateConfig(c => { c.features.director.baseCredits = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>4K Director Credits</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.director.fourKCredits ?? 95}
                    onChange={(e) => mutateConfig(c => { c.features.director.fourKCredits = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Extra Revision Fee (Cr)</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.director.extraRevisionCredits ?? 2}
                    onChange={(e) => mutateConfig(c => { c.features.director.extraRevisionCredits = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Stage-1 Cancel Refund (Cr)</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.director.stage1CancelRefundCredits ?? 70}
                    onChange={(e) => mutateConfig(c => { c.features.director.stage1CancelRefundCredits = Number(e.target.value); })}
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', paddingTop: '18px' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(config.features.director.autoRefundOnError)}
                    onChange={(e) => mutateConfig(c => { c.features.director.autoRefundOnError = e.target.checked; })}
                  />
                  Auto-Refund on n8n Error
                </label>
              </div>
            </div>

            {/* Stock Studio */}
            <div className="admin-card" style={{ gap: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>🎥 Stock Studio (Bang API Credits)</h3>
              <div className="admin-grid-2">
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>EdgeTTS / Free Voice Render (Cr)</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.stockStudio.edgeTtsCredits ?? 12}
                    onChange={(e) => mutateConfig(c => { c.features.stockStudio.edgeTtsCredits = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Paid Voice Render (ElevenLabs/J2V)</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.stockStudio.paidVoiceCredits ?? 22}
                    onChange={(e) => mutateConfig(c => { c.features.stockStudio.paidVoiceCredits = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Long-Video Threshold (Sec)</label>
                  <input
                    type="number"
                    min="30"
                    className="admin-input"
                    value={config.features.stockStudio.longVideoThresholdSec ?? 90}
                    onChange={(e) => mutateConfig(c => { c.features.stockStudio.longVideoThresholdSec = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Long-Video Extra (&gt;90s / 60s)</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.features.stockStudio.longVideoExtraPer60s ?? 8}
                    onChange={(e) => mutateConfig(c => { c.features.stockStudio.longVideoExtraPer60s = Number(e.target.value); })}
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', paddingTop: '18px' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(config.features.stockStudio.autoRefundOnFail)}
                    onChange={(e) => mutateConfig(c => { c.features.stockStudio.autoRefundOnFail = e.target.checked; })}
                  />
                  Auto-Refund on Render Fail
                </label>
              </div>
            </div>

            {/* Simple Chat Mode */}
            <div className="admin-card" style={{ gap: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>💬 BangAI Chat Metering (Simple Model)</h3>
              <div className="admin-grid-2">
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Metering Mode</label>
                  <select
                    className="admin-select"
                    value={config.features.chat.meteringMode || 'daily_messages'}
                    onChange={(e) => mutateConfig(c => { c.features.chat.meteringMode = e.target.value; })}
                  >
                    <option value="daily_messages">Daily Free Messages + Overflow Credits</option>
                    <option value="per_message_credit">Flat Credits Per Message</option>
                    <option value="unlimited">Free Unlimited (Auth Required)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Credit Cost Per Message</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={config.features.chat.creditCostPerMessage ?? 1}
                    onChange={(e) => mutateConfig(c => { c.features.chat.creditCostPerMessage = Number(e.target.value); })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(config.features.chat.overflowChargesCredits)}
                    onChange={(e) => mutateConfig(c => { c.features.chat.overflowChargesCredits = e.target.checked; })}
                  />
                  Charge Credits After Daily Limit
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(config.features.chat.countFiestaPerModel)}
                    onChange={(e) => mutateConfig(c => { c.features.chat.countFiestaPerModel = e.target.checked; })}
                  />
                  Count Fiesta Arena Per Model Queried
                </label>
              </div>
              <div style={{ marginTop: '6px' }}>
                <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Free Tier Included Models (comma-separated)</label>
                <input
                  type="text"
                  className="admin-input"
                  value={(config.features.chat.freeModelsOnly || ['bang-ai-auto', 'bang-ai-flash', 'bang-ai-search']).join(', ')}
                  onChange={(e) => mutateConfig(c => {
                    c.features.chat.freeModelsOnly = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                  })}
                />
              </div>
            </div>

            {/* Thumbnails & Design Studio */}
            <div className="admin-card" style={{ gap: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>🖼️ Thumbnails & 🎨 Design Studio</h3>
              <div className="admin-grid-3">
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Global Thumb Mult</label>
                  <input
                    type="number"
                    step="0.1"
                    className="admin-input"
                    value={config.features.thumbnails.globalMultiplier ?? 1}
                    onChange={(e) => mutateConfig(c => { c.features.thumbnails.globalMultiplier = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>2K Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    className="admin-input"
                    value={config.features.thumbnails.resolutionMultipliers?.['2K'] ?? 1.5}
                    onChange={(e) => mutateConfig(c => { c.features.thumbnails.resolutionMultipliers['2K'] = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>4K Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    className="admin-input"
                    value={config.features.thumbnails.resolutionMultipliers?.['4K'] ?? 2.25}
                    onChange={(e) => mutateConfig(c => { c.features.thumbnails.resolutionMultipliers['4K'] = Number(e.target.value); })}
                  />
                </div>
              </div>
              <div className="admin-grid-2">
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Prompt Enhancer Fee (Cr)</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={config.features.thumbnails.promptEnhancerCredits ?? 0}
                    onChange={(e) => mutateConfig(c => { c.features.thumbnails.promptEnhancerCredits = Number(e.target.value); })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>1-Click YT Attach Fee (Cr)</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={config.features.thumbnails.youtubeAttachCredits ?? 2}
                    onChange={(e) => mutateConfig(c => { c.features.thumbnails.youtubeAttachCredits = Number(e.target.value); })}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '14px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={config.features.thumbnails.autoRefundOnFail !== false}
                      onChange={(e) => mutateConfig(c => { c.features.thumbnails.autoRefundOnFail = e.target.checked; })}
                    />
                    Auto-Refund Failed Thumbnails
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={config.features.designStudio?.freeCacheReplay !== false}
                      onChange={(e) => mutateConfig(c => {
                        if (!c.features.designStudio) c.features.designStudio = {};
                        c.features.designStudio.freeCacheReplay = e.target.checked;
                      })}
                    />
                    Free Cache Replay (Design Studio)
                  </label>
                </div>
              </div>
              <div className="admin-grid-3">
                {['basic', 'standard', 'pro'].map(tierKey => (
                  <div key={tierKey}>
                    <label style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>{tierKey.toUpperCase()} Voices Cap</label>
                    <input
                      type="number"
                      min="1"
                      className="admin-input"
                      value={config.features.designStudio?.voiceTierCounts?.[tierKey] ?? (tierKey === 'basic' ? 679 : tierKey === 'standard' ? 3000 : 23000)}
                      onChange={(e) => mutateConfig(c => {
                        if (!c.features.designStudio) c.features.designStudio = {};
                        if (!c.features.designStudio.voiceTierCounts) c.features.designStudio.voiceTierCounts = {};
                        c.features.designStudio.voiceTierCounts[tierKey] = Number(e.target.value);
                      })}
                    />
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                Synced with <strong>{thumbModels.length} live Thumbnail Studio models</strong> in MongoDB Atlas. Cached MD5 Voice/Subtitle previews are {config.features.designStudio?.freeCacheReplay !== false ? 'FREE (0 quota cost)' : 'counted'}.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TOP-UPS, PROMOS & SAFEGUARDS */}
      {activeTab === 'topups' && config && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="admin-card">
            <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: 800 }}>🪙 Pay-As-You-Go Credit Top-Up Packs (Never Expire)</h3>
            <div className="admin-grid-2">
              {(config.topupPacks || []).map((pack, idx) => (
                <div key={pack.id} style={{ padding: '14px', borderRadius: '12px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ fontWeight: 700 }}
                      value={pack.name}
                      onChange={(e) => mutateConfig(c => { c.topupPacks[idx].name = e.target.value; })}
                    />
                    <label style={{ fontSize: '12px', display: 'flex', gap: '6px', alignItems: 'center', whiteSpace: 'nowrap' }}>
                      <input
                        type="checkbox"
                        checked={pack.active !== false}
                        onChange={(e) => mutateConfig(c => { c.topupPacks[idx].active = e.target.checked; })}
                      />
                      Active
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Credits</label>
                      <input
                        type="number"
                        className="admin-input"
                        value={pack.credits}
                        onChange={(e) => mutateConfig(c => { c.topupPacks[idx].credits = Number(e.target.value); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>INR (₹)</label>
                      <input
                        type="number"
                        className="admin-input"
                        value={pack.pricing?.INR ?? 0}
                        onChange={(e) => mutateConfig(c => { c.topupPacks[idx].pricing.INR = Number(e.target.value); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>USD ($)</label>
                      <input
                        type="number"
                        className="admin-input"
                        value={pack.pricing?.USD ?? 0}
                        onChange={(e) => mutateConfig(c => { c.topupPacks[idx].pricing.USD = Number(e.target.value); })}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>USDT</label>
                      <input
                        type="number"
                        className="admin-input"
                        value={pack.pricing?.USDT ?? 0}
                        onChange={(e) => mutateConfig(c => { c.topupPacks[idx].pricing.USDT = Number(e.target.value); })}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="admin-grid-2">
            {/* Anti-Abuse Controls */}
            <div className="admin-card" style={{ gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>🛡️ Free Tier & Anti-Abuse Safeguards</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.globalFreeSignupEnabled !== false}
                  onChange={(e) => mutateConfig(c => { c.globalFreeSignupEnabled = e.target.checked; })}
                />
                Grant Free Signup Welcome Credits Automatically
              </label>
              <div className="admin-grid-2">
                <div>
                  <label style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>Signup Credits Granted</label>
                  <input
                    type="number"
                    className="admin-input"
                    value={config.freeSignupCredits ?? 90}
                    onChange={(e) => mutateConfig(c => {
                      const v = Math.max(0, Number(e.target.value));
                      c.freeSignupCredits = v;
                      if (c.plans?.free) c.plans.free.signupBonusCredits = v;
                    })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>Max Free Bonus / IP / 24h</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={config.maxFreeSignupsPerIpPer24h ?? 2}
                    onChange={(e) => mutateConfig(c => { c.maxFreeSignupsPerIpPer24h = Number(e.target.value); })}
                  />
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--admin-border)', paddingTop: '10px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer', fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(config?.security?.enforceModalHmac)}
                    onChange={(e) => mutateConfig(c => {
                      if (!c.security) c.security = {};
                      c.security.enforceModalHmac = e.target.checked;
                    })}
                  />
                  Enforce Strict HMAC Signatures (Modal ↔ Netlify)
                </label>
                <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', marginTop: '4px' }}>
                  Protects <code>get-system-keys</code>, Modal callbacks, and POST cron triggers. Keep OFF until Modal clusters are redeployed with HMAC signing, then flip ON + Save!
                </div>
              </div>
            </div>

            {/* Promo Coupons */}
            <div className="admin-card" style={{ gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>🏷️ Promo & Discount Coupons</h3>
              <form onSubmit={handleAddPromo} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px', alignItems: 'end' }}>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Code</label>
                  <input
                    type="text"
                    placeholder="LAUNCH25"
                    className="admin-input"
                    value={newPromo.code}
                    onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>% Off</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="admin-input"
                    value={newPromo.discountPercent}
                    onChange={(e) => setNewPromo({ ...newPromo, discountPercent: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Bonus Cr</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={newPromo.bonusCredits}
                    onChange={(e) => setNewPromo({ ...newPromo, bonusCredits: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Currency Scope</label>
                  <select
                    className="admin-select"
                    value={newPromo.currencyScope}
                    onChange={(e) => setNewPromo({ ...newPromo, currencyScope: e.target.value })}
                  >
                    <option value="ALL">ALL</option>
                    <option value="INR">INR Only</option>
                    <option value="USD">USD Only</option>
                    <option value="USDT">USDT Only</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Max Uses</label>
                  <input
                    type="number"
                    min="1"
                    className="admin-input"
                    value={newPromo.maxUses}
                    onChange={(e) => setNewPromo({ ...newPromo, maxUses: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Expires On</label>
                  <input
                    type="date"
                    className="admin-input"
                    value={newPromo.expiresAt}
                    onChange={(e) => setNewPromo({ ...newPromo, expiresAt: e.target.value })}
                  />
                </div>
                <button type="submit" className="admin-btn admin-btn-success">+ Add</button>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {(config.promoCodes || []).length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>No promo codes configured yet. Remember to click Save after adding!</div>
                ) : (
                  (config.promoCodes || []).map((pr, i) => (
                    <div key={pr.code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: '8px', background: 'var(--admin-bg-elevated)' }}>
                      <div>
                        <strong>{pr.code}</strong> · {pr.discountPercent}% off · +{pr.bonusCredits} bonus Cr · Scope {pr.currencyScope || 'ALL'} · Used {pr.usedCount || 0}/{pr.maxUses}{pr.expiresAt ? ` · Exp ${String(pr.expiresAt).slice(0, 10)}` : ''}
                      </div>
                      <button
                        type="button"
                        className="admin-btn admin-btn-danger"
                        style={{ padding: '4px 10px', fontSize: '11.5px' }}
                        onClick={() => mutateConfig(c => { c.promoCodes.splice(i, 1); })}
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LIVE CREDIT LEDGER */}
      {activeTab === 'ledger' && (
        <div className="admin-card" style={{ gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>📒 Immutable Credit Transactions Ledger</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder="Filter by email..."
                className="admin-input"
                style={{ width: '210px', padding: '7px 10px' }}
                value={ledgerEmail}
                onChange={(e) => setLedgerEmail(e.target.value)}
              />
              <select className="admin-select" style={{ width: 'auto', padding: '7px 10px' }} value={ledgerType} onChange={(e) => setLedgerType(e.target.value)}>
                <option value="ALL">All Types</option>
                <option value="signup_bonus">signup_bonus</option>
                <option value="debit_reserve">debit_reserve</option>
                <option value="shadow_debit">shadow_debit</option>
                <option value="refund">refund</option>
                <option value="admin_adjust">admin_adjust</option>
                <option value="subscription_grant">subscription_grant</option>
              </select>
              <select className="admin-select" style={{ width: 'auto', padding: '7px 10px' }} value={ledgerFeature} onChange={(e) => setLedgerFeature(e.target.value)}>
                <option value="ALL">All Features</option>
                <option value="signup_bonus">signup_bonus</option>
                <option value="template_world-mysteries">template_world-mysteries</option>
                <option value="template_3am-horror">template_3am-horror</option>
                <option value="template_islamic-stories-hindi">template_islamic-stories-hindi</option>
                <option value="template_islamic-stories-60s">template_islamic-stories-60s</option>
                <option value="template_islamic-stories-60s-cinema">template_islamic-stories-60s-cinema</option>
                <option value="template_what-actually-happens">template_what-actually-happens</option>
                <option value="template_could-you-survive">template_could-you-survive</option>
                <option value="template_kannada-survival-science">template_kannada-survival-science</option>
                <option value="template_kannada-epic-mythology">template_kannada-epic-mythology</option>
                <option value="template_last-24-hours">template_last-24-hours</option>
                <option value="template_time-travel-influencer">template_time-travel-influencer</option>
                <option value="template_family-micro-drama">template_family-micro-drama</option>
                <option value="ai_director">ai_director</option>
                <option value="ai_director_4k">ai_director_4k</option>
                <option value="thumbnail_gen">thumbnail_gen</option>
                <option value="stock_studio_bang">stock_studio_bang</option>
                <option value="stock_byok_fee">stock_byok_fee</option>
                <option value="chat_message">chat_message</option>
                <option value="migration_free_sandbox">migration_free_sandbox</option>
                <option value="admin_adjust">admin_adjust</option>
              </select>
              <button type="button" onClick={loadLedger} className="admin-btn admin-btn-primary">
                {loadingLedger ? 'Loading...' : '🔍 Query Ledger'}
              </button>
              <button type="button" onClick={handleExportLedgerCsv} disabled={ledgerRows.length === 0} className="admin-btn admin-btn-secondary">
                ⬇ Export CSV
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--admin-border-glass)', color: 'var(--admin-text-sub)' }}>
                  <th style={{ padding: '8px' }}>Time</th>
                  <th style={{ padding: '8px' }}>User</th>
                  <th style={{ padding: '8px' }}>Type</th>
                  <th style={{ padding: '8px' }}>Feature</th>
                  <th style={{ padding: '8px' }}>Delta</th>
                  <th style={{ padding: '8px' }}>Balance</th>
                  <th style={{ padding: '8px' }}>Details / Reference</th>
                </tr>
              </thead>
              <tbody>
                {ledgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                      No transactions recorded yet matching this filter.
                    </td>
                  </tr>
                ) : ledgerRows.map(tx => (
                  <tr key={tx._id} style={{ borderBottom: '1px solid var(--admin-border-glass)' }}>
                    <td style={{ padding: '8px', whiteSpace: 'nowrap', color: 'var(--admin-text-sub)' }}>
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleString() : '—'}
                    </td>
                    <td style={{ padding: '8px', fontWeight: 600 }}>{tx.userEmail || tx.userId}</td>
                    <td style={{ padding: '8px' }}>
                      <span className="admin-badge" style={{ fontSize: '11px' }}>{tx.type}{tx.shadowMode ? ' (shadow)' : ''}</span>
                    </td>
                    <td style={{ padding: '8px' }}>{tx.feature}</td>
                    <td style={{ padding: '8px', fontWeight: 800, color: tx.amount > 0 ? '#10b981' : (tx.amount < 0 ? '#ef4444' : 'var(--admin-text-sub)') }}>
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </td>
                    <td style={{ padding: '8px' }}>{tx.balanceBefore ?? '—'} → <strong>{tx.balanceAfter ?? '—'}</strong></td>
                    <td style={{ padding: '8px', fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
                      {tx.metadata?.reason || tx.referenceId || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: USER OVERRIDES & MIGRATION */}
      {activeTab === 'users' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Bulk Migrate Tool */}
          <div className="admin-card" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderColor: 'rgba(245, 158, 11, 0.35)' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>🔄 Legacy User Normalization Utility</h3>
              <div style={{ fontSize: '12px', color: 'var(--admin-text-sub)', marginTop: '4px' }}>
                Convert existing users to <strong>Free Sandbox</strong> with <strong>{config?.freeSignupCredits ?? 90} Credits</strong> & audit ledger rows.
              </div>
              <label style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={preserveUnlimitedOnMigrate}
                  onChange={(e) => setPreserveUnlimitedOnMigrate(e.target.checked)}
                />
                Skip users marked <code>unlimitedCredits</code>
              </label>
            </div>
            <button
              type="button"
              onClick={handleBulkMigrateToFree}
              disabled={migratingUsers}
              className="admin-btn admin-btn-danger"
            >
              {migratingUsers ? 'Migrating...' : `Convert All to Free (${config?.freeSignupCredits ?? 90} Cr)`}
            </button>
          </div>

          {/* Search & Table */}
          <div className="admin-card" style={{ gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>👥 User Plan & Two-Bucket Credit Controls</h3>
              <form onSubmit={handleSearchUsers} style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Search user email, name, plan..."
                  className="admin-input"
                  style={{ width: '240px', padding: '8px 12px' }}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
                <button type="submit" disabled={searchingUsers} className="admin-btn admin-btn-secondary">
                  {searchingUsers ? 'Searching...' : 'Search Server'}
                </button>
              </form>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--admin-border-glass)', color: 'var(--admin-text-sub)' }}>
                    <th style={{ padding: '8px' }}>Creator</th>
                    <th style={{ padding: '8px' }}>Email</th>
                    <th style={{ padding: '8px' }}>Plan</th>
                    <th style={{ padding: '8px' }}>Sub Credits</th>
                    <th style={{ padding: '8px' }}>Top-Up Credits</th>
                    <th style={{ padding: '8px' }}>Total</th>
                    <th style={{ padding: '8px' }}>Flags</th>
                    <th style={{ padding: '8px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--admin-border-glass)' }}>
                      <td style={{ padding: '8px', fontWeight: 700 }}>{u.name}</td>
                      <td style={{ padding: '8px' }}>{u.email}</td>
                      <td style={{ padding: '8px' }}>
                        <span className="admin-badge" style={{ fontSize: '11px' }}>{u.plan}</span>
                      </td>
                      <td style={{ padding: '8px' }}>{u.subscriptionCredits ?? 0}</td>
                      <td style={{ padding: '8px' }}>{u.topupCredits ?? u.credits ?? 0}</td>
                      <td style={{ padding: '8px', fontWeight: 800, color: 'var(--admin-accent-cyan)' }}>{u.credits}</td>
                      <td style={{ padding: '8px', fontSize: '11px' }}>
                        {u.unlimitedCredits && <span style={{ color: '#10b981', marginRight: '6px' }}>∞ UNLIMITED</span>}
                        {u.isBanned && <span style={{ color: '#ef4444' }}>🚫 BANNED</span>}
                        {!u.unlimitedCredits && !u.isBanned && 'Normal'}
                      </td>
                      <td style={{ padding: '8px' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenUserOverride(u)}
                          className="admin-btn admin-btn-secondary"
                          style={{ padding: '5px 10px', fontSize: '11.5px' }}
                        >
                          Edit Billing
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* User Billing Override Modal */}
      {editingUser && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px'
        }}>
          <div className="admin-card" style={{ maxWidth: '520px', width: '100%', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Edit User Billing: {editingUser.email}</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="admin-btn admin-btn-secondary" style={{ padding: '4px 10px' }}>✕</button>
            </div>
            {overrideError && (
              <div style={{
                padding: '9px 12px', borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#fca5a5', fontSize: '12.5px', fontWeight: 600
              }}>
                {overrideError}
              </div>
            )}
            <form onSubmit={handleSaveUserOverride} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>Assign Plan Tier</label>
                <select
                  className="admin-select"
                  value={userOverrideForm.planId}
                  onChange={(e) => setUserOverrideForm({ ...userOverrideForm, planId: e.target.value })}
                >
                  {PLAN_IDS.map(pid => (
                    <option key={pid} value={pid}>{config?.plans?.[pid]?.name || pid} ({pid})</option>
                  ))}
                </select>
              </div>
              <div className="admin-grid-2">
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>Subscription Credits</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={userOverrideForm.setSubscriptionCredits}
                    onChange={(e) => setUserOverrideForm({ ...userOverrideForm, setSubscriptionCredits: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>Top-Up Credits (Never Expire)</label>
                  <input
                    type="number"
                    min="0"
                    className="admin-input"
                    value={userOverrideForm.setTopupCredits}
                    onChange={(e) => setUserOverrideForm({ ...userOverrideForm, setTopupCredits: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '16px' }}>
                <label style={{ fontSize: '12.5px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={userOverrideForm.unlimitedCredits}
                    onChange={(e) => setUserOverrideForm({ ...userOverrideForm, unlimitedCredits: e.target.checked })}
                  />
                  ∞ Unlimited Credits (Owner/VIP)
                </label>
                <label style={{ fontSize: '12.5px', display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer', color: '#ef4444' }}>
                  <input
                    type="checkbox"
                    checked={userOverrideForm.isBanned}
                    onChange={(e) => setUserOverrideForm({ ...userOverrideForm, isBanned: e.target.checked })}
                  />
                  🚫 Suspend / Ban User
                </label>
              </div>
              {userOverrideForm.isBanned && (
                <div>
                  <label style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>Ban Reason</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={userOverrideForm.banReason}
                    onChange={(e) => setUserOverrideForm({ ...userOverrideForm, banReason: e.target.value })}
                  />
                </div>
              )}
              <div>
                <label style={{ fontSize: '12px', color: 'var(--admin-text-sub)' }}>Audit Reason</label>
                <input
                  type="text"
                  className="admin-input"
                  value={userOverrideForm.reason}
                  onChange={(e) => setUserOverrideForm({ ...userOverrideForm, reason: e.target.value })}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button type="button" onClick={() => setEditingUser(null)} className="admin-btn admin-btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="admin-btn admin-btn-primary">
                  {saving ? 'Saving...' : 'Apply Billing Override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
