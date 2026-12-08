// BB code ↔ DocModel
//
// parseBbCode  : string → DocModel
// serializeDoc : DocModel → string

import {
  DocModel, BlockNode, ParagraphNode, AlignBlock, QuoteNode, CodeNode, SpoilerNode, VideoNode, AudioNode, NpcBlockNode, HideNode, DivNode, RawBlockNode, GridNode, TableNode, GridItemMeta, TableCellMeta,
  InlineNode, TextNode, Mark,
} from './wysiwyg-doc-model';

// ─── Parser ──────────────────────────────────────────────────────────────────

export function parseBbCode(bb: string): DocModel {
  const children = parseBlocks(bb);
  // Always keep at least one paragraph so the editor has a cursor target.
  return { children: children.length > 0 ? children : [{ type: 'paragraph', children: [] }] };
}

// Find the closing tag that balances the opening already consumed, handling
// same-tag nesting (e.g. [quote] inside [quote]).  Returns the index of the
// matching [/tag] or -1 if unbalanced.
function findMatchingClose(text: string, tag: string, from: number): number {
  const lower      = text.toLowerCase();
  const openPrefix = `[${tag}`;
  const closeTag   = `[/${tag}]`;
  let depth = 1;
  let pos   = from;

  while (pos < lower.length) {
    const nextOpen  = lower.indexOf(openPrefix, pos);
    const nextClose = lower.indexOf(closeTag, pos);

    if (nextClose === -1) return -1;

    const ch = lower[nextOpen + openPrefix.length];
    const isValidOpen =
      nextOpen !== -1 &&
      nextOpen < nextClose &&
      (ch === ']' || ch === '=' || ch === ' ');

    if (isValidOpen) {
      depth++;
      pos = nextOpen + openPrefix.length;
    } else {
      depth--;
      if (depth === 0) return nextClose;
      pos = nextClose + closeTag.length;
    }
  }

  return -1;
}

// [start, end) of each top-level [tooltip]…[/tooltip]. Line breaks and block-looking tags
// inside a tooltip belong to it, so block and line splitting must not cut through these.
function tooltipRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  const open = /\[tooltip\]/gi;
  let m: RegExpExecArray | null;
  while ((m = open.exec(text)) !== null) {
    const ci = findMatchingClose(text, 'tooltip', m.index + m[0].length);
    if (ci === -1) break;
    const end = ci + '[/tooltip]'.length;
    ranges.push([m.index, end]);
    open.lastIndex = end;
  }
  return ranges;
}

const insideRange = (ranges: [number, number][], i: number) => ranges.some(([s, e]) => i > s && i < e);

function parseGridContent(content: string, columns: number): GridNode {
  const re = /\[grid-item\b([^\]]*)\]/gi;
  let m: RegExpExecArray | null;
  const cellMeta: GridItemMeta[] = [];
  const children: BlockNode[][] = [];

  while ((m = re.exec(content)) !== null) {
    const attrStr = m[1];
    const colM    = attrStr.match(/\bcol="(\d+)"/i);
    const spanM   = attrStr.match(/\bcol-span="(\d+)"/i);
    const col     = colM  ? parseInt(colM[1])  : 1;
    const colSpan = spanM ? parseInt(spanM[1]) : 1;

    const after    = m.index + m[0].length;
    const closeIdx = content.toLowerCase().indexOf('[/grid-item]', after);
    if (closeIdx === -1) continue;

    const raw    = content.slice(after, closeIdx).replace(/^\n+|\n+$/, '');
    const blocks = raw ? parseBlocks(raw) : [{ type: 'paragraph' as const, children: [] }];
    cellMeta.push({ col, colSpan });
    children.push(blocks);
  }

  if (children.length === 0) {
    cellMeta.push({ col: 1, colSpan: 1 });
    children.push([{ type: 'paragraph', children: [] }]);
  }

  return { type: 'grid', columns, cellMeta, children };
}

function parseTableContent(content: string): TableNode {
  const cellMeta: TableCellMeta[] = [];
  const children: BlockNode[][] = [];
  const trRe = /\[tr\]([\s\S]*?)\[\/tr\]/gi;
  let trMatch: RegExpExecArray | null;

  while ((trMatch = trRe.exec(content)) !== null) {
    const rowContent = trMatch[1];
    let isFirstInRow = true;
    const tdRe = /\[td\b([^\]]*)\]([\s\S]*?)\[\/td\]/gi;
    let tdMatch: RegExpExecArray | null;

    while ((tdMatch = tdRe.exec(rowContent)) !== null) {
      const attrStr  = tdMatch[1];
      const colSpanM = attrStr.match(/\bcolspan="(\d+)"/i);
      const rowSpanM = attrStr.match(/\browspan="(\d+)"/i);
      const colSpan  = colSpanM ? parseInt(colSpanM[1]) : 1;
      const rowSpan  = rowSpanM ? parseInt(rowSpanM[1]) : 1;
      const raw      = tdMatch[2].replace(/^\n+|\n+$/, '');
      const blocks   = raw ? parseBlocks(raw) : [{ type: 'paragraph' as const, children: [] }];
      cellMeta.push({ colSpan, rowSpan, isFirstInRow });
      children.push(blocks);
      isFirstInRow = false;
    }
  }

  if (children.length === 0) {
    cellMeta.push({ colSpan: 1, rowSpan: 1, isFirstInRow: true });
    children.push([{ type: 'paragraph', children: [] }]);
  }

  return { type: 'table', cellMeta, children };
}

function parseBlocks(text: string): BlockNode[] {
  const result: BlockNode[] = [];
  // Matches the opening tag of every block-level construct.
  const blockOpen = /\[code\]|\[quote(?:=[^\]]*)?\]|\[spoiler(?:=[^\]]*)?\]|\[center\]|\[right\]|\[left\]|\[video\]|\[audio(?:\s[^\]]+)?\]|\[npc-block\]|\[hide(?:\s[^\]]+)?\]|\[table\]|\[grid(?:\s[^\]]+)?\]|\[div\b[^\]]*\]/gi;
  let pos = 0;
  const tooltips = tooltipRanges(text);

  let m: RegExpExecArray | null;
  while ((m = blockOpen.exec(text)) !== null) {
    const tooltip = tooltips.find(([s, e]) => m!.index > s && m!.index < e);
    if (tooltip) {
      blockOpen.lastIndex = tooltip[1];
      continue;
    }
    // Inline/paragraph content before this block tag → plain paragraphs.
    // Strip one trailing \n: serializeBlock always appends \n as a block
    // separator, so that \n is structural, not a user-visible empty line.
    // We still call paraLines even when the stripped result is '' so that a
    // genuinely empty paragraph (blank line before the block) is preserved.
    if (m.index > pos) {
      const before = text.slice(pos, m.index).replace(/\n$/, '');
      result.push(...paraLines(before));
    }

    const tag   = (m[0].match(/\[([a-z][a-z0-9-]*)/) ?? [])[1]?.toLowerCase() ?? '';
    const attr  = (m[0].match(/\[(?:\w+)=([^\]]*)\]/) ?? [])[1];
    const close = `[/${tag}]`;
    const after = m.index + m[0].length;
    const ci    = findMatchingClose(text, tag, after);

    if (ci === -1) {
      // Unclosed tag — skip it
      pos = after;
      blockOpen.lastIndex = after;
      continue;
    }

    // Trim leading/trailing newlines so block content doesn't produce ghost paragraphs
    const content = text.slice(after, ci).replace(/^\n+|\n+$/, '');
    pos = ci + close.length;
    // Consume the one trailing \n that serializeBlock appends as a separator.
    // Leaving it in would make the next paraLines() call produce a spurious
    // empty paragraph at the start of whatever follows this block.
    if (pos < text.length && text[pos] === '\n') pos++;
    blockOpen.lastIndex = pos;

    switch (tag) {
      case 'code':
        result.push({ type: 'code', text: content });
        break;
      case 'quote': {
        let author = attr;
        let userId: number | undefined;
        if (attr) {
          const m2 = attr.match(/^(.*?)\s+user-id=(\d+)$/);
          if (m2) { author = m2[1]; userId = parseInt(m2[2], 10); }
        }
        result.push({ type: 'quote', author, userId, children: parseBlocks(content) });
        break;
      }
      case 'spoiler':
        result.push({ type: 'spoiler', title: attr, children: parseBlocks(content) });
        break;
      case 'video':
        result.push({ type: 'video', url: content } as VideoNode);
        break;
      case 'audio': {
        const ssMatch = m[0].match(/source_site=(\w+)/);
        result.push({ type: 'audio', url: content, sourceSite: ssMatch?.[1] } as AudioNode);
        break;
      }
      case 'center':
      case 'right':
      case 'left':
        result.push({ type: 'align', align: tag as AlignBlock['align'], children: parseBlocks(content) });
        break;
      case 'npc-block':
        result.push(parseNpcBlock(content));
        break;
      case 'hide': {
        const usersMatch = m[0].match(/\busers=([\d,]+)/);
        const userIds = usersMatch ? usersMatch[1].split(',').map(Number).filter(n => !isNaN(n) && n > 0) : [];
        result.push({ type: 'hide', userIds, children: parseBlocks(content) } as HideNode);
        break;
      }
      case 'div': {
        const idM    = m[0].match(/\bid="([^"]*)"/i);
        const classM = m[0].match(/\bclass="([^"]*)"/i);
        const styleM = m[0].match(/\bstyle="([^"]*)"/i);
        result.push({
          type: 'div',
          ...(idM    && { id:        idM[1]    }),
          ...(classM && { className: classM[1] }),
          ...(styleM && { style:     styleM[1] }),
          children: parseBlocks(content),
        } as DivNode);
        break;
      }
      case 'table':
        result.push(parseTableContent(content));
        break;
      case 'grid': {
        const colsM = m[0].match(/columns="(\d+)"/i);
        const cols  = colsM ? parseInt(colsM[1]) : 1;
        result.push(parseGridContent(content, cols));
        break;
      }
    }
  }

  if (pos < text.length) {
    result.push(...paraLines(text.slice(pos)));
  }

  return result;
}

function parseNpcBlock(content: string): NpcBlockNode {
  const npcIds: number[] = [];
  const headerMatch = content.match(/\[npc-header\]([\s\S]*?)\[\/npc-header\]/i);
  if (headerMatch) {
    const re = /\[npc\s+id=(\d+)\]/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(headerMatch[1])) !== null) npcIds.push(parseInt(m[1], 10));
  }
  const bodyMatch = content.match(/\[npc-body\]([\s\S]*?)\[\/npc-body\]/i);
  const bodyText = bodyMatch ? bodyMatch[1].replace(/^\n+|\n+$/, '') : '';
  const children = bodyText ? parseBlocks(bodyText) : [{ type: 'paragraph' as const, children: [] }];
  return { type: 'npc-block', npcIds, children };
}

// Split raw text on newlines → ParagraphNode[]
function paraLines(text: string): ParagraphNode[] {
  if (!text) return [{ type: 'paragraph', children: [] }];
  return splitLines(text).map(line => ({ type: 'paragraph', children: parseInline(line) }));
}

// Splits on line breaks outside tooltips.
function splitLines(text: string): string[] {
  const tooltips = tooltipRanges(text);
  const lines: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n' && !insideRange(tooltips, i)) {
      lines.push(text.slice(start, i));
      start = i + 1;
    }
  }
  lines.push(text.slice(start));
  return lines;
}

// Inner BB code of the first [name]…[/name] of a tooltip, ignoring nested tooltips;
// line breaks right inside the part tags are dropped (as on the backend).
function tooltipPart(inner: string, name: 'content' | 'description'): string | undefined {
  const nested = tooltipRanges(inner);
  const lower = inner.toLowerCase();
  const open = `[${name}]`;
  let i = lower.indexOf(open);
  while (i !== -1 && insideRange(nested, i)) i = lower.indexOf(open, i + 1);
  if (i === -1) return undefined;
  const after = i + open.length;
  const ci = findMatchingClose(inner, name, after);
  return inner.slice(after, ci === -1 ? undefined : ci).replace(/^[\r\n]+|[\r\n]+$/g, '');
}

// [tooltip] → the [content] as inline nodes carrying a tooltip mark. Content is a single line in
// the editor, so its inner line breaks become spaces. A nested tooltip keeps its own mark.
function parseTooltip(inner: string, outerMarks: Mark[]): InlineNode[] {
  const content = tooltipPart(inner, 'content');
  if (content === undefined) return [];
  const description = tooltipPart(inner, 'description') ?? '';
  const tooltip: Mark | null = description.trim() ? { type: 'tooltip', description } : null;
  return parseInline(content.replace(/\r?\n/g, ' ')).map(node => {
    if (node.type !== 'text') return node;
    const marks = [...outerMarks.filter(o => !node.marks.some(m => m.type === o.type)), ...node.marks];
    if (tooltip && !marks.some(m => m.type === 'tooltip')) marks.push(tooltip);
    return { ...node, marks };
  });
}

function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  const markStack: Mark[] = [];
  const tag = /\[(\/?)([a-z]+)(?:=([^\]]*))?\]/gi;
  let pos = 0;

  let m: RegExpExecArray | null;
  while ((m = tag.exec(text)) !== null) {
    if (m.index > pos) {
      nodes.push({ type: 'text', text: text.slice(pos, m.index), marks: [...markStack] });
    }

    const isClose  = m[1] === '/';
    const tagName  = m[2].toLowerCase();
    const attr     = m[3];

    if (tagName === 'img' && !isClose) {
      const after    = m.index + m[0].length;
      const closeImg = text.toLowerCase().indexOf('[/img]', after);
      if (closeImg !== -1) {
        nodes.push({ type: 'img', src: text.slice(after, closeImg) });
        tag.lastIndex = closeImg + '[/img]'.length;
      }
    } else if (tagName === 'tooltip' && !isClose) {
      const after = m.index + m[0].length;
      const ci    = findMatchingClose(text, 'tooltip', after);
      if (ci !== -1) {
        nodes.push(...parseTooltip(text.slice(after, ci), markStack));
        tag.lastIndex = ci + '[/tooltip]'.length;
      }
    } else if (!isClose) {
      const mark = tagToMark(tagName, attr);
      if (mark) markStack.push(mark);
    } else {
      // Pop the last matching mark off the stack (handles overlapping tags gracefully)
      const markType = tagToMarkType(tagName);
      if (markType) {
        for (let i = markStack.length - 1; i >= 0; i--) {
          if (markStack[i].type === markType) { markStack.splice(i, 1); break; }
        }
      }
    }

    pos = tag.lastIndex;
  }

  if (pos < text.length) {
    nodes.push({ type: 'text', text: text.slice(pos), marks: [...markStack] });
  }

  return nodes;
}

function tagToMark(tag: string, attr?: string): Mark | null {
  switch (tag) {
    case 'b':     return { type: 'bold' };
    case 'i':     return { type: 'italic' };
    case 'u':     return { type: 'underline' };
    case 's':     return { type: 'strike' };
    case 'color': return attr ? { type: 'color', value: attr } : null;
    case 'font':  return attr ? { type: 'font',  value: attr.replace(/['"]/g, '') } : null;
    case 'size':  return attr && !isNaN(+attr) ? { type: 'size', value: parseInt(attr) } : null;
    case 'url':   return attr ? { type: 'link',  href: attr } : null;
    default:      return null;
  }
}

function tagToMarkType(tag: string): Mark['type'] | null {
  const map: Partial<Record<string, Mark['type']>> = {
    b: 'bold', i: 'italic', u: 'underline', s: 'strike',
    color: 'color', font: 'font', size: 'size', url: 'link',
  };
  return map[tag] ?? null;
}

// ─── Serializer ───────────────────────────────────────────────────────────────

export function serializeDoc(doc: DocModel): string {
  return doc.children.map(serializeBlock).join('').replace(/\n$/, '');
}

function serializeBlock(block: BlockNode): string {
  switch (block.type) {
    case 'paragraph':
      return serializeParaContent(block) + '\n';
    case 'align': {
      const inner = block.children.map(child =>
        child.type === 'paragraph' ? serializeParaContent(child) : serializeBlock(child).replace(/\n$/, '')
      ).join('\n');
      return `[${block.align}]${inner}[/${block.align}]\n`;
    }
    case 'code':
      return `[code]${block.text}[/code]\n`;
    case 'quote': {
      const inner = block.children.map(child =>
        child.type === 'paragraph'
          ? serializeParaContent(child)
          : serializeBlock(child).replace(/\n$/, '')
      ).join('\n');
      const attrVal = block.author
        ? (block.userId !== undefined ? `${block.author} user-id=${block.userId}` : block.author)
        : null;
      return attrVal
        ? `[quote=${attrVal}]${inner}[/quote]\n`
        : `[quote]${inner}[/quote]\n`;
    }
    case 'spoiler': {
      const inner = block.children.map(child =>
        child.type === 'paragraph' ? serializeParaContent(child) : serializeBlock(child).replace(/\n$/, '')
      ).join('\n');
      return block.title
        ? `[spoiler=${block.title}]${inner}[/spoiler]\n`
        : `[spoiler]${inner}[/spoiler]\n`;
    }
    case 'video':
      return `[video]${block.url}[/video]\n`;
    case 'audio':
      return block.sourceSite
        ? `[audio source_site=${block.sourceSite}]${block.url}[/audio]\n`
        : `[audio]${block.url}[/audio]\n`;
    case 'npc-block': {
      const npcTags = block.npcIds.map(id => `[npc id=${id}]`).join('');
      const inner = block.children.map(child =>
        child.type === 'paragraph' ? serializeParaContent(child) : serializeBlock(child).replace(/\n$/, '')
      ).join('\n');
      return `[npc-block][npc-header]${npcTags}[/npc-header][npc-body]${inner}[/npc-body][/npc-block]\n`;
    }
    case 'hide': {
      const inner = block.children.map(child =>
        child.type === 'paragraph' ? serializeParaContent(child) : serializeBlock(child).replace(/\n$/, '')
      ).join('\n');
      const usersAttr = block.userIds.length > 0 ? ` users=${block.userIds.join(',')}` : '';
      return `[hide${usersAttr}]${inner}[/hide]\n`;
    }
    case 'div': {
      let attrs = '';
      if (block.id)        attrs += ` id="${block.id}"`;
      if (block.className) attrs += ` class="${block.className}"`;
      if (block.style)     attrs += ` style="${block.style}"`;
      const inner = block.children.map(child =>
        child.type === 'paragraph' ? serializeParaContent(child) : serializeBlock(child).replace(/\n$/, '')
      ).join('\n');
      return `[div${attrs}]${inner}[/div]\n`;
    }
    case 'grid': {
      const items = block.children.map((cellBlocks, i) => {
        const { col, colSpan } = block.cellMeta[i];
        const inner = cellBlocks.map(b => serializeBlock(b)).join('');
        return `[grid-item col="${col}" col-span="${colSpan}"]${inner}[/grid-item]`;
      }).join('');
      return `[grid columns="${block.columns}"]${items}[/grid]\n`;
    }
    case 'table': {
      let out = '[table]\n';
      let rowOpen = false;
      for (let i = 0; i < block.children.length; i++) {
        const { colSpan, rowSpan, isFirstInRow } = block.cellMeta[i];
        if (isFirstInRow) {
          if (rowOpen) out += '[/tr]\n';
          out += '[tr]';
          rowOpen = true;
        }
        let attrs = '';
        if (colSpan > 1) attrs += ` colspan="${colSpan}"`;
        if (rowSpan > 1) attrs += ` rowspan="${rowSpan}"`;
        const inner = block.children[i].map(b => serializeBlock(b)).join('');
        out += `[td${attrs}]${inner}[/td]`;
      }
      if (rowOpen) out += '[/tr]\n';
      out += '[/table]\n';
      return out;
    }
    case 'raw':
      return `[${block.tag}]${block.bb}[/${block.tag}]\n`;
  }
}

function serializeParaContent(para: ParagraphNode): string {
  const nodes = mergeAdjacent(para.children);
  let out = '';
  for (let i = 0; i < nodes.length;) {
    const tooltip = tooltipOf(nodes[i]);
    if (!tooltip) {
      out += serializeInline(nodes[i++]);
      continue;
    }
    // Consecutive nodes with the same tooltip are one [tooltip]; its [content] keeps their other marks.
    const group: InlineNode[] = [];
    while (i < nodes.length && tooltipOf(nodes[i])?.description === tooltip.description) {
      const node = nodes[i++] as TextNode;
      group.push({ ...node, marks: node.marks.filter(m => m.type !== 'tooltip') });
    }
    const content = mergeAdjacent(group).map(serializeInline).join('');
    if (content) {
      out += `[tooltip][content]${content}[/content][description]${tooltip.description}[/description][/tooltip]`;
    }
  }
  return out;
}

function tooltipOf(node: InlineNode): (Mark & { type: 'tooltip' }) | undefined {
  return node.type === 'text'
    ? node.marks.find((m): m is Mark & { type: 'tooltip' } => m.type === 'tooltip')
    : undefined;
}

// Merge consecutive text nodes with identical marks to avoid redundant tags
function mergeAdjacent(nodes: InlineNode[]): InlineNode[] {
  const out: InlineNode[] = [];
  for (const n of nodes) {
    if (n.type === 'text' && out.length > 0 && out[out.length - 1].type === 'text') {
      const prev = out[out.length - 1] as TextNode;
      if (marksEqual(prev.marks, n.marks)) {
        out[out.length - 1] = { ...prev, text: prev.text + n.text };
        continue;
      }
    }
    out.push(n);
  }
  return out;
}

function marksEqual(a: Mark[], b: Mark[]): boolean {
  if (a.length !== b.length) return false;
  const key = (m: Mark) => JSON.stringify(m);
  return [...a].map(key).sort().every((v, i) => v === [...b].map(key).sort()[i]);
}

// Outermost tag comes first in MARK_ORDER; applied last in the wrap loop.
const MARK_ORDER: Mark['type'][] = ['size', 'color', 'font', 'link', 'bold', 'italic', 'underline', 'strike'];

function serializeInline(node: InlineNode): string {
  if (node.type === 'img') return `[img]${node.src}[/img]`;
  if (!node.text) return '';

  const orderOf = (m: Mark) => { const i = MARK_ORDER.indexOf(m.type); return i === -1 ? MARK_ORDER.length : i; };
  const sorted = [...node.marks].sort((a, b) => orderOf(a) - orderOf(b));

  // Wrap innermost first so outermost ends up on the outside
  let result = node.text;
  for (let i = sorted.length - 1; i >= 0; i--) result = wrapMark(result, sorted[i]);
  return result;
}

function wrapMark(text: string, mark: Mark): string {
  switch (mark.type) {
    case 'bold':      return `[b]${text}[/b]`;
    case 'italic':    return `[i]${text}[/i]`;
    case 'underline': return `[u]${text}[/u]`;
    case 'strike':    return `[s]${text}[/s]`;
    case 'color':     return `[color=${mark.value}]${text}[/color]`;
    case 'font':      return `[font="${mark.value}"]${text}[/font]`;
    case 'size':      return `[size=${mark.value}]${text}[/size]`;
    case 'link':      return `[url=${mark.href}]${text}[/url]`;
    case 'tooltip':   return text; // grouped into [tooltip] by serializeParaContent
  }
}
