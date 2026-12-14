import {UserShort} from './UserShort';
import {Field} from './Field';
import {FieldTemplate} from './FieldTemplate';
import {Faction} from './Faction';
import {ClaimRecord} from './CharacterClaim';
import {UserInfo} from './User';

export interface Character {
  id: number;
  user_id: number;
  name: string;
  avatar: string | null;
  custom_fields: CustomFieldsData;
  character_status: number;
  topic_id: number;
  total_episodes: number;
  factions: Faction[] | null;
  episodes: CharacterEpisode[];
  claim_record: ClaimRecord | null;
  user_info?: UserInfo | null;
}

export interface CharacterListItem {
  id: number;
  name: string;
  avatar: string | null;
  is_claim: boolean;
  topic_id: number | null;
  wanted_character_id: number | null;
  claim_record_id: number | null;
  claim_author_id: number | null;
  claim_author_username: string | null;
  claim_guest_hash: string | null;
  claim_expiration_date: string | null;
}

export interface CharacterEpisode {
  id: number;
  name: string;
  topic_id: number;
  characters: CharacterShort[];
  date_last_post: string | null;
  date_last_post_localized?: string | null;
  last_post_author_username: string | null;
}

export interface CharacterShort {
  id: number;
  name: string;
  avatar: string | null;
}

export interface CustomFieldValue {
  content: any;
  content_html: string;
  data?: any;
  bbcode_error?: BBCodeError;
}

// Set only by the profile preview; message is already localized by the backend.
export interface BBCodeError {
  code: 'forbidden' | 'unclosed' | 'unexpected_close';
  tag: string;
  message: string;
}

export interface CharacterProfilePreviewRequest {
  character_id: number | null;
  mask_name: string | null;
  avatar: string | null;
  signature: string;
  custom_fields: Record<string, { content: any }>;
}

export interface CustomFieldsData {
  custom_fields: { [key: string]: CustomFieldValue };
  field_config: FieldTemplate[];
  block_settings?: Record<string, string>;
}

export interface CharacterProfile {
  id: number;
  character_id: number | null;
  character_name: string;
  avatar: string;
  custom_fields: CustomFieldsData;
  is_mask: boolean | null;
  mask_name: string | null;
  signature?: string | null;
  signature_html?: string | null;
  signature_error?: BBCodeError;
  factions?: Faction[];
  can_edit?: boolean;
  can_manage_access?: boolean;
}

export interface CreateCharacterRequest {
  subforum_id: number;
  name: string;
  avatar: string | null;
  custom_fields: { [key: string]: any };
  factions: Faction[];
}

export interface ShortMask {
  id: number;
  mask_name: string;
  user_id: number;
  user_name: string;
}
