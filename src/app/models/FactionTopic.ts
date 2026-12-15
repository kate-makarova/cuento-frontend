/** Backend Entities.LoreTopic; the only other type a faction topic can have is general. */
export const LORE_TOPIC_TYPE = 4;

/** A general or lore topic linked to a faction, or a candidate for linking. */
export interface FactionTopic {
  id: number;
  name: string;
  type: number;
  subforum_id: number;
  subforum_name: string;
}

export interface FactionTopicPage {
  topics: FactionTopic[];
  has_more: boolean;
}
