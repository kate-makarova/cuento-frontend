import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { CalendarOption, CalendarSetting } from '../models/Calendar';
import { FieldTemplate, TemplateConfig } from '../models/FieldTemplate';
import {
  Chronology,
  ChronologyEventInputs,
  ChronologyEventMode,
  ChronologyEventPage,
  ChronologyEventRequest,
  ChronologyListPage,
  ChronologyOrder,
  ChronologyRequest,
  EpisodeAutocompleteItem,
  EpisodeEventValues,
  FactionPageResponse,
  FreeFormatDateValue,
} from '../models/Chronology';

/** The values the event form collects, before they become a request. */
export interface ChronologyEventFormValues {
  mode: ChronologyEventMode;
  episodeId: number | null;
  title: string;
  date: string;
  description: string;
  characterIds: number[];
}

/**
 * Which inputs the event form shows. A manual event needs all of them. An event linked to a
 * scene takes its title and characters from the scene, and asks for a date or description only
 * where the scene does not provide one; until a scene is picked (values null) it asks for nothing.
 */
export function chronologyEventInputs(mode: ChronologyEventMode, values: EpisodeEventValues | null): ChronologyEventInputs {
  if (mode === 'manual') {
    return { title: true, characters: true, date: true, description: true };
  }
  return {
    title: false,
    characters: false,
    date: values !== null && !values.date,
    description: values !== null && !values.description,
  };
}

/** Parses the free-format date input's serialized value; an empty or broken value means no date. */
export function parseFreeFormatDate(serialized: string): FreeFormatDateValue | null {
  if (!serialized) return null;
  try {
    const value = JSON.parse(serialized);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/** Builds the event request, sending only what the shown inputs collect. */
export function buildChronologyEventRequest(form: ChronologyEventFormValues, inputs: ChronologyEventInputs): ChronologyEventRequest {
  return {
    episode_id: form.mode === 'episode' ? form.episodeId : null,
    title: inputs.title ? form.title.trim() : '',
    date: inputs.date ? parseFreeFormatDate(form.date) : null,
    description: inputs.description ? form.description.trim() : '',
    character_ids: inputs.characters ? form.characterIds : [],
  };
}

/** Scene template fields a chronology can map: free-format dates for the date, text fields for the description. */
export function episodeFieldsFor(kind: 'date' | 'description', fields: FieldTemplate[]): FieldTemplate[] {
  const types = kind === 'date' ? ['free_format_date'] : ['text', 'string'];
  return fields.filter(f => types.includes(f.field_type));
}

@Injectable({ providedIn: 'root' })
export class ChronologyService {
  private api = inject(ApiService);

  list(page: number, factionId: number | null): Observable<ChronologyListPage> {
    let params = new HttpParams().set('page', page);
    if (factionId !== null) params = params.set('faction_id', factionId);
    return this.api.get<ChronologyListPage>('chronologies', params);
  }

  get(id: number): Observable<Chronology> {
    return this.api.get<Chronology>(`chronology/${id}`);
  }

  events(id: number, order: ChronologyOrder, page: number): Observable<ChronologyEventPage> {
    const params = new HttpParams().set('order', order).set('page', page);
    return this.api.get<ChronologyEventPage>(`chronology/${id}/events`, params);
  }

  create(req: ChronologyRequest): Observable<{ id: number }> {
    return this.api.post<{ id: number }>('chronology/create', req);
  }

  update(id: number, req: ChronologyRequest): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`chronology/update/${id}`, req);
  }

  delete(id: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`chronology/delete/${id}`, {});
  }

  createEvent(chronologyId: number, req: ChronologyEventRequest): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`chronology/${chronologyId}/event/create`, req);
  }

  updateEvent(eventId: number, req: ChronologyEventRequest): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`chronology-event/update/${eventId}`, req);
  }

  deleteEvent(eventId: number): Observable<{ id: number }> {
    return this.api.post<{ id: number }>(`chronology-event/delete/${eventId}`, {});
  }

  episodeValues(chronologyId: number, episodeId: number): Observable<EpisodeEventValues> {
    return this.api.get<EpisodeEventValues>(`chronology/${chronologyId}/episode-values/${episodeId}`);
  }

  searchEpisodes(term: string): Observable<EpisodeAutocompleteItem[]> {
    return this.api.get<EpisodeAutocompleteItem[]>(`episode-autocomplete/${encodeURIComponent(term)}`);
  }

  calendars(): Observable<CalendarOption[]> {
    return this.api.get<CalendarOption[]>('calendars');
  }

  calendar(id: number): Observable<CalendarSetting> {
    return this.api.get<CalendarSetting>(`calendar/${id}`);
  }

  episodeFields(): Observable<FieldTemplate[]> {
    return this.api.get<TemplateConfig>('template/episode/get').pipe(map(t => t.fields ?? []));
  }

  factionPage(id: number): Observable<FactionPageResponse> {
    return this.api.get<FactionPageResponse>(`faction/${id}`);
  }
}
