import { Faction } from './Faction';
import { CharacterShort } from './Character';

export interface UserNotificationSetting {
  notification_type: string;
  disable_toast: boolean;
  disable_sound: boolean;
  disable_push: boolean;
  disable_all: boolean;
}

export interface User {
  id: number;
  username: string;
  avatar: string;
  interface_language: string;
  interface_timezone: string;
  interface_font_size: number;
  interface_design?: string | null;
  editor_type?: 0 | 1;
  do_not_blur?: boolean;
  roles: Role[];
  notification_settings?: UserNotificationSetting[];
  currency_amount?: number;
  is_superuser?: boolean;
}
export interface Role {
  id: number;
  name: string;
  permissions: string[];
}

export interface UserProfile {
  user_id: number;
  user_name: string;
  avatar: string;
  total_posts: number;
  total_general_posts: number;
  currency_amount?: number;
  signature_html?: string | null;
}

export interface UserProfileResponse {
  user_id: number;
  username: string;
  user_status: number;
  archive_date: string | null;
  archive_reason: string | null;
  registration_date: string;
  registration_date_localized?: string;
  avatar: string;
  characters: CharacterProfileListItem[];
  masks: MaskProfileListItem[];
  total_posts: number;
  total_general_posts: number;
  currency_amount?: number;
  // What the viewer may edit on this profile.
  can_edit_user_data?: boolean;
  can_edit_masks?: boolean;
  can_edit_character_profiles?: boolean;
  signature?: string | null; // only sent with can_edit_user_data
}

/** Edit of another user's data; omitted fields are unchanged, a null signature clears it. */
export interface UserDataUpdate {
  username?: string;
  avatar?: string;
  signature?: string | null;
}

export interface CharacterProfileListItem {
  id: number;
  name: string;
  character_status: number;
  total_episodes: number;
  total_posts: number;
  last_post_date: string | null;
  last_post_date_localized?: string | null;
  factions: Faction[];
}

export interface MaskProfileListItem {
  id: number;
  name: string;
  avatar: string;
  total_episodes: number;
  total_posts: number;
  date_last_post: string | null;
  date_last_post_localized?: string | null;
}

export interface UpdateSettingsRequest {
  avatar?: string;
  interface_timezone?: string;
  interface_language?: string;
  interface_font_size?: number;
  interface_design?: string | null;
  editor_type?: 0 | 1;
  do_not_blur?: boolean;
  password?: string;
  signature?: string;
}

export interface UpdateSettingsResponse {
  message: string;
  user: User;
}

export interface UserListItem {
  id: number;
  username: string;
  user_status: number;
  characters: CharacterShort[];
}

export type UserStatus = 0 | 1 | 2 | 3;

export interface UserInfo {
  user_id: number;
  username: string;
  user_status: UserStatus;
  date_registered: string;
  date_registered_localized?: string;
  date_last_visit: string | null;
  date_last_visit_localized?: string | null;
  total_posts: number;
  active_characters: number;
}
