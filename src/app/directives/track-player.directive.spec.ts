import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TrackPlayerDirective, isPlayAllSource } from './track-player.directive';
import { SoundCloudWidgetService } from '../services/soundcloud-widget.service';
import { FakeSoundCloudWidgetService } from '../services/soundcloud-widget.service.testing';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';

@Component({
  standalone: true,
  imports: [TrackPlayerDirective, SafeHtmlPipe],
  template: `<div [innerHTML]="html() | safeHtml" [appTrackPlayer]="source()" (started)="started = started + 1" (ended)="ended = ended + 1"></div>`,
})
class HostComponent {
  html = signal('');
  source = signal<string | null>(null);
  started = 0;
  ended = 0;
  player = viewChild.required(TrackPlayerDirective);
}

const AUDIO = '<audio src="https://x.com/a.mp3" controls="true"></audio>';
const SOUNDCLOUD = '<iframe src="https://w.soundcloud.com/player/?url=x" loading="lazy"></iframe>';
const SPOTIFY = '<iframe src="https://open.spotify.com/embed/track/1"></iframe>';

describe('isPlayAllSource', () => {
  const cases: { name: string; source: string | null; expected: boolean }[] = [
    { name: 'direct file', source: null, expected: true },
    { name: 'empty source', source: '', expected: true },
    { name: 'soundcloud', source: 'soundcloud', expected: true },
    { name: 'soundcloud any case', source: 'SoundCloud', expected: true },
    { name: 'spotify', source: 'spotify', expected: false },
    { name: 'archive', source: 'archive', expected: false },
    { name: 'bandcamp', source: 'bandcamp', expected: false },
  ];
  cases.forEach(c => it(c.name, () => expect(isPlayAllSource(c.source)).toBe(c.expected)));
});

describe('TrackPlayerDirective', () => {
  let soundCloud: FakeSoundCloudWidgetService;

  function create(html: string, source: string | null) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.html.set(html);
    fixture.componentInstance.source.set(source);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    soundCloud = new FakeSoundCloudWidgetService();
    TestBed.configureTestingModule({ providers: [{ provide: SoundCloudWidgetService, useValue: soundCloud }] });
  });

  it('plays a direct audio file and reports when it starts and ends', async () => {
    const play = spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.resolve());
    const fixture = create(AUDIO, null);
    const host = fixture.componentInstance;
    expect(await host.player().play()).toBeTrue();
    expect(play).toHaveBeenCalled();
    const audio = fixture.nativeElement.querySelector('audio') as HTMLAudioElement;
    audio.dispatchEvent(new Event('play'));
    audio.dispatchEvent(new Event('ended'));
    expect(host.started).toBe(1);
    expect(host.ended).toBe(1);
  });

  it('reports false when the browser refuses to start the audio file', async () => {
    spyOn(HTMLMediaElement.prototype, 'play').and.returnValue(Promise.reject(new Error('NotAllowedError')));
    const fixture = create(AUDIO, null);
    expect(await fixture.componentInstance.player().play()).toBeFalse();
  });

  it('pauses a direct audio file', () => {
    const pause = spyOn(HTMLMediaElement.prototype, 'pause');
    const fixture = create(AUDIO, null);
    fixture.componentInstance.player().pause();
    expect(pause).toHaveBeenCalled();
  });

  it('leaves players of other services alone', async () => {
    const fixture = create(SPOTIFY, 'spotify');
    expect(await fixture.componentInstance.player().play()).toBeFalse();
    expect(soundCloud.widgets.length).toBe(0);
  });

  it('wraps a SoundCloud iframe, reloads it, and plays it once the widget is ready', async () => {
    const fixture = create(SOUNDCLOUD, 'soundcloud');
    const host = fixture.componentInstance;
    await fixture.whenStable();
    const widget = soundCloud.widgets[0];
    expect(widget.iframe.getAttribute('src')).toBe('https://w.soundcloud.com/player/?url=x');

    const playing = host.player().play();
    expect(widget.iframe.hasAttribute('loading')).toBeFalse();
    expect(widget.plays).toBe(0);
    widget.fire('ready');
    expect(await playing).toBeTrue();
    expect(widget.plays).toBe(1);

    widget.fire('play');
    widget.fire('finish');
    expect(host.started).toBe(1);
    expect(host.ended).toBe(1);

    host.player().pause();
    await Promise.resolve();
    expect(widget.pauses).toBe(1);
  });

  it('reports false for SoundCloud when the widget API cannot load', async () => {
    soundCloud.fail = true;
    const fixture = create(SOUNDCLOUD, 'soundcloud');
    expect(await fixture.componentInstance.player().play()).toBeFalse();
  });
});
