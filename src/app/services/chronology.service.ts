import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { CalendarOption, CalendarSetting } from '../models/Calendar';
import { FieldTemplate, TemplateConfig } from '../models/FieldTemplate';
import {
  Chronology,
  ChronologyEvent,
  ChronologyEventGroup,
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

/** The deepest level an event can sit at (top level is 0): events nest three levels deep. */
export const CHRONOLOGY_MAX_EVENT_LEVEL = 2;

/** The values the event form collects, before they become a request. */
export interface ChronologyEventFormValues {
  mode: ChronologyEventMode;
  episodeId: number | null;
  title: string;
  date: string;
  description: string;
  characterIds: number[];
  overrideDescription: boolean;
  isEventGroup: boolean;
  parentEventGroup: number | null;
}

/** A parent the event form offers, labelled with its depth. */
export interface ParentGroupOption {
  id: number;
  label: string;
}

/**
 * Which inputs the event form shows. A manual event (an event group is always one) needs all
 * of them. An event linked to a scene takes its title and characters from the scene, and asks
 * for a date or description only where the scene does not provide one, or for the description
 * when it overrides the scene's; until a scene is picked (values null) it asks for nothing.
 */
export function chronologyEventInputs(mode: ChronologyEventMode, values: EpisodeEventValues | null, overrideDescription: boolean): ChronologyEventInputs {
  if (mode === 'manual') {
    return { title: true, characters: true, date: true, description: true };
  }
  return {
    title: false,
    characters: false,
    date: values !== null && !values.date,
    description: values !== null && (!values.description || overrideDescription),
  };
}

/**
 * The groups an event can be moved into: not the event itself or a group nested in it, and only
 * groups deep enough to leave room (a group needs a level below it for its own events).
 */
export function parentGroupOptions(groups: ChronologyEventGroup[], eventId: number | null, isEventGroup: boolean): ParentGroupOption[] {
  const parentOf = new Map(groups.map(g => [g.id, g.parent_event_group]));
  const insideEvent = (id: number | null): boolean => {
    for (let cur = id; cur !== null && cur !== undefined; cur = parentOf.get(cur) ?? null) {
      if (cur === eventId) return true;
    }
    return false;
  };
  const maxParentLevel = CHRONOLOGY_MAX_EVENT_LEVEL - (isEventGroup ? 2 : 1);
  return groups
    .filter(g => g.level <= maxParentLevel && !insideEvent(g.id))
    .map(g => ({ id: g.id, label: '— '.repeat(g.level) + g.title }));
}

/** The event tree without the event id (and whatever was nested in it). */
export function removeChronologyEvent(events: ChronologyEvent[], id: number): ChronologyEvent[] {
  return events
    .filter(e => e.id !== id)
    .map(e => ({ ...e, children: removeChronologyEvent(e.children, id) }));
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
    override_description: form.mode === 'episode' && form.overrideDescription,
    is_event_group: form.mode === 'manual' && form.isEventGroup,
    parent_event_group: form.parentEventGroup,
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

  eventGroups(chronologyId: number): Observable<ChronologyEventGroup[]> {
    return this.api.get<{ groups: ChronologyEventGroup[] }>(`chronology/${chronologyId}/event-groups`).pipe(map(res => res.groups));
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
