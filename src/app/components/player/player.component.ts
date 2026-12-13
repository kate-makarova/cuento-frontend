import { ChangeDetectionStrategy, Component, ElementRef, Renderer2, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlayerEngine, PlayerService, PlayerTrack } from '../../services/player.service';
import { SoundCloudWidget, SoundCloudWidgetService } from '../../services/soundcloud-widget.service';

const SOUNDCLOUD_PLAYER_URL = 'https://w.soundcloud.com/player/?url=';

/** m:ss, or h:mm:ss from an hour up. */
export function formatPlayerTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const s = String(total % 60).padStart(2, '0');
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * The floating player: a box in the bottom-right corner (a stripe along the bottom on narrow screens) playing
 * the queue PlayerService holds. Direct files play in one <audio> element, reused so mobile browsers let the
 * next track start on its own; SoundCloud tracks play in one hidden widget that loads each track in turn.
 * Only the engine of the current track reports events, so pausing the other one does not pause the player.
 */
@Component({
  selector: 'app-player',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './player.component.html',
  styleUrl: './player.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.cuento-player-open]': 'player.isOpen()' },
})
export class PlayerComponent implements PlayerEngine {
  readonly player = inject(PlayerService);
  private renderer = inject(Renderer2);
  private soundCloud = inject(SoundCloudWidgetService);

  private audio = viewChild.required<ElementRef<HTMLAudioElement>>('audio');
  private soundCloudHost = viewChild.required<ElementRef<HTMLElement>>('soundcloud');

  readonly title = computed(() => {
    const track = this.player.current();
    if (!track) return '';
    return track.title || $localize`:@@player.trackNumber:Track ${track.number}`;
  });
  readonly toggleLabel = computed(() => this.player.playing() ? $localize`:@@player.pause:Pause` : $localize`:@@player.play:Play`);
  readonly elapsed = computed(() => formatPlayerTime(this.player.position()));
  readonly total = computed(() => formatPlayerTime(this.player.duration()));
  readonly canSeek = computed(() => this.player.duration() > 0);
  readonly loopOn = computed(() => this.player.repeat() === 'all');
  readonly loopOneOn = computed(() => this.player.repeat() === 'one');

  /** Which engine plays the current track. */
  private active: 'audio' | 'soundcloud' | null = null;
  /** The SoundCloud widget once its iframe is ready; null when the API could not load. Made on the first SoundCloud track. */
  private widget: Promise<SoundCloudWidget | null> | null = null;

  constructor() {
    this.player.attach(this);
  }

  start(track: PlayerTrack): Promise<boolean> {
    this.pause();
    if (track.sourceSite) {
      this.active = 'soundcloud';
      return this.startSoundCloud(track.url);
    }
    this.active = 'audio';
    this.renderer.setProperty(this.audio().nativeElement, 'src', track.url);
    return this.playAudio();
  }

  resume(): Promise<boolean> {
    if (this.active === 'audio') return this.playAudio();
    if (this.active === 'soundcloud') return this.playSoundCloud();
    return Promise.resolve(false);
  }

  pause() {
    this.audio().nativeElement.pause();
    this.widget?.then(w => w?.pause());
  }

  seek(seconds: number) {
    if (this.active === 'audio') this.renderer.setProperty(this.audio().nativeElement, 'currentTime', seconds);
    else this.widget?.then(w => w?.seekTo(seconds * 1000));
  }

  onAudioPlay() {
    if (this.active === 'audio') this.player.onStarted();
  }

  onAudioPause() {
    if (this.active === 'audio') this.player.onPaused();
  }

  onAudioEnded() {
    if (this.active === 'audio') this.player.onEnded();
  }

  onAudioTime() {
    if (this.active === 'audio') this.player.onProgress(this.audio().nativeElement.currentTime);
  }

  onAudioDuration() {
    if (this.active === 'audio') this.player.onDuration(this.audio().nativeElement.duration);
  }

  private async playAudio(): Promise<boolean> {
    try {
      await this.audio().nativeElement.play();
      return true;
    } catch {
      return false;
    }
  }

  /** Plays the widget once it is ready, unless the user has moved on to a direct file meanwhile. */
  private async playSoundCloud(): Promise<boolean> {
    const widget = await this.widget;
    if (!widget || this.active !== 'soundcloud') return false;
    widget.play();
    return true;
  }

  /** The first SoundCloud track builds the widget with it; later ones are loaded into the same widget. */
  private async startSoundCloud(url: string): Promise<boolean> {
    if (!this.widget) {
      this.widget = this.createWidget(url);
      return this.playSoundCloud();
    }
    const widget = await this.widget;
    if (!widget) return false;
    return new Promise(resolve => widget.load(url, {
      callback: () => {
        // The user may have moved to a direct file while SoundCloud was loading.
        if (this.active === 'soundcloud') widget.play();
        resolve(true);
      },
    }));
  }

  private async createWidget(url: string): Promise<SoundCloudWidget | null> {
    try {
      const sc = await this.soundCloud.load();
      const iframe = this.renderer.createElement('iframe') as HTMLIFrameElement;
      this.renderer.setAttribute(iframe, 'src', SOUNDCLOUD_PLAYER_URL + encodeURIComponent(url));
      this.renderer.setAttribute(iframe, 'allow', 'autoplay');
      this.renderer.appendChild(this.soundCloudHost().nativeElement, iframe);
      const widget = sc.Widget(iframe);
      const ready = new Promise<SoundCloudWidget>(resolve => widget.bind(sc.Widget.Events.READY, () => resolve(widget)));
      const ifActive = (fn: () => void) => () => { if (this.active === 'soundcloud') fn(); };
      widget.bind(sc.Widget.Events.PLAY, ifActive(() => {
        this.player.onStarted();
        widget.getDuration(ms => this.player.onDuration(ms / 1000));
      }));
      widget.bind(sc.Widget.Events.PAUSE, ifActive(() => this.player.onPaused()));
      widget.bind(sc.Widget.Events.FINISH, ifActive(() => this.player.onEnded()));
      widget.bind(sc.Widget.Events.PLAY_PROGRESS, data => {
        if (this.active === 'soundcloud' && data) this.player.onProgress(data.currentPosition / 1000);
      });
      return await ready;
    } catch {
      this.widget = null;
      return null;
    }
  }
}
