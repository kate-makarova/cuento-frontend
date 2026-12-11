import { AfterViewInit, Directive, ElementRef, Renderer2, inject, input, output } from '@angular/core';
import { SoundCloudWidget, SoundCloudWidgetService } from '../services/soundcloud-widget.service';

/** Sources whose player Play all can start and hear finish: direct audio files (no source) and SoundCloud. */
export function isPlayAllSource(sourceSite: string | null): boolean {
  return !sourceSite || sourceSite.toLowerCase() === 'soundcloud';
}

/**
 * Wraps the server-rendered player inside its host (an <audio> for direct files, a SoundCloud iframe)
 * so the playlist page can start and pause it and learn when it starts or finishes.
 * Players of other services are left alone: play() reports false for them.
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
  ended = output<void>();

  private audio: HTMLAudioElement | null = null;
  private iframe: HTMLIFrameElement | null = null;
  /** The SoundCloud widget once its iframe has loaded and the API has heard it; null when the API could not load. */
  private widget: Promise<SoundCloudWidget | null> = Promise.resolve(null);

  ngAfterViewInit() {
    if (!isPlayAllSource(this.sourceSite())) return;
    this.audio = this.host.nativeElement.querySelector('audio');
    if (this.audio) {
      this.renderer.listen(this.audio, 'play', () => this.started.emit());
      this.renderer.listen(this.audio, 'ended', () => this.ended.emit());
      return;
    }
    this.iframe = this.host.nativeElement.querySelector('iframe');
    if (this.iframe) this.widget = this.wrapSoundCloud(this.iframe);
  }

  /** Starts the player; resolves false when it cannot be started (unsupported source, browser refused, API not loaded). */
  async play(): Promise<boolean> {
    if (this.audio) {
      try {
        await this.audio.play();
        return true;
      } catch {
        return false;
      }
    }
    if (!this.iframe) return false;
    // A lazy iframe below the fold has not loaded yet: load it now, then play once it is ready.
    this.renderer.removeAttribute(this.iframe, 'loading');
    const widget = await this.widget;
    widget?.play();
    return widget !== null;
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
      widget.bind(sc.Widget.Events.FINISH, () => this.ended.emit());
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
