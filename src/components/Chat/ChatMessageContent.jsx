import React, { useState, useEffect } from 'react';
import { Copy, Check, ExternalLink, Play, WrapText, Presentation, FileText, Download, FileSpreadsheet } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { stripFollowupFooter } from '../../utils/chatCatalog';
import {
  extractPresentationDeck,
  detectDocumentArtifacts,
  exportToPdf,
  exportToPptx,
  exportToWordDoc,
  exportToCsv
} from '../../utils/documentBuilder';

const PREVIEWABLE_LANGS = new Set(['html', 'htm', 'svg', 'css', 'javascript', 'js']);

function logDocumentExportActivity(title, format) {
  try {
    const token = localStorage.getItem('bangai_token') || localStorage.getItem('shortsai_token') || '';
    if (!token) return;
    fetch('/.netlify/functions/chat?action=log-activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        category: 'export',
        title: `${title} (.${format})`,
        subtitle: `Exported ${format.toUpperCase()} document from Bang AI Chat`,
        status: 'COMPLETED',
        route: 'chat'
      })
    }).catch(() => {});
  } catch (e) {}
}

function SlideDeckArtifactCard({ code, onOpenPreview }) {
  const [busy, setBusy] = useState('');
  const deck = extractPresentationDeck(`\`\`\`slides\n${code}\n\`\`\``, 'Bang AI Presentation');

  return (
    <div style={{
      margin: '14px 0',
      padding: '14px 16px',
      borderRadius: '14px',
      background: 'linear-gradient(135deg, rgba(255, 79, 0, 0.08), rgba(15, 23, 42, 0.45))',
      border: '1px solid rgba(255, 79, 0, 0.35)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '12px',
      flexWrap: 'wrap'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
        <div style={{
          width: '38px', height: '38px', borderRadius: '10px',
          background: '#ff4f00', color: '#fff', display: 'flex',
          alignItems: 'center', justifyContent: 'center', flexShrink: 0
        }}>
          <Presentation size={18} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '13.5px', fontWeight: 750, color: 'var(--text-primary)' }}>
            {deck.title || 'Bang AI Presentation'}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
            {deck.slides.length} interactive slide{deck.slides.length === 1 ? '' : 's'} • PowerPoint & PDF ready
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
        {typeof onOpenPreview === 'function' && (
          <button
            type="button"
            onClick={() => onOpenPreview({ kind: 'slides', language: 'slides', code, deck })}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px',
              padding: '6px 12px', borderRadius: '8px',
              background: '#ff4f00', color: '#fff', border: 'none',
              fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
            }}
          >
            <Play size={11} fill="#fff" />
            <span>Preview Slides</span>
          </button>
        )}
        <button
          type="button"
          disabled={busy === 'pptx'}
          onClick={async () => {
            setBusy('pptx');
            try {
              await exportToPptx({ title: deck.title, deck });
              logDocumentExportActivity(deck.title, 'pptx');
            } finally {
              setBusy('');
            }
          }}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '5px',
            padding: '6px 11px', borderRadius: '8px',
            background: 'var(--bg-card)', color: 'var(--text-primary)',
            border: '1px solid var(--border-medium)', fontSize: '11.5px', fontWeight: 650, cursor: 'pointer'
          }}
        >
          <Download size={12} />
          <span>{busy === 'pptx' ? 'Building...' : 'Download .PPTX'}</span>
        </button>
        <button
          type="button"
          disabled={busy === 'pdf'}
          onClick={async () => {
            setBusy('pdf');
            try {
              await exportToPdf({ title: deck.title, content: `\`\`\`slides\n${code}\n\`\`\`` });
              logDocumentExportActivity(deck.title, 'pdf');
            } finally {
              setBusy('');
            }
          }}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px',
            padding: '6px 10px', borderRadius: '8px',
            background: 'var(--bg-card)', color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)', fontSize: '11.5px', fontWeight: 650, cursor: 'pointer'
          }}
        >
          <FileText size={12} />
          <span>{busy === 'pdf' ? '...' : '.PDF'}</span>
        </button>
      </div>
    </div>
  );
}

function highlightCodeTokens(code = '') {
  // Safe lightweight syntax highlighting into spans (React auto-escapes text nodes cleanly)
  const tokenRegex = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|async|await|import|export|from|default|if|else|for|while|switch|case|break|try|catch|class|extends|new|true|false|null|undefined|def|print|SELECT|FROM|WHERE)\b|\b(\d+(?:\.\d+)?)\b/g;
  const parts = [];
  let lastIdx = 0;
  let m;
  let k = 0;

  while ((m = tokenRegex.exec(code)) !== null) {
    if (m.index > lastIdx) {
      parts.push(code.slice(lastIdx, m.index));
    }
    if (m[1]) {
      parts.push(<span key={k++} style={{ color: '#8b949e', fontStyle: 'italic' }}>{m[1]}</span>);
    } else if (m[2]) {
      parts.push(<span key={k++} style={{ color: '#a5d6ff' }}>{m[2]}</span>);
    } else if (m[3]) {
      parts.push(<span key={k++} style={{ color: '#ff7b72', fontWeight: 600 }}>{m[3]}</span>);
    } else if (m[4]) {
      parts.push(<span key={k++} style={{ color: '#79c0ff' }}>{m[4]}</span>);
    }
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < code.length) parts.push(code.slice(lastIdx));
  return parts;
}

function CodeBlock({ code, language, onOpenPreview }) {
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(false);
  const langLower = String(language || 'plaintext').toLowerCase();
  const canPreview = typeof onOpenPreview === 'function' && (
    PREVIEWABLE_LANGS.has(langLower) ||
    /<!doctype\s+html|<html[\s>]|<svg[\s>]/i.test(code)
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    try { audioEngine.playSfx('click'); } catch (e) {}
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{
      margin: '14px 0',
      borderRadius: '12px',
      overflow: 'hidden',
      background: '#0d1117',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      fontFamily: 'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace',
      boxShadow: '0 4px 18px rgba(0, 0, 0, 0.25)'
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '7px 12px',
        background: '#161b22',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        fontSize: '11px',
        color: '#8b949e',
        textTransform: 'uppercase',
        letterSpacing: '0.05em'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: '#e6edf3', fontWeight: 700 }}>{language || 'code'}</span>
          <span style={{ fontSize: '10px', opacity: 0.65 }}>{code.split('\n').length} lines</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {canPreview && (
            <button
              type="button"
              onClick={() => {
                try { audioEngine.playSfx('click'); } catch (e) {}
                onOpenPreview({ code, language: langLower || 'html' });
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                background: 'linear-gradient(135deg, rgba(99,102,241,0.22), rgba(236,72,153,0.22))',
                border: '1px solid rgba(129, 140, 248, 0.45)',
                color: '#c7d2fe',
                cursor: 'pointer',
                fontSize: '10.5px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '6px',
                textTransform: 'none'
              }}
              title="Open interactive live preview canvas"
            >
              <Play size={10} fill="currentColor" />
              <span>Live Preview</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setWrapLines(!wrapLines)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              background: wrapLines ? 'rgba(255,255,255,0.1)' : 'transparent',
              border: 'none',
              color: '#8b949e',
              cursor: 'pointer',
              fontSize: '11px',
              padding: '2px 6px',
              borderRadius: '4px'
            }}
            title="Toggle line wrap"
          >
            <WrapText size={12} />
          </button>
          <button
            onClick={handleCopy}
            type="button"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              background: 'transparent',
              border: 'none',
              color: copied ? '#10b981' : '#c9d1d9',
              cursor: 'pointer',
              fontSize: '11px',
              padding: '2px 6px',
              borderRadius: '4px',
              textTransform: 'none'
            }}
            title="Copy code"
          >
            {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
            <span>{copied ? 'Copied!' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre style={{
        margin: 0,
        padding: '13px 15px',
        overflowX: 'auto',
        whiteSpace: wrapLines ? 'pre-wrap' : 'pre',
        wordBreak: wrapLines ? 'break-word' : 'normal',
        fontSize: '13px',
        lineHeight: 1.55,
        color: '#e6edf3'
      }}>
        <code>{highlightCodeTokens(code)}</code>
      </pre>
    </div>
  );
}

function parseMarkdown(text, isStreaming = false) {
  if (!text || typeof text !== 'string') return [];

  let normalized = text;
  if (isStreaming) {
    const backticks = (normalized.match(/```/g) || []).length;
    if (backticks % 2 === 1) {
      normalized += '\n```';
    }
  }

  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  const blocks = [];
  let lastIndex = 0;
  let match;

  while ((match = codeBlockRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: normalized.substring(lastIndex, match.index) });
    }
    blocks.push({
      type: 'code',
      language: match[1] || 'plaintext',
      code: match[2].trimEnd()
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < normalized.length) {
    blocks.push({ type: 'text', content: normalized.substring(lastIndex) });
  }

  return blocks;
}

function renderFormattedParagraph(para, onCitationClick) {
  if (!para) return null;
  if (/^[-*_]{3,}$/.test(para.trim())) {
    return <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)', margin: '16px 0' }} />;
  }

  const lines = para.split('\n');
  const isTable = lines.length >= 2 && lines[0].includes('|') && lines[1].includes('|') && lines[1].includes('-');

  if (isTable) {
    const splitRow = (row) => row.split('|').map(c => c.trim()).filter((c, i, a) => (i > 0 && i < a.length - 1) || c.length > 0);
    const headerCells = splitRow(lines[0]);
    const bodyRows = lines.slice(2).filter(l => l.includes('|')).map(splitRow);

    return (
      <div style={{ overflowX: 'auto', margin: '14px 0', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ background: 'var(--bg-pill)' }}>
              {headerCells.map((h, i) => (
                <th key={i} style={{ padding: '9px 12px', borderBottom: '1px solid var(--border-medium)', textAlign: 'left', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {renderInlineFormatting(h, onCitationClick)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bodyRows.map((r, ri) => (
              <tr key={ri} style={{ background: ri % 2 === 0 ? 'transparent' : 'var(--bg-card-hover)' }}>
                {r.map((c, ci) => (
                  <td key={ci} style={{ padding: '8px 12px', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}>
                    {renderInlineFormatting(c, onCitationClick)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (lines[0].startsWith('#### ')) {
    return (
      <h4 style={{ fontSize: '14px', fontWeight: 750, margin: '12px 0 4px 0', color: 'var(--text-primary)' }}>
        {renderInlineFormatting(para.replace(/^####\s+/, ''), onCitationClick)}
      </h4>
    );
  }
  if (lines[0].startsWith('### ')) {
    return (
      <h3 style={{ fontSize: '15.5px', fontWeight: 750, margin: '16px 0 6px 0', color: 'var(--text-primary)' }}>
        {renderInlineFormatting(para.replace(/^###\s+/, ''), onCitationClick)}
      </h3>
    );
  }
  if (lines[0].startsWith('## ')) {
    return (
      <h2 style={{ fontSize: '17.5px', fontWeight: 800, margin: '20px 0 8px 0', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle, rgba(255,255,255,0.08))', paddingBottom: '5px' }}>
        {renderInlineFormatting(para.replace(/^##\s+/, ''), onCitationClick)}
      </h2>
    );
  }
  if (lines[0].startsWith('# ')) {
    return (
      <h1 style={{ fontSize: '20px', fontWeight: 850, margin: '20px 0 10px 0', color: 'var(--text-primary)' }}>
        {renderInlineFormatting(para.replace(/^#\s+/, ''), onCitationClick)}
      </h1>
    );
  }

  if (lines[0].startsWith('> ')) {
    return (
      <blockquote style={{
        margin: '12px 0',
        padding: '10px 14px',
        borderLeft: '3px solid #6366f1',
        background: 'rgba(99, 102, 241, 0.08)',
        borderRadius: '0 10px 10px 0',
        color: 'var(--text-secondary)'
      }}>
        {lines.map((l, idx) => (
          <div key={idx}>{renderInlineFormatting(l.replace(/^>\s*/, ''), onCitationClick)}</div>
        ))}
      </blockquote>
    );
  }

  return (
    <div style={{ margin: '8px 0', lineHeight: 1.68 }}>
      {lines.map((line, li) => {
        const trimmed = line.trim();
        const isCheckbox = /^[-*]\s+\[([ xX])\]\s+(.*)/.exec(trimmed);
        const isBullet = !isCheckbox && (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• '));
        const isNumbered = /^\d+\.\s/.test(trimmed);

        if (isCheckbox) {
          const checked = isCheckbox[1].toLowerCase() === 'x';
          return (
            <div key={li} style={{ display: 'flex', gap: '8px', paddingLeft: '6px', margin: '4px 0', alignItems: 'flex-start' }}>
              <span style={{ color: checked ? '#10b981' : 'var(--text-muted)', fontWeight: 700 }}>{checked ? '☑' : '☐'}</span>
              <div style={{ flex: 1 }}>{renderInlineFormatting(isCheckbox[2], onCitationClick)}</div>
            </div>
          );
        }

        if (isBullet) {
          return (
            <div key={li} style={{ display: 'flex', gap: '9px', paddingLeft: '8px', margin: '4px 0' }}>
              <span style={{ color: '#818cf8', fontWeight: 'bold' }}>•</span>
              <div style={{ flex: 1 }}>{renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''), onCitationClick)}</div>
            </div>
          );
        }

        if (isNumbered) {
          const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
          return (
            <div key={li} style={{ display: 'flex', gap: '8px', paddingLeft: '8px', margin: '4px 0' }}>
              <span style={{ color: '#818cf8', fontWeight: 750, minWidth: '18px' }}>{numMatch ? numMatch[1] + '.' : '1.'}</span>
              <div style={{ flex: 1 }}>{renderInlineFormatting(numMatch ? numMatch[2] : line, onCitationClick)}</div>
            </div>
          );
        }

        return (
          <span key={li}>
            {renderInlineFormatting(line, onCitationClick)}
            {li < lines.length - 1 && <br />}
          </span>
        );
      })}
    </div>
  );
}

function renderInlineFormatting(rawText, onCitationClick) {
  if (!rawText) return null;

  const parts = [];
  let lastIdx = 0;
  const tokenRegex = /(\*\*[^*]+\*\*)|(\*[^*\n]+\*)|(~~[^~]+~~)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(\[(\d+)\])/g;
  let m;

  while ((m = tokenRegex.exec(rawText)) !== null) {
    if (m.index > lastIdx) {
      parts.push({ type: 'text', val: rawText.substring(lastIdx, m.index) });
    }

    const token = m[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push({ type: 'bold', val: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push({ type: 'italic', val: token.slice(1, -1) });
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      parts.push({ type: 'strike', val: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push({ type: 'inlineCode', val: token.slice(1, -1) });
    } else if (token.startsWith('[') && token.includes('](')) {
      const linkMatch = token.match(/\[([^\]]+)\]\(([^)]+)\)/);
      parts.push(linkMatch ? { type: 'link', text: linkMatch[1], href: linkMatch[2] } : { type: 'text', val: token });
    } else if (/^\[\d+\]$/.test(token)) {
      parts.push({ type: 'citation', num: token.slice(1, -1) });
    } else {
      parts.push({ type: 'text', val: token });
    }

    lastIdx = m.index + token.length;
  }

  if (lastIdx < rawText.length) {
    parts.push({ type: 'text', val: rawText.substring(lastIdx) });
  }

  return parts.map((part, i) => {
    if (part.type === 'bold') {
      return <strong key={i} style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{part.val}</strong>;
    }
    if (part.type === 'italic') {
      return <em key={i} style={{ color: 'var(--text-secondary)' }}>{part.val}</em>;
    }
    if (part.type === 'strike') {
      return <s key={i} style={{ opacity: 0.7 }}>{part.val}</s>;
    }
    if (part.type === 'inlineCode') {
      return (
        <code key={i} style={{
          background: 'var(--bg-pill)',
          border: '1px solid var(--border-subtle)',
          padding: '2px 6px',
          borderRadius: '5px',
          fontSize: '0.88em',
          fontFamily: 'Consolas, Monaco, monospace',
          color: 'var(--accent-primary, #6366f1)',
          fontWeight: 550
        }}>
          {part.val}
        </code>
      );
    }
    if (part.type === 'link') {
      return (
        <a
          key={i}
          href={part.href}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: 'var(--accent-primary, #4f46e5)',
            textDecoration: 'underline',
            textUnderlineOffset: '2px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '2px'
          }}
        >
          {part.text}
          <ExternalLink size={10} style={{ opacity: 0.7 }} />
        </a>
      );
    }
    if (part.type === 'citation') {
      return (
        <button
          key={i}
          type="button"
          onClick={() => { if (typeof onCitationClick === 'function') onCitationClick(part.num); }}
          style={{
            background: 'rgba(99, 102, 241, 0.14)',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            color: 'var(--accent-primary, #6366f1)',
            borderRadius: '99px',
            fontSize: '10px',
            fontWeight: 700,
            padding: '1px 5px',
            margin: '0 2px',
            cursor: 'pointer',
            lineHeight: 1,
            display: 'inline-block',
            verticalAlign: 'super'
          }}
          title={`View source [${part.num}]`}
        >
          {part.num}
        </button>
      );
    }
    return <span key={i}>{part.val}</span>;
  });
}

const TOOL_UI_META = {
  web_search: { icon: '🔍', label: 'Searching live web', doneLabel: 'Searched web' },
  fetch_webpage: { icon: '🌐', label: 'Reading webpage', doneLabel: 'Read webpage' },
  bangai_workspace: { icon: '⚡', label: 'Checking Bang AI workspace', doneLabel: 'Checked workspace' },
  get_user_studio_context: { icon: '⚡', label: 'Checking Bang AI workspace', doneLabel: 'Checked workspace' },
  bangai_memory: { icon: '🧠', label: 'Updating persistent memory', doneLabel: 'Synced memory' },
  get_chat_memory: { icon: '🧠', label: 'Reading memory profile', doneLabel: 'Loaded memory' },
  manage_chat_memory: { icon: '🧠', label: 'Updating persistent memory', doneLabel: 'Updated memory' },
  bangai_estimate_credits: { icon: '🧮', label: 'Estimating Bang Credits', doneLabel: 'Estimated credits' },
  estimate_credits: { icon: '🧮', label: 'Estimating Bang Credits', doneLabel: 'Estimated credits' },
  bangai_create_short: { icon: '🎬', label: 'Creating 1080p AI Short', doneLabel: 'Queued AI Short' },
  generate_template_short: { icon: '🎬', label: 'Creating 1080p Template Short', doneLabel: 'Queued Template Short' },
  generate_stock_short: { icon: '🎬', label: 'Creating Stock Studio Short', doneLabel: 'Queued Stock Short' },
  bangai_director_video: { icon: '🎥', label: 'Running AI Video Director', doneLabel: 'AI Director action' },
  create_director_video: { icon: '🎥', label: 'Starting AI Video Director', doneLabel: 'Started AI Director' },
  approve_director_video: { icon: '✅', label: 'Updating AI Director stage', doneLabel: 'Updated Director stage' },
  bangai_thumbnail: { icon: '🖼️', label: 'Running Thumbnail Studio', doneLabel: 'Thumbnail Studio' },
  enhance_thumbnail_prompt: { icon: '✨', label: 'Architecting thumbnail prompt', doneLabel: 'Enhanced prompt' },
  craft_thumbnail_from_video: { icon: '🖼️', label: 'Crafting video thumbnail concept', doneLabel: 'Crafted thumbnail concept' },
  generate_thumbnail: { icon: '🖼️', label: 'Generating neural thumbnail', doneLabel: 'Generated thumbnail' },
  attach_thumbnail_to_youtube: { icon: '📌', label: 'Attaching thumbnail to YouTube', doneLabel: 'Attached thumbnail' },
  bangai_audio_preview: { icon: '🎙️', label: 'Synthesizing voice / subtitles', doneLabel: 'Audio / Subtitle preview' },
  preview_voice: { icon: '🎙️', label: 'Synthesizing voice preview', doneLabel: 'Voice preview' },
  preview_subtitle: { icon: '💬', label: 'Rendering subtitle preview', doneLabel: 'Subtitle preview' },
  bangai_publish_and_jobs: { icon: '⚙️', label: 'Executing Bang AI workflow', doneLabel: 'Executed workflow' },
  upload_youtube_video: { icon: '📺', label: 'Publishing video to YouTube', doneLabel: 'Published to YouTube' },
  cancel_job: { icon: '🛑', label: 'Cancelling active job', doneLabel: 'Cancelled job' },
  save_creator_preferences: { icon: '💾', label: 'Saving creator defaults', doneLabel: 'Saved defaults' },
  build_n8n_workflow: { icon: '🔌', label: 'Building n8n workflow JSON', doneLabel: 'Built n8n workflow' },
  prepare_studio_launch: { icon: '🚀', label: 'Preparing Studio Launch', doneLabel: 'Prepared Studio Launch' }
};

function formatToolPhaseLabel(ev) {
  if (!ev) return 'Running tool';
  const sum = ev.summary ? `: ${ev.summary.slice(0, 48)}` : '';
  const meta = TOOL_UI_META[ev.name];
  if (meta) {
    const base = ev.status === 'running' ? meta.label : (meta.doneLabel || meta.label);
    return `${base}${sum}`;
  }
  return `Running ${ev.name}${sum}`;
}

function ResponseGeneratingIndicator({ webSearch = false, reasoning = false, toolEvents = [], compactSkeletonOnly = false }) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => clearInterval(timer);
  }, []);

  const runningTool = Array.isArray(toolEvents)
    ? [...toolEvents].reverse().find(t => t.status === 'running') || toolEvents[toolEvents.length - 1]
    : null;

  const sec = elapsedMs / 1000;
  let phaseLabel = 'Thinking';
  if (runningTool) {
    phaseLabel = runningTool.status === 'running'
      ? formatToolPhaseLabel(runningTool)
      : 'Synthesizing tool results';
  } else if (webSearch) {
    phaseLabel = sec < 1.8 ? 'Searching live web sources' : 'Synthesizing citations & insights';
  } else if (reasoning) {
    phaseLabel = sec < 1.6 ? 'Analyzing your prompt' : sec < 4.5 ? 'Reasoning step by step' : 'Structuring deep answer';
  } else {
    phaseLabel = sec < 1.2 ? 'Thinking' : sec < 3.6 ? 'Generating response' : 'Drafting detailed reply';
  }

  return (
    <div className="bangai-gen-loader" aria-live="polite" aria-label={phaseLabel}>
      {!compactSkeletonOnly && (
        <div className="bangai-gen-header">
          <span className="bangai-gen-orb" aria-hidden="true" />
          <span className="bangai-shimmer-text">{phaseLabel}...</span>
          <span className="bangai-gen-timer">{sec.toFixed(1)}s</span>
        </div>
      )}
      <div className="bangai-skeleton-wrap" aria-hidden="true">
        <div className="bangai-skeleton-line" style={{ width: '84%' }} />
        <div className="bangai-skeleton-line" style={{ width: '96%', animationDelay: '0.16s' }} />
        <div className="bangai-skeleton-line" style={{ width: '58%', animationDelay: '0.32s' }} />
      </div>
    </div>
  );
}

export default function ChatMessageContent({
  content,
  userPrompt = '',
  onCitationClick,
  onOpenPreview = null,
  isStreaming = false,
  webSearch = false,
  reasoning = false,
  toolEvents = [],
  launchCards = [],
  compactSkeletonOnly = false
}) {
  const { cleanText } = stripFollowupFooter(content || '');
  const [exportBusy, setExportBusy] = useState('');
  const hasTools = Array.isArray(toolEvents) && toolEvents.length > 0;
  if (!cleanText && !isStreaming && !hasTools) return null;

  const blocks = parseMarkdown(cleanText, isStreaming);
  const hasExplicitSlidesBlock = blocks.some(b => b.type === 'code' && ['slides', 'pptx', 'deck'].includes(String(b.language || '').toLowerCase()));
  const docArtifacts = !isStreaming ? detectDocumentArtifacts(cleanText, userPrompt) : [];

  return (
    <div className="chat-markdown-content" style={{ fontSize: '14.8px', color: 'var(--text-primary)', wordBreak: 'break-word', lineHeight: 1.68 }}>
      {hasTools && (blocks.length > 0 || !isStreaming) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
          {toolEvents.map((t, ti) => {
            const meta = TOOL_UI_META[t.name];
            const icon = meta?.icon || '⚙️';
            const isErr = t.status !== 'running' && t.ok === false;
            return (
              <span
                key={`${t.name}-${ti}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '3px 9px',
                  borderRadius: '99px',
                  background: isErr ? 'rgba(239, 68, 68, 0.12)' : (t.status === 'running' ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-elevated)'),
                  border: `1px solid ${isErr ? 'rgba(239, 68, 68, 0.35)' : (t.status === 'running' ? 'rgba(99, 102, 241, 0.4)' : 'var(--border-subtle)')}`,
                  color: isErr ? '#f87171' : (t.status === 'running' ? '#818cf8' : 'var(--text-secondary)')
                }}
                title={t.summary || t.name}
              >
                <span>{icon}</span>
                <span>{formatToolPhaseLabel(t)}</span>
                {t.count > 0 && <span style={{ opacity: 0.75 }}>({t.count})</span>}
              </span>
            );
          })}
        </div>
      )}
      {blocks.map((block, idx) => {
        const isLastBlock = idx === blocks.length - 1;
        if (block.type === 'code') {
          const langLower = String(block.language || '').toLowerCase();
          if (langLower === 'slides' || langLower === 'pptx' || langLower === 'deck') {
            return (
              <React.Fragment key={idx}>
                <SlideDeckArtifactCard code={block.code} onOpenPreview={onOpenPreview} />
                {isStreaming && isLastBlock && <span className="streaming-cursor" />}
              </React.Fragment>
            );
          }
          return (
            <React.Fragment key={idx}>
              <CodeBlock code={block.code} language={block.language} onOpenPreview={onOpenPreview} />
              {isStreaming && isLastBlock && <span className="streaming-cursor" />}
            </React.Fragment>
          );
        }
        const paragraphs = block.content.split(/\n\s*\n/);
        return (
          <div key={idx}>
            {paragraphs.map((para, pi) => {
              const isLastPara = isLastBlock && pi === paragraphs.length - 1;
              return (
                <React.Fragment key={pi}>
                  {renderFormattedParagraph(para.trim(), onCitationClick)}
                  {isStreaming && isLastPara && <span className="streaming-cursor" />}
                </React.Fragment>
              );
            })}
          </div>
        );
      })}
      {isStreaming && blocks.length === 0 && (
        <ResponseGeneratingIndicator
          webSearch={webSearch}
          reasoning={reasoning}
          toolEvents={toolEvents}
          compactSkeletonOnly={compactSkeletonOnly}
        />
      )}

      {!isStreaming && Array.isArray(launchCards) && launchCards.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
          {launchCards.map((lc, lci) => {
            const hasMediaPreview = Boolean(lc.imageUrl);
            const idBadge = lc.jobId || lc.threadId || '';
            return (
              <div
                key={`${lc.target || 'card'}-${lci}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 240px' }}>
                  {hasMediaPreview && (
                    <a href={lc.imageUrl} target="_blank" rel="noopener noreferrer" style={{ flexShrink: 0, display: 'block', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                      <img src={lc.imageUrl} alt={lc.title || 'Generated thumbnail'} style={{ width: '68px', height: '42px', objectFit: 'cover', display: 'block' }} />
                    </a>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <span>{hasMediaPreview ? '🖼️' : lc.videoUrl ? '🎬' : lc.audioUrl ? '🎙️' : lc.youtubeUrl ? '📺' : '🚀'} {lc.title || 'Bang AI Studio Action'}</span>
                      {lc.status && (
                        <span style={{ fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '99px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                          {lc.status}
                        </span>
                      )}
                      {lc.creditCost !== null && lc.creditCost !== undefined && (
                        <span style={{ fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '99px', background: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b' }}>
                          {lc.creditCost} credits
                        </span>
                      )}
                    </div>
                    {(lc.prompt || idBadge) && (
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '460px', marginTop: '2px' }}>
                        {lc.prompt || `ID: ${idBadge}`}
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, flexWrap: 'wrap' }}>
                  {lc.youtubeUrl && (
                    <a
                      href={lc.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444', fontSize: '11.5px', fontWeight: 700, textDecoration: 'none' }}
                    >
                      YouTube ↗
                    </a>
                  )}
                  {lc.videoUrl && (
                    <a
                      href={lc.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.16)', border: '1px solid rgba(99, 102, 241, 0.35)', color: '#818cf8', fontSize: '11.5px', fontWeight: 700, textDecoration: 'none' }}
                    >
                      Open Video ↗
                    </a>
                  )}
                  {lc.audioUrl && (
                    <a
                      href={lc.audioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(14, 165, 233, 0.16)', border: '1px solid rgba(14, 165, 233, 0.35)', color: '#38bdf8', fontSize: '11.5px', fontWeight: 700, textDecoration: 'none' }}
                    >
                      Listen ↗
                    </a>
                  )}
                  {lc.imageUrl && !lc.videoUrl && (
                    <a
                      href={lc.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.35)', color: '#f59e0b', fontSize: '11.5px', fontWeight: 700, textDecoration: 'none' }}
                    >
                      Open Image ↗
                    </a>
                  )}
                  {lc.route && (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          if (lc.prompt) sessionStorage.setItem('bangai_prefill_prompt', lc.prompt);
                        } catch {}
                        window.location.hash = lc.route || '#/dashboard';
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #ff5100, #ea580c)',
                        color: '#fff',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Open Studio →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Auto-detected Document & Deliverable Download Strip (.PDF / .PPTX / .DOC / .CSV) */}
      {!isStreaming && docArtifacts.length > 0 && (
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          marginTop: '12px',
          paddingTop: '10px',
          borderTop: '1px solid var(--border-subtle)'
        }}>
          {docArtifacts.filter(a => !(a.kind === 'pptx' && hasExplicitSlidesBlock)).map((art, i) => (
            <div key={art.kind + '-' + i} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {art.kind === 'pptx' && typeof onOpenPreview === 'function' && (
                <button
                  type="button"
                  onClick={() => onOpenPreview({ kind: 'slides', language: 'slides', code: cleanText, deck: art.deck })}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '5px 10px', borderRadius: '8px',
                    background: 'rgba(255, 79, 0, 0.12)', border: '1px solid rgba(255, 79, 0, 0.35)',
                    color: '#ff6a2b', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  <Presentation size={12} />
                  <span>Preview {art.deck?.slides?.length || ''} Slides</span>
                </button>
              )}
              <button
                type="button"
                disabled={exportBusy === art.kind}
                onClick={async () => {
                  setExportBusy(art.kind);
                  try {
                    if (art.kind === 'pdf') {
                      await exportToPdf({ title: art.label, content: art.content });
                    } else if (art.kind === 'pptx') {
                      await exportToPptx({ title: art.label, deck: art.deck });
                    } else if (art.kind === 'doc') {
                      exportToWordDoc({ title: art.label, content: art.content });
                    } else if (art.kind === 'csv') {
                      exportToCsv({ title: 'bang-ai-data', csvData: art.csvData });
                    }
                    logDocumentExportActivity(art.label || 'Bang AI Document', art.kind);
                  } finally {
                    setExportBusy('');
                  }
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 11px',
                  borderRadius: '8px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-medium)',
                  color: 'var(--text-primary)',
                  fontSize: '11.5px',
                  fontWeight: 650,
                  cursor: 'pointer'
                }}
              >
                {art.kind === 'csv' ? <FileSpreadsheet size={12} color="#10b981" /> : art.kind === 'pptx' ? <Presentation size={12} color="#ff4f00" /> : <FileText size={12} color="#38bdf8" />}
                <span>{exportBusy === art.kind ? `Generating .${art.kind.toUpperCase()}...` : `Download .${art.kind.toUpperCase()}`}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
