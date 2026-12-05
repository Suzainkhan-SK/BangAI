// src/pages/DeveloperDocsPage.jsx
// Standalone Bang AI Documentation Portal (#/docs and #/docs/:docSlug)
// Clean 3-column editorial developer experience with category tabs, Ctrl+K search,
// Copy Page / Open in ChatGPT / Claude / Cursor / MCP / LLMs.txt / OpenAPI exports,
// 5-language SDK examples, live catalog explorer, and inline Try-It runner.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BookOpen, Search, ChevronDown, ChevronRight, Copy, Check, ExternalLink,
  Terminal, Play, Sparkles, ArrowRight, ArrowLeft, Menu, X, FileText,
  FileCode2, Bot, Layers, Sun, Moon, ShieldCheck, Key, Braces, AlertCircle
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { useBreakpoint } from '../hooks/useMediaQuery';
import { getAuthToken } from '../utils/authClient';
import {
  DOC_CATEGORIES,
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

  const [activeCategory, setActiveCategory] = useState(currentPage.category);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [copiedState, setCopiedState] = useState('');
  const [markdownModalOpen, setMarkdownModalOpen] = useState(false);

  const [codeLang, setCodeLang] = useState('curl');
  const [mcpClientTab, setMcpClientTab] = useState('claude');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [tryBodyText, setTryBodyText] = useState('');
  const [confirmPaidTry, setConfirmPaidTry] = useState(false);
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResult, setTryResult] = useState(null);

  // Live catalog data (vision models & templates fetched dynamically when possible)
  const [liveModels, setLiveModels] = useState([]);
  const [liveTemplates, setLiveTemplates] = useState([]);
  const [modelFamilyFilter, setModelFamilyFilter] = useState('ALL');
  const [modelResFilter, setModelResFilter] = useState('ALL');
  const [modelQueryFilter, setModelQueryFilter] = useState('');

  const [expandedGroups, setExpandedGroups] = useState(() => {
    const init = {};
    for (const p of DOC_PAGES) init[p.group] = true;
    return init;
  });

  const copyMenuRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    setActiveCategory(currentPage.category);
    setTryBodyText(currentPage.sampleBody ? JSON.stringify(currentPage.sampleBody, null, 2) : '');
    setTryResult(null);
    setConfirmPaidTry(false);
    setCopyMenuOpen(false);
    setSidebarOpen(false);
  }, [currentPage]);

  // Global Ctrl+K / Cmd+K shortcut for Docs Search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(prev => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setCopyMenuOpen(false);
        setMarkdownModalOpen(false);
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

  // Load live white-label vision models & templates when user session or key is present
  useEffect(() => {
    const cred = apiKeyInput.trim() || jwtToken;
    if (!cred) return;
    fetch(`${apiBase}/models?type=vision&limit=120`, { headers: { Authorization: `Bearer ${cred}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.success && Array.isArray(d.visionModels)) setLiveModels(d.visionModels); })
      .catch(() => {});
    fetch(`${apiBase}/templates`, { headers: { Authorization: `Bearer ${cred}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.success && Array.isArray(d.templates)) setLiveTemplates(d.templates); })
      .catch(() => {});
  }, [apiBase, jwtToken, apiKeyInput]);

  const selectDocPage = (slug) => {
    audioEngine.playSfx('click');
    onNavigate(`docs/${slug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const categoryPages = useMemo(
    () => DOC_PAGES.filter(p => p.category === activeCategory),
    [activeCategory]
  );

  const groupedSidebar = useMemo(() => {
    const list = searchQuery.trim() ? DOC_PAGES : categoryPages;
    const groups = new Map();
    for (const p of list) {
      if (!groups.has(p.group)) groups.set(p.group, []);
      groups.get(p.group).push(p);
    }
    return Array.from(groups.entries());
  }, [categoryPages, searchQuery]);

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

  const scrollToAnchor = (id) => {
    const el = document.getElementById(`doc-sec-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const outlineItems = useMemo(() => {
    if (Array.isArray(currentPage.sections) && currentPage.sections.length > 0) {
      return currentPage.sections;
    }
    const items = [
      { id: 'overview', label: '1. Overview' },
      { id: 'endpoint', label: '2. Endpoint & Auth' }
    ];
    if (currentPage.params?.length) items.push({ id: 'params', label: '3. Request Parameters' });
    if (currentPage.guideBlocks?.length) items.push({ id: 'guides', label: 'Reference Details' });
    items.push({ id: 'examples', label: 'Code Examples' });
    items.push({ id: 'response', label: 'Example Response' });
    items.push({ id: 'try', label: 'Try It Live' });
    return items;
  }, [currentPage]);

  const mcpSnippetByClient = useMemo(() => {
    const mcpUrl = `${originBase}/mcp`;
    if (mcpClientTab === 'cursor') {
      return `// Place inside .cursor/mcp.json\n${JSON.stringify({
        mcpServers: {
          'bang-ai': {
            url: mcpUrl,
            headers: { Authorization: `Bearer ${displayKey}` }
          }
        }
      }, null, 2)}`;
    }
    if (mcpClientTab === 'windsurf') {
      return `// Place inside ~/.codeium/windsurf/mcp_config.json\n${JSON.stringify({
        mcpServers: {
          'bang-ai': {
            serverUrl: mcpUrl,
            headers: { Authorization: `Bearer ${displayKey}` }
          }
        }
      }, null, 2)}`;
    }
    if (mcpClientTab === 'claude-code') {
      return `# Add Bang AI MCP to Claude Code CLI in 1 command:\nclaude mcp add --transport http bang-ai "${mcpUrl}" \\\n  --header "Authorization: Bearer ${displayKey}"`;
    }
    return `// Place inside claude_desktop_config.json\n${JSON.stringify({
      mcpServers: {
        'bang-ai': {
          type: 'http',
          url: mcpUrl,
          headers: { Authorization: `Bearer ${displayKey}` }
        }
      }
    }, null, 2)}`;
  }, [mcpClientTab, originBase, displayKey]);

  const isPaidWrite = currentPage.method === 'POST' && !['/credits/estimate', '/webhooks/test', '/mcp'].includes(currentPage.endpoint);

  const handleRunTry = async () => {
    const cleanPath = currentPage.endpoint.replace(/\?.*$/, '');
    const isPublicEndpoint = ['/health', '/llms.txt', '/openapi.json', '/docs.md'].includes(cleanPath);
    const cred = apiKeyInput.trim() || jwtToken || '';
    if (!isPublicEndpoint && !cred) {
      setTryResult({ ok: false, status: 401, data: { error: 'Paste a bg_live_ key or sign in to Bang AI first.' } });
      return;
    }
    if (isPaidWrite && !confirmPaidTry) {
      setTryResult({ ok: false, status: 0, data: { message: 'Check "Confirm live credit execution" first before dispatching a paid request.' } });
      return;
    }

    setTryLoading(true);
    setTryResult(null);
    const t0 = Date.now();
    try {
      const targetUrl = currentPage.endpoint === '/llms.txt' || currentPage.endpoint === '/openapi.json'
        ? `${originBase}${currentPage.endpoint}`
        : `${apiBase}${currentPage.endpoint.replace(':jobId', 'test_job_id')}`;
      const fetchOpts = {
        method: currentPage.method,
        headers: {
          ...(cred ? { Authorization: `Bearer ${cred}` } : {}),
          ...(currentPage.method !== 'GET' ? { 'Content-Type': 'application/json' } : {})
        },
        ...(currentPage.method === 'POST' && tryBodyText.trim() ? { body: tryBodyText } : {})
      };
      const res = await fetch(targetUrl, fetchOpts);
      const rawText = await res.text();
      let parsed = rawText;
      try { parsed = JSON.parse(rawText); } catch {}
      setTryResult({
        ok: res.ok,
        status: res.status,
        latencyMs: Date.now() - t0,
        rateRemaining: res.headers.get('x-ratelimit-remaining'),
        requestId: res.headers.get('x-request-id'),
        data: parsed
      });
    } catch (err) {
      setTryResult({ ok: false, status: 0, latencyMs: Date.now() - t0, data: { error: err.message } });
    } finally {
      setTryLoading(false);
    }
  };

  const methodStyle = METHOD_COLORS[currentPage.method] || METHOD_COLORS.GET;

  return (
    <div style={{ minHeight: 'calc(100vh - var(--nav-h, 58px))', background: 'var(--bg-app)', color: 'var(--text-primary)' }}>
      {/* ── DEDICATED DOCS HEADER BAR (Categories + Search Ctrl+K + Actions) ─ */}
      <div style={{
        position: 'sticky',
        top: 'var(--nav-h, 58px)',
        zIndex: 90,
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-subtle)',
        backdropFilter: 'blur(12px)'
      }}>
        <div style={{
          maxWidth: '1440px',
          margin: '0 auto',
          padding: isMobile ? '10px 14px' : '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: isMobile ? 'wrap' : 'nowrap',
          minHeight: '52px'
        }}>
          {/* Left: Mobile Drawer Toggle + Docs Title + Category Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, overflowX: 'auto' }}>
            {isCompact && (
              <button
                type="button"
                onClick={() => setSidebarOpen(s => !s)}
                aria-label="Toggle Docs Menu"
                style={{
                  padding: '6px 8px', borderRadius: '8px', background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', cursor: 'pointer', flexShrink: 0
                }}
              >
                {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('api')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px',
                borderRadius: '8px', background: 'rgba(255,79,0,0.08)', border: '1px solid rgba(255,79,0,0.22)',
                color: '#ff5a1f', fontSize: '12px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0
              }}
            >
              <ArrowLeft size={13} />
              <span>API Console</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', overflowX: 'auto', paddingBottom: '2px' }}>
              {DOC_CATEGORIES.map(cat => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      setActiveCategory(cat.id);
                      const first = DOC_PAGES.find(p => p.category === cat.id);
                      if (first) selectDocPage(first.slug);
                    }}
                    style={{
                      padding: '13px 12px',
                      border: 'none',
                      borderBottom: active ? '2px solid #ff4f00' : '2px solid transparent',
                      background: 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                      fontSize: '12.5px',
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'color 0.15s ease'
                    }}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Ctrl+K Search + LLMs.txt + Theme Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px',
                padding: '6px 10px', borderRadius: '9px', background: 'var(--bg-input)',
                border: '1px solid var(--border-medium)', color: 'var(--text-muted)',
                fontSize: '12px', cursor: 'pointer', minWidth: isMobile ? '130px' : '210px'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Search size={13} />
                <span>Search docs...</span>
              </span>
              {!isMobile && (
                <kbd style={{
                  fontSize: '10.5px', padding: '1px 6px', borderRadius: '5px',
                  background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)'
                }}>
                  Ctrl+K
                </kbd>
              )}
            </button>

            <a
              href={`${originBase}/llms.txt`}
              target="_blank"
              rel="noreferrer"
              style={{
                display: isMobile ? 'none' : 'inline-flex', alignItems: 'center', gap: '5px',
                padding: '6px 10px', borderRadius: '8px', background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)',
                fontSize: '12px', fontWeight: 600, textDecoration: 'none'
              }}
            >
              <Bot size={13} color="#ff5a1f" />
              <span>llms.txt</span>
            </a>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title="Toggle Light / Dark Docs Theme"
                style={{
                  padding: '6px 8px', borderRadius: '8px', background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer'
                }}
              >
                {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── 3-COLUMN DOCS SHELL ────────────────────────────────────────────── */}
      <div style={{
        maxWidth: '1440px',
        margin: '0 auto',
        display: 'grid',
        gridTemplateColumns: isCompact ? '1fr' : '268px minmax(0, 1fr) 220px',
        gap: isCompact ? '0' : '28px',
        padding: isMobile ? '18px 14px 72px' : '28px 24px 96px',
        alignItems: 'start'
      }}>
        {/* ── LEFT STICKY SIDEBAR TREE ───────────────────────────────────── */}
        {(!isCompact || sidebarOpen) && (
          <aside style={{
            position: isCompact ? 'fixed' : 'sticky',
            top: isCompact ? '118px' : 'calc(var(--nav-h, 58px) + 66px)',
            left: isCompact ? '12px' : undefined,
            right: isCompact ? '12px' : undefined,
            zIndex: isCompact ? 110 : 10,
            maxHeight: isCompact ? '74vh' : 'calc(100vh - 144px)',
            overflowY: 'auto',
            background: isCompact ? 'var(--bg-elevated)' : 'transparent',
            border: isCompact ? '1px solid var(--border-medium)' : 'none',
            borderRadius: isCompact ? '14px' : 0,
            padding: isCompact ? '14px' : '4px 6px 24px 0',
            boxShadow: isCompact ? 'var(--shadow-xl)' : 'none'
          }}>
            {groupedSidebar.map(([groupName, pages]) => {
              const isOpen = expandedGroups[groupName] !== false;
              return (
                <div key={groupName} style={{ marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setExpandedGroups(prev => ({ ...prev, [groupName]: !isOpen }))}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '5px 8px', background: 'transparent', border: 'none',
                      color: 'var(--text-muted)', fontSize: '11px', fontWeight: 800,
                      textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer'
                    }}
                  >
                    <span>{groupName}</span>
                    {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>

                  {isOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '4px' }}>
                      {pages.map(p => {
                        const active = p.slug === currentPage.slug;
                        const mCol = METHOD_COLORS[p.method] || METHOD_COLORS.GET;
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
                              fontWeight: active ? 700 : 500, fontSize: '12.8px',
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px'
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                            {p.endpoint && (
                              <span style={{
                                fontSize: '9.5px', fontWeight: 800, padding: '1px 5px', borderRadius: '4px',
                                background: mCol.bg, color: mCol.color, flexShrink: 0
                              }}>
                                {p.method}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Quick Vision Families Shortcuts */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', marginTop: '10px' }}>
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0 8px 6px' }}>
                Vision Model Families
              </div>
              {VISION_FAMILIES_GUIDE.map(fam => (
                <button
                  key={fam.name}
                  type="button"
                  onClick={() => {
                    setModelFamilyFilter(fam.name);
                    setActiveCategory('thumbnail-api');
                    selectDocPage('models-vision');
                  }}
                  style={{
                    width: '100%', textAlign: 'left', padding: '6px 10px', borderRadius: '7px',
                    background: 'transparent', border: 'none', color: 'var(--text-secondary)',
                    fontSize: '12px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}
                >
                  <span>{fam.name}</span>
                  <ChevronRight size={12} color="var(--text-muted)" />
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* ── CENTER DOC BODY ────────────────────────────────────────────── */}
        <main style={{ minWidth: 0, maxWidth: '860px', width: '100%' }}>
          {/* Breadcrumb + Top-Right "Copy Page v" AI Agent Split Button */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#ff5a1f' }}>
              <span>{DOC_CATEGORIES.find(c => c.id === currentPage.category)?.label || 'Docs'}</span>
              <ChevronRight size={12} />
              <span style={{ color: 'var(--text-muted)' }}>{currentPage.group}</span>
            </div>

            {/* Split Button: Copy Page | Dropdown Menu */}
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
                <span>{copiedState === 'copy-page' ? 'Copied Markdown' : 'Copy Page'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCopyMenuOpen(o => !o)}
                aria-label="Open AI Agent & Export Actions"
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
                  position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: '272px', zIndex: 120,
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
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Copy this page as Markdown for LLMs</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setMarkdownModalOpen(true); setCopyMenuOpen(false); }}
                    style={{ width: '100%', textAlign: 'left', padding: '9px 10px', borderRadius: '8px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', gap: '10px', alignItems: 'flex-start' }}
                  >
                    <FileText size={14} style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700 }}>View as Markdown</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>View & download plaintext Markdown</div>
                    </div>
                  </button>

                  <a
                    href={agentLinks.chatGptUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setCopyMenuOpen(false)}
                    style={{ width: '100%', textDecoration: 'none', padding: '9px 10px', borderRadius: '8px', color: 'var(--text-primary)', display: 'flex', gap: '10px', alignItems: 'flex-start' }}
                  >
                    <Sparkles size={14} color="#10b981" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Open in ChatGPT <ExternalLink size={11} /></div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Ask ChatGPT to write this integration</div>
                    </div>
                  </a>

                  <a
                    href={agentLinks.claudeUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setCopyMenuOpen(false)}
                    style={{ width: '100%', textDecoration: 'none', padding: '9px 10px', borderRadius: '8px', color: 'var(--text-primary)', display: 'flex', gap: '10px', alignItems: 'flex-start' }}
                  >
                    <Bot size={14} color="#ff5a1f" style={{ marginTop: '2px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>Open in Claude <ExternalLink size={11} /></div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Launch Claude with Bang AI docs context</div>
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
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Ready for Cursor, Windsurf & Claude Code</div>
                    </div>
                  </button>

                  <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />

                  <button
                    type="button"
                    onClick={() => { setActiveCategory('ai-agents-mcp'); selectDocPage('mcp-overview'); setCopyMenuOpen(false); }}
                    style={{ width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '8px', background: 'rgba(255,79,0,0.08)', border: 'none', color: '#ff5a1f', cursor: 'pointer', display: 'flex', gap: '10px', alignItems: 'center', fontSize: '12px', fontWeight: 700 }}
                  >
                    <Layers size={14} />
                    <span>Connect via MCP Server (/mcp)</span>
                  </button>

                  <div style={{ display: 'flex', gap: '6px', padding: '6px 4px 2px' }}>
                    <a href={`${originBase}/llms.txt`} target="_blank" rel="noreferrer" style={{ flex: 1, textAlign: 'center', padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-input)', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textDecoration: 'none' }}>
                      LLMs.txt
                    </a>
                    <a href={`${originBase}/openapi.json`} target="_blank" rel="noreferrer" style={{ flex: 1, textAlign: 'center', padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-input)', fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textDecoration: 'none' }}>
                      OpenAPI 3.1
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Page Title */}
          <section id="doc-sec-overview" style={{ marginBottom: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <h1 className="font-display" style={{ fontSize: 'clamp(26px, 3.6vw, 34px)', fontWeight: 800, margin: 0, letterSpacing: '-0.025em' }}>
                {currentPage.title}
              </h1>
              {currentPage.badge && (
                <span style={{
                  fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '99px',
                  background: 'rgba(255,79,0,0.14)', border: '1px solid rgba(255,79,0,0.32)', color: '#ff5a1f'
                }}>
                  {currentPage.badge}
                </span>
              )}
            </div>
            <p style={{ fontSize: '15.5px', lineHeight: 1.68, color: 'var(--text-secondary)', margin: '0 0 16px' }}>
              {currentPage.summary}
            </p>
            {currentPage.callout && (
              <div style={{
                padding: '14px 16px', borderRadius: '12px',
                background: 'var(--bg-card)', border: '1px solid var(--border-subtle)',
                borderLeft: '3px solid #ff4f00', fontSize: '13.5px', lineHeight: 1.65, color: 'var(--text-primary)'
              }}>
                {currentPage.callout}
              </div>
            )}
          </section>

          {/* Endpoint Card */}
          <section id="doc-sec-endpoint" style={{
            padding: '16px 18px', borderRadius: '14px', background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)', marginBottom: '22px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flexWrap: 'wrap' }}>
                <span style={{
                  fontSize: '11px', fontWeight: 800, padding: '4px 9px', borderRadius: '6px',
                  background: methodStyle.bg, border: `1px solid ${methodStyle.border}`, color: methodStyle.color
                }}>
                  {currentPage.method}
                </span>
                <code style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  {currentPage.endpoint === '/llms.txt' || currentPage.endpoint === '/openapi.json'
                    ? `${originBase}${currentPage.endpoint}`
                    : `${apiBase}${currentPage.endpoint}`}
                </code>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '99px', background: 'var(--bg-input)', color: 'var(--text-secondary)' }}>
                  Scope: {currentPage.scope}
                </span>
                <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '99px', background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>
                  {currentPage.tier}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(`${apiBase}${currentPage.endpoint}`, 'copy-url')}
                  style={{ padding: '4px 8px', borderRadius: '6px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  {copiedState === 'copy-url' ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                  <span>Copy URL</span>
                </button>
              </div>
            </div>
          </section>

          {/* Parameters Table */}
          {Array.isArray(currentPage.params) && currentPage.params.length > 0 && (
            <section id="doc-sec-params" style={{ marginBottom: '24px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 12px' }}>Request Body Parameters</h2>
              <div style={{ borderRadius: '13px', border: '1px solid var(--border-subtle)', overflowX: 'auto', background: 'var(--bg-card)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-input)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11.5px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 14px' }}>Parameter</th>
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
                          {p.required
                            ? <span style={{ fontSize: '11px', fontWeight: 700, color: '#f59e0b', background: 'rgba(245,158,11,0.12)', padding: '2px 7px', borderRadius: '99px' }}>Required</span>
                            : <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Optional</span>}
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{p.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Guide Sections & Reference Tables */}
          {Array.isArray(currentPage.guideBlocks) && currentPage.guideBlocks.map(block => (
            <section key={block.id} id={`doc-sec-${block.id}`} style={{ marginBottom: '24px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 10px' }}>{block.title}</h2>
              {Array.isArray(block.paragraphs) && block.paragraphs.map((para, i) => (
                <p key={i} style={{ fontSize: '14px', lineHeight: 1.7, color: 'var(--text-secondary)', margin: '0 0 10px' }}>{para}</p>
              ))}
              {block.table && (
                <div style={{ borderRadius: '13px', border: '1px solid var(--border-subtle)', overflowX: 'auto', background: 'var(--bg-card)', marginTop: '10px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.8px' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-input)', textAlign: 'left', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>
                        {block.table.headers.map(h => <th key={h} style={{ padding: '10px 14px' }}>{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {block.table.rows.map((row, idx) => (
                        <tr key={idx} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                          {row.map((cell, ci) => (
                            <td key={ci} style={{ padding: '10px 14px', color: ci === 0 ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: ci === 0 ? 700 : 400, lineHeight: 1.55 }}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {block.codeSnippet && (
                <pre style={{
                  margin: '12px 0 0', padding: '14px 16px', borderRadius: '12px',
                  background: '#0b101d', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.1)',
                  fontSize: '12px', lineHeight: 1.6, overflowX: 'auto'
                }}>
                  <code>{block.codeSnippet}</code>
                </pre>
              )}
            </section>
          ))}

          {/* Live Sanitized Vision Catalog Explorer inside Vision page */}
          {currentPage.slug === 'models-vision' && (
            <section id="doc-sec-live-catalog" style={{
              marginBottom: '26px', padding: '18px', borderRadius: '14px',
              background: 'var(--bg-card)', border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <h3 className="font-display" style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 2px' }}>Live Sanitized Bang AI Vision Catalog</h3>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {liveModels.length > 0
                      ? `Loaded ${liveModels.length} active white-label Vision models from your environment.`
                      : 'Sign in or paste your bg_live_ key below to browse all 650+ live Bang AI Vision models with resolution pricing.'}
                  </div>
                </div>
              </div>

              {liveModels.length > 0 && (
                <>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <input
                      value={modelQueryFilter}
                      onChange={e => setModelQueryFilter(e.target.value)}
                      placeholder="Filter model slug e.g. gpt-image or nano-banana..."
                      style={{ flex: 1, minWidth: '180px', padding: '7px 11px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}
                    />
                    <select
                      value={modelFamilyFilter}
                      onChange={e => setModelFamilyFilter(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}
                    >
                      <option value="ALL">All Families</option>
                      {VISION_FAMILIES_GUIDE.map(f => <option key={f.name} value={f.name}>{f.name}</option>)}
                    </select>
                    <select
                      value={modelResFilter}
                      onChange={e => setModelResFilter(e.target.value)}
                      style={{ padding: '7px 10px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}
                    >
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
                          <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</div>
                          <code style={{ fontSize: '11px', color: '#ff5a1f', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.id}</code>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                            {(m.supportedResolutions || []).join(' / ')} · {m.credits} Cr base · {m.mode}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(m.id, m.id)}
                          style={{ padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '11px', flexShrink: 0 }}
                        >
                          {copiedState === m.id ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Live Templates Showcase inside Templates List page */}
          {currentPage.slug === 'templates-list' && liveTemplates.length > 0 && (
            <section style={{ marginBottom: '26px', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
              {liveTemplates.map(t => (
                <div key={t.id} style={{ padding: '12px 14px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '13.5px' }}>{t.label}</strong>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#ff5a1f' }}>{t.credits} Cr</span>
                  </div>
                  <code style={{ fontSize: '11.5px', color: '#818cf8' }}>{t.id}</code>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {t.scenes} scenes · {t.durationSeconds}s · {t.resolution} · {t.language}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* MCP One-Click Client Setup Tabs inside MCP Overview */}
          {currentPage.slug === 'mcp-overview' && (
            <section style={{ marginBottom: '24px', borderRadius: '14px', border: '1px solid var(--border-medium)', background: 'var(--bg-card)', overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', background: 'var(--bg-input)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'claude', label: 'Claude Desktop' },
                    { id: 'cursor', label: 'Cursor' },
                    { id: 'windsurf', label: 'Windsurf' },
                    { id: 'claude-code', label: 'Claude Code CLI' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMcpClientTab(tab.id)}
                      style={{
                        padding: '5px 10px', borderRadius: '7px', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                        background: mcpClientTab === tab.id ? '#ff4f00' : 'transparent',
                        color: mcpClientTab === tab.id ? '#fff' : 'var(--text-muted)'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(mcpSnippetByClient, 'mcp-cfg')}
                  style={{ padding: '5px 10px', borderRadius: '7px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  {copiedState === 'mcp-cfg' ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                  <span>{copiedState === 'mcp-cfg' ? 'Copied' : 'Copy Config'}</span>
                </button>
              </div>
              <pre style={{ margin: 0, padding: '16px', background: '#0b101d', color: '#e2e8f0', fontSize: '12.5px', lineHeight: 1.6, overflowX: 'auto' }}>
                <code>{mcpSnippetByClient}</code>
              </pre>
            </section>
          )}

          {/* 5-Language Interactive Code Examples */}
          <section id="doc-sec-examples" style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <h2 className="font-display" style={{ fontSize: '19px', fontWeight: 800, margin: 0 }}>Code Examples</h2>
              <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-input)', padding: '3px', borderRadius: '8px' }}>
                {[
                  { id: 'curl', label: 'cURL' },
                  { id: 'nodejs', label: 'Node.js' },
                  { id: 'python', label: 'Python' },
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
                style={{
                  position: 'absolute', top: '10px', right: '10px', padding: '5px 10px', borderRadius: '7px',
                  background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)',
                  color: '#e2e8f0', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px'
                }}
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
              <pre style={{
                margin: 0, padding: '16px', borderRadius: '13px', background: '#0b101d', color: '#a7f3d0',
                border: '1px solid rgba(16,185,129,0.2)', fontSize: '12.2px', lineHeight: 1.58, overflowX: 'auto'
              }}>
                <code>{JSON.stringify(currentPage.responseExample, null, 2)}</code>
              </pre>
            </section>
          )}

          {/* Inline Try It Live Console */}
          <section id="doc-sec-try" style={{
            padding: '18px', borderRadius: '14px', background: 'var(--bg-card)',
            border: '1px solid var(--border-medium)', marginBottom: '28px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Play size={16} color="#ff5a1f" />
                <h3 className="font-display" style={{ fontSize: '16.5px', fontWeight: 800, margin: 0 }}>Try This Endpoint Live</h3>
              </div>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {jwtToken && !apiKeyInput.trim() ? 'Using active Bang AI session' : (apiKeyInput.trim() ? 'Using pasted bg_live_ key' : 'Paste API key or sign in')}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <input
                type="password"
                value={apiKeyInput}
                onChange={e => setApiKeyInput(e.target.value)}
                placeholder="Optional: paste bg_live_... key (or use signed-in account)"
                style={{ flex: 1, minWidth: '220px', padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '12.5px' }}
              />
              <button
                type="button"
                disabled={tryLoading}
                onClick={handleRunTry}
                style={{
                  padding: '8px 18px', borderRadius: '8px', border: 'none', cursor: tryLoading ? 'wait' : 'pointer',
                  background: '#ff4f00', color: '#fff', fontSize: '13px', fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', gap: '6px'
                }}
              >
                <Play size={13} fill="#fff" />
                <span>{tryLoading ? 'Running...' : `Send ${currentPage.method}`}</span>
              </button>
            </div>

            {currentPage.method === 'POST' && (
              <textarea
                value={tryBodyText}
                onChange={e => setTryBodyText(e.target.value)}
                rows={Math.min(10, Math.max(4, (tryBodyText.match(/\n/g) || []).length + 2))}
                style={{
                  width: '100%', padding: '10px 12px', borderRadius: '9px', background: '#0b101d', color: '#e2e8f0',
                  border: '1px solid rgba(255,255,255,0.1)', fontFamily: 'monospace', fontSize: '12px', marginBottom: '10px', boxSizing: 'border-box'
                }}
              />
            )}

            {isPaidWrite && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '10px' }}>
                <input type="checkbox" checked={confirmPaidTry} onChange={e => setConfirmPaidTry(e.target.checked)} />
                <span>Confirm live credit execution (real job is queued and billed atomically; auto-refunds if engine fails).</span>
              </label>
            )}

            {tryResult && (
              <div style={{ marginTop: '10px', borderRadius: '10px', border: `1px solid ${tryResult.ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`, background: '#0b101d', overflow: 'hidden' }}>
                <div style={{ padding: '7px 12px', background: 'rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#cbd5e1', flexWrap: 'wrap', gap: '8px' }}>
                  <span>HTTP <strong style={{ color: tryResult.ok ? '#10b981' : '#f87171' }}>{tryResult.status || 'ERR'}</strong> · {tryResult.latencyMs ?? 0}ms</span>
                  <span>
                    {tryResult.rateRemaining !== null && tryResult.rateRemaining !== undefined ? `RPM Remaining: ${tryResult.rateRemaining} · ` : ''}
                    {tryResult.requestId ? `Req: ${tryResult.requestId}` : ''}
                  </span>
                </div>
                <pre style={{ margin: 0, padding: '12px', color: '#e2e8f0', fontSize: '11.8px', maxHeight: '280px', overflow: 'auto' }}>
                  {typeof tryResult.data === 'string' ? tryResult.data : JSON.stringify(tryResult.data, null, 2)}
                </pre>
              </div>
            )}
          </section>

          {/* Bottom Prev / Next Doc Page Navigation */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '20px' }}>
            {prevPage ? (
              <button
                type="button"
                onClick={() => selectDocPage(prevPage.slug)}
                style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', textAlign: 'left', cursor: 'pointer' }}
              >
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>← Previous</div>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{prevPage.title}</div>
              </button>
            ) : <div />}

            {nextPage && (
              <button
                type="button"
                onClick={() => selectDocPage(nextPage.slug)}
                style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', textAlign: 'right', cursor: 'pointer' }}
              >
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>Next →</div>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#ff5a1f' }}>{nextPage.title}</div>
              </button>
            )}
          </div>
        </main>

        {/* ── RIGHT STICKY "ON THIS PAGE" OUTLINE ────────────────────────── */}
        {!isCompact && (
          <aside style={{ position: 'sticky', top: 'calc(var(--nav-h, 58px) + 66px)', paddingLeft: '12px', borderLeft: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
              On this page
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {outlineItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToAnchor(item.id)}
                  style={{
                    textAlign: 'left', padding: '2px 0', background: 'transparent', border: 'none',
                    color: 'var(--text-secondary)', fontSize: '12.5px', cursor: 'pointer', lineHeight: 1.4
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div style={{ marginTop: '22px', padding: '12px', borderRadius: '11px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>Need an API Key?</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px', lineHeight: 1.5 }}>
                Free accounts get 1 discovery key (15 RPM). Starter+ unlocks generation.
              </div>
              <button
                type="button"
                onClick={() => onNavigate('api')}
                style={{ width: '100%', padding: '6px 10px', borderRadius: '7px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Open Key Manager →
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* ── CTRL+K GLOBAL SEARCH MODAL ─────────────────────────────────────── */}
      {searchOpen && (
        <div
          onClick={() => setSearchOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'var(--scrim)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '10vh' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ width: '92%', maxWidth: '600px', borderRadius: '16px', background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', boxShadow: 'var(--shadow-xl)', overflow: 'hidden' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
              <Search size={16} color="#ff5a1f" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search endpoints (/templates/generate), MCP tools, parameters, errors..."
                style={{ flex: 1, border: 'none', background: 'transparent', color: 'var(--text-primary)', fontSize: '14px', outline: 'none' }}
              />
              <button type="button" onClick={() => setSearchOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '8px' }}>
              {searchMatches.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>No matching docs pages found.</div>
              ) : searchMatches.map(m => (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => {
                    selectDocPage(m.slug);
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  style={{ width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: '10px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}
                >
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

      {/* ── VIEW AS MARKDOWN MODAL ─────────────────────────────────────────── */}
      {markdownModalOpen && (
        <div
          onClick={() => setMarkdownModalOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'var(--scrim)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '760px', maxHeight: '85vh', borderRadius: '16px', background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          >
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '13.5px' }}>{currentPage.slug}.md — LLM Markdown View</strong>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => copyText(markdownDocText, 'modal-md')}
                  style={{ padding: '5px 10px', borderRadius: '7px', border: 'none', background: '#ff4f00', color: '#fff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
                >
                  {copiedState === 'modal-md' ? 'Copied!' : 'Copy All'}
                </button>
                <button type="button" onClick={() => setMarkdownModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <pre style={{ margin: 0, padding: '16px', overflow: 'auto', fontSize: '12px', lineHeight: 1.6, color: 'var(--text-primary)', background: 'var(--bg-app)' }}>
              {markdownDocText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
