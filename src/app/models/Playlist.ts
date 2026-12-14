import { EntityAccessFlags } from './Permission';

export type AssociationTargetType = 'character' | 'wanted_character' | 'episode';
export type AssociationStatus = 'pending' | 'approved' | 'declined';

/** A track: a direct audio file (source_site null) or a streaming service link. player_html is rendered by the server like a post's [audio] tag. */
export interface PlaylistEntry {
  id: number;
  title: string | null;
  url: string;
  source_site: string | null;
  position: number;
  player_html: string;
}

export interface Playlist extends EntityAccessFlags {
  id: number;
  name: string;
  created_by: number;
  owner_name: string;
  entries: PlaylistEntry[];
}

/** A playlist attached to a character, wanted character or scene. topic_id is set for scenes and wanted characters. */
export interface PlaylistAssociation {
  id: number;
  playlist_id: number;
  playlist_name: string;
  playlist_owner: string;
  entity_type: AssociationTargetType;
  entity_id: number;
  entity_name: string;
  topic_id: number | null;
  status: AssociationStatus;
  proposed_by?: string;
  can_remove: boolean;
}

export interface MyPlaylist {
  id: number;
  name: string;
  entry_count: number;
  associations: PlaylistAssociation[];
}

export interface MyPlaylistPage {
  playlists: MyPlaylist[];
  has_more: boolean;
}

export interface TargetAssociations {
  approved: PlaylistAssociation[];
  pending: PlaylistAssociation[];
  can_attach: boolean;
}

/** Tracks added at once, all from one source ('' for direct audio files). */
export interface PlaylistEntriesRequest {
  source_site: string;
  entries: { title: string; url: string }[];
}

export interface PlaylistEntryRequest {
  title: string;
  url: string;
  source_site: string;
}

export interface AssociationRequest {
  playlist_id: number;
  entity_type: AssociationTargetType;
  entity_id: number;
}
