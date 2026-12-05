// scripts/prerender-docs.mjs
// Runs automatically right after `vite build` so every /docs and /docs/<slug> route
// plus /docs/<slug>.md is served as full readable semantic HTML & Markdown over HTTP
// (fixing external AI web readers like ChatGPT, Claude, Gemini & crawlers) while keeping React hydration!

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DOC_PAGES,
  buildEndpointCodeSnippet,
  exportDocPageToMarkdown,
  exportFullDocsCorpusMarkdown
} from '../src/data/apiDocsCatalog.js';

const ORIGIN = 'https://bangai.netlify.app';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderDocArticleHtml(page) {
  const sidebarNav = DOC_PAGES.map(
    p => `<li><a href="/docs/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a> (<a href="/docs/${escapeHtml(p.slug)}.md">Markdown</a>)</li>`
  ).join('\n');

  const paramsHtml = Array.isArray(page.params) && page.params.length
    ? `<h2>Request Parameters</h2><table><thead><tr><th>Name</th><th>Type</th><th>Required</th><th>Description</th></tr></thead><tbody>${page.params.map(pr => `<tr><td><code>${escapeHtml(pr.name)}</code></td><td>${escapeHtml(pr.type)}</td><td>${pr.required ? 'Yes' : 'No'}</td><td>${escapeHtml(pr.desc)}</td></tr>`).join('')}</tbody></table>`
    : '';

  const guideHtml = (page.guideBlocks || []).map(b => {
    const pHtml = (b.paragraphs || []).map(p => `<p>${escapeHtml(p)}</p>`).join('');
    const tHtml = b.table
      ? `<table><thead><tr>${b.table.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      : '';
    const cHtml = b.codeSnippet ? `<pre><code>${escapeHtml(b.codeSnippet)}</code></pre>` : '';
    return `<section><h2>${escapeHtml(b.title)}</h2>${pHtml}${tHtml}${cHtml}</section>`;
  }).join('\n');

  const curlExample = buildEndpointCodeSnippet({
    language: 'curl',
    method: page.method,
    path: page.endpoint,
    body: page.sampleBody || null,
    apiBase: `${ORIGIN}/api/v1`
  });

  const respHtml = page.responseExample
    ? `<h2>Example Response</h2><pre><code>${escapeHtml(JSON.stringify(page.responseExample, null, 2))}</code></pre>`
    : '';

  return `<main id="bangai-prerendered-doc" style="max-width:900px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif;line-height:1.6;">
  <header>
    <p><a href="/">Bang AI Home</a> · <a href="/docs">Documentation Overview</a> · <a href="/docs/${escapeHtml(page.slug)}.md">View Plaintext Markdown (.md)</a> · <a href="/llms-full.txt">Full LLM Docs</a> · <a href="/mcp">MCP Server</a></p>
    <h1>${escapeHtml(page.title)}</h1>
    <p>${escapeHtml(page.summary)}</p>
    ${page.callout ? `<blockquote>${escapeHtml(page.callout)}</blockquote>` : ''}
    <p><strong>Endpoint:</strong> <code>${escapeHtml(page.method)} ${ORIGIN}/api/v1${escapeHtml(page.endpoint)}</code> | <strong>Scope:</strong> <code>${escapeHtml(page.scope)}</code> | <strong>Availability:</strong> ${escapeHtml(page.tier)}</p>
  </header>
  ${paramsHtml}
  ${guideHtml}
  <section>
    <h2>Example Request (cURL)</h2>
    <pre><code>${escapeHtml(curlExample)}</code></pre>
    ${respHtml}
  </section>
  <nav aria-label="Documentation Pages">
    <h2>All Bang AI Documentation Pages</h2>
    <ul>${sidebarNav}</ul>
  </nav>
</main>`;
}

async function main() {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  const templateHtml = await fs.readFile(indexHtmlPath, 'utf8');
  const docsRoot = path.join(DIST_DIR, 'docs');
  await fs.mkdir(docsRoot, { recursive: true });

  // 1. Write full Markdown corpus at dist/docs.md and fallback dist/llms-full-static.md
  const fullMarkdown = exportFullDocsCorpusMarkdown(ORIGIN);
  await fs.writeFile(path.join(DIST_DIR, 'docs.md'), fullMarkdown, 'utf8');

  // 2. Write every /docs/<slug>.md and pre-rendered HTML /docs/<slug>/index.html
  for (const page of DOC_PAGES) {
    const mdContent = exportDocPageToMarkdown(page, ORIGIN);
    await fs.writeFile(path.join(docsRoot, `${page.slug}.md`), mdContent, 'utf8');

    const htmlTitle = `${escapeHtml(page.title)} — Bang AI Documentation`;
    const htmlDesc = escapeHtml(page.summary);
    const ssrArticle = renderDocArticleHtml(page);

    let pageHtml = templateHtml
      .replace(/<title>.*?<\/title>/i, `<title>${htmlTitle}</title>`)
      .replace(/<meta\s+name="description"[\s\S]*?\/>/i, `<meta name="description" content="${htmlDesc}" />\n    <link rel="alternate" type="text/markdown" href="/docs/${escapeHtml(page.slug)}.md" />`)
      .replace('<div id="root"></div>', `<div id="root">${ssrArticle}</div>`);

    const slugDir = path.join(docsRoot, page.slug);
    await fs.mkdir(slugDir, { recursive: true });
    await fs.writeFile(path.join(slugDir, 'index.html'), pageHtml, 'utf8');

    if (page.slug === 'getting-started') {
      await fs.writeFile(path.join(docsRoot, 'index.html'), pageHtml, 'utf8');
    }
  }

  console.log(`[prerender-docs] Generated ${DOC_PAGES.length} static HTML & Markdown doc pages in dist/docs/`);
}

main().catch(err => {
  console.error('[prerender-docs] Failed:', err);
  process.exit(1);
});
