// src/pages/DeveloperDocsPage.jsx
// Clean Commercial Bang AI Documentation Portal (/docs and /docs/<slug>)
// Sidebar-first Mintlify/Stripe architecture with ZERO stacked navbars, Ctrl+K search,
// Copy Page / Open in ChatGPT / Claude / Add to Claude.ai / Plaintext .md exports,
// n8n Workflow JSON downloads, MCP Connect panel, and crisp responsive drawers.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search, ChevronDown, ChevronRight, Copy, Check, ExternalLink, Terminal,
  Play, Sparkles, ArrowLeft, Menu, X, FileText, Bot, Layers, Sun, Moon,
  Zap, Download, Code2
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken } from '../utils/authClient';
import McpConnectPanel from '../components/Api/McpConnectPanel';
import {
  DOC_GROUPS_ORDER,
  DOC_PAGES,
  VISION_FAMILIES_GUIDE,
  buildEndpointCodeSnippet,
  exportDocPageToMarkdown,
  buildAiAgentLaunchUrls
} from '../data/apiDocsCatalog';

const METHOD_COLORS = {
  GET: { bg: 'rgba(16, 185, 129, 0.14)', border: 'rgba(16, 185, 129, 0.35)', color: '#10b981' },
  POST: { bg: 'rgba(255, 79, 0, 0.14)', border: 'rgba(255, 79, 0, 0.38)', color: '#ff5a1f' },
  DELETE: { bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.38)', color: '#ef4444' }
};

export default function DeveloperDocsPage({ user, docSlug, theme, onToggleTheme, onNavigate }) {
  const { isMobile, isTablet } = useBreakpoint();
  const isCompact = isMobile || isTablet;
  const originBase = typeof window !== 'undefined' ? window.location.origin : 'https://bangai.netlify.app';
  const apiBase = `${originBase}/api/v1`;
  const jwtToken = getAuthToken();

  const currentPage = useMemo(
    () => DOC_PAGES.find(p => p.slug === docSlug) || DOC_PAGES[0],
    [docSlug]
  );

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [copiedState, setCopiedState] = useState('');

  const [codeLang, setCodeLang] = useState('curl');
  const [tryOpen, setTryOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [tryBodyText, setTryBodyText] = useState('');
  const [confirmPaidTry, setConfirmPaidTry] = useState(false);
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResult, setTryResult] = useState(null);

  const [liveModels, setLiveModels] = useState([]);
  const [modelFamilyFilter, setModelFamilyFilter] = useState('ALL');
  const [modelResFilter, setModelResFilter] = useState('ALL');
  const [modelQueryFilter, setModelQueryFilter] = useState('');

  const [expandedGroups, setExpandedGroups] = useState(() => {
    const init = {};
    for (const g of DOC_GROUPS_ORDER) init[g] = true;
    return init;
  });

  const copyMenuRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    setTryBodyText(currentPage.sampleBody ? JSON.stringify(currentPage.sampleBody, null, 2) : '');
    setTryResult(null);
    setConfirmPaidTry(false);
    setCopyMenuOpen(false);
    setSidebarOpen(false);
    setTryOpen(false);
  }, [currentPage]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(prev => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setCopyMenuOpen(false);
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target)) {
        setCopyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const cred = apiKeyInput.trim() || jwtToken;
    if (!cred) return;
    fetch(`${apiBase}/models?type=vision&limit=120`, { headers: { Authorization: `Bearer ${cred}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.success && Array.isArray(d.visionModels)) setLiveModels(d.visionModels); })
      .catch(() => {});
  }, [apiBase, jwtToken, apiKeyInput]);

  const selectDocPage = (slug) => {
    audioEngine.playSfx('click');
    onNavigate(`docs/${slug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const groupedSidebar = useMemo(() => {
    return DOC_GROUPS_ORDER.map(groupName => ({
      groupName,
      pages: DOC_PAGES.filter(p => p.group === groupName)
    })).filter(g => g.pages.length > 0);
  }, []);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DOC_PAGES.slice(0, 8);
    return DOC_PAGES.filter(p =>
      p.title.toLowerCase().includes(q) ||
      p.endpoint.toLowerCase().includes(q) ||
      p.summary.toLowerCase().includes(q) ||
      p.group.toLowerCase().includes(q) ||
      (p.params || []).some(pr => pr.name.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  const filteredLiveModels = useMemo(() => {
    return liveModels.filter(m => {
      if (modelFamilyFilter !== 'ALL' && m.family !== modelFamilyFilter) return false;
      if (modelResFilter !== 'ALL' && !(m.supportedResolutions || []).includes(modelResFilter)) return false;
      if (modelQueryFilter.trim()) {
        const q = modelQueryFilter.toLowerCase();
        if (!m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) return false;
      }
      return true;
    }).slice(0, 36);
  }, [liveModels, modelFamilyFilter, modelResFilter, modelQueryFilter]);

  const currentIdx = DOC_PAGES.findIndex(p => p.slug === currentPage.slug);
  const prevPage = currentIdx > 0 ? DOC_PAGES[currentIdx - 1] : null;
  const nextPage = currentIdx >= 0 && currentIdx < DOC_PAGES.length - 1 ? DOC_PAGES[currentIdx + 1] : null;

  const displayKey = apiKeyInput.trim() || 'bg_live_YOUR_API_KEY_HERE';
  const snippetCode = useMemo(() => buildEndpointCodeSnippet({
    language: codeLang,
    method: currentPage.method,
    path: currentPage.endpoint,
    body: currentPage.sampleBody || null,
    apiBase,
    apiKey: displayKey
  }), [codeLang, currentPage, apiBase, displayKey]);

  const agentLinks = useMemo(() => buildAiAgentLaunchUrls(currentPage, originBase), [currentPage, originBase]);
  const markdownDocText = useMemo(() => exportDocPageToMarkdown(currentPage, originBase), [currentPage, originBase]);

  const copyText = (text, label) => {
    navigator.clipboard.writeText(text);
    setCopiedState(label);
    audioEngine.playSfx('click');
    setTimeout(() => setCopiedState(''), 1800);
  };

  const downloadFile = (filename, content, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const scrollToAnchor = (id) => {
    const el = document.getElementById(`doc-sec-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const outlineItems = useMemo(() => {
    if (Array.isArray(currentPage.sections) && currentPage.sections.length > 0) {
      return currentPage.sections;
    }
    const items = [
      { id: 'overview', label: 'Overview' },
      { id: 'endpoint', label: 'Endpoint' }
    ];
    if (currentPage.params?.length) items.push({ id: 'params', label: 'Parameters' });
    if (currentPage.guideBlocks?.length) items.push({ id: currentPage.guideBlocks[0].id, label: 'Guide' });
    items.push({ id: 'examples', label: 'Code Examples' });
    if (currentPage.responseExample) items.push({ id: 'response', label: 'Response Example' });
    return items;
  }, [currentPage]);

  const isPaidWrite = currentPage.method === 'POST' && !['/credits/estimate', '/webhooks/test', '/mcp', '/user-preferences'].includes(currentPage.endpoint);

  const handleRunTry = async () => {
    const cleanPath = currentPage.endpoint.replace(/\?.*$/, '');
    const isPublicEndpoint = ['/health', '/llms.txt', '/llms-full.txt', '/openapi.json', '/docs.md'].includes(cleanPath);
    const cred = apiKeyInput.trim() || jwtToken || '';
    if (!isPublicEndpoint && !cred) {
      setTryResult({ ok: false, status: 401, data: { error: 'Paste your bg_live_ key or sign in to Bang AI first.' } });
      return;
    }
    if (isPaidWrite && !confirmPaidTry) {
      setTryResult({ ok: false, status: 0, data: { message: 'Tick the confirmation box above before running a live paid request.' } });
      return;
    }

    setTryLoading(true);
    setTryResult(null);
    const t0 = Date.now();
    try {
      const targetUrl = ['/llms.txt', '/llms-full.txt', '/openapi.json'].includes(currentPage.endpoint)
        ? `${originBase}${currentPage.endpoint}`
        : `${apiBase}${currentPage.endpoint.replace(':jobId', 'test_job_id')}`;
      const res = await fetch(targetUrl, {
        method: currentPage.method,
        headers: {
          ...(cred ? { Authorization: `Bearer ${cred}` } : {}),
          ...(currentPage.method !== 'GET' ? { 'Content-Type': 'application/json' } : {})
        },
        ...(currentPage.method === 'POST' && tryBodyText.trim() ? { body: tryBodyText } : {})
      });
      const rawText = await res.text();
      let parsed = rawText;
      try { parsed = JSON.parse(rawText); } catch {}
      setTryResult({
        ok: res.ok,
        status: res.status,
        latencyMs: Date.now() - t0,
        rateRemaining: res.headers.get('x-ratelimit-remaining'),
        data: parsed
      });
    } catch (err) {
      setTryResult({ ok: false, status: 0, latencyMs: Date.now() - t0, data: { error: err.message } });
    } finally {
      setTryLoading(false);
    }
  };

  const methodStyle = METHOD_COLORS[currentPage.method] || METHOD_COLORS.GET;

  const renderSidebarBody = () => (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Clean Brand + Utility Top inside Sidebar (zero extra outer header!) */}
      <div style={{ padding: '18px 16px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div
            onClick={() => onNavigate(user ? 'dashboard' : '')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
          >
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#ff4f00', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Zap size={15} color="#fff" fill="#fff" />
            </div>
            <span className="font-display" style={{ fontWeight: 800, fontSize: '16px', letterSpacing: '-0.02em' }}>Bang AI</span>
            <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 6px', borderRadius: '6px', background: 'rgba(255,79,0,0.12)', color: '#ff5a1f' }}>DOCS</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title="Switch theme"
                style={{ padding: '6px', borderRadius: '7px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                {theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
              </button>
            )}
            {isCompact && (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                style={{ padding: '6px', borderRadius: '7px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Instant Search Trigger */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '8px 10px', borderRadius: '9px', background: 'var(--bg-input)',
            border: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '12.5px', cursor: 'pointer', marginBottom: '10px'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <Search size={13} />
            <span>Search documentation...</span>
          </span>
          <kbd style={{ fontSize: '10px', padding: '1px 5px', borderRadius: '4px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>Ctrl+K</kbd>
        </button>

        {/* Compact Studio & API Hub Shortcuts inside Sidebar */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
          <button
            type="button"
            onClick={() => onNavigate(user ? 'dashboard' : '')}
            style={{ padding: '6px 8px', borderRadius: '7px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
          >
            <ArrowLeft size={12} />
            <span>{user ? 'Studio' : 'Home'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('api')}
            style={{ padding: '6px 8px', borderRadius: '7px', background: 'rgba(255,79,0,0.1)', border: '1px solid rgba(255,79,0,0.25)', color: '#ff5a1f', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
          >
            <Code2 size={12} />
            <span>API Hub</span>
          </button>
        </div>
      </div>

      {/* Organized Collapsible Groups */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 12px' }}>
        {groupedSidebar.map(({ groupName, pages }) => {
          const isOpen = expandedGroups[groupName] !== false;
          return (
            <div key={groupName} style={{ marginBottom: '16px' }}>
              <button
                type="button"
                onClick={() => setExpandedGroups(prev => ({ ...prev, [groupName]: !isOpen }))}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '4px 8px', background: 'transparent', border: 'none',
                  color: 'var(--text-muted)', fontSize: '11px', fontWeight: 800,
                  textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer'
                }}
              >
                <span>{groupName}</span>
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>

              {isOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}>
                  {pages.map(p => {
                    const active = p.slug === currentPage.slug;
                    return (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => selectDocPage(p.slug)}
                        style={{
                          width: '100%', textAlign: 'left', padding: '7px 10px', borderRadius: '8px',
                          border: 'none', cursor: 'pointer',
                          background: active ? 'rgba(255, 79, 0, 0.12)' : 'transparent',
                          color: active ? '#ff5a1f' : 'var(--text-secondary)',
                          fontWeight: active ? 700 : 500, fontSize: '13px',
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px'
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom AI-Readable Links */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px' }}>
        <a href={`${originBase}/llms-full.txt`} target="_blank" rel="noreferrer" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontWeight: 600 }}>llms-full.txt</a>
        <a href={`${originBase}/openapi.json`} target="_blank" rel="noreferrer" style={{ color: 'var(--text-muted)', textDecoration: 'none', fontWeight: 600 }}>OpenAPI 3.1</a>
        <button type="button" onClick={() => selectDocPage('mcp-overview')} style={{ background: 'none', border: 'none', color: '#ff5a1f', fontWeight: 700, cursor: 'pointer', padding: 0 }}>MCP ↗</button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-app)', color: 'var(--text-primary)' }}>
      {/* Mobile / Tablet Compact Top Bar ONLY (Desktop has ZERO stacked navbars!) */}
      {isCompact && (
        <div style={{
          position: 'sticky', top: 0, zIndex: 90,
          background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)',
          padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open documentation navigation"
              style={{ padding: '7px', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', cursor: 'pointer' }}
            >
              <Menu size={16} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <div style={{ width: '24px', height: '24px', borderRadius: '7px', background: '#ff4f00', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Zap size={13} color="#fff" fill="#fff" />
              </div>
              <span className="font-display" style={{ fontWeight: 800, fontSize: '15px' }}>Bang AI Docs</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              style={{ padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
            >
              <Search size={14} />
              <span>Search</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Drawer Scrim */}
      {isCompact && sidebarOpen && (
        <>
          <div onClick={() => setSidebarOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 140, background: 'var(--scrim)' }} />
          <aside style={{ position: 'fixed', top: 0, bottom: 0, left: 0, width: '290px', maxWidth: '85vw', zIndex: 150, background: 'var(--bg-surface)', borderRight: '1px solid var(--border-medium)', boxShadow: 'var(--shadow-xl)' }}>
            {renderSidebarBody()}
          </aside>
        </>
      )}

      {/* Clean Full-Viewport 3-Column Layout */}
      <div style={{
        maxWidth: '1440px',
        margin: '0 auto',
        display: 'grid',
        gridTemplateColumns: isCompact ? '1fr' : '276px minmax(0, 1fr) 216px',
        alignItems: 'start'
      }}>
        {/* Desktop Permanent Left Sidebar */}
        {!isCompact && (
          <aside style={{
            position: 'sticky',
            top: 0,
            height: '100vh',
            background: 'var(--bg-surface)',
            borderRight: '1px solid var(--border-subtle)'
          }}>
            {renderSidebarBody()}
          </aside>
        )}

        {/* Center Editorial Column */}
        <main style={{ minWidth: 0, padding: isMobile ? '22px 16px 64px' : '38px 42px 88px', maxWidth: '880px', width: '100%', boxSizing: 'border-box' }}>
          {/* Breadcrumb + Top-Right "Copy Page v" AI Assistant Dropdown */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#ff5a1f' }}>
              {currentPage.group}
            </div>

            <div ref={copyMenuRef} style={{ position: 'relative', display: 'inline-flex' }}>
              <button
                type="button"
                onClick={() => copyText(markdownDocText, 'copy-page')}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  padding: '7px 12px', borderRadius: '9px 0 0 9px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-medium)',
                  borderRight: 'none', color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600, cursor: 'pointer'
                }}
              >
                {copiedState === 'copy-page' ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                <span>{copiedState === 'copy-page' ? 'Copied' : 'Copy Page'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCopyMenuOpen(o => !o)}
                aria-label="Open page AI actions"
                style={{
                  padding: '7px 9px', borderRadius: '0 9px 9px 0',
                  background: 'var(--bg-card)', border: '1px solid var(--border-medium)',
                  color: 'var(--text-secondary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center'
                }}
              >
                <ChevronDown size={13} />
              </button>

              {copyMenuOpen && (
                <div style={{
                  position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: '290px', zIndex: 120,
                  background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)',
                  borderRadius: '13px', padding: '6px', boxShadow: 'var(--shadow-xl)'
                }}>
                  <button
                    type="button"
                    onClick={() => { copyText(markdownDocText, 'copy-page'); setCopyMenuOpen(false); }}
                    style={{ width: '100%', textAlign: 'left', padding: '9px 10px', borderRadius: '8px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', gap: '10px', alignItems: 'flex-start' }}
                  >
                    <Copy size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700 }}>Copy Page</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Copy Markdown for any AI assistant</div>
                    </div>
                  </button>

                  <a
                    href={`${originBase}/docs/${currentPage.slug}.md`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setCopyMenuOpen(false)}
                    style={{ width: '100%', textDecoration: 'none', padding: '9px 10px', borderRadius: '8px', color: 'var(--text-primary)', display: 'flex', gap: '10px', alignItems: 'flex-start', boxSizing: 'border-box' }}
                  >
                    <FileText size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>View Plaintext (.md) <ExternalLink size={11} /></div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Open `/docs/{currentPage.slug}.md` directly</div>
                    </div>
                  </a>

                  <a
                    href={agentLinks.chatGptUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setCopyMenuOpen(false)}
                    style={{ width: '100%', textDecoration: 'none', padding: '9px 10px', borderRadius: '8px', color: 'var(--text-primary)', display: 'flex', gap: '10px', alignItems: 'flex-start', boxSizing: 'border-box' }}
                  >
                    <Sparkles size={14} color="#10b981" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Open in ChatGPT <ExternalLink size={11} /></div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Summarizes Bang AI & helps you build</div>
                    </div>
                  </a>

                  <a
                    href={agentLinks.claudeUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setCopyMenuOpen(false)}
                    style={{ width: '100%', textDecoration: 'none', padding: '9px 10px', borderRadius: '8px', color: 'var(--text-primary)', display: 'flex', gap: '10px', alignItems: 'flex-start', boxSizing: 'border-box' }}
                  >
                    <Bot size={14} color="#ff5a1f" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Open in Claude <ExternalLink size={11} /></div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Reads `.md` docs & guides your integration</div>
                    </div>
                  </a>

                  <a
                    href={agentLinks.addToClaudeConnectorUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setCopyMenuOpen(false)}
                    style={{ width: '100%', textDecoration: 'none', padding: '9px 10px', borderRadius: '8px', background: 'rgba(255,79,0,0.08)', color: '#ff5a1f', display: 'flex', gap: '10px', alignItems: 'flex-start', boxSizing: 'border-box', marginTop: '2px' }}
                  >
                    <Layers size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Add Bang AI to Claude.ai (MCP) <ExternalLink size={11} /></div>
                      <div style={{ fontSize: '11px', opacity: 0.85 }}>1-click OAuth connection</div>
                    </div>
                  </a>

                  <button
                    type="button"
                    onClick={() => { copyText(agentLinks.cursorPrompt, 'cursor-prompt'); setCopyMenuOpen(false); }}
                    style={{ width: '100%', textAlign: 'left', padding: '9px 10px', borderRadius: '8px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', gap: '10px', alignItems: 'flex-start' }}
                  >
                    <Terminal size={14} color="#818cf8" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700 }}>Copy Cursor / Agent Prompt</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Pre-configured for n8n & code agents</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Page Header */}
          <section id="doc-sec-overview" style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <h1 className="font-display" style={{ fontSize: 'clamp(26px, 3.6vw, 34px)', fontWeight: 800, margin: 0, letterSpacing: '-0.025em' }}>
                {currentPage.title}
              </h1>
              {currentPage.badge && (
                <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '99px', background: 'rgba(255,79,0,0.12)', border: '1px solid rgba(255,79,0,0.28)', color: '#ff5a1f' }}>
                  {currentPage.badge}
                </span>
              )}
            </div>
            <p style={{ fontSize: '15.5px', lineHeight: 1.7, color: 'var(--text-secondary)', margin: '0 0 16px' }}>
              {currentPage.summary}
            </p>
            {currentPage.callout && (
              <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderLeft: '3px solid #ff4f00', fontSize: '13.8px', lineHeight: 1.65 }}>
                {currentPage.callout}
              </div>
            )}
          </section>

          {/* 1-Click MCP Connect Panel inside MCP Overview */}
          {currentPage.slug === 'mcp-overview' && (
            <section id="doc-sec-clients">
              <McpConnectPanel originBase={originBase} apiKey={displayKey} />
            </section>
          )}

          {/* Clean Endpoint Spec Strip */}
          {currentPage.endpoint && (
            <section id="doc-sec-endpoint" style={{ padding: '14px 16px', borderRadius: '13px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', minWidth: 0 }}>
                <span style={{ fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', background: methodStyle.bg, border: `1px solid ${methodStyle.border}`, color: methodStyle.color }}>
                  {currentPage.method}
                </span>
                <code style={{ fontSize: '13px', fontWeight: 700, wordBreak: 'break-all' }}>
                  {['/llms.txt', '/mcp', '/mcp?discover=1'].includes(currentPage.endpoint)
                    ? `${originBase}${currentPage.endpoint}`
                    : `${apiBase}${currentPage.endpoint}`}
                </code>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 600, padding: '3px 8px', borderRadius: '99px', background: 'var(--bg-input)', color: 'var(--text-secondary)' }}>
                  {currentPage.tier}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(`${apiBase}${currentPage.endpoint}`, 'copy-ep')}
                  style={{ padding: '4px 9px', borderRadius: '7px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  {copiedState === 'copy-ep' ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                  <span>Copy</span>
                </button>
              </div>
            </section>
          )}

          {/* Parameters Table */}
          {Array.isArray(currentPage.params) && currentPage.params.length > 0 && (
            <section id="doc-sec-params" style={{ marginBottom: '26px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 10px' }}>Parameters</h2>
              <div style={{ borderRadius: '13px', border: '1px solid var(--border-subtle)', overflowX: 'auto', background: 'var(--bg-card)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-input)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11.5px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 14px' }}>Name</th>
                      <th style={{ padding: '10px 14px' }}>Type</th>
                      <th style={{ padding: '10px 14px' }}>Required</th>
                      <th style={{ padding: '10px 14px' }}>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentPage.params.map(p => (
                      <tr key={p.name} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontWeight: 700, color: '#ff5a1f' }}>{p.name}</td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{p.type}</td>
                        <td style={{ padding: '10px 14px' }}>
                          {p.required ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#f59e0b' }}>Required</span> : <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Optional</span>}
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{p.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Guide Sections & n8n JSON Download Blocks */}
          {Array.isArray(currentPage.guideBlocks) && currentPage.guideBlocks.map(block => (
            <section key={block.id} id={`doc-sec-${block.id}`} style={{ marginBottom: '26px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 10px' }}>{block.title}</h2>
              {Array.isArray(block.paragraphs) && block.paragraphs.map((para, i) => (
                <p key={i} style={{ fontSize: '14.5px', lineHeight: 1.7, color: 'var(--text-secondary)', margin: '0 0 10px' }}>{para}</p>
              ))}
              {block.table && (
                <div style={{ borderRadius: '13px', border: '1px solid var(--border-subtle)', overflowX: 'auto', background: 'var(--bg-card)', marginTop: '10px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-input)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                        {block.table.headers.map(h => <th key={h} style={{ padding: '10px 14px' }}>{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {block.table.rows.map((row, idx) => (
                        <tr key={idx} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                          {row.map((cell, ci) => (
                            <td key={ci} style={{ padding: '10px 14px', color: ci === 0 ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: ci === 0 ? 700 : 400, lineHeight: 1.55 }}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {block.codeSnippet && (
                <div style={{ marginTop: '12px', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', background: '#0b101d' }}>
                  <div style={{ padding: '7px 12px', background: 'rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => copyText(block.codeSnippet, `blk-${block.id}`)}
                      style={{ padding: '4px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.08)', border: 'none', color: '#e2e8f0', fontSize: '11.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      {copiedState === `blk-${block.id}` ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                      <span>{copiedState === `blk-${block.id}` ? 'Copied!' : 'Copy JSON / Code'}</span>
                    </button>
                    {currentPage.slug === 'n8n-integration' && (
                      <button
                        type="button"
                        onClick={() => downloadFile(`bangai-${block.id}.json`, block.codeSnippet)}
                        style={{ padding: '4px 10px', borderRadius: '6px', background: '#ff4f00', border: 'none', color: '#fff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <Download size={12} />
                        <span>Download .json</span>
                      </button>
                    )}
                  </div>
                  <pre style={{ margin: 0, padding: '14px 16px', color: '#e2e8f0', fontSize: '12px', lineHeight: 1.6, overflowX: 'auto' }}>
                    <code>{block.codeSnippet}</code>
                  </pre>
                </div>
              )}
            </section>
          ))}

          {/* Live Vision Catalog Filter on Models Page */}
          {currentPage.slug === 'models-vision' && (
            <section style={{ marginBottom: '26px', padding: '18px', borderRadius: '14px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
              <h3 className="font-display" style={{ fontSize: '16.5px', fontWeight: 800, margin: '0 0 6px' }}>Browse Live Bang AI Vision Models</h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                {liveModels.length > 0 ? `Showing live models with exact verified resolution pricing.` : 'Sign in or test an API request below to load your full live catalog.'}
              </p>
              {liveModels.length > 0 && (
                <>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <input value={modelQueryFilter} onChange={e => setModelQueryFilter(e.target.value)} placeholder="Search models e.g. nano-banana or gpt-image..." style={{ flex: 1, minWidth: '180px', padding: '8px 11px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }} />
                    <select value={modelFamilyFilter} onChange={e => setModelFamilyFilter(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}>
                      <option value="ALL">All Families</option>
                      {VISION_FAMILIES_GUIDE.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}
                    </select>
                    <select value={modelResFilter} onChange={e => setModelResFilter(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}>
                      <option value="ALL">Any Resolution</option>
                      <option value="1K">1K</option>
                      <option value="2K">2K</option>
                      <option value="4K">4K</option>
                    </select>
                  </div>
                  <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '8px' }}>
                    {filteredLiveModels.map(m => (
                      <div key={m.id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                          <code style={{ fontSize: '11px', color: '#ff5a1f', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.id}</code>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{(m.supportedResolutions || []).join(' / ')} · {m.credits} Cr+</div>
                        </div>
                        <button type="button" onClick={() => copyText(m.id, m.id)} style={{ padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer', flexShrink: 0 }}>
                          {copiedState === m.id ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Code Examples (with n8n HTTP Request Node Tab!) */}
          <section id="doc-sec-examples" style={{ marginBottom: '26px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: 0 }}>Code & n8n Examples</h2>
              <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-input)', padding: '3px', borderRadius: '8px', flexWrap: 'wrap' }}>
                {[
                  { id: 'curl', label: 'cURL' },
                  { id: 'nodejs', label: 'Node.js' },
                  { id: 'python', label: 'Python' },
                  { id: 'n8n', label: 'n8n Node' },
                  { id: 'go', label: 'Go' },
                  { id: 'php', label: 'PHP' }
                ].map(l => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setCodeLang(l.id)}
                    style={{
                      padding: '4px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '11.5px', fontWeight: 700,
                      background: codeLang === l.id ? 'var(--bg-card)' : 'transparent',
                      color: codeLang === l.id ? '#ff5a1f' : 'var(--text-muted)'
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ position: 'relative', borderRadius: '13px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', background: '#0b101d' }}>
              <button
                type="button"
                onClick={() => copyText(snippetCode, 'code-block')}
                style={{ position: 'absolute', top: '10px', right: '10px', padding: '5px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)', border: 'none', color: '#e2e8f0', fontSize: '11.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {copiedState === 'code-block' ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                <span>{copiedState === 'code-block' ? 'Copied' : 'Copy'}</span>
              </button>
              <pre style={{ margin: 0, padding: '16px', color: '#e2e8f0', fontSize: '12.5px', lineHeight: 1.62, overflowX: 'auto' }}>
                <code>{snippetCode}</code>
              </pre>
            </div>
          </section>

          {/* Example JSON Response */}
          {currentPage.responseExample && (
            <section id="doc-sec-response" style={{ marginBottom: '26px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 10px' }}>Example Response (200 OK)</h2>
              <pre style={{ margin: 0, padding: '16px', borderRadius: '13px', background: '#0b101d', color: '#a7f3d0', border: '1px solid rgba(16,185,129,0.2)', fontSize: '12.2px', lineHeight: 1.58, overflowX: 'auto' }}>
                <code>{JSON.stringify(currentPage.responseExample, null, 2)}</code>
              </pre>
            </section>
          )}

          {/* Clean Expandable Try It Live Runner */}
          <section id="doc-sec-try" style={{ marginBottom: '30px', borderRadius: '13px', border: '1px solid var(--border-medium)', background: 'var(--bg-card)', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setTryOpen(o => !o)}
              style={{ width: '100%', padding: '14px 18px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '14.5px', fontWeight: 800 }}>
                <Play size={15} color="#ff5a1f" />
                <span>Test This Endpoint Live</span>
              </span>
              {tryOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>

            {tryOpen && (
              <div style={{ padding: '0 18px 18px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  <input type="password" value={apiKeyInput} onChange={e => setApiKeyInput(e.target.value)} placeholder={jwtToken ? 'Using active account (or paste bg_live_ key)' : 'Paste bg_live_ key or sign in'} style={{ flex: 1, minWidth: '210px', padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }} />
                  <button type="button" disabled={tryLoading} onClick={handleRunTry} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Play size={12} fill="#fff" />
                    <span>{tryLoading ? 'Sending...' : `Send ${currentPage.method}`}</span>
                  </button>
                </div>

                {currentPage.method === 'POST' && (
                  <textarea value={tryBodyText} onChange={e => setTryBodyText(e.target.value)} rows={6} style={{ width: '100%', padding: '10px 12px', borderRadius: '9px', background: '#0b101d', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.1)', fontFamily: 'monospace', fontSize: '12px', marginBottom: '10px', boxSizing: 'border-box' }} />
                )}

                {isPaidWrite && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '10px' }}>
                    <input type="checkbox" checked={confirmPaidTry} onChange={e => setConfirmPaidTry(e.target.checked)} />
                    <span>Confirm live credit execution (auto-refunds cleanly on failure).</span>
                  </label>
                )}

                {tryResult && (
                  <pre style={{ margin: 0, padding: '12px', borderRadius: '9px', background: '#0b101d', color: '#e2e8f0', border: `1px solid ${tryResult.ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`, fontSize: '11.8px', maxHeight: '260px', overflow: 'auto' }}>
                    {typeof tryResult.data === 'string' ? tryResult.data : JSON.stringify(tryResult.data, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </section>

          {/* Bottom Prev / Next Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '20px' }}>
            {prevPage ? (
              <button type="button" onClick={() => selectDocPage(prevPage.slug)} style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', textAlign: 'left', cursor: 'pointer' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '3px' }}>← Previous</div>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{prevPage.title}</div>
              </button>
            ) : <div />}
            {nextPage && (
              <button type="button" onClick={() => selectDocPage(nextPage.slug)} style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', textAlign: 'right', cursor: 'pointer' }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '3px' }}>Next →</div>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#ff5a1f' }}>{nextPage.title}</div>
              </button>
            )}
          </div>
        </main>

        {/* Right Sticky "On this page" Outline */}
        {!isCompact && (
          <aside style={{ position: 'sticky', top: '34px', paddingRight: '20px', paddingLeft: '14px', borderLeft: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
              On this page
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {outlineItems.map(item => (
                <button key={item.id} type="button" onClick={() => scrollToAnchor(item.id)} style={{ textAlign: 'left', padding: 0, background: 'transparent', border: 'none', color: 'var(--text-secondary)', fontSize: '12.5px', cursor: 'pointer', lineHeight: 1.4 }}>
                  {item.label}
                </button>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* Ctrl+K Search Palette */}
      {searchOpen && (
        <div onClick={() => setSearchOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'var(--scrim)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '10vh' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '92%', maxWidth: '600px', borderRadius: '16px', background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', boxShadow: 'var(--shadow-xl)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
              <Search size={16} color="#ff5a1f" />
              <input ref={searchInputRef} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search docs, n8n workflows, endpoints, MCP..." style={{ flex: 1, border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '14px', outline: 'none' }} />
              <button type="button" onClick={() => setSearchOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '8px' }}>
              {searchMatches.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>No matching docs pages found.</div>
              ) : searchMatches.map(m => (
                <button key={m.slug} type="button" onClick={() => { selectDocPage(m.slug); setSearchOpen(false); setSearchQuery(''); }} style={{ width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: '10px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{m.title}</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.group} · {m.summary}</div>
                  </div>
                  <code style={{ fontSize: '11px', color: '#ff5a1f', flexShrink: 0 }}>{m.method} {m.endpoint}</code>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
