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
});
