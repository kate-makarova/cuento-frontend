import { TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ChronologyTimelineComponent } from './chronology-timeline.component';
import { ApiService } from '../services/api.service';
import { Chronology, ChronologyEvent } from '../models/Chronology';
import { makeChronologyEvent } from '../services/chronology.testing';

describe('ChronologyTimelineComponent', () => {
  let chronology: Chronology;
  let eventPages: { events: ChronologyEvent[]; has_more: boolean }[];
  let eventRequests: HttpParams[];
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    chronology = {
      id: 5, title: 'Ages of the Realm', faction_id: 3, faction_name: 'House', free_format_date_id: 1,
      episode_date_field: null, episode_description_field: null, created_by: 2, can_edit: false, can_delete: false, can_manage_access: false,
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
        if (endpoint === 'chronology/5/event-groups') return of({ groups: [{ id: 7, title: 'War', level: 0, parent_event_group: null }] });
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
    eventPages.push({ events: [makeChronologyEvent(2), makeChronologyEvent(1)], has_more: false });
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
    eventPages.push({ events: [makeChronologyEvent(3)], has_more: true }, { events: [makeChronologyEvent(4)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    (el().querySelector('.chronology-load-more') as HTMLButtonElement).click();
    harness.detectChanges();

    expect(eventRequests[1].get('page')).toBe('2');
    expect(titles()).toEqual(['Event 3', 'Event 4']);
    expect(el().querySelector('.chronology-load-more')).toBeNull();
  });

  it('links a scene event to its topic and lists characters', async () => {
    eventPages.push({
      events: [makeChronologyEvent(1, { episode_id: 8, topic_id: 40, title: 'The Siege', characters: [{ id: 3, name: 'Hero', avatar: null }] })],
      has_more: false,
    });
    await harness.navigateByUrl('/chronology/5');

    const link = el().querySelector('.chronology-event-title a') as HTMLAnchorElement;
    expect(link.textContent).toContain('The Siege');
    expect(link.getAttribute('href')).toBe('/viewtopic/40');
    expect(el().querySelector('.chronology-event-characters')!.textContent).toContain('Hero');
  });

  function click(selector: string) {
    (el().querySelector(selector) as HTMLButtonElement).click();
    harness.detectChanges();
  }

  it('hides edit controls, and the edit mode switch, from viewers who cannot edit', async () => {
    eventPages.push({ events: [makeChronologyEvent(1)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    expect(el().querySelector('.chronology-edit-mode')).toBeNull();
    expect(el().querySelector('.chronology-add-event')).toBeNull();
    expect(el().querySelector('.chronology-event-actions')).toBeNull();
  });

  it('keeps edit controls hidden from editors until edit mode is on', async () => {
    chronology.can_edit = true;
    chronology.can_delete = true;
    eventPages.push({ events: [makeChronologyEvent(1)], has_more: false });
    await harness.navigateByUrl('/chronology/5');

    expect(el().querySelector('.chronology-edit-mode')!.textContent).toContain('Edit mode');
    expect(el().querySelector('.chronology-add-event')).toBeNull();
    expect(el().querySelector('.chronology-edit')).toBeNull();
    expect(el().querySelector('.chronology-delete')).toBeNull();
    expect(el().querySelector('.chronology-event-actions')).toBeNull();
    expect(el().querySelector('.chronology-order')).not.toBeNull();

    click('.chronology-edit-mode');
    expect(el().querySelector('.chronology-edit-mode')!.textContent).toContain('Done editing');
    expect(el().querySelector('.chronology-event-actions')).not.toBeNull();
    expect(el().querySelector('.chronology-delete')).not.toBeNull();

    click('.chronology-add-event');
    expect(el().querySelector('app-chronology-event-form-modal')).not.toBeNull();

    click('.chronology-edit-mode');
    expect(el().querySelector('.chronology-event-actions')).toBeNull();
  });

  it('hides "Delete chronology" from editors who may not delete it', async () => {
    chronology.can_edit = true;
    eventPages.push({ events: [], has_more: false });
    await harness.navigateByUrl('/chronology/5');
    click('.chronology-edit-mode');
    expect(el().querySelector('.chronology-edit')).not.toBeNull();
    expect(el().querySelector('.chronology-delete')).toBeNull();
  });

  it('hides the access panel from those who do not manage access', async () => {
    eventPages.push({ events: [], has_more: false });
    await harness.navigateByUrl('/chronology/5');
    expect(el().querySelector('app-entity-access')).toBeNull();
  });

  it('shows the access panel to those who manage access', async () => {
    chronology.can_manage_access = true;
    eventPages.push({ events: [], has_more: false });
    await harness.navigateByUrl('/chronology/5');
    expect(el().querySelector('app-entity-access')).not.toBeNull();
  });

  it('opens the event form inside a group from "Add nested event", and expands the group', async () => {
    chronology.can_edit = true;
    eventPages.push({ events: [makeChronologyEvent(7, { is_event_group: true, title: 'War' })], has_more: false });
    await harness.navigateByUrl('/chronology/5');
    click('.chronology-edit-mode');

    click('.chronology-add-nested');
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(el().querySelector('.chronology-group-content')).not.toBeNull();
    const parent = el().querySelector('#chronology-event-parent') as HTMLSelectElement;
    expect(parent.selectedOptions[0].textContent).toContain('War');
  });

  it('drops a deleted nested event from its group', async () => {
    chronology.can_edit = true;
    spyOn(window, 'confirm').and.returnValue(true);
    const war = makeChronologyEvent(7, { is_event_group: true, title: 'War', children: [makeChronologyEvent(8, { parent_event_group: 7, level: 1 })] });
    eventPages.push({ events: [war], has_more: false });
    await harness.navigateByUrl('/chronology/5');
    click('.chronology-edit-mode');
    click('.chronology-group-header');
    expect(titles()).toEqual(['Event 8']);

    click('.chronology-group-content .chronology-event-delete');

    expect(titles()).toEqual([]);
    expect(el().querySelector('.chronology-group-empty')).not.toBeNull();
  });

  it('says when there are no events', async () => {
    await harness.navigateByUrl('/chronology/5');
    expect(el().querySelector('.chronology-empty')).not.toBeNull();
  });
});
