import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { PlaylistService, trackLabel } from '../../services/playlist.service';
import { AudioPick, AudioSourcePickerComponent, audioSources } from '../audio-source-picker/audio-source-picker.component';
import { Playlist, PlaylistEntry } from '../../models/Playlist';

/** A row of the "add tracks" fieldset. */
interface NewTrackRow {
  title: string;
  url: string;
}

const emptyRow = (): NewTrackRow => ({ title: '', url: '' });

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
  /** The service every new track's link is from: one choice for all rows. */
  newSource = signal('');
  newRows = signal<NewTrackRow[]>([emptyRow()]);
  canRemoveRows = computed(() => this.newRows().length > 1);
  editingId = signal<number | null>(null);
  editTitle = signal('');
  error = signal('');
  busy = signal(false);

  /** Changes not sent yet: every other action saves at once. An open track edit counts as one. */
  hasUnsavedChanges = computed(() => {
    const saved = this.playlist();
    return (saved !== null && this.name() !== saved.name)
      || this.newRows().some(row => row.title.trim() !== '' || row.url.trim() !== '')
      || this.editingId() !== null;
  });

  tracks = computed(() => (this.playlist()?.entries ?? []).map((entry, i, all) => ({
    entry,
    label: trackLabel(entry),
    sourceSite: entry.source_site ?? '',
    isFirst: i === 0,
    isLast: i === all.length - 1,
  })));

  readonly sources = audioSources();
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

  addRow() {
    this.newRows.update(rows => [...rows, emptyRow()]);
  }

  removeRow(index: number) {
    this.newRows.update(rows => rows.filter((_, i) => i !== index));
  }

  setRow(index: number, field: keyof NewTrackRow, value: string) {
    this.newRows.update(rows => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  /**
   * Sends every filled row as one request. Blank rows are dropped from the form first, so the
   * row numbers in a server error match the rows the user sees. The chosen service stays.
   */
  addTracks() {
    if (this.busy()) return;
    const filled = this.newRows().filter(row => row.title.trim() || row.url.trim());
    if (filled.length === 0 || filled.some(row => !row.url.trim())) {
      this.error.set(this.urlRequired);
      return;
    }
    this.newRows.set(filled);
    const entries = filled.map(row => ({ title: row.title, url: row.url.trim() }));
    this.run(this.playlistService.addEntries(this.playlistId(), { source_site: this.newSource(), entries }), () => this.newRows.set([emptyRow()]));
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
