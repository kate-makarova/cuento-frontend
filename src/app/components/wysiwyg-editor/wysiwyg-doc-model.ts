// Flat mark on a text node. Nesting order in BB code is reconstructed at serialization time.
export type Mark =
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'underline' }
  | { type: 'strike' }
  | { type: 'color'; value: string }
  | { type: 'font';  value: string }
  | { type: 'size';  value: number }
  | { type: 'link';  href: string };

export type TextNode = { type: 'text'; text: string; marks: Mark[] };
export type ImgNode  = { type: 'img';  src: string };
export type InlineNode = TextNode | ImgNode;

// A single line of inline content. No newlines inside.
export type ParagraphNode = {
  type: 'paragraph';
  children: InlineNode[];
};

// [center]/[right]/[left] — may contain multiple paragraphs.
export type AlignBlock = {
  type: 'align';
  align: 'left' | 'center' | 'right';
  children: BlockNode[];
};

export type QuoteNode = {
  type: 'quote';
  author?: string;
  userId?: number;
  children: BlockNode[];
};

// Code content is opaque — no inline marks inside.
export type CodeNode = {
  type: 'code';
  text: string;
};

export type SpoilerNode = {
  type: 'spoiler';
  title?: string;
  children: BlockNode[];
};

export type VideoNode = {
  type: 'video';
  url: string;
};

export type AudioNode = {
  type: 'audio';
  url: string;
  sourceSite?: string;
};

export type NpcBlockNode = {
  type: 'npc-block';
  npcIds: number[];
  npcs?: { id: number; name: string; avatar: string | null }[];
  children: BlockNode[];
};

export type HideNode = {
  type: 'hide';
  userIds: number[];
  users?: { id: number; username: string }[];
  children: BlockNode[];
};

export type DivNode = {
  type: 'div';
  id?: string;
  className?: string;
  style?: string;
  children: BlockNode[];
};

// Opaque passthrough for block tags the editor doesn't structurally understand
// (e.g. [table]). The inner BB code is round-tripped verbatim.
export type RawBlockNode = { type: 'raw'; tag: string; bb: string };

export type GridItemMeta = { col: number; colSpan: number };
export type GridNode = {
  type: 'grid';
  columns: number;
  cellMeta: GridItemMeta[];
  children: BlockNode[][];
};

export type TableCellMeta = { colSpan: number; rowSpan: number; isFirstInRow: boolean };
export type TableNode = {
  type: 'table';
  cellMeta: TableCellMeta[];
  children: BlockNode[][];
};

// [tooltip] as an editable box with two cells, addressed like grid cells (path [block, cell, para]):
// children[0] = [content], children[1] = [description] (one paragraph per line; description keeps only b/i/u).
// A tooltip usually sits inside a line of text: joinBefore/joinAfter record that it had no line
// break before/after it, so it serializes back inline although the editor shows it as a box.
export type TooltipNode = {
  type: 'tooltip';
  children: BlockNode[][];
  joinBefore: boolean;
  joinAfter: boolean;
};

export type BlockNode = ParagraphNode | AlignBlock | QuoteNode | CodeNode | SpoilerNode | VideoNode | AudioNode | NpcBlockNode | HideNode | DivNode | RawBlockNode | GridNode | TableNode | TooltipNode;

export type DocModel = { children: BlockNode[] };

// ─── Position ────────────────────────────────────────────────────────────────
//
// path[0] = index into doc.children
// path[1] = (only for AlignBlock / QuoteNode / SpoilerNode) index into container.children
// offset  = character offset within the targeted paragraph (or CodeNode.text)
//
// Each TextNode character counts as 1; each ImgNode counts as 1.
export type DocPoint = { path: number[]; offset: number };
export type DocRange = { anchor: DocPoint; focus: DocPoint };
