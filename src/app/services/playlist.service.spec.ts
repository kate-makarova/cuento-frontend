import { TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { of } from 'rxjs';
import { ApiService } from './api.service';
import { PlaylistService, associationTargetLink, playlistNotificationLink, trackLabel } from './playlist.service';
import { NotificationData } from '../models/event';

export function playlistNotification(id: number, type: 'playlist_proposal' | 'playlist_added', data: Record<string, unknown>): NotificationData {
  return {
    id, user_id: 1, type, title: 'Playlist proposed', message: 'member proposed the playlist "Mix" for Hero.',
    date_created: '', is_read: false, mention: null, game: null, direct_message: null,
    data: {
      association_id: 1, playlist_id: 4, playlist_name: 'Mix', entity_type: 'character', entity_id: 9,
      entity_name: 'Hero', topic_id: null, user_id: 2, user_name: 'member', ...data,
    } as any,
  };
}

describe('trackLabel', () => {
  it('uses the title when there is one', () => {
    expect(trackLabel({ id: 1, title: 'Theme', url: 'https://x.com/a.mp3', source_site: null, position: 1, player_html: '' })).toBe('Theme');
  });

  it('falls back to the decoded file name', () => {
    expect(trackLabel({ id: 1, title: null, url: 'https://x.com/music/My%20Song.mp3?x=1', source_site: null, position: 1, player_html: '' })).toBe('My Song.mp3');
  });
});

describe('associationTargetLink', () => {
  it('links characters to their page and others to their topic', () => {
    expect(associationTargetLink('character', 9, null)).toEqual(['/character', 9]);
    expect(associationTargetLink('episode', 3, 12)).toEqual(['/viewtopic', 12]);
    expect(associationTargetLink('wanted_character', 3, 15)).toEqual(['/viewtopic', 15]);
    expect(associationTargetLink('episode', 3, null)).toBeNull();
  });
});

describe('playlistNotificationLink', () => {
  it('links playlist notifications to their target and ignores other types', () => {
    expect(playlistNotificationLink(playlistNotification(1, 'playlist_proposal', {}))).toEqual(['/character', 9]);
    expect(playlistNotificationLink(playlistNotification(1, 'playlist_added', { entity_type: 'episode', topic_id: 40 }))).toEqual(['/viewtopic', 40]);
    expect(playlistNotificationLink({ ...playlistNotification(1, 'playlist_added', {}), type: 'system' })).toBeNull();
  });
});

describe('PlaylistService', () => {
  let gets: { endpoint: string; params?: HttpParams }[];
  let posts: { endpoint: string; body: unknown }[];
  let service: PlaylistService;

  beforeEach(() => {
    gets = [];
    posts = [];
    TestBed.configureTestingModule({
      providers: [{
        provide: ApiService,
        useValue: {
          get: (endpoint: string, params?: HttpParams) => { gets.push({ endpoint, params }); return of({}); },
          post: (endpoint: string, body: unknown) => { posts.push({ endpoint, body }); return of({ id: 1 }); },
        },
      }],
    });
    service = TestBed.inject(PlaylistService);
  });

  it('requests a page of own playlists', () => {
    service.mine(3).subscribe();
    expect(gets[0].endpoint).toBe('playlists/mine');
    expect(gets[0].params?.get('page')).toBe('3');
  });

  it('sends attach, review and track requests to their endpoints', () => {
    service.attach({ playlist_id: 4, entity_type: 'episode', entity_id: 9 }).subscribe();
    service.approve(5).subscribe();
    service.decline(6).subscribe();
    service.moveEntry(7, 'up').subscribe();
    service.addEntries(8, { source_site: 'spotify', entries: [{ title: '', url: 'https://open.spotify.com/track/a' }] }).subscribe();
    expect(posts).toEqual([
      { endpoint: 'association/create', body: { playlist_id: 4, entity_type: 'episode', entity_id: 9 } },
      { endpoint: 'association/approve/5', body: {} },
      { endpoint: 'association/decline/6', body: {} },
      { endpoint: 'playlist-entry/move/7', body: { direction: 'up' } },
      { endpoint: 'playlist/8/entry/create', body: { source_site: 'spotify', entries: [{ title: '', url: 'https://open.spotify.com/track/a' }] } },
    ]);
  });
});
