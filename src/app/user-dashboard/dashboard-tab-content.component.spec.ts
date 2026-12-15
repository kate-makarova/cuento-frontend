import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { DashboardTabContentComponent } from './dashboard-tab-content.component';
import { ApiService } from '../services/api.service';
import { DashboardEpisode, DashboardEpisodePage, DashboardFaction, DashboardTab } from '../models/UserDashboard';

describe('DashboardTabContentComponent', () => {
  let fixture: ComponentFixture<DashboardTabContentComponent>;
  let requests: string[];
  let episodePages: Record<string, DashboardEpisodePage[]>;
  let factionsResponse: () => Observable<DashboardFaction[]>;
  let failEpisodes: boolean;

  const alpha: DashboardTab = { kind: 'character', id: 7, name: 'Alpha', avatar: null };
  const masked: DashboardTab = { kind: 'mask', id: 9, name: 'Masked', avatar: null };

  function episode(id: number, name: string, notViewed = false): DashboardEpisode {
    return {
      episode_id: id, topic_id: 100 + id, name, status: 0, date_last_post_localized: 'Today 10:00',
      last_post_author_username: 'writer', not_viewed: notViewed,
    };
  }

  beforeEach(() => {
    requests = [];
    episodePages = {};
    failEpisodes = false;
    factionsResponse = () => of([]);
    const api = {
      get: (endpoint: string, params?: HttpParams) => {
        const page = params?.get('page');
        requests.push(page ? `${endpoint}?page=${page}` : endpoint);
        if (endpoint.startsWith('user-dashboard/factions/')) return factionsResponse();
        if (failEpisodes) return throwError(() => new Error('500'));
        return of(episodePages[endpoint]?.shift() ?? { episodes: [], has_more: false });
      },
    };
    TestBed.configureTestingModule({
      imports: [DashboardTabContentComponent],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
  });

  function create(tab: DashboardTab) {
    fixture = TestBed.createComponent(DashboardTabContentComponent);
    fixture.componentRef.setInput('tab', tab);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const groups = () => Array.from(el().querySelectorAll('app-dashboard-episode-group')) as HTMLElement[];
  const names = (root: Element) => Array.from(root.querySelectorAll('.dashboard-list li a')).map(a => a.textContent!.trim());

  it('lists the active scenes, marking unread ones, and keeps finished and archived collapsed', () => {
    episodePages['user-dashboard/episodes/character/7/active'] = [
      { episodes: [episode(1, 'Live', true), episode(2, 'Quiet')], has_more: false },
    ];
    create(alpha);

    const [active, finished, archived] = groups();
    expect(names(active)).toEqual(['Live', 'Quiet']);
    expect(active.querySelector('li.unread a')!.textContent!.trim()).toBe('Live');
    expect(active.querySelector('a')!.getAttribute('href')).toBe('/viewtopic/101');
    expect(finished.querySelector('.dashboard-list')).toBeNull();
    expect(archived.querySelector('.dashboard-list')).toBeNull();
    expect(requests.filter(r => r.includes('/finished') || r.includes('/inactive'))).toEqual([]);
  });

  it('loads a collapsed group when it is opened, and hides it again', () => {
    episodePages['user-dashboard/episodes/character/7/finished'] = [
      { episodes: [episode(3, 'Done')], has_more: false },
    ];
    create(alpha);
    const finished = groups()[1];

    (finished.querySelector('.dashboard-group-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(names(finished)).toEqual(['Done']);
    expect(requests).toContain('user-dashboard/episodes/character/7/finished?page=1');

    (finished.querySelector('.dashboard-group-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(finished.querySelector('.dashboard-list')).toBeNull();
  });

  it('appends the next page on "Show more"', () => {
    episodePages['user-dashboard/episodes/character/7/active'] = [
      { episodes: [episode(1, 'First')], has_more: true },
      { episodes: [episode(2, 'Second')], has_more: false },
    ];
    create(alpha);
    const active = groups()[0];

    (active.querySelector('.dashboard-more') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(names(active)).toEqual(['First', 'Second']);
    expect(requests).toContain('user-dashboard/episodes/character/7/active?page=2');
    expect(active.querySelector('.dashboard-more')).toBeNull();
  });

  it('says when a group is empty, and when it fails to load', () => {
    create(alpha);
    expect(groups()[0].querySelector('.dashboard-empty')).not.toBeNull();

    failEpisodes = true;
    (groups()[1].querySelector('.dashboard-group-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(groups()[1].querySelector('.dashboard-error')).not.toBeNull();
  });

  it('shows each faction with its new scenes and linked topics', () => {
    factionsResponse = () => of([{
      id: 4, name: 'House', icon: null, arcs: [],
      new_episodes: [episode(5, 'Fresh', true)],
      topics: [
        { topic_id: 50, name: 'History', type: 4, date_last_post_localized: 'Yesterday', not_viewed: true },
        { topic_id: 51, name: 'Rules', type: 0, date_last_post_localized: 'Yesterday', not_viewed: false },
      ],
    }]);
    create(alpha);

    const faction = el().querySelector('.dashboard-faction')!;
    expect(faction.querySelector('.dashboard-faction-title a')!.getAttribute('href')).toBe('/faction/4');
    const [scenes, topics] = Array.from(faction.querySelectorAll('.dashboard-faction-columns > div'));
    expect(names(scenes)).toEqual(['Fresh']);
    expect(names(topics)).toEqual(['History', 'Rules']);
    expect(topics.querySelector('li.unread a')!.textContent!.trim()).toBe('History');
    expect(topics.querySelectorAll('.dashboard-badge').length).toBe(1);
    expect(faction.querySelector('.dashboard-empty')).toBeNull();
  });

  it('says when a faction has no new scenes or topics', () => {
    factionsResponse = () => of([{ id: 4, name: 'House', icon: null, arcs: [], new_episodes: [], topics: [] }]);
    create(alpha);

    const empty = Array.from(el().querySelectorAll('.dashboard-faction .dashboard-empty')).map(p => p.textContent!.trim());
    expect(empty).toEqual(['No new scenes.', 'No linked topics.']);
  });

  it('puts the faction logo left of the name and the arcs slider first under it, when there are any', () => {
    const arc = { id: 3, title: 'War', description: null, image_url: null, total_scenes: 2, open_scenes: 1, game_masters: [] };
    factionsResponse = () => of([
      { id: 4, name: 'House', icon: '/icons/house.png', arcs: [arc], new_episodes: [], topics: [] },
      { id: 5, name: 'Guild', icon: null, arcs: [], new_episodes: [], topics: [] },
    ]);
    create(alpha);

    const [house, guild] = Array.from(el().querySelectorAll('.dashboard-faction'));
    const header = house.querySelector('.dashboard-faction-header')!;
    expect(header.firstElementChild!.classList).toContain('dashboard-faction-logo');
    expect(header.querySelector('img')!.getAttribute('src')).toBe('/icons/house.png');
    expect(header.nextElementSibling!.tagName.toLowerCase()).toBe('app-dashboard-arc-slider');

    expect(guild.querySelector('.dashboard-faction-logo')).toBeNull();
    expect(guild.querySelector('app-dashboard-arc-slider')).toBeNull();
  });

  it('shows an error when the factions fail to load', () => {
    factionsResponse = () => throwError(() => new Error('500'));
    create(alpha);

    expect(el().querySelector(':scope > .dashboard-tab-content > .dashboard-error')).not.toBeNull();
  });

  it('shows no faction block for a mask', () => {
    create(masked);

    expect(requests.some(r => r.startsWith('user-dashboard/factions/'))).toBeFalse();
    expect(el().querySelector('.dashboard-faction')).toBeNull();
    expect(requests).toContain('user-dashboard/episodes/mask/9/active?page=1');
  });

  it('reloads the scenes when the tab changes', () => {
    create(alpha);
    requests = [];

    fixture.componentRef.setInput('tab', masked);
    fixture.detectChanges();

    expect(requests).toEqual(['user-dashboard/episodes/mask/9/active?page=1']);
  });
});
