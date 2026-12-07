import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { MyPlaylistsComponent } from './my-playlists.component';
import { ApiService } from '../services/api.service';
import { MyPlaylist, PlaylistAssociation } from '../models/Playlist';

function association(id: number, overrides: Partial<PlaylistAssociation>): PlaylistAssociation {
  return {
    id, playlist_id: 4, playlist_name: 'Mix', playlist_owner: 'member', entity_type: 'character', entity_id: 9,
    entity_name: 'Hero', topic_id: null, status: 'approved', can_remove: true, ...overrides,
  };
}

describe('MyPlaylistsComponent', () => {
  let fixture: ComponentFixture<MyPlaylistsComponent>;
  let playlists: MyPlaylist[];
  let posts: { endpoint: string; body: any }[];

  beforeEach(async () => {
    playlists = [{
      id: 4, name: 'Mix', entry_count: 3, associations: [
        association(1, {}),
        association(2, { status: 'pending', entity_type: 'episode', entity_name: 'Duel', entity_id: 5, topic_id: 30 }),
        association(3, { status: 'declined', entity_name: 'Villain', can_remove: false }),
      ],
    }];
    posts = [];
    const api = {
      get: (endpoint: string) => endpoint === 'playlists/mine'
        ? of({ playlists, has_more: false })
        : of({ id: 4, name: 'Mix', created_by: 2, owner_name: 'member', can_edit: true, entries: [] }),
      post: (endpoint: string, body: any) => {
        posts.push({ endpoint, body });
        return of({ id: 8 });
      },
    };
    await TestBed.configureTestingModule({
      imports: [MyPlaylistsComponent],
      providers: [{ provide: ApiService, useValue: api }, provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(MyPlaylistsComponent);
    fixture.detectChanges();
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  it('lists playlists with where they are attached and the status', () => {
    expect(el().querySelector('.my-playlist-header a')?.getAttribute('href')).toBe('/playlist/4');
    const rows = Array.from(el().querySelectorAll('.my-playlist-association'));
    expect(rows.map(r => r.querySelector('.association-status')?.textContent?.trim()))
      .toEqual(['Approved', 'Waiting for approval', 'Declined']);
    expect(rows[1].querySelector('a')?.getAttribute('href')).toBe('/viewtopic/30');
    expect(rows[0].querySelector('.association-remove')).not.toBeNull();
    expect(rows[2].querySelector('.association-remove')).toBeNull();
  });

  it('detaches an association', () => {
    el().querySelector<HTMLButtonElement>('.association-remove')!.click();
    expect(posts).toEqual([{ endpoint: 'association/delete/1', body: {} }]);
  });

  it('creates a playlist and opens its editor', () => {
    const create = el().querySelector<HTMLButtonElement>('.playlist-create button')!;
    expect(create.disabled).toBeTrue();
    fixture.componentInstance.newName.set('New mix');
    fixture.detectChanges();
    expect(create.disabled).toBeFalse();

    fixture.componentInstance.create();
    playlists.push({ id: 8, name: 'New mix', entry_count: 0, associations: [] });
    fixture.detectChanges();
    expect(posts).toEqual([{ endpoint: 'playlist/create', body: { name: 'New mix' } }]);
    expect(fixture.componentInstance.editingId()).toBe(8);
  });

  it('toggles the editor', () => {
    el().querySelector<HTMLButtonElement>('.my-playlist-edit')!.click();
    fixture.detectChanges();
    expect(el().querySelector('app-playlist-editor')).not.toBeNull();
    el().querySelector<HTMLButtonElement>('.my-playlist-edit')!.click();
    fixture.detectChanges();
    expect(el().querySelector('app-playlist-editor')).toBeNull();
  });

  it('says when there are no playlists', async () => {
    playlists.length = 0;
    fixture = TestBed.createComponent(MyPlaylistsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.my-playlists-empty')).not.toBeNull();
  });
});
