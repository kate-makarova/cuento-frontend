import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { ApiService } from './api.service';
import { DirectChatService } from './direct-chat.service';
import { DirectChatListItem, DirectMessageRaw } from '../models/DirectChat';

export function chatListItem(chatId: number, username: string, date: string | null = null): DirectChatListItem {
  return {
    chat_id: chatId, user_id: chatId + 100, username, unread_count: 0, chat_blocked_since_date: null,
    last_message_date_localized: date ? `localized ${date}` : null,
  };
}

export function directMessage(chatId: number, dateSend: string, localized?: string): DirectMessageRaw {
  return {
    id: 1, chat_id: chatId, user_id: 5, username: 'sender', avatar: null,
    date_send: dateSend, date_send_localized: localized, date_received: null, date_received_localized: null,
    ciphertext: '', iv: '', key: '', author_key_id: null, receiver_key_id: null,
  };
}

describe('DirectChatService.moveChatToTopOnMessage', () => {
  let service: DirectChatService;

  beforeEach(() => {
    const list = [chatListItem(1, 'alice', '2026-03-01'), chatListItem(2, 'bob', '2026-02-01'), chatListItem(3, 'carol')];
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule],
      providers: [{ provide: ApiService, useValue: { get: () => of(list), post: () => of({}) } }],
    });
    service = TestBed.inject(DirectChatService);
    service.loadChatList().subscribe();
  });

  it('moves the chat to the top and stamps its date', () => {
    service.moveChatToTopOnMessage(directMessage(3, '2026-04-01T10:00:00Z', 'Today, 10:00'));

    const list = service.chatList();
    expect(list.map(c => c.chat_id)).toEqual([3, 1, 2]);
    expect(list[0].last_message_date_localized).toBe('Today, 10:00');
  });

  it('leaves the other chats unchanged', () => {
    service.moveChatToTopOnMessage(directMessage(2, '2026-04-01T10:00:00Z', 'Today, 10:00'));

    const alice = service.chatList().find(c => c.chat_id === 1)!;
    expect(alice.last_message_date_localized).toBe('localized 2026-03-01');
  });

  it('keeps the previous localized date when the event has none', () => {
    service.moveChatToTopOnMessage(directMessage(2, '2026-04-01T10:00:00Z'));

    expect(service.chatList()[0].last_message_date_localized).toBe('localized 2026-02-01');
  });

  it('ignores messages for chats not in the list', () => {
    service.moveChatToTopOnMessage(directMessage(99, '2026-04-01T10:00:00Z', 'Today'));

    expect(service.chatList().map(c => c.chat_id)).toEqual([1, 2, 3]);
  });
});
