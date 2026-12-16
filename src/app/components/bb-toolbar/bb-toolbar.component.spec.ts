import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { BbToolbarComponent } from './bb-toolbar.component';
import { ApiService } from '../../services/api.service';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';
import { Board } from '../../models/Board';
import { signal, computed } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { SmileArrangeComponent } from '../smile-arrange/smile-arrange.component';
import { of, Subject, throwError } from 'rxjs';
import { Smile, SmileTree, UploadedSmile } from '../../models/Smile';
import { WysiwygDocEditorComponent } from '../wysiwyg-editor/wysiwyg-doc-editor.component';

// Minimal stubs so the component can be instantiated without a real backend.
const mockAuthService = {
  authToken: signal<string | null>(null),
  currentUser: signal(null),
};

function makeTextarea(value = '', selStart = 0, selEnd = 0): HTMLTextAreaElement {
  const el = document.createElement('textarea');
  el.value = value;
  // jsdom honours setSelectionRange synchronously on detached elements.
  el.setSelectionRange(selStart, selEnd);
  return el;
}

describe('BbToolbarComponent – textarea mode', () => {
  let component: BbToolbarComponent;
  let fixture: ComponentFixture<BbToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BbToolbarComponent, HttpClientTestingModule],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BbToolbarComponent);
    component = fixture.componentInstance;
    // Ensure we are always in textarea mode (no WYSIWYG editor).
    component.editor = null;
    fixture.detectChanges();
  });

  // ── insertTag – no selection ────────────────────────────────────────────────

  it('inserts [b][/b] with cursor between tags when nothing is selected', () => {
    const ta = makeTextarea('', 0, 0);
    component.textarea = ta;

    component.insertTag('b');

    expect(ta.value).toBe('[b][/b]');
  });

  it('inserts [i][/i]', () => {
    const ta = makeTextarea('', 0, 0);
    component.textarea = ta;

    component.insertTag('i');

    expect(ta.value).toBe('[i][/i]');
  });

  it('inserts [u][/u]', () => {
    const ta = makeTextarea();
    component.textarea = ta;
    component.insertTag('u');
    expect(ta.value).toBe('[u][/u]');
  });

  it('inserts [s][/s]', () => {
    const ta = makeTextarea();
    component.textarea = ta;
    component.insertTag('s');
    expect(ta.value).toBe('[s][/s]');
  });

  // ── insertTag – with selection ──────────────────────────────────────────────

  it('wraps selected text in [b]...[/b]', () => {
    const ta = makeTextarea('hello world', 6, 11); // selects "world"
    component.textarea = ta;

    component.insertTag('b');

    expect(ta.value).toBe('hello [b]world[/b]');
  });

  it('wraps selected text in [i]...[/i]', () => {
    const ta = makeTextarea('hello world', 0, 5); // selects "hello"
    component.textarea = ta;

    component.insertTag('i');

    expect(ta.value).toBe('[i]hello[/i] world');
  });

  it('wraps selected text in [color=red]...[/color]', () => {
    const ta = makeTextarea('text', 0, 4);
    component.textarea = ta;

    component.insertTag('color=red');

    expect(ta.value).toBe('[color=red]text[/color]');
  });

  it('wraps selected text in [size=16]...[/size]', () => {
    const ta = makeTextarea('text', 0, 4);
    component.textarea = ta;

    component.insertTag('size=16');

    expect(ta.value).toBe('[size=16]text[/size]');
  });

  // ── Font ────────────────────────────────────────────────────────────────────

  it('inserts [font="Arial"]...[/font] for font= tag', () => {
    const ta = makeTextarea('text', 0, 4);
    component.textarea = ta;

    component.insertTag('font=Arial');

    expect(ta.value).toBe('[font="Arial"]text[/font]');
  });

  it('inserts [font="cursive"]...[/font]', () => {
    const ta = makeTextarea('text', 0, 4);
    component.textarea = ta;

    component.insertTag('font=cursive');

    expect(ta.value).toBe('[font="cursive"]text[/font]');
  });

  // ── insertUrl ───────────────────────────────────────────────────────────────

  it('inserts [url=...] with explicit link text', () => {
    const ta = makeTextarea('', 0, 0);
    component.textarea = ta;
    component.toggleArea('url'); // captures selStart/selEnd

    component.insertUrl('https://example.com', 'click here');

    expect(ta.value).toBe('[url=https://example.com]click here[/url]');
    expect(component.activeArea).toBeNull();
  });

  it('uses selected text as link label when no link text provided', () => {
    const ta = makeTextarea('example.com', 0, 11);
    component.textarea = ta;
    component.toggleArea('url');

    component.insertUrl('https://example.com', '');

    // Selected text was 'example.com', used as label.
    expect(ta.value).toBe('[url=https://example.com]example.com[/url]');
  });

  it('falls back to URL as label when nothing is selected and no link text', () => {
    const ta = makeTextarea('', 0, 0);
    component.textarea = ta;
    component.toggleArea('url');

    component.insertUrl('https://example.com', '');

    expect(ta.value).toBe('[url=https://example.com]https://example.com[/url]');
  });

  it('closes area without inserting when url is empty', () => {
    const ta = makeTextarea('', 0, 0);
    component.textarea = ta;
    component.toggleArea('url');

    component.insertUrl('', '');

    expect(ta.value).toBe('');
    expect(component.activeArea).toBeNull();
  });

  // ── insertSpoiler ────────────────────────────────────────────────────────────

  it('inserts [spoiler=Title]...[/spoiler] wrapping selected text', () => {
    const ta = makeTextarea('secret content', 0, 14);
    component.textarea = ta;
    // openSpoilerModal would normally capture the selection; replicate that
    // by calling it directly (in textarea mode it just sets spoilerSel* fields
    // via the private path — we trigger it via the public entry point).
    component.openSpoilerModal();
    component.insertSpoiler('Title');

    expect(ta.value).toBe('[spoiler=Title]secret content[/spoiler]');
  });

  it('inserts [spoiler=] with empty title', () => {
    const ta = makeTextarea('text', 0, 4);
    component.textarea = ta;
    component.openSpoilerModal();
    component.insertSpoiler('');

    expect(ta.value).toBe('[spoiler=]text[/spoiler]');
  });

  // ── insertGrid / insertTable ─────────────────────────────────────────────────

  it('inserts grid bbcode at cursor position', () => {
    const ta = makeTextarea('before ', 7, 7);
    component.textarea = ta;

    component.insertGrid('[grid][grid-item]x[/grid-item][/grid]');

    expect(ta.value).toBe('before [grid][grid-item]x[/grid-item][/grid]');
    expect(component.activeArea).toBeNull();
  });

  it('inserts table bbcode at cursor position', () => {
    const ta = makeTextarea('', 0, 0);
    component.textarea = ta;

    component.insertTable('[table][tr][td]a[/td][/tr][/table]');

    expect(ta.value).toBe('[table][tr][td]a[/td][/tr][/table]');
    expect(component.activeArea).toBeNull();
  });

  // ── No-op when textarea is null ──────────────────────────────────────────────

  it('does nothing when no textarea is set', () => {
    component.textarea = null;
    expect(() => component.insertTag('b')).not.toThrow();
  });
});

describe('BbToolbarComponent – forbidden tags and input events', () => {
  let component: BbToolbarComponent;
  let fixture: ComponentFixture<BbToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BbToolbarComponent, HttpClientTestingModule],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compileComponents();

    fixture = TestBed.createComponent(BbToolbarComponent);
    component = fixture.componentInstance;
    component.editor = null;
  });

  function buttonTitles(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('span[title]') as NodeListOf<HTMLElement>).map(el => el.title);
  }

  it('shows code, video, audio and spoiler buttons by default', () => {
    fixture.detectChanges();
    expect(buttonTitles()).toEqual(jasmine.arrayContaining(['Code', 'Video', 'Audio', 'Spoiler']));
  });

  it('hides the buttons of forbidden tags', () => {
    component.forbiddenTags = ['code', 'video', 'audio', 'spoiler'];
    fixture.detectChanges();
    const titles = buttonTitles();
    for (const title of ['Code', 'Video', 'Audio', 'Spoiler']) {
      expect(titles).not.toContain(title);
    }
    expect(titles).toContain('Bold');
  });

  it('fires an input event when it inserts a tag', () => {
    const textarea = makeTextarea('hello', 0, 5);
    const onInput = jasmine.createSpy('input');
    textarea.addEventListener('input', onInput);
    component.textarea = textarea;
    fixture.detectChanges();

    component.insertTag('b');

    expect(textarea.value).toBe('[b]hello[/b]');
    expect(onInput).toHaveBeenCalledTimes(1);
  });
});

describe('BbToolbarComponent – uploaded smiles', () => {
  let fixture: ComponentFixture<BbToolbarComponent>;
  let component: BbToolbarComponent;
  let tree: SmileTree;
  let api: {
    get: jasmine.Spy;
    post: jasmine.Spy;
    postForm: jasmine.Spy;
  };
  const currentUser = signal<{ id: number } | null>(null);
  const board = signal<Partial<Board>>({});

  const adminSmile: Smile = { id: 1, text_form: ':)', url: 'https://x/admin.png', category: null };
  const ownSmile: Smile = { id: 7, text_form: '', url: 'https://x/own.png', category: null };
  const ownSmile2: Smile = { id: 9, text_form: '', url: 'https://x/own2.png', category: null };
  const catSmile: Smile = { id: 3, text_form: '', url: 'https://x/cat.png', category: null };
  const dogSmile: Smile = { id: 4, text_form: '', url: 'https://x/dog.png', category: null };

  function setup(loggedIn: boolean, settings: Partial<Board> = {}, ownSmiles: Smile[] = [ownSmile]) {
    currentUser.set(loggedIn ? { id: 2 } : null);
    board.set({ use_image_uploading: 'y', allow_custom_user_smiles: 'y', resize_custom_user_smiles: 'n', ...settings });
    tree = {
      version: '0.0',
      categories: [
        { id: 1, name: 'Faces', smiles: [adminSmile] },
        { id: 2, name: 'Animals', smiles: [catSmile, dogSmile] },
      ],
      uploaded: loggedIn ? ownSmiles : [],
    };
    api.get.and.callFake((endpoint: string) => endpoint === 'smiles' ? of(tree) : of({ version: '0.1' }));
    fixture = TestBed.createComponent(BbToolbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.toggleArea('smile');
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function categoryNames(): string[] {
    return Array.from(el().querySelectorAll('.smile-category-name')).map(n => n.textContent!.trim());
  }

  function uploadedSmileUrls(): string[] {
    return Array.from(el().querySelectorAll('.uploaded-smile img')).map(img => (img as HTMLImageElement).getAttribute('src')!);
  }

  function selectFile(file: File) {
    const input = el().querySelector('.uploaded-smiles input[type=file]') as HTMLInputElement;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function spinnerShown(): boolean {
    return el().querySelector('.uploaded-smile-loading') !== null;
  }

  /** Polls until the condition holds; image loading is a real browser event that zone stability does not track. */
  async function waitFor(condition: () => boolean) {
    for (let i = 0; i < 100 && !condition(); i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
    }
  }

  function uploadButtonShown(): boolean {
    return el().querySelector('.uploaded-smile-add') !== null;
  }

  function errorText(): string | undefined {
    return el().querySelector('.uploaded-smile-error')?.textContent?.trim();
  }

  beforeEach(async () => {
    localStorage.removeItem('smiles');
    api = {
      get: jasmine.createSpy('get'),
      post: jasmine.createSpy('post'),
      postForm: jasmine.createSpy('postForm'),
    };
    await TestBed.configureTestingModule({
      imports: [BbToolbarComponent, HttpClientTestingModule],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { currentUser, authToken: signal(null), isAuthenticated: computed(() => !!currentUser()?.id) } },
        { provide: BoardService, useValue: { board } },
      ],
    }).compileComponents();
  });

  it('renders the uploaded smiles category last, with only the user\'s own smiles', () => {
    setup(true);

    expect(categoryNames()).toEqual(['Faces', 'Animals', 'Uploaded smiles']);
    expect(uploadedSmileUrls()).toEqual([ownSmile.url]);
  });

  it('does not render the uploaded smiles category for guests', () => {
    setup(false);

    expect(categoryNames()).toEqual(['Faces', 'Animals']);
    expect(el().querySelector('.uploaded-smiles')).toBeNull();
  });

  it('shows a loader while uploading, then replaces it with the new smile once its image loads', async () => {
    setup(true);
    // A 1x1 PNG, so the image really loads in the test browser.
    const uploaded: Smile = {
      id: 8, text_form: '', category: null,
      url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    };
    const response = new Subject<UploadedSmile>();
    api.postForm.and.returnValue(response);

    selectFile(new File([new Uint8Array(100)], 'new.png', { type: 'image/png' }));

    expect(spinnerShown()).toBeTrue();
    expect(uploadedSmileUrls()).toEqual([ownSmile.url]);

    response.next({ ...uploaded, version: '0.1' });
    response.complete();
    await waitFor(() => !spinnerShown());

    expect(spinnerShown()).toBeFalse();
    expect(uploadedSmileUrls()).toEqual([ownSmile.url, uploaded.url]);
    expect(errorText()).toBeUndefined();
  });

  it('rejects a file over 512 KB without uploading it', () => {
    setup(true);

    selectFile(new File([new Uint8Array(512 * 1024 + 1)], 'big.png', { type: 'image/png' }));

    expect(api.postForm).not.toHaveBeenCalled();
    expect(errorText()).toBe('Smile image must be at most 512 KB.');
    expect(uploadedSmileUrls()).toEqual([ownSmile.url]);
  });

  it('sends a file over 512 KB to the server when smiles are resized there', () => {
    setup(true, { resize_custom_user_smiles: 'y' });
    api.postForm.and.returnValue(new Subject<Smile>());

    selectFile(new File([new Uint8Array(512 * 1024 + 1)], 'big.png', { type: 'image/png' }));

    expect(api.postForm).toHaveBeenCalled();
    expect(errorText()).toBeUndefined();
  });

  it('shows the upload button when image uploading and user smiles are both enabled', () => {
    setup(true);

    expect(uploadButtonShown()).toBeTrue();
  });

  it('keeps existing uploaded smiles usable but hides the upload button when user smiles are disabled', () => {
    setup(true, { allow_custom_user_smiles: 'n' });

    expect(categoryNames()).toEqual(['Faces', 'Animals', 'Uploaded smiles']);
    expect(uploadedSmileUrls()).toEqual([ownSmile.url]);
    expect(el().querySelector('.uploaded-smile-delete')).not.toBeNull();
    expect(uploadButtonShown()).toBeFalse();
  });

  it('hides the upload button when image uploading is disabled', () => {
    setup(true, { use_image_uploading: 'n' });

    expect(uploadedSmileUrls()).toEqual([ownSmile.url]);
    expect(uploadButtonShown()).toBeFalse();
  });

  it('does not render the uploaded smiles category when uploads are disabled and the user has none', () => {
    setup(true, { allow_custom_user_smiles: 'n' }, []);

    expect(categoryNames()).toEqual(['Faces', 'Animals']);
    expect(el().querySelector('.uploaded-smiles')).toBeNull();
  });

  it('explains when the smile limit is reached', () => {
    setup(true);
    api.postForm.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    selectFile(new File([new Uint8Array(100)], 'new.png', { type: 'image/png' }));

    expect(errorText()).toContain('limit of uploaded smiles');
    expect(uploadedSmileUrls()).toEqual([ownSmile.url]);
  });

  it('shows a generic error when the upload fails', () => {
    setup(true);
    api.postForm.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    selectFile(new File([new Uint8Array(100)], 'new.png', { type: 'image/png' }));

    expect(errorText()).toBe('Failed to upload the smile.');
    expect(spinnerShown()).toBeFalse();
  });

  it('removes a smile after deleting it', () => {
    setup(true);

    (el().querySelector('.uploaded-smile-delete') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(api.get).toHaveBeenCalledWith(`smile/delete/${ownSmile.id}`);
    expect(uploadedSmileUrls()).toEqual([]);
  });

  describe('arranging', () => {
    function arrangeButton(): HTMLButtonElement | null {
      return el().querySelector('.smile-arrange-toggle');
    }

    /** Toggles arrange mode; switching it on renders the deferred drag view. */
    async function toggleArranging() {
      arrangeButton()!.click();
      fixture.detectChanges();
      const [block] = await fixture.getDeferBlocks();
      if (block) await block.render(DeferBlockState.Complete);
      fixture.detectChanges();
    }

    function arrangeView(): SmileArrangeComponent {
      return fixture.debugElement.query(By.directive(SmileArrangeComponent)).componentInstance;
    }

    function sectionUrls(index: number): string[] {
      const list = el().querySelectorAll('.smile-category')[index];
      return Array.from(list.querySelectorAll('img')).map(img => img.getAttribute('src')!);
    }

    function drop(section: number | 'uploaded', previousIndex: number, currentIndex: number) {
      arrangeView().move(section, { previousIndex, currentIndex });
      fixture.detectChanges();
    }

    it('is offered to members only', () => {
      setup(false);
      expect(arrangeButton()).toBeNull();
    });

    it('swaps the insertable smiles for the drag view while on', async () => {
      setup(true);
      const textarea = document.createElement('textarea');
      component.textarea = textarea;

      await toggleArranging();
      (el().querySelector('app-smile-arrange .smile-icon') as HTMLImageElement).click();

      expect(textarea.value).toBe('');
      expect(el().querySelector('.uploaded-smile-delete')).toBeNull();
      expect(uploadButtonShown()).toBeFalse();
      expect(arrangeButton()!.title).toBe('Done');
      expect(arrangeButton()!.querySelector('i.bi-check-lg')).not.toBeNull();

      await toggleArranging();
      expect(el().querySelector('app-smile-arrange')).toBeNull();
      (el().querySelector('.smile-icon') as HTMLImageElement).click();
      expect(textarea.value).toBe(`[img]${adminSmile.url}[/img]`);
    });

    it('saves the full order after a smile is moved within its category', async () => {
      setup(true, {}, [ownSmile, ownSmile2]);
      api.post.and.returnValue(of({ version: '0.1' }));
      await toggleArranging();

      drop(2, 0, 1);

      expect(sectionUrls(1)).toEqual([dogSmile.url, catSmile.url]);
      expect(api.post).toHaveBeenCalledWith('smile/order', { smile_ids: [adminSmile.id, dogSmile.id, catSmile.id, ownSmile.id, ownSmile2.id] });
    });

    it('saves the full order after an uploaded smile is moved', async () => {
      setup(true, {}, [ownSmile, ownSmile2]);
      api.post.and.returnValue(of({ version: '0.1' }));
      await toggleArranging();

      drop('uploaded', 1, 0);
      await toggleArranging();

      expect(uploadedSmileUrls()).toEqual([ownSmile2.url, ownSmile.url]);
      expect(api.post).toHaveBeenCalledWith('smile/order', { smile_ids: [adminSmile.id, catSmile.id, dogSmile.id, ownSmile2.id, ownSmile.id] });
    });

    it('puts the smiles back and explains when saving fails', async () => {
      setup(true);
      api.post.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      await toggleArranging();

      drop(2, 0, 1);

      expect(sectionUrls(1)).toEqual([catSmile.url, dogSmile.url]);
      expect(errorText()).toBe('Failed to save the order of smiles.');
    });
  });
});

describe('BbToolbarComponent – audio', () => {
  let fixture: ComponentFixture<BbToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BbToolbarComponent, HttpClientTestingModule],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compileComponents();
    fixture = TestBed.createComponent(BbToolbarComponent);
    fixture.componentInstance.editor = null;
    fixture.detectChanges();
  });

  function pickAudio(source: string, url: string) {
    const area: HTMLElement = fixture.nativeElement.querySelector('#audio-area');
    const select = area.querySelector<HTMLSelectElement>('app-audio-source-picker select')!;
    select.value = source;
    select.dispatchEvent(new Event('change'));
    const input = area.querySelector<HTMLInputElement>('app-audio-source-picker input')!;
    input.value = url;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    area.querySelector<HTMLButtonElement>('app-audio-source-picker button')!.click();
    fixture.detectChanges();
  }

  for (const [source, expected] of [
    ['', '[audio]https://example.com/a.mp3[/audio]'],
    ['soundcloud', '[audio source_site=soundcloud]https://example.com/a.mp3[/audio]'],
  ]) {
    it(`inserts ${expected} at the cursor through the audio picker`, () => {
      const ta = makeTextarea('ab', 1, 1);
      fixture.componentInstance.textarea = ta;
      fixture.componentInstance.toggleArea('audio');
      fixture.detectChanges();

      pickAudio(source, 'https://example.com/a.mp3');

      expect(ta.value).toBe(`a${expected}b`);
      expect(fixture.nativeElement.querySelector('#audio-area')).toBeNull();
    });
  }

  it('closes the audio area without inserting when the link is empty', () => {
    const ta = makeTextarea('ab', 1, 1);
    fixture.componentInstance.textarea = ta;
    fixture.componentInstance.toggleArea('audio');
    fixture.detectChanges();

    pickAudio('', '');

    expect(ta.value).toBe('ab');
    expect(fixture.nativeElement.querySelector('#audio-area')).toBeNull();
  });
});

describe('BbToolbarComponent – tooltip', () => {
  let component: BbToolbarComponent;
  let fixture: ComponentFixture<BbToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BbToolbarComponent, WysiwygDocEditorComponent, HttpClientTestingModule],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compileComponents();

    fixture = TestBed.createComponent(BbToolbarComponent);
    component = fixture.componentInstance;
    component.editor = null;
  });

  const panel = (): HTMLElement | null => fixture.nativeElement.querySelector('#tooltip-area');
  const tooltipButton = (): HTMLElement | null => fixture.nativeElement.querySelector('span[title="Tooltip"]');

  function openPanel() {
    tooltipButton()!.click();
    fixture.detectChanges();
  }

  function fillAndInsert(text: string, description: string) {
    panel()!.querySelector('input')!.value = text;
    panel()!.querySelector('textarea')!.value = description;
    panel()!.querySelector('button')!.click();
    fixture.detectChanges();
  }

  it('shows the tooltip button by default and hides it when the tag is forbidden', () => {
    fixture.detectChanges();
    expect(tooltipButton()).not.toBeNull();

    component.forbiddenTags = ['tooltip'];
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(tooltipButton()).toBeNull();
  });

  it('opens the panel with the selected text as the visible text', () => {
    component.textarea = makeTextarea('see NASA here', 4, 8);
    fixture.detectChanges();
    openPanel();

    expect(panel()!.querySelector('input')!.value).toBe('NASA');
    expect(panel()!.querySelector('textarea')!.value).toBe('');
  });

  it('replaces the selection with a tooltip and closes the panel', () => {
    const textarea = makeTextarea('see NASA here', 4, 8);
    component.textarea = textarea;
    fixture.detectChanges();
    openPanel();

    fillAndInsert('NASA', 'Space\n[b]agency[/b]');

    expect(textarea.value).toBe('see [tooltip][content]NASA[/content][description]Space\n[b]agency[/b][/description][/tooltip] here');
    expect(panel()).toBeNull();
  });

  it('inserts nothing while the visible text or the tooltip text is empty', () => {
    const textarea = makeTextarea('abc', 3, 3);
    component.textarea = textarea;
    fixture.detectChanges();
    openPanel();

    fillAndInsert('NASA', '  ');
    fillAndInsert(' ', 'Space agency');

    expect(textarea.value).toBe('abc');
    expect(panel()).not.toBeNull();
  });

  describe('in the WYSIWYG editor', () => {
    let editor: WysiwygDocEditorComponent;
    let editorEl: HTMLElement;

    beforeEach(() => {
      const editorFixture = TestBed.createComponent(WysiwygDocEditorComponent);
      editorFixture.detectChanges();
      editor = editorFixture.componentInstance;
      editorEl = editorFixture.nativeElement;
      // Wired like post-form: a click on a tooltip opens the panel in edit mode.
      editor.tooltipClick.subscribe(description => component.editTooltip(description));
      component.editor = editor;
      fixture.detectChanges();
    });

    function clickTooltip() {
      const span = editorEl.querySelector('.wysiwyg-tooltip')!;
      const text = document.createTreeWalker(span, NodeFilter.SHOW_TEXT).nextNode()!;
      const range = document.createRange();
      range.setStart(text, 1);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      span.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
    }

    const button = (label: string) =>
      Array.from(panel()!.querySelectorAll('button')).find(b => b.textContent!.trim() === label)!;

    it('inserts a tooltip into the editor', () => {
      openPanel();
      fillAndInsert('NASA', 'Space agency');

      expect(editor.getValue()).toBe('[tooltip][content]NASA[/content][description]Space agency[/description][/tooltip]');
      expect(panel()).toBeNull();
    });

    it('turns the selected text into a tooltip keeping its formatting', () => {
      editor.setValue('see [b]NASA[/b] now');
      (editor as unknown as { cursor: unknown }).cursor = { anchor: { path: [0], offset: 4 }, focus: { path: [0], offset: 8 } };

      component.insertTooltip('NASA', 'Space agency');

      expect(editor.getValue()).toBe('see [tooltip][content][b]NASA[/b][/content][description]Space agency[/description][/tooltip] now');
    });

    it('opens the panel with only the tooltip text when a tooltip is clicked', () => {
      editor.setValue('a [tooltip][content]NASA[/content][description]Space [b]agency[/b][/description][/tooltip] b');
      clickTooltip();

      expect(panel()!.querySelector('textarea')!.value).toBe('Space [b]agency[/b]');
      expect(panel()!.querySelector('input')!.hidden).toBeTrue();
      expect(button('Save')).toBeDefined();
      expect(button('Remove tooltip')).toBeDefined();
      expect(button('Insert')).toBeUndefined();
    });

    it('saves a new tooltip text for the whole tooltip', () => {
      editor.setValue('a [tooltip][content]NA[b]SA[/b][/content][description]old[/description][/tooltip] b');
      clickTooltip();

      panel()!.querySelector('textarea')!.value = 'new\ntext';
      button('Save').click();
      fixture.detectChanges();

      expect(editor.getValue()).toBe('a [tooltip][content]NA[b]SA[/b][/content][description]new\ntext[/description][/tooltip] b');
      expect(panel()).toBeNull();
    });

    it('does not touch other text when the tooltip was removed after the click', () => {
      editor.setValue('a [tooltip][content]x[/content][description]old[/description][/tooltip] b');
      clickTooltip();
      editor.setValue('a x b');

      panel()!.querySelector('textarea')!.value = 'new';
      button('Save').click();

      expect(editor.getValue()).toBe('a x b');
    });

    it('does not save an empty tooltip text', () => {
      editor.setValue('[tooltip][content]x[/content][description]old[/description][/tooltip]');
      clickTooltip();

      panel()!.querySelector('textarea')!.value = ' ';
      button('Save').click();

      expect(editor.getValue()).toBe('[tooltip][content]x[/content][description]old[/description][/tooltip]');
    });

    it('removes the tooltip and keeps its text', () => {
      editor.setValue('a [tooltip][content][i]NASA[/i][/content][description]d[/description][/tooltip] b');
      clickTooltip();

      button('Remove tooltip').click();
      fixture.detectChanges();

      expect(editor.getValue()).toBe('a [i]NASA[/i] b');
      expect(panel()).toBeNull();
    });

    it('opening the panel with the button is insert mode again', () => {
      editor.setValue('[tooltip][content]x[/content][description]d[/description][/tooltip]');
      clickTooltip();
      tooltipButton()!.click(); // closes the edit panel
      fixture.detectChanges();
      openPanel();

      expect(panel()!.querySelector('input')!.hidden).toBeFalse();
      expect(panel()!.querySelector('textarea')!.value).toBe('');
      expect(button('Insert')).toBeDefined();
    });

    it('highlights the button inside a tooltip', () => {
      editor.activeFormats.set(new Set(['tooltip']));
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();

      expect(tooltipButton()!.classList).toContain('toolbar-active');
    });
  });
});
