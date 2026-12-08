import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X, Eye, Code2, Copy, Check, Download, Maximize2, Minimize2,
  RotateCcw, Smartphone, Monitor, ExternalLink, Presentation,
  ChevronLeft, ChevronRight, AlertTriangle, Play
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { BangAILogo } from '../Brand/BangAILogo';
import { exportToPptx, exportToPdf } from '../../utils/documentBuilder';

const SANDBOX_RUNTIME_SHIM = `<script>
(function() {
  try {
    var _store = {};
    var memoryStorage = {
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(_store, String(k)) ? _store[String(k)] : null; },
      setItem: function(k, v) { _store[String(k)] = String(v); },
      removeItem: function(k) { delete _store[String(k)]; },
      clear: function() { _store = {}; },
      key: function(i) { return Object.keys(_store)[i] || null; },
      get length() { return Object.keys(_store).length; }
    };
    try { void window.localStorage; } catch (e) {
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function() { return memoryStorage; } });
    }
    try { void window.sessionStorage; } catch (e) {
      Object.defineProperty(window, 'sessionStorage', { configurable: true, get: function() { return memoryStorage; } });
    }
  } catch (err) {}
  window.addEventListener('pointerdown', function() { try { window.focus(); } catch (e) {} }, true);
  window.addEventListener('mousedown', function() { try { window.focus(); } catch (e) {} }, true);
  window.addEventListener('touchstart', function() { try { window.focus(); } catch (e) {} }, { passive: true, capture: true });
  window.addEventListener('error', function(ev) {
    try { window.parent.postMessage({ type: 'bangai-canvas-error', message: ev && ev.message ? ev.message : 'Runtime error' }, '*'); } catch (e) {}
  });
  window.addEventListener('unhandledrejection', function(ev) {
    try { window.parent.postMessage({ type: 'bangai-canvas-error', message: ev && ev.reason ? String(ev.reason.message || ev.reason) : 'Unhandled promise error' }, '*'); } catch (e) {}
  });
})();
</script>`;

function injectCanvasBridge(htmlDoc = '') {
  const src = String(htmlDoc || '');
  const stylePatch = `<style>html,body,button,a,canvas,[role="button"]{cursor:auto}button,a,[role="button"]{cursor:pointer}</style>`;
  const injection = SANDBOX_RUNTIME_SHIM + stylePatch;
  if (/<head[^>]*>/i.test(src)) {
    return src.replace(/<head([^>]*)>/i, `<head$1>${injection}`);
  }
  if (/<html[^>]*>/i.test(src)) {
    return src.replace(/<html([^>]*)>/i, `<html$1><head>${injection}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${injection}</head><body>${src}</body></html>`;
}

function buildRunnableHtml(code = '', language = 'html') {
  const lang = String(language || '').toLowerCase();
  const trimmed = String(code || '').trim();
  if (lang === 'html' || lang === 'htm' || /<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
    return injectCanvasBridge(trimmed);
  }
  if (lang === 'svg' || trimmed.startsWith('<svg')) {
    return injectCanvasBridge(`<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#fff;">${trimmed}</body></html>`);
  }
  if (lang === 'css') {
    return injectCanvasBridge(`<!doctype html><html><head><style>${trimmed}</style></head><body style="padding:24px;font-family:system-ui,sans-serif;"><div class="card"><h3>Live CSS Preview</h3><button>Sample Button</button></div></body></html>`);
  }
  return injectCanvasBridge(`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#0b1020;color:#f8fafc;line-height:1.6}</style></head><body><div id="root"></div><div id="app"></div><script>try{${trimmed}}catch(e){document.body.innerHTML='<pre style="color:#f87171">'+e+'</pre>'}</script></body></html>`);
}

export default function ArtifactPreviewDrawer({ artifact, onClose }) {
  const isSlideArtifact = artifact?.kind === 'slides' || artifact?.language === 'slides' || artifact?.language === 'pptx';
  const [viewMode, setViewMode] = useState('preview');
  const [viewportMode, setViewportMode] = useState('desktop'); // 'desktop' | 'mobile'
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [editableCode, setEditableCode] = useState(artifact?.code || '');
  const [appliedCode, setAppliedCode] = useState(artifact?.code || '');
  const [runtimeError, setRuntimeError] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [exporting, setExporting] = useState(false);
  const iframeRef = useRef(null);

  useEffect(() => {
    setEditableCode(artifact?.code || '');
    setAppliedCode(artifact?.code || '');
    setRuntimeError('');
    setSlideIdx(0);
    setViewMode('preview');
  }, [artifact?.code, artifact?.language, artifact?.kind]);

  useEffect(() => {
    const onMsg = (ev) => {
      if (ev?.data?.type === 'bangai-canvas-error') {
        setRuntimeError(String(ev.data.message || 'Canvas runtime error'));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const srcDoc = useMemo(() => {
    if (!artifact || isSlideArtifact) return '';
    return buildRunnableHtml(appliedCode || artifact.code, artifact.language);
  }, [artifact, appliedCode, isSlideArtifact]);

  if (!artifact) return null;

  const slides = isSlideArtifact ? (artifact.deck?.slides || []) : [];
  const activeSlide = slides[Math.min(slideIdx, Math.max(0, slides.length - 1))] || null;

  const handleCopy = () => {
    navigator.clipboard.writeText(editableCode || artifact.code || '');
    setCopied(true);
    try { audioEngine.playSfx('click'); } catch (e) {}
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = async () => {
    if (isSlideArtifact && artifact.deck) {
      setExporting(true);
      try {
        await exportToPptx({ title: artifact.deck.title || 'Bang AI Presentation', deck: artifact.deck });
      } finally {
        setExporting(false);
      }
      return;
    }
    const ext = (artifact.language === 'html' || artifact.language === 'htm') ? 'html' : (artifact.language || 'txt');
    const content = ext === 'html' ? srcDoc : (editableCode || artifact.code || '');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangai-canvas.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenNewTab = () => {
    if (isSlideArtifact) return;
    const blob = new Blob([srcDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleReload = () => {
    setRuntimeError('');
    setAppliedCode(editableCode);
    setReloadNonce((n) => n + 1);
    setTimeout(() => {
      try { iframeRef.current?.contentWindow?.focus(); } catch (e) {}
    }, 120);
  };

  const handleApplyAndRun = () => {
    setRuntimeError('');
    setAppliedCode(editableCode);
    setViewMode('preview');
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      className="bang-canvas-drawer"
      style={{
        position: expanded ? 'fixed' : 'relative',
        inset: expanded ? '14px' : undefined,
        width: expanded ? undefined : 'clamp(380px, 48vw, 720px)',
        maxWidth: '100%',
        height: expanded ? undefined : '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-card)',
        borderLeft: expanded ? undefined : '1px solid var(--border-subtle)',
        border: expanded ? '1px solid var(--border-medium)' : undefined,
        borderRadius: expanded ? '18px' : undefined,
        boxShadow: expanded ? '0 24px 60px rgba(0,0,0,0.65)' : 'var(--shadow-card)',
        zIndex: expanded ? 1200 : 45,
        overflow: 'hidden',
        flexShrink: 0
      }}
    >
      {/* Drawer Header */}
      <div style={{
        minHeight: '50px',
        padding: '6px 12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-sidebar)',
        flexWrap: 'wrap'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <BangAILogo size={24} rounded={7} shadow={false} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12.5px', fontWeight: 750, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {isSlideArtifact ? (artifact.deck?.title || 'Bang AI Slides') : 'Bang AI Canvas'}
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {isSlideArtifact ? `${slides.length} slides • interactive deck` : `${artifact.language || 'html'} • live sandbox`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            background: 'var(--bg-input)',
            borderRadius: '8px',
            padding: '2px',
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              style={{
                display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 9px', borderRadius: '6px',
                border: 'none', background: viewMode === 'preview' ? 'var(--bg-card)' : 'transparent',
                color: viewMode === 'preview' ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: '11px', fontWeight: 650, cursor: 'pointer'
              }}
            >
              {isSlideArtifact ? <Presentation size={12} /> : <Eye size={12} />}
              <span>{isSlideArtifact ? 'Slides' : 'Preview'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              style={{
                display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 9px', borderRadius: '6px',
                border: 'none', background: viewMode === 'code' ? 'var(--bg-card)' : 'transparent',
                color: viewMode === 'code' ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: '11px', fontWeight: 650, cursor: 'pointer'
              }}
            >
              <Code2 size={12} />
              <span>Code</span>
            </button>
          </div>

          {!isSlideArtifact && viewMode === 'preview' && (
            <>
              <button
                type="button"
                onClick={() => setViewportMode(v => v === 'desktop' ? 'mobile' : 'desktop')}
                className="btn-outline"
                style={{ padding: '5px 7px', fontSize: '11px' }}
                title={viewportMode === 'desktop' ? 'Switch to Mobile viewport (390px)' : 'Switch to Full Desktop viewport'}
              >
                {viewportMode === 'desktop' ? <Smartphone size={12} /> : <Monitor size={12} />}
              </button>
              <button
                type="button"
                onClick={handleReload}
                className="btn-outline"
                style={{ padding: '5px 7px', fontSize: '11px' }}
                title="Restart / Reload Canvas"
              >
                <RotateCcw size={12} />
              </button>
              <button
                type="button"
                onClick={handleOpenNewTab}
                className="btn-outline"
                style={{ padding: '5px 7px', fontSize: '11px' }}
                title="Open in new browser tab"
              >
                <ExternalLink size={12} />
              </button>
            </>
          )}

          {isSlideArtifact && (
            <>
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownload}
                className="btn-outline"
                style={{ padding: '4px 9px', fontSize: '11px', color: '#ff4f00', borderColor: 'rgba(255,79,0,0.35)' }}
                title="Download PowerPoint (.pptx)"
              >
                <Download size={12} />
                <span>{exporting ? '...' : '.PPTX'}</span>
              </button>
              <button
                type="button"
                onClick={() => exportToPdf({ title: artifact.deck?.title || 'Presentation', content: artifact.code || '' })}
                className="btn-outline"
                style={{ padding: '4px 8px', fontSize: '11px' }}
                title="Download PDF"
              >
                <span>.PDF</span>
              </button>
            </>
          )}

          <button type="button" onClick={handleCopy} className="btn-outline" style={{ padding: '5px 7px', fontSize: '11px' }} title="Copy code">
            {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
          </button>
          {!isSlideArtifact && (
            <button type="button" onClick={handleDownload} className="btn-outline" style={{ padding: '5px 7px', fontSize: '11px' }} title="Download artifact">
              <Download size={12} />
            </button>
          )}
          <button type="button" onClick={() => setExpanded(!expanded)} className="btn-outline" style={{ padding: '5px 7px', fontSize: '11px' }} title={expanded ? 'Dock right' : 'Expand fullscreen'}>
            {expanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
          <button type="button" onClick={onClose} className="btn-outline" style={{ padding: '5px 7px', fontSize: '11px' }} title="Close Canvas">
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Optional Runtime Notice */}
      {runtimeError && viewMode === 'preview' && !isSlideArtifact && (
        <div style={{
          padding: '6px 12px',
          background: 'rgba(239, 68, 68, 0.14)',
          borderBottom: '1px solid rgba(239, 68, 68, 0.35)',
          color: '#fca5a5',
          fontSize: '11.5px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <AlertTriangle size={13} color="#ef4444" style={{ flexShrink: 0 }} />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Script note: {runtimeError}
            </span>
          </div>
          <button type="button" onClick={() => setRuntimeError('')} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '11px' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* Body */}
      <div
        style={{
          flex: 1,
          overflow: 'hidden',
          background: viewMode === 'preview'
            ? (isSlideArtifact ? '#090c14' : (viewportMode === 'mobile' ? '#0f131f' : '#ffffff'))
            : '#0d1117',
          display: 'flex',
          flexDirection: 'column',
          alignItems: viewportMode === 'mobile' && viewMode === 'preview' && !isSlideArtifact ? 'center' : 'stretch',
          justifyContent: 'center',
          padding: viewportMode === 'mobile' && viewMode === 'preview' && !isSlideArtifact ? '14px' : 0
        }}
      >
        {viewMode === 'preview' ? (
          isSlideArtifact ? (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '18px', gap: '14px', overflow: 'hidden' }}>
              {activeSlide ? (
                <div style={{
                  flex: 1,
                  borderRadius: '14px',
                  background: 'linear-gradient(145deg, #111626 0%, #0b0f19 100%)',
                  border: '1px solid rgba(255, 79, 0, 0.28)',
                  padding: '26px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  overflowY: 'auto',
                  boxShadow: '0 14px 36px rgba(0, 0, 0, 0.45)'
                }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#ff4f00', letterSpacing: '0.06em' }}>
                        SLIDE {slideIdx + 1} / {slides.length}
                      </span>
                      <BangAILogo size={20} rounded={5} shadow={false} />
                    </div>
                    <h2 style={{ margin: '0 0 6px 0', fontSize: '21px', fontWeight: 800, color: '#f8fafc', lineHeight: 1.25 }}>
                      {activeSlide.title}
                    </h2>
                    {activeSlide.subtitle && (
                      <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#94a3b8' }}>
                        {activeSlide.subtitle}
                      </p>
                    )}

                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '10px' }}>
                      <ul style={{ flex: 1, minWidth: '220px', margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '10px', color: '#e2e8f0', fontSize: '14px', lineHeight: 1.5 }}>
                        {(activeSlide.bullets && activeSlide.bullets.length > 0
                          ? activeSlide.bullets
                          : [...(activeSlide.leftBullets || []), ...(activeSlide.rightBullets || [])]
                        ).map((b, bi) => (
                          <li key={bi}>{b}</li>
                        ))}
                      </ul>
                      {activeSlide.stat && (
                        <div style={{
                          minWidth: '140px', padding: '18px', borderRadius: '12px',
                          background: '#ff4f00', color: '#fff', display: 'flex',
                          flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center'
                        }}>
                          <div style={{ fontSize: '28px', fontWeight: 850 }}>{activeSlide.stat}</div>
                          <div style={{ fontSize: '11.5px', color: '#ffe7db', marginTop: '4px' }}>{activeSlide.statLabel || 'Metric'}</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {activeSlide.notes && (
                    <div style={{ marginTop: '16px', padding: '10px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', fontSize: '11.5px', color: '#94a3b8' }}>
                      <strong style={{ color: '#cbd5e1' }}>Speaker Note:</strong> {activeSlide.notes}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ margin: 'auto', color: '#94a3b8', fontSize: '13px' }}>No slides parsed in artifact.</div>
              )}

              {/* Slide Controls */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <button
                  type="button"
                  disabled={slideIdx <= 0}
                  onClick={() => setSlideIdx(i => Math.max(0, i - 1))}
                  className="btn-outline"
                  style={{ padding: '6px 12px', fontSize: '12px', opacity: slideIdx <= 0 ? 0.45 : 1 }}
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', maxWidth: '60%', padding: '2px' }}>
                  {slides.map((s, idx) => (
                    <button
                      key={s.id || idx}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      style={{
                        minWidth: '28px', height: '26px', borderRadius: '6px',
                        border: `1px solid ${idx === slideIdx ? '#ff4f00' : 'rgba(255,255,255,0.14)'}`,
                        background: idx === slideIdx ? 'rgba(255,79,0,0.2)' : 'rgba(255,255,255,0.05)',
                        color: idx === slideIdx ? '#ff8a50' : '#94a3b8',
                        fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                      }}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={slideIdx >= slides.length - 1}
                  onClick={() => setSlideIdx(i => Math.min(slides.length - 1, i + 1))}
                  className="btn-outline"
                  style={{ padding: '6px 12px', fontSize: '12px', opacity: slideIdx >= slides.length - 1 ? 0.45 : 1 }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          ) : (
            <iframe
              key={`${reloadNonce}-${artifact.language || 'html'}`}
              ref={iframeRef}
              tabIndex={0}
              title="Bang AI Artifact Sandbox"
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
              srcDoc={srcDoc}
              onLoad={() => {
                try { iframeRef.current?.contentWindow?.focus(); } catch (e) {}
              }}
              onClick={() => {
                try { iframeRef.current?.contentWindow?.focus(); } catch (e) {}
              }}
              style={{
                width: viewportMode === 'mobile' ? '390px' : '100%',
                maxWidth: '100%',
                height: '100%',
                border: viewportMode === 'mobile' ? '2px solid rgba(255, 255, 255, 0.16)' : 'none',
                borderRadius: viewportMode === 'mobile' ? '22px' : 0,
                background: '#fff',
                boxShadow: viewportMode === 'mobile' ? '0 16px 40px rgba(0,0,0,0.5)' : 'none'
              }}
            />
          )
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
            <div style={{ padding: '8px 12px', background: '#161b22', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', color: '#8b949e' }}>
                Editable Live Source ({editableCode.split('\n').length} lines)
              </span>
              {!isSlideArtifact && (
                <button
                  type="button"
                  onClick={handleApplyAndRun}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '4px 10px', borderRadius: '6px', border: 'none',
                    background: '#ff4f00', color: '#fff', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <Play size={10} fill="#fff" />
                  <span>Run Changes</span>
                </button>
              )}
            </div>
            <textarea
              value={editableCode}
              onChange={(e) => setEditableCode(e.target.value)}
              spellCheck={false}
              style={{
                flex: 1,
                width: '100%',
                margin: 0,
                padding: '14px 16px',
                background: '#0d1117',
                border: 'none',
                outline: 'none',
                resize: 'none',
                fontSize: '12.5px',
                lineHeight: 1.55,
                color: '#e6edf3',
                fontFamily: 'Consolas, Monaco, monospace',
                boxSizing: 'border-box'
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
