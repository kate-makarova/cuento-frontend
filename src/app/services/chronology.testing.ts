import { ChronologyEvent } from '../models/Chronology';

/** A manual top-level event for specs; overrides set the fields a test cares about. */
export function makeChronologyEvent(id: number, overrides: Partial<ChronologyEvent> = {}): ChronologyEvent {
  return {
    id,
    episode_id: null,
    topic_id: null,
    title: `Event ${id}`,
    date_text: `May ${id}, 1200`,
    description_html: `<p>About ${id}</p>`,
    characters: [],
    manual_date: null,
    manual_description: null,
    date_from_episode: false,
    description_from_episode: false,
    override_description: false,
    is_event_group: false,
    parent_event_group: null,
    level: 0,
    children: [],
    ...overrides,
  };
}
