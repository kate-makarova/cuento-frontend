import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { DirectChatComponent } from './direct-chat.component';
import { ApiService } from '../services/api.service';
import { DirectChatService } from '../services/direct-chat.service';
import { NotificationService } from '../services/notification.service';
import { chatListItem, directMessage } from '../services/direct-chat.service.spec';

describe('DirectChatComponent', () => {
  let component: DirectChatComponent;
  let fixture: ComponentFixture<DirectChatComponent>;
  let el: HTMLElement;

  const apiGet = (endpoint: string) => {
    if (endpoint === 'direct-chats') {
      return of([chatListItem(1, 'Alice', '2026-03-01'), chatListItem(2, 'Bob', '2026-02-01'), chatListItem(3, 'Carol')]);
    }
    if (endpoint === 'active-users') return of({ guests: 0, users: [] });
    return of([]);
  };

  const contactNames = () => Array.from(el.querySelectorAll('.pm-contact strong')).map(e => e.textContent?.trim());

  const search = (term: string) => {
    const input = el.querySelector<HTMLInputElement>('.pm-chat-search-input')!;
    input.value = term;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DirectChatComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [{ provide: ApiService, useValue: { get: apiGet, post: () => of({}) } }],
    }).compileComponents();

    fixture = TestBed.createComponent(DirectChatComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    TestBed.inject(DirectChatService).loadChatList().subscribe();
    fixture.detectChanges();
  });

  it('shows the chats in list order with their latest message date', () => {
    expect(contactNames()).toEqual(['Alice', 'Bob', 'Carol']);
    const dates = Array.from(el.querySelectorAll('.pm-contact-date')).map(e => e.textContent?.trim());
    expect(dates).toEqual(['localized 2026-03-01', 'localized 2026-02-01']);
  });

  it('shows no date for a chat without messages', () => {
    const carol = Array.from(el.querySelectorAll('.pm-contact'))[2];
    expect(carol.querySelector('.pm-contact-date')).toBeNull();
  });

  it('filters chats by user name, ignoring case', () => {
    search('aLi');
    expect(contactNames()).toEqual(['Alice']);
    expect(el.querySelector('.pm-chat-search-empty')).toBeNull();

    search('');
    expect(contactNames()).toEqual(['Alice', 'Bob', 'Carol']);
  });

  it('says so when no chat matches the search', () => {
    search('zzz');
    expect(contactNames()).toEqual([]);
    expect(el.querySelector('.pm-chat-search-empty')?.textContent?.trim()).toBe('No chats found');
  });

  it('moves a chat to the top when a message arrives in it', () => {
    const notifications = TestBed.inject(NotificationService);
    notifications['handleNotification']({ type: 'direct_message_created', data: directMessage(3, '2026-04-01T10:00:00Z', 'Today, 10:00') });
    fixture.detectChanges();

    expect(contactNames()).toEqual(['Carol', 'Alice', 'Bob']);
    expect(el.querySelector('.pm-contact-date')?.textContent?.trim()).toBe('Today, 10:00');
  });
});
