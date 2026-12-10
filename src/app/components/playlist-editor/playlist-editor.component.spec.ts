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

  function pick(container: Element, source: string, url: string) {
    const select = container.querySelector<HTMLSelectElement>('app-audio-source-picker select')!;
    select.value = source;
    select.dispatchEvent(new Event('change'));
    const input = container.querySelector<HTMLInputElement>('app-audio-source-picker input')!;
    input.value = url;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    container.querySelector<HTMLButtonElement>('app-audio-source-picker button')!.click();
    fixture.detectChanges();
  }

  it('adds a track from the audio picker with its title, then clears the form', async () => {
    const add = el().querySelector('.playlist-add-track')!;
    expect(add.querySelector('app-audio-source-picker button')?.textContent?.trim()).toBe('Add track');
    fixture.componentInstance.newTitle.set('Song');
    pick(add, 'bandcamp', 'https://bandcamp.com/EmbeddedPlayer/album=1');

    expect(posts).toEqual([{ endpoint: 'playlist/4/entry/create', body: { title: 'Song', url: 'https://bandcamp.com/EmbeddedPlayer/album=1', source_site: 'bandcamp' } }]);
    expect(fixture.componentInstance.newTitle()).toBe('');
    await fixture.whenStable();
    expect(add.querySelector<HTMLInputElement>('app-audio-source-picker input')!.value).toBe('');
  });

  it('keeps the chosen service after adding, so the next link of that service is sent with it', async () => {
    const add = el().querySelector('.playlist-add-track')!;
    pick(add, 'soundcloud', 'https://soundcloud.com/artist/one');
    await fixture.whenStable();
    expect(add.querySelector<HTMLSelectElement>('app-audio-source-picker select')!.value).toBe('soundcloud');

    const input = add.querySelector<HTMLInputElement>('app-audio-source-picker input')!;
    input.value = 'https://soundcloud.com/artist/two';
    input.dispatchEvent(new Event('input'));
    add.querySelector<HTMLButtonElement>('app-audio-source-picker button')!.click();

    expect(posts.map(p => p.body.source_site)).toEqual(['soundcloud', 'soundcloud']);
    expect(posts[1].body.url).toBe('https://soundcloud.com/artist/two');
  });

  it('asks for a link instead of sending an empty one', () => {
    pick(el().querySelector('.playlist-add-track')!, 'soundcloud', '   ');
    expect(posts).toEqual([]);
    expect(el().querySelector('.playlist-error')?.textContent).toContain('Enter a link.');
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

  it('shows the server error message and keeps the link', async () => {
    failNextPost = 'The link must be an audio file or a link of the chosen service.';
    const add = el().querySelector('.playlist-add-track')!;
    pick(add, 'soundcloud', 'https://example.com/a.mp3');
    expect(el().querySelector('.playlist-error')?.textContent).toContain('chosen service');
    await fixture.whenStable();
    expect(add.querySelector<HTMLInputElement>('app-audio-source-picker input')!.value).toBe('https://example.com/a.mp3');
  });

  it('deletes the playlist after confirmation', () => {
    let deleted = false;
    fixture.componentInstance.deleted.subscribe(() => (deleted = true));
    spyOn(window, 'confirm').and.returnValue(true);
    el().querySelector<HTMLButtonElement>('.playlist-delete')!.click();
    expect(posts).toEqual([{ endpoint: 'playlist/delete/4', body: {} }]);
    expect(deleted).toBeTrue();
  });
});
