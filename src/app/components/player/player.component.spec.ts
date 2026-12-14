import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayerComponent, formatPlayerTime } from './player.component';
import { PlayerService } from '../../services/player.service';
import { SoundCloudWidgetService } from '../../services/soundcloud-widget.service';
import { FakeSoundCloudWidgetService } from '../../services/soundcloud-widget.service.testing';
import { Playlist, PlaylistEntry } from '../../models/Playlist';

function entry(id: number, sourceSite: string | null, title: string | null = null): PlaylistEntry {
  const url = sourceSite ? `https://soundcloud.com/band/${id}` : `https://x.com/${id}.mp3`;
  return { id, title, url, source_site: sourceSite, position: id, player_html: '' };
}

function playlist(entries: PlaylistEntry[]): Playlist {
  return { id: 4, name: 'Battle themes', created_by: 2, owner_name: 'member', can_edit: false, can_delete: false, can_manage_access: false, entries };
}

describe('formatPlayerTime', () => {
  const cases: { seconds: number; expected: string }[] = [
    { seconds: 0, expected: '0:00' },
    { seconds: 9.7, expected: '0:09' },
    { seconds: 61, expected: '1:01' },
    { seconds: 3599, expected: '59:59' },
    { seconds: 3725, expected: '1:02:05' },
    { seconds: -5, expected: '0:00' },
  ];
  cases.forEach(c => it(`${c.seconds} → ${c.expected}`, () => expect(formatPlayerTime(c.seconds)).toBe(c.expected)));
});

describe('PlayerComponent', () => {
  let fixture: ComponentFixture<PlayerComponent>;
  let player: PlayerService;
  let soundCloud: FakeSoundCloudWidgetService;
  let play: jasmine.Spy;
  let pause: jasmine.Spy;

  beforeEach(() => {
    play = spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());
    pause = spyOn(HTMLMediaElement.prototype, 'pause');
    soundCloud = new FakeSoundCloudWidgetService();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SoundCloudWidgetService, useValue: soundCloud }],
    });
    fixture = TestBed.createComponent(PlayerComponent);
    player = TestBed.inject(PlayerService);
    fixture.detectChanges();
  });

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function audio(): HTMLAudioElement {
    return el().querySelector('audio')!;
  }

  function button(cls: string): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>(cls)!;
  }

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function open(entries: PlaylistEntry[]) {
    player.open(playlist(entries));
    await settle();
  }

  it('shows nothing until a playlist is opened', () => {
    expect(el().querySelector('.cuento-player')).toBeNull();
    expect(el().classList).not.toContain('cuento-player-open');
  });

  it('plays a direct file and shows its title and the playlist it comes from', async () => {
    await open([entry(1, 'spotify'), entry(2, null, 'Charge'), entry(3, null)]);
    expect(el().classList).toContain('cuento-player-open');
    expect(el().querySelector('.cuento-player-title')?.textContent).toBe('Charge');
    const link = el().querySelector<HTMLAnchorElement>('.cuento-player-playlist')!;
    expect(link.textContent).toBe('Battle themes');
    expect(link.getAttribute('href')).toBe('/playlist/4');
    expect(audio().src).toBe('https://x.com/2.mp3');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('names an untitled track by its place in the playlist', async () => {
    await open([entry(1, 'spotify'), entry(2, null)]);
    expect(el().querySelector('.cuento-player-title')?.textContent).toBe('Track 2');
  });

  it('switches the play button between Pause and Play', async () => {
    await open([entry(1, null)]);
    expect(button('.cuento-player-toggle').getAttribute('aria-label')).toBe('Pause');
    button('.cuento-player-toggle').click();
    await settle();
    expect(pause).toHaveBeenCalled();
    expect(button('.cuento-player-toggle').getAttribute('aria-label')).toBe('Play');
    button('.cuento-player-toggle').click();
    await settle();
    expect(play).toHaveBeenCalledTimes(2);
    expect(button('.cuento-player-toggle').getAttribute('aria-label')).toBe('Pause');
  });

  it('moves between tracks and offers no Next on the last one', async () => {
    await open([entry(1, null), entry(2, null)]);
    expect(button('.cuento-player-next').disabled).toBeFalse();
    button('.cuento-player-next').click();
    await settle();
    expect(audio().src).toBe('https://x.com/2.mp3');
    expect(button('.cuento-player-next').disabled).toBeTrue();
    button('.cuento-player-previous').click();
    await settle();
    expect(audio().src).toBe('https://x.com/1.mp3');
  });

  it('plays the next track when a direct file ends', async () => {
    await open([entry(1, null), entry(2, null)]);
    audio().dispatchEvent(new Event('ended'));
    await settle();
    expect(audio().src).toBe('https://x.com/2.mp3');
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('presses one loop button at a time and offers Next on the last track while looping the playlist', async () => {
    await open([entry(1, null), entry(2, null)]);
    button('.cuento-player-next').click();
    await settle();
    expect(button('.cuento-player-next').disabled).toBeTrue();
    expect(button('.cuento-player-loop').getAttribute('aria-pressed')).toBe('false');
    expect(button('.cuento-player-loop-one').getAttribute('aria-pressed')).toBe('false');

    button('.cuento-player-loop').click();
    await settle();
    expect(button('.cuento-player-loop').getAttribute('aria-pressed')).toBe('true');
    expect(button('.cuento-player-loop').classList).toContain('cuento-player-active');
    expect(button('.cuento-player-next').disabled).toBeFalse();

    button('.cuento-player-loop-one').click();
    await settle();
    expect(button('.cuento-player-loop').getAttribute('aria-pressed')).toBe('false');
    expect(button('.cuento-player-loop-one').getAttribute('aria-pressed')).toBe('true');
    expect(button('.cuento-player-next').disabled).toBeTrue();

    button('.cuento-player-loop-one').click();
    await settle();
    expect(button('.cuento-player-loop-one').getAttribute('aria-pressed')).toBe('false');
  });

  it('starts a direct file over when it ends while looping the track', async () => {
    await open([entry(1, null), entry(2, null)]);
    button('.cuento-player-loop-one').click();
    audio().dispatchEvent(new Event('ended'));
    await settle();
    expect(audio().src).toBe('https://x.com/1.mp3');
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('shows the time and seeks from the progress bar once the length is known', async () => {
    await open([entry(1, 'soundcloud')]);
    const seek = el().querySelector<HTMLInputElement>('.cuento-player-seek')!;
    expect(seek.disabled).toBeTrue();
    const widget = soundCloud.widgets[0];
    widget.fire('ready');
    widget.duration = 200000;
    widget.fire('play');
    widget.fire('playProgress', { currentPosition: 61000 });
    await settle();
    const times = Array.from(el().querySelectorAll('.cuento-player-time')).map(t => t.textContent);
    expect(times).toEqual(['1:01', '3:20']);
    expect(seek.disabled).toBeFalse();
    seek.value = '90';
    seek.dispatchEvent(new Event('change'));
    await settle();
    expect(widget.seeks).toEqual([90000]);
  });

  it('builds the SoundCloud widget for the first SoundCloud track and loads later ones into it', async () => {
    await open([entry(1, 'soundcloud'), entry(2, 'soundcloud')]);
    const widget = soundCloud.widgets[0];
    expect(widget.iframe.getAttribute('src')).toBe('https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com/band/1'));
    widget.fire('ready');
    await settle();
    expect(widget.plays).toBe(1);
    widget.fire('play');
    expect(player.playing()).toBeTrue();

    widget.fire('finish');
    await settle();
    expect(widget.loaded).toEqual(['https://soundcloud.com/band/2']);
    widget.finishLoad();
    await settle();
    expect(widget.plays).toBe(2);
    expect(soundCloud.widgets.length).toBe(1);
  });

  it('goes from SoundCloud to a direct file without the paused widget pausing the player', async () => {
    await open([entry(1, 'soundcloud'), entry(2, null)]);
    const widget = soundCloud.widgets[0];
    widget.fire('ready');
    widget.fire('finish');
    await settle();
    expect(widget.pauses).toBe(1);
    expect(audio().src).toBe('https://x.com/2.mp3');
    widget.fire('pause');
    await settle();
    expect(player.playing()).toBeTrue();
  });

  it('is paused when the SoundCloud API cannot load', async () => {
    soundCloud.fail = true;
    await open([entry(1, 'soundcloud')]);
    expect(player.playing()).toBeFalse();
    expect(button('.cuento-player-toggle').getAttribute('aria-label')).toBe('Play');
  });

  it('closes on ×', async () => {
    await open([entry(1, null)]);
    button('.cuento-player-close').click();
    await settle();
    expect(pause).toHaveBeenCalled();
    expect(el().querySelector('.cuento-player')).toBeNull();
    expect(el().classList).not.toContain('cuento-player-open');
  });
});
