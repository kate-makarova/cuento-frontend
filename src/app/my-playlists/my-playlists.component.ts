import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ASSOCIATION_STATUS_LABELS, PlaylistService, associationTargetLink } from '../services/playlist.service';
import { PlaylistEditorComponent } from '../components/playlist-editor/playlist-editor.component';
import { MyPlaylist, PlaylistAssociation } from '../models/Playlist';
import { UnsavedChangesModalComponent } from '../components/unsaved-changes-modal/unsaved-changes-modal.component';
import { ConfirmsLeave, LeaveConfirmation } from '../guards/unsaved-changes.guard';

/** The current user's playlists: create new ones, edit them, see where they are attached. */
@Component({
  selector: 'app-my-playlists',
  standalone: true,
  host: { class: 'pun-page' },
  imports: [FormsModule, RouterLink, PlaylistEditorComponent, UnsavedChangesModalComponent],
  templateUrl: './my-playlists.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyPlaylistsComponent implements OnInit, ConfirmsLeave {
  private playlistService = inject(PlaylistService);

  playlists = signal<MyPlaylist[]>([]);
  hasMore = signal(false);
  loaded = signal(false);
  newName = signal('');
  editingId = signal<number | null>(null);
  error = signal('');

  private editor = viewChild(PlaylistEditorComponent);
  readonly leave = new LeaveConfirmation(() => this.editor()?.hasUnsavedChanges() ?? false);

  /** Each playlist with its associations ready to render: target link and status label. */
  items = computed(() => this.playlists().map(p => ({
    playlist: p,
    associations: p.associations.map(a => ({
      association: a,
      link: associationTargetLink(a.entity_type, a.entity_id, a.topic_id),
      statusLabel: ASSOCIATION_STATUS_LABELS[a.status],
    })),
  })));
  canCreate = computed(() => this.newName().trim() !== '');

  private page = 1;

  ngOnInit() {
    this.reload();
  }

  private reload() {
    this.page = 1;
    this.playlistService.mine(1).subscribe({
      next: res => {
        this.playlists.set(res.playlists);
        this.hasMore.set(res.has_more);
        this.loaded.set(true);
      },
      error: err => this.fail(err),
    });
  }

  loadMore() {
    this.page++;
    this.playlistService.mine(this.page).subscribe({
      next: res => {
        this.playlists.update(list => [...list, ...res.playlists]);
        this.hasMore.set(res.has_more);
      },
      error: err => this.fail(err),
    });
  }

  private fail(err: any) {
    this.loaded.set(true);
    this.error.set(err?.error?.error ?? $localize`:@@myPlaylists.failed:Something went wrong. Please try again.`);
  }

  create() {
    if (!this.canCreate()) return;
    this.error.set('');
    this.playlistService.create(this.newName()).subscribe({
      next: res => {
        this.newName.set('');
        this.reload();
        this.openEditor(res.id);
      },
      error: err => this.fail(err),
    });
  }

  toggleEdit(id: number) {
    this.openEditor(this.editingId() === id ? null : id);
  }

  /** Closing the open editor or switching to another playlist asks first if the editor has unsaved changes. */
  private openEditor(id: number | null) {
    this.leave.confirm().then(leave => {
      if (leave) this.editingId.set(id);
    });
  }

  confirmLeave(): Promise<boolean> {
    return this.leave.confirm();
  }

  onDeleted() {
    this.editingId.set(null);
    this.reload();
  }

  removeAssociation(a: PlaylistAssociation) {
    this.error.set('');
    this.playlistService.removeAssociation(a.id).subscribe({
      next: () => this.reload(),
      error: err => this.fail(err),
    });
  }

  onEditorChanged() {
    this.reload();
  }
}
