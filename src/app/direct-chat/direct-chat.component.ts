import {Component, computed, effect, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild, ChangeDetectionStrategy} from '@angular/core';
import {User} from '../models/User';
import {DirectChat, DirectChatListItem, DirectChatParticipant} from '../models/DirectChat';
import {DirectChatService} from '../services/direct-chat.service';
import {NotificationService} from '../services/notification.service';
import {UserService} from '../services/user.service';
import {UserShort} from '../models/UserShort';

import {ApiService} from '../services/api.service';
import {FormsModule} from '@angular/forms';
import {Subject, Subscription} from 'rxjs';
import {debounceTime, delay, distinctUntilChanged, switchMap, takeUntil} from 'rxjs/operators';
import {ActivatedRoute} from '@angular/router';
import {SafeHtmlPipe} from '../pipes/safe-html.pipe';
import {BbToolbarComponent} from '../components/bb-toolbar/bb-toolbar.component';

@Component({
  selector: 'app-direct-chat',
  host: { class: 'pun-page' },
  imports: [ FormsModule, SafeHtmlPipe, BbToolbarComponent],
  templateUrl: './direct-chat.component.html',
  styleUrl: './direct-chat.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class DirectChatComponent implements OnInit, OnDestroy {
  private directChatService = inject(DirectChatService);
  private notificationService = inject(NotificationService);
  private userService = inject(UserService);
  private apiService = inject(ApiService);
  private route = inject(ActivatedRoute);
  private dmSub: Subscription | null = null;
  private destroy$ = new Subject<void>();
  isSending = signal(false);
  showSidebar = signal(true);
  headerCollapsed = signal(typeof window !== 'undefined' && window.innerWidth < 768);
  private onlineUserIds = signal<Set<number>>(new Set());
  private visibilityHandler = () => {
    if (document.visibilityState === 'visible') this.directChatService.catchUp();
  };

  @ViewChild('chatInput') messageField!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('scrollContainer') private scrollContainer!: ElementRef<HTMLDivElement>;

  private skipScrollToBottom = false;
  private scrollHeightBeforeLoad = 0;
  private isProgrammaticScroll = false;

  constructor() {
    effect(() => {
      const msgs = this.messages();
      if (msgs.length === 0) return;

      setTimeout(() => {
        if (!this.scrollContainer) return;
        const el = this.scrollContainer.nativeElement;

        if (this.skipScrollToBottom) {
          this.isProgrammaticScroll = true;
          el.scrollTop = el.scrollHeight - this.scrollHeightBeforeLoad;
          this.skipScrollToBottom = false;
          setTimeout(() => { this.isProgrammaticScroll = false; }, 100);
        } else {
          this.isProgrammaticScroll = true;
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
          setTimeout(() => { this.isProgrammaticScroll = false; }, 800);
        }
      }, 0);
    });
  }

  chatList = this.directChatService.chatList;
  chatSearchTerm = signal('');
  visibleChats = computed(() => {
    const term = this.chatSearchTerm().trim().toLocaleLowerCase();
    const list = this.chatList();
    return term ? list.filter(c => c.username.toLocaleLowerCase().includes(term)) : list;
  });
  noChatSearchResults = computed(() => this.chatList().length > 0 && this.visibleChats().length === 0);
  currentChat = this.directChatService.currentChat;
  messages = this.directChatService.messages;
  isLoadingOlder = this.directChatService.isLoadingOlder;
  isLoadingNewer = this.directChatService.isLoadingNewer;

  activeUser: User = {
    id: 0,
    username: "",
    interface_timezone: '',
    interface_language: '',
    interface_font_size: 1,
    avatar: '',
    roles: []
  };
  showSearch = true;

  newChatTerm = '';
  autocompleteResults: UserShort[] = [];
  selectedNewChatUser: UserShort | null = null;
  private searchSubject = new Subject<string>();

  ngOnInit() {
    const targetChatId = this.route.snapshot.paramMap.get('chat_id');

    this.directChatService.resolvePrivateKey().pipe(
      switchMap(() => this.directChatService.loadChatList())
    ).subscribe(list => {
      if (targetChatId) {
        const chat = list.find(c => c.chat_id === +targetChatId);
        if (chat) this.directChatService.loadDirectChat(chat.chat_id);
      }
    });

    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(term => term.length >= 2 ? this.userService.searchUsers(term) : [])
    ).subscribe(results => {
      this.autocompleteResults = results;
    });

    this.directChatService.ownMessageConfirmed$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.isSending.set(false);
    });

    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.dmSub = this.notificationService.directMessageCreated$.subscribe(event => {
      this.directChatService.moveChatToTopOnMessage(event.data);
      const openChatId = this.directChatService.currentChat()?.chat_id;
      if (openChatId === event.data.chat_id) {
        this.directChatService.appendNewMessage(event.data);
      } else {
        this.directChatService.incrementUnreadCount(event.data.chat_id);
      }
    });

    this.notificationService.activeUsersUpdate$.pipe(takeUntil(this.destroy$)).subscribe(event => {
      this.onlineUserIds.set(new Set(event.data.map(u => u.id)));
    });

    this.fetchActiveUsers();
    this.notificationService.wsConnected$.pipe(delay(500), takeUntil(this.destroy$)).subscribe(() => this.fetchActiveUsers());
  }

  ngOnDestroy() {
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    this.dmSub?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  onNewChatInput() {
    this.selectedNewChatUser = null;
    this.searchSubject.next(this.newChatTerm);
  }

  selectNewChatUser(user: UserShort) {
    this.selectedNewChatUser = user;
    this.newChatTerm = user.username;
    this.autocompleteResults = [];
  }

  addChat() {
    if (!this.selectedNewChatUser) return;
    const user = this.selectedNewChatUser;
    this.directChatService.createChat(user.id).subscribe({
      next: (response) => {
        this.directChatService.prependChat({
          chat_id: response.chat_id,
          user_id: user.id,
          username: user.username,
          unread_count: 0,
          chat_blocked_since_date: null,
          last_message_date_localized: null
        });
        this.newChatTerm = '';
        this.selectedNewChatUser = null;
        this.autocompleteResults = [];
      },
      error: (err) => console.error('Failed to create chat', err)
    });
  }

  handleSend() {
    const textarea = this.messageField.nativeElement;
    const content = textarea.value.trim();
    if (!content || this.isSending()) return;

    this.isSending.set(true);

    this.directChatService.sendMessage(content).subscribe({
      next: () => {
        textarea.value = '';
        // isSending stays true — cleared when WS confirms the message.
        // Fallback: after 8s request a catchup; after 3s more, reload and clear.
        setTimeout(() => {
          if (!this.isSending()) return;
          this.directChatService.catchUp();
          setTimeout(() => {
            if (this.isSending()) {
              this.isSending.set(false);
              this.directChatService.loadMessages(this.directChatService.currentChat()!.chat_id);
            }
          }, 3000);
        }, 8000);
      },
      error: (err) => {
        this.isSending.set(false);
        console.error('Failed to send message', err);
      }
    });
  }
  onScroll() {
    if (this.isProgrammaticScroll) return;
    const el = this.scrollContainer.nativeElement;
    const chat = this.currentChat();
    const msgs = this.messages();
    if (!chat || msgs.length === 0) return;

    if (el.scrollTop <= 1 && !this.isLoadingOlder()) {
      this.scrollHeightBeforeLoad = el.scrollHeight;
      this.skipScrollToBottom = true;
      this.directChatService.loadOlderMessages(chat.chat_id, msgs[0].id);
    }

    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 1;
    if (atBottom && !this.isLoadingNewer()) {
      this.directChatService.loadNewerMessages(chat.chat_id, msgs[msgs.length - 1].id);
    }
  }

  selectUser(chat: DirectChatListItem) {
    this.directChatService.loadDirectChat(chat.chat_id);
    this.showSidebar.set(false);
    this.headerCollapsed.set(window.innerWidth < 768);
  }

  toggleSidebar() {
    this.showSidebar.update(v => !v);
  }

  get currentChatBlocked(): boolean {
    const id = this.currentChat()?.chat_id;
    return !!this.chatList().find(c => c.chat_id === id)?.chat_blocked_since_date;
  }

  toggleBlock() {
    const chatId = this.currentChat()?.chat_id;
    if (!chatId) return;
    const action$ = this.currentChatBlocked
      ? this.directChatService.unblockChat(chatId)
      : this.directChatService.blockChat(chatId);
    action$.subscribe({ error: (err) => console.error('Block/unblock failed', err) });
  }
  get currentChatPartner(): DirectChatParticipant | null {
    const chat = this.currentChat();
    if (!chat) return null;
    const listItem = this.chatList().find(c => c.chat_id === chat.chat_id);
    if (!listItem) return null;
    return chat.participants.find(p => p.id === listItem.user_id) ?? null;
  }

  get isChatPartnerOnline(): boolean {
    const partner = this.currentChatPartner;
    return partner !== null && this.onlineUserIds().has(partner.id);
  }

  toggleHeaderCollapsed() {
    this.headerCollapsed.update(v => !v);
  }

  toggleSearch() {}
  onSearch(event: Event) {}

  private fetchActiveUsers() {
    this.apiService.get<{ guests: number; users: { id: number }[] }>('active-users').subscribe(data => {
      this.onlineUserIds.set(new Set(data.users.map(u => u.id)));
    });
  }
}
