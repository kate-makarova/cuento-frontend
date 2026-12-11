import { DOCUMENT, Injectable, RendererFactory2, inject } from '@angular/core';

/** The part of SoundCloud's Widget API (https://w.soundcloud.com/player/api.js) the playlist uses. */
export interface SoundCloudWidget {
  bind(event: string, callback: () => void): void;
  play(): void;
  pause(): void;
}

export interface SoundCloudApi {
  Widget: ((iframe: HTMLIFrameElement) => SoundCloudWidget) & { Events: { READY: string; PLAY: string; FINISH: string } };
}

const API_URL = 'https://w.soundcloud.com/player/api.js';

/** Loads SoundCloud's Widget API once, on first use, and wraps embedded SoundCloud iframes with it. */
@Injectable({ providedIn: 'root' })
export class SoundCloudWidgetService {
  private doc = inject(DOCUMENT);
  private renderer = inject(RendererFactory2).createRenderer(null, null);
  private api: Promise<SoundCloudApi> | null = null;

  load(): Promise<SoundCloudApi> {
    const win = this.doc.defaultView as (Window & { SC?: SoundCloudApi }) | null;
    if (win?.SC?.Widget) return Promise.resolve(win.SC);
    if (!this.api) {
      this.api = new Promise((resolve, reject) => {
        const script = this.renderer.createElement('script') as HTMLScriptElement;
        this.renderer.setAttribute(script, 'src', API_URL);
        this.renderer.listen(script, 'load', () => win?.SC?.Widget ? resolve(win.SC) : reject(new Error('SoundCloud API missing')));
        this.renderer.listen(script, 'error', () => {
          this.api = null;
          reject(new Error('SoundCloud API failed to load'));
        });
        this.renderer.appendChild(this.doc.head, script);
      });
    }
    return this.api;
  }
}
