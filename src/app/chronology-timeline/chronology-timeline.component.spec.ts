import { TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ChronologyTimelineComponent } from './chronology-timeline.component';
import { ApiService } from '../services/api.service';
import { Chronology, ChronologyEvent } from '../models/Chronology';

function makeEvent(id: number, overrides: Partial<ChronologyEvent> = {}): ChronologyEvent {
  return {
    id,
    episode_id: null,
    topic_id: null,
    title: `Event ${id}`,
    date_text: `May ${id}, 1200`,
    description_html: `<p>About ${id}</p>`,
    characters: [],
    manual_date: null,
    manual_description: null,
    date_from_episode: false,
    description_from_episode: false,
    ...overrides,
  };
}

describe('ChronologyTimelineComponent', () => {
  let chronology: Chronology;
  let eventPages: { events: ChronologyEvent[]; has_more: boolean }[];
  let eventRequests: HttpParams[];
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    chronology = {
      id: 5, title: 'Ages of the Realm', faction_id: 3, faction_name: 'House', free_format_date_id: 1,
      episode_date_field: null, episode_description_field: null, created_by: 2, can_edit: false,
    };
    eventPages = [];
    eventRequests = [];
    const api = {
      get: (endpoint: string, params?: HttpParams) => {
        if (endpoint === 'chronology/5') return of(chronology);
        if (endpoint === 'chronology/5/events') {
          eventRequests.push(params!);
          return of(eventPages.shift() ?? { events: [], has_more: false });
        }
        if (endpoint === 'calendar/1') {
          return of({ id: 1, name: 'Years', free_format_date: { format_strings: ['$0'], placeholders: [{ type: 'number', name: 'year', position: 0, is_nullable: false }] } });
        }
        return of([]);
      },
      post: () => of({ id: 1 }),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'chronology/:id', component: ChronologyTimelineComponent }]),
        { provide: ApiService, useValue: api },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  function el(): HTMLElement {
    return harness.routeNativeElement!;
  }

  function titles(): string[] {
    return Array.from(el().querySelectorAll('.chronology-event-title')).map(h => h.textContent!.trim());
  }

  it('shows the timeline newest first by default', async () => {
    eventPages.push({ events: [makeEvent(2), makeEvent(1)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    expect(el().querySelector('h1')!.textContent).toContain('Ages of the Realm');
    expect(eventRequests[0].get('order')).toBe('desc');
    expect(titles()).toEqual(['Event 2', 'Event 1']);
    expect(el().querySelector('.chronology-order')!.textContent).toContain('Newest first');
    expect(el().querySelector('.chronology-event-date')!.textContent).toContain('May 2, 1200');
  });

  it('takes the order from the URL and swaps it with the toggle', async () => {
    await harness.navigateByUrl('/chronology/5?order=asc');
    expect(eventRequests[0].get('order')).toBe('asc');
    expect(el().querySelector('.chronology-order')!.textContent).toContain('Oldest first');

    (el().querySelector('.chronology-order') as HTMLButtonElement).click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/chronology/5');
    expect(eventRequests[eventRequests.length - 1].get('order')).toBe('desc');
  });

  it('appends the next page on "Load more"', async () => {
    eventPages.push({ events: [makeEvent(3)], has_more: true }, { events: [makeEvent(4)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    (el().querySelector('.chronology-load-more') as HTMLButtonElement).click();
    harness.detectChanges();

    expect(eventRequests[1].get('page')).toBe('2');
    expect(titles()).toEqual(['Event 3', 'Event 4']);
    expect(el().querySelector('.chronology-load-more')).toBeNull();
  });

  it('links a scene event to its topic and lists characters', async () => {
    eventPages.push({
      events: [makeEvent(1, { episode_id: 8, topic_id: 40, title: 'The Siege', characters: [{ id: 3, name: 'Hero', avatar: null }] })],
      has_more: false,
    });
    await harness.navigateByUrl('/chronology/5');

    const link = el().querySelector('.chronology-event-title a') as HTMLAnchorElement;
    expect(link.textContent).toContain('The Siege');
    expect(link.getAttribute('href')).toBe('/viewtopic/40');
    expect(el().querySelector('.chronology-event-characters')!.textContent).toContain('Hero');
  });

  it('hides edit controls from viewers who cannot edit', async () => {
    eventPages.push({ events: [makeEvent(1)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    expect(el().querySelector('.chronology-add-event')).toBeNull();
    expect(el().querySelector('.chronology-event-actions')).toBeNull();
  });

  it('shows edit controls and opens the event form for editors', async () => {
    chronology.can_edit = true;
    eventPages.push({ events: [makeEvent(1)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    expect(el().querySelector('.chronology-event-actions')).not.toBeNull();
    (el().querySelector('.chronology-add-event') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(el().querySelector('app-chronology-event-form-modal')).not.toBeNull();
  });

  it('says when there are no events', async () => {
    await harness.navigateByUrl('/chronology/5');
    expect(el().querySelector('.chronology-empty')).not.toBeNull();
  });
});
