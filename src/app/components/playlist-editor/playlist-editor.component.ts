import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { PlaylistService, trackLabel } from '../../services/playlist.service';
import { AudioPick, AudioSourcePickerComponent, audioSources } from '../audio-source-picker/audio-source-picker.component';
import { Playlist, PlaylistEntry } from '../../models/Playlist';
import { SoundCloudTitleService } from '../../services/soundcloud-title.service';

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
  private soundCloudTitles = inject(SoundCloudTitleService);
  private destroyRef = inject(DestroyRef);

  playlistId = input.required<number>();
  /** Emitted after any change, so the parent can refresh what it shows. */
  changed = output<void>();
  deleted = output<void>();

  playlist = signal<Playlist | null>(null);
  canDelete = computed(() => this.playlist()?.can_delete ?? false);
  name = signal('');
  /** The service every new track's link is from: one choice for all rows. */
  newSource = signal('');
  newRows = signal<NewTrackRow[]>([emptyRow()]);
  canRemoveRows = computed(() => this.newRows().length > 1);
  editingId = signal<number | null>(null);
  editTitle = signal('');
  error = signal('');
  busy = signal(false);
  /** SoundCloud title lookups in flight: Add tracks and Save wait for them, so a quick click does not save a track without its title. */
  private pendingTitles = signal(0);
  /** Add tracks and Save are off while a change is sent or a title is being looked up. */
  waiting = computed(() => this.busy() || this.pendingTitles() > 0);
  /** The link the edit row's title lookup is for; an answer for an older link is dropped. */
  private editLink = '';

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
  /** Switching the new tracks to SoundCloud looks up the titles of rows already holding a link. */
  setNewSource(source: string) {
    this.newSource.set(source);
    this.newRows().forEach((row, i) => {
      if (row.url.trim()) this.prefillRowTitle(i);
    });
  }

  /** The user left a new row's link field: an untitled SoundCloud row gets the track's title from SoundCloud. */
  prefillRowTitle(index: number) {
    const row = this.newRows()[index];
    if (this.newSource() !== 'soundcloud' || !row || row.title.trim()) return;
    this.lookUpTitle(row.url, title => {
      const current = this.newRows()[index];
      if (this.newSource() === 'soundcloud' && current?.url === row.url && !current.title.trim()) this.setRow(index, 'title', title);
    });
  }

  /** The user left the edit row's link field: an untitled SoundCloud track gets its title from SoundCloud. */
  prefillEditTitle(pick: AudioPick) {
    const id = this.editingId();
    this.editLink = pick.url;
    if (pick.sourceSite !== 'soundcloud' || this.editTitle().trim()) return;
    this.lookUpTitle(pick.url, title => {
      if (this.editingId() === id && this.editLink === pick.url && !this.editTitle().trim()) this.editTitle.set(title);
    });
  }

  private lookUpTitle(url: string, apply: (title: string) => void) {
    this.pendingTitles.update(n => n + 1);
    this.soundCloudTitles.fetchTitle(url).pipe(
      finalize(() => this.pendingTitles.update(n => n - 1)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(title => {
      if (title) apply(title);
    });
  }

  addTracks() {
    if (this.waiting()) return;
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
    if (id === null || this.waiting()) return;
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
