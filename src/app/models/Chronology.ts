import { CharacterShort } from './Character';
import { EntityAccessFlags } from './Permission';

export interface Chronology extends EntityAccessFlags {
  id: number;
  title: string;
  faction_id: number | null;
  faction_name: string | null;
  free_format_date_id: number;
  episode_date_field: string | null;
  episode_description_field: string | null;
  created_by: number;
}

export interface ChronologyListItem {
  id: number;
  title: string;
  faction_id: number | null;
  faction_name: string | null;
}

export interface ChronologyListPage {
  chronologies: ChronologyListItem[];
  has_more: boolean;
  can_create: boolean;
}

/** A stored free-format date: the payload of the free-format date input plus server-filled fields. */
export type FreeFormatDateValue = Record<string, unknown>;

export interface ChronologyEvent {
  id: number;
  episode_id: number | null;
  topic_id: number | null;
  title: string;
  date_text: string;
  description_html: string;
  characters: CharacterShort[];
  manual_date: FreeFormatDateValue | null;
  manual_description: string | null;
  date_from_episode: boolean;
  description_from_episode: boolean;
  override_description: boolean;
  is_event_group: boolean;
  parent_event_group: number | null;
  level: number;
  children: ChronologyEvent[];
}

/** An event group as the event form offers it for a parent. */
export interface ChronologyEventGroup {
  id: number;
  title: string;
  level: number;
  parent_event_group: number | null;
}

export interface ChronologyEventPage {
  events: ChronologyEvent[];
  has_more: boolean;
}

export type ChronologyOrder = 'asc' | 'desc';

export interface ChronologyRequest {
  title: string;
  faction_id: number | null;
  free_format_date_id: number;
  episode_date_field: string;
  episode_description_field: string;
}

export interface ChronologyEventRequest {
  episode_id: number | null;
  title: string;
  date: FreeFormatDateValue | null;
  description: string;
  character_ids: number[];
  override_description: boolean;
  is_event_group: boolean;
  parent_event_group: number | null;
}

/** Which event values a linked scene provides for a chronology. */
export interface EpisodeEventValues {
  date: boolean;
  description: boolean;
}

export type ChronologyEventMode = 'manual' | 'episode';

/** Which inputs the event form shows. */
export interface ChronologyEventInputs {
  title: boolean;
  characters: boolean;
  date: boolean;
  description: boolean;
}

export interface FactionPage {
  id: number;
  name: string;
  level: number;
  icon: string | null;
  description_html: string;
  /** BBCode source, for the edit form. */
  description: string;
  parent_id: number | null;
  parent_name: string | null;
  faction_status: number;
}

export interface FactionPageResponse {
  faction: FactionPage;
  can_create_chronology: boolean;
  access: EntityAccessFlags;
}

export interface EpisodeAutocompleteItem {
  id: number;
  name: string;
  episode_id: number | null;
}
