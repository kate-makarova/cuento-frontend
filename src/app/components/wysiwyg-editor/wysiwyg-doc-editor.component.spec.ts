import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { WysiwygDocEditorComponent } from './wysiwyg-doc-editor.component';
import { BoardService } from '../../services/board.service';
import { ImageService } from '../../services/image.service';

describe('WysiwygDocEditorComponent', () => {
  let component: WysiwygDocEditorComponent;
  let fixture: ComponentFixture<WysiwygDocEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WysiwygDocEditorComponent, HttpClientTestingModule],
      providers: [
        { provide: BoardService, useValue: { board: signal({ use_image_uploading: 'n' }) } },
        { provide: ImageService, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(WysiwygDocEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  // GBoard keeps a composition open on the last word. The editor snapshots the
  // doc at compositionstart and keeps that snapshot across composition cycles,
  // so a compositionend that arrives after the form is cleared on send must not
  // rebuild the sent message from the stale snapshot.
  function composeWordAtEndOfLastParagraph(word: string) {
    const editor = component.nativeElement;
    const paragraphs = editor.querySelectorAll<HTMLElement>('[data-doc-path]');
    const lastIndex = paragraphs.length - 1;
    // Put the model cursor in the last paragraph, as typing there would.
    (component as any).cursor = {
      anchor: { path: [lastIndex], offset: 0 },
      focus: { path: [lastIndex], offset: 0 },
    };
    component.onCompositionStart();
    const para = editor.querySelector<HTMLElement>(`[data-doc-path="${lastIndex}"]`)!;
    para.textContent = (para.textContent ?? '') + word;
    component.onCompositionEnd(new CompositionEvent('compositionend', { data: word }));
  }

  it('does not restore cleared content on a late compositionend', () => {
    component.setValue('First line\nSecond');
    composeWordAtEndOfLastParagraph(' word');
    expect(component.getValue()).toContain('Second word');

    component.clear();
    component.onCompositionEnd(new CompositionEvent('compositionend', { data: ' word' }));

    expect(component.getValue()).toBe('');
    expect(component.nativeElement.textContent).toBe('');
  });

  it('does not mix a stale composition snapshot into content loaded with setValue', () => {
    component.setValue('Old message');
    composeWordAtEndOfLastParagraph(' typed');

    component.setValue('Loaded draft');
    component.onCompositionEnd(new CompositionEvent('compositionend', { data: ' typed' }));

    expect(component.getValue()).toBe('Loaded draft');
  });

  const para = () => component.nativeElement.querySelector<HTMLElement>('[data-doc-path="0"]')!;

  function placeCursor(offset: number) {
    (component as any).cursor = { anchor: { path: [0], offset }, focus: { path: [0], offset } };
  }

  // The text node and offset of paragraph character n, across formatting elements.
  function pointAt(n: number): { node: Node; offset: number } {
    const walker = document.createTreeWalker(para(), NodeFilter.SHOW_TEXT);
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const len = node.textContent!.length;
      if (n <= seen + len) return { node, offset: n - seen };
      seen += len;
    }
    throw new Error(`no character ${n} in "${para().textContent}"`);
  }

  function textRange(start: number, end: number): StaticRange {
    const a = pointAt(start), b = pointAt(end);
    return new StaticRange({ startContainer: a.node, startOffset: a.offset, endContainer: b.node, endOffset: b.offset });
  }

  describe('tapping a keyboard suggestion (insertReplacementText)', () => {
    function tapSuggestion(text: string, target?: StaticRange): InputEvent {
      const event = new InputEvent('beforeinput', {
        inputType: 'insertReplacementText', data: text, cancelable: true,
        targetRanges: target ? [target] : [],
      });
      component.onBeforeInput(event);
      return event;
    }

    it('replaces a finished word the user tapped back into, given its range', () => {
      component.setValue('I like tge');
      placeCursor(9);
      component.onCompositionStart(); // the keyboard marks the word; the DOM does not change

      const event = tapSuggestion('the', textRange(7, 10));

      expect(event.defaultPrevented).toBeTrue();
      expect(component.getValue()).toBe('I like the');
      expect(component.nativeElement.textContent).toBe('I like the');
    });

    it('replaces the word at the cursor when the keyboard sends no range', () => {
      component.setValue('I like tge');
      placeCursor(9);
      component.onCompositionStart();

      tapSuggestion('the');

      expect(component.getValue()).toBe('I like the');
    });

    it('replaces the word at the cursor when the range is empty', () => {
      component.setValue('I like tge');
      placeCursor(10);
      component.onCompositionStart();

      tapSuggestion('the', textRange(10, 10));

      expect(component.getValue()).toBe('I like the');
    });

    it('corrects the word before the cursor when a space follows it', () => {
      component.setValue('I like tge ');
      placeCursor(11);

      tapSuggestion('the');

      expect(component.getValue()).toBe('I like the ');
    });

    it('replaces the given range without a composition', () => {
      component.setValue('tge cat');
      placeCursor(7);

      tapSuggestion('the', textRange(0, 3));

      expect(component.getValue()).toBe('the cat');
    });

    it('replaces a word still being typed, which is only in the DOM yet', () => {
      component.setValue('I like ');
      placeCursor(7);
      component.onCompositionStart();
      para().textContent = 'I like tg'; // the keyboard's composition text

      tapSuggestion('the', textRange(7, 9));

      expect(component.getValue()).toBe('I like the');
    });

    it('replaces a word still being typed when no range is sent', () => {
      component.setValue('I like ');
      placeCursor(7);
      component.onCompositionStart();
      para().textContent = 'I like tg';

      tapSuggestion('the');

      expect(component.getValue()).toBe('I like the');
    });

    it('keeps the formatting of the replaced word', () => {
      component.setValue('[b]tge[/b] cat');
      placeCursor(3);

      tapSuggestion('the', textRange(0, 3));

      expect(component.getValue()).toBe('[b]the[/b] cat');
    });

    it('leaves the replacement to the browser when it finds no word to replace', () => {
      component.setValue('');
      placeCursor(0);

      const event = tapSuggestion('the');

      expect(event.defaultPrevented).toBeFalse();
      expect(component.getValue()).toBe('');
    });
  });
  describe('typing on iOS Safari (insertText)', () => {
    function type(text: string, target?: StaticRange): InputEvent {
      const event = new InputEvent('beforeinput', {
        inputType: 'insertText', data: text, cancelable: true,
        targetRanges: target ? [target] : [],
      });
      component.onBeforeInput(event);
      return event;
    }

    it('replaces the word a tapped suggestion targets instead of appending to it', () => {
      component.setValue('I like tge');
      placeCursor(10);

      const event = type('the', textRange(7, 10));

      expect(event.defaultPrevented).toBeTrue();
      expect(component.getValue()).toBe('I like the');
      expect(component.nativeElement.textContent).toBe('I like the');
    });

    it('keeps the formatting of the word a suggestion replaces', () => {
      component.setValue('[b]tge[/b] cat');
      placeCursor(3);

      type('the', textRange(0, 3));

      expect(component.getValue()).toBe('[b]the[/b] cat');
    });

    it('inserts at the cursor when the target range is empty', () => {
      component.setValue('I like');
      placeCursor(6);

      type('s', textRange(6, 6));

      expect(component.getValue()).toBe('I likes');
    });

    it('replaces the selection the browser made before selectionchange arrived', () => {
      component.setValue('I like tge');
      component.onFocus();
      placeCursor(10); // stale: the browser has already selected the word
      const a = pointAt(7), b = pointAt(10);
      const sel = window.getSelection()!;
      const r = document.createRange();
      r.setStart(a.node, a.offset);
      r.setEnd(b.node, b.offset);
      sel.removeAllRanges();
      sel.addRange(r);

      type('the');

      expect(component.getValue()).toBe('I like the');
    });
  });
});
