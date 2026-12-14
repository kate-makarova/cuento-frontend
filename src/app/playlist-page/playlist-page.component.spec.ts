import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { PlaylistPageComponent } from './playlist-page.component';
import { ApiService } from '../services/api.service';
import { Playlist } from '../models/Playlist';
import { PlayerService } from '../services/player.service';
import { SoundCloudWidgetService } from '../services/soundcloud-widget.service';
import { FakeSoundCloudWidgetService } from '../services/soundcloud-widget.service.testing';

describe('PlaylistPageComponent', () => {
  let playlist: Playlist;
  let harness: RouterTestingHarness;
  let soundCloud: FakeSoundCloudWidgetService;

  beforeEach(async () => {
    playlist = {
      id: 4, name: 'Battle themes', created_by: 2, owner_name: 'member', can_edit: false, can_delete: false, can_manage_access: false,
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

  describe('Open player', () => {
    let player: PlayerService;
    let pause: jasmine.Spy;

    beforeEach(() => {
      spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());
      pause = spyOn(HTMLMediaElement.prototype, 'pause');
      player = TestBed.inject(PlayerService);
      playlist.entries.splice(1, 0, { id: 12, title: 'Theme', url: 'https://open.spotify.com/track/1', source_site: 'spotify', position: 2,
        player_html: '<iframe src="https://open.spotify.com/embed/track/1"></iframe>' });
    });

    function button(): HTMLButtonElement | null {
      return el().querySelector<HTMLButtonElement>('.playlist-open-player');
    }

    it('is offered with a hint naming the sources it plays', async () => {
      await harness.navigateByUrl('/playlist/4');
      expect(button()?.textContent?.trim()).toBe('Open player');
      expect(button()?.title).toContain('SoundCloud');
    });

    it('is not offered when no track is a direct file or SoundCloud', async () => {
      playlist.entries = [playlist.entries[1]];
      await harness.navigateByUrl('/playlist/4');
      expect(button()).toBeNull();
    });

    it('is not offered while editing', async () => {
      playlist.can_edit = true;
      await harness.navigateByUrl('/playlist/4');
      el().querySelector<HTMLButtonElement>('.playlist-edit')!.click();
      harness.detectChanges();
      expect(button()).toBeNull();
    });

    it('hands the playlist to the floating player', async () => {
      await harness.navigateByUrl('/playlist/4');
      button()!.click();
      expect(player.queue()?.playlistId).toBe(4);
      expect(player.queue()?.tracks.map(t => t.url)).toEqual(['https://x.com/charge.mp3', 'https://soundcloud.com/band/retreat']);
    });

    it('pauses the floating player when a track is started on the page', async () => {
      await harness.navigateByUrl('/playlist/4');
      player.onStarted();
      el().querySelector('audio')!.dispatchEvent(new Event('play'));
      expect(player.playing()).toBeFalse();
    });

    it('pauses the tracks on the page when the floating player starts', async () => {
      await harness.navigateByUrl('/playlist/4');
      await harness.fixture.whenStable();
      soundCloud.widgets[0].fire('ready');
      player.onStarted();
      harness.detectChanges();
      await new Promise(resolve => setTimeout(resolve));
      expect(pause).toHaveBeenCalled();
      expect(soundCloud.widgets[0].pauses).toBe(1);
    });
  });
});
