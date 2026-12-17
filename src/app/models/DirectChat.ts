export interface DirectChatParticipant {
  id: number;
  username: string;
  avatar: string | null;
  public_key: string | null;
  public_key_id: number | null;
}

export interface DirectChatResponse {
  chat_id: number;
  participants: DirectChatParticipant[];
  last_read_message_id: number | null;
}

export interface DirectMessageRaw {
  id: number;
  chat_id: number;
  user_id: number;
  username: string;
  avatar: string | null;
  date_send: string;
  date_send_localized?: string;
  date_received: string | null;
  date_received_localized: string | null;
  ciphertext: string;
  iv: string;
  key: string;
  author_key_id: number | null;
  receiver_key_id: number | null;
}

export interface DirectChat {
  id: number;
  userName: string;
  lastMessage: string;
}

export interface DirectChatListItem {
  chat_id: number;
  user_id: number;
  username: string;
  unread_count: number;
  chat_blocked_since_date: string | null;
  last_message_date_localized: string | null;
}
