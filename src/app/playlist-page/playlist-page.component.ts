import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChildren } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PlaylistService } from '../services/playlist.service';
import { PlaylistEditorComponent } from '../components/playlist-editor/playlist-editor.component';
import { Playlist, PlaylistEntry } from '../models/Playlist';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { TrackPlayerDirective, isPlayAllSource } from '../directives/track-player.directive';

/** Index of the first track after `after` that Play all can play, or null when none is left. */
export function nextPlayAllTrack(entries: PlaylistEntry[], after: number): number | null {
  for (let i = after + 1; i < entries.length; i++) {
    if (isPlayAllSource(entries[i].source_site)) return i;
  }
  return null;
}

/**
 * A playlist as a list of tracks (title only when the track has one), each with the player a post would show for the same [audio] link
 * (built on the server; rendered through safeHtml like post content). Its editor for those allowed.
 * Play all plays direct audio files and SoundCloud tracks in turn, skipping other services.
 */
@Component({
  selector: 'app-playlist-page',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [RouterLink, PlaylistEditorComponent, SafeHtmlPipe, TrackPlayerDirective],
  templateUrl: './playlist-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaylistPageComponent implements OnInit {
  private playlistService = inject(PlaylistService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  playlist = signal<Playlist | null>(null);
  notFound = signal(false);
  editing = signal(false);
  /** Index of the track Play all is on; null when Play all is not running. */
  playingIndex = signal<number | null>(null);
  canPlayAll = computed(() => nextPlayAllTrack(this.playlist()?.entries ?? [], -1) !== null);

  private players = viewChildren(TrackPlayerDirective);

  ngOnInit() {
    this.destroyRef.onDestroy(() => this.stopPlaying());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.stopPlaying();
      this.editing.set(false);
      this.load(Number(params.get('id')));
    });
  }

  private load(id: number) {
    this.notFound.set(false);
    this.playlistService.get(id).subscribe({
      next: p => this.playlist.set(p),
      error: () => {
        this.playlist.set(null);
        this.notFound.set(true);
      },
    });
  }

  openEditor() {
    this.stopPlaying();
    this.editing.set(true);
  }

  playAll() {
    this.playTrack(nextPlayAllTrack(this.playlist()?.entries ?? [], -1));
  }

  stopPlaying() {
    const current = this.playingIndex();
    if (current !== null) this.players()[current]?.pause();
    this.playingIndex.set(null);
  }

  /** A track was started by hand while Play all runs: stop the current one and carry on from there. */
  onTrackStarted(index: number) {
    const current = this.playingIndex();
    if (current === null || current === index) return;
    this.players()[current]?.pause();
    this.playingIndex.set(index);
  }

  onTrackEnded(index: number) {
    if (this.playingIndex() !== index) return;
    this.playTrack(nextPlayAllTrack(this.playlist()?.entries ?? [], index));
  }

  /** Starts the track at index, or ends Play all when there is none or the browser refuses to start it. */
  private async playTrack(index: number | null) {
    this.playingIndex.set(index);
    if (index === null) return;
    const started = await this.players()[index]?.play();
    if (!started && this.playingIndex() === index) this.playingIndex.set(null);
  }

  closeEditor() {
    this.editing.set(false);
    const p = this.playlist();
    if (p) this.load(p.id);
  }

  onDeleted() {
    this.router.navigate(['/my-playlists']);
  }
}
