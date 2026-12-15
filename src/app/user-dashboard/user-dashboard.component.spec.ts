import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { UserDashboardComponent } from './user-dashboard.component';
import { DashboardSidebarComponent } from './dashboard-sidebar.component';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NotificationsComponent } from '../components/notifications/notifications.component';
import { DashboardTab } from '../models/UserDashboard';

// The sidebar and the notifications bar have their own dependencies (navlinks, websocket notifications) and
// their own specs; the page test covers the tabs.
@Component({ selector: 'app-dashboard-sidebar', standalone: true, template: '' })
class StubSidebarComponent {}

@Component({ selector: 'app-notifications', standalone: true, template: '' })
class StubNotificationsComponent {}

describe('UserDashboardComponent', () => {
  let fixture: ComponentFixture<UserDashboardComponent>;
  let requests: string[];
  let tabsResponse: () => Observable<DashboardTab[]>;
  const authenticated = signal(true);
  const currentUser = signal<{ id: number } | null>({ id: 2 });

  const alpha: DashboardTab = { kind: 'character', id: 7, name: 'Alpha', avatar: null };
  const masked: DashboardTab = { kind: 'mask', id: 9, name: 'Masked', avatar: null };

  beforeEach(() => {
    requests = [];
    authenticated.set(true);
    tabsResponse = () => of([alpha, masked]);
    const api = {
      get: (endpoint: string) => {
        requests.push(endpoint);
        if (endpoint === 'user/profile/2') {
          return of({
            user_id: 2, username: 'kate', user_status: 0, archive_date: null, archive_reason: null, registration_date: '',
            registration_date_localized: '1 Jan 2026', avatar: '/avatars/me.png', characters: [], masks: [],
            total_posts: 12, total_general_posts: 3,
          });
        }
        if (endpoint === 'user-dashboard/tabs') return tabsResponse();
        if (endpoint.startsWith('user-dashboard/factions/')) return of([]);
        return of({ episodes: [], has_more: false });
      },
    };
    TestBed.configureTestingModule({
      imports: [UserDashboardComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { isAuthenticated: authenticated, currentUser } },
      ],
    }).overrideComponent(UserDashboardComponent, {
      remove: { imports: [DashboardSidebarComponent, NotificationsComponent] },
      add: { imports: [StubSidebarComponent, StubNotificationsComponent] },
    });
  });

  function create() {
    fixture = TestBed.createComponent(UserDashboardComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const tabTexts = () => Array.from(el().querySelectorAll('.dashboard-tab')).map(b => b.textContent!.replace(/\s+/g, ' ').trim());
  const activeTab = () => el().querySelector('.dashboard-tab.active')?.textContent!.replace(/\s+/g, ' ').trim();

  it('asks a guest to log in and loads nothing', () => {
    authenticated.set(false);
    create();

    expect(el().querySelector('.dashboard-login')).not.toBeNull();
    expect(el().querySelector('a[href="/login"]')).not.toBeNull();
    expect(requests).toEqual([]);
  });

  it('shows the user\'s own profile summary at the top, with the owner links', () => {
    create();

    const block = el().querySelector('.dashboard-user .user-minimal-info')!;
    expect(block.querySelector('.user-avatar img')!.getAttribute('src')).toBe('/avatars/me.png');
    expect(block.textContent).toContain('kate');
    expect(block.querySelector('a[href="/my-playlists"]')).not.toBeNull();
    expect(block.querySelector('a[href="/settings"]')).not.toBeNull();
  });

  it('shows a tab per character and mask, with the first one open', () => {
    create();

    expect(tabTexts()).toEqual(['Alpha', 'Masked Mask']);
    expect(activeTab()).toBe('Alpha');
    expect(requests).toContain('user-dashboard/episodes/character/7/active');
    expect(requests).toContain('user-dashboard/factions/7');
    expect(requests).toContain('user/profile/2');
  });

  it('shows each tab\'s picture, or a character or mask icon when it has none', () => {
    tabsResponse = () => of([{ ...alpha, avatar: '/avatars/alpha.png' }, { ...alpha, id: 8, name: 'Beta' }, masked]);
    create();

    const tabs = Array.from(el().querySelectorAll('.dashboard-tab'));
    expect(tabs[0].querySelector('img.dashboard-tab-avatar')!.getAttribute('src')).toBe('/avatars/alpha.png');
    expect(tabs[0].querySelector('.dashboard-tab-avatar--empty')).toBeNull();
    expect(tabs[1].querySelector('img')).toBeNull();
    expect(tabs[1].querySelector('.dashboard-tab-avatar--empty i')!.className).toBe('bi bi-person-fill');
    expect(tabs[2].querySelector('.dashboard-tab-avatar--empty i')!.className).toBe('bi bi-incognito');
  });

  it('switches to the mask tab, which loads scenes but no factions', () => {
    create();
    requests = [];

    (el().querySelectorAll('.dashboard-tab')[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(activeTab()).toBe('Masked Mask');
    expect(requests).toEqual(['user-dashboard/episodes/mask/9/active']);
  });

  it('says when the user has no active characters', () => {
    tabsResponse = () => of([]);
    create();

    expect(el().querySelector('.dashboard-empty')?.textContent).toContain('no active characters');
    expect(el().querySelector('app-dashboard-tab-content')).toBeNull();
  });

  it('shows an error when the tabs fail to load', () => {
    tabsResponse = () => throwError(() => new Error('500'));
    create();

    expect(el().querySelector('.dashboard-error')).not.toBeNull();
    expect(el().querySelector('.dashboard-empty')).toBeNull();
  });
});
