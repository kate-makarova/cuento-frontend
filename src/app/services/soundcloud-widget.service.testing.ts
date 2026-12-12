import { SoundCloudApi, SoundCloudProgress, SoundCloudWidget, SoundCloudWidgetService } from './soundcloud-widget.service';

/** A SoundCloud widget for specs: records the calls made to it and lets the spec fire the widget's events. */
export class FakeSoundCloudWidget implements SoundCloudWidget {
  plays = 0;
  pauses = 0;
  loaded: string[] = [];
  seeks: number[] = [];
  duration = 0;
  private callbacks = new Map<string, ((data?: SoundCloudProgress) => void)[]>();
  private loadCallback: (() => void) | null = null;

  constructor(public iframe: HTMLIFrameElement) {}

  bind(event: string, callback: (data?: SoundCloudProgress) => void) {
    this.callbacks.set(event, [...(this.callbacks.get(event) ?? []), callback]);
  }

  play() { this.plays++; }
  pause() { this.pauses++; }
  seekTo(milliseconds: number) { this.seeks.push(milliseconds); }
  getDuration(callback: (milliseconds: number) => void) { callback(this.duration); }

  load(url: string, options: { callback?: () => void }) {
    this.loaded.push(url);
    this.loadCallback = options.callback ?? null;
  }

  /** Finishes the last load() as the real widget does once the new track is ready. */
  finishLoad() {
    this.loadCallback?.();
    this.loadCallback = null;
  }

  fire(event: 'ready' | 'play' | 'pause' | 'finish' | 'playProgress', data?: SoundCloudProgress) {
    (this.callbacks.get(event) ?? []).forEach(cb => cb(data));
  }
}

/** Stands in for SoundCloudWidgetService so specs never load the real script. */
export class FakeSoundCloudWidgetService implements Pick<SoundCloudWidgetService, 'load'> {
  widgets: FakeSoundCloudWidget[] = [];
  fail = false;

  load(): Promise<SoundCloudApi> {
    if (this.fail) return Promise.reject(new Error('offline'));
    const widget = Object.assign((iframe: HTMLIFrameElement) => {
      const w = new FakeSoundCloudWidget(iframe);
      this.widgets.push(w);
      return w;
    }, { Events: { READY: 'ready', PLAY: 'play', PAUSE: 'pause', FINISH: 'finish', PLAY_PROGRESS: 'playProgress' } });
    return Promise.resolve({ Widget: widget });
  }
}
