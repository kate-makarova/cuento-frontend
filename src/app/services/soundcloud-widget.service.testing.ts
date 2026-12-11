import { SoundCloudApi, SoundCloudWidget, SoundCloudWidgetService } from './soundcloud-widget.service';

/** A SoundCloud widget for specs: records play/pause calls and lets the spec fire the widget's events. */
export class FakeSoundCloudWidget implements SoundCloudWidget {
  plays = 0;
  pauses = 0;
  private callbacks = new Map<string, (() => void)[]>();

  constructor(public iframe: HTMLIFrameElement) {}

  bind(event: string, callback: () => void) {
    this.callbacks.set(event, [...(this.callbacks.get(event) ?? []), callback]);
  }

  play() { this.plays++; }
  pause() { this.pauses++; }

  fire(event: 'ready' | 'play' | 'finish') {
    (this.callbacks.get(event) ?? []).forEach(cb => cb());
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
    }, { Events: { READY: 'ready', PLAY: 'play', FINISH: 'finish' } });
    return Promise.resolve({ Widget: widget });
  }
}
