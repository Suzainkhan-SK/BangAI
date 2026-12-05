// src/pages/OAuthConsentPage.jsx
// 1-Click MCP OAuth 2.1 Authorization & Consent Screen (/oauth/authorize)
// Lets users sign in (Email/Google) and grant Claude.ai, Google Gemini, ChatGPT, or Cursor access cleanly.

import React, { useState, useEffect, useMemo } from 'react';
import { ShieldCheck, CheckCircle2, AlertCircle, Zap, ArrowRight, Bot, XCircle } from 'lucide-react';
import { loginUser, getAuthToken } from '../utils/authClient';
import { audioEngine } from '../audio/audioEngine';
import GoogleAuthButton from '../components/Auth/GoogleAuthButton';

export default function OAuthConsentPage({ user, onAuthSuccess, onNavigate }) {
  const params = useMemo(() => {
    if (typeof window === 'undefined') return new URLSearchParams();
    const q = window.location.search || (window.location.hash.includes('?') ? window.location.hash.slice(window.location.hash.indexOf('?')) : '');
    return new URLSearchParams(q);
  }, []);

  const clientId = params.get('client_id') || '';
  const redirectUri = params.get('redirect_uri') || '';
  const responseType = params.get('response_type') || 'code';
  const codeChallenge = params.get('code_challenge') || '';
  const codeChallengeMethod = params.get('code_challenge_method') || 'S256';
  const state = params.get('state') || '';
  const scope = params.get('scope') || 'mcp:read mcp:tools';

  const [clientInfo, setClientInfo] = useState({ clientName: 'AI Assistant', trusted: true, redirectValid: true, loaded: false });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch(`/.netlify/functions/oauth-mcp?action=client-info&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}`)
      .then(r => r.json())
      .then(d => {
        setClientInfo({
          clientName: d.clientName || 'AI Assistant',
          trusted: Boolean(d.ok ?? true),
          redirectValid: Boolean(d.redirectValid ?? true),
          loaded: true
        });
      })
      .catch(() => setClientInfo(prev => ({ ...prev, loaded: true })));
  }, [clientId, redirectUri]);

  const handleInlineLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      const res = await loginUser(email, password);
      if (res?.user && onAuthSuccess) {
        onAuthSuccess(res.user);
      }
      audioEngine.playSfx('success');
    } catch (err) {
      setAuthError(err.message || 'Sign in failed.');
      audioEngine.playSfx('error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleBeforeClick = () => {
    try {
      sessionStorage.setItem('bangai_post_login_url', `${window.location.pathname}${window.location.search}`);
    } catch {}
  };

  const handleApprove = async () => {
    const token = getAuthToken();
    if (!token) {
      setAuthError('Please sign in first to authorize this connection.');
      return;
    }
    setSubmitting(true);
    setAuthError('');
    try {
      const res = await fetch('/.netlify/functions/oauth-mcp?action=authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: responseType,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          state,
          scope,
          client_name: clientInfo.clientName
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.redirectTo) {
        setAuthError(data.error_description || data.error || 'Could not complete authorization.');
        audioEngine.playSfx('error');
        setSubmitting(false);
        return;
      }
      audioEngine.playSfx('success');
      window.location.href = data.redirectTo;
    } catch (err) {
      setAuthError(err.message);
      setSubmitting(false);
    }
  };

  const handleDeny = () => {
    if (redirectUri) {
      try {
        const u = new URL(redirectUri);
        u.searchParams.set('error', 'access_denied');
        if (state) u.searchParams.set('state', state);
        window.location.href = u.toString();
        return;
      } catch {}
    }
    onNavigate('api');
  };

  const invalidRequest = !redirectUri || (clientInfo.loaded && !clientInfo.redirectValid);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-app)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px' }}>
      <div style={{ width: '100%', maxWidth: '460px', background: 'var(--bg-card)', border: '1px solid var(--border-medium)', borderRadius: '20px', padding: '28px', boxShadow: 'var(--shadow-xl)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', marginBottom: '18px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#ff4f00', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Zap size={22} color="#fff" fill="#fff" />
          </div>
          <ArrowRight size={18} color="var(--text-muted)" />
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-medium)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Bot size={22} color="#ff5a1f" />
          </div>
        </div>

        <h1 className="font-display" style={{ fontSize: '21px', fontWeight: 800, textAlign: 'center', margin: '0 0 6px' }}>
          Connect {clientInfo.clientName} to Bang AI
        </h1>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', textAlign: 'center', margin: '0 0 20px', lineHeight: 1.5 }}>
          Grant <strong>{clientInfo.clientName}</strong> secure access to your Bang AI workspace and tools via MCP OAuth 2.1.
        </p>

        {invalidRequest ? (
          <div style={{ padding: '14px', borderRadius: '12px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', fontSize: '13px', textAlign: 'center' }}>
            Missing or invalid OAuth <code>redirect_uri</code>. Launch this connection from Claude.ai, Google Gemini, ChatGPT, or Bang AI Docs.
          </div>
        ) : !user ? (
          <div>
            <div style={{ marginBottom: '14px' }} onClickCapture={handleGoogleBeforeClick}>
              <GoogleAuthButton
                onSuccess={(u) => {
                  if (onAuthSuccess) onAuthSuccess(u);
                }}
              />
            </div>

            <div style={{ textAlign: 'center', fontSize: '11.5px', color: 'var(--text-muted)', margin: '12px 0' }}>
              OR SIGN IN WITH EMAIL
            </div>

            <form onSubmit={handleInlineLogin} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Email address"
                style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
                style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '13px' }}
              />
              {authError && (
                <div style={{ fontSize: '12px', color: '#f87171', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertCircle size={13} />
                  <span>{authError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '11px', borderRadius: '10px', border: 'none', background: '#ff4f00', color: '#fff', fontWeight: 700, fontSize: '13.5px', cursor: 'pointer' }}
              >
                {submitting ? 'Signing In...' : 'Sign In & Continue'}
              </button>
            </form>
          </div>
        ) : (
          <div>
            <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Signed in as</div>
                <div style={{ fontSize: '13px', fontWeight: 700 }}>{user.email}</div>
              </div>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#ff5a1f', background: 'rgba(255,79,0,0.12)', padding: '3px 9px', borderRadius: '99px' }}>
                {user.planEntitlements?.planName || user.planId || 'Active'}
              </span>
            </div>

            <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', marginBottom: '18px' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '10px' }}>
                Permissions Requested
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><CheckCircle2 size={14} color="#10b981" /> Read templates, Vision models, voices & saved creator preferences</div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><CheckCircle2 size={14} color="#10b981" /> Generate Shorts, thumbnails & YouTube actions within your plan scopes</div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}><CheckCircle2 size={14} color="#10b981" /> Revoke anytime from Bang AI (#/api → MCP Connections)</div>
              </div>
            </div>

            {authError && (
              <div style={{ marginBottom: '12px', fontSize: '12px', color: '#f87171', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={13} />
                <span>{authError}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={handleDeny}
                style={{ flex: 1, padding: '11px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleApprove}
                style={{ flex: 1.5, padding: '11px', borderRadius: '10px', border: 'none', background: '#ff4f00', color: '#fff', fontWeight: 700, fontSize: '13.5px', cursor: submitting ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <ShieldCheck size={15} />
                <span>{submitting ? 'Authorizing...' : `Approve & Connect`}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
