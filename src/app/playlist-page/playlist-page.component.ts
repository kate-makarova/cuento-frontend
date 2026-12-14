import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked, viewChildren } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PlaylistService } from '../services/playlist.service';
import { PlaylistEditorComponent } from '../components/playlist-editor/playlist-editor.component';
import { Playlist } from '../models/Playlist';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { TrackPlayerDirective } from '../directives/track-player.directive';
import { PlayerService } from '../services/player.service';
import { isPlayableSource } from '../utils/playable-tracks';

/**
 * A playlist as a list of tracks (title only when the track has one), each with the player a post would show for the same [audio] link
 * (built on the server; rendered through safeHtml like post content). Its editor for those allowed.
 * Open player hands the playlist to the floating player, which plays direct audio files and SoundCloud tracks,
 * skipping other services. A track started on the page pauses the floating player, and the other way round.
 */
import { EntityAccessComponent } from '../components/entity-access/entity-access.component';
@Component({
  selector: 'app-playlist-page',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [RouterLink, PlaylistEditorComponent, SafeHtmlPipe, TrackPlayerDirective, EntityAccessComponent],
  templateUrl: './playlist-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaylistPageComponent implements OnInit {
  private playlistService = inject(PlaylistService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private player = inject(PlayerService);

  playlist = signal<Playlist | null>(null);
  notFound = signal(false);
  editing = signal(false);
  canOpenPlayer = computed(() => (this.playlist()?.entries ?? []).some(e => isPlayableSource(e.source_site)));

  private players = viewChildren(TrackPlayerDirective);

  constructor() {
    effect(() => {
      if (this.player.playing()) untracked(() => this.players().forEach(p => p.pause()));
    });
  }

  ngOnInit() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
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
    this.editing.set(true);
  }

  openPlayer() {
    const p = this.playlist();
    if (p) this.player.open(p);
  }

  /** The user started a track on the page: the floating player gives way. */
  onTrackStarted() {
    if (this.player.playing()) this.player.pause();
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
