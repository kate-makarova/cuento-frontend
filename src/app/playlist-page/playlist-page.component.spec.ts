import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { PlaylistPageComponent, nextPlayAllTrack } from './playlist-page.component';
import { ApiService } from '../services/api.service';
import { Playlist, PlaylistEntry } from '../models/Playlist';
import { SoundCloudWidgetService } from '../services/soundcloud-widget.service';
import { FakeSoundCloudWidgetService } from '../services/soundcloud-widget.service.testing';

function entry(id: number, sourceSite: string | null): PlaylistEntry {
  return { id, title: null, url: 'https://x.com/' + id, source_site: sourceSite, position: id, player_html: '' };
}

describe('nextPlayAllTrack', () => {
  const entries = [entry(1, 'spotify'), entry(2, null), entry(3, 'archive'), entry(4, 'soundcloud'), entry(5, 'bandcamp')];
  const cases: { name: string; entries: PlaylistEntry[]; after: number; expected: number | null }[] = [
    { name: 'first playable from the start', entries, after: -1, expected: 1 },
    { name: 'skips other services', entries, after: 1, expected: 3 },
    { name: 'none left after the last playable', entries, after: 3, expected: null },
    { name: 'from an unplayable track picked by hand', entries, after: 2, expected: 3 },
    { name: 'empty playlist', entries: [], after: -1, expected: null },
    { name: 'only other services', entries: [entry(1, 'spotify'), entry(2, 'bandcamp')], after: -1, expected: null },
  ];
  cases.forEach(c => it(c.name, () => expect(nextPlayAllTrack(c.entries, c.after)).toBe(c.expected)));
});

describe('PlaylistPageComponent', () => {
  let playlist: Playlist;
  let harness: RouterTestingHarness;
  let soundCloud: FakeSoundCloudWidgetService;

  beforeEach(async () => {
    playlist = {
      id: 4, name: 'Battle themes', created_by: 2, owner_name: 'member', can_edit: false,
      entries: [
        { id: 10, title: 'Charge', url: 'https://x.com/charge.mp3', source_site: null, position: 1,
          player_html: '<audio src="https://x.com/charge.mp3" controls="true" preload="metadata">https://x.com/charge.mp3</audio>' },
        { id: 11, title: null, url: 'https://soundcloud.com/band/retreat', source_site: 'soundcloud', position: 2,
          player_html: '<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fband%2Fretreat" width="100%" height="166">https://soundcloud.com/band/retreat</iframe>' },
      ],
    };
    soundCloud = new FakeSoundCloudWidgetService();
    const api = {
      get: (endpoint: string) => endpoint === 'playlist/4' ? of(playlist) : throwError(() => ({ status: 404 })),
      post: () => of({ id: 1 }),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'playlist/:id', component: PlaylistPageComponent }]),
        { provide: ApiService, useValue: api },
        { provide: SoundCloudWidgetService, useValue: soundCloud },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  function el(): HTMLElement {
    return harness.routeNativeElement!;
  }

  it('shows the name, owner, titles where tracks have them, and the server-built player per track', async () => {
    await harness.navigateByUrl('/playlist/4');
    expect(el().querySelector('h1')?.textContent).toBe('Battle themes');
    expect(el().querySelector('.playlist-owner a')?.textContent).toBe('member');
    const titles = Array.from(el().querySelectorAll('.playlist-track-title')).map(s => s.textContent?.trim());
    expect(titles).toEqual(['Charge']);
    const tracks = el().querySelectorAll('.playlist-track');
    expect(tracks[1].querySelector('.playlist-track-title')).toBeNull();
    const players = el().querySelectorAll('.playlist-track-player');
    expect(players[0].querySelector('audio')?.getAttribute('src')).toBe('https://x.com/charge.mp3');
    expect(players[1].querySelector('iframe')?.getAttribute('src')).toContain('https://w.soundcloud.com/player/');
    expect(el().querySelector('.playlist-edit')).toBeNull();
  });

  it('offers the editor to those who can edit', async () => {
    playlist.can_edit = true;
    await harness.navigateByUrl('/playlist/4');
    el().querySelector<HTMLButtonElement>('.playlist-edit')!.click();
    harness.detectChanges();
    expect(el().querySelector('app-playlist-editor')).not.toBeNull();
    expect(el().querySelector('.playlist-track-player')).toBeNull();
  });

  it('says when the playlist does not exist', async () => {
    await harness.navigateByUrl('/playlist/99');
    expect(el().querySelector('.playlist-not-found')).not.toBeNull();
  });

  describe('Play all', () => {
    let play: jasmine.Spy;
    let pause: jasmine.Spy;

    beforeEach(() => {
      play = spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());
      pause = spyOn(HTMLMediaElement.prototype, 'pause');
      playlist.entries.splice(1, 0, { id: 12, title: 'Theme', url: 'https://open.spotify.com/track/1', source_site: 'spotify', position: 2,
        player_html: '<iframe src="https://open.spotify.com/embed/track/1"></iframe>' });
    });

    async function open() {
      await harness.navigateByUrl('/playlist/4');
      await harness.fixture.whenStable();
      soundCloud.widgets[0].fire('ready');
    }

    async function settle() {
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    function button(cls: string) {
      return el().querySelector<HTMLButtonElement>(cls);
    }

    function playingTracks(): number[] {
      return Array.from(el().querySelectorAll('.playlist-track'))
        .map((li, i) => li.classList.contains('playlist-track-playing') ? i : -1).filter(i => i >= 0);
    }

    it('is offered with a hint naming the sources it plays', async () => {
      await open();
      const btn = button('.playlist-play-all')!;
      expect(btn.textContent?.trim()).toBe('Play all');
      expect(btn.title).toContain('SoundCloud');
      expect(button('.playlist-stop')).toBeNull();
    });

    it('is not offered when no track is a direct file or SoundCloud', async () => {
      playlist.entries = [playlist.entries[1]];
      await harness.navigateByUrl('/playlist/4');
      expect(button('.playlist-play-all')).toBeNull();
    });

    it('plays the tracks in turn, skips other services, and ends after the last one', async () => {
      await open();
      button('.playlist-play-all')!.click();
      await settle();
      expect(play).toHaveBeenCalledTimes(1);
      expect(playingTracks()).toEqual([0]);
      expect(button('.playlist-stop')?.textContent?.trim()).toBe('Stop');

      el().querySelector('audio')!.dispatchEvent(new Event('ended'));
      await settle();
      expect(soundCloud.widgets[0].plays).toBe(1);
      expect(playingTracks()).toEqual([2]);

      soundCloud.widgets[0].fire('finish');
      await settle();
      expect(playingTracks()).toEqual([]);
      expect(button('.playlist-play-all')).not.toBeNull();
    });

    it('stops the current track on Stop', async () => {
      await open();
      button('.playlist-play-all')!.click();
      await settle();
      button('.playlist-stop')!.click();
      await settle();
      expect(pause).toHaveBeenCalled();
      expect(playingTracks()).toEqual([]);
      expect(button('.playlist-play-all')).not.toBeNull();
    });

    it('gives up when the browser refuses to start a track', async () => {
      play.and.returnValue(Promise.reject(new Error('NotAllowedError')));
      await open();
      button('.playlist-play-all')!.click();
      await settle();
      expect(playingTracks()).toEqual([]);
      expect(button('.playlist-play-all')).not.toBeNull();
    });

    it('carries on from a track started by hand', async () => {
      await open();
      button('.playlist-play-all')!.click();
      await settle();
      soundCloud.widgets[0].fire('play');
      await settle();
      expect(pause).toHaveBeenCalled();
      expect(playingTracks()).toEqual([2]);
    });

    it('ignores tracks played by hand when Play all is not running', async () => {
      await open();
      soundCloud.widgets[0].fire('play');
      soundCloud.widgets[0].fire('finish');
      await settle();
      expect(playingTracks()).toEqual([]);
      expect(play).not.toHaveBeenCalled();
    });

    it('stops when the editor opens', async () => {
      playlist.can_edit = true;
      await open();
      button('.playlist-play-all')!.click();
      await settle();
      button('.playlist-edit')!.click();
      await settle();
      expect(pause).toHaveBeenCalled();
      expect(button('.playlist-play-all')).toBeNull();
      expect(button('.playlist-stop')).toBeNull();
    });
  });
});
