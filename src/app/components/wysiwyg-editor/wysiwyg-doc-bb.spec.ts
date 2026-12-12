import { parseBbCode, serializeDoc } from './wysiwyg-doc-bb';
import { getMarksAtPoint, textInRange, tooltipRunAt } from './wysiwyg-doc-ops';
import { ParagraphNode, TextNode } from './wysiwyg-doc-model';

const roundTrip = (bb: string) => serializeDoc(parseBbCode(bb));
const tip = (content: string, description: string) =>
  `[tooltip][content]${content}[/content][description]${description}[/description][/tooltip]`;

describe('WYSIWYG [tooltip]', () => {
  it('keeps a tooltip and the text around it', () => {
    const bb = `NASA is ${tip('NASA', 'Space agency')} here`;
    expect(roundTrip(bb)).toBe(bb);
  });

  it('marks the content text with the description', () => {
    const para = parseBbCode(tip('NASA', 'Space agency')).children[0] as ParagraphNode;
    expect(para.children).toEqual([
      { type: 'text', text: 'NASA', marks: [{ type: 'tooltip', description: 'Space agency' }] },
    ]);
  });

  it('keeps formatting inside the content as one tooltip', () => {
    const bb = tip('[b]NA[/b]SA', 'd');
    expect(roundTrip(bb)).toBe(bb);
  });

  it('keeps a multi-line description in one paragraph', () => {
    const doc = parseBbCode(`a ${tip('x', 'one\n[b]two[/b]')} b`);
    expect(doc.children.length).toBe(1);
    expect(serializeDoc(doc)).toBe(`a ${tip('x', 'one\n[b]two[/b]')} b`);
  });

  it('normalizes the multi-line layout', () => {
    expect(roundTrip('[tooltip]\n[content]\nNASA\n[/content]\n[description]\none\ntwo\n[/description]\n[/tooltip]'))
      .toBe(tip('NASA', 'one\ntwo'));
  });

  it('keeps the parts when the description comes first', () => {
    expect(roundTrip('[tooltip][description]d[/description][content]x[/content][/tooltip]')).toBe(tip('x', 'd'));
  });

  it('does not parse block tags inside a description as blocks', () => {
    const bb = tip('x', '[quote]q[/quote]');
    const doc = parseBbCode(bb);
    expect(doc.children.length).toBe(1);
    expect(doc.children[0].type).toBe('paragraph');
    expect(serializeDoc(doc)).toBe(bb);
  });

  it('applies formatting around the tooltip to its content', () => {
    expect(roundTrip(`[b]${tip('x', 'd')}[/b]`)).toBe(tip('[b]x[/b]', 'd'));
  });

  it('turns line breaks inside the content into spaces', () => {
    expect(roundTrip(tip('one\ntwo', 'd'))).toBe(tip('one two', 'd'));
  });

  it('keeps two different tooltips apart', () => {
    const bb = `${tip('a', 'one')}${tip('b', 'two')}`;
    expect(roundTrip(bb)).toBe(bb);
  });

  it('keeps only the content when there is no description', () => {
    expect(roundTrip('[tooltip][content][b]x[/b][/content][/tooltip]')).toBe('[b]x[/b]');
  });

  it('drops a tooltip without content', () => {
    expect(roundTrip('a[tooltip][description]d[/description][/tooltip]b')).toBe('ab');
  });

  it('typing right after a tooltip continues outside it', () => {
    const doc = parseBbCode(`${tip('NASA', 'd')} x`);
    expect(getMarksAtPoint(doc, { path: [0], offset: 4 })).toEqual([]);
    expect(getMarksAtPoint(doc, { path: [0], offset: 2 })).toEqual([{ type: 'tooltip', description: 'd' }]);
    const after = (doc.children[0] as ParagraphNode).children[1] as TextNode;
    expect(after.marks).toEqual([]);
  });

  it('finds the whole run of a tooltip split by formatting', () => {
    const doc = parseBbCode(`a ${tip('NA[b]SA[/b]', 'd')} b`);
    const run = { range: { anchor: { path: [0], offset: 2 }, focus: { path: [0], offset: 6 } }, description: 'd' };
    expect(tooltipRunAt(doc, { path: [0], offset: 5 })).toEqual(run);
    expect(tooltipRunAt(doc, { path: [0], offset: 2 })).toEqual(run);
    expect(tooltipRunAt(doc, { path: [0], offset: 1 })).toBeNull();
  });

  it('keeps two neighbouring tooltips apart when finding a run', () => {
    const doc = parseBbCode(`${tip('ab', 'one')}${tip('cd', 'two')}`);
    expect(tooltipRunAt(doc, { path: [0], offset: 3 })!.description).toBe('two');
    expect(tooltipRunAt(doc, { path: [0], offset: 3 })!.range.anchor.offset).toBe(2);
  });

  it('reads the text of a selection within one line', () => {
    const doc = parseBbCode('see [b]NASA[/b] now\nnext');
    expect(textInRange(doc, { anchor: { path: [0], offset: 8 }, focus: { path: [0], offset: 4 } })).toBe('NASA');
    expect(textInRange(doc, { anchor: { path: [0], offset: 4 }, focus: { path: [1], offset: 1 } })).toBeNull();
  });
});
