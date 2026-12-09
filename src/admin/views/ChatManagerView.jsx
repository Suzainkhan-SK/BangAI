import React, { useState, useEffect, useMemo } from 'react';
import {
  Server,
  Key,
  Layers,
  Sliders,
  Brain,
  Play,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  Zap,
  Globe,
  RotateCcw,
  Save,
  Sparkles,
  CheckCircle2,
  XCircle,
  Search,
  Activity,
  Power
} from 'lucide-react';
import { adminService } from '../adminService';

const TABS = [
  { id: 'providers', label: 'Providers & API Keys', icon: Server },
  { id: 'models', label: 'Models & Hidden Fallback', icon: Layers },
  { id: 'routing', label: 'Rotation, Thinking & Memory', icon: Sliders },
  { id: 'logs', label: 'Live Chat Logs', icon: Activity },
  { id: 'memories', label: 'User Memory Inspector', icon: Brain },
  { id: 'playground', label: 'Live AI Playground', icon: Play }
];

const DIALECT_OPTIONS = [
  { value: 'auto_smart', label: 'Auto Smart Multi-Protocol (Anthropic + Responses + Chat)' },
  { value: 'openai', label: 'OpenAI Compatible (/chat/completions)' },
  { value: 'openai_responses', label: 'OpenAI Responses API (/responses)' },
  { value: 'anthropic', label: 'Anthropic Messages API (/messages)' }
];

const BALANCE_TYPE_OPTIONS = [
  { value: 'xkiro_usage', label: 'xKiro Usage API (/usage)' },
  { value: 'freemodel_quota', label: 'FreeModel Quota Headers (/models + X-RateLimit)' },
  { value: 'openai_billing', label: 'OpenAI / OneAPI Billing (/dashboard/billing/subscription)' },
  { value: 'custom_get', label: 'Custom Balance GET Endpoint' },
  { value: 'probe_chat', label: 'Models Endpoint Auth Probe (/models)' }
];

function StatusPill({ status }) {
  const s = String(status || 'active').toLowerCase();
  const styles = {
    active: { bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.35)', text: 'ACTIVE' },
    low: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.35)', text: 'LOW' },
    rate_limited: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.35)', text: 'RATE LIMITED' },
    exhausted: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.35)', text: 'EXHAUSTED' },
    invalid: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.35)', text: 'INVALID' },
    error: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.35)', text: 'ERROR' }
  }[s] || { bg: 'rgba(148, 163, 184, 0.14)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)', text: s.toUpperCase() };

  return (
    <span style={{
      padding: '2px 8px',
      borderRadius: '99px',
      fontSize: '10px',
      fontWeight: 800,
      letterSpacing: '0.04em',
      background: styles.bg,
      color: styles.color,
      border: `1px solid ${styles.border}`
    }}>
      {styles.text}
    </span>
  );
}

export default function ChatManagerView() {
  const [activeTab, setActiveTab] = useState('providers');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [config, setConfig] = useState(null);
  const [telemetry, setTelemetry] = useState({ memoryUsers: 0, chatSessions: 0, dashboardChatThreads: 0 });

  // Visible keys map & copy indicator
  const [revealedKeys, setRevealedKeys] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  // Add key drafts per provider
  const [newKeyDrafts, setNewKeyDrafts] = useState({});
  const [newModelDrafts, setNewModelDrafts] = useState({});
  const [checkingKeyMap, setCheckingKeyMap] = useState({});
  const [probingProviderMap, setProbingProviderMap] = useState({});
  const [probeReportByProvider, setProbeReportByProvider] = useState({});

  // Add Provider modal/form
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [newProvider, setNewProvider] = useState({
    name: '',
    id: '',
    baseUrl: 'https://',
    dialect: 'auto_smart',
    priority: 3,
    timeoutMs: 18000,
    apiKey: '',
    apiKeyLabel: 'Primary Key #1',
    balanceType: 'openai_billing',
    balanceEndpoint: '',
    modelsText: ''
  });

  // Add Tier Model form
  const [showAddModel, setShowAddModel] = useState(false);
  const [newTierModel, setNewTierModel] = useState({
    key: '',
    name: '',
    badge: 'PRO',
    tag: 'Custom • Managed Tier',
    desc: '',
    tier: 'pro',
    providerId: 'bansos',
    modelId: ''
  });

  // User Memories Inspector
  const [userMemories, setUserMemories] = useState([]);
  const [loadingMemories, setLoadingMemories] = useState(false);
  const [memorySearch, setMemorySearch] = useState('');

  // Live Chat Telemetry Logs
  const [chatLogs, setChatLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [logsAutoRefresh, setLogsAutoRefresh] = useState(true);
  const [logStatusFilter, setLogStatusFilter] = useState('ALL');
  const [logProviderFilter, setLogProviderFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');

  // Live AI Playground
  const [playModel, setPlayModel] = useState('bang-ai-auto');
  const [playPrompt, setPlayPrompt] = useState('Give me a 3-point viral strategy breakdown + 1 sample YouTube Short hook about ancient underground cities.');
  const [playTemp, setPlayTemp] = useState(0.7);
  const [playOutput, setPlayOutput] = useState('');
  const [playReasoning, setPlayReasoning] = useState('');
  const [playMeta, setPlayMeta] = useState(null);
  const [playRunning, setPlayRunning] = useState(false);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await adminService.getChatManagerConfig();
      if (res.success && res.data) {
        setConfig(res.data);
        if (res.telemetry) setTelemetry(res.telemetry);
      } else {
        showToast(res.error || 'Failed to load Chat Manager configuration', 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchMemories = async () => {
    setLoadingMemories(true);
    try {
      const res = await adminService.getChatMemories(50);
      if (res.success && Array.isArray(res.memories)) {
        setUserMemories(res.memories);
      }
    } finally {
      setLoadingMemories(false);
    }
  };

  const fetchLogs = async ({ silent = false } = {}) => {
    if (!silent) setLoadingLogs(true);
    try {
      const res = await adminService.getChatLogs({
        limit: 100,
        status: logStatusFilter,
        provider: logProviderFilter,
        search: logSearch
      });
      if (res.success && Array.isArray(res.logs)) {
        setChatLogs(res.logs);
        setLogsError('');
      } else if (!silent) {
        setLogsError(res.error || 'Failed to load chat logs');
      }
    } catch (err) {
      if (!silent) setLogsError(err.message || 'Network error loading chat logs');
    } finally {
      if (!silent) setLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  useEffect(() => {
    if (activeTab === 'memories') {
      fetchMemories();
    }
    if (activeTab === 'logs') {
      fetchLogs();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'logs') return;
    fetchLogs();
    if (!logsAutoRefresh) return;
    const id = setInterval(() => fetchLogs({ silent: true }), 5000);
    return () => clearInterval(id);
  }, [activeTab, logsAutoRefresh, logStatusFilter, logProviderFilter, logSearch]);

  const providers = config?.providers || [];
  const models = config?.models || [];
  const routingSettings = config?.routingSettings || {};

  const summaryStats = useMemo(() => {
    const enabledProviders = providers.filter(p => p.enabled !== false).length;
    const allKeys = providers.flatMap(p => p.apiKeys || []);
    const healthyKeys = allKeys.filter(k => k.enabled !== false && !['invalid', 'exhausted'].includes(k.status)).length;
    const totalRawModels = providers.reduce((acc, p) => acc + (p.availableModels?.length || 0), 0);
    return {
      enabledProviders,
      totalProviders: providers.length,
      healthyKeys,
      totalKeys: allKeys.length,
      totalRawModels,
      enabledTiers: models.filter(m => m.enabled !== false).length,
      totalTiers: models.length
    };
  }, [providers, models]);

  const handleSaveAll = async (customConfig = config) => {
    if (!customConfig) return;
    setSaving(true);
    try {
      const res = await adminService.saveChatManagerConfig({
        providers: customConfig.providers,
        models: customConfig.models,
        routingSettings: customConfig.routingSettings
      });
      if (res.success && res.data) {
        setConfig(res.data);
        showToast('All chat providers, visible keys, fallback chains & memory rules saved live!');
      } else {
        showToast(res.error || 'Failed to save configuration', 'error');
      }
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!window.confirm('Reset Chat Manager to verified xKiro + FreeModel + Bansos configuration defaults?')) return;
    setSaving(true);
    try {
      const res = await adminService.resetChatManagerDefaults();
      if (res.success && res.data) {
        setConfig(res.data);
        showToast('Reset cleanly to verified xKiro + FreeModel + Bansos defaults.');
      }
    } finally {
      setSaving(false);
    }
  };

  const updateProviderField = (providerId, field, value) => {
    setConfig(prev => ({
      ...prev,
      providers: (prev.providers || []).map(p => (p.id === providerId ? { ...p, [field]: value } : p))
    }));
  };

  const updateProviderBalanceField = (providerId, field, value) => {
    setConfig(prev => ({
      ...prev,
      providers: (prev.providers || []).map(p => (
        p.id === providerId
          ? { ...p, balanceCheck: { ...(p.balanceCheck || {}), [field]: value } }
          : p
      ))
    }));
  };

  const toggleRevealKey = (keyId) => {
    setRevealedKeys(prev => ({ ...prev, [keyId]: !prev[keyId] }));
  };

  const copyText = (id, value) => {
    navigator.clipboard.writeText(String(value || ''));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleAddKeyToProvider = async (providerId) => {
    const draft = newKeyDrafts[providerId] || {};
    const cleaned = String(draft.key || '').trim();
    if (!cleaned) {
      showToast('Enter an API key first.', 'error');
      return;
    }
    const newEntry = {
      id: `${providerId}_k_${Date.now()}`,
      label: String(draft.label || 'API Key').trim(),
      key: cleaned,
      enabled: true,
      status: 'active',
      balance: null,
      maxBalance: null,
      unit: '',
      details: 'Added via Chat Manager — click Check Balance to verify'
    };
    const nextCfg = {
      ...config,
      providers: providers.map(p => (
        p.id === providerId
          ? { ...p, apiKeys: [...(p.apiKeys || []), newEntry] }
          : p
      ))
    };
    setConfig(nextCfg);
    setNewKeyDrafts(prev => ({ ...prev, [providerId]: { key: '', label: '' } }));
    await handleSaveAll(nextCfg);
  };

  const handleDeleteKeyFromProvider = async (providerId, keyId) => {
    const nextCfg = {
      ...config,
      providers: providers.map(p => (
        p.id === providerId
          ? { ...p, apiKeys: (p.apiKeys || []).filter(k => k.id !== keyId) }
          : p
      ))
    };
    setConfig(nextCfg);
    await handleSaveAll(nextCfg);
  };

  const handleToggleKeyEnabled = (providerId, keyId) => {
    setConfig(prev => ({
      ...prev,
      providers: (prev.providers || []).map(p => (
        p.id === providerId
          ? {
              ...p,
              apiKeys: (p.apiKeys || []).map(k => (k.id === keyId ? { ...k, enabled: k.enabled === false } : k))
            }
          : p
      ))
    }));
  };

  const handleCheckKeyBalance = async ({ providerId, keyId = null, checkAll = false }) => {
    const marker = checkAll ? (providerId || 'ALL') : `${providerId}:${keyId}`;
    setCheckingKeyMap(prev => ({ ...prev, [marker]: true }));
    try {
      await handleSaveAll(config);
      const res = await adminService.checkChatKeyBalance({ providerId, keyId, checkAll });
      if (res.success && res.data) {
        setConfig(res.data);
        const count = (res.results || []).length;
        const okCount = (res.results || []).filter(r => ['active', 'low'].includes(r.status)).length;
        showToast(`Balance probe completed (${okCount}/${count} keys healthy).`);
      } else {
        showToast(res.error || 'Balance probe failed', 'error');
      }
    } finally {
      setCheckingKeyMap(prev => ({ ...prev, [marker]: false }));
    }
  };

  const handleProbeProviderModels = async (providerId, { testLive = false, pruneDead = false } = {}) => {
    setProbingProviderMap(prev => ({ ...prev, [providerId]: true }));
    try {
      await handleSaveAll(config);
      const res = await adminService.probeChatProviderModels({ providerId, testLive, pruneDead });
      if (res.success) {
        if (res.data) setConfig(res.data);
        setProbeReportByProvider(prev => ({
          ...prev,
          [providerId]: {
            discovered: res.discovered || [],
            probed: res.probed || [],
            checkedAt: new Date().toLocaleTimeString()
          }
        }));
        const workingCount = (res.probed || []).filter(m => m.working).length;
        const totalProbed = (res.probed || []).length;
        showToast(
          testLive
            ? `Live probe: ${workingCount}/${totalProbed} models responded cleanly${pruneDead ? ' & dead models pruned' : ''}.`
            : `Synced ${(res.discovered || []).length} models from ${providerId} /v1/models.`
        );
      } else {
        showToast(res.error || 'Model probe failed', 'error');
      }
    } finally {
      setProbingProviderMap(prev => ({ ...prev, [providerId]: false }));
    }
  };

  const handleAddRawModel = (providerId) => {
    const mId = String(newModelDrafts[providerId] || '').trim();
    if (!mId) return;
    setConfig(prev => ({
      ...prev,
      providers: (prev.providers || []).map(p => (
        p.id === providerId
          ? { ...p, availableModels: [...new Set([...(p.availableModels || []), mId])] }
          : p
      ))
    }));
    setNewModelDrafts(prev => ({ ...prev, [providerId]: '' }));
  };

  const handleToggleRawModelDisabled = (providerId, modelId) => {
    setConfig(prev => ({
      ...prev,
      providers: (prev.providers || []).map(p => {
        if (p.id !== providerId) return p;
        const curr = Array.isArray(p.disabledModels) ? p.disabledModels : [];
        const isDisabled = curr.includes(modelId);
        return {
          ...p,
          disabledModels: isDisabled ? curr.filter(m => m !== modelId) : [...curr, modelId]
        };
      })
    }));
  };

  const handleSetOrderedProviders = (primaryId, secondaryId) => {
    setConfig(prev => {
      const nextProviders = (prev.providers || []).map(p => {
        if (p.id === primaryId) return { ...p, priority: 1, enabled: true };
        if (secondaryId && p.id === secondaryId) return { ...p, priority: 2, enabled: true };
        return { ...p, priority: Math.max(3, Number(p.priority || 3)) };
      });
      return {
        ...prev,
        providers: nextProviders,
        routingSettings: {
          ...(prev.routingSettings || {}),
          primaryProviderId: primaryId,
          secondaryProviderId: secondaryId
        }
      };
    });
  };

  const handleRemoveRawModel = (providerId, modelId) => {
    setConfig(prev => ({
      ...prev,
      providers: (prev.providers || []).map(p => (
        p.id === providerId
          ? { ...p, availableModels: (p.availableModels || []).filter(m => m !== modelId) }
          : p
      ))
    }));
  };

  const handleCreateProvider = async (e) => {
    e.preventDefault();
    const id = String(newProvider.id || newProvider.name)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (!id || !newProvider.baseUrl.startsWith('http')) {
      showToast('Valid Provider Name, ID, and https:// Base URL are required.', 'error');
      return;
    }
    if (providers.some(p => p.id === id)) {
      showToast(`Provider ID "${id}" already exists.`, 'error');
      return;
    }
    const parsedModels = newProvider.modelsText
      .split(/[\n,]+/)
      .map(s => s.trim())
      .filter(Boolean);

    const created = {
      id,
      name: newProvider.name.trim() || id,
      baseUrl: newProvider.baseUrl.trim().replace(/\/+$/, ''),
      dialect: newProvider.dialect,
      enabled: true,
      priority: Number(newProvider.priority) || providers.length + 1,
      weight: 50,
      timeoutMs: Number(newProvider.timeoutMs) || 18000,
      streamSupported: true,
      balanceCheck: {
        type: newProvider.balanceType,
        endpoint: newProvider.balanceEndpoint || undefined,
        subscriptionEndpoint: '/dashboard/billing/subscription',
        usageEndpoint: '/dashboard/billing/usage'
      },
      keyCursor: 0,
      apiKeys: newProvider.apiKey.trim()
        ? [{
            id: `${id}_k_1`,
            label: newProvider.apiKeyLabel || 'Primary Key #1',
            key: newProvider.apiKey.trim(),
            enabled: true,
            status: 'active',
            details: 'Added by Admin'
          }]
        : [],
      availableModels: parsedModels
    };

    const nextCfg = { ...config, providers: [...providers, created] };
    setConfig(nextCfg);
    setShowAddProvider(false);
    setNewProvider({
      name: '', id: '', baseUrl: 'https://', dialect: 'openai',
      priority: providers.length + 2, timeoutMs: 18000,
      apiKey: '', apiKeyLabel: 'Primary Key #1', balanceType: 'openai_billing', balanceEndpoint: '', modelsText: ''
    });
    await handleSaveAll(nextCfg);
  };

  const handleDeleteProvider = async (providerId) => {
    if (!window.confirm(`Delete provider "${providerId}"? Make sure model tiers no longer depend on it.`)) return;
    const nextCfg = { ...config, providers: providers.filter(p => p.id !== providerId) };
    setConfig(nextCfg);
    await handleSaveAll(nextCfg);
  };

  const updateTierModel = (modelKey, updater) => {
    setConfig(prev => ({
      ...prev,
      models: (prev.models || []).map(m => (m.key === modelKey ? updater(m) : m))
    }));
  };

  const handleCreateTierModel = async (e) => {
    e.preventDefault();
    const k = String(newTierModel.key || `bang-ai-${newTierModel.name}`)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-');
    if (!k || !newTierModel.name.trim()) {
      showToast('Model key and display name are required.', 'error');
      return;
    }
    const prov = providers.find(p => p.id === newTierModel.providerId) || providers[0];
    const mId = newTierModel.modelId.trim() || prov?.availableModels?.[0] || 'gpt-6.2-astra';
    const created = {
      key: k,
      name: newTierModel.name.trim(),
      shortName: newTierModel.name.replace(/^Bang AI\s*/i, '').trim() || newTierModel.name.trim(),
      tag: newTierModel.tag || 'Custom Managed Model',
      badge: newTierModel.badge || 'PRO',
      badgeColor: 'linear-gradient(135deg, #6366f1, #ec4899)',
      desc: newTierModel.desc || 'Admin-configured Bang AI chat tier with automatic hidden fallback rotation.',
      tier: newTierModel.tier,
      enabled: true,
      maxTokens: 4096,
      temperature: 0.7,
      primary: { providerId: prov?.id || 'xkiro', modelId: mId },
      fallbackChain: [
        { providerId: 'xkiro', modelId: 'qwen/qwen3.8-max:free' },
        { providerId: 'xkiro', modelId: 'cohere/command-a' }
      ]
    };
    const nextCfg = { ...config, models: [...models, created] };
    setConfig(nextCfg);
    setShowAddModel(false);
    setNewTierModel({ key: '', name: '', badge: 'PRO', tag: 'Custom • Managed Tier', desc: '', tier: 'pro', providerId: 'bansos', modelId: '' });
    await handleSaveAll(nextCfg);
  };

  const handleDeleteTierModel = (modelKey) => {
    if (['bang-ai-auto', 'bang-ai-ultra', 'bang-ai-flash'].includes(modelKey)) {
      showToast('Core system tiers can be disabled or re-mapped, but cannot be deleted.', 'error');
      return;
    }
    setConfig(prev => ({
      ...prev,
      models: (prev.models || []).filter(m => m.key !== modelKey)
    }));
  };

  const updateRoutingField = (field, value) => {
    setConfig(prev => ({
      ...prev,
      routingSettings: { ...(prev.routingSettings || {}), [field]: value }
    }));
  };

  const handleRunPlayground = async (e) => {
    e?.preventDefault();
    if (!playPrompt.trim()) return;
    setPlayRunning(true);
    setPlayOutput('');
    setPlayReasoning('');
    setPlayMeta(null);
    try {
      const res = await adminService.testChatPrompt(
        playModel,
        routingSettings.systemPrompt,
        playPrompt,
        playTemp,
        1500
      );
      setPlayOutput(res.output || res.error || 'No content');
      setPlayReasoning(res.reasoningContent || '');
      setPlayMeta({
        success: res.success,
        routing: res.routing,
        internalMeta: res.internalMeta,
        usage: res.usage
      });
    } catch (err) {
      setPlayOutput(`Execution error: ${err.message}`);
    } finally {
      setPlayRunning(false);
    }
  };

  const handleClearUserMemory = async (memDoc, factId = null) => {
    const res = await adminService.clearUserChatMemory({
      userId: memDoc.userId,
      userEmail: memDoc.userEmail,
      factId
    });
    if (res.success) {
      showToast(factId ? 'Deleted memory fact' : `Cleared all chat memory for ${memDoc.userEmail || memDoc.userId}`);
      fetchMemories();
    }
  };

  if (loading && !config) {
    return (
      <div className="admin-view-container">
        <div className="admin-card" style={{ padding: '48px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
          Loading Bang AI Chat Control Plane...
        </div>
      </div>
    );
  }

  return (
    <div className="admin-view-container">
      {/* Header */}
      <div className="admin-view-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="admin-view-title">Bang AI Chat Mode Control Plane</h1>
          <p className="admin-view-desc">
            Manage multi-provider gateways, visible API keys with real balance checks, hidden model fallback chains, rotation strategy & persistent user chat memory.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => handleCheckKeyBalance({ checkAll: true })}
            disabled={Boolean(checkingKeyMap['ALL'])}
            className="admin-btn"
          >
            <RefreshCw size={14} className={checkingKeyMap['ALL'] ? 'animate-spin' : ''} />
            <span>{checkingKeyMap['ALL'] ? 'Checking Balances...' : 'Check All Key Balances'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={saving}
            className="admin-btn"
            title="Restore verified xKiro + Bansos default seed"
          >
            <RotateCcw size={14} />
            <span>Reset Seed</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveAll(config)}
            disabled={saving}
            className="admin-btn admin-btn-primary"
          >
            <Save size={14} />
            <span>{saving ? 'Saving...' : 'Save All Config'}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '10px',
          marginBottom: '16px',
          background: toast.type === 'error' ? 'rgba(239, 68, 68, 0.14)' : 'rgba(16, 185, 129, 0.14)',
          border: `1px solid ${toast.type === 'error' ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.4)'}`,
          color: toast.type === 'error' ? '#f87171' : '#34d399',
          fontSize: '13px',
          fontWeight: 650
        }}>
          {toast.msg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="admin-grid admin-grid-4" style={{ marginBottom: '20px' }}>
        <div className="admin-kpi-card">
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase' }}>Active Providers</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
            {summaryStats.enabledProviders} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--admin-text-sub)' }}>/ {summaryStats.totalProviders}</span>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-accent-cyan)' }}>
            Mode: {(routingSettings.providerRotationMode || 'priority_failover').replace(/_/g, ' ')}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase' }}>API Key Vault Pool</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#10b981' }}>
            {summaryStats.healthyKeys} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--admin-text-sub)' }}>/ {summaryStats.totalKeys} keys healthy</span>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
            Key Rotation: {(routingSettings.keyRotationMode || 'round_robin').replace(/_/g, ' ')}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase' }}>Verified Model Lineup</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
            {summaryStats.enabledTiers} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--admin-text-sub)' }}>tiers • {summaryStats.totalRawModels} upstream</span>
          </div>
          <div style={{ fontSize: '11.5px', color: routingSettings.enableHiddenFallback !== false ? '#10b981' : '#f59e0b' }}>
            Hidden Fallback: {routingSettings.enableHiddenFallback !== false ? 'ENABLED' : 'OFF'}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase' }}>Synced Chat & Memory</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--admin-accent-purple)' }}>
            {telemetry.memoryUsers} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--admin-text-sub)' }}>users remembered</span>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
            {telemetry.chatSessions} chat sessions • {telemetry.dashboardChatThreads} dashboard threads
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px', borderBottom: '1px solid var(--admin-border-glass)', paddingBottom: '12px' }}>
        {TABS.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`admin-btn ${active ? 'admin-btn-primary' : ''}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
                padding: '8px 14px',
                fontSize: '13px',
                fontWeight: active ? 750 : 500
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── TAB 1: PROVIDERS & VISIBLE API KEYS VAULT ─── */}
      {activeTab === 'providers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Quick Primary & Secondary Provider Failover Bar */}
          <div className="admin-card" style={{ padding: '16px 20px', border: '1px solid rgba(56, 189, 248, 0.3)', background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.06), rgba(99, 102, 241, 0.06))' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>Primary & Secondary Provider Failover Chain</h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                  Choose your active Primary Provider, Secondary Failover Provider, and routing policy. Disabled providers or models are automatically skipped.
                </p>
              </div>
              <span className="admin-badge admin-badge-cyan">
                1st: {routingSettings.primaryProviderId || providers[0]?.id || 'xkiro'} → 2nd: {routingSettings.secondaryProviderId || providers[1]?.id || 'bansos'}
              </span>
            </div>
            <div className="admin-grid admin-grid-3" style={{ gap: '12px' }}>
              <div>
                <label className="admin-label">Primary Provider (#1 Priority)</label>
                <select
                  className="admin-select"
                  value={routingSettings.primaryProviderId || providers[0]?.id || 'xkiro'}
                  onChange={e => handleSetOrderedProviders(e.target.value, routingSettings.secondaryProviderId === e.target.value ? '' : routingSettings.secondaryProviderId)}
                >
                  {providers.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id}) {p.enabled === false ? '[Disabled]' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="admin-label">Secondary Provider (#2 Failover)</label>
                <select
                  className="admin-select"
                  value={routingSettings.secondaryProviderId || ''}
                  onChange={e => handleSetOrderedProviders(routingSettings.primaryProviderId || providers[0]?.id, e.target.value)}
                >
                  <option value="">-- Automatic Next Enabled --</option>
                  {providers.filter(p => p.id !== routingSettings.primaryProviderId).map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id}) {p.enabled === false ? '[Disabled]' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="admin-label">Global Routing Strategy</label>
                <select
                  className="admin-select"
                  value={routingSettings.providerRotationMode || 'priority_failover'}
                  onChange={e => updateRoutingField('providerRotationMode', e.target.value)}
                >
                  <option value="primary_secondary">Enforce Primary → Secondary Chain Always</option>
                  <option value="priority_failover">Per-Tier Model Primary + Failover Chain</option>
                  <option value="round_robin_providers">Round-Robin Across Enabled Providers</option>
                  <option value="fastest_latency">Fastest Average Latency First</option>
                </select>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Connected LLM Service Providers ({providers.length})</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--admin-text-sub)' }}>
                Add any OpenAI-compatible, xKiro, Bansos, OpenRouter, or custom provider endpoint. Keys support eye-reveal, copying, balance polling & automatic rotation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddProvider(!showAddProvider)}
              className="admin-btn admin-btn-primary"
            >
              <Plus size={14} />
              <span>{showAddProvider ? 'Close Form' : 'Add New Provider'}</span>
            </button>
          </div>

          {showAddProvider && (
            <form onSubmit={handleCreateProvider} className="admin-card" style={{ border: '1.5px solid var(--admin-accent-cyan)', padding: '20px' }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '15px', fontWeight: 800 }}>Register New Chat Service Provider</h3>
              <div className="admin-grid admin-grid-3" style={{ gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label className="admin-label">Provider Display Name</label>
                  <input className="admin-input" placeholder="e.g. Bansos AI" value={newProvider.name} onChange={e => setNewProvider(p => ({ ...p, name: e.target.value }))} required />
                </div>
                <div>
                  <label className="admin-label">Provider Slug ID (unique)</label>
                  <input className="admin-input" placeholder="e.g. openrouter" value={newProvider.id} onChange={e => setNewProvider(p => ({ ...p, id: e.target.value }))} />
                </div>
                <div>
                  <label className="admin-label">Base URL (include /v1)</label>
                  <input className="admin-input" placeholder="https://api.example.com/v1" value={newProvider.baseUrl} onChange={e => setNewProvider(p => ({ ...p, baseUrl: e.target.value }))} required />
                </div>
                <div>
                  <label className="admin-label">API Dialect</label>
                  <select className="admin-select" value={newProvider.dialect} onChange={e => setNewProvider(p => ({ ...p, dialect: e.target.value }))}>
                    {DIALECT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="admin-label">Balance Check Type</label>
                  <select className="admin-select" value={newProvider.balanceType} onChange={e => setNewProvider(p => ({ ...p, balanceType: e.target.value }))}>
                    {BALANCE_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="admin-label">Priority / Timeout (ms)</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input type="number" className="admin-input" placeholder="Priority" value={newProvider.priority} onChange={e => setNewProvider(p => ({ ...p, priority: e.target.value }))} />
                    <input type="number" className="admin-input" placeholder="Timeout ms" value={newProvider.timeoutMs} onChange={e => setNewProvider(p => ({ ...p, timeoutMs: e.target.value }))} />
                  </div>
                </div>
              </div>
              <div className="admin-grid admin-grid-2" style={{ gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label className="admin-label">Initial API Key (Visible & Rotatable)</label>
                  <input className="admin-input" placeholder="sk-..." value={newProvider.apiKey} onChange={e => setNewProvider(p => ({ ...p, apiKey: e.target.value }))} />
                </div>
                <div>
                  <label className="admin-label">Models (comma or newline separated — optional; can auto-discover)</label>
                  <input className="admin-input" placeholder="gpt-6.2-astra, claude-fable-5.2, qwen4-max" value={newProvider.modelsText} onChange={e => setNewProvider(p => ({ ...p, modelsText: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="admin-btn" onClick={() => setShowAddProvider(false)}>Cancel</button>
                <button type="submit" className="admin-btn admin-btn-primary">Create & Save Provider</button>
              </div>
            </form>
          )}

          {providers.map((prov) => {
            const draft = newKeyDrafts[prov.id] || { key: '', label: '' };
            const isProbingModels = Boolean(probingProviderMap[prov.id]);
            const probeReport = probeReportByProvider[prov.id];
            const workingMap = new Map((probeReport?.probed || []).map(r => [r.modelId, r]));

            return (
              <div key={prov.id} className="admin-card" style={{ padding: '20px', border: prov.enabled !== false ? '1px solid var(--admin-border-glass)' : '1px dashed rgba(239,68,68,0.4)', opacity: prov.enabled !== false ? 1 : 0.72 }}>
                {/* Provider Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid var(--admin-border-glass)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span className="admin-badge admin-badge-cyan">#{prov.priority} {prov.id.toUpperCase()}</span>
                    <input
                      className="admin-input"
                      style={{ fontWeight: 800, fontSize: '15px', width: '240px', padding: '5px 10px' }}
                      value={prov.name}
                      onChange={e => updateProviderField(prov.id, 'name', e.target.value)}
                    />
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer', fontWeight: 700, color: prov.enabled !== false ? '#10b981' : '#ef4444' }}>
                      <input
                        type="checkbox"
                        checked={prov.enabled !== false}
                        onChange={e => updateProviderField(prov.id, 'enabled', e.target.checked)}
                      />
                      <span>{prov.enabled !== false ? 'Enabled in Rotation' : 'Disabled'}</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleCheckKeyBalance({ providerId: prov.id, checkAll: false })}
                      disabled={Boolean(checkingKeyMap[prov.id])}
                      className="admin-btn"
                      style={{ fontSize: '12px', padding: '6px 12px' }}
                    >
                      <RefreshCw size={13} className={checkingKeyMap[prov.id] ? 'animate-spin' : ''} />
                      <span>Check Keys Balance</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProbeProviderModels(prov.id, { testLive: true, pruneDead: false })}
                      disabled={isProbingModels}
                      className="admin-btn"
                      style={{ fontSize: '12px', padding: '6px 12px' }}
                    >
                      <Zap size={13} />
                      <span>{isProbingModels ? 'Testing...' : 'Live Probe Models'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleProbeProviderModels(prov.id, { testLive: true, pruneDead: true })}
                      disabled={isProbingModels}
                      className="admin-btn"
                      style={{ fontSize: '12px', padding: '6px 12px', color: '#f59e0b' }}
                      title="Tests models live and automatically removes failing/404/timeout models"
                    >
                      <ShieldCheck size={13} />
                      <span>Auto-Prune Dead</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProvider(prov.id)}
                      className="admin-btn"
                      style={{ fontSize: '12px', padding: '6px 10px', color: '#ef4444' }}
                      title="Delete provider"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Endpoint & Balance Config Row */}
                <div className="admin-grid admin-grid-4" style={{ gap: '12px', marginBottom: '16px' }}>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label className="admin-label">Base Endpoint URL</label>
                    <input
                      className="admin-input"
                      style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '12.5px' }}
                      value={prov.baseUrl}
                      onChange={e => updateProviderField(prov.id, 'baseUrl', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="admin-label">Priority / Timeout (ms)</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input type="number" className="admin-input" value={prov.priority} onChange={e => updateProviderField(prov.id, 'priority', Number(e.target.value))} title="Lower number = higher priority" />
                      <input type="number" className="admin-input" value={prov.timeoutMs} onChange={e => updateProviderField(prov.id, 'timeoutMs', Number(e.target.value))} title="Per-request timeout ms" />
                    </div>
                  </div>
                  <div>
                    <label className="admin-label">Balance Strategy</label>
                    <select
                      className="admin-select"
                      value={prov.balanceCheck?.type || 'openai_billing'}
                      onChange={e => updateProviderBalanceField(prov.id, 'type', e.target.value)}
                    >
                      {BALANCE_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>

                {prov.balanceCheck?.type === 'custom_get' && (
                  <div style={{ marginBottom: '14px' }}>
                    <label className="admin-label">Custom Balance GET Endpoint Path or Full URL</label>
                    <input
                      className="admin-input"
                      placeholder="/user/balance"
                      value={prov.balanceCheck?.endpoint || ''}
                      onChange={e => updateProviderBalanceField(prov.id, 'endpoint', e.target.value)}
                    />
                  </div>
                )}

                {/* Visible API Keys Vault */}
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--admin-text-sub)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Key size={13} />
                      <span>API Keys Rotation Pool ({(prov.apiKeys || []).length}) — Visible & Editable</span>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--admin-text-sub)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={prov.streamSupported !== false}
                        onChange={e => updateProviderField(prov.id, 'streamSupported', e.target.checked)}
                      />
                      <span>SSE Streaming Supported</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(prov.apiKeys || []).map((kObj) => {
                      const isShown = Boolean(revealedKeys[kObj.id]);
                      const checkMarker = `${prov.id}:${kObj.id}`;
                      return (
                        <div key={kObj.id} style={{
                          display: 'grid',
                          gridTemplateColumns: 'minmax(130px, 180px) minmax(240px, 1.5fr) minmax(170px, 1.2fr) auto',
                          gap: '10px',
                          alignItems: 'center',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'var(--admin-bg-elevated)',
                          border: '1px solid var(--admin-border-glass)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input
                              type="checkbox"
                              checked={kObj.enabled !== false}
                              onChange={() => handleToggleKeyEnabled(prov.id, kObj.id)}
                              title="Toggle key in rotation"
                            />
                            <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>{kObj.label}</span>
                          </div>

                          {/* Visible API Key Input + Eye Toggle + Copy */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <input
                              type={isShown ? 'text' : 'password'}
                              readOnly
                              value={kObj.key}
                              className="admin-input"
                              style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '12px', padding: '6px 9px' }}
                            />
                            <button
                              type="button"
                              onClick={() => toggleRevealKey(kObj.id)}
                              className="admin-btn"
                              style={{ padding: '6px 8px' }}
                              title={isShown ? 'Hide full key' : 'Reveal full API key'}
                            >
                              {isShown ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => copyText(kObj.id, kObj.key)}
                              className="admin-btn"
                              style={{ padding: '6px 8px' }}
                              title="Copy API key"
                            >
                              {copiedId === kObj.id ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                            </button>
                          </div>

                          {/* Live Balance & Status */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <StatusPill status={kObj.status} />
                              {kObj.balance !== null && kObj.balance !== undefined && (
                                <span style={{ fontSize: '12px', fontWeight: 750, color: 'var(--admin-text-main)' }}>
                                  {kObj.unit === 'USD' ? `$${Number(kObj.balance).toLocaleString()}` : `${Number(kObj.balance).toLocaleString()} ${kObj.unit || ''}`}
                                </span>
                              )}
                              {kObj.lastLatencyMs ? (
                                <span style={{ fontSize: '10.5px', color: 'var(--admin-accent-cyan)' }}>{kObj.lastLatencyMs}ms</span>
                              ) : null}
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={kObj.details}>
                              {kObj.details || 'Ready in pool'}
                            </span>
                          </div>

                          {/* Actions */}
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleCheckKeyBalance({ providerId: prov.id, keyId: kObj.id })}
                              disabled={Boolean(checkingKeyMap[checkMarker])}
                              className="admin-btn"
                              style={{ padding: '6px 10px', fontSize: '11.5px' }}
                            >
                              <RefreshCw size={12} className={checkingKeyMap[checkMarker] ? 'animate-spin' : ''} />
                              <span>Balance</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteKeyFromProvider(prov.id, kObj.id)}
                              className="admin-btn"
                              style={{ padding: '6px 8px', color: '#ef4444' }}
                              title="Remove key"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {/* Add New Key Row */}
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
                      <input
                        className="admin-input"
                        style={{ width: '170px', fontSize: '12px', padding: '7px 10px' }}
                        placeholder="Key Label (e.g. Key #3)"
                        value={draft.label || ''}
                        onChange={e => setNewKeyDrafts(p => ({ ...p, [prov.id]: { ...draft, label: e.target.value } }))}
                      />
                      <input
                        className="admin-input"
                        style={{ flex: 1, minWidth: '240px', fontFamily: 'var(--admin-font-mono)', fontSize: '12px', padding: '7px 10px' }}
                        placeholder="Paste sk-... API key to add & rotate"
                        value={draft.key || ''}
                        onChange={e => setNewKeyDrafts(p => ({ ...p, [prov.id]: { ...draft, key: e.target.value } }))}
                      />
                      <button
                        type="button"
                        onClick={() => handleAddKeyToProvider(prov.id)}
                        className="admin-btn admin-btn-primary"
                        style={{ padding: '7px 14px', fontSize: '12px' }}
                      >
                        <Plus size={13} />
                        <span>Add Key</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Provider Models & Health Chips */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--admin-text-sub)' }}>
                      Verified Active Models ({(prov.availableModels || []).length})
                      {probeReport ? <span style={{ marginLeft: '8px', color: '#10b981', fontWeight: 600 }}>• Last probed {probeReport.checkedAt}</span> : null}
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        className="admin-input"
                        style={{ width: '210px', fontSize: '12px', padding: '5px 9px', fontFamily: 'var(--admin-font-mono)' }}
                        placeholder="Add raw model ID..."
                        value={newModelDrafts[prov.id] || ''}
                        onChange={e => setNewModelDrafts(p => ({ ...p, [prov.id]: e.target.value }))}
                      />
                      <button type="button" onClick={() => handleAddRawModel(prov.id)} className="admin-btn" style={{ padding: '5px 10px', fontSize: '12px' }}>
                        <Plus size={12} /> Add
                      </button>
                      <button
                        type="button"
                        onClick={() => handleProbeProviderModels(prov.id, { testLive: false })}
                        disabled={isProbingModels}
                        className="admin-btn"
                        style={{ padding: '5px 10px', fontSize: '12px' }}
                      >
                        <Globe size={12} /> Sync /v1/models
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {(prov.availableModels || []).map(mId => {
                      const probe = workingMap.get(mId);
                      const isDisabled = Array.isArray(prov.disabledModels) && prov.disabledModels.includes(mId);
                      return (
                        <span
                          key={mId}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 9px',
                            borderRadius: '8px',
                            fontSize: '11.5px',
                            fontFamily: 'var(--admin-font-mono)',
                            opacity: isDisabled ? 0.5 : 1,
                            background: isDisabled
                              ? 'rgba(239, 68, 68, 0.08)'
                              : probe
                                ? (probe.working ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)')
                                : 'var(--admin-bg-elevated)',
                            border: isDisabled
                              ? '1px dashed rgba(239, 68, 68, 0.45)'
                              : probe
                                ? `1px solid ${probe.working ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`
                                : '1px solid var(--admin-border-glass)',
                            color: 'var(--admin-text-main)',
                            textDecoration: isDisabled ? 'line-through' : 'none'
                          }}
                          title={isDisabled ? 'Disabled in rotation (click power icon to re-enable)' : (probe?.error || (probe?.working ? `Healthy • ${probe.latencyMs}ms` : mId))}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleRawModelDisabled(prov.id, mId)}
                            style={{ background: 'none', border: 'none', color: isDisabled ? '#ef4444' : '#10b981', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center' }}
                            title={isDisabled ? 'Enable model' : 'Disable model temporarily'}
                          >
                            <Power size={11} />
                          </button>
                          {probe && !isDisabled ? (probe.working ? <CheckCircle2 size={11} color="#10b981" /> : <XCircle size={11} color="#ef4444" />) : null}
                          <span>{mId}</span>
                          {probe?.latencyMs ? <span style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>{probe.latencyMs}ms</span> : null}
                          <button
                            type="button"
                            onClick={() => handleRemoveRawModel(prov.id, mId)}
                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0, lineHeight: 1 }}
                            title="Delete model from provider"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── TAB 2: USER-FACING MODEL TIERS & HIDDEN FALLBACK ROTATION ─── */}
      {activeTab === 'models' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Bang AI Model Dropdown & Hidden Fallback Chains</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--admin-text-sub)' }}>
                Map clean user-facing Bang AI models to primary providers and define ordered hidden fallback chains that take over automatically if a model fails or times out.
              </p>
            </div>
            <button type="button" className="admin-btn admin-btn-primary" onClick={() => setShowAddModel(!showAddModel)}>
              <Plus size={14} />
              <span>{showAddModel ? 'Cancel' : 'Add Custom Model Tier'}</span>
            </button>
          </div>

          {showAddModel && (
            <form onSubmit={handleCreateTierModel} className="admin-card" style={{ border: '1.5px solid var(--admin-accent-purple)', padding: '18px' }}>
              <div className="admin-grid admin-grid-4" style={{ gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label className="admin-label">Slug Key</label>
                  <input className="admin-input" placeholder="bang-ai-pro-code" value={newTierModel.key} onChange={e => setNewTierModel(m => ({ ...m, key: e.target.value }))} required />
                </div>
                <div>
                  <label className="admin-label">Display Name</label>
                  <input className="admin-input" placeholder="Bang AI 5.0 Architect" value={newTierModel.name} onChange={e => setNewTierModel(m => ({ ...m, name: e.target.value }))} required />
                </div>
                <div>
                  <label className="admin-label">Primary Provider</label>
                  <select className="admin-select" value={newTierModel.providerId} onChange={e => setNewTierModel(m => ({ ...m, providerId: e.target.value }))}>
                    {providers.map(p => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                  </select>
                </div>
                <div>
                  <label className="admin-label">Upstream Model ID</label>
                  <input className="admin-input" placeholder="claude-fable-5.2" value={newTierModel.modelId} onChange={e => setNewTierModel(m => ({ ...m, modelId: e.target.value }))} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="submit" className="admin-btn admin-btn-primary">Create Model Tier</button>
              </div>
            </form>
          )}

          {models.map((m) => {
            const primProv = providers.find(p => p.id === m.primary?.providerId) || providers[0];
            return (
              <div key={m.key} className="admin-card" style={{ padding: '18px', opacity: m.enabled !== false ? 1 : 0.65 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ padding: '3px 9px', borderRadius: '6px', fontSize: '10.5px', fontWeight: 800, color: '#fff', background: m.badgeColor }}>{m.badge}</span>
                    <input
                      className="admin-input"
                      style={{ fontWeight: 800, fontSize: '14.5px', width: '210px', padding: '5px 9px' }}
                      value={m.name}
                      onChange={e => updateTierModel(m.key, item => ({ ...item, name: e.target.value }))}
                    />
                    <span style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>{m.key}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <select
                      className="admin-select"
                      style={{ width: '100px', padding: '5px 8px', fontSize: '12px' }}
                      value={m.tier || 'pro'}
                      onChange={e => updateTierModel(m.key, item => ({ ...item, tier: e.target.value }))}
                    >
                      <option value="free">Free Tier</option>
                      <option value="pro">Pro Tier</option>
                    </select>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer', fontWeight: 700 }}>
                      <input
                        type="checkbox"
                        checked={m.enabled !== false}
                        onChange={e => updateTierModel(m.key, item => ({ ...item, enabled: e.target.checked }))}
                      />
                      <span>Visible</span>
                    </label>
                    <button type="button" onClick={() => handleDeleteTierModel(m.key)} className="admin-btn" style={{ padding: '5px 8px', color: '#ef4444' }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div className="admin-grid admin-grid-4" style={{ gap: '12px', marginBottom: '14px' }}>
                  <div>
                    <label className="admin-label">Primary Provider</label>
                    <select
                      className="admin-select"
                      value={m.primary?.providerId || 'xkiro'}
                      onChange={e => {
                        const nextProv = providers.find(p => p.id === e.target.value);
                        updateTierModel(m.key, item => ({
                          ...item,
                          primary: {
                            providerId: e.target.value,
                            modelId: nextProv?.availableModels?.[0] || item.primary?.modelId || ''
                          }
                        }));
                      }}
                    >
                      {providers.map(p => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="admin-label">Primary Upstream Model</label>
                    <select
                      className="admin-select"
                      value={m.primary?.modelId || ''}
                      onChange={e => updateTierModel(m.key, item => ({
                        ...item,
                        primary: { ...(item.primary || {}), modelId: e.target.value }
                      }))}
                    >
                      {(primProv?.availableModels || []).map(am => <option key={am} value={am}>{am}</option>)}
                      {m.primary?.modelId && !(primProv?.availableModels || []).includes(m.primary.modelId) && (
                        <option value={m.primary.modelId}>{m.primary.modelId}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="admin-label">Max Output Tokens</label>
                    <input
                      type="number"
                      className="admin-input"
                      max={32000}
                      value={m.maxTokens || 4096}
                      onChange={e => updateTierModel(m.key, item => ({ ...item, maxTokens: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="admin-label">Temperature</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1.5"
                      className="admin-input"
                      value={m.temperature ?? 0.7}
                      onChange={e => updateTierModel(m.key, item => ({ ...item, temperature: Number(e.target.value) }))}
                    />
                  </div>
                </div>

                <div className="admin-grid admin-grid-2" style={{ gap: '12px', marginBottom: '14px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(139, 92, 246, 0.06)', border: '1px solid rgba(139, 92, 246, 0.2)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={m.supportsThinkingLevels !== false}
                      onChange={e => updateTierModel(m.key, item => ({ ...item, supportsThinkingLevels: e.target.checked }))}
                    />
                    <span>Enable Thinking Level Menu (`Low / Medium / High`) on this tier</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label className="admin-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>Default Effort:</label>
                    <select
                      className="admin-select"
                      style={{ padding: '5px 8px', fontSize: '12px' }}
                      value={m.defaultThinkingLevel || 'inherit'}
                      onChange={e => updateTierModel(m.key, item => ({ ...item, defaultThinkingLevel: e.target.value }))}
                    >
                      <option value="inherit">Inherit Global Default</option>
                      <option value="off">Off (Fastest / No CoT)</option>
                      <option value="low">Low — Fast and efficient</option>
                      <option value="medium">Medium — Balanced depth</option>
                      <option value="high">High — Extra thorough</option>
                    </select>
                  </div>
                </div>

                {/* Hidden Model Fallback Chain */}
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--admin-text-sub)' }}>
                      Hidden Model Fallback Rotation Stack ({(m.fallbackChain || []).length} automatic failover steps)
                    </span>
                    <button
                      type="button"
                      className="admin-btn"
                      style={{ fontSize: '11px', padding: '4px 10px' }}
                      onClick={() => {
                        const firstProv = providers.find(p => p.enabled !== false) || providers[0];
                        updateTierModel(m.key, item => ({
                          ...item,
                          fallbackChain: [
                            ...(item.fallbackChain || []),
                            { providerId: firstProv?.id || 'xkiro', modelId: firstProv?.availableModels?.[0] || 'cohere/command-a' }
                          ]
                        }));
                      }}
                    >
                      <Plus size={11} /> Add Fallback Step
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {(m.fallbackChain || []).map((fb, fIdx) => {
                      const fbProv = providers.find(p => p.id === fb.providerId) || providers[0];
                      return (
                        <div key={fIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--admin-accent-cyan)', minWidth: '58px' }}>Step #{fIdx + 1}</span>
                          <select
                            className="admin-select"
                            style={{ width: '190px', fontSize: '12px', padding: '5px 8px' }}
                            value={fb.providerId}
                            onChange={e => {
                              const np = providers.find(p => p.id === e.target.value);
                              updateTierModel(m.key, item => ({
                                ...item,
                                fallbackChain: (item.fallbackChain || []).map((x, idx) => idx === fIdx ? { providerId: e.target.value, modelId: np?.availableModels?.[0] || '' } : x)
                              }));
                            }}
                          >
                            {providers.map(p => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                          </select>
                          <select
                            className="admin-select"
                            style={{ flex: 1, minWidth: '210px', fontSize: '12px', padding: '5px 8px', fontFamily: 'var(--admin-font-mono)' }}
                            value={fb.modelId}
                            onChange={e => updateTierModel(m.key, item => ({
                              ...item,
                              fallbackChain: (item.fallbackChain || []).map((x, idx) => idx === fIdx ? { ...x, modelId: e.target.value } : x)
                            }))}
                          >
                            {(fbProv?.availableModels || []).map(am => <option key={am} value={am}>{am}</option>)}
                            {fb.modelId && !(fbProv?.availableModels || []).includes(fb.modelId) && (
                              <option value={fb.modelId}>{fb.modelId}</option>
                            )}
                          </select>
                          <button
                            type="button"
                            disabled={fIdx === 0}
                            onClick={() => updateTierModel(m.key, item => {
                              const copy = [...(item.fallbackChain || [])];
                              [copy[fIdx - 1], copy[fIdx]] = [copy[fIdx], copy[fIdx - 1]];
                              return { ...item, fallbackChain: copy };
                            })}
                            className="admin-btn"
                            style={{ padding: '5px 7px' }}
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            disabled={fIdx === (m.fallbackChain || []).length - 1}
                            onClick={() => updateTierModel(m.key, item => {
                              const copy = [...(item.fallbackChain || [])];
                              [copy[fIdx], copy[fIdx + 1]] = [copy[fIdx + 1], copy[fIdx]];
                              return { ...item, fallbackChain: copy };
                            })}
                            className="admin-btn"
                            style={{ padding: '5px 7px' }}
                          >
                            <ArrowDown size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTierModel(m.key, item => ({
                              ...item,
                              fallbackChain: (item.fallbackChain || []).filter((_, idx) => idx !== fIdx)
                            }))}
                            className="admin-btn"
                            style={{ padding: '5px 7px', color: '#ef4444' }}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── TAB 3: ROTATION STRATEGY, SYSTEM PERSONA & MEMORY ─── */}
      {activeTab === 'routing' && (
        <div className="admin-grid admin-grid-2" style={{ gap: '20px' }}>
          <div className="admin-card" style={{ padding: '20px' }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: '15.5px', fontWeight: 800 }}>Provider & Key Rotation Policy</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className="admin-label">Provider Selection Strategy</label>
                <select
                  className="admin-select"
                  value={routingSettings.providerRotationMode || 'priority_failover'}
                  onChange={e => updateRoutingField('providerRotationMode', e.target.value)}
                >
                  <option value="primary_secondary">Enforce Primary → Secondary Chain Always</option>
                  <option value="priority_failover">Model Primary + Automatic Multi-Provider Failover</option>
                  <option value="round_robin_providers">Round-Robin Rotation Across All Enabled Providers</option>
                  <option value="fastest_latency">Fastest Average Latency First (Dynamic Speed Routing)</option>
                </select>
              </div>

              <div>
                <label className="admin-label">API Key Pool Rotation Mode</label>
                <select
                  className="admin-select"
                  value={routingSettings.keyRotationMode || 'round_robin'}
                  onChange={e => updateRoutingField('keyRotationMode', e.target.value)}
                >
                  <option value="round_robin">Round-Robin Across Healthy Keys</option>
                  <option value="highest_balance">Highest Verified Balance Key First</option>
                  <option value="first_healthy">Sticky Primary Key Until Error/Cooldown</option>
                </select>
              </div>

              <div className="admin-grid admin-grid-2" style={{ gap: '12px' }}>
                <div>
                  <label className="admin-label">Max Fallback Attempts</label>
                  <input type="number" min="1" max="10" className="admin-input" value={routingSettings.maxFallbackAttempts ?? 5} onChange={e => updateRoutingField('maxFallbackAttempts', Number(e.target.value))} />
                </div>
                <div>
                  <label className="admin-label">Default Temperature ({routingSettings.temperature ?? 0.7})</label>
                  <input type="range" min="0" max="1.2" step="0.05" value={routingSettings.temperature ?? 0.7} onChange={e => updateRoutingField('temperature', parseFloat(e.target.value))} style={{ width: '100%' }} />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={routingSettings.enableHiddenFallback !== false} onChange={e => updateRoutingField('enableHiddenFallback', e.target.checked)} />
                  <span>Enable Hidden Multi-Model Fallback Rotation on failure/503/timeout</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={routingSettings.redactVendorBrands !== false} onChange={e => updateRoutingField('redactVendorBrands', e.target.checked)} />
                  <span>Strict Bang AI White-Label Filter (auto-redacts accidental upstream vendor leaks)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={routingSettings.followUpSuggestionsEnabled !== false} onChange={e => updateRoutingField('followUpSuggestionsEnabled', e.target.checked)} />
                  <span>Enable ChatGPT-style Interactive Follow-Up Suggestion Chips</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={routingSettings.memoryEnabled !== false} onChange={e => updateRoutingField('memoryEnabled', e.target.checked)} />
                  <span>Enable Persistent Per-User Cross-Session Memory (`chat_memories`)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={routingSettings.enableThinkingLevels !== false} onChange={e => updateRoutingField('enableThinkingLevels', e.target.checked)} />
                  <span>Enable Thinking Level selector (`Low / Medium / High`) in Chat & Dashboard</span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={routingSettings.enableToolCalling !== false} onChange={e => updateRoutingField('enableToolCalling', e.target.checked)} />
                    <span>Enable Native In-Process Bang AI MCP & Agentic Tools (Web, Workspace, Shorts, Director, Thumbnails, Memory, YouTube, n8n)</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                    <span>Max Tool Steps:</span>
                    <select
                      className="admin-select"
                      style={{ width: '78px', padding: '3px 6px', fontSize: '12px' }}
                      value={Number(routingSettings.maxToolSteps || 4)}
                      onChange={e => updateRoutingField('maxToolSteps', Number(e.target.value))}
                    >
                      {[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '10px', padding: '14px', borderRadius: '12px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#a855f7' }}>
                    Thinking Level Effort Profiles (Coding & Deep Analysis)
                  </span>
                  <select
                    className="admin-select"
                    style={{ width: '175px', padding: '4px 8px', fontSize: '12px' }}
                    value={routingSettings.defaultThinkingLevel || 'medium'}
                    onChange={e => updateRoutingField('defaultThinkingLevel', e.target.value)}
                  >
                    <option value="off">Global Default: Off</option>
                    <option value="low">Global Default: Low</option>
                    <option value="medium">Global Default: Medium</option>
                    <option value="high">Global Default: High</option>
                  </select>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {['low', 'medium', 'high'].map(lvlKey => {
                    const presets = routingSettings.thinkingPresets || {};
                    const fallbackDefaults = {
                      low: { label: 'Low', desc: 'Fast and efficient', reasoningEffort: 'low', budgetTokens: 1024, maxTokens: 4096, temperature: 0.6 },
                      medium: { label: 'Medium', desc: 'Balanced depth', reasoningEffort: 'medium', budgetTokens: 3072, maxTokens: 8192, temperature: 0.45 },
                      high: { label: 'High', desc: 'Extra thorough', reasoningEffort: 'high', budgetTokens: 8192, maxTokens: 16384, temperature: 0.3 }
                    };
                    const cur = { ...fallbackDefaults[lvlKey], ...(presets[lvlKey] || {}) };
                    const updatePreset = (field, val) => {
                      updateRoutingField('thinkingPresets', {
                        ...presets,
                        [lvlKey]: { ...cur, [field]: val }
                      });
                    };
                    return (
                      <div key={lvlKey} style={{ padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--admin-border-glass)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                          <strong style={{ fontSize: '12.5px', textTransform: 'capitalize' }}>{cur.label || lvlKey} Level</strong>
                          <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>{cur.desc}</span>
                        </div>
                        <div className="admin-grid admin-grid-4" style={{ gap: '8px' }}>
                          <div>
                            <label className="admin-label" style={{ fontSize: '10.5px' }}>Effort Header</label>
                            <select className="admin-select" style={{ padding: '4px 6px', fontSize: '11.5px' }} value={cur.reasoningEffort} onChange={e => updatePreset('reasoningEffort', e.target.value)}>
                              <option value="low">low</option>
                              <option value="medium">medium</option>
                              <option value="high">high</option>
                            </select>
                          </div>
                          <div>
                            <label className="admin-label" style={{ fontSize: '10.5px' }}>Max Tokens</label>
                            <input type="number" min="2048" max="32000" step="512" className="admin-input" style={{ padding: '4px 6px', fontSize: '11.5px' }} value={cur.maxTokens} onChange={e => updatePreset('maxTokens', Number(e.target.value))} />
                          </div>
                          <div>
                            <label className="admin-label" style={{ fontSize: '10.5px' }}>Think Budget</label>
                            <input type="number" min="512" max="24000" step="256" className="admin-input" style={{ padding: '4px 6px', fontSize: '11.5px' }} value={cur.budgetTokens} onChange={e => updatePreset('budgetTokens', Number(e.target.value))} />
                          </div>
                          <div>
                            <label className="admin-label" style={{ fontSize: '10.5px' }}>Temp</label>
                            <input type="number" min="0" max="1.2" step="0.05" className="admin-input" style={{ padding: '4px 6px', fontSize: '11.5px' }} value={cur.temperature} onChange={e => updatePreset('temperature', Number(e.target.value))} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="admin-card" style={{ padding: '20px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '15.5px', fontWeight: 800 }}>Global ChatGPT / Claude System Persona Directive</h3>
            <textarea
              className="admin-textarea"
              rows={15}
              style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '12px', lineHeight: 1.5 }}
              value={routingSettings.systemPrompt || ''}
              onChange={e => updateRoutingField('systemPrompt', e.target.value)}
            />
            <div style={{ marginTop: '10px', fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
              Applies simultaneously to both Standalone Chat (`#/chat`) and Dashboard Chat Mode (`#/dashboard /chat`).
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 4: LIVE CHAT TELEMETRY LOGS ─── */}
      {activeTab === 'logs' && (
        <div className="admin-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: logsAutoRefresh ? '#10b981' : '#64748b', display: 'inline-block' }} />
                <span>Live Chat Mode Telemetry & Failover Logs ({chatLogs.length})</span>
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: 'var(--admin-text-sub)' }}>
                Real-time visibility into who is chatting, which Bang AI tier was requested, which provider & upstream model served the response, failover attempts, and latency.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer', padding: '6px 10px', borderRadius: '8px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                <input type="checkbox" checked={logsAutoRefresh} onChange={e => setLogsAutoRefresh(e.target.checked)} />
                <span>Live Auto-Refresh (5s)</span>
              </label>
              <button type="button" onClick={() => fetchLogs()} className="admin-btn">
                <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm('Clear stored live chat logs?')) return;
                  await adminService.clearChatLogs();
                  setChatLogs([]);
                  showToast('Live chat logs cleared.');
                }}
                className="admin-btn"
                style={{ color: '#ef4444' }}
              >
                <Trash2 size={13} />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <input
              className="admin-input"
              style={{ flex: 1, minWidth: '220px', fontSize: '12.5px' }}
              placeholder="Search user email, upstream model, tier, or prompt..."
              value={logSearch}
              onChange={e => setLogSearch(e.target.value)}
            />
            <select className="admin-select" style={{ width: '160px', fontSize: '12.5px' }} value={logStatusFilter} onChange={e => setLogStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="success">Success Only</option>
              <option value="failover">Failover Used</option>
              <option value="error">Errors Only</option>
            </select>
            <select className="admin-select" style={{ width: '170px', fontSize: '12.5px' }} value={logProviderFilter} onChange={e => setLogProviderFilter(e.target.value)}>
              <option value="ALL">All Providers</option>
              {providers.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
              ))}
            </select>
          </div>

          {logsError && (
            <div style={{ padding: '10px 14px', marginBottom: '12px', borderRadius: '8px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#f87171', fontSize: '12.5px', fontWeight: 600 }}>
              {logsError}
            </div>
          )}

          {chatLogs.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--admin-text-sub)', fontSize: '13px' }}>
              {loadingLogs ? 'Loading live chat telemetry...' : 'No chat logs recorded yet. Send a message in Chat Mode, Dashboard /chat, or Playground to observe live routing.'}
            </div>
          ) : (
            <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid var(--admin-border-glass)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'var(--admin-bg-elevated)', borderBottom: '1px solid var(--admin-border-glass)', color: 'var(--admin-text-sub)' }}>
                    <th style={{ padding: '10px 12px' }}>Time</th>
                    <th style={{ padding: '10px 12px' }}>User</th>
                    <th style={{ padding: '10px 12px' }}>Surface</th>
                    <th style={{ padding: '10px 12px' }}>Requested Tier</th>
                    <th style={{ padding: '10px 12px' }}>Provider & Model</th>
                    <th style={{ padding: '10px 12px' }}>Status</th>
                    <th style={{ padding: '10px 12px' }}>Latency</th>
                    <th style={{ padding: '10px 12px' }}>Prompt Snippet</th>
                  </tr>
                </thead>
                <tbody>
                  {chatLogs.map((log, i) => {
                    const st = String(log.status || 'success').toLowerCase();
                    const stColor = st === 'error' ? '#ef4444' : (st === 'failover' || log.fallbackUsed ? '#f59e0b' : '#10b981');
                    return (
                      <tr key={log.id || log._id || i} style={{ borderBottom: '1px solid var(--admin-border-glass)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}>
                        <td style={{ padding: '9px 12px', whiteSpace: 'nowrap', color: 'var(--admin-text-sub)', fontFamily: 'var(--admin-font-mono)', fontSize: '11px' }}>
                          {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : '—'}
                        </td>
                        <td style={{ padding: '9px 12px', maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.userEmail || log.userId}>
                          <div style={{ fontWeight: 700, color: 'var(--admin-text-main)' }}>{log.userName || 'Guest/Sync'}</div>
                          <div style={{ fontSize: '10.5px', color: 'var(--admin-text-sub)' }}>{log.userEmail || log.userId || '—'}</div>
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <span className="admin-badge" style={{ fontSize: '10px', textTransform: 'uppercase' }}>{log.source || 'chat'}</span>
                        </td>
                        <td style={{ padding: '9px 12px', fontWeight: 650 }}>
                          <div>{log.tierName || log.requestedTier}</div>
                          {log.thinkingLevel && log.thinkingLevel !== 'off' && (
                            <span style={{ display: 'inline-block', marginTop: '2px', padding: '1px 6px', borderRadius: '4px', fontSize: '9.5px', fontWeight: 800, textTransform: 'uppercase', background: 'rgba(168, 85, 247, 0.16)', color: '#c084fc' }}>
                              Think: {log.thinkingLevel}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '9px 12px', fontFamily: 'var(--admin-font-mono)', fontSize: '11px' }}>
                          <span style={{ color: 'var(--admin-accent-cyan)', fontWeight: 700 }}>{log.providerId}</span>
                          <span style={{ color: 'var(--admin-text-sub)' }}> :: </span>
                          <span>{log.upstreamModelId}</span>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '3px' }}>
                            {log.dialect ? (
                              <span style={{ fontSize: '9.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px', background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8', textTransform: 'uppercase' }}>
                                {log.dialect}
                              </span>
                            ) : null}
                            {Array.isArray(log.toolsUsed) && log.toolsUsed.map((tn, idx) => (
                              <span key={`${tn}-${idx}`} style={{ fontSize: '9.5px', fontWeight: 700, padding: '1px 5px', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                                🔧 {tn}
                              </span>
                            ))}
                          </div>
                          {log.keyLabel ? <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>Key: {log.keyLabel}</div> : null}
                        </td>
                        <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                          <span style={{ padding: '2px 8px', borderRadius: '99px', fontSize: '10px', fontWeight: 800, background: `${stColor}20`, color: stColor, border: `1px solid ${stColor}55` }}>
                            {st.toUpperCase()} ({log.attempts || 1}x)
                          </span>
                          {log.errorMessage ? <div style={{ fontSize: '10px', color: '#f87171', marginTop: '2px', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={log.errorMessage}>{log.errorMessage}</div> : null}
                        </td>
                        <td style={{ padding: '9px 12px', whiteSpace: 'nowrap', fontFamily: 'var(--admin-font-mono)', fontSize: '11px' }}>
                          {log.latencyMs ? `${(log.latencyMs / 1000).toFixed(2)}s` : '—'}
                        </td>
                        <td style={{ padding: '9px 12px', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--admin-text-sub)' }} title={log.promptPreview}>
                          {log.promptPreview || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 5: PER-USER MEMORY INSPECTOR ─── */}
      {activeTab === 'memories' && (
        <div className="admin-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Per-User Persistent Chat Memory Store</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--admin-text-sub)' }}>
                Inspect saved preferences, user instructions, and cross-session recaps automatically remembered per user.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                className="admin-input"
                style={{ width: '240px', fontSize: '12.5px' }}
                placeholder="Filter by email or userId..."
                value={memorySearch}
                onChange={e => setMemorySearch(e.target.value)}
              />
              <button type="button" onClick={fetchMemories} className="admin-btn">
                <RefreshCw size={13} className={loadingMemories ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {userMemories.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--admin-text-sub)', fontSize: '13px' }}>
              {loadingMemories ? 'Loading user chat memories...' : 'No persistent user memories recorded yet — they auto-populate as users converse in Chat Mode.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {userMemories
                .filter(m => !memorySearch.trim() || `${m.userEmail} ${m.userId}`.toLowerCase().includes(memorySearch.toLowerCase()))
                .map((m, idx) => (
                  <div key={m._id || idx} style={{ padding: '14px', borderRadius: '10px', background: 'var(--admin-bg-elevated)', border: '1px solid var(--admin-border-glass)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div>
                        <strong style={{ fontSize: '13.5px' }}>{m.userEmail || m.userId}</strong>
                        <span style={{ marginLeft: '10px', fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                          {(m.facts || []).length} facts • {(m.recentThreadSummaries || []).length} recent recaps
                        </span>
                      </div>
                      <button type="button" onClick={() => handleClearUserMemory(m)} className="admin-btn" style={{ color: '#ef4444', fontSize: '11.5px', padding: '5px 10px' }}>
                        <Trash2 size={12} /> Clear All
                      </button>
                    </div>
                    {m.customInstructions && (
                      <div style={{ fontSize: '12px', color: 'var(--admin-accent-cyan)', marginBottom: '8px' }}>
                        Custom Instructions: {m.customInstructions}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {(m.facts || []).map(f => (
                        <span key={f.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 9px', borderRadius: '99px', background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.28)', fontSize: '11.5px' }}>
                          <span>[{f.category || 'fact'}] {f.text}</span>
                          <button type="button" onClick={() => handleClearUserMemory(m, f.id)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}>×</button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 5: LIVE AI PLAYGROUND & TRACE ─── */}
      {activeTab === 'playground' && (
        <div className="admin-grid admin-grid-2" style={{ gap: '20px' }}>
          <form onSubmit={handleRunPlayground} className="admin-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800 }}>Live Multi-Provider Test Console</h3>
            <div>
              <label className="admin-label">Select Bang AI Tier OR Direct Provider::Model</label>
              <select className="admin-select" value={playModel} onChange={e => setPlayModel(e.target.value)}>
                <optgroup label="User-Facing Bang AI Models (Uses Fallback & Rotation)">
                  {models.map(m => (
                    <option key={m.key} value={m.key}>{m.name} ({m.key}) → {m.primary?.providerId}::{m.primary?.modelId}</option>
                  ))}
                </optgroup>
                {providers.map(p => (
                  <optgroup key={p.id} label={`Direct Raw Override: ${p.name}`}>
                    {(p.availableModels || []).map(am => (
                      <option key={`${p.id}::${am}`} value={`${p.id}::${am}`}>{p.id} :: {am}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="admin-label">Test Prompt</label>
              <textarea className="admin-textarea" rows={5} value={playPrompt} onChange={e => setPlayPrompt(e.target.value)} />
            </div>
            <div>
              <label className="admin-label">Temperature ({playTemp})</label>
              <input type="range" min="0" max="1.2" step="0.05" value={playTemp} onChange={e => setPlayTemp(parseFloat(e.target.value))} style={{ width: '100%' }} />
            </div>
            <button type="submit" disabled={playRunning} className="admin-btn admin-btn-primary">
              <Zap size={14} />
              <span>{playRunning ? 'Executing Live Upstream...' : 'Run Live Provider Request'}</span>
            </button>
          </form>

          <div className="admin-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 800 }}>Live Response & Failover Trace</h3>
              {playMeta?.internalMeta && (
                <span className="admin-badge admin-badge-cyan">
                  {playMeta.internalMeta.providerId}::{playMeta.internalMeta.modelId} ({playMeta.internalMeta.latencyMs}ms)
                </span>
              )}
            </div>
            {playReasoning && (
              <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.28)', fontSize: '11.5px', whiteSpace: 'pre-wrap', maxHeight: '140px', overflowY: 'auto' }}>
                <strong>Reasoning Trace:</strong>{'\n'}{playReasoning}
              </div>
            )}
            <div style={{
              minHeight: '240px',
              maxHeight: '380px',
              overflowY: 'auto',
              padding: '14px',
              borderRadius: '10px',
              background: 'var(--admin-bg-elevated)',
              border: '1px solid var(--admin-border-glass)',
              fontSize: '13px',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap'
            }}>
              {playRunning ? 'Calling live AI gateway...' : (playOutput || 'Run a prompt on the left to test live keys, provider rotation & hidden fallback.')}
            </div>
            {Array.isArray(playMeta?.internalMeta?.trace) && playMeta.internalMeta.trace.length > 0 && (
              <div style={{ fontSize: '11.5px', fontFamily: 'var(--admin-font-mono)', color: 'var(--admin-text-sub)', background: 'rgba(0,0,0,0.25)', padding: '10px', borderRadius: '8px' }}>
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>Execution Trace ({playMeta.internalMeta.trace.length} attempt(s)):</div>
                {playMeta.internalMeta.trace.map((t, i) => (
                  <div key={i} style={{ color: t.ok ? '#34d399' : '#f87171' }}>
                    {i + 1}. {t.providerId}::{t.modelId} [{t.keyMasked}] → HTTP {t.status} ({t.latencyMs}ms) {t.error ? `ERR: ${t.error}` : 'OK'}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
