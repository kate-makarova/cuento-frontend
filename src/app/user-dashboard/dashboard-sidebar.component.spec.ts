import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { DashboardSidebarComponent } from './dashboard-sidebar.component';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NavlinksSlotDirective } from '../components/navlinks/navlinks-slot.directive';
import { UlinksSlotDirective } from '../components/ulinks/ulinks-slot.directive';
import { Category } from '../models/Category';
import { Topic } from '../models/Topic';
import { SubforumCreatePermissions } from '../models/UserDashboard';

// The forum's navlinks and ulinks are rendered unchanged and have their own specs.
@Component({ selector: '[app-navlinks]', standalone: true, template: '<a class="stub-nav-link">Profile</a>' })
class StubNavlinksComponent {}

@Component({ selector: '[app-ulinks]', standalone: true, template: '' })
class StubUlinksComponent {}

describe('DashboardSidebarComponent', () => {
  let fixture: ComponentFixture<DashboardSidebarComponent>;
  let requests: string[];
  let topicsResponse: (subforumId: number) => Observable<Topic[]>;
  let createPermissions: SubforumCreatePermissions[];
  let authenticated: boolean;

  const categories = [
    {
      id: 1, name: 'Forum', position: 1,
      subforums: [
        { id: 10, name: 'Scenes', has_new_messages: true, unread_topics: 3 },
        { id: 11, name: 'Lore', has_new_messages: false, unread_topics: 0 },
      ],
    },
  ] as unknown as Category[];

  const topic = (id: number, name: string, notViewed: boolean) => ({ id, name, not_viewed: notViewed }) as Topic;

  const noCreate = { general: false, episode: false, character: false, wanted_character: false, lore: false };

  const setUp = () => {
    const api = {
      get: (endpoint: string) => {
        requests.push(endpoint);
        if (endpoint === 'categories/home') return of(categories);
        if (endpoint === 'board') return of({});
        if (endpoint === 'user-dashboard/create-permissions') return of(createPermissions);
        const match = /^viewforum\/(\d+)\/1$/.exec(endpoint);
        return match ? topicsResponse(Number(match[1])) : of({});
      },
    };
    TestBed.configureTestingModule({
      imports: [DashboardSidebarComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { isAuthenticated: signal(authenticated) } },
      ],
    }).overrideComponent(DashboardSidebarComponent, {
      remove: { imports: [NavlinksSlotDirective, UlinksSlotDirective] },
      add: { imports: [StubNavlinksComponent, StubUlinksComponent] },
    });
    fixture = TestBed.createComponent(DashboardSidebarComponent);
    fixture.detectChanges();
  };

  beforeEach(() => {
    requests = [];
    createPermissions = [];
    authenticated = true;
    topicsResponse = () => of([topic(100, 'Harbor', true), topic(101, 'Market', false)]);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const subforum = (index: number) => el().querySelectorAll('.dashboard-category .dashboard-subforum')[index] as HTMLElement;
  const toggle = (index: number) => {
    (subforum(index).querySelector('.dashboard-subforum-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
  };
  const topicNames = (index: number) =>
    Array.from(subforum(index).querySelectorAll('.dashboard-topics .dashboard-topic-name')).map(n => n.textContent!.trim());

  const categoryNames = () => Array.from(el().querySelectorAll('.dashboard-category-name')).map(n => n.textContent!.trim());
  const openPanels = () => el().querySelectorAll('.dashboard-flyout').length;

  const navRow = (index: number) => el().querySelectorAll('.dashboard-navgroups > li')[index] as HTMLElement;
  const toggleNav = (index: number) => {
    (navRow(index).querySelector('.dashboard-subforum-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  describe('with no create permissions', () => {
    beforeEach(setUp);

    it('shows "User" and "Game" rows, closed, above the forum categories', () => {
      expect(Array.from(el().querySelectorAll('.dashboard-navgroups .dashboard-subforum-name')).map(n => n.textContent!.trim()))
        .toEqual(['User', 'Game']);
      expect(categoryNames()).toEqual(['Forum']);
      expect(el().querySelector('[app-navlinks]')).toBeNull();
      expect(el().querySelector('[app-ulinks]')).toBeNull();
    });

    it('slides out the top nav links from "User" and the bottom nav links from "Game"', () => {
      toggleNav(0);
      expect(navRow(0).querySelector('.dashboard-flyout [app-navlinks]')).not.toBeNull();
      expect(navRow(0).querySelector('.dashboard-flyout-title')!.textContent!.trim()).toBe('User');

      toggleNav(1);
      expect(navRow(0).querySelector('.dashboard-flyout')).toBeNull();
      expect(navRow(1).querySelector('.dashboard-flyout [app-ulinks]')).not.toBeNull();
      expect(openPanels()).toBe(1);

      toggleNav(1);
      expect(openPanels()).toBe(0);
    });

    it('shares the one-open-panel rule between the nav rows and the subforums', () => {
      toggleNav(0);
      toggle(0);
      expect(navRow(0).querySelector('.dashboard-flyout')).toBeNull();
      expect(subforum(0).querySelector('.dashboard-flyout')).not.toBeNull();

      toggleNav(1);
      expect(subforum(0).querySelector('.dashboard-flyout')).toBeNull();
      expect(openPanels()).toBe(1);
    });

    it('closes a nav panel when one of its links is clicked, but not on a click elsewhere in it', () => {
      toggleNav(0);
      (navRow(0).querySelector('.dashboard-flyout-title') as HTMLElement).click();
      fixture.detectChanges();
      expect(openPanels()).toBe(1);

      (navRow(0).querySelector('.stub-nav-link') as HTMLElement).click();
      fixture.detectChanges();
      expect(openPanels()).toBe(0);
    });

    it('lists categories with their subforums closed, highlighting subforums with new messages', () => {
      expect(subforum(0).classList).toContain('unread');
      expect(subforum(1).classList).not.toContain('unread');
      expect(el().querySelector('.dashboard-topics')).toBeNull();
      expect(requests.some(r => r.startsWith('viewforum/'))).toBeFalse();
    });

    it('slides a subforum\'s topics out in a titled panel: links bold when unread, and a link to all topics', () => {
      toggle(0);

      expect(openPanels()).toBe(1);
      expect(subforum(0).querySelector('.dashboard-flyout-title')!.textContent!.trim()).toBe('Scenes');
      expect(subforum(0).classList).toContain('dashboard-subforum--open');

      expect(requests).toContain('viewforum/10/1');
      expect(topicNames(0)).toEqual(['# Harbor', '# Market']);
      expect(subforum(0).querySelector('.dashboard-topics li.unread a')!.getAttribute('href')).toBe('/viewtopic/100');
      expect(subforum(0).querySelector('.dashboard-topics-all a')!.getAttribute('href')).toBe('/viewforum/10');
    });

    it('collapses again, and does not reload when reopened', () => {
      toggle(0);
      toggle(0);
      expect(subforum(0).querySelector('.dashboard-topics')).toBeNull();

      toggle(0);
      expect(requests.filter(r => r === 'viewforum/10/1').length).toBe(1);
      expect(topicNames(0)).toEqual(['# Harbor', '# Market']);
    });

    it('shows the number of unread topics on subforums that have any', () => {
      expect(subforum(0).querySelector('.dashboard-unread-count')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('3 unread');
      expect(subforum(1).querySelector('.dashboard-unread-count')).toBeNull();
    });

    it('marks unread topics in the panel with a dot', () => {
      toggle(0);

      const [harbor, market] = Array.from(subforum(0).querySelectorAll('.dashboard-topics li:not(.dashboard-topics-all)'));
      expect(harbor.querySelector('.dashboard-unread-dot')).not.toBeNull();
      expect(harbor.querySelector('.dashboard-sr-only')!.textContent!.trim()).toBe('unread');
      expect(market.querySelector('.dashboard-unread-dot')).toBeNull();
    });

    it('keeps one panel open at a time', () => {
      toggle(0);
      toggle(1);

      expect(openPanels()).toBe(1);
      expect(subforum(0).querySelector('.dashboard-flyout')).toBeNull();
      expect(subforum(1).querySelector('.dashboard-flyout')).not.toBeNull();
    });

    it('closes the panel on Escape and on a click outside the sidebar, but not on a click inside it', () => {
      toggle(0);
      (el().querySelector('.dashboard-flyout-title') as HTMLElement).click();
      fixture.detectChanges();
      expect(openPanels()).toBe(1);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(openPanels()).toBe(0);

      toggle(0);
      document.body.click();
      fixture.detectChanges();
      expect(openPanels()).toBe(0);
    });

    it('closes the panel when a topic is opened', () => {
      toggle(0);
      (subforum(0).querySelector('.dashboard-topics a') as HTMLAnchorElement).click();
      fixture.detectChanges();

      expect(openPanels()).toBe(0);
    });

    it('says when a subforum has no topics', () => {
      topicsResponse = () => of([]);
      toggle(1);

      expect(subforum(1).querySelector('.dashboard-empty')).not.toBeNull();
    });

    it('shows an error when topics fail to load, and retries on reopen', () => {
      topicsResponse = () => throwError(() => new Error('500'));
      toggle(1);
      expect(subforum(1).querySelector('.dashboard-error')).not.toBeNull();

      topicsResponse = () => of([topic(200, 'Myths', false)]);
      toggle(1);
      toggle(1);
      expect(subforum(1).querySelector('.dashboard-error')).toBeNull();
      expect(topicNames(1)).toEqual(['# Myths']);
    });
  });

  describe('create links', () => {
    const subforumCreateLinks = (index: number) =>
      Array.from(subforum(index).querySelectorAll('.dashboard-flyout .dashboard-create-links a'))
        .map(a => `${a.textContent!.trim()} ${a.getAttribute('href')}`);
    const gameCreateLinks = () =>
      Array.from(navRow(1).querySelectorAll('.dashboard-flyout .dashboard-create-links a'))
        .map(a => `${a.textContent!.trim()} ${a.getAttribute('href')}`);

    it('start a subforum panel with the kinds of topics the user may create there, in the subforum page order', () => {
      createPermissions = [
        { ...noCreate, subforum_id: 10, lore: true, general: true, episode: true },
        { ...noCreate, subforum_id: 11, character: true, wanted_character: true },
      ];
      setUp();
      toggle(0);

      expect(subforumCreateLinks(0)).toEqual([
        'Create standard topic /topic-create?fid=10',
        'Create game topic /episode-create?fid=10',
        'Create lore topic /lore-topic-create?fid=10',
      ]);
      const panel = subforum(0).querySelector('.dashboard-flyout')!;
      expect(panel.firstElementChild!.nextElementSibling!.classList).toContain('dashboard-create-links');

      toggle(1);
      expect(subforumCreateLinks(1)).toEqual([
        'Create character sheet /character-create?fid=11',
        'Create wanted character /wanted-character-create?fid=11',
      ]);
    });

    it('are left out of subforums where the user may create nothing', () => {
      createPermissions = [{ ...noCreate, subforum_id: 10, general: true }];
      setUp();
      toggle(1);

      expect(subforum(1).querySelector('.dashboard-create-links')).toBeNull();
    });

    it('closes the panel when one is clicked', () => {
      createPermissions = [{ ...noCreate, subforum_id: 10, general: true }];
      setUp();
      toggle(0);
      (subforum(0).querySelector('.dashboard-create-links a') as HTMLAnchorElement).click();
      fixture.detectChanges();

      expect(openPanels()).toBe(0);
    });

    it('start the Game panel with "Create character" and "Add wanted character" in the first subforum allowing each', () => {
      createPermissions = [
        { ...noCreate, subforum_id: 10, wanted_character: true },
        { ...noCreate, subforum_id: 11, character: true, wanted_character: true },
        { ...noCreate, subforum_id: 99, character: true },
      ];
      setUp();
      toggleNav(1);

      expect(gameCreateLinks()).toEqual([
        'Create character /character-create?fid=11',
        'Add wanted character /wanted-character-create?fid=10',
      ]);
      expect(navRow(1).querySelector('.dashboard-create-links + [app-ulinks]')).not.toBeNull();
    });

    it('leave out a Game link when no visible subforum allows it', () => {
      createPermissions = [{ ...noCreate, subforum_id: 99, character: true }, { ...noCreate, subforum_id: 10, wanted_character: true }];
      setUp();
      toggleNav(1);

      expect(gameCreateLinks()).toEqual(['Add wanted character /wanted-character-create?fid=10']);
    });

    it('are not requested for a guest', () => {
      authenticated = false;
      setUp();
      toggleNav(1);

      expect(requests).not.toContain('user-dashboard/create-permissions');
      expect(navRow(1).querySelector('.dashboard-create-links')).toBeNull();
    });
  });
});
