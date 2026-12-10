import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { PlaylistService, trackLabel } from '../../services/playlist.service';
import { AudioPick, AudioSourcePickerComponent } from '../audio-source-picker/audio-source-picker.component';
import { Playlist, PlaylistEntry } from '../../models/Playlist';

/** Edits one playlist: its name and its tracks (add, edit, delete, reorder), and deletes it. */
@Component({
  selector: 'app-playlist-editor',
  standalone: true,
  imports: [FormsModule, AudioSourcePickerComponent],
  templateUrl: './playlist-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaylistEditorComponent {
  private playlistService = inject(PlaylistService);

  playlistId = input.required<number>();
  /** Emitted after any change, so the parent can refresh what it shows. */
  changed = output<void>();
  deleted = output<void>();

  playlist = signal<Playlist | null>(null);
  name = signal('');
  newTitle = signal('');
  editingId = signal<number | null>(null);
  editTitle = signal('');
  error = signal('');
  busy = signal(false);
  private addPicker = viewChild<AudioSourcePickerComponent>('addPicker');

  tracks = computed(() => (this.playlist()?.entries ?? []).map((entry, i, all) => ({
    entry,
    label: trackLabel(entry),
    sourceSite: entry.source_site ?? '',
    isFirst: i === 0,
    isLast: i === all.length - 1,
  })));

  readonly addLabel = $localize`:@@playlistEditor.addTrack:Add track`;
  readonly saveLabel = $localize`:@@common.save:Save`;
  private readonly urlRequired = $localize`:@@playlistEditor.urlRequired:Enter a link.`;

  constructor() {
    effect(() => {
      const id = this.playlistId();
      untracked(() => this.load(id));
    });
  }

  private load(id: number) {
    this.playlistService.get(id).subscribe({
      next: p => {
        this.playlist.set(p);
        this.name.set(p.name);
      },
      error: err => this.fail(err),
    });
  }

  /** Runs a change, then reloads the playlist and tells the parent. */
  private run(request: Observable<unknown>, after?: () => void) {
    this.busy.set(true);
    this.error.set('');
    request.subscribe({
      next: () => {
        this.busy.set(false);
        after?.();
        this.load(this.playlistId());
        this.changed.emit();
      },
      error: err => {
        this.busy.set(false);
        this.fail(err);
      },
    });
  }

  private fail(err: any) {
    this.error.set(err?.error?.error ?? $localize`:@@playlistEditor.failed:Something went wrong. Please try again.`);
  }

  rename() {
    this.run(this.playlistService.rename(this.playlistId(), this.name()));
  }

  addTrack(pick: AudioPick) {
    if (this.busy()) return;
    if (!pick.url) {
      this.error.set(this.urlRequired);
      return;
    }
    this.run(this.playlistService.addEntry(this.playlistId(), { title: this.newTitle(), url: pick.url, source_site: pick.sourceSite }), () => {
      this.newTitle.set('');
      this.addPicker()?.clearLink();
    });
  }

  startEdit(entry: PlaylistEntry) {
    this.editingId.set(entry.id);
    this.editTitle.set(entry.title ?? '');
  }

  cancelEdit() {
    this.editingId.set(null);
  }

  saveEdit(pick: AudioPick) {
    const id = this.editingId();
    if (id === null || this.busy()) return;
    if (!pick.url) {
      this.error.set(this.urlRequired);
      return;
    }
    this.run(this.playlistService.updateEntry(id, { title: this.editTitle(), url: pick.url, source_site: pick.sourceSite }), () => this.editingId.set(null));
  }

  deleteTrack(entry: PlaylistEntry) {
    this.run(this.playlistService.deleteEntry(entry.id));
  }

  move(entry: PlaylistEntry, direction: 'up' | 'down') {
    this.run(this.playlistService.moveEntry(entry.id, direction));
  }

  deletePlaylist() {
    if (!confirm($localize`:@@playlistEditor.deleteConfirm:Delete this playlist? It will also be removed from every character and scene it is attached to.`)) return;
    this.busy.set(true);
    this.playlistService.delete(this.playlistId()).subscribe({
      next: () => {
        this.busy.set(false);
        this.deleted.emit();
      },
      error: err => {
        this.busy.set(false);
        this.fail(err);
      },
    });
  }
}
