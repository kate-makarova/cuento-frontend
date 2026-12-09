import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, ViewChild, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable, Subject, debounceTime, switchMap } from 'rxjs';
import { FreeFormatDateFieldComponent } from '../free-format-date-field/free-format-date-field.component';
import { CharacterService } from '../../services/character.service';
import { ChronologyService, buildChronologyEventRequest, chronologyEventInputs, parentGroupOptions } from '../../services/chronology.service';
import { CharacterShort } from '../../models/Character';
import {
  Chronology,
  ChronologyEvent,
  ChronologyEventGroup,
  ChronologyEventMode,
  EpisodeAutocompleteItem,
  EpisodeEventValues,
  FreeFormatDateValue,
} from '../../models/Chronology';

interface PickedEpisode {
  episodeId: number;
  name: string;
}

/**
 * Adds an event to a chronology, or edits one: typed in by hand, linked to a scene, or an event
 * group that holds other events. parentId is the group a new event goes in.
 */
@Component({
  selector: 'app-chronology-event-form-modal',
  standalone: true,
  imports: [FormsModule, FreeFormatDateFieldComponent],
  templateUrl: './chronology-event-form-modal.component.html',
  styleUrl: './chronology-event-form-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChronologyEventFormModalComponent implements OnInit {
  private chronologyService = inject(ChronologyService);
  private characterService = inject(CharacterService);
  private destroyRef = inject(DestroyRef);

  chronology = input.required<Chronology>();
  event = input<ChronologyEvent | null>(null);
  parentId = input<number | null>(null);
  saved = output<void>();
  closed = output<void>();

  @ViewChild(FreeFormatDateFieldComponent) private dateField?: FreeFormatDateFieldComponent;

  mode = signal<ChronologyEventMode>('manual');
  episode = signal<PickedEpisode | null>(null);
  episodeValues = signal<EpisodeEventValues | null>(null);
  title = signal('');
  description = signal('');
  characters = signal<CharacterShort[]>([]);
  initialDate = signal<FreeFormatDateValue | null>(null);
  overrideDescription = signal(false);
  isEventGroup = signal(false);
  parentEventGroup = signal<number | null>(null);
  groups = signal<ChronologyEventGroup[]>([]);

  episodeTerm = signal('');
  episodeSuggestions = signal<EpisodeAutocompleteItem[]>([]);
  characterTerm = signal('');
  characterSuggestions = signal<CharacterShort[]>([]);

  error = signal('');
  saving = signal(false);

  inputs = computed(() => chronologyEventInputs(this.mode(), this.episodeValues(), this.overrideDescription()));
  isEdit = computed(() => this.event() !== null);
  /** A linked scene already provides a description, which the event may replace with its own. */
  canOverrideDescription = computed(() => this.mode() === 'episode' && (this.episodeValues()?.description ?? false));
  parentOptions = computed(() => parentGroupOptions(this.groups(), this.event()?.id ?? null, this.isEventGroup()));
  /** The scene has no description of its own, so the form asks for one. */
  descriptionNeededHint = computed(() => this.mode() === 'episode' && !this.overrideDescription());
  /** A group that still holds events must stay a group. */
  groupLocked = computed(() => (this.event()?.children.length ?? 0) > 0);
  canSubmit = computed(() => !this.saving() && (this.mode() === 'manual' || this.episode() !== null));
  /** The scene was picked but provides everything: the form has nothing more to ask. */
  episodeProvidesAll = computed(() => {
    const values = this.episodeValues();
    return this.mode() === 'episode' && values !== null && values.date && values.description && !this.overrideDescription();
  });

  private episodeSearch = new Subject<string>();
  private characterSearch = new Subject<string>();

  ngOnInit() {
    this.watchSearch(this.episodeSearch, term => this.chronologyService.searchEpisodes(term), items => this.episodeSuggestions.set(items));
    this.watchSearch(this.characterSearch, term => this.characterService.searchCharacters(term), items => this.characterSuggestions.set(items));

    this.chronologyService.eventGroups(this.chronology().id).subscribe({
      next: groups => this.groups.set(groups),
      error: err => this.showError(err),
    });

    const ev = this.event();
    this.parentEventGroup.set(ev ? ev.parent_event_group : this.parentId());
    if (!ev) return;
    this.isEventGroup.set(ev.is_event_group);
    this.overrideDescription.set(ev.override_description);
    this.initialDate.set(ev.manual_date);
    this.description.set(ev.manual_description ?? '');
    if (ev.episode_id !== null) {
      this.mode.set('episode');
      this.pickEpisode({ episodeId: ev.episode_id, name: ev.title });
    } else {
      this.title.set(ev.title);
      this.characters.set(ev.characters);
    }
  }

  private watchSearch<T>(terms: Subject<string>, search: (term: string) => Observable<T[]>, apply: (items: T[]) => void) {
    terms.pipe(
      debounceTime(250),
      switchMap(term => search(term)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({ next: apply, error: () => apply([]) });
  }

  setMode(mode: ChronologyEventMode) {
    this.mode.set(mode);
    this.error.set('');
  }

  /** An event group is always typed in by hand. */
  setEventGroup(isGroup: boolean) {
    this.isEventGroup.set(isGroup);
    if (isGroup) this.mode.set('manual');
  }

  onEpisodeTerm(term: string) {
    this.episodeTerm.set(term);
    if (term.trim()) this.episodeSearch.next(term.trim());
    else this.episodeSuggestions.set([]);
  }

  selectEpisode(item: EpisodeAutocompleteItem) {
    if (item.episode_id === null) return;
    this.pickEpisode({ episodeId: item.episode_id, name: item.name });
    this.episodeTerm.set('');
    this.episodeSuggestions.set([]);
  }

  clearEpisode() {
    this.episode.set(null);
    this.episodeValues.set(null);
  }

  private pickEpisode(picked: PickedEpisode) {
    this.episode.set(picked);
    this.episodeValues.set(null);
    this.error.set('');
    this.chronologyService.episodeValues(this.chronology().id, picked.episodeId).subscribe({
      next: values => this.episodeValues.set(values),
      error: err => this.showError(err),
    });
  }

  onCharacterTerm(term: string) {
    this.characterTerm.set(term);
    if (term.trim()) this.characterSearch.next(term.trim());
    else this.characterSuggestions.set([]);
  }

  addCharacter(character: CharacterShort) {
    if (!this.characters().some(c => c.id === character.id)) {
      this.characters.update(list => [...list, character]);
    }
    this.characterTerm.set('');
    this.characterSuggestions.set([]);
  }

  removeCharacter(id: number) {
    this.characters.update(list => list.filter(c => c.id !== id));
  }

  /** The form has no NgForm (the date input's own controls could not join it), so this stops the browser's submit. */
  submit(event?: Event) {
    event?.preventDefault();
    const request = buildChronologyEventRequest({
      mode: this.mode(),
      episodeId: this.episode()?.episodeId ?? null,
      title: this.title(),
      date: this.dateField?.serializedValue ?? '',
      description: this.description(),
      characterIds: this.characters().map(c => c.id),
      overrideDescription: this.overrideDescription(),
      isEventGroup: this.isEventGroup(),
      parentEventGroup: this.parentEventGroup(),
    }, this.inputs());
    const ev = this.event();
    const save$ = ev
      ? this.chronologyService.updateEvent(ev.id, request)
      : this.chronologyService.createEvent(this.chronology().id, request);
    this.saving.set(true);
    this.error.set('');
    save$.subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: err => {
        this.saving.set(false);
        this.showError(err);
      },
    });
  }

  private showError(err: { error?: { error?: string } }) {
    this.error.set(err?.error?.error ?? $localize`:@@chronology.saveFailed:Could not save. Please try again.`);
  }
}
