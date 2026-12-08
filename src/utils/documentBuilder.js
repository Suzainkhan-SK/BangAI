/**
 * Bang AI Client Document & Presentation Builder
 * Generates real downloadable PDF (.pdf), PowerPoint (.pptx), Word (.doc), and CSV (.csv)
 * files directly in the browser using lazy dynamic imports (zero initial bundle overhead).
 */

function sanitizePdfText(str = '') {
  return String(str || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    // Keep standard printable Latin/ASCII range for built-in Helvetica reliability
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

function safeFilename(title = 'bang-ai-document', ext = 'pdf') {
  const slug = String(title || 'bang-ai-document')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 56);
  return `${slug || 'bang-ai-document'}.${ext}`;
}

export function stripDocTagsAndFollowups(markdown = '') {
  return String(markdown || '')
    .replace(/\[\[FOLLOWUPS:\s*[^\]]+\]\]/gi, '')
    .replace(/\[\[BANG_DOC:[^\]]*\]\]/gi, '')
    .trim();
}

/**
 * Extract structured Slide Deck JSON if the AI returned ```slides / ```pptx / [[BANG_SLIDES]]
 * OR convert Markdown headings into presentation slides cleanly.
 */
export function extractPresentationDeck(content = '', fallbackTitle = 'Bang AI Presentation') {
  const raw = String(content || '');

  // 1. Explicit ```slides or ```pptx JSON block
  const fencedMatch = raw.match(/```(?:slides|pptx|deck)\s*\n([\s\S]*?)```/i)
    || raw.match(/\[\[BANG_SLIDES\]\]\s*([\s\S]*?)\[\[\/BANG_SLIDES\]\]/i);

  if (fencedMatch && fencedMatch[1]) {
    try {
      const parsed = JSON.parse(fencedMatch[1].trim());
      if (parsed && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
        return {
          hasExplicitDeck: true,
          title: String(parsed.title || fallbackTitle),
          subtitle: String(parsed.subtitle || 'Generated with Bang AI 5.0'),
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          slides: parsed.slides.map((s, idx) => ({
            id: `slide-${idx + 1}`,
            title: String(s.title || `Slide ${idx + 1}`),
            subtitle: s.subtitle ? String(s.subtitle) : '',
            bullets: Array.isArray(s.bullets) ? s.bullets.map(b => String(b)) : [],
            leftTitle: s.leftTitle ? String(s.leftTitle) : '',
            leftBullets: Array.isArray(s.leftBullets) ? s.leftBullets.map(b => String(b)) : [],
            rightTitle: s.rightTitle ? String(s.rightTitle) : '',
            rightBullets: Array.isArray(s.rightBullets) ? s.rightBullets.map(b => String(b)) : [],
            stat: s.stat ? String(s.stat) : '',
            statLabel: s.statLabel ? String(s.statLabel) : '',
            notes: s.notes ? String(s.notes) : ''
          }))
        };
      }
    } catch (e) {
      // Fall through to heading-based slide extraction
    }
  }

  // 2. Heuristic Markdown Slide / Section extraction
  const cleaned = stripDocTagsAndFollowups(raw);
  const lines = cleaned.split('\n');
  let deckTitle = fallbackTitle;
  const sections = [];
  let current = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('# ')) {
      deckTitle = trimmed.replace(/^#\s+/, '').replace(/\*\*/g, '').trim();
      continue;
    }

    if (/^##\s+/.test(trimmed) || /^###\s+Slide\s*\d*/i.test(trimmed)) {
      if (current) sections.push(current);
      current = {
        id: `slide-${sections.length + 1}`,
        title: trimmed.replace(/^#{2,3}\s+/, '').replace(/\*\*/g, '').trim(),
        subtitle: '',
        bullets: [],
        notes: ''
      };
      continue;
    }

    if (!current) {
      current = {
        id: `slide-${sections.length + 1}`,
        title: deckTitle || 'Executive Summary',
        subtitle: '',
        bullets: [],
        notes: ''
      };
    }

    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const b = trimmed.replace(/^([-*+]|\d+\.)\s+/, '').replace(/\*\*/g, '').trim();
      if (b) current.bullets.push(b);
    } else if (!trimmed.startsWith('```') && !trimmed.startsWith('|---')) {
      const plain = trimmed.replace(/\*\*/g, '').replace(/^\|/, '').replace(/\|$/, '').trim();
      if (plain && current.bullets.length < 7) {
        current.bullets.push(plain);
      }
    }
  }
  if (current) sections.push(current);

  if (sections.length === 0) {
    const chunks = cleaned.split(/\n\s*\n/).filter(Boolean).slice(0, 6);
    chunks.forEach((c, i) => {
      sections.push({
        id: `slide-${i + 1}`,
        title: i === 0 ? deckTitle : `Key Takeaways (${i + 1})`,
        bullets: c.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 6),
        notes: ''
      });
    });
  }

  return {
    hasExplicitDeck: Boolean(fencedMatch),
    title: deckTitle,
    subtitle: 'Generated with Bang AI 5.0',
    theme: 'dark',
    slides: sections.slice(0, 24)
  };
}

/**
 * Extract downloadable CSV table from response if markdown table or ```csv exists.
 */
export function extractCsvData(content = '') {
  const raw = String(content || '');
  const csvBlock = raw.match(/```csv\s*\n([\s\S]*?)```/i);
  if (csvBlock && csvBlock[1]) {
    return csvBlock[1].trim();
  }

  const lines = raw.split('\n');
  const tableLines = [];
  for (const line of lines) {
    if (line.trim().startsWith('|') && line.includes('|')) {
      if (/^\|[\s:-]+\|/.test(line.trim())) continue;
      const cells = line.trim().split('|').slice(1, -1).map(c => `"${c.trim().replace(/"/g, '""')}"`);
      if (cells.length >= 2) tableLines.push(cells.join(','));
    } else if (tableLines.length > 0) {
      break;
    }
  }
  return tableLines.length >= 2 ? tableLines.join('\n') : '';
}

/**
 * Detect whether the user explicitly asked or AI generated a formal downloadable document artifact
 * (PDF, PPTX slides, CSV spreadsheet, or Word report).
 */
export function detectDocumentArtifacts(content = '', userPrompt = '') {
  const lowerContent = String(content || '').toLowerCase();
  const lowerPrompt = String(userPrompt || '').toLowerCase();
  const deck = extractPresentationDeck(content, 'Bang AI Presentation');
  const csvData = extractCsvData(content);

  const artifacts = [];
  const wantsPpt = deck.hasExplicitDeck
    || /\b(ppt|pptx|powerpoint|slide deck|presentation slides)\b/i.test(lowerPrompt)
    || /\bslide\s+1[:\s]/i.test(lowerContent);

  const wantsPdf = /\b(pdf|report|ebook|whitepaper|proposal|invoice|resume|cv|printable)\b/i.test(lowerPrompt)
    || /```pdf\b/i.test(lowerContent);

  const wantsDoc = /\b(word|docx|doc file|google doc|essay|article|contract|letter)\b/i.test(lowerPrompt);

  if (wantsPpt && deck.slides.length >= 1) {
    artifacts.push({
      kind: 'pptx',
      label: deck.title || 'Bang AI Presentation',
      subtitle: `${deck.slides.length} Slide${deck.slides.length === 1 ? '' : 's'} • PowerPoint (.pptx)`,
      deck
    });
  }

  if (wantsPdf) {
    artifacts.push({
      kind: 'pdf',
      label: deck.title && deck.title !== 'Bang AI Presentation' ? deck.title : 'Bang AI Document',
      subtitle: 'Formatted Multi-Page PDF (.pdf)',
      content: stripDocTagsAndFollowups(content)
    });
  }

  if (wantsDoc) {
    artifacts.push({
      kind: 'doc',
      label: deck.title && deck.title !== 'Bang AI Presentation' ? deck.title : 'Bang AI Document',
      subtitle: 'Word Document (.doc)',
      content: stripDocTagsAndFollowups(content)
    });
  }

  if (csvData) {
    artifacts.push({
      kind: 'csv',
      label: 'Structured Data Table',
      subtitle: 'Spreadsheet Compatible (.csv)',
      csvData
    });
  }

  return artifacts;
}

/**
 * Build and download a styled multi-page PDF document using jsPDF.
 */
export async function exportToPdf({ title = 'Bang AI Document', content = '' }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 46;
  const maxWidth = pageWidth - margin * 2;
  let y = 76;

  // Brand top stripe on page 1
  doc.setFillColor(255, 79, 0);
  doc.rect(0, 0, pageWidth, 8, 'F');
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 8, pageWidth, 46, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('BANG AI 5.0', margin, 35);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(new Date().toLocaleDateString(undefined, { dateStyle: 'medium' }), pageWidth - margin, 35, { align: 'right' });

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - 52) {
      doc.addPage();
      doc.setFillColor(255, 79, 0);
      doc.rect(0, 0, pageWidth, 4, 'F');
      y = 48;
    }
  };

  // Document Title
  const cleanTitle = sanitizePdfText(title);
  if (cleanTitle) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    const titleLines = doc.splitTextToSize(cleanTitle, maxWidth);
    doc.text(titleLines, margin, y);
    y += titleLines.length * 22 + 10;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 4, pageWidth - margin, y - 4);
    y += 10;
  }

  // Strip fenced ```slides JSON into readable text if exporting a deck as PDF
  let bodyText = stripDocTagsAndFollowups(content);
  const deck = extractPresentationDeck(bodyText, cleanTitle);
  if (deck.hasExplicitDeck) {
    bodyText = deck.slides.map((s, idx) => (
      `## ${idx + 1}. ${s.title}\n` +
      (s.subtitle ? `${s.subtitle}\n` : '') +
      (s.bullets || []).map(b => `- ${b}`).join('\n') +
      (s.notes ? `\n> Speaker Note: ${s.notes}` : '')
    )).join('\n\n');
  }

  const lines = bodyText.split('\n');
  let inCode = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      y += 4;
      continue;
    }

    if (!trimmed) {
      y += 7;
      continue;
    }

    if (inCode) {
      const codeStr = sanitizePdfText(rawLine);
      if (!codeStr) continue;
      ensureSpace(16);
      doc.setFont('courier', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      const wrapped = doc.splitTextToSize(codeStr, maxWidth - 16);
      for (const wl of wrapped) {
        ensureSpace(13);
        doc.text(wl, margin + 8, y);
        y += 13;
      }
      continue;
    }

    if (/^#{1,3}\s+/.test(trimmed)) {
      const level = trimmed.startsWith('# ') ? 1 : (trimmed.startsWith('## ') ? 2 : 3);
      const heading = sanitizePdfText(trimmed.replace(/^#{1,4}\s+/, ''));
      ensureSpace(level === 1 ? 30 : 24);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(level === 1 ? 15 : (level === 2 ? 13 : 11.5));
      doc.setTextColor(level === 2 ? 255 : 15, level === 2 ? 79 : 23, level === 2 ? 0 : 42);
      const wrapped = doc.splitTextToSize(heading, maxWidth);
      doc.text(wrapped, margin, y);
      y += wrapped.length * (level === 1 ? 20 : 17) + 4;
      continue;
    }

    if (/^\|[\s:-]+\|$/.test(trimmed)) continue;

    if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
      const bulletText = sanitizePdfText(trimmed.replace(/^([-*+]|\d+\.)\s+/, ''));
      const prefix = /^\d+\./.test(trimmed) ? trimmed.match(/^\d+\./)[0] : '•';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(30, 41, 59);
      const wrapped = doc.splitTextToSize(bulletText, maxWidth - 18);
      for (let i = 0; i < wrapped.length; i++) {
        ensureSpace(15);
        if (i === 0) doc.text(prefix === '•' ? '-' : prefix, margin + 4, y);
        doc.text(wrapped[i], margin + 18, y);
        y += 15;
      }
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const quote = sanitizePdfText(trimmed.replace(/^>\s+/, ''));
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      const wrapped = doc.splitTextToSize(quote, maxWidth - 18);
      for (const wl of wrapped) {
        ensureSpace(14);
        doc.setDrawColor(255, 79, 0);
        doc.line(margin + 4, y - 9, margin + 4, y + 3);
        doc.text(wl, margin + 14, y);
        y += 14;
      }
      continue;
    }

    const plain = sanitizePdfText(trimmed.startsWith('|') ? trimmed.replace(/\|/g, '  |  ').trim() : trimmed);
    if (!plain) continue;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(plain, maxWidth);
    for (const wl of wrapped) {
      ensureSpace(15);
      doc.text(wl, margin, y);
      y += 15;
    }
  }

  // Page footers
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Generated by Bang AI  •  Page ${i} of ${pageCount}`, pageWidth / 2, pageHeight - 24, { align: 'center' });
  }

  const filename = safeFilename(cleanTitle, 'pdf');
  doc.save(filename);
  return filename;
}

/**
 * Build and download a real multi-slide PowerPoint (.pptx) deck using PptxGenJS.
 */
export async function exportToPptx({ title = 'Bang AI Presentation', content = '', deck: providedDeck = null }) {
  const mod = await import('pptxgenjs');
  const PptxGenJS = mod.default || mod;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';

  const deck = providedDeck || extractPresentationDeck(content, title);
  const deckTitle = deck.title || title || 'Bang AI Presentation';
  const isLight = deck.theme === 'light';

  const bg = isLight ? 'F8FAFC' : '0B0F19';
  const cardBg = isLight ? 'FFFFFF' : '151C2C';
  const textPrimary = isLight ? '0F172A' : 'F8FAFC';
  const textMuted = isLight ? '475569' : '94A3B8';
  const accent = 'FF4F00';

  // Cover Slide
  const cover = pptx.addSlide();
  cover.background = { color: bg };
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: accent } });
  cover.addShape(pptx.ShapeType.roundRect, { x: 0.9, y: 1.4, w: 1.75, h: 0.4, fill: { color: accent }, rectRadius: 0.08 });
  cover.addText('BANG AI 5.0', { x: 0.9, y: 1.42, w: 1.75, h: 0.36, color: 'FFFFFF', bold: true, fontSize: 12, align: 'center' });
  cover.addText(deckTitle.slice(0, 120), { x: 0.9, y: 2.1, w: 11.4, h: 1.8, color: textPrimary, bold: true, fontSize: 36, fontFace: 'Arial', valign: 'top' });
  cover.addText(deck.subtitle || 'AI-Crafted Executive Presentation', { x: 0.9, y: 4.1, w: 10.5, h: 0.8, color: textMuted, fontSize: 17, fontFace: 'Arial' });
  cover.addText(`Prepared ${new Date().toLocaleDateString()} • ${deck.slides.length} Slides`, { x: 0.9, y: 6.65, w: 10, h: 0.4, color: textMuted, fontSize: 11 });

  // Content Slides
  deck.slides.forEach((s, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: bg };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.08, fill: { color: accent } });

    slide.addText(`${String(idx + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`, {
      x: 11.6, y: 0.32, w: 1.1, h: 0.3, color: accent, fontSize: 11, bold: true, align: 'right'
    });
    slide.addText(String(s.title || `Slide ${idx + 1}`), {
      x: 0.75, y: 0.38, w: 10.7, h: 0.75, color: textPrimary, bold: true, fontSize: 25, fontFace: 'Arial'
    });
    if (s.subtitle) {
      slide.addText(s.subtitle, { x: 0.75, y: 1.05, w: 11.5, h: 0.38, color: textMuted, fontSize: 13.5 });
    }

    const topY = s.subtitle ? 1.55 : 1.32;

    if (Array.isArray(s.leftBullets) && s.leftBullets.length > 0 && Array.isArray(s.rightBullets) && s.rightBullets.length > 0) {
      slide.addShape(pptx.ShapeType.roundRect, { x: 0.75, y: topY, w: 5.7, h: 5.1, fill: { color: cardBg }, rectRadius: 0.12 });
      slide.addShape(pptx.ShapeType.roundRect, { x: 6.85, y: topY, w: 5.7, h: 5.1, fill: { color: cardBg }, rectRadius: 0.12 });
      if (s.leftTitle) slide.addText(s.leftTitle, { x: 1.0, y: topY + 0.25, w: 5.2, h: 0.4, color: accent, bold: true, fontSize: 16 });
      if (s.rightTitle) slide.addText(s.rightTitle, { x: 7.1, y: topY + 0.25, w: 5.2, h: 0.4, color: '38BDF8', bold: true, fontSize: 16 });

      const fmtBullets = (arr) => arr.slice(0, 7).map(b => ({ text: String(b), options: { bullet: true, color: textPrimary, fontSize: 14.5, breakLine: true, paraSpaceAfter: 9 } }));
      slide.addText(fmtBullets(s.leftBullets), { x: 1.0, y: topY + 0.75, w: 5.2, h: 4.1, valign: 'top' });
      slide.addText(fmtBullets(s.rightBullets), { x: 7.1, y: topY + 0.75, w: 5.2, h: 4.1, valign: 'top' });
    } else {
      const hasStat = Boolean(s.stat);
      const boxW = hasStat ? 8.1 : 11.8;
      slide.addShape(pptx.ShapeType.roundRect, { x: 0.75, y: topY, w: boxW, h: 5.1, fill: { color: cardBg }, rectRadius: 0.12 });
      const bulletItems = (s.bullets && s.bullets.length > 0 ? s.bullets : ['Key discussion point']).slice(0, 8).map(b => ({
        text: String(b),
        options: { bullet: { indent: 14 }, color: textPrimary, fontSize: 16, breakLine: true, paraSpaceAfter: 11 }
      }));
      slide.addText(bulletItems, { x: 1.05, y: topY + 0.35, w: boxW - 0.6, h: 4.5, valign: 'top' });

      if (hasStat) {
        slide.addShape(pptx.ShapeType.roundRect, { x: 9.15, y: topY, w: 3.4, h: 5.1, fill: { color: accent }, rectRadius: 0.12 });
        slide.addText(String(s.stat), { x: 9.3, y: topY + 1.4, w: 3.1, h: 1.2, color: 'FFFFFF', bold: true, fontSize: 38, align: 'center' });
        slide.addText(String(s.statLabel || 'Key Highlight'), { x: 9.35, y: topY + 2.75, w: 3.0, h: 1.0, color: 'FFE7DB', fontSize: 14, align: 'center' });
      }
    }

    slide.addText(`${deckTitle}  •  Bang AI`, { x: 0.75, y: 6.95, w: 11.8, h: 0.3, color: textMuted, fontSize: 9.5 });
    if (s.notes) {
      slide.addNotes(s.notes);
    }
  });

  const filename = safeFilename(deckTitle, 'pptx');
  await pptx.writeFile({ fileName: filename });
  return filename;
}

/**
 * Download formatted Word-compatible .doc file directly in the browser.
 */
export function exportToWordDoc({ title = 'Bang AI Document', content = '' }) {
  const clean = stripDocTagsAndFollowups(content);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const htmlLines = clean.split('\n').map((line) => {
    const t = line.trim();
    if (!t) return '<p>&nbsp;</p>';
    if (t.startsWith('# ')) return `<h1 style="color:#0f172a;font-family:Segoe UI,Arial,sans-serif;">${esc(t.slice(2))}</h1>`;
    if (t.startsWith('## ')) return `<h2 style="color:#ff4f00;font-family:Segoe UI,Arial,sans-serif;">${esc(t.slice(3))}</h2>`;
    if (t.startsWith('### ')) return `<h3 style="color:#1e293b;font-family:Segoe UI,Arial,sans-serif;">${esc(t.slice(4))}</h3>`;
    if (/^([-*+]|\d+\.)\s+/.test(t)) return `<li style="margin-bottom:4px;">${esc(t.replace(/^([-*+]|\d+\.)\s+/, ''))}</li>`;
    return `<p style="line-height:1.6;">${esc(t)}</p>`;
  }).join('\n');

  const docHtml = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:Segoe UI,Arial,sans-serif;max-width:740px;margin:32px auto;color:#1e293b;">${htmlLines}</body></html>`;
  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const filename = safeFilename(title, 'doc');
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

/**
 * Download structured CSV spreadsheet.
 */
export function exportToCsv({ title = 'bang-ai-table', csvData = '' }) {
  const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const filename = safeFilename(title, 'csv');
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}
