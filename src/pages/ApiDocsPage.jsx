import React, { useState, useEffect } from 'react';
import {
  Code2, Key, Copy, Check, RefreshCw, Send, Lock, Plus,
  Trash2, CheckCircle2, AlertCircle, Terminal
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken } from '../utils/authClient';

export default function ApiDocsPage({ user, onNavigateToDashboard, onNavigate }) {
  const { isMobile } = useBreakpoint();
  const [activeLanguage, setActiveLanguage] = useState('curl');
  const [activeEndpoint, setActiveEndpoint] = useState('templates_gen');
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Live Key Management
  const [apiKeys, setApiKeys] = useState([]);
  const [newKeyInput, setNewKeyInput] = useState('');
  const [createdKeyOnce, setCreatedKeyOnce] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [keyError, setKeyError] = useState('');

  // Live Playground State
  const [isTesting, setIsTesting] = useState(false);
  const [testOutput, setTestOutput] = useState(null);
  const [playgroundPrompt, setPlaygroundPrompt] = useState('Top 3 unexplained mysteries of the Mariana Trench');
  const [playgroundTemplate, setPlaygroundTemplate] = useState('world-mysteries');
  const [playgroundJobId, setPlaygroundJobId] = useState('');
  const [confirmLiveWrite, setConfirmLiveWrite] = useState(false);

  const originBase = typeof window !== 'undefined' ? window.location.origin : 'https://bangai.netlify.app';
  const apiBase = `${originBase}/api/v1`;
  const token = getAuthToken();

  const planId = user?.planId || 'free';
  const apiEnt = user?.planEntitlements?.api || { enabled: false, allowedScopes: [], rpm: 0, maxKeys: 0 };
  const isUnlimited = Boolean(user?.unlimitedCredits);
  const canUseApi = isUnlimited || Boolean(apiEnt.enabled);
  const activeKeyForSnippets = createdKeyOnce || newKeyInput || 'bg_live_YOUR_API_KEY_HERE';

  const loadKeys = () => {
    if (!token) return;
    fetch('/.netlify/functions/billing?action=api-keys', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(d => {
        if (d?.success && Array.isArray(d.keys)) setApiKeys(d.keys);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadKeys();
  }, [token]);

  const handleGenerateKey = async () => {
    setCreatingKey(true);
    setKeyError('');
    try {
      const res = await fetch('/.netlify/functions/billing?action=create-api-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: `Dev Hub (${new Date().toLocaleDateString()})` })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setKeyError(data.message || data.error || 'Could not create API key.');
        audioEngine.playSfx('error');
        return;
      }
      setCreatedKeyOnce(data.apiKey || '');
      setNewKeyInput(data.apiKey || '');
      if (Array.isArray(data.keys)) setApiKeys(data.keys);
      audioEngine.playSfx('success');
    } catch (err) {
      setKeyError(err.message);
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyId) => {
    if (!window.confirm('Revoke this API key immediately?')) return;
    try {
      const res = await fetch('/.netlify/functions/billing?action=revoke-api-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ keyId })
      });
      const data = await res.json().catch(() => ({}));
      if (data.success && Array.isArray(data.keys)) {
        setApiKeys(data.keys);
      }
    } catch (err) {
      setKeyError(err.message);
    }
  };

  const ENDPOINTS = [
    { id: 'me', method: 'GET', path: '/me', scope: 'Account (Any Active Key / JWT)', tier: 'All Plans', write: false, desc: 'Returns current plan ID, credit buckets, RPM limit, and active API scopes.' },
    { id: 'templates_list', method: 'GET', path: '/templates', scope: 'templates', tier: 'Starter+', write: false, desc: 'Lists all 6 templates with current Bang Credit cost and unlock status.' },
    { id: 'templates_gen', method: 'POST', path: '/templates/generate', scope: 'templates', tier: 'Starter+', write: true, desc: 'Dispatches one of the 6 flagship templates and returns a trackable jobId.' },
    { id: 'jobs_status', method: 'GET', path: `/jobs/${playgroundJobId || ':jobId'}`, scope: 'jobs', tier: 'Starter+', write: false, desc: 'Polls live completion status, MP4 URL, YouTube URL, and refund state for any jobId.' },
    { id: 'thumbnails_gen', method: 'POST', path: '/thumbnails/generate', scope: 'thumbnails', tier: 'Creator Pro+', write: true, desc: 'Generates AI thumbnails (1K/2K/4K depending on tier) from a prompt or reference image.' },
    { id: 'videos_gen', method: 'POST', path: '/videos/generate', scope: 'video_director', tier: 'Creator Pro+', write: true, desc: 'Starts an AI Director multi-scene script & video pipeline.' },
    { id: 'stock_gen', method: 'POST', path: '/stock-studio/generate', scope: 'stock_studio', tier: 'Studio Agency', write: true, desc: 'Dispatches a Stock Studio GPU video render without altering saved 24h autopilot queue.' },
    { id: 'chat_comp', method: 'POST', path: '/chat/completions', scope: 'chat', tier: 'Studio Agency', write: true, desc: 'Runs an authenticated AI Chat completion billed to your active daily cap / credit pool.' }
  ];

  const currentEp = ENDPOINTS.find(e => e.id === activeEndpoint) || ENDPOINTS[0];

  const buildRequestBody = () => {
    if (activeEndpoint === 'templates_gen') return { templateId: playgroundTemplate, topic: playgroundPrompt, autoUploadToYouTube: false };
    if (activeEndpoint === 'thumbnails_gen') return { model: 'gpt-image-2-5-flare-text-to-image', resolution: '2K', aspectRatio: '16:9', prompt: playgroundPrompt };
    if (activeEndpoint === 'videos_gen') return { prompt: playgroundPrompt, aspectRatio: '9:16', resolution: '1080p', voiceId: 'adam' };
    if (activeEndpoint === 'stock_gen') return { topic: playgroundPrompt, creditMode: 'bang_credits' };
    if (activeEndpoint === 'chat_comp') return { model: 'bang-ai-auto', message: playgroundPrompt };
    return null;
  };

  const getCodeSnippet = () => {
    const fullUrl = `${apiBase}${currentEp.path}`;
    const bodyObj = buildRequestBody();
    const jsonPretty = bodyObj ? JSON.stringify(bodyObj, null, 2) : '';

    if (activeLanguage === 'python') {
      if (!currentEp.write) {
        return `import requests\n\nres = requests.get(\n    "${fullUrl}",\n    headers={"Authorization": "Bearer ${activeKeyForSnippets}"}\n)\nprint(res.status_code, res.json())`;
      }
      return `import requests\n\nres = requests.post(\n    "${fullUrl}",\n    json=${jsonPretty},\n    headers={\n        "Authorization": "Bearer ${activeKeyForSnippets}",\n        "Content-Type": "application/json"\n    }\n)\nprint(res.status_code, res.json())`;
    }

    if (activeLanguage === 'nodejs') {
      if (!currentEp.write) {
        return `const res = await fetch('${fullUrl}', {\n  headers: { 'Authorization': 'Bearer ${activeKeyForSnippets}' }\n});\nconsole.log(await res.json());`;
      }
      return `const res = await fetch('${fullUrl}', {\n  method: 'POST',\n  headers: {\n    'Authorization': 'Bearer ${activeKeyForSnippets}',\n    'Content-Type': 'application/json'\n  },\n  body: JSON.stringify(${jsonPretty})\n});\nconsole.log(await res.json());`;
    }

    if (activeLanguage === 'go') {
      return `req, _ := http.NewRequest("${currentEp.method}", "${fullUrl}", ${currentEp.write ? 'bytes.NewBuffer(jsonBytes)' : 'nil'})\nreq.Header.Set("Authorization", "Bearer ${activeKeyForSnippets}")\nreq.Header.Set("Content-Type", "application/json")`;
    }

    if (!currentEp.write) {
      return `curl -X GET "${fullUrl}" \\\n  -H "Authorization: Bearer ${activeKeyForSnippets}"`;
    }
    return `curl -X POST "${fullUrl}" \\\n  -H "Authorization: Bearer ${activeKeyForSnippets}" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonPretty}'`;
  };

  const handleRunLiveTest = async () => {
    const credential = newKeyInput.trim() || token || '';
    if (!credential) {
      setTestOutput({ statusCode: 401, statusMessage: 'Sign in or paste your bg_live_... key first.', data: { error: 'NO_CREDENTIALS' } });
      return;
    }
    if (currentEp.write && !confirmLiveWrite) {
      setTestOutput({
        statusCode: 400,
        statusMessage: 'Safety Guard: Tick "Confirm Live Credit Spend" below before triggering a POST job.',
        data: { hint: 'GET endpoints (/me, /templates, /jobs/:id) run freely.' }
      });
      return;
    }
    if (activeEndpoint === 'jobs_status' && !playgroundJobId.trim()) {
      setTestOutput({ statusCode: 400, statusMessage: 'Enter a valid jobId (or threadId) above to poll.', data: { error: 'MISSING_JOB_ID' } });
      return;
    }

    setIsTesting(true);
    setTestOutput(null);
    const t0 = Date.now();
    try {
      const targetUrl = `/.netlify/functions/api-v1?path=${encodeURIComponent(currentEp.path.replace(/^\//, ''))}`;
      const payloadBody = buildRequestBody();
      const res = await fetch(targetUrl, {
        method: currentEp.method,
        headers: {
          Authorization: `Bearer ${credential}`,
          'Content-Type': 'application/json'
        },
        ...(payloadBody ? { body: JSON.stringify(payloadBody) } : {})
      });
      const data = await res.json().catch(() => ({}));
      const ms = Date.now() - t0;
      if (data?.jobId) setPlaygroundJobId(data.jobId);
      setTestOutput({
        statusCode: res.status,
        statusMessage: `HTTP ${res.status} · ${ms}ms`,
        data
      });
      audioEngine.playSfx(res.ok ? 'success' : 'error');
    } catch (err) {
      setTestOutput({ statusCode: 500, statusMessage: err.message, data: { error: err.message } });
    } finally {
      setIsTesting(false);
    }
  };

  const cardSurface = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '18px'
  };

  return (
    <div style={{ maxWidth: '1160px', margin: '0 auto', padding: isMobile ? '20px 14px 72px' : '40px 24px 96px', width: '100%' }}>
      {/* Header */}
      <div style={{ marginBottom: '26px' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '5px 12px',
          borderRadius: '99px', background: 'rgba(255,79,0,0.1)', border: '1px solid rgba(255,79,0,0.28)',
          color: '#ff6d2b', fontSize: '11.5px', fontWeight: 700, marginBottom: '12px'
        }}>
          <Code2 size={13} />
          <span>REST API v1 · STARTER+ ENABLED</span>
        </div>
        <h1 className="font-display" style={{ fontSize: 'clamp(26px, 4.5vw, 38px)', fontWeight: 900, letterSpacing: '-0.025em', margin: '0 0 8px', color: 'var(--text-primary)' }}>
          BangAI Developer Platform
        </h1>
        <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '760px', margin: 0 }}>
          Automate AI Templates (Starter+), 4K Thumbnails & Director pipelines (Pro+), or Stock Studio, Chat & Signed Webhooks (Agency) with shared atomic credits.
        </p>
      </div>

      {/* API Keys Card */}
      <div style={{ ...cardSurface, padding: '22px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: 'rgba(255,79,0,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Key size={18} color="#ff6d2b" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: '15px' }}>SHA-256 Vaulted API Keys</span>
                <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '99px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)' }}>
                  {user ? `${user.plan || planId} · ${apiEnt.rpm || 0} RPM` : 'Guest Preview'}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                {canUseApi
                  ? `Active Scopes: ${(isUnlimited ? ['ALL'] : apiEnt.allowedScopes).join(', ')} · Keys: ${apiKeys.filter(k => k.status === 'active').length}/${isUnlimited ? '∞' : (apiEnt.maxKeys || 1)}`
                  : 'Starter plan unlocks /api/v1/templates & /api/v1/jobs (5 RPM).'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {!user ? (
              <button type="button" onClick={() => (onNavigate ? onNavigate('login') : onNavigateToDashboard?.())} className="btn-glow" style={{ padding: '8px 16px', fontSize: '12.5px' }}>
                Sign In for Keys
              </button>
            ) : !canUseApi ? (
              <button type="button" onClick={() => onNavigate?.('pricing')} className="btn-glow" style={{ padding: '8px 16px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Lock size={13} />
                <span>Unlock on Starter</span>
              </button>
            ) : (
              <button type="button" disabled={creatingKey} onClick={handleGenerateKey} className="btn-glow" style={{ padding: '8px 16px', fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Plus size={14} />
                <span>{creatingKey ? 'Generating...' : 'New bg_live_ Key'}</span>
              </button>
            )}
          </div>
        </div>

        {keyError && <div style={{ marginTop: '12px', fontSize: '12.5px', color: '#f87171', display: 'flex', alignItems: 'center', gap: '6px' }}><AlertCircle size={14} />{keyError}</div>}

        {createdKeyOnce && (
          <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '12px', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#10b981' }}>Copy Your New Secret Key Now (Shown Once)</div>
              <code style={{ fontSize: '12.5px', color: 'var(--text-primary)', wordBreak: 'break-all' }}>{createdKeyOnce}</code>
            </div>
            <button
              type="button"
              onClick={() => { navigator.clipboard.writeText(createdKeyOnce); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); }}
              className="btn-outline"
              style={{ padding: '6px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              {copiedKey ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
              <span>{copiedKey ? 'Copied' : 'Copy Key'}</span>
            </button>
          </div>
        )}

        {apiKeys.filter(k => k.status === 'active').length > 0 && (
          <div style={{ marginTop: '14px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {apiKeys.filter(k => k.status === 'active').map(k => (
              <div key={k.id} style={{ padding: '6px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{k.name} ({k.prefix}…)</span>
                <button type="button" onClick={() => handleRevokeKey(k.id)} title="Revoke key" style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2-Column Endpoint Explorer + Code/Playground */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '310px 1fr', gap: '18px', alignItems: 'start' }}>
        {/* Left Endpoint Menu */}
        <div style={{ ...cardSurface, padding: '14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '4px 8px 8px' }}>
            REST Endpoints
          </div>
          {ENDPOINTS.map(ep => {
            const active = activeEndpoint === ep.id;
            const isGet = ep.method === 'GET';
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => { audioEngine.playSfx('click'); setActiveEndpoint(ep.id); setTestOutput(null); }}
                style={{
                  textAlign: 'left', padding: '10px 11px', borderRadius: '10px', cursor: 'pointer',
                  background: active ? 'rgba(255,79,0,0.1)' : 'transparent',
                  border: `1px solid ${active ? 'rgba(255,79,0,0.4)' : 'transparent'}`,
                  color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '3px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '12px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <span style={{ color: isGet ? '#10b981' : '#38bdf8', marginRight: '6px' }}>{ep.method}</span>
                    {ep.path}
                  </span>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{ep.tier} · Scope: {ep.scope}</div>
              </button>
            );
          })}
        </div>

        {/* Right Code & Live Console */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
          {/* Endpoint Summary & Params */}
          <div style={{ ...cardSurface, padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
              <code style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
                <span style={{ color: currentEp.method === 'GET' ? '#10b981' : '#38bdf8', marginRight: '8px' }}>{currentEp.method}</span>
                {apiBase}{currentEp.path}
              </code>
              <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '99px', background: 'var(--bg-input)', color: '#ff6d2b' }}>
                {currentEp.tier}
              </span>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: '0 0 16px', lineHeight: 1.5 }}>{currentEp.desc}</p>

            {/* Interactive Inputs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  API Key Override (optional — defaults to active session JWT in Console)
                </label>
                <input
                  type="text"
                  placeholder="bg_live_... (optional if signed in)"
                  value={newKeyInput}
                  onChange={(e) => setNewKeyInput(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontFamily: 'JetBrains Mono, monospace', fontSize: '12px' }}
                />
              </div>

              {activeEndpoint === 'templates_gen' && (
                <select
                  value={playgroundTemplate}
                  onChange={(e) => setPlaygroundTemplate(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}
                >
                  <option value="world-mysteries">world-mysteries (65 Cr)</option>
                  <option value="last-24-hours">last-24-hours (65 Cr)</option>
                  <option value="3am-horror">3am-horror (65 Cr)</option>
                  <option value="time-travel-influencer">time-travel-influencer (45 Cr)</option>
                  <option value="family-micro-drama">family-micro-drama (45 Cr)</option>
                  <option value="islamic-stories-hindi">islamic-stories-hindi (70 Cr)</option>
                  <option value="islamic-stories-60s">islamic-stories-60s (60 Cr)</option>
                </select>
              )}

              {currentEp.write && (
                <div>
                  <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Prompt / Topic / Message</label>
                  <input
                    type="text"
                    value={playgroundPrompt}
                    onChange={(e) => setPlaygroundPrompt(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '13px' }}
                  />
                </div>
              )}

              {activeEndpoint === 'jobs_status' && (
                <div>
                  <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Job ID / Thread ID / Task ID</label>
                  <input
                    type="text"
                    placeholder="job_... or thread-..."
                    value={playgroundJobId}
                    onChange={(e) => setPlaygroundJobId(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontFamily: 'JetBrains Mono, monospace', fontSize: '12.5px' }}
                  />
                </div>
              )}
            </div>

            {currentEp.write && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '14px', cursor: 'pointer' }}>
                <input type="checkbox" checked={confirmLiveWrite} onChange={(e) => setConfirmLiveWrite(e.target.checked)} style={{ accentColor: '#ff4f00' }} />
                <span>Confirm Live Credit Spend (authorizes calling this billable POST endpoint)</span>
              </label>
            )}

            <button
              type="button"
              disabled={isTesting}
              onClick={handleRunLiveTest}
              className="btn-glow"
              style={{ padding: '9px 18px', fontSize: '13px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            >
              {isTesting ? <RefreshCw size={14} className="spin-animation" /> : <Send size={14} />}
              <span>{isTesting ? 'Executing Request...' : `Send ${currentEp.method} Request`}</span>
            </button>

            {testOutput && (
              <div style={{ marginTop: '16px', padding: '14px', borderRadius: '12px', background: '#0b0d12', border: `1px solid ${testOutput.statusCode < 400 ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.4)'}` }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: testOutput.statusCode < 400 ? '#10b981' : '#f87171', marginBottom: '8px' }}>
                  {testOutput.statusMessage}
                </div>
                <pre style={{ margin: 0, fontSize: '11.5px', fontFamily: 'JetBrains Mono, monospace', color: '#e2e8f0', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
                  {JSON.stringify(testOutput.data, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Code Example Box */}
          <div style={{ ...cardSurface, padding: '18px', background: '#0b0d12', borderColor: 'rgba(255,255,255,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                {[
                  { id: 'curl', label: 'cURL' },
                  { id: 'nodejs', label: 'Node.js' },
                  { id: 'python', label: 'Python' },
                  { id: 'go', label: 'Go' }
                ].map(l => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setActiveLanguage(l.id)}
                    style={{
                      padding: '5px 10px', borderRadius: '7px', cursor: 'pointer', border: 'none', fontSize: '11.5px', fontWeight: 700,
                      background: activeLanguage === l.id ? 'rgba(255,79,0,0.22)' : 'rgba(255,255,255,0.06)',
                      color: activeLanguage === l.id ? '#ff884d' : '#94a3b8'
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => { navigator.clipboard.writeText(getCodeSnippet()); setCopiedSnippet(true); setTimeout(() => setCopiedSnippet(false), 2000); }}
                style={{ padding: '5px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)', border: 'none', color: '#e2e8f0', fontSize: '11.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {copiedSnippet ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                <span>{copiedSnippet ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
            <pre style={{ margin: 0, fontSize: '12px', fontFamily: 'JetBrains Mono, monospace', color: '#e2e8f0', overflowX: 'auto', lineHeight: 1.55 }}>
              {getCodeSnippet()}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
