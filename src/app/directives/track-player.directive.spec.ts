import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TrackPlayerDirective } from './track-player.directive';
import { SoundCloudWidgetService } from '../services/soundcloud-widget.service';
import { FakeSoundCloudWidgetService } from '../services/soundcloud-widget.service.testing';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';

@Component({
  standalone: true,
  imports: [TrackPlayerDirective, SafeHtmlPipe],
  template: `<div [innerHTML]="html() | safeHtml" [appTrackPlayer]="source()" (started)="started = started + 1"></div>`,
})
class HostComponent {
  html = signal('');
  source = signal<string | null>(null);
  started = 0;
  player = viewChild.required(TrackPlayerDirective);
}

const AUDIO = '<audio src="https://x.com/a.mp3" controls="true"></audio>';
const SOUNDCLOUD = '<iframe src="https://w.soundcloud.com/player/?url=x" loading="lazy"></iframe>';
const SPOTIFY = '<iframe src="https://open.spotify.com/embed/track/1"></iframe>';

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

  it('reports when the user starts a direct audio file', () => {
    const fixture = create(AUDIO, null);
    fixture.nativeElement.querySelector('audio').dispatchEvent(new Event('play'));
    expect(fixture.componentInstance.started).toBe(1);
  });

  it('pauses a direct audio file', () => {
    const pause = spyOn(HTMLMediaElement.prototype, 'pause');
    const fixture = create(AUDIO, null);
    fixture.componentInstance.player().pause();
    expect(pause).toHaveBeenCalled();
  });

  it('leaves players of other services alone', async () => {
    const fixture = create(SPOTIFY, 'spotify');
    await fixture.whenStable();
    expect(soundCloud.widgets.length).toBe(0);
  });

  it('wraps a SoundCloud iframe, reloads it, reports when it starts, and pauses it once ready', async () => {
    const fixture = create(SOUNDCLOUD, 'soundcloud');
    const host = fixture.componentInstance;
    await fixture.whenStable();
    const widget = soundCloud.widgets[0];
    expect(widget.iframe.getAttribute('src')).toBe('https://w.soundcloud.com/player/?url=x');

    widget.fire('play');
    expect(host.started).toBe(1);

    host.player().pause();
    widget.fire('ready');
    await new Promise(resolve => setTimeout(resolve));
    expect(widget.pauses).toBe(1);
  });

  it('does nothing on pause when the SoundCloud API cannot load', async () => {
    soundCloud.fail = true;
    const fixture = create(SOUNDCLOUD, 'soundcloud');
    await fixture.whenStable();
    expect(() => fixture.componentInstance.player().pause()).not.toThrow();
    expect(soundCloud.widgets.length).toBe(0);
  });
});
