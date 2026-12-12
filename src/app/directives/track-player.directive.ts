import { AfterViewInit, Directive, ElementRef, Renderer2, inject, input, output } from '@angular/core';
import { SoundCloudWidget, SoundCloudWidgetService } from '../services/soundcloud-widget.service';
import { isPlayableSource } from '../utils/playable-tracks';

/**
 * Wraps the server-rendered player inside its host (an <audio> for direct files, a SoundCloud iframe)
 * so the playlist page can pause it and learn when the user starts it — only one thing plays at a time
 * alongside the floating player. Players of other services are left alone.
 */
@Directive({
  selector: '[appTrackPlayer]',
  standalone: true,
})
export class TrackPlayerDirective implements AfterViewInit {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private renderer = inject(Renderer2);
  private soundCloud = inject(SoundCloudWidgetService);

  sourceSite = input.required<string | null>({ alias: 'appTrackPlayer' });
  started = output<void>();

  private audio: HTMLAudioElement | null = null;
  /** The SoundCloud widget once its iframe has loaded and the API has heard it; null when the API could not load. */
  private widget: Promise<SoundCloudWidget | null> = Promise.resolve(null);

  ngAfterViewInit() {
    if (!isPlayableSource(this.sourceSite())) return;
    this.audio = this.host.nativeElement.querySelector('audio');
    if (this.audio) {
      this.renderer.listen(this.audio, 'play', () => this.started.emit());
      return;
    }
    const iframe = this.host.nativeElement.querySelector('iframe');
    if (iframe) this.widget = this.wrapSoundCloud(iframe);
  }

  pause() {
    this.audio?.pause();
    this.widget.then(w => w?.pause());
  }

  private async wrapSoundCloud(iframe: HTMLIFrameElement): Promise<SoundCloudWidget | null> {
    try {
      const sc = await this.soundCloud.load();
      const widget = sc.Widget(iframe);
      widget.bind(sc.Widget.Events.PLAY, () => this.started.emit());
      const ready = new Promise<SoundCloudWidget>(resolve => widget.bind(sc.Widget.Events.READY, () => resolve(widget)));
      // The API only hears the "ready" message an iframe sends while loading. Reload the iframe so a player
      // that finished loading before the API arrived announces itself again; events are bound once it does.
      this.renderer.setAttribute(iframe, 'src', iframe.getAttribute('src') ?? '');
      return await ready;
    } catch {
      return null;
    }
  }
}
