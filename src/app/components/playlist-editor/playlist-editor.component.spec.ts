import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PlaylistEditorComponent } from './playlist-editor.component';
import { ApiService } from '../../services/api.service';
import { Playlist } from '../../models/Playlist';

describe('PlaylistEditorComponent', () => {
  let fixture: ComponentFixture<PlaylistEditorComponent>;
  let playlist: Playlist;
  let posts: { endpoint: string; body: any }[];
  let failNextPost: string | null;

  beforeEach(async () => {
    playlist = {
      id: 4, name: 'Mix', created_by: 2, owner_name: 'member', can_edit: true,
      entries: [
        { id: 10, title: 'First', url: 'https://x.com/1.mp3', source_site: null, position: 1, player_html: '' },
        { id: 11, title: null, url: 'https://soundcloud.com/artist/second', source_site: 'soundcloud', position: 2, player_html: '' },
      ],
    };
    posts = [];
    failNextPost = null;
    const api = {
      get: () => of(structuredClone(playlist)),
      post: (endpoint: string, body: any) => {
        posts.push({ endpoint, body });
        if (failNextPost) {
          const error = failNextPost;
          failNextPost = null;
          return throwError(() => ({ error: { error } }));
        }
        return of({ id: 1 });
      },
    };
    await TestBed.configureTestingModule({
      imports: [PlaylistEditorComponent],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(PlaylistEditorComponent);
    fixture.componentRef.setInput('playlistId', 4);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  it('lists tracks by title or file name', () => {
    const labels = Array.from(el().querySelectorAll('.track-label')).map(s => s.textContent?.trim());
    expect(labels).toEqual(['First', 'second']);
  });

  it('disables moving the first track up and the last one down', () => {
    const ups = el().querySelectorAll<HTMLButtonElement>('.track-up');
    const downs = el().querySelectorAll<HTMLButtonElement>('.track-down');
    expect(ups[0].disabled).toBeTrue();
    expect(ups[1].disabled).toBeFalse();
    expect(downs[0].disabled).toBeFalse();
    expect(downs[1].disabled).toBeTrue();
  });

  it('moves a track and reports the change', () => {
    let changes = 0;
    fixture.componentInstance.changed.subscribe(() => changes++);
    el().querySelectorAll<HTMLButtonElement>('.track-down')[0].click();
    expect(posts).toEqual([{ endpoint: 'playlist-entry/move/10', body: { direction: 'down' } }]);
    expect(changes).toBe(1);
  });


  function addArea(): Element {
    return el().querySelector('.playlist-add-track')!;
  }

  function type(input: HTMLInputElement | HTMLSelectElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
  }

  function rows(): Element[] {
    return Array.from(addArea().querySelectorAll('.track-row'));
  }

  /** Picks the service and fills the rows, adding rows as needed. */
  async function fill(source: string, values: [string, string][]) {
    type(addArea().querySelector('select')!, source);
    for (let i = 1; i < values.length; i++) addArea().querySelector<HTMLButtonElement>('.track-row-add')!.click();
    fixture.detectChanges();
    await fixture.whenStable(); // new rows' ngModel writes its first value asynchronously
    values.forEach(([title, url], i) => {
      type(rows()[i].querySelector<HTMLInputElement>('.track-title-input')!, title);
      type(rows()[i].querySelector<HTMLInputElement>('.track-url-input')!, url);
    });
    fixture.detectChanges();
  }

  function submit() {
    addArea().querySelector<HTMLButtonElement>('.track-add-submit')!.click();
    fixture.detectChanges();
  }

  it('puts the service choice above the rows of title and link', () => {
    const area = addArea();
    expect(area.firstElementChild?.querySelector('select')).not.toBeNull();
    expect(area.querySelector('fieldset.track-rows .track-row .track-title-input')).not.toBeNull();
    expect(area.querySelector('fieldset.track-rows .track-row .track-url-input')).not.toBeNull();
    expect(Array.from(area.querySelectorAll('option')).map(o => o.value)).toEqual(['', 'soundcloud', 'spotify', 'archive', 'bandcamp']);
  });

  it('adds and removes rows, never going below one', async () => {
    expect(rows().length).toBe(1);
    expect(addArea().querySelector('.track-row-remove')).toBeNull();
    await fill('', [['a', 'https://x.com/a.mp3'], ['b', 'https://x.com/b.mp3'], ['c', 'https://x.com/c.mp3']]);
    expect(rows().map(r => r.querySelector('.track-row-number')?.textContent)).toEqual(['1.', '2.', '3.']);

    rows()[1].querySelector<HTMLButtonElement>('.track-row-remove')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(rows().map(r => r.querySelector<HTMLInputElement>('.track-title-input')!.value)).toEqual(['a', 'c']);

    rows()[0].querySelector<HTMLButtonElement>('.track-row-remove')!.click();
    fixture.detectChanges();
    expect(rows().length).toBe(1);
    expect(addArea().querySelector('.track-row-remove')).toBeNull();
  });

  it('sends every filled row in one request with the chosen service, then leaves one empty row', async () => {
    await fill('soundcloud', [['One', 'https://soundcloud.com/a/one'], ['', '  https://soundcloud.com/a/two ']]);
    submit();

    expect(posts).toEqual([{
      endpoint: 'playlist/4/entry/create',
      body: { source_site: 'soundcloud', entries: [{ title: 'One', url: 'https://soundcloud.com/a/one' }, { title: '', url: 'https://soundcloud.com/a/two' }] },
    }]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rows().length).toBe(1);
    expect(rows()[0].querySelector<HTMLInputElement>('.track-url-input')!.value).toBe('');
    expect(addArea().querySelector('select')!.value).toBe('soundcloud');
  });

  it('skips blank rows and drops them from the form', async () => {
    await fill('', [['', ''], ['', 'https://x.com/a.mp3'], ['  ', '']]);
    failNextPost = 'Track 1: bad link';
    submit();
    expect(posts[0].body.entries).toEqual([{ title: '', url: 'https://x.com/a.mp3' }]);
    expect(rows().length).toBe(1);
  });

  it('asks for a link when a row has only a title, or nothing is filled', async () => {
    submit();
    expect(el().querySelector('.playlist-error')?.textContent).toContain('Enter a link.');

    await fill('', [['Song', ''], ['', 'https://x.com/a.mp3']]);
    submit();
    expect(posts).toEqual([]);
    expect(el().querySelector('.playlist-error')?.textContent).toContain('Enter a link.');
  });

  it('shows the server error and keeps the rows', async () => {
    failNextPost = 'Track 2: the link must be an audio file or a link of the chosen service.';
    await fill('spotify', [['', 'https://open.spotify.com/track/a'], ['', 'https://x.com/b.mp3']]);
    submit();
    expect(el().querySelector('.playlist-error')?.textContent).toContain('Track 2');
    await fixture.whenStable();
    expect(rows().map(r => r.querySelector<HTMLInputElement>('.track-url-input')!.value)).toEqual(['https://open.spotify.com/track/a', 'https://x.com/b.mp3']);
  });

  it('edits a track in place, starting from its source and link', async () => {
    el().querySelectorAll<HTMLButtonElement>('.track-edit')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const row = el().querySelectorAll('.playlist-editor-track')[1];
    expect(row.querySelector<HTMLSelectElement>('select')!.value).toBe('soundcloud');

    fixture.componentInstance.editTitle.set('Second');
    row.querySelector<HTMLButtonElement>('app-audio-source-picker button')!.click();
    fixture.detectChanges();

    expect(posts).toEqual([{ endpoint: 'playlist-entry/update/11', body: { title: 'Second', url: 'https://soundcloud.com/artist/second', source_site: 'soundcloud' } }]);
    expect(el().querySelector('.track-edit-picker')).toBeNull();
  });

  it('deletes the playlist after confirmation', () => {
    let deleted = false;
    fixture.componentInstance.deleted.subscribe(() => (deleted = true));
    spyOn(window, 'confirm').and.returnValue(true);
    el().querySelector<HTMLButtonElement>('.playlist-delete')!.click();
    expect(posts).toEqual([{ endpoint: 'playlist/delete/4', body: {} }]);
    expect(deleted).toBeTrue();
  });

  describe('hasUnsavedChanges', () => {
    const editor = () => fixture.componentInstance;

    it('is false for a freshly loaded playlist', () => {
      expect(editor().hasUnsavedChanges()).toBeFalse();
    });

    it('is true while the name differs from the saved one', () => {
      editor().name.set('Mix 2');
      expect(editor().hasUnsavedChanges()).toBeTrue();
      editor().name.set('Mix');
      expect(editor().hasUnsavedChanges()).toBeFalse();
    });

    it('is true while an "add tracks" row has text, but not for a blank one', () => {
      editor().addRow();
      expect(editor().hasUnsavedChanges()).toBeFalse();
      editor().setRow(1, 'url', 'https://x.com/3.mp3');
      expect(editor().hasUnsavedChanges()).toBeTrue();
    });

    it('is true while a track edit is open', () => {
      editor().startEdit(playlist.entries[0]);
      expect(editor().hasUnsavedChanges()).toBeTrue();
      editor().cancelEdit();
      expect(editor().hasUnsavedChanges()).toBeFalse();
    });
  });
});
