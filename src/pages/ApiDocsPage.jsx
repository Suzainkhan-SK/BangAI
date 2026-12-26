// src/pages/ApiDocsPage.jsx
// Bang AI Developer Platform & Self-Serve Control Hub (#/api)
// Unifies high-trust onboarding recipes, scoped bg_live_ API key management,
// HMAC webhooks + delivery telemetry, live white-label catalog + cost estimator,
// MCP client generator, and 5-language interactive API Playground.

import React, { useState, useEffect, useMemo } from 'react';
import {
  Code2, Key, Copy, Check, RefreshCw, Send, Plus, Trash2, CheckCircle2,
  AlertCircle, Terminal, BookOpen, Webhook, Layers, Play, Sparkles,
  ExternalLink, Bot, ShieldCheck, ArrowRight, Eye, EyeOff, Activity
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken, updateUserSettings } from '../utils/authClient';
import McpConnectPanel from '../components/Api/McpConnectPanel';
import {
  API_SCOPE_DEFS,
  BEGINNER_RECIPES,
  DOC_PAGES,
  VISION_FAMILIES_GUIDE,
  buildEndpointCodeSnippet,
  buildAiAgentLaunchUrls
} from '../data/apiDocsCatalog';

export default function ApiDocsPage({ user, onNavigateToDashboard, onNavigate }) {
  const { isMobile, isTablet } = useBreakpoint();
  const isCompact = isMobile || isTablet;
  const originBase = typeof window !== 'undefined' ? window.location.origin : 'https://bangai.netlify.app';
  const apiBase = `${originBase}/api/v1`;
  const token = getAuthToken();

  const [activeTab, setActiveTab] = useState('recipes'); // recipes | keys | webhooks | catalog | playground | mcp

  // Key Creation & Scope Checkboxes
  const [apiKeys, setApiKeys] = useState([]);
  const [keyNameInput, setKeyNameInput] = useState('');
  const [selectedScopes, setSelectedScopes] = useState(['read', 'templates', 'jobs']);
  const [newKeyInput, setNewKeyInput] = useState('');
  const [createdKeyOnce, setCreatedKeyOnce] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [keyNotice, setKeyNotice] = useState({ type: '', text: '' });

  // Webhooks & Delivery Logs
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [webhookEvents, setWebhookEvents] = useState(['job.completed', 'job.failed']);
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookFeedback, setWebhookFeedback] = useState(null);

  // Live White-Label Catalog & Pre-Flight Cost Estimator
  const [catalogSubTab, setCatalogSubTab] = useState('templates');
  const [templatesCatalog, setTemplatesCatalog] = useState([]);
  const [modelsCatalog, setModelsCatalog] = useState([]);
  const [voicesCatalog, setVoicesCatalog] = useState([]);
  const [voicesTotalAvailable, setVoicesTotalAvailable] = useState(23858);
  const [musicCatalog, setMusicCatalog] = useState([]);
  const [channelsCatalog, setChannelsCatalog] = useState([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFamily, setCatalogFamily] = useState('ALL');
  const [estimateResult, setEstimateResult] = useState(null);

  // Interactive Playground
  const playgroundEndpoints = useMemo(
    () => DOC_PAGES.filter(p => Boolean(p.endpoint) && !['/llms.txt', '/openapi.json'].includes(p.endpoint)),
    []
  );
  const [activeDocSlug, setActiveDocSlug] = useState('templates-generate');
  const [activeLanguage, setActiveLanguage] = useState('curl');
  const [customPathOverride, setCustomPathOverride] = useState('/templates/generate');
  const [customBodyText, setCustomBodyText] = useState('');
  const [confirmLiveWrite, setConfirmLiveWrite] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testOutput, setTestOutput] = useState(null);
  const [copiedId, setCopiedId] = useState('');
  const [oauthConnections, setOauthConnections] = useState([]);
  const [revokingConnId, setRevokingConnId] = useState('');

  const planId = user?.planId || 'free';
  const isUnlimited = Boolean(user?.unlimitedCredits);
  const apiEnt = user?.planEntitlements?.api || { enabled: true, allowedScopes: ['read'], rpm: 15, maxKeys: 1, webhooksEnabled: false };
  const planAllowedScopes = useMemo(() => {
    if (isUnlimited) return API_SCOPE_DEFS.map(s => s.id);
    const list = Array.isArray(apiEnt.allowedScopes) ? apiEnt.allowedScopes : [];
    return apiEnt.enabled ? Array.from(new Set(['read', ...list])) : list;
  }, [isUnlimited, apiEnt]);

  useEffect(() => {
    setSelectedScopes(planAllowedScopes);
  }, [planAllowedScopes]);

  const currentDoc = useMemo(
    () => playgroundEndpoints.find(p => p.slug === activeDocSlug) || playgroundEndpoints[0],
    [playgroundEndpoints, activeDocSlug]
  );

  useEffect(() => {
    setCustomPathOverride(currentDoc.endpoint);
    setCustomBodyText(currentDoc.sampleBody ? JSON.stringify(currentDoc.sampleBody, null, 2) : '');
    setConfirmLiveWrite(false);
  }, [currentDoc]);

  const loadKeysAndWebhooks = () => {
    if (!token) return;
    fetch('/.netlify/functions/billing?action=api-keys', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => { if (d?.success && Array.isArray(d.keys)) setApiKeys(d.keys); })
      .catch(() => {});

    fetch('/.netlify/functions/billing?action=webhook-logs', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => {
        if (d?.success) {
          setWebhookUrl(d.webhookUrl || '');
          setWebhookSecret(d.webhookSecret || '');
          if (Array.isArray(d.webhookEvents)) setWebhookEvents(d.webhookEvents);
          if (Array.isArray(d.logs)) setWebhookLogs(d.logs);
        }
      })
      .catch(() => {});

    fetch('/.netlify/functions/oauth-mcp?action=connections', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => {
        if (d?.success && Array.isArray(d.connections)) setOauthConnections(d.connections);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadKeysAndWebhooks();
  }, [token]);

  useEffect(() => {
    const cred = newKeyInput.trim() || token;
    if (!cred) return;
    const h = { Authorization: `Bearer ${cred}` };
    Promise.all([
      fetch(`${apiBase}/templates`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`${apiBase}/models?type=vision&limit=150`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`${apiBase}/voices`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`${apiBase}/music`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`${apiBase}/channels`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null)
    ]).then(([tRes, mRes, vRes, muRes, chRes]) => {
      if (tRes?.templates) setTemplatesCatalog(tRes.templates);
      if (mRes?.visionModels) setModelsCatalog(mRes.visionModels);
      if (vRes?.voices) {
        setVoicesCatalog(vRes.voices);
        if (vRes.totalAvailable) setVoicesTotalAvailable(vRes.totalAvailable);
      }
      if (muRes?.tracks) setMusicCatalog(muRes.tracks);
      if (chRes?.channels) setChannelsCatalog(chRes.channels);
    });
  }, [apiBase, token, newKeyInput]);

  const copyText = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    audioEngine.playSfx('click');
    setTimeout(() => setCopiedId(''), 1800);
  };

  const activeKeyForSnippets = createdKeyOnce || newKeyInput || 'bg_live_YOUR_API_KEY_HERE';

  const handleToggleScope = (scopeId) => {
    if (scopeId === 'read') return; // always included
    if (!planAllowedScopes.includes(scopeId)) return;
    setSelectedScopes(prev =>
      prev.includes(scopeId) ? prev.filter(s => s !== scopeId) : [...prev, scopeId]
    );
  };

  const handleGenerateKey = async () => {
    if (!token) {
      onNavigate('login');
      return;
    }
    setCreatingKey(true);
    setKeyNotice({ type: '', text: '' });
    try {
      const res = await fetch('/.netlify/functions/billing?action=create-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: keyNameInput.trim() || `Bang AI Key (${new Date().toLocaleDateString()})`,
          scopes: selectedScopes
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setKeyNotice({ type: 'error', text: data.message || data.error || 'Could not create API key.' });
        audioEngine.playSfx('error');
        return;
      }
      setCreatedKeyOnce(data.apiKey || '');
      setNewKeyInput(data.apiKey || '');
      setKeyNameInput('');
      if (Array.isArray(data.keys)) setApiKeys(data.keys);
      setKeyNotice({ type: 'success', text: 'Key generated. Copy and store it safely now — it will not be shown again.' });
      audioEngine.playSfx('success');
    } catch (err) {
      setKeyNotice({ type: 'error', text: err.message });
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyId) => {
    if (!window.confirm('Revoke this API key immediately? Active integrations using it will stop authenticating.')) return;
    try {
      const res = await fetch('/.netlify/functions/billing?action=revoke-api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ keyId })
      });
      const data = await res.json().catch(() => ({}));
      if (data.success && Array.isArray(data.keys)) {
        setApiKeys(data.keys);
        setKeyNotice({ type: 'success', text: 'API key revoked.' });
      }
    } catch (err) {
      setKeyNotice({ type: 'error', text: err.message });
    }
  };

  const handleDisconnectOAuthApp = async (connectionId) => {
    if (!connectionId || !token) return;
    setRevokingConnId(connectionId);
    try {
      const res = await fetch(`/.netlify/functions/oauth-mcp?action=connections&id=${encodeURIComponent(connectionId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        setOauthConnections(prev => prev.filter(c => c.id !== connectionId));
        audioEngine.playSfx('click');
      }
    } catch (_) {}
    finally {
      setRevokingConnId('');
    }
  };

  const handleSaveWebhook = async () => {
    setSavingWebhook(true);
    setWebhookFeedback(null);
    try {
      await updateUserSettings({
        ...(user?.settings || {}),
        webhookUrl: webhookUrl.trim(),
        webhookSecret: webhookSecret.trim(),
        webhookEvents
      });
      setWebhookFeedback({ ok: true, message: 'Webhook endpoint & event subscriptions saved.' });
      audioEngine.playSfx('success');
    } catch (err) {
      setWebhookFeedback({ ok: false, message: err.message || 'Could not save webhook settings.' });
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleRotateWebhookSecret = async () => {
    try {
      const res = await fetch('/.netlify/functions/billing?action=rotate-webhook-secret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: '{}'
      });
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        setWebhookSecret(data.webhookSecret || '');
        setShowWebhookSecret(true);
        setWebhookFeedback({ ok: true, message: 'Rotated HMAC-SHA256 signing secret cleanly.' });
        audioEngine.playSfx('success');
      }
    } catch (err) {
      setWebhookFeedback({ ok: false, message: err.message });
    }
  };

  const handleSendTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookFeedback(null);
    try {
      const res = await fetch('/.netlify/functions/billing?action=test-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim(), webhookSecret: webhookSecret.trim() })
      });
      const data = await res.json().catch(() => ({}));
      setWebhookFeedback({ ok: Boolean(data.success), message: data.message || data.error || `HTTP ${res.status}`, latencyMs: data.latencyMs });
      loadKeysAndWebhooks();
      audioEngine.playSfx(data.success ? 'success' : 'error');
    } catch (err) {
      setWebhookFeedback({ ok: false, message: err.message });
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleQuickEstimate = async ({ type, templateId, model, resolution }) => {
    const cred = newKeyInput.trim() || token;
    if (!cred) return;
    try {
      const res = await fetch(`${apiBase}/credits/estimate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cred}` },
        body: JSON.stringify({ type, templateId, model, resolution })
      });
      const data = await res.json().catch(() => ({}));
      setEstimateResult(data);
      audioEngine.playSfx('click');
    } catch {}
  };

  const handleLoadRecipeIntoPlayground = (recipe) => {
    audioEngine.playSfx('click');
    if (recipe.docSlug === 'mcp-overview') {
      setActiveTab('mcp');
      return;
    }
    setActiveDocSlug(recipe.docSlug);
    if (recipe.payload) {
      setTimeout(() => setCustomBodyText(JSON.stringify(recipe.payload, null, 2)), 20);
    }
    setActiveTab('playground');
  };

  const isPaidWrite = currentDoc.method === 'POST' && !['/credits/estimate', '/webhooks/test', '/mcp'].includes(currentDoc.endpoint);

  const handleRunPlayground = async () => {
    const cleanPath = customPathOverride.trim() || currentDoc.endpoint;
    const isPublic = cleanPath === '/health' || cleanPath.startsWith('/docs.md');
    const cred = newKeyInput.trim() || token || '';
    if (!isPublic && !cred) {
      setTestOutput({ ok: false, status: 401, data: { error: 'Paste a bg_live_ key or sign in first.' } });
      return;
    }
    if (isPaidWrite && !confirmLiveWrite) {
      setTestOutput({ ok: false, status: 400, data: { message: 'Tick the confirmation box above before running a live credit-consuming POST call.' } });
      return;
    }

    setIsTesting(true);
    setTestOutput(null);
    const t0 = Date.now();
    try {
      const url = `${apiBase}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
      const res = await fetch(url, {
        method: currentDoc.method,
        headers: {
          ...(cred ? { Authorization: `Bearer ${cred}` } : {}),
          ...(currentDoc.method !== 'GET' ? { 'Content-Type': 'application/json' } : {})
        },
        ...(currentDoc.method === 'POST' && customBodyText.trim() ? { body: customBodyText } : {})
      });
      const raw = await res.text();
      let data = raw;
      try { data = JSON.parse(raw); } catch {}
      setTestOutput({
        ok: res.ok,
        status: res.status,
        latencyMs: Date.now() - t0,
        rateRemaining: res.headers.get('x-ratelimit-remaining'),
        requestId: res.headers.get('x-request-id'),
        data
      });
    } catch (err) {
      setTestOutput({ ok: false, status: 0, latencyMs: Date.now() - t0, data: { error: err.message } });
    } finally {
      setIsTesting(false);
    }
  };

  const snippetCode = useMemo(() => {
    let parsedBody = null;
    if (currentDoc.method === 'POST' && customBodyText.trim()) {
      try { parsedBody = JSON.parse(customBodyText); } catch { parsedBody = currentDoc.sampleBody || null; }
    }
    return buildEndpointCodeSnippet({
      language: activeLanguage,
      method: currentDoc.method,
      path: customPathOverride || currentDoc.endpoint,
      body: parsedBody,
      apiBase,
      apiKey: activeKeyForSnippets
    });
  }, [activeLanguage, currentDoc, customPathOverride, customBodyText, apiBase, activeKeyForSnippets]);

  const filteredVisionModels = useMemo(() => {
    return modelsCatalog.filter(m => {
      if (catalogFamily !== 'ALL' && m.family !== catalogFamily) return false;
      if (catalogSearch.trim()) {
        const q = catalogSearch.toLowerCase();
        if (!m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) return false;
      }
      return true;
    }).slice(0, 60);
  }, [modelsCatalog, catalogFamily, catalogSearch]);

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px'
  };

  return (
    <div style={{ maxWidth: '1260px', margin: '0 auto', padding: isMobile ? '22px 14px 72px' : '40px 24px 92px', width: '100%' }}>
      {/* ── HIGH-TRUST HERO + DOCS & AI AGENT CTAs ──────────────────────────── */}
      <div style={{
        ...cardSurface,
        padding: isMobile ? '22px 18px' : '32px',
        marginBottom: '22px',
        background: 'linear-gradient(135deg, rgba(255,79,0,0.08), rgba(99,102,241,0.06), var(--bg-card))'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ maxWidth: '720px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '99px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.28)', color: '#10b981', fontSize: '11px', fontWeight: 800 }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                REST API v1 + MCP Operational
              </span>
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#ff5a1f', letterSpacing: '0.03em' }}>
                FREE SANDBOX DISCOVERY INCLUDED
              </span>
            </div>

            <h1 className="font-display" style={{ fontSize: 'clamp(26px, 4vw, 38px)', fontWeight: 800, margin: '0 0 10px', letterSpacing: '-0.028em', lineHeight: 1.15 }}>
              One API Key for Complete AI Shorts, 4K Thumbnails & YouTube Auto-Publish
            </h1>
            <p style={{ margin: '0 0 18px', fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
              Automate full 1080p Shorts production end-to-end inside one unified engine: autonomous templates, 2-stage AI Director storyboards, 1K/2K/4K Neural Thumbnails, direct YouTube publishing, n8n workflow nodes, and native MCP for Claude, Gemini & ChatGPT.
            </p>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => onNavigate('docs/getting-started')}
                style={{
                  padding: '10px 18px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                  background: '#ff4f00', color: '#fff', fontSize: '13px', fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', gap: '7px'
                }}
              >
                <BookOpen size={15} />
                <span>Open Documentation (/docs)</span>
                <ArrowRight size={14} />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('keys')}
                style={{
                  padding: '10px 16px', borderRadius: '10px', cursor: 'pointer',
                  background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)',
                  color: 'var(--text-primary)', fontSize: '13px', fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', gap: '7px'
                }}
              >
                <Key size={14} color="#ff5a1f" />
                <span>Manage API Keys</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('docs/mcp-overview')}
                style={{
                  padding: '10px 16px', borderRadius: '10px', cursor: 'pointer',
                  background: 'var(--bg-input)', border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 600,
                  display: 'inline-flex', alignItems: 'center', gap: '7px'
                }}
              >
                <Bot size={14} color="#818cf8" />
                <span>Connect Claude / Cursor (MCP)</span>
              </button>
            </div>
          </div>

          {/* Account Telemetry Tile */}
          <div style={{
            minWidth: isMobile ? '100%' : '280px',
            padding: '16px 18px', borderRadius: '14px',
            background: 'var(--bg-surface)', border: '1px solid var(--border-medium)'
          }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
              Your Developer Account
            </div>
            {user ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ fontSize: '16px' }}>{user.planEntitlements?.planName || planId.toUpperCase()}</strong>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#ff5a1f' }}>
                    {isUnlimited ? '∞ Credits' : `${user.credits ?? 0} Credits`}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <div>Rate Limit: <strong>{isUnlimited ? 300 : (apiEnt.rpm ?? 15)} RPM</strong></div>
                  <div>Active Keys Cap: <strong>{apiKeys.filter(k => k.status === 'active').length} / {isUnlimited ? 20 : (apiEnt.maxKeys ?? 1)}</strong></div>
                  <div>Webhooks: <strong>{isUnlimited || apiEnt.webhooksEnabled ? 'Live Enabled' : 'Agency Plan (Ping Test OK)'}</strong></div>
                </div>
                {planId === 'free' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('pricing')}
                    style={{ marginTop: '10px', width: '100%', padding: '7px 10px', borderRadius: '8px', border: 'none', background: 'rgba(255,79,0,0.14)', color: '#ff5a1f', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Unlock Write Scopes on Starter →
                  </button>
                )}
              </>
            ) : (
              <div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '10px', lineHeight: 1.55 }}>
                  Sign in for a free discovery API key (15 RPM) + 90 welcome Bang Credits.
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Start Free →
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Beginner 3-Step Visual Strip */}
        <div style={{
          marginTop: '20px', paddingTop: '18px', borderTop: '1px solid var(--border-subtle)',
          display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '12px'
        }}>
          {[
            { step: '01', title: 'Generate Key or 1-Click OAuth', desc: 'Create a scoped bg_live_ key or connect Claude, Gemini & ChatGPT directly via OAuth 2.1.' },
            { step: '02', title: 'Run SDK, n8n Node or MCP', desc: 'Copy ready-to-import n8n workflows, code snippets, or ask connected AI assistants to build for you.' },
            { step: '03', title: 'Deliver with Auto-Refund Safety', desc: 'Receive finished MP4s & 4K thumbnails or push directly to YouTube with automatic credit protection.' }
          ].map(item => (
            <div key={item.step} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff5a1f', marginBottom: '3px' }}>STEP {item.step}</div>
              <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '3px' }}>{item.title}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>{item.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── WORKBENCH TABS ──────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '18px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
        {[
          { id: 'recipes', label: 'Quickstart Recipes', icon: Sparkles },
          { id: 'keys', label: `API Keys (${apiKeys.filter(k => k.status === 'active').length})`, icon: Key },
          { id: 'webhooks', label: 'Webhooks & Logs', icon: Webhook },
          { id: 'catalog', label: 'Live Catalog & Estimator', icon: Layers },
          { id: 'playground', label: 'API Playground', icon: Terminal },
          { id: 'mcp', label: 'MCP & AI Agents', icon: Bot }
        ].map(t => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => { audioEngine.playSfx('click'); setActiveTab(t.id); }}
              style={{
                padding: '9px 14px', borderRadius: '10px', cursor: 'pointer',
                background: active ? '#ff4f00' : 'var(--bg-card)',
                border: active ? '1px solid #ff4f00' : '1px solid var(--border-subtle)',
                color: active ? '#fff' : 'var(--text-secondary)',
                fontSize: '13px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '7px'
              }}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: BEGINNER & BUILDER GOAL RECIPES ─────────────────────────── */}
      {activeTab === 'recipes' && (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', marginBottom: '28px' }}>
          {BEGINNER_RECIPES.map(r => {
            const linkedPage = DOC_PAGES.find(p => p.slug === r.docSlug) || DOC_PAGES[0];
            const aiUrls = buildAiAgentLaunchUrls(linkedPage, originBase);
            return (
              <div key={r.id} style={{ ...cardSurface, padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, padding: '3px 9px', borderRadius: '99px', background: 'rgba(255,79,0,0.12)', color: '#ff5a1f' }}>
                    {r.badge}
                  </span>
                  <h3 className="font-display" style={{ fontSize: '18px', fontWeight: 800, margin: '10px 0 6px' }}>{r.title}</h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 12px', lineHeight: 1.55 }}>{r.subtitle}</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {r.steps.map((s, idx) => (
                      <div key={s} style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <span style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'var(--bg-input)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 800, color: '#ff5a1f' }}>{idx + 1}</span>
                        <span>{s}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => handleLoadRecipeIntoPlayground(r)}
                    style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Play size={12} fill="#fff" />
                    <span>Open Recipe in Workbench</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(`docs/${r.docSlug}`)}
                    style={{ padding: '7px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Read Docs →
                  </button>
                  <a
                    href={aiUrls.chatGptUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '11.5px', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <span>Ask ChatGPT</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── TAB 2: SCOPED API KEYS MANAGER ─────────────────────────────────── */}
      {activeTab === 'keys' && (
        <div style={{ ...cardSurface, padding: isMobile ? '18px' : '24px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 4px' }}>Scoped Developer API Keys</h2>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                Free Sandbox includes 1 read/discovery key (15 RPM). Starter+ unlocks generation scopes. Keys are hashed cleanly at rest.
              </p>
            </div>
            {user && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  value={keyNameInput}
                  onChange={e => setKeyNameInput(e.target.value)}
                  placeholder="Key label e.g. YouTube Automation"
                  style={{ padding: '8px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px', minWidth: '200px' }}
                />
                <button
                  type="button"
                  disabled={creatingKey}
                  onClick={handleGenerateKey}
                  style={{
                    padding: '9px 15px', borderRadius: '9px', border: 'none', cursor: creatingKey ? 'wait' : 'pointer',
                    background: '#ff4f00', color: '#fff', fontSize: '12.5px', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <Plus size={14} />
                  <span>{creatingKey ? 'Generating...' : 'Create API Key'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Scope Permission Checkboxes */}
          {user && (
            <div style={{ marginBottom: '16px', padding: '14px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '10px' }}>
                Select Permission Scopes for New Key
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '8px' }}>
                {API_SCOPE_DEFS.map(sc => {
                  const unlocked = planAllowedScopes.includes(sc.id);
                  const checked = selectedScopes.includes(sc.id);
                  return (
                    <label
                      key={sc.id}
                      style={{
                        padding: '8px 10px', borderRadius: '9px',
                        background: checked ? 'rgba(255,79,0,0.08)' : 'var(--bg-card)',
                        border: `1px solid ${checked ? 'rgba(255,79,0,0.3)' : 'var(--border-subtle)'}`,
                        opacity: unlocked ? 1 : 0.52,
                        cursor: unlocked ? 'pointer' : 'not-allowed',
                        display: 'flex', alignItems: 'flex-start', gap: '8px'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!unlocked || sc.id === 'read'}
                        onChange={() => handleToggleScope(sc.id)}
                        style={{ marginTop: '3px' }}
                      />
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          <code>{sc.label}</code> <span style={{ fontSize: '10px', color: '#ff5a1f', fontWeight: 600 }}>({sc.tier})</span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.4 }}>{sc.desc}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {createdKeyOnce && (
            <div style={{ marginBottom: '14px', padding: '12px 14px', borderRadius: '11px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#10b981', marginBottom: '2px' }}>Copy Your Secret API Key Now (Shown Once)</div>
                <code style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', wordBreak: 'break-all' }}>{createdKeyOnce}</code>
              </div>
              <button
                type="button"
                onClick={() => copyText(createdKeyOnce, 'new-key')}
                style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#10b981', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {copiedId === 'new-key' ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedId === 'new-key' ? 'Copied!' : 'Copy Secret Key'}</span>
              </button>
            </div>
          )}

          {keyNotice.text && (
            <div style={{
              marginBottom: '12px', padding: '10px 12px', borderRadius: '9px', fontSize: '12.5px',
              background: keyNotice.type === 'error' ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)',
              color: keyNotice.type === 'error' ? '#f87171' : '#10b981'
            }}>
              {keyNotice.text}
            </div>
          )}

          {!user ? (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              style={{ padding: '10px 18px', borderRadius: '9px', border: 'none', background: '#ff4f00', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              Sign In to Generate API Keys →
            </button>
          ) : apiKeys.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', borderRadius: '11px', background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '13px' }}>
              No active keys yet. Click <strong>Create API Key</strong> above to generate your first <code>bg_live_...</code> token.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {apiKeys.map(k => (
                <div key={k.keyId} style={{ padding: '12px 14px', borderRadius: '11px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '13.5px' }}>{k.name}</strong>
                      <code style={{ fontSize: '12px', color: '#818cf8' }}>{k.prefix}••••{k.last4}</code>
                      <span style={{ fontSize: '10.5px', fontWeight: 800, padding: '2px 7px', borderRadius: '99px', background: k.status === 'active' ? 'rgba(16,185,129,0.14)' : 'rgba(239,68,68,0.14)', color: k.status === 'active' ? '#10b981' : '#f87171' }}>
                        {k.status.toUpperCase()}
                      </span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Scopes: <code>{(k.scopes || []).join(', ')}</code> · Requests: <strong>{k.usageCount || 0}</strong>
                      {k.lastUsedAt ? ` · Last used: ${new Date(k.lastUsedAt).toLocaleString()}` : ''}
                    </div>
                  </div>
                  {k.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleRevokeKey(k.keyId)}
                      style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.28)', color: '#f87171', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Trash2 size={12} />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: WEBHOOKS & LIVE DELIVERY LOGS ───────────────────────────── */}
      {activeTab === 'webhooks' && (
        <div style={{ display: 'grid', gridTemplateColumns: isCompact ? '1fr' : '1.15fr 0.85fr', gap: '16px', marginBottom: '28px' }}>
          <div style={{ ...cardSurface, padding: '22px' }}>
            <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 6px' }}>Signed Event Webhooks (HMAC-SHA256)</h2>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Receive instant signed callbacks when renders finish, fail, or await Director storyboard review. Live delivery activates on Studio Agency; test ping works on all tiers.
            </p>

            {!user ? (
              <button type="button" onClick={() => onNavigate('login')} style={{ padding: '9px 16px', borderRadius: '8px', border: 'none', background: '#ff4f00', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                Sign In to Configure Webhooks →
              </button>
            ) : (
              <>
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '5px' }}>HTTPS Endpoint URL</label>
                  <input
                    value={webhookUrl}
                    onChange={e => setWebhookUrl(e.target.value)}
                    placeholder="https://api.yourapp.com/webhooks/bangai"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '5px' }}>Signing Secret (<code>X-BangAI-Signature</code>)</label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      type={showWebhookSecret ? 'text' : 'password'}
                      value={webhookSecret}
                      readOnly
                      placeholder="Click Rotate to generate whsec_..."
                      style={{ flex: 1, minWidth: '180px', padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px', fontFamily: 'monospace' }}
                    />
                    <button type="button" onClick={() => setShowWebhookSecret(s => !s)} style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      {showWebhookSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button type="button" onClick={handleRotateWebhookSecret} style={{ padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <RefreshCw size={12} />
                      <span>Rotate Secret</span>
                    </button>
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>Subscribed Events</label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {['job.completed', 'job.failed', 'job.awaiting_approval', 'youtube.uploaded'].map(ev => {
                      const on = webhookEvents.includes(ev);
                      return (
                        <button
                          key={ev}
                          type="button"
                          onClick={() => setWebhookEvents(prev => on ? prev.filter(x => x !== ev) : [...prev, ev])}
                          style={{
                            padding: '5px 10px', borderRadius: '99px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer',
                            background: on ? 'rgba(255,79,0,0.14)' : 'var(--bg-input)',
                            border: `1px solid ${on ? 'rgba(255,79,0,0.35)' : 'var(--border-subtle)'}`,
                            color: on ? '#ff5a1f' : 'var(--text-muted)'
                          }}
                        >
                          {ev}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={savingWebhook}
                    onClick={handleSaveWebhook}
                    style={{ padding: '9px 16px', borderRadius: '9px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    {savingWebhook ? 'Saving...' : 'Save Webhook Settings'}
                  </button>
                  <button
                    type="button"
                    disabled={testingWebhook}
                    onClick={handleSendTestWebhook}
                    style={{ padding: '9px 14px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Send size={12} />
                    <span>{testingWebhook ? 'Pinging...' : 'Send Test Event'}</span>
                  </button>
                </div>

                {webhookFeedback && (
                  <div style={{
                    marginTop: '12px', padding: '10px 12px', borderRadius: '9px', fontSize: '12.5px',
                    background: webhookFeedback.ok ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                    color: webhookFeedback.ok ? '#10b981' : '#f87171'
                  }}>
                    {webhookFeedback.message}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Delivery History Logs */}
          <div style={{ ...cardSurface, padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: 0, display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <Activity size={16} color="#ff5a1f" />
                <span>Recent Delivery Logs</span>
              </h3>
              <button type="button" onClick={loadKeysAndWebhooks} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '11.5px' }}>
                Refresh
              </button>
            </div>
            {webhookLogs.length === 0 ? (
              <div style={{ padding: '24px 14px', textAlign: 'center', borderRadius: '11px', background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                No webhook deliveries recorded yet. Save an endpoint and click <strong>Send Test Event</strong>.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                {webhookLogs.map((l, idx) => (
                  <div key={l.id || idx} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                      <code>{l.event}</code>
                      <span style={{ fontWeight: 800, color: l.ok ? '#10b981' : '#f87171' }}>
                        HTTP {l.statusCode || 'ERR'} · {l.latencyMs}ms
                      </span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {l.targetUrl} · {l.createdAt ? new Date(l.createdAt).toLocaleString() : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: LIVE SANITIZED CATALOG & PRE-FLIGHT COST ESTIMATOR ───────── */}
      {activeTab === 'catalog' && (
        <div style={{ ...cardSurface, padding: '22px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
            <div>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 2px' }}>Live White-Label Bang AI Catalog & Estimator</h2>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Zero third-party branding exposed. Click any model or template to estimate exact credit cost cleanly.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'templates', label: `Templates (${templatesCatalog.length || 11})` },
                { id: 'models', label: `Vision Models (${modelsCatalog.length || '650+'})` },
                { id: 'voices', label: `Voices (${voicesCatalog.length || 37} featured · ${voicesTotalAvailable.toLocaleString()}+ full)` },
                { id: 'music', label: `Music (${musicCatalog.length || 10})` },
                { id: 'channels', label: `YouTube Channels (${channelsCatalog.length})` }
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setCatalogSubTab(st.id)}
                  style={{
                    padding: '6px 11px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    background: catalogSubTab === st.id ? 'var(--text-primary)' : 'var(--bg-input)',
                    color: catalogSubTab === st.id ? 'var(--bg-app)' : 'var(--text-secondary)'
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {estimateResult && (
            <div style={{ marginBottom: '14px', padding: '12px 14px', borderRadius: '11px', background: 'rgba(255,79,0,0.08)', border: '1px solid rgba(255,79,0,0.28)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '12.5px' }}>
              <div>
                <strong>Estimated Cost: {estimateResult.creditCost} Credits</strong> ({estimateResult.type}{estimateResult.model ? ` · ${estimateResult.model}` : ''}{estimateResult.templateId ? ` · ${estimateResult.templateId}` : ''})
              </div>
              <div style={{ color: estimateResult.sufficient ? '#10b981' : '#f59e0b', fontWeight: 700 }}>
                Balance: {estimateResult.balance} Cr · {estimateResult.tierUnlocked ? 'Tier Unlocked ✓' : `Needs ${estimateResult.requiredPlan || 'Starter'}`}
              </div>
            </div>
          )}

          {!user && !newKeyInput.trim() ? (
            <div style={{ padding: '24px', textAlign: 'center', borderRadius: '12px', background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '13px' }}>
              Sign in or paste your <code>bg_live_...</code> key in the API Playground to browse live catalog pricing & connected channels.
            </div>
          ) : (
            <>
              {catalogSubTab === 'templates' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
                  {templatesCatalog.map(t => (
                    <div key={t.id} style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '14px' }}>{t.label}</div>
                        <code style={{ fontSize: '11.5px', color: '#ff5a1f' }}>{t.id}</code>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>{t.scenes} scenes · {t.durationSeconds}s · {t.language} · {t.credits} Cr</div>
                      </div>
                      <button type="button" onClick={() => handleQuickEstimate({ type: 'template', templateId: t.id })} style={{ padding: '6px 10px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                        Estimate Cr
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {catalogSubTab === 'models' && (
                <div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <input value={catalogSearch} onChange={e => setCatalogSearch(e.target.value)} placeholder="Search bang/... model slug or name" style={{ flex: 1, minWidth: '180px', padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }} />
                    <select value={catalogFamily} onChange={e => setCatalogFamily(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}>
                      <option value="ALL">All Vision Families</option>
                      {VISION_FAMILIES_GUIDE.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}
                    </select>
                  </div>
                  <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '8px' }}>
                    {filteredVisionModels.map(m => (
                      <div key={m.id} style={{ padding: '11px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                          <code style={{ fontSize: '11px', color: '#ff5a1f', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.id}</code>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{(m.supportedResolutions || []).join('/')} · {m.credits} Cr+ · {m.mode}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                          <button type="button" onClick={() => handleQuickEstimate({ type: 'thumbnail', model: m.id, resolution: m.defaultResolution || '1K' })} style={{ padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}>Est.</button>
                          <button type="button" onClick={() => copyText(m.id, m.id)} style={{ padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer' }}>
                            {copiedId === m.id ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {catalogSubTab === 'voices' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '10px' }}>
                  {voicesCatalog.slice(0, 30).map(v => (
                    <div key={v.voiceId} style={{ padding: '11px 13px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{v.name}</div>
                      <code style={{ fontSize: '11px', color: '#818cf8' }}>{v.voiceId}</code>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px' }}>{v.gender} · {v.accent}</div>
                    </div>
                  ))}
                </div>
              )}

              {catalogSubTab === 'music' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
                  {musicCatalog.slice(0, 20).map(tr => (
                    <div key={tr.id} style={{ padding: '11px 13px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{tr.name}</div>
                      <code style={{ fontSize: '11px', color: '#ff5a1f' }}>{tr.id}</code>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px' }}>{tr.genre} · {tr.mood} · {tr.tempo}</div>
                    </div>
                  ))}
                </div>
              )}

              {catalogSubTab === 'channels' && (
                channelsCatalog.length === 0 ? (
                  <div style={{ padding: '18px', borderRadius: '10px', background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                    No YouTube channel connected yet. Connect one in <button type="button" onClick={() => onNavigate('profile')} style={{ background: 'none', border: 'none', color: '#ff5a1f', fontWeight: 700, cursor: 'pointer', padding: 0 }}>Profile</button> to auto-publish via API.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
                    {channelsCatalog.map(ch => (
                      <div key={ch.channelId} style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{ch.title}</div>
                          <code style={{ fontSize: '11px', color: '#10b981' }}>{ch.channelId}</code>
                        </div>
                        <button type="button" onClick={() => copyText(ch.channelId, ch.channelId)} style={{ padding: '5px 9px', borderRadius: '6px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer' }}>
                          {copiedId === ch.channelId ? 'Copied' : 'Copy ID'}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB 5: FULL INTERACTIVE API PLAYGROUND ───────────────────────────── */}
      {activeTab === 'playground' && (
        <div style={{ display: 'grid', gridTemplateColumns: isCompact ? '1fr' : '300px minmax(0, 1fr)', gap: '16px', marginBottom: '28px', alignItems: 'start' }}>
          <div style={{ ...cardSurface, padding: '12px', maxHeight: isCompact ? '220px' : '640px', overflowY: 'auto' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', padding: '4px 8px 8px' }}>
              All REST v1 Endpoints ({playgroundEndpoints.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {playgroundEndpoints.map(ep => {
                const active = ep.slug === activeDocSlug;
                return (
                  <button
                    key={ep.slug}
                    type="button"
                    onClick={() => setActiveDocSlug(ep.slug)}
                    style={{
                      width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                      background: active ? 'rgba(255,79,0,0.14)' : 'transparent',
                      color: active ? '#ff5a1f' : 'var(--text-secondary)',
                      display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: active ? 700 : 500
                    }}
                  >
                    <span style={{ fontSize: '9.5px', fontWeight: 800, width: '42px', flexShrink: 0, color: ep.method === 'POST' ? '#ff5a1f' : (ep.method === 'DELETE' ? '#ef4444' : '#10b981') }}>
                      {ep.method}
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ep.endpoint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ ...cardSurface, padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 4px' }}>{currentDoc.title}</h2>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>{currentDoc.summary}</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(`docs/${currentDoc.slug}`)}
                style={{ padding: '6px 11px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: '#ff5a1f', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              >
                Open Full Doc Page →
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <input
                value={customPathOverride}
                onChange={e => setCustomPathOverride(e.target.value)}
                placeholder="/endpoint"
                style={{ flex: 1, minWidth: '180px', padding: '8px 11px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontFamily: 'monospace', fontSize: '12.5px' }}
              />
              <input
                type="password"
                value={newKeyInput}
                onChange={e => setNewKeyInput(e.target.value)}
                placeholder={token ? 'Optional bg_live_ key (using active session)' : 'Paste bg_live_ key'}
                style={{ flex: 1, minWidth: '180px', padding: '8px 11px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}
              />
              <button
                type="button"
                disabled={isTesting}
                onClick={handleRunPlayground}
                style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Play size={13} fill="#fff" />
                <span>{isTesting ? 'Sending...' : `Send ${currentDoc.method}`}</span>
              </button>
            </div>

            {currentDoc.method === 'POST' && (
              <textarea
                value={customBodyText}
                onChange={e => setCustomBodyText(e.target.value)}
                rows={7}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '9px', background: '#0b101d', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.1)', fontFamily: 'monospace', fontSize: '12px', marginBottom: '10px', boxSizing: 'border-box' }}
              />
            )}

            {isPaidWrite && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '12px' }}>
                <input type="checkbox" checked={confirmLiveWrite} onChange={e => setConfirmLiveWrite(e.target.checked)} />
                <span>Confirm live credit execution (deducts atomically and auto-refunds on upstream error).</span>
              </label>
            )}

            {/* Code Snippet Export */}
            <div style={{ borderRadius: '12px', background: '#0b101d', border: '1px solid rgba(255,255,255,0.1)', overflow: 'hidden', marginBottom: testOutput ? '12px' : 0 }}>
              <div style={{ padding: '7px 12px', background: 'rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {['curl', 'nodejs', 'python', 'n8n', 'go', 'php'].map(l => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setActiveLanguage(l)}
                      style={{ padding: '4px 9px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '11px', fontWeight: 700, background: activeLanguage === l ? '#ff4f00' : 'transparent', color: activeLanguage === l ? '#fff' : '#94a3b8' }}
                    >
                      {l === 'n8n' ? 'n8n Node' : l.toUpperCase()}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => copyText(snippetCode, 'pg-code')} style={{ padding: '4px 9px', borderRadius: '6px', background: 'rgba(255,255,255,0.08)', border: 'none', color: '#e2e8f0', fontSize: '11px', cursor: 'pointer' }}>
                  {copiedId === 'pg-code' ? 'Copied!' : 'Copy Code'}
                </button>
              </div>
              <pre style={{ margin: 0, padding: '14px', color: '#e2e8f0', fontSize: '12px', overflowX: 'auto' }}><code>{snippetCode}</code></pre>
            </div>

            {testOutput && (
              <div style={{ borderRadius: '11px', border: `1px solid ${testOutput.ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`, background: '#0b101d', overflow: 'hidden' }}>
                <div style={{ padding: '7px 12px', background: 'rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>HTTP <strong style={{ color: testOutput.ok ? '#10b981' : '#f87171' }}>{testOutput.status || 'ERR'}</strong> · {testOutput.latencyMs}ms</span>
                  <span>{testOutput.rateRemaining ? `RPM Left: ${testOutput.rateRemaining}` : ''}</span>
                </div>
                <pre style={{ margin: 0, padding: '12px', color: '#e2e8f0', fontSize: '12px', maxHeight: '280px', overflow: 'auto' }}>
                  {typeof testOutput.data === 'string' ? testOutput.data : JSON.stringify(testOutput.data, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 6: NATIVE MCP & AI AGENT SETUP ──────────────────────────────── */}
      {activeTab === 'mcp' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '28px' }}>
          <div style={{ ...cardSurface, padding: isMobile ? '18px' : '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <div>
                <h2 className="font-display" style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 6px' }}>
                  Native Bang AI MCP Server & AI Agent Integrations
                </h2>
                <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Connect Bang AI directly inside Claude.ai, Google Gemini, ChatGPT, Cursor, Windsurf, Claude Code, or n8n AI Agents at <code>{originBase}/mcp</code> — equipped with 35 tools, 11 live resources, full Web + API + Autopilot generation history, persistent creator preferences, and zero artificial MCP limits beyond your subscription & Bang Credits.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('docs/mcp-overview')}
                style={{
                  padding: '8px 13px', borderRadius: '9px', background: 'var(--bg-input)',
                  border: '1px solid var(--border-medium)', color: 'var(--text-primary)',
                  fontSize: '12px', fontWeight: 700, cursor: 'pointer', flexShrink: 0
                }}
              >
                Full MCP Guide →
              </button>
            </div>

            <McpConnectPanel originBase={originBase} apiKey={activeKeyForSnippets} />
          </div>

          {/* Connected OAuth AI Apps */}
          <div style={{ ...cardSurface, padding: isMobile ? '18px' : '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 4px' }}>
                  Connected AI Assistants (OAuth 2.1)
                </h3>
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  AI clients authorized via OAuth 2.1 appear here so you can revoke access anytime.
                </p>
              </div>
              {token && (
                <button
                  type="button"
                  onClick={loadKeysAndWebhooks}
                  style={{
                    padding: '6px 11px', borderRadius: '8px', background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)', color: 'var(--text-primary)',
                    fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px'
                  }}
                >
                  <RefreshCw size={12} />
                  <span>Refresh</span>
                </button>
              )}
            </div>

            {!token ? (
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '13px', color: 'var(--text-secondary)' }}>
                Sign in to manage OAuth 2.1 AI assistant sessions connected to your Bang AI workspace.
              </div>
            ) : oauthConnections.length === 0 ? (
              <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '13px', color: 'var(--text-secondary)' }}>
                No OAuth AI clients connected yet. Click <strong>Add to Claude.ai</strong> above or paste <code>{originBase}/mcp</code> into Gemini or ChatGPT Connectors to connect in one click.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {oauthConnections.map(conn => (
                  <div
                    key={conn.id}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px',
                      padding: '12px 14px', borderRadius: '11px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '13.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <ShieldCheck size={14} color="#10b981" />
                        <span>{conn.clientName || 'AI Assistant'}</span>
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                        Scopes: <code>{conn.scope || 'mcp:read mcp:tools'}</code>
                        {conn.createdAt ? ` · Connected ${new Date(conn.createdAt).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={revokingConnId === conn.id}
                      onClick={() => handleDisconnectOAuthApp(conn.id)}
                      style={{
                        padding: '7px 12px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)',
                        border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444',
                        fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px'
                      }}
                    >
                      <Trash2 size={12} />
                      <span>{revokingConnId === conn.id ? 'Disconnecting...' : 'Disconnect'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Agent Docs & Specifications Strip */}
          <div style={{ ...cardSurface, padding: isMobile ? '18px' : '22px' }}>
            <div style={{ fontSize: '13px', fontWeight: 800, marginBottom: '12px' }}>
              Machine-Readable Specifications & Instant AI Launchers
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <a href={`${originBase}/llms.txt`} target="_blank" rel="noreferrer" style={{ padding: '9px 14px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}>
                /llms.txt ↗
              </a>
              <a href={`${originBase}/llms-full.txt`} target="_blank" rel="noreferrer" style={{ padding: '9px 14px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}>
                /llms-full.txt (Complete Docs) ↗
              </a>
              <a href={`${originBase}/openapi.json`} target="_blank" rel="noreferrer" style={{ padding: '9px 14px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}>
                /openapi.json (OpenAPI 3.1) ↗
              </a>
              <button
                type="button"
                onClick={() => onNavigate('docs/n8n-integration')}
                style={{ padding: '9px 14px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                n8n Workflow Guide →
              </button>
              <a href={buildAiAgentLaunchUrls(DOC_PAGES[0], originBase).chatGptUrl} target="_blank" rel="noreferrer" style={{ padding: '9px 14px', borderRadius: '9px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', color: '#10b981', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}>
                Open in ChatGPT ↗
              </a>
              <a href={buildAiAgentLaunchUrls(DOC_PAGES[0], originBase).claudeUrl} target="_blank" rel="noreferrer" style={{ padding: '9px 14px', borderRadius: '9px', background: 'rgba(255,79,0,0.12)', border: '1px solid rgba(255,79,0,0.3)', color: '#ff5a1f', fontSize: '12.5px', fontWeight: 700, textDecoration: 'none' }}>
                Open in Claude ↗
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ── TRANSPARENT API PLAN MATRIX ─────────────────────────────────────── */}
      <div style={{ ...cardSurface, padding: isMobile ? '18px' : '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: 0 }}>Plan Capabilities & Rate Limits</h2>
          <button type="button" onClick={() => onNavigate('pricing')} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
            View Plans & Top-Ups →
          </button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left', fontSize: '11.5px', textTransform: 'uppercase' }}>
                <th style={{ padding: '9px 12px' }}>Tier</th>
                <th style={{ padding: '9px 12px' }}>RPM</th>
                <th style={{ padding: '9px 12px' }}>Keys</th>
                <th style={{ padding: '9px 12px' }}>Included API & MCP Capabilities</th>
              </tr>
            </thead>
            <tbody>
              {[
                { tier: 'Free Sandbox', rpm: '15 RPM', keys: '1 Key', caps: 'Read & Discovery (/me, /models, /templates, /voices, /music, /channels, /credits/estimate, read-only MCP)' },
                { tier: 'Starter', rpm: '15 RPM', keys: '1 Key', caps: 'All Free + 11 Autonomous 1080p Templates, YouTube Video Upload, Media Upload & Job Polling/Cancel' },
                { tier: 'Creator Pro', rpm: '40 RPM', keys: '2 Keys', caps: 'All Starter + 1K/2K/4K Neural Thumbnails, AI Prompt Architect, YouTube Thumbnail Attach & Interactive AI Director' },
                { tier: 'Studio Agency', rpm: '100 RPM', keys: '5 Keys', caps: 'All Pro + Cloud Stock Studio Shorts, Bang AI 5.0 Chat Completions & Live HMAC-SHA256 Webhooks' }
              ].map(row => (
                <tr key={row.tier} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 800 }}>{row.tier}</td>
                  <td style={{ padding: '10px 12px', color: '#ff5a1f', fontWeight: 700 }}>{row.rpm}</td>
                  <td style={{ padding: '10px 12px' }}>{row.keys}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{row.caps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
