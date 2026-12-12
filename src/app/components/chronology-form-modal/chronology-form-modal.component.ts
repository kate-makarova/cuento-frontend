import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChronologyService, episodeFieldsFor } from '../../services/chronology.service';
import { FactionService } from '../../services/faction.service';
import { CalendarOption } from '../../models/Calendar';
import { Chronology } from '../../models/Chronology';
import { FieldTemplate } from '../../models/FieldTemplate';

/** Creates a chronology, or edits its title, faction, calendar and scene field mapping. */
@Component({
  selector: 'app-chronology-form-modal',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chronology-form-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChronologyFormModalComponent implements OnInit {
  private chronologyService = inject(ChronologyService);
  private factionService = inject(FactionService);

  /** The chronology to edit; null creates one. */
  chronology = input<Chronology | null>(null);
  /** Faction preselected when creating. */
  factionId = input<number | null>(null);
  saved = output<number>();
  closed = output<void>();

  title = signal('');
  selectedFactionId = signal<number | null>(null);
  calendarId = signal<number | null>(null);
  dateField = signal('');
  descriptionField = signal('');

  calendars = signal<CalendarOption[]>([]);
  private episodeFields = signal<FieldTemplate[]>([]);
  error = signal('');
  saving = signal(false);

  isEdit = computed(() => this.chronology() !== null);
  factionOptions = computed(() => this.factionService.factions().map(f => ({ id: f.id, label: '— '.repeat(f.level) + f.name })));
  dateFieldOptions = computed(() => episodeFieldsFor('date', this.episodeFields()));
  descriptionFieldOptions = computed(() => episodeFieldsFor('description', this.episodeFields()));
  canSubmit = computed(() => !this.saving() && this.title().trim() !== '' && this.calendarId() !== null);

  ngOnInit() {
    const ch = this.chronology();
    if (ch) {
      this.title.set(ch.title);
      this.selectedFactionId.set(ch.faction_id);
      this.calendarId.set(ch.free_format_date_id);
      this.dateField.set(ch.episode_date_field ?? '');
      this.descriptionField.set(ch.episode_description_field ?? '');
    } else {
      this.selectedFactionId.set(this.factionId());
    }

    this.factionService.loadFactions();
    this.chronologyService.episodeFields().subscribe({
      next: fields => this.episodeFields.set(fields),
      error: () => this.episodeFields.set([]),
    });
    this.chronologyService.calendars().subscribe({
      next: calendars => {
        this.calendars.set(calendars);
        if (this.calendarId() === null) this.calendarId.set(this.defaultCalendarId(calendars));
      },
      error: () => this.calendars.set([]),
    });
  }

  /** A new chronology starts with its faction's calendar, else the first one. */
  private defaultCalendarId(calendars: CalendarOption[]): number | null {
    const faction = this.factionService.factions().find(f => f.id === this.selectedFactionId());
    const factionCalendar = calendars.find(c => c.id === faction?.free_format_date_id);
    return factionCalendar?.id ?? calendars[0]?.id ?? null;
  }

  submit() {
    const calendarId = this.calendarId();
    if (calendarId === null) return;
    const request = {
      title: this.title().trim(),
      faction_id: this.selectedFactionId(),
      free_format_date_id: calendarId,
      episode_date_field: this.dateField(),
      episode_description_field: this.descriptionField(),
    };
    const ch = this.chronology();
    const save$ = ch ? this.chronologyService.update(ch.id, request) : this.chronologyService.create(request);
    this.saving.set(true);
    this.error.set('');
    save$.subscribe({
      next: res => {
        this.saving.set(false);
        this.saved.emit(res.id);
      },
      error: err => {
        this.saving.set(false);
        this.error.set(err?.error?.error ?? $localize`:@@chronology.saveFailed:Could not save. Please try again.`);
      },
    });
  }
}
