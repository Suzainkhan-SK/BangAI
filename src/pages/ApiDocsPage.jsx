import React, { useState, useEffect } from 'react';
import {
  Code2, Key, Copy, Check, CheckCircle2, Layers, Zap,
  Server, RefreshCw, Send, Sliders, ShieldAlert, Lock, Plus
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken } from '../utils/authClient';

export default function ApiDocsPage({ user, onNavigateToDashboard, onNavigate }) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [activeLanguage, setActiveLanguage] = useState('curl');
  const [activeEndpoint, setActiveEndpoint] = useState('templates_gen');
  const { isMobile, isTablet } = useBreakpoint();

  // Live API Key state
  const [apiKeys, setApiKeys] = useState([]);
  const [newKeyInput, setNewKeyInput] = useState('');
  const [createdKeyOnce, setCreatedKeyOnce] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [keyError, setKeyError] = useState('');

  // Interactive Console state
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

  useEffect(() => {
    if (!token) return;
    fetch('/.netlify/functions/billing?action=api-keys', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(d => {
        if (d?.success && Array.isArray(d.keys)) setApiKeys(d.keys);
      })
      .catch(() => {});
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
      const data = await res.json();
      if (!res.ok || !data.success) {
        setKeyError(data.message || data.error || 'Could not generate key');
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

  const ENDPOINTS = [
    { id: 'me', method: 'GET', path: '/me', scope: 'Account (Any Active Key / JWT)', tier: 'All Plans', write: false },
    { id: 'templates_list', method: 'GET', path: '/templates', scope: 'templates', tier: 'Starter+', write: false },
    { id: 'templates_gen', method: 'POST', path: '/templates/generate', scope: 'templates', tier: 'Starter+', write: true },
    { id: 'jobs_status', method: 'GET', path: `/jobs/${playgroundJobId || ':jobId'}`, scope: 'jobs', tier: 'Starter+', write: false },
    { id: 'thumbnails_gen', method: 'POST', path: '/thumbnails/generate', scope: 'thumbnails', tier: 'Creator Pro+', write: true },
    { id: 'videos_gen', method: 'POST', path: '/videos/generate', scope: 'video_director', tier: 'Creator Pro+', write: true },
    { id: 'stock_gen', method: 'POST', path: '/stock-studio/generate', scope: 'stock_studio', tier: 'Studio Agency', write: true },
    { id: 'chat_comp', method: 'POST', path: '/chat/completions', scope: 'chat', tier: 'Studio Agency', write: true }
  ];

  const currentEp = ENDPOINTS.find(e => e.id === activeEndpoint) || ENDPOINTS[0];

  const buildRequestBody = () => {
    if (activeEndpoint === 'templates_gen') {
      return { templateId: playgroundTemplate, topic: playgroundPrompt, autoUploadToYouTube: false };
    }
    if (activeEndpoint === 'thumbnails_gen') {
      return { model: 'gpt-image-2-5-flare-text-to-image', resolution: '2K', aspectRatio: '16:9', prompt: playgroundPrompt };
    }
    if (activeEndpoint === 'videos_gen') {
      return { prompt: playgroundPrompt, aspectRatio: '9:16', resolution: '1080p', voiceId: 'adam' };
    }
    if (activeEndpoint === 'stock_gen') {
      return { topic: playgroundPrompt, creditMode: 'bang_credits' };
    }
    if (activeEndpoint === 'chat_comp') {
      return { model: 'bang-ai-auto', message: playgroundPrompt };
    }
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
      return `import requests\n\nurl = "${fullUrl}"\nheaders = {\n    "Authorization": "Bearer ${activeKeyForSnippets}",\n    "Content-Type": "application/json"\n}\npayload = ${jsonPretty}\n\nres = requests.post(url, json=payload, headers=headers)\nprint(res.status_code, res.json())`;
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
      setTestOutput({
        statusCode: 401,
        statusMessage: 'Sign in or paste your bg_live_... API key to run live requests.',
        data: { error: 'NO_CREDENTIALS' }
      });
      return;
    }
    if (currentEp.write && !confirmLiveWrite) {
      setTestOutput({
        statusCode: 400,
        statusMessage: 'Safety Guard: Check "Confirm Live Dispatch" below before calling a credit-consuming POST endpoint.',
        data: { hint: 'Read endpoints (/me, /templates, /jobs/:id) run freely with zero credits.' }
      });
      return;
    }
    if (activeEndpoint === 'jobs_status' && !playgroundJobId.trim()) {
      setTestOutput({
        statusCode: 400,
        statusMessage: 'Enter a valid jobId (e.g. job_... or threadId) to query.',
        data: { error: 'MISSING_JOB_ID' }
      });
      return;
    }

    audioEngine.playSfx('boom');
    setIsTesting(true);
    setTestOutput(null);
    const t0 = Date.now();
    try {
      const targetUrl = `/.netlify/functions/api-v1?path=${encodeURIComponent(currentEp.path.replace(/^\//, ''))}`;
      const payloadBody = buildRequestBody();
      const res = await fetch(targetUrl, {
        method: currentEp.method,
        headers: {
          'Authorization': `Bearer ${credential}`,
          'Content-Type': 'application/json'
        },
        ...(payloadBody ? { body: JSON.stringify(payloadBody) } : {})
      });
      const data = await res.json().catch(() => ({}));
      const ms = Date.now() - t0;
      if (data?.jobId && !playgroundJobId) setPlaygroundJobId(data.jobId);
      setTestOutput({
        statusCode: res.status,
        statusMessage: `${res.status} ${res.ok ? 'OK' : 'Error'} — Live Response in ${ms}ms`,
        latencyMs: ms,
        data
      });
      audioEngine.playSfx(res.ok ? 'success' : 'error');
    } catch (err) {
      setTestOutput({
        statusCode: 500,
        statusMessage: `Request failed: ${err.message}`,
        data: { error: err.message }
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div style={{ maxWidth: '1140px', margin: '0 auto', padding: isMobile ? '20px 12px 60px 12px' : '40px 24px 80px 24px' }}>
      {/* HEADER */}
      <div style={{ marginBottom: '28px' }}>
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
          <Code2 size={14} color="var(--accent-primary)" />
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Production REST API v1 (/api/v1/*) • Starter+ Enabled
          </span>
        </div>

        <h1 className="font-display" style={{
          fontSize: 'clamp(24px, 5vw, 36px)',
          fontWeight: 800,
          color: 'var(--text-primary)',
          letterSpacing: '-0.02em',
          marginBottom: '10px'
        }}>
          Bang AI <span className="grad-text">Developer Hub</span>
        </h1>
        <p style={{ fontSize: '14.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '800px' }}>
          Programmatically trigger AI Templates (Starter+), 4K Thumbnails & AI Director (Creator Pro+), Stock Studio, Chat, and HMAC Webhooks (Studio Agency) using one unified Bang Credits wallet.
        </p>
      </div>

      {/* API KEY CREDENTIALS & TIER SCOPE BANNER */}
      <div className="saas-card" style={{ padding: '22px', borderRadius: '20px', marginBottom: '26px', border: '1.5px solid var(--border-glow)', background: 'var(--bg-card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(255, 79, 0, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Key size={20} color="var(--accent-primary)" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '14.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Developer API Key Authentication (SHA-256 Vaulted)
                </span>
                <span className="badge badge-brand" style={{ fontSize: '11px', padding: '2px 8px' }}>
                  {user ? `${user.plan || planId} • ${apiEnt.rpm || 0} RPM` : 'Sign In Required'}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                {canUseApi
                  ? `Active Scopes: ${(isUnlimited ? ['ALL'] : apiEnt.allowedScopes).join(', ')} • Keys active: ${apiKeys.filter(k => k.status === 'active').length}/${isUnlimited ? '∞' : (apiEnt.maxKeys || 1)}`
                  : 'Developer API unlocks on the Starter plan (AI Templates + Jobs). Upgrade to mint bg_live_ keys.'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {!user ? (
              <button type="button" onClick={() => onNavigate ? onNavigate('login') : onNavigateToDashboard?.()} className="btn-glow" style={{ padding: '8px 16px', fontSize: '13px' }}>
                Sign In to Create Key
              </button>
            ) : !canUseApi ? (
              <button type="button" onClick={() => onNavigate ? onNavigate('pricing') : null} className="btn-glow" style={{ padding: '8px 16px', fontSize: '13px' }}>
                <Lock size={14} /> Upgrade to Starter API
              </button>
            ) : (
              <button type="button" disabled={creatingKey} onClick={handleGenerateKey} className="btn-glow" style={{ padding: '8px 16px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Plus size={14} /> {creatingKey ? 'Generating...' : 'Generate bg_live_ Key'}
              </button>
            )}
          </div>
        </div>

        {keyError && (
          <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', fontSize: '12.5px' }}>
            {keyError}
          </div>
        )}

        {createdKeyOnce && (
          <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#f59e0b', marginBottom: '6px' }}>
              Copy your new API key now — for security, we only store its SHA-256 hash and cannot show it again:
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <code style={{ flex: 1, fontSize: '12.5px', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                {createdKeyOnce}
              </code>
              <button
                type="button"
                onClick={() => { navigator.clipboard.writeText(createdKeyOnce); setCopiedKey(true); setTimeout(() => setCopiedKey(false), 2000); }}
                className="btn-outline"
                style={{ padding: '5px 12px', fontSize: '12px' }}
              >
                {copiedKey ? <Check size={13} color="#10b981" /> : <Copy size={13} />} {copiedKey ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        {/* Paste key for testing or view existing prefixes */}
        <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Paste bg_live_... key for live console test (optional if signed in for read endpoints)"
            value={newKeyInput}
            onChange={(e) => setNewKeyInput(e.target.value)}
            style={{ flex: '1 1 280px', padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12.5px', fontFamily: 'JetBrains Mono, monospace' }}
          />
          <button
            type="button"
            onClick={handleRunLiveTest}
            disabled={isTesting}
            className="btn-glow"
            style={{ padding: '8px 18px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            {isTesting ? <RefreshCw size={14} className="spin-animation" /> : <Send size={14} />}
            <span>{isTesting ? 'Sending Live...' : `Send ${currentEp.method} Test`}</span>
          </button>
        </div>

        {/* Tier Access Summary Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: '8px', marginTop: '14px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
          <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)' }}><strong>Free:</strong> Locked</div>
          <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)' }}><strong>Starter:</strong> Templates, Jobs (5 RPM)</div>
          <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)' }}><strong>Creator Pro:</strong> +Thumbnails, Director (20 RPM)</div>
          <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)' }}><strong>Agency:</strong> All + Stock, Chat, Webhooks (60 RPM)</div>
        </div>
      </div>

      {/* LIVE CONSOLE RESPONSE OUTPUT */}
      {testOutput && (
        <div className="saas-card" style={{
          padding: '18px',
          borderRadius: '16px',
          marginBottom: '26px',
          border: `1.5px solid ${testOutput.statusCode >= 200 && testOutput.statusCode < 300 ? '#10b981' : '#ef4444'}`,
          background: 'var(--bg-card)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: testOutput.statusCode >= 200 && testOutput.statusCode < 300 ? '#10b981' : '#ef4444', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {testOutput.statusCode >= 200 && testOutput.statusCode < 300 ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
              {testOutput.statusMessage}
            </span>
          </div>
          <pre style={{ background: 'var(--bg-elevated)', borderRadius: '10px', padding: '14px', fontSize: '12px', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-primary)', overflowX: 'auto', maxHeight: '280px', lineHeight: 1.5, margin: 0 }}>
            {JSON.stringify(testOutput.data, null, 2)}
          </pre>
        </div>
      )}

      {/* ENDPOINTS & INTERACTIVE CONSOLE */}
      <div style={{ display: 'grid', gridTemplateColumns: isTablet || isMobile ? '1fr' : 'repeat(12, 1fr)', gap: '20px', marginBottom: '32px' }}>
        {/* Left: Endpoint List + Params */}
        <div style={{ gridColumn: isTablet || isMobile ? 'span 1' : 'span 5', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="saas-card" style={{ padding: '18px', borderRadius: '18px' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '10px' }}>
              Real /api/v1 Endpoints
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {ENDPOINTS.map((ep) => {
                const isActive = activeEndpoint === ep.id;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setActiveEndpoint(ep.id); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      background: isActive ? 'rgba(255, 79, 0, 0.1)' : 'var(--bg-input)',
                      border: `1.5px solid ${isActive ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                      <span style={{ fontSize: '9.5px', fontWeight: 800, padding: '2px 6px', borderRadius: '5px', background: ep.write ? '#10b981' : '#38bdf8', color: '#fff', flexShrink: 0 }}>
                        {ep.method}
                      </span>
                      <span style={{ fontFamily: 'JetBrains Mono', fontSize: '11.5px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ep.path}
                      </span>
                    </div>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', flexShrink: 0 }}>{ep.tier}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="saas-card" style={{ padding: '18px', borderRadius: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Sliders size={15} color="var(--accent-primary)" />
              <span style={{ fontSize: '13.5px', fontWeight: 800 }}>Payload Parameters</span>
            </div>

            {activeEndpoint === 'templates_gen' && (
              <div style={{ marginBottom: '10px' }}>
                <label style={{ fontSize: '11.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Template ID</label>
                <select value={playgroundTemplate} onChange={(e) => setPlaygroundTemplate(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12.5px' }}>
                  <option value="world-mysteries">world-mysteries (65 Cr)</option>
                  <option value="last-24-hours">last-24-hours (65 Cr)</option>
                  <option value="3am-horror">3am-horror (65 Cr)</option>
                  <option value="time-travel-influencer">time-travel-influencer (45 Cr)</option>
                  <option value="family-micro-drama">family-micro-drama (45 Cr)</option>
                  <option value="islamic-stories-hindi">islamic-stories-hindi (70 Cr)</option>
                </select>
              </div>
            )}

            {activeEndpoint === 'jobs_status' && (
              <div style={{ marginBottom: '10px' }}>
                <label style={{ fontSize: '11.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Job ID / Thread ID / Task ID</label>
                <input type="text" placeholder="job_..." value={playgroundJobId} onChange={(e) => setPlaygroundJobId(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12.5px', fontFamily: 'JetBrains Mono' }} />
              </div>
            )}

            {currentEp.write && (
              <>
                <label style={{ fontSize: '11.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Topic / Prompt</label>
                <textarea rows={3} value={playgroundPrompt} onChange={(e) => setPlaygroundPrompt(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '12.5px', marginBottom: '10px' }} />
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#f59e0b', cursor: 'pointer', fontWeight: 600 }}>
                  <input type="checkbox" checked={confirmLiveWrite} onChange={(e) => setConfirmLiveWrite(e.target.checked)} />
                  Confirm live dispatch (triggers real pipeline & credit reservation)
                </label>
              </>
            )}
          </div>
        </div>

        {/* Right: Code Snippet */}
        <div style={{ gridColumn: isTablet || isMobile ? 'span 1' : 'span 7' }}>
          <div className="saas-card" style={{ padding: '20px', borderRadius: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-input)', padding: '4px', borderRadius: '10px' }}>
                {[{ id: 'curl', label: 'cURL' }, { id: 'python', label: 'Python' }, { id: 'nodejs', label: 'Node.js' }, { id: 'go', label: 'Go' }].map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => { audioEngine.playSfx('click'); setActiveLanguage(lang.id); }}
                    style={{
                      background: activeLanguage === lang.id ? 'var(--accent-primary)' : 'transparent',
                      color: activeLanguage === lang.id ? '#fff' : 'var(--text-secondary)',
                      border: 'none',
                      borderRadius: '7px',
                      padding: '5px 12px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => { navigator.clipboard.writeText(getCodeSnippet()); setCopiedSnippet(true); setTimeout(() => setCopiedSnippet(false), 2000); }} className="btn-ghost" style={{ padding: '6px 12px', fontSize: '12px' }}>
                {copiedSnippet ? <Check size={13} color="#10b981" /> : <Copy size={13} />} {copiedSnippet ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            <pre style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', borderRadius: '12px', padding: '16px', fontSize: '12px', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-primary)', overflowX: 'auto', lineHeight: 1.5, minHeight: '220px' }}>
              {getCodeSnippet()}
            </pre>
          </div>
        </div>
      </div>

      {/* STATUS CODES */}
      <div className="saas-card" style={{ padding: '24px', borderRadius: '18px' }}>
        <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Server size={17} color="#38bdf8" /> HTTP Status & Error Responses
        </h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1.5px solid var(--border-medium)', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px 12px' }}>Code</th>
                <th style={{ padding: '8px 12px' }}>Error Code</th>
                <th style={{ padding: '8px 12px' }}>Meaning</th>
              </tr>
            </thead>
            <tbody>
              {[
                { c: '200 OK', e: 'success: true', m: 'Request executed against live pipeline & shared wallet.' },
                { c: '401 Unauthorized', e: 'INVALID_API_KEY / UNAUTHORIZED', m: 'Missing or revoked bg_live_ key or expired JWT.' },
                { c: '402 Payment Required', e: 'INSUFFICIENT_CREDITS', m: 'Insufficient subscription + top-up Bang Credits.' },
                { c: '403 Forbidden', e: 'TIER_UPGRADE_REQUIRED / API_SCOPE_FORBIDDEN', m: 'Endpoint scope requires Starter / Pro / Agency plan (or account banned).' },
                { c: '429 Too Many Requests', e: 'RATE_LIMIT_EXCEEDED', m: 'Exceeded per-tier RPM (5 Starter / 20 Pro / 60 Agency). Check Retry-After.' }
              ].map((row, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '10px 12px', fontFamily: 'JetBrains Mono', fontWeight: 700, color: row.c.startsWith('200') ? '#10b981' : '#ef4444' }}>{row.c}</td>
                  <td style={{ padding: '10px 12px', fontFamily: 'JetBrains Mono', fontSize: '12px' }}>{row.e}</td>
                  <td style={{ padding: '10px 12px', color: 'var(--text-secondary)' }}>{row.m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
