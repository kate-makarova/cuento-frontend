import { TestBed } from '@angular/core/testing';
import { PlayerEngine, PlayerRepeat, PlayerService, PlayerTrack } from './player.service';
import { Playlist, PlaylistEntry } from '../models/Playlist';

/** Records what the service asks of it; start() resolves with `result` unless the spec holds it with `hold`. */
class FakeEngine implements PlayerEngine {
  started: PlayerTrack[] = [];
  resumes = 0;
  pauses = 0;
  seeks: number[] = [];
  result = true;
  hold = false;
  private held: ((ok: boolean) => void)[] = [];

  start(track: PlayerTrack): Promise<boolean> {
    this.started.push(track);
    if (this.hold) return new Promise(resolve => this.held.push(resolve));
    return Promise.resolve(this.result);
  }

  resume() {
    this.resumes++;
    return Promise.resolve(this.result);
  }

  pause() { this.pauses++; }
  seek(seconds: number) { this.seeks.push(seconds); }

  release(index: number, ok: boolean) {
    this.held[index](ok);
  }
}

function entry(id: number, sourceSite: string | null, title: string | null = null): PlaylistEntry {
  return { id, title, url: `https://x.com/${id}`, source_site: sourceSite, position: id, player_html: '' };
}

function playlist(entries: PlaylistEntry[]): Playlist {
  return { id: 4, name: 'Battle themes', created_by: 2, owner_name: 'member', can_edit: false, can_delete: false, can_manage_access: false, entries };
}

const MIXED = playlist([
  entry(1, 'spotify'),
  entry(2, null, 'Charge'),
  entry(3, 'soundcloud'),
  entry(4, 'bandcamp'),
  entry(5, null),
]);

describe('PlayerService', () => {
  let service: PlayerService;
  let engine: FakeEngine;

  beforeEach(() => {
    service = TestBed.inject(PlayerService);
    engine = new FakeEngine();
    service.attach(engine);
  });

  async function openAt(index: number) {
    service.open(MIXED);
    await Promise.resolve();
    for (let i = 0; i < index; i++) {
      service.next();
      await Promise.resolve();
    }
  }

  it('queues only the tracks it can play, numbered by their place in the playlist, and starts the first', async () => {
    service.open(MIXED);
    await Promise.resolve();
    const q = service.queue()!;
    expect(q.playlistId).toBe(4);
    expect(q.playlistName).toBe('Battle themes');
    expect(q.tracks.map(t => t.number)).toEqual([2, 3, 5]);
    expect(engine.started.map(t => t.url)).toEqual(['https://x.com/2']);
    expect(service.current()?.title).toBe('Charge');
    expect(service.playing()).toBeTrue();
    expect(service.isOpen()).toBeTrue();
  });

  it('stays closed when no track can be played', () => {
    service.open(playlist([entry(1, 'spotify'), entry(2, 'archive')]));
    expect(service.isOpen()).toBeFalse();
    expect(engine.started).toEqual([]);
  });

  it('replaces the queue when another playlist is opened', async () => {
    await openAt(2);
    service.open(playlist([entry(9, 'soundcloud')]));
    await Promise.resolve();
    expect(service.index()).toBe(0);
    expect(service.queue()!.tracks.map(t => t.url)).toEqual(['https://x.com/9']);
  });

  it('goes to the next track and stops offering one on the last', async () => {
    await openAt(0);
    expect(service.hasNext()).toBeTrue();
    service.next();
    service.next();
    expect(service.index()).toBe(2);
    expect(service.hasNext()).toBeFalse();
    service.next();
    expect(service.index()).toBe(2);
    expect(engine.started.length).toBe(3);
  });

  describe('previous', () => {
    const cases: { name: string; index: number; position: number; expectedIndex: number; seeksToStart: boolean }[] = [
      { name: 'restarts the first track', index: 0, position: 1, expectedIndex: 0, seeksToStart: true },
      { name: 'goes back near the start of a track', index: 1, position: 2, expectedIndex: 0, seeksToStart: false },
      { name: 'restarts a track played past 3 seconds', index: 1, position: 5, expectedIndex: 1, seeksToStart: true },
    ];
    cases.forEach(c => it(c.name, async () => {
      await openAt(c.index);
      service.onProgress(c.position);
      service.previous();
      expect(service.index()).toBe(c.expectedIndex);
      expect(engine.seeks).toEqual(c.seeksToStart ? [0] : []);
      expect(service.position()).toBe(0);
    }));
  });

  it('plays the next track when one ends, and stays open and paused after the last', async () => {
    await openAt(0);
    service.onEnded();
    await Promise.resolve();
    expect(service.index()).toBe(1);
    expect(engine.started.length).toBe(2);
    service.onEnded();
    await Promise.resolve();
    service.onEnded();
    expect(service.index()).toBe(2);
    expect(service.playing()).toBeFalse();
    expect(service.isOpen()).toBeTrue();
  });

  describe('when a track ends', () => {
    const cases: { name: string; repeat: PlayerRepeat; index: number; expectedIndex: number; restarts: boolean; playing: boolean }[] = [
      { name: 'stays paused after the last one without repeat', repeat: 'off', index: 2, expectedIndex: 2, restarts: false, playing: false },
      { name: 'plays the next one when repeating all', repeat: 'all', index: 1, expectedIndex: 2, restarts: false, playing: true },
      { name: 'goes back to the first after the last when repeating all', repeat: 'all', index: 2, expectedIndex: 0, restarts: false, playing: true },
      { name: 'starts the same one over when repeating one', repeat: 'one', index: 1, expectedIndex: 1, restarts: true, playing: true },
    ];
    cases.forEach(c => it(c.name, async () => {
      await openAt(c.index);
      if (c.repeat !== 'off') service.toggleRepeat(c.repeat);
      service.onProgress(120);
      const started = engine.started.length;
      service.onEnded();
      await Promise.resolve();
      expect(service.index()).toBe(c.expectedIndex);
      expect(engine.seeks).toEqual(c.restarts ? [0] : []);
      expect(engine.resumes).toBe(c.restarts ? 1 : 0);
      expect(engine.started.length).toBe(c.playing && !c.restarts ? started + 1 : started);
      expect(service.position()).toBe(c.playing ? 0 : 120);
      expect(service.playing()).toBe(c.playing);
    }));
  });

  it('offers Next on the last track when repeating all, and goes back to the first', async () => {
    await openAt(2);
    service.toggleRepeat('all');
    expect(service.hasNext()).toBeTrue();
    service.next();
    await Promise.resolve();
    expect(service.index()).toBe(0);
    expect(engine.started[engine.started.length - 1].number).toBe(2);
  });

  it('turns a repeat mode on and off, one at a time', () => {
    expect(service.repeat()).toBe('off');
    service.toggleRepeat('all');
    expect(service.repeat()).toBe('all');
    service.toggleRepeat('one');
    expect(service.repeat()).toBe('one');
    service.toggleRepeat('one');
    expect(service.repeat()).toBe('off');
  });

  it('keeps the repeat mode after closing', async () => {
    await openAt(0);
    service.toggleRepeat('one');
    service.close();
    expect(service.repeat()).toBe('one');
  });

  it('pauses and resumes', async () => {
    await openAt(0);
    service.toggle();
    expect(engine.pauses).toBe(1);
    expect(service.playing()).toBeFalse();
    service.toggle();
    await Promise.resolve();
    expect(engine.resumes).toBe(1);
    expect(service.playing()).toBeTrue();
  });

  it('is paused when the browser refuses to start a track', async () => {
    engine.result = false;
    await openAt(0);
    expect(service.playing()).toBeFalse();
    expect(service.isOpen()).toBeTrue();
  });

  it('ignores a track that finishes loading after the user moved on', async () => {
    engine.hold = true;
    service.open(MIXED);
    service.next();
    engine.release(1, true);
    await Promise.resolve();
    expect(service.playing()).toBeTrue();
    engine.release(0, false);
    await Promise.resolve();
    expect(service.playing()).toBeTrue();
    expect(service.index()).toBe(1);
  });

  it('follows what the engine reports', async () => {
    await openAt(0);
    service.onPaused();
    expect(service.playing()).toBeFalse();
    service.onStarted();
    expect(service.playing()).toBeTrue();
    service.onProgress(12);
    service.onDuration(200);
    expect(service.position()).toBe(12);
    expect(service.duration()).toBe(200);
    service.onDuration(Infinity);
    expect(service.duration()).toBe(0);
  });

  it('seeks within the track', async () => {
    await openAt(0);
    service.seek(42);
    expect(engine.seeks).toEqual([42]);
    expect(service.position()).toBe(42);
  });

  it('clears everything on close', async () => {
    await openAt(1);
    service.onProgress(30);
    service.close();
    expect(engine.pauses).toBe(1);
    expect(service.isOpen()).toBeFalse();
    expect(service.current()).toBeNull();
    expect(service.playing()).toBeFalse();
    expect(service.index()).toBe(0);
    expect(service.position()).toBe(0);
  });
});
