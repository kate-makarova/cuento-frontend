import { parseBbCode, serializeDoc } from './wysiwyg-doc-bb';
import {
  deleteRange, insertText, insertTooltip, mergeParagraphWithPrevious, splitParagraph, toggleMark, unwrapTooltip,
} from './wysiwyg-doc-ops';
import { renderDoc } from './wysiwyg-doc-renderer';
import { domPositionToDocPoint } from './wysiwyg-doc-cursor';
import { DocModel, DocPoint, TooltipNode } from './wysiwyg-doc-model';

const roundTrip = (bb: string) => serializeDoc(parseBbCode(bb));
const tip = (content: string, description: string) =>
  `[tooltip][content]${content}[/content][description]${description}[/description][/tooltip]`;
const at = (path: number[], offset: number): DocPoint => ({ path, offset });
const range = (anchor: DocPoint, focus: DocPoint = anchor) => ({ anchor, focus });

describe('WYSIWYG [tooltip] BB code', () => {
  it('parses a tooltip in a line into a box between the two halves of the line', () => {
    const doc = parseBbCode(`NASA is a ${tip('NASA', 'Space agency')} agency`);
    expect(doc.children.map(b => b.type)).toEqual(['paragraph', 'tooltip', 'paragraph']);
    const tooltip = doc.children[1] as TooltipNode;
    expect(tooltip.joinBefore).toBeTrue();
    expect(tooltip.joinAfter).toBeTrue();
    expect(tooltip.children[0]).toEqual([{ type: 'paragraph', children: [{ type: 'text', text: 'NASA', marks: [] }] }]);
    expect(tooltip.children[1]).toEqual([{ type: 'paragraph', children: [{ type: 'text', text: 'Space agency', marks: [] }] }]);
  });

  const roundTrips: [string, string][] = [
    ['inline in a line', `NASA is a ${tip('NASA', 'Space agency')} agency`],
    ['on its own line', `before\n${tip('x', 'd')}\nafter`],
    ['at the start and end of the post', tip('x', 'd')],
    ['joined on one side only', `before ${tip('x', 'd')}\nafter`],
    ['after a blank line', `a\n\n${tip('x', 'd')}`],
    ['multi-line tooltip text', `a ${tip('x', 'one\n[b]two[/b]\n\nfour')} b`],
    ['multi-line visible text', `a ${tip('National Aeronautics\nand [i]Space[/i] Administration', 'NASA')} b`],
    ['formatting in the visible text', tip('[b]NA[/b]SA', 'd')],
    ['two tooltips side by side', `${tip('a', 'one')}${tip('b', 'two')}`],
    ['inside a quote', `[quote]a ${tip('x', 'd')} b[/quote]`],
  ];
  for (const [name, bb] of roundTrips) {
    it(`round-trips a tooltip ${name}`, () => {
      expect(roundTrip(bb)).toBe(bb);
    });
  }

  it('normalizes the multi-line layout', () => {
    expect(roundTrip('[tooltip]\n[content]\nNASA\n[/content]\n[description]\none\ntwo\n[/description]\n[/tooltip]'))
      .toBe(tip('NASA', 'one\ntwo'));
  });

  it('keeps the parts when the description comes first', () => {
    expect(roundTrip('[tooltip][description]d[/description][content]x[/content][/tooltip]')).toBe(tip('x', 'd'));
  });

  it('keeps only b, i and u in the tooltip text', () => {
    expect(roundTrip(tip('x', '[b]b[/b] [color=red]red[/color] [s]s[/s] [i]i[/i]'))).toBe(tip('x', '[b]b[/b] red s [i]i[/i]'));
  });

  it('keeps each line of the visible text as its own paragraph', () => {
    const tooltip = parseBbCode(tip('one\ntwo', 'd')).children[0] as TooltipNode;
    expect(tooltip.children[0].length).toBe(2);
  });

  it('keeps a tooltip without description as an empty box', () => {
    expect(roundTrip('[tooltip][content]x[/content][/tooltip]')).toBe(tip('x', ''));
  });

  it('drops a tooltip without content', () => {
    expect(roundTrip('a[tooltip][description]d[/description][/tooltip]b')).toBe('ab');
  });
});

describe('WYSIWYG [tooltip] editing', () => {
  const tooltipOf = (doc: DocModel, idx: number) => doc.children[idx] as TooltipNode;

  it('typing goes into the visible text or the tooltip text', () => {
    let doc = parseBbCode(tip('NA', 'Space'));
    doc = insertText(doc, at([0, 0, 0], 2), 'SA', []).doc;
    doc = insertText(doc, at([0, 1, 0], 5), ' agency', []).doc;
    expect(serializeDoc(doc)).toBe(tip('NASA', 'Space agency'));
  });

  it('bold applies inside the tooltip text', () => {
    const doc = toggleMark(parseBbCode(tip('x', 'Space agency')), range(at([0, 1, 0], 0), at([0, 1, 0], 5)), { type: 'bold' }).doc;
    expect(serializeDoc(doc)).toBe(tip('x', '[b]Space[/b] agency'));
  });

  const cells: [string, number, (text: string) => string][] = [
    ['visible text', 0, text => tip(text, 'd')],
    ['tooltip text', 1, text => tip('x', text)],
  ];
  for (const [name, cell, bb] of cells) {
    it(`Enter splits the ${name} into lines and Backspace joins them`, () => {
      const split = splitParagraph(parseBbCode(bb('onetwo')), at([0, cell, 0], 3));
      expect(serializeDoc(split.doc)).toBe(bb('one\ntwo'));
      expect(split.cursor).toEqual(at([0, cell, 1], 0));

      const merged = mergeParagraphWithPrevious(split.doc, split.cursor);
      expect(serializeDoc(merged.doc)).toBe(bb('onetwo'));
      expect(merged.cursor).toEqual(at([0, cell, 0], 3));
    });
  }

  it('Backspace at the start of a cell does not leave it', () => {
    const doc = parseBbCode(tip('x', 'd'));
    expect(mergeParagraphWithPrevious(doc, at([0, 1, 0], 0)).doc).toBe(doc);
    expect(mergeParagraphWithPrevious(doc, at([0, 0, 0], 0)).doc).toBe(doc);
  });

  it('deleting a selection inside the tooltip text joins its lines', () => {
    const doc = parseBbCode(tip('x', 'one\ntwo'));
    expect(serializeDoc(deleteRange(doc, range(at([0, 1, 0], 2), at([0, 1, 1], 1))).doc)).toBe(tip('x', 'onwo'));
  });

  it('a selection from the visible text into the tooltip text deletes nothing', () => {
    const doc = parseBbCode(tip('x', 'd'));
    expect(deleteRange(doc, range(at([0, 0, 0], 0), at([0, 1, 0], 1))).doc).toBe(doc);
  });

  it('inserts an empty box inline at the cursor', () => {
    const result = insertTooltip(parseBbCode('NASA is here'), range(at([0], 8)));
    expect(result.doc.children.map(b => b.type)).toEqual(['paragraph', 'tooltip', 'paragraph']);
    expect(result.cursor).toEqual(at([1, 0, 0], 0));
    const doc = insertText(insertText(result.doc, at([1, 0, 0], 0), 'X', []).doc, at([1, 1, 0], 0), 'Y', []).doc;
    expect(serializeDoc(doc)).toBe(`NASA is ${tip('X', 'Y')}here`);
  });

  it('turns the selection into the visible text, keeping its formatting', () => {
    const result = insertTooltip(parseBbCode('see [b]NASA[/b] now'), range(at([0], 4), at([0], 8)));
    expect(result.cursor).toEqual(at([1, 1, 0], 0));
    const doc = insertText(result.doc, result.cursor, 'Space agency', []).doc;
    expect(serializeDoc(doc)).toBe(`see ${tip('[b]NASA[/b]', 'Space agency')} now`);
  });

  it('a box inserted at the start of a line keeps the line break before it', () => {
    const result = insertTooltip(parseBbCode('first\nsecond'), range(at([1], 0)));
    expect(tooltipOf(result.doc, 1).joinBefore).toBeFalse();
    const doc = insertText(result.doc, at([1, 0, 0], 0), 'x', []).doc;
    expect(serializeDoc(doc)).toBe(`first\n${tip('x', '')}second`);
  });

  it('does not insert a box inside a quote', () => {
    const doc = parseBbCode('[quote]text[/quote]');
    expect(insertTooltip(doc, range(at([0, 0], 2))).doc).toBe(doc);
  });

  it('removing a box puts its visible text back into the line', () => {
    const result = unwrapTooltip(parseBbCode(`NASA is a ${tip('[b]NASA[/b]', 'd')} agency`), 1);
    expect(serializeDoc(result.doc)).toBe('NASA is a [b]NASA[/b] agency');
    expect(result.cursor).toEqual(at([0], 14));
  });

  it('removing a box with multi-line visible text keeps its lines', () => {
    const result = unwrapTooltip(parseBbCode(`a ${tip('one\ntwo', 'd')} b`), 1);
    expect(serializeDoc(result.doc)).toBe('a one\ntwo b');
    expect(result.cursor).toEqual(at([1], 3));
  });

  it('removing a box on its own line keeps the surrounding lines', () => {
    expect(serializeDoc(unwrapTooltip(parseBbCode(`a\n${tip('x', 'd')}\nb`), 1).doc)).toBe('a\nx\nb');
  });
});

describe('WYSIWYG [tooltip] rendering', () => {
  function editorFor(bb: string): HTMLElement {
    const el = document.createElement('div');
    el.innerHTML = renderDoc(parseBbCode(bb));
    return el;
  }

  it('renders the visible text and the tooltip text as editable cells', () => {
    const el = editorFor(`a ${tip('NASA', 'Space\nagency')}`);
    const box = el.querySelector<HTMLElement>('.wysiwyg-tooltip')!;
    expect(box.dataset['docPath']).toBe('1');
    expect(box.querySelector('.wysiwyg-tooltip-content [data-doc-path="1,0,0"]')!.textContent).toBe('NASA');
    expect(box.querySelector('.wysiwyg-tooltip-description [data-doc-path="1,1,0"]')!.textContent).toBe('Space');
    expect(box.querySelector('.wysiwyg-tooltip-description [data-doc-path="1,1,1"]')!.textContent).toBe('agency');
  });

  it('maps a click in the tooltip text to its cell', () => {
    const el = editorFor(tip('NASA', 'Space'));
    const text = el.querySelector('[data-doc-path="0,1,0"]')!.firstChild!;
    expect(domPositionToDocPoint(text, 3, el)).toEqual(at([0, 1, 0], 3));
  });

  it('labels are not part of the editable text', () => {
    const el = editorFor(tip('NASA', 'Space'));
    const labels = Array.from(el.querySelectorAll<HTMLElement>('[contenteditable="false"]'));
    expect(labels.map(l => l.textContent)).toEqual(['Visible text', 'Tooltip text']);
    expect(domPositionToDocPoint(labels[0].firstChild!, 1, el)).toBeNull();
  });

  it('renders a tooltip inside a quote read-only', () => {
    const el = editorFor(`[quote]${tip('NASA', 'Space')}[/quote]`);
    const box = el.querySelector('blockquote .wysiwyg-tooltip')!;
    expect(box.textContent).toContain('NASA');
    expect(box.querySelector('[data-doc-path]')).toBeNull();
  });
});
