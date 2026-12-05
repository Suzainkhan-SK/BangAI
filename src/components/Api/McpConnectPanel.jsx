// src/components/Api/McpConnectPanel.jsx
// Clean "Connect a Client" panel supporting BOTH 1-Click OAuth 2.1 (Claude.ai, Gemini, ChatGPT)
// and API Key modes (Cursor, Windsurf, Claude Code, n8n), plus "Teach AI how you build" prompt.

import React, { useState } from 'react';
import { Copy, Check, ExternalLink, Sparkles, Key, ShieldCheck, Bot } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';

const CLIENTS = [
  { id: 'claude', label: 'Claude.ai', supportsOAuth: true },
  { id: 'gemini', label: 'Google Gemini', supportsOAuth: true },
  { id: 'chatgpt', label: 'ChatGPT', supportsOAuth: true },
  { id: 'cursor', label: 'Cursor', supportsOAuth: true },
  { id: 'windsurf', label: 'Windsurf', supportsOAuth: false },
  { id: 'claude-code', label: 'Claude Code', supportsOAuth: true },
  { id: 'n8n', label: 'n8n AI Agent', supportsOAuth: false }
];

const TEACH_AI_PROMPT = `Call get_platform_guide and get_creator_preferences on Bang AI first. Briefly explain what Bang AI can automate for me, ask me about my YouTube niche, preferred language, narrator voice, aspect ratio, and default YouTube channel, and then call save_creator_preferences so you remember how I build on every future session.`;

export default function McpConnectPanel({ originBase = 'https://bangai.netlify.app', apiKey = 'bg_live_YOUR_API_KEY_HERE' }) {
  const [authMode, setAuthMode] = useState('oauth'); // oauth | apikey
  const [client, setClient] = useState('claude');
  const [copiedKey, setCopiedKey] = useState('');

  const mcpBaseUrl = `${originBase.replace(/\/+$/, '')}/mcp`;
  const cleanKey = apiKey || 'bg_live_YOUR_API_KEY_HERE';
  const effectiveUrl = authMode === 'apikey' ? `${mcpBaseUrl}?apiKey=${cleanKey}` : mcpBaseUrl;
  const addToClaudeUrl = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('Bang AI')}&connectorUrl=${encodeURIComponent(effectiveUrl)}`;

  const copy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    audioEngine.playSfx('click');
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const getClientInstructions = () => {
    if (client === 'claude') {
      return authMode === 'oauth'
        ? {
            steps: 'Click "Add to Claude.ai" below (or open Claude Settings -> Connectors -> Add Custom Connector) and sign in to Bang AI in one click.',
            snippet: null
          }
        : {
            steps: 'Paste this configuration in claude_desktop_config.json or use URL query auth inside Claude Custom Connectors.',
            snippet: JSON.stringify({ mcpServers: { 'bang-ai': { type: 'http', url: mcpBaseUrl, headers: { Authorization: `Bearer ${cleanKey}` } } } }, null, 2)
          };
    }
    if (client === 'gemini') {
      return {
        steps: 'In Google Gemini open Connectors -> Add custom MCP server ("Connect to an MCP server") and paste the Server URL below. Gemini automatically handles OAuth 2.1 when using the base URL, or use the API Key URL.',
        snippet: null
      };
    }
    if (client === 'chatgpt') {
      return {
        steps: 'Open ChatGPT -> Settings -> Connectors -> Create custom MCP connector and paste the Bang AI Server URL below.',
        snippet: null
      };
    }
    if (client === 'cursor') {
      return {
        steps: 'Add this to .cursor/mcp.json in your project or global ~/.cursor/mcp.json (or trigger OAuth right from Cursor MCP Settings).',
        snippet: JSON.stringify(
          authMode === 'oauth'
            ? { mcpServers: { 'bang-ai': { url: mcpBaseUrl } } }
            : { mcpServers: { 'bang-ai': { url: mcpBaseUrl, headers: { Authorization: `Bearer ${cleanKey}` } } } },
          null,
          2
        )
      };
    }
    if (client === 'windsurf') {
      return {
        steps: 'Paste into ~/.codeium/windsurf/mcp_config.json with your Bang AI API key.',
        snippet: JSON.stringify({ mcpServers: { 'bang-ai': { serverUrl: mcpBaseUrl, headers: { Authorization: `Bearer ${cleanKey}` } } } }, null, 2)
      };
    }
    if (client === 'claude-code') {
      return {
        steps: 'Run this command once in your terminal to add Bang AI MCP to Claude Code:',
        snippet: authMode === 'oauth'
          ? `claude mcp add --transport http bang-ai "${mcpBaseUrl}"`
          : `claude mcp add --transport http bang-ai "${mcpBaseUrl}" --header "Authorization: Bearer ${cleanKey}"`
      };
    }
    return {
      steps: 'In n8n, add an MCP Client Tool node (HTTP Streamable) using the URL below with Header Auth (Authorization: Bearer bg_live_...).',
      snippet: JSON.stringify({ endpoint: mcpBaseUrl, authentication: 'Header Auth', headerName: 'Authorization', headerValue: `Bearer ${cleanKey}` }, null, 2)
    };
  };

  const info = getClientInstructions();

  return (
    <div style={{
      borderRadius: '16px',
      border: '1px solid var(--border-medium)',
      background: 'var(--bg-card)',
      padding: '20px',
      marginBottom: '22px'
    }}>
      {/* Header + Auth Mode Switch */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px', marginBottom: '16px' }}>
        <div>
          <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 3px', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <Bot size={17} color="#ff5a1f" />
            <span>Connect a Client to Bang AI MCP</span>
          </h3>
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
            Choose your AI assistant for 1-click OAuth connection or paste your API key config.
          </div>
        </div>

        <div style={{ display: 'inline-flex', padding: '3px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => setAuthMode('oauth')}
            style={{
              padding: '6px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
              background: authMode === 'oauth' ? '#ff4f00' : 'transparent',
              color: authMode === 'oauth' ? '#fff' : 'var(--text-secondary)',
              display: 'inline-flex', alignItems: 'center', gap: '5px'
            }}
          >
            <ShieldCheck size={13} />
            <span>OAuth (Recommended)</span>
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('apikey')}
            style={{
              padding: '6px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
              background: authMode === 'apikey' ? 'var(--bg-card)' : 'transparent',
              color: authMode === 'apikey' ? 'var(--text-primary)' : 'var(--text-secondary)',
              display: 'inline-flex', alignItems: 'center', gap: '5px'
            }}
          >
            <Key size={13} />
            <span>API Key</span>
          </button>
        </div>
      </div>

      {/* Client Pills */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {CLIENTS.map(c => {
          const active = client === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setClient(c.id);
                if (!c.supportsOAuth) setAuthMode('apikey');
              }}
              style={{
                padding: '6px 12px', borderRadius: '9px', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                background: active ? 'var(--text-primary)' : 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                color: active ? 'var(--bg-app)' : 'var(--text-secondary)'
              }}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Tailored Connection Box */}
      <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', marginBottom: '14px' }}>
        <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {info.steps}
        </p>

        {/* 1-Click Add to Claude.ai Button */}
        {client === 'claude' && authMode === 'oauth' && (
          <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-card)', border: '1px solid rgba(255,79,0,0.3)' }}>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700 }}>One-Click Setup</div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Add Bang AI to Claude.ai in one click, then approve access</div>
            </div>
            <a
              href={addToClaudeUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                padding: '8px 14px', borderRadius: '9px', background: '#ff4f00', color: '#fff',
                fontSize: '12.5px', fontWeight: 700, textDecoration: 'none',
                display: 'inline-flex', alignItems: 'center', gap: '6px'
              }}
            >
              <Sparkles size={13} />
              <span>Add to Claude.ai</span>
              <ExternalLink size={12} />
            </a>
          </div>
        )}

        {/* Server URL Field */}
        <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>
          MCP Server URL
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <code style={{
            flex: 1, padding: '9px 12px', borderRadius: '9px', background: '#0b101d', color: '#e2e8f0',
            border: '1px solid rgba(255,255,255,0.1)', fontSize: '12.5px', overflowX: 'auto', whiteSpace: 'nowrap'
          }}>
            {effectiveUrl}
          </code>
          <button
            type="button"
            onClick={() => copy(effectiveUrl, 'mcp-url')}
            style={{
              padding: '9px 12px', borderRadius: '9px', background: 'var(--bg-card)',
              border: '1px solid var(--border-medium)', color: 'var(--text-primary)',
              fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0
            }}
          >
            {copiedKey === 'mcp-url' ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
            <span>{copiedKey === 'mcp-url' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {info.snippet && (
          <div style={{ position: 'relative', marginTop: '12px', borderRadius: '10px', overflow: 'hidden', background: '#0b101d', border: '1px solid rgba(255,255,255,0.1)' }}>
            <button
              type="button"
              onClick={() => copy(info.snippet, 'mcp-json')}
              style={{
                position: 'absolute', top: '8px', right: '8px', padding: '4px 9px', borderRadius: '6px',
                background: 'rgba(255,255,255,0.1)', border: 'none', color: '#e2e8f0', fontSize: '11px', fontWeight: 600, cursor: 'pointer'
              }}
            >
              {copiedKey === 'mcp-json' ? 'Copied!' : 'Copy'}
            </button>
            <pre style={{ margin: 0, padding: '14px', color: '#e2e8f0', fontSize: '12px', lineHeight: 1.55, overflowX: 'auto' }}>
              <code>{info.snippet}</code>
            </pre>
          </div>
        )}
      </div>

      {/* Teach AI How You Build Prompt */}
      <div style={{ padding: '12px 14px', borderRadius: '11px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ flex: 1, minWidth: '220px' }}>
          <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '2px' }}>
            Teach your AI assistant how you build <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>· Optional</span>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Paste this first prompt after connecting so Bang AI saves your channel defaults across every future session.
          </div>
        </div>
        <button
          type="button"
          onClick={() => copy(TEACH_AI_PROMPT, 'teach-ai')}
          style={{
            padding: '7px 12px', borderRadius: '8px', background: 'rgba(255,79,0,0.1)',
            border: '1px solid rgba(255,79,0,0.28)', color: '#ff5a1f', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0
          }}
        >
          {copiedKey === 'teach-ai' ? <Check size={13} /> : <Copy size={13} />}
          <span>{copiedKey === 'teach-ai' ? 'Prompt Copied' : 'Copy Onboarding Prompt'}</span>
        </button>
      </div>
    </div>
  );
}
