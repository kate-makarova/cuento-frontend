import { Component, inject, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '../services/api.service';
import { NotificationService } from '../services/notification.service';
import { ActiveUserInfo } from '../models/event';

const PAGE_TYPE_NAMES: Record<string, string> = {
  index: $localize`:@@activeUsers.page.home:Home`,
  viewforum: $localize`:@@activeUsers.page.forum:Forum`,
  topic: $localize`:@@activeUsers.page.topic:Topic`,
  profile: $localize`:@@activeUsers.page.profile:Profile`,
  character: $localize`:@@activeUsers.page.character:Character`,
  episode: $localize`:@@activeUsers.page.episode:Scene`,
  'character-list': $localize`:@@activeUsers.page.characterList:Character List`,
  'episode-list': $localize`:@@activeUsers.page.episodeList:Scene List`,
  'wanted-character-list': $localize`:@@activeUsers.page.wantedCharacterList:Wanted Character List`,
  'user-list': $localize`:@@activeUsers.page.userList:User List`,
  'absence-list': $localize`:@@activeUsers.page.absenceList:Absence List`,
  'active-topics': $localize`:@@activeUsers.page.activeTopics:Active Topics`,
  'direct-chat': $localize`:@@activeUsers.page.directChat:Direct Chat`,
  'active-users': $localize`:@@activeUsers.page.activeUsers:Active Users`,
  settings: $localize`:@@activeUsers.page.settings:Settings`,
  login: $localize`:@@activeUsers.page.login:Login`,
  register: $localize`:@@activeUsers.page.register:Registration`,
};

@Component({
  selector: 'app-active-users',
  host: { class: 'pun-page' },
  imports: [RouterLink],
  templateUrl: './active-users.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class ActiveUsersComponent implements OnInit, OnDestroy {
  private apiService = inject(ApiService);
  private notificationService = inject(NotificationService);
  private destroy$ = new Subject<void>();

  users = signal<ActiveUserInfo[]>([]);

  private visibilityHandler = () => {
    if (document.visibilityState === 'visible') {
      this.fetchActiveUsers();
    }
  };

  ngOnInit() {
    this.fetchActiveUsers();
    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.notificationService.activeUsersActivityUpdate$
      .pipe(takeUntil(this.destroy$))
      .subscribe(event => this.users.set(this.sortByDate(event.data)));
  }

  ngOnDestroy() {
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    this.destroy$.next();
    this.destroy$.complete();
  }

  private fetchActiveUsers() {
    this.apiService.get<ActiveUserInfo[]>('active-users/activity').subscribe(users => {
      this.users.set(this.sortByDate(users));
    });
  }

  private sortByDate(users: ActiveUserInfo[]): ActiveUserInfo[] {
    return [...users].sort((a, b) => b.last_active.localeCompare(a.last_active));
  }

  botLabel(user: ActiveUserInfo): string {
    if (!user.is_bot) {
      return '';
    }
    return user.bot_name
      ? $localize`:@@activeUsers.botNamed:[Bot ${user.bot_name}:INTERPOLATION:]`
      : $localize`:@@activeUsers.bot:[Bot]`;
  }

  pageLabel(user: ActiveUserInfo): string {
    if (user.current_page_type === 'topic' && user.current_page_name) {
      return user.current_page_name;
    }
    return PAGE_TYPE_NAMES[user.current_page_type] || user.current_page_type || '—';
  }

  pageRoute(user: ActiveUserInfo): any[] | null {
    const id = user.current_page_id ? +user.current_page_id : null;
    switch (user.current_page_type) {
      case 'topic':
      case 'episode': return id ? ['/viewtopic', id] : null;
      case 'viewforum': return id ? ['/viewforum', id] : null;
      case 'profile': return id ? ['/profile', id] : null;
      case 'character': return id ? ['/character', id] : null;
      case 'index': return ['/'];
      case 'character-list': return ['/character-list'];
      case 'episode-list': return ['/episode-list'];
      case 'wanted-character-list': return ['/wanted-character-list'];
      case 'user-list': return ['/user-list'];
      case 'absence-list': return ['/absence-list'];
      case 'active-topics': return ['/active-topics'];
      case 'direct-chat': return ['/direct-chat'];
      case 'active-users': return ['/active-users'];
      case 'settings': return ['/settings'];
      default: return null;
    }
  }
}
