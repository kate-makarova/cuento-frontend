import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { PlaylistService } from '../../services/playlist.service';
import { AssociationTargetType, MyPlaylist, PlaylistAssociation } from '../../models/Playlist';

/**
 * The playlists attached to a character, wanted character or scene. Approved ones for everyone
 * allowed to see associations; proposals, with Approve/Decline, only for the one who decides;
 * and a picker to attach one of your own playlists.
 */
@Component({
  selector: 'app-associations-block',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './associations-block.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssociationsBlockComponent {
  private playlistService = inject(PlaylistService);

  entityType = input.required<AssociationTargetType>();
  entityId = input.required<number>();

  approved = signal<PlaylistAssociation[]>([]);
  pending = signal<PlaylistAssociation[]>([]);
  canAttach = signal(false);
  pickerOpen = signal(false);
  myPlaylists = signal<MyPlaylist[]>([]);
  selectedPlaylistId = signal<number | null>(null);
  notice = signal('');
  error = signal('');

  visible = computed(() => this.approved().length > 0 || this.pending().length > 0 || this.canAttach());
  /** Own playlists not already attached here (approved or proposed). */
  attachable = computed(() => {
    const attached = new Set([...this.approved(), ...this.pending()].map(a => a.playlist_id));
    return this.myPlaylists().filter(p => !attached.has(p.id));
  });

  constructor() {
    effect(() => {
      const type = this.entityType();
      const id = this.entityId();
      untracked(() => this.load(type, id));
    });
  }

  private load(type: AssociationTargetType, id: number) {
    this.playlistService.associations(type, id).subscribe({
      next: res => {
        this.approved.set(res.approved);
        this.pending.set(res.pending);
        this.canAttach.set(res.can_attach);
      },
      error: () => {
        this.approved.set([]);
        this.pending.set([]);
        this.canAttach.set(false);
      },
    });
  }

  private reload() {
    this.load(this.entityType(), this.entityId());
  }

  private fail(err: any) {
    this.error.set(err?.error?.error ?? $localize`:@@associations.failed:Something went wrong. Please try again.`);
  }

  openPicker() {
    this.pickerOpen.set(true);
    this.notice.set('');
    this.error.set('');
    this.playlistService.mine(1).subscribe({
      next: res => {
        this.myPlaylists.set(res.playlists);
        this.selectedPlaylistId.set(null);
      },
      error: err => this.fail(err),
    });
  }

  attach() {
    const playlistId = this.selectedPlaylistId();
    if (playlistId === null) return;
    this.error.set('');
    this.playlistService.attach({ playlist_id: playlistId, entity_type: this.entityType(), entity_id: this.entityId() }).subscribe({
      next: res => {
        this.pickerOpen.set(false);
        this.notice.set(res.status === 'pending'
          ? $localize`:@@associations.proposed:Your playlist was proposed. It will appear here once it is approved.`
          : $localize`:@@associations.attached:Playlist attached.`);
        this.reload();
      },
      error: err => this.fail(err),
    });
  }

  private act(request: Observable<unknown>) {
    this.error.set('');
    this.notice.set('');
    request.subscribe({ next: () => this.reload(), error: err => this.fail(err) });
  }

  approve(a: PlaylistAssociation) {
    this.act(this.playlistService.approve(a.id));
  }

  decline(a: PlaylistAssociation) {
    this.act(this.playlistService.decline(a.id));
  }

  remove(a: PlaylistAssociation) {
    this.act(this.playlistService.removeAssociation(a.id));
  }
}
