import React, { useState, useMemo } from 'react';
import { X, Eye, Code2, Copy, Check, Download, Maximize2, Minimize2, Sparkles } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';

function buildRunnableHtml(code = '', language = 'html') {
  const lang = String(language || '').toLowerCase();
  const trimmed = String(code || '').trim();
  if (lang === 'html' || lang === 'htm' || /<!doctype\s+html|<html[\s>]/i.test(trimmed)) {
    return trimmed;
  }
  if (lang === 'svg' || trimmed.startsWith('<svg')) {
    return `<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#fff;">${trimmed}</body></html>`;
  }
  if (lang === 'css') {
    return `<!doctype html><html><head><style>${trimmed}</style></head><body style="padding:24px;font-family:system-ui,sans-serif;"><div class="card"><h3>Live CSS Preview</h3><button>Sample Button</button></div></body></html>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#0b1020;color:#f8fafc;line-height:1.6}</style></head><body><div id="root"></div><div id="app"></div><script>try{${trimmed}}catch(e){document.body.innerHTML='<pre style="color:#f87171">'+e+'</pre>'}</script></body></html>`;
}

export default function ArtifactPreviewDrawer({ artifact, onClose }) {
  const [viewMode, setViewMode] = useState('preview');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const srcDoc = useMemo(() => {
    if (!artifact) return '';
    return buildRunnableHtml(artifact.code, artifact.language);
  }, [artifact]);

  if (!artifact) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(artifact.code || '');
    setCopied(true);
    try { audioEngine.playSfx('click'); } catch (e) {}
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const ext = (artifact.language === 'html' || artifact.language === 'htm') ? 'html' : (artifact.language || 'txt');
    const content = ext === 'html' ? srcDoc : (artifact.code || '');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bangai-artifact.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{
      position: expanded ? 'fixed' : 'relative',
      inset: expanded ? '14px' : undefined,
      width: expanded ? undefined : 'clamp(360px, 46vw, 680px)',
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
    }}>
      {/* Drawer Header */}
      <div style={{
        height: '52px',
        padding: '0 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-sidebar)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span style={{
            width: '24px',
            height: '24px',
            borderRadius: '7px',
            background: 'linear-gradient(135deg, #6366f1, #ec4899)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Sparkles size={13} color="#fff" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12.5px', fontWeight: 750, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Bang AI Canvas Preview
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              {artifact.language || 'html'} • live sandbox
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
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
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'preview' ? 'var(--bg-card)' : 'transparent',
                color: viewMode === 'preview' ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 650,
                cursor: 'pointer'
              }}
            >
              <Eye size={12} />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '6px',
                border: 'none',
                background: viewMode === 'code' ? 'var(--bg-card)' : 'transparent',
                color: viewMode === 'code' ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: 650,
                cursor: 'pointer'
              }}
            >
              <Code2 size={12} />
              <span>Code</span>
            </button>
          </div>

          <button type="button" onClick={handleCopy} className="btn-outline" style={{ padding: '5px 8px', fontSize: '11px' }} title="Copy code">
            {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
          </button>
          <button type="button" onClick={handleDownload} className="btn-outline" style={{ padding: '5px 8px', fontSize: '11px' }} title="Download artifact">
            <Download size={12} />
          </button>
          <button type="button" onClick={() => setExpanded(!expanded)} className="btn-outline" style={{ padding: '5px 8px', fontSize: '11px' }} title={expanded ? 'Dock right' : 'Expand fullscreen'}>
            {expanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
          <button type="button" onClick={onClose} className="btn-outline" style={{ padding: '5px 8px', fontSize: '11px' }} title="Close preview">
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflow: 'hidden', background: viewMode === 'preview' ? '#ffffff' : '#0d1117' }}>
        {viewMode === 'preview' ? (
          <iframe
            title="Bang AI Artifact Sandbox"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
          />
        ) : (
          <pre style={{
            margin: 0,
            padding: '16px',
            height: '100%',
            overflow: 'auto',
            fontSize: '12.5px',
            lineHeight: 1.55,
            color: '#e6edf3',
            fontFamily: 'Consolas, Monaco, monospace'
          }}>
            <code>{artifact.code}</code>
          </pre>
        )}
      </div>
    </div>
  );
}
