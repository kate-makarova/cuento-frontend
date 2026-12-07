import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PlaylistService } from '../services/playlist.service';
import { PlaylistEditorComponent } from '../components/playlist-editor/playlist-editor.component';
import { Playlist } from '../models/Playlist';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';

/**
 * A playlist as a list of tracks (title only when the track has one), each with the player a post would show for the same [audio] link
 * (built on the server; rendered through safeHtml like post content). Its editor for those allowed.
 */
@Component({
  selector: 'app-playlist-page',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [RouterLink, PlaylistEditorComponent, SafeHtmlPipe],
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

  closeEditor() {
    this.editing.set(false);
    const p = this.playlist();
    if (p) this.load(p.id);
  }

  onDeleted() {
    this.router.navigate(['/my-playlists']);
  }
}
