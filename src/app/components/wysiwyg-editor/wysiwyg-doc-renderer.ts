// DocModel → HTML string for the contenteditable view.
//
// Every editable paragraph is rendered as a <div data-doc-path="…"> so the
// cursor mapper can later resolve a DOM position back to a DocPoint by walking
// up to the nearest [data-doc-path] element and counting inline characters.

import {
  DocModel, BlockNode, ParagraphNode, InlineNode, Mark, NpcBlockNode, HideNode, DivNode, RawBlockNode, GridNode, TableNode, TooltipNode,
} from './wysiwyg-doc-model';

function audioEmbedHtml(url: string, sourceSite?: string): string {
  try {
    switch (sourceSite) {
      case 'soundcloud': {
        const u = new URL(url);
        if (u.hostname === 'soundcloud.com' || u.hostname === 'www.soundcloud.com') {
          const embed = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23ff5500&auto_play=false`;
          return `<iframe src="${esc(embed)}" width="100%" height="166" frameborder="0" allow="autoplay" loading="lazy"></iframe>`;
        }
        break;
      }
      case 'spotify': {
        const u = new URL(url);
        if (u.hostname === 'open.spotify.com') {
          const embedPath = u.pathname.replace(/^\/(track|album|playlist|episode)\//, '/embed/$1/');
          const embed = `https://open.spotify.com${embedPath}`;
          return `<iframe src="${esc(embed)}" width="100%" height="152" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
        }
        break;
      }
      case 'archive': {
        const u = new URL(url);
        if (u.hostname === 'archive.org') {
          const m = u.pathname.match(/^\/(details|download)\/(.+)/);
          if (m) {
            const embed = `https://archive.org/embed/${m[2]}`;
            return `<iframe src="${esc(embed)}" width="100%" height="60" frameborder="0" loading="lazy"></iframe>`;
          }
        }
        break;
      }
    }
  } catch { /* fall through */ }
  return `<audio controls src="${esc(safeSrc(url))}" style="width:100%"></audio>`;
}

function youtubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    let id: string | null = null;
    if (u.hostname === 'youtu.be') {
      id = u.pathname.slice(1).split('?')[0];
    } else if (u.hostname.includes('youtube.com')) {
      if (u.pathname === '/watch') {
        id = u.searchParams.get('v');
      } else if (u.pathname.startsWith('/embed/')) {
        id = u.pathname.slice('/embed/'.length).split('?')[0];
      }
    }
    return id ? `https://www.youtube.com/embed/${id}` : null;
  } catch {
    return null;
  }
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function renderDoc(doc: DocModel): string {
  return doc.children.map((block, i) => renderBlock(block, i)).join('');
}

// ─── Block rendering ─────────────────────────────────────────────────────────

export function renderBlock(block: BlockNode, blockIdx: number): string {
  switch (block.type) {
    case 'paragraph':
      return renderPara(block, [blockIdx]);

    case 'align':
      return block.children
        .map((child, pi) =>
          child.type === 'paragraph'
            ? renderPara(child, [blockIdx, pi], block.align)
            : renderBlockStatic(child)
        )
        .join('');

    case 'code': {
      const escaped = escCode(block.text);
      // <pre> preserves \n visually (white-space:pre) — no <br> needed.
      return `<div class="wysiwyg-code" data-doc-path="${blockIdx}"><pre>${escaped}</pre></div>`;
    }

    case 'quote': {
      const authorAttr = block.author ? ` data-author="${esc(block.author)}"` : '';
      const userAttr   = block.userId !== undefined ? ` data-user-id="${block.userId}"` : '';
      const inner = block.children
        .map((child, pi) =>
          child.type === 'paragraph'
            ? renderPara(child, [blockIdx, pi])
            : renderBlockStatic(child)
        )
        .join('');
      return `<blockquote${authorAttr}${userAttr} data-doc-path="${blockIdx}">${inner}</blockquote>`;
    }

    case 'spoiler': {
      const title = esc(block.title ?? 'Spoiler');
      const inner = block.children
        .map((child, pi) =>
          child.type === 'paragraph' ? renderPara(child, [blockIdx, pi]) : renderBlockStatic(child)
        )
        .join('');
      return (
        `<div class="wysiwyg-spoiler" data-doc-path="${blockIdx}">` +
          `<div class="wysiwyg-spoiler-header">${title}</div>` +
          `<div class="wysiwyg-spoiler-content">${inner}</div>` +
        `</div>`
      );
    }

    case 'video': {
      const embedUrl = youtubeEmbedUrl(block.url);
      if (!embedUrl) return `<div class="wysiwyg-video" contenteditable="false"></div>`;
      return `<div class="wysiwyg-video" contenteditable="false"><iframe src="${esc(embedUrl)}" width="560" height="315" frameborder="0" allowfullscreen loading="lazy"></iframe></div>`;
    }

    case 'audio':
      return `<div class="wysiwyg-audio" contenteditable="false">${audioEmbedHtml(block.url, block.sourceSite)}</div>`;

    case 'npc-block':
      return renderNpcBlock(block, blockIdx);

    case 'hide':
      return renderHideBlock(block, blockIdx);

    case 'grid':
      return renderGrid(block, blockIdx);

    case 'table':
      return renderTable(block, blockIdx);

    case 'div': {
      const classAttr = block.className ? `wysiwyg-div ${esc(block.className)}` : 'wysiwyg-div';
      const idAttr    = block.id    ? ` id="${esc(block.id)}"`      : '';
      const styleAttr = block.style ? ` style="${esc(block.style)}"` : '';
      const inner = block.children
        .map((child, pi) =>
          child.type === 'paragraph' ? renderPara(child, [blockIdx, pi]) : renderBlockStatic(child)
        )
        .join('');
      return `<div class="${classAttr}"${idAttr}${styleAttr} data-doc-path="${blockIdx}">${inner}</div>`;
    }

    case 'raw':
      return renderRawBlock(block);

    case 'tooltip':
      return renderTooltip(block, (para, cell, j) => renderPara(para, [blockIdx, cell, j]), ` data-doc-path="${blockIdx}"`);
  }
}

// Styles are inline: component styles don't reach this innerHTML, and forum CSS files aren't updated on deploy.
const TOOLTIP_BOX_STYLE   = 'border:1px dashed #999;border-radius:4px;padding:4px 8px;margin:4px 0';
const TOOLTIP_LABEL_STYLE = 'font-size:0.8em;opacity:0.7;user-select:none';
const TOOLTIP_DESC_STYLE  = 'border-top:1px dashed #ccc;margin-top:4px;padding-top:4px';

// [tooltip] box: a label, the visible text and the tooltip text. renderCellPara renders each
// paragraph (editable with a doc path, or static when nested).
function renderTooltip(
  block: TooltipNode,
  renderCellPara: (para: ParagraphNode, cell: number, j: number) => string,
  pathAttr = '',
): string {
  const cell = (i: number) => block.children[i]
    .map((b, j) => b.type === 'paragraph' ? renderCellPara(b, i, j) : renderBlockStatic(b))
    .join('');
  const label = (text: string) => `<div contenteditable="false" style="${TOOLTIP_LABEL_STYLE}">${esc(text)}</div>`;
  return (
    `<div class="wysiwyg-tooltip"${pathAttr} style="${TOOLTIP_BOX_STYLE}">` +
      label($localize`:@@postform.tooltipText:Visible text`) +
      `<div class="wysiwyg-tooltip-content">${cell(0)}</div>` +
      `<div class="wysiwyg-tooltip-description" style="${TOOLTIP_DESC_STYLE}">` +
        label($localize`:@@postform.tooltipDescription:Tooltip text`) +
        cell(1) +
      `</div>` +
    `</div>`
  );
}

function renderNpcBlock(block: NpcBlockNode, blockIdx: number): string {
  const header = renderNpcHeader(block);
  const inner = block.children.map((child, pi) =>
    child.type === 'paragraph' ? renderPara(child, [blockIdx, pi]) : renderBlockStatic(child)
  ).join('');
  return (
    `<div class="wysiwyg-npc-block" data-doc-path="${blockIdx}">` +
      `<div class="wysiwyg-npc-header" contenteditable="false">${header}</div>` +
      `<div class="wysiwyg-npc-body">${inner}</div>` +
    `</div>`
  );
}

function renderNpcHeader(block: NpcBlockNode): string {
  if (block.npcs && block.npcs.length > 0) {
    return block.npcs.map(npc => {
      const avatar = npc.avatar
        ? `<img class="wysiwyg-npc-avatar" src="${esc(safeSrc(npc.avatar))}" alt="${esc(npc.name)}">`
        : `<span class="wysiwyg-npc-avatar wysiwyg-npc-avatar--placeholder"></span>`;
      return `<a class="wysiwyg-npc-link" href="/npc/${npc.id}" target="_blank">${avatar}<span class="wysiwyg-npc-name">${esc(npc.name)}</span></a>`;
    }).join('');
  }
  return esc(block.npcIds.length > 0 ? `NPC: ${block.npcIds.join(', ')}` : 'NPC block');
}

function renderGrid(block: GridNode, blockIdx: number): string {
  const cols = block.columns;
  const style = `display:grid;grid-template-columns:repeat(${cols},1fr)`;
  const cells = block.children.map((cellBlocks, i) => {
    const { col, colSpan } = block.cellMeta[i];
    const cellStyle = `grid-column:${col}/span ${colSpan};min-width:0`;
    const content = cellBlocks.map((b, j) =>
      b.type === 'paragraph' ? renderPara(b, [blockIdx, i, j]) : renderBlockStatic(b)
    ).join('');
    return `<div class="wysiwyg-grid-item" style="${cellStyle}">${content}</div>`;
  }).join('');
  return `<div class="wysiwyg-grid" data-doc-path="${blockIdx}" style="${style}">${cells}</div>`;
}

function renderTable(block: TableNode, blockIdx: number): string {
  let html = `<table class="wysiwyg-table" data-doc-path="${blockIdx}"><tbody>`;
  let rowOpen = false;
  for (let i = 0; i < block.children.length; i++) {
    const { colSpan, rowSpan, isFirstInRow } = block.cellMeta[i];
    if (isFirstInRow) {
      if (rowOpen) html += '</tr>';
      html += '<tr>';
      rowOpen = true;
    }
    let attrs = '';
    if (colSpan > 1) attrs += ` colspan="${colSpan}"`;
    if (rowSpan > 1) attrs += ` rowspan="${rowSpan}"`;
    const content = block.children[i].map((b, j) =>
      b.type === 'paragraph' ? renderPara(b, [blockIdx, i, j]) : renderBlockStatic(b)
    ).join('');
    html += `<td${attrs}>${content}</td>`;
  }
  if (rowOpen) html += '</tr>';
  html += '</tbody></table>';
  return html;
}

function renderRawBlock(block: RawBlockNode): string {
  return `<div class="wysiwyg-raw-block" contenteditable="false">[${esc(block.tag)}]</div>`;
}

function renderHideBlock(block: HideNode, blockIdx: number): string {
  const header = renderHideHeader(block);
  const inner = block.children.map((child, pi) =>
    child.type === 'paragraph' ? renderPara(child, [blockIdx, pi]) : renderBlockStatic(child)
  ).join('');
  return (
    `<div class="wysiwyg-hide" data-doc-path="${blockIdx}">` +
      `<div class="wysiwyg-hide-header" contenteditable="false">${header}</div>` +
      `<div class="wysiwyg-hide-body">${inner}</div>` +
    `</div>`
  );
}

function renderHideHeader(block: HideNode): string {
  const prefix = 'Visible to: ';
  if (block.users && block.users.length > 0) {
    const links = block.users.map(u =>
      `<a class="wysiwyg-hide-user-link" href="/profile/${u.id}" target="_blank">${esc(u.username)}</a>`
    ).join(', ');
    return esc(prefix) + links;
  }
  if (block.userIds.length > 0) return esc(`${prefix}${block.userIds.join(', ')}`);
  return esc('Hidden');
}

// ─── Paragraph rendering ─────────────────────────────────────────────────────

function renderPara(para: ParagraphNode, path: number[], align?: string): string {
  const pathAttr  = ` data-doc-path="${path.join(',')}"`;
  const styleAttr = align ? ` style="text-align:${align}"` : '';
  // An empty paragraph needs a <br> so the browser gives it height and lets
  // the cursor enter it.
  const content = para.children.length > 0
    ? para.children.map(renderInline).join('')
    : '<br>';
  return `<div${pathAttr}${styleAttr}>${content}</div>`;
}

// Render a block without data-doc-path attributes so the cursor system cannot
// enter it.  Used for nested quote/spoiler/code blocks inside an outer quote.
function renderBlockStatic(block: BlockNode): string {
  const renderParaStatic = (p: ParagraphNode) => {
    const content = p.children.length > 0 ? p.children.map(renderInline).join('') : '<br>';
    return `<div>${content}</div>`;
  };
  switch (block.type) {
    case 'paragraph':
      return renderParaStatic(block);
    case 'quote': {
      const authorAttr = block.author ? ` data-author="${esc(block.author)}"` : '';
      const userAttr   = block.userId !== undefined ? ` data-user-id="${block.userId}"` : '';
      const inner = block.children.map(c =>
        c.type === 'paragraph' ? renderParaStatic(c) : renderBlockStatic(c)
      ).join('');
      return `<blockquote${authorAttr}${userAttr}>${inner}</blockquote>`;
    }
    case 'code':
      return `<div class="wysiwyg-code"><pre>${escCode(block.text)}</pre></div>`;
    case 'spoiler': {
      const title = esc(block.title ?? 'Spoiler');
      const inner = block.children.map(c =>
        c.type === 'paragraph' ? renderParaStatic(c) : renderBlockStatic(c)
      ).join('');
      return `<div class="wysiwyg-spoiler"><div class="wysiwyg-spoiler-header">${title}</div><div class="wysiwyg-spoiler-content">${inner}</div></div>`;
    }
    case 'align': {
      return block.children.map(b => {
        if (b.type !== 'paragraph') return renderBlockStatic(b);
        const content = b.children.length > 0 ? b.children.map(renderInline).join('') : '<br>';
        return `<div style="text-align:${block.align}">${content}</div>`;
      }).join('');
    }
    case 'video': {
      const embedUrl = youtubeEmbedUrl(block.url);
      if (!embedUrl) return `<div class="wysiwyg-video" contenteditable="false"></div>`;
      return `<div class="wysiwyg-video" contenteditable="false"><iframe src="${esc(embedUrl)}" width="560" height="315" frameborder="0" allowfullscreen loading="lazy"></iframe></div>`;
    }

    case 'audio':
      return `<div class="wysiwyg-audio" contenteditable="false">${audioEmbedHtml(block.url, block.sourceSite)}</div>`;
    case 'npc-block': {
      const header = renderNpcHeader(block);
      const inner = block.children.map(b =>
        b.type === 'paragraph' ? renderParaStatic(b) : renderBlockStatic(b)
      ).join('');
      return (
        `<div class="wysiwyg-npc-block">` +
          `<div class="wysiwyg-npc-header" contenteditable="false">${header}</div>` +
          `<div class="wysiwyg-npc-body">${inner}</div>` +
        `</div>`
      );
    }
    case 'hide': {
      const header = renderHideHeader(block);
      const inner = block.children.map(b =>
        b.type === 'paragraph' ? renderParaStatic(b) : renderBlockStatic(b)
      ).join('');
      return (
        `<div class="wysiwyg-hide">` +
          `<div class="wysiwyg-hide-header" contenteditable="false">${header}</div>` +
          `<div class="wysiwyg-hide-body">${inner}</div>` +
        `</div>`
      );
    }
    case 'div': {
      const classAttr = block.className ? `wysiwyg-div ${esc(block.className)}` : 'wysiwyg-div';
      const idAttr    = block.id    ? ` id="${esc(block.id)}"`      : '';
      const styleAttr = block.style ? ` style="${esc(block.style)}"` : '';
      const inner = block.children.map(b =>
        b.type === 'paragraph' ? renderParaStatic(b) : renderBlockStatic(b)
      ).join('');
      return `<div class="${classAttr}"${idAttr}${styleAttr}>${inner}</div>`;
    }
    case 'tooltip':
      return renderTooltip(block, renderParaStatic);
    case 'grid': {
      const cols = block.columns;
      const style = `display:grid;grid-template-columns:repeat(${cols},1fr)`;
      const cells = block.children.map((cellBlocks, i) => {
        const { col, colSpan } = block.cellMeta[i];
        const cellStyle = `grid-column:${col}/span ${colSpan};min-width:0`;
        const content = cellBlocks.map(b =>
          b.type === 'paragraph' ? renderParaStatic(b) : renderBlockStatic(b)
        ).join('');
        return `<div class="wysiwyg-grid-item" style="${cellStyle}">${content}</div>`;
      }).join('');
      return `<div class="wysiwyg-grid" style="${style}">${cells}</div>`;
    }
    case 'table': {
      let html = '<table class="wysiwyg-table"><tbody>';
      let rowOpen = false;
      for (let i = 0; i < block.children.length; i++) {
        const { colSpan, rowSpan, isFirstInRow } = block.cellMeta[i];
        if (isFirstInRow) {
          if (rowOpen) html += '</tr>';
          html += '<tr>';
          rowOpen = true;
        }
        let attrs = '';
        if (colSpan > 1) attrs += ` colspan="${colSpan}"`;
        if (rowSpan > 1) attrs += ` rowspan="${rowSpan}"`;
        const content = block.children[i].map(b =>
          b.type === 'paragraph' ? renderParaStatic(b) : renderBlockStatic(b)
        ).join('');
        html += `<td${attrs}>${content}</td>`;
      }
      if (rowOpen) html += '</tr>';
      html += '</tbody></table>';
      return html;
    }
    case 'raw':
      return renderRawBlock(block);
  }
  return '';
}

// ─── Inline rendering ────────────────────────────────────────────────────────

// Outermost mark in the rendered HTML is the first entry in this list;
// it is applied last in the wrapping loop (innermost gets wrapped first).
const MARK_ORDER: Mark['type'][] = [
  'size', 'color', 'font', 'link', 'bold', 'italic', 'underline', 'strike',
];

function renderInline(node: InlineNode): string {
  if (node.type === 'img') return `<img src="${esc(safeSrc(node.src))}">`;
  if (!node.text) return '';

  const orderOf = (m: Mark): number => {
    const i = MARK_ORDER.indexOf(m.type);
    return i === -1 ? MARK_ORDER.length : i;
  };
  const sorted = [...node.marks].sort((a, b) => orderOf(a) - orderOf(b));

  let html = esc(node.text);
  for (let i = sorted.length - 1; i >= 0; i--) html = wrapMark(html, sorted[i]);
  return html;
}

function wrapMark(content: string, mark: Mark): string {
  switch (mark.type) {
    case 'bold':      return `<b>${content}</b>`;
    case 'italic':    return `<i>${content}</i>`;
    case 'underline': return `<u>${content}</u>`;
    case 'strike':    return `<s>${content}</s>`;
    case 'color':     return `<span style="color:${esc(mark.value)}">${content}</span>`;
    case 'font':      return `<span style="font-family:${esc(mark.value)}">${content}</span>`;
    // data-user-font-size marks this as intentionally set (not a Chrome artefact)
    case 'size':      return `<span style="font-size:${mark.value}px" data-user-font-size="true">${content}</span>`;
    case 'link':      return `<a href="${esc(safeSrc(mark.href))}">${content}</a>`;
  }
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Escape code content — same as esc() but without the quote rule since it
// lives inside a <pre>, not inside an attribute.
function escCode(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Reject javascript: / data: URLs to prevent XSS through [url] and [img] tags.
function safeSrc(href: string): string {
  const lower = href.trim().toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:')) return '#';
  return href;
}
