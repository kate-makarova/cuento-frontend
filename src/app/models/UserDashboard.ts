export type DashboardTabKind = 'character' | 'mask';

/** The scene groups a dashboard tab shows: active first, finished and archived (inactive) collapsed. */
export type DashboardEpisodeGroup = 'active' | 'finished' | 'inactive';

/** Which kinds of topics the current user may create in one subforum. */
export interface SubforumCreatePermissions {
  subforum_id: number;
  general: boolean;
  episode: boolean;
  character: boolean;
  wanted_character: boolean;
  lore: boolean;
}

/** An active character, or a mask that plays in an active scene. */
export interface DashboardTab {
  kind: DashboardTabKind;
  id: number;
  name: string;
  avatar: string | null;
}

export interface DashboardEpisode {
  episode_id: number;
  topic_id: number;
  name: string;
  status: number;
  date_last_post_localized: string | null;
  last_post_author_username: string | null;
  not_viewed: boolean;
}

export interface DashboardEpisodePage {
  episodes: DashboardEpisode[];
  has_more: boolean;
}

export interface DashboardTopic {
  topic_id: number;
  name: string;
  type: number;
  date_last_post_localized: string | null;
  not_viewed: boolean;
}

/** An active plot arc of a faction; scene counts only include scenes the viewer can read. */
export interface DashboardArc {
  id: number;
  title: string;
  description: string | null;
  image_url: string | null;
  total_scenes: number;
  open_scenes: number;
  game_masters: string[];
}

/** One of a character's factions: active arcs, scenes created since the previous login, and linked topics. */
export interface DashboardFaction {
  id: number;
  name: string;
  icon: string | null;
  arcs: DashboardArc[];
  new_episodes: DashboardEpisode[];
  topics: DashboardTopic[];
}
