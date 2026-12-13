import { Injectable, computed, signal } from '@angular/core';
import { Playlist } from '../models/Playlist';
import { isPlayableSource } from '../utils/playable-tracks';

/** A track the player can play. number is its place in the playlist (from 1), shown when it has no title. */
export interface PlayerTrack {
  title: string | null;
  number: number;
  url: string;
  sourceSite: string | null;
}

export interface PlayerQueue {
  playlistId: number;
  playlistName: string;
  tracks: PlayerTrack[];
}

/** What makes the sound: PlayerComponent, which reports back through the service's on* methods. */
export interface PlayerEngine {
  /** Loads the track and starts it; resolves false when it cannot be started. */
  start(track: PlayerTrack): Promise<boolean>;
  /** Carries on with the loaded track; resolves false when it cannot be started. */
  resume(): Promise<boolean>;
  pause(): void;
  seek(seconds: number): void;
}

/** off: stop after the last track; all: go back to the first after the last; one: repeat the current track. */
export type PlayerRepeat = 'off' | 'all' | 'one';

/** Previous restarts the current track instead of going back once it has played longer than this. */
const RESTART_AFTER_SECONDS = 3;

/**
 * The floating player's state: the playlist being played (only tracks it can play), the current track,
 * whether it plays, and the position. Lives at the root so the music goes on while the user browses.
 */
@Injectable({ providedIn: 'root' })
export class PlayerService {
  readonly queue = signal<PlayerQueue | null>(null);
  readonly index = signal(0);
  readonly playing = signal(false);
  /** Seconds into the current track. */
  readonly position = signal(0);
  /** Length of the current track in seconds; 0 until known. */
  readonly duration = signal(0);
  /** Kept for the session: it outlives close() and the next playlist. */
  readonly repeat = signal<PlayerRepeat>('off');

  readonly isOpen = computed(() => this.queue() !== null);
  readonly current = computed(() => this.queue()?.tracks[this.index()] ?? null);
  readonly hasNext = computed(() => this.repeat() === 'all' || !this.isLast());
  private readonly isLast = computed(() => this.index() >= (this.queue()?.tracks.length ?? 0) - 1);

  private engine: PlayerEngine | null = null;

  attach(engine: PlayerEngine) {
    this.engine = engine;
  }

  /** Queues the playlist's playable tracks and starts the first. Does nothing when none can be played. */
  open(playlist: Playlist) {
    const tracks = playlist.entries
      .map((e, i): PlayerTrack => ({ title: e.title, number: i + 1, url: e.url, sourceSite: e.source_site }))
      .filter(t => isPlayableSource(t.sourceSite));
    if (tracks.length === 0) return;
    this.queue.set({ playlistId: playlist.id, playlistName: playlist.name, tracks });
    this.startAt(0);
  }

  toggle() {
    if (this.playing()) this.pause();
    else this.resume();
  }

  pause() {
    this.engine?.pause();
    this.playing.set(false);
  }

  next() {
    if (this.hasNext()) this.startAt(this.nextIndex());
  }

  /** Turns the mode on, or off when it is already on; the other mode goes off. */
  toggleRepeat(mode: Exclude<PlayerRepeat, 'off'>) {
    this.repeat.update(current => current === mode ? 'off' : mode);
  }

  /** Back to the start of the track once it has played a while (and on the first track), otherwise the track before. */
  previous() {
    if (this.index() === 0 || this.position() > RESTART_AFTER_SECONDS) this.seek(0);
    else this.startAt(this.index() - 1);
  }

  seek(seconds: number) {
    this.engine?.seek(seconds);
    this.position.set(seconds);
  }

  close() {
    this.engine?.pause();
    this.queue.set(null);
    this.index.set(0);
    this.playing.set(false);
    this.position.set(0);
    this.duration.set(0);
  }

  onStarted() {
    this.playing.set(true);
  }

  onPaused() {
    this.playing.set(false);
  }

  onProgress(seconds: number) {
    this.position.set(seconds);
  }

  onDuration(seconds: number) {
    this.duration.set(Number.isFinite(seconds) ? seconds : 0);
  }

  /**
   * The current track finished: it starts over when repeating one track, otherwise the next one starts
   * (the first after the last when repeating all); after the last one the player stays open, paused.
   */
  onEnded() {
    if (this.repeat() === 'one') {
      this.seek(0);
      this.resume();
    } else if (this.hasNext()) {
      this.startAt(this.nextIndex());
    } else {
      this.playing.set(false);
    }
  }

  /** The track after the current one; the first after the last. */
  private nextIndex(): number {
    return this.isLast() ? 0 : this.index() + 1;
  }

  private async resume() {
    const track = this.current();
    const started = (await this.engine?.resume()) ?? false;
    if (this.current() === track) this.playing.set(started);
  }

  private async startAt(index: number) {
    this.index.set(index);
    this.position.set(0);
    this.duration.set(0);
    const track = this.current();
    if (!track) return;
    const started = (await this.engine?.start(track)) ?? false;
    // Next/Previous/Close may have moved on while this track was loading.
    if (this.current() === track) this.playing.set(started);
  }
}
