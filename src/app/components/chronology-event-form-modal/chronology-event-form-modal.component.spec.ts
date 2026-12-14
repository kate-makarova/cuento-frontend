import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { ChronologyEventFormModalComponent } from './chronology-event-form-modal.component';
import { ApiService } from '../../services/api.service';
import { Chronology, ChronologyEvent, ChronologyEventGroup, EpisodeEventValues } from '../../models/Chronology';
import { makeChronologyEvent } from '../../services/chronology.testing';

const chronology: Chronology = {
  id: 5, title: 'Ages', faction_id: null, faction_name: null, free_format_date_id: 1,
  episode_date_field: 'when', episode_description_field: 'summary', created_by: 2, can_edit: true, can_delete: true, can_manage_access: false,
};

const calendar = {
  id: 1, name: 'Years',
  free_format_date: { format_strings: ['$0'], placeholders: [{ type: 'number', name: 'year', position: 0, is_nullable: false }] },
};

describe('ChronologyEventFormModalComponent', () => {
  let fixture: ComponentFixture<ChronologyEventFormModalComponent>;
  let posts: { endpoint: string; body: any }[];
  let episodeValues: EpisodeEventValues;
  let groups: ChronologyEventGroup[];

  beforeEach(() => {
    posts = [];
    episodeValues = { date: true, description: true };
    groups = [
      { id: 1, title: 'War', level: 0, parent_event_group: null },
      { id: 2, title: 'Siege', level: 1, parent_event_group: 1 },
    ];
    const api = {
      get: (endpoint: string) => {
        if (endpoint === 'calendar/1') return of(calendar);
        if (endpoint === 'chronology/5/event-groups') return of({ groups });
        if (endpoint.startsWith('chronology/5/episode-values/')) return of(episodeValues);
        if (endpoint.startsWith('episode-autocomplete/')) return of([{ id: 40, name: 'The Siege', episode_id: 8 }]);
        if (endpoint.startsWith('character-autocomplete/')) return of([{ id: 3, name: 'Hero', avatar: null }]);
        return of([]);
      },
      post: (endpoint: string, body: any) => {
        posts.push({ endpoint, body });
        return of({ id: 1 });
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
  });

  function create(event: ChronologyEvent | null = null, parentId: number | null = null) {
    fixture = TestBed.createComponent(ChronologyEventFormModalComponent);
    fixture.componentRef.setInput('chronology', chronology);
    fixture.componentRef.setInput('event', event);
    fixture.componentRef.setInput('parentId', parentId);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function shown() {
    return {
      title: !!el().querySelector('#chronology-event-title'),
      date: !!el().querySelector('app-free-format-date-field'),
      description: !!el().querySelector('#chronology-event-description'),
      characters: !!el().querySelector('#chronology-event-character'),
    };
  }

  function chooseEpisodeMode() {
    (el().querySelector('input[value="episode"]') as HTMLInputElement).dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function type(selector: string, value: string) {
    const input = el().querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('asks for every value of a manual event', () => {
    create();
    expect(shown()).toEqual({ title: true, date: true, description: true, characters: true });
  });

  it('asks for nothing but the scene until one is picked, and cannot be saved yet', () => {
    create();
    chooseEpisodeMode();

    expect(shown()).toEqual({ title: false, date: false, description: false, characters: false });
    expect(el().querySelector('#chronology-event-episode')).not.toBeNull();
    expect((el().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('picks a scene from the search and asks only for what it lacks', fakeAsync(() => {
    episodeValues = { date: false, description: true };
    create();
    chooseEpisodeMode();

    type('#chronology-event-episode', 'Sie');
    tick(300);
    fixture.detectChanges();
    (el().querySelector('.autocomplete-list li') as HTMLElement).click();
    fixture.detectChanges();

    expect(el().querySelector('.chronology-picked-name')!.textContent).toContain('The Siege');
    expect(shown()).toEqual({ title: false, date: true, description: false, characters: false });
  }));

  it('tells the user when the scene provides everything', () => {
    create(makeChronologyEvent(9, { episode_id: 8, topic_id: 40, title: 'The Siege', date_from_episode: true, description_from_episode: true }));

    expect(shown()).toEqual({ title: false, date: false, description: false, characters: false });
    expect(el().querySelector('.chronology-hint')!.textContent).toContain('come from the scene');
  });

  it('saves a manual event with its characters', fakeAsync(() => {
    create();
    type('#chronology-event-title', 'Battle');
    const description = el().querySelector('#chronology-event-description') as HTMLTextAreaElement;
    description.value = 'It happened';
    description.dispatchEvent(new Event('input'));
    type('#chronology-event-character', 'He');
    tick(300);
    fixture.detectChanges();
    (el().querySelector('.autocomplete-list li') as HTMLElement).click();
    fixture.detectChanges();

    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();

    expect(posts.length).toBe(1);
    expect(posts[0].endpoint).toBe('chronology/5/event/create');
    expect(posts[0].body).toEqual(jasmine.objectContaining({ episode_id: null, title: 'Battle', description: 'It happened', character_ids: [3] }));
    expect(el().querySelector('.chronology-chips')!.textContent).toContain('Hero');
  }));

  it('updates an existing event', async () => {
    create(makeChronologyEvent(9, { title: 'Battle', manual_description: 'It happened' }));
    await fixture.whenStable(); // ngModel writes input values asynchronously
    expect((el().querySelector('#chronology-event-title') as HTMLInputElement).value).toBe('Battle');

    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();

    expect(posts[0].endpoint).toBe('chronology-event/update/9');
    expect(posts[0].body.description).toBe('It happened');
  });

  function check(selector: string, checked: boolean) {
    const box = el().querySelector(selector) as HTMLInputElement;
    box.checked = checked;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function parentLabels(): string[] {
    return Array.from((el().querySelector('#chronology-event-parent') as HTMLSelectElement).options).map(o => o.textContent!.trim());
  }

  it('lets a linked event replace the scene\'s description with its own', () => {
    create(makeChronologyEvent(9, { episode_id: 8, topic_id: 40, title: 'The Siege', date_from_episode: true, description_from_episode: true }));
    expect(shown().description).toBeFalse();

    check('input[name="overrideDescription"]', true);
    expect(shown().description).toBeTrue();
    expect(el().textContent).not.toContain('come from the scene');

    const description = el().querySelector('#chronology-event-description') as HTMLTextAreaElement;
    description.value = 'Our version';
    description.dispatchEvent(new Event('input'));
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();

    expect(posts[0].body).toEqual(jasmine.objectContaining({ episode_id: 8, override_description: true, description: 'Our version' }));
  });

  it('offers no override for a manual event', () => {
    create();
    expect(el().querySelector('input[name="overrideDescription"]')).toBeNull();
  });

  it('opens a stored override with the description shown', async () => {
    create(makeChronologyEvent(9, { episode_id: 8, title: 'The Siege', override_description: true, manual_description: 'Ours', description_from_episode: false }));
    await fixture.whenStable();
    expect((el().querySelector('input[name="overrideDescription"]') as HTMLInputElement).checked).toBeTrue();
    expect(shown().description).toBeTrue();
  });

  it('makes a group: typed in by hand, with a start date and no scene option', () => {
    create();
    chooseEpisodeMode();
    check('input[name="isEventGroup"]', true);

    expect(el().querySelector('input[value="episode"]')).toBeNull();
    expect(shown()).toEqual({ title: true, date: true, description: true, characters: true });
    expect(el().textContent).toContain('Start date');
    expect(el().textContent).toContain('Optional for a group.');

    type('#chronology-event-title', 'War');
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();
    expect(posts[0].body).toEqual(jasmine.objectContaining({ is_event_group: true, episode_id: null, title: 'War' }));
  });

  it('puts a new nested event in the given group, and offers every group with room', async () => {
    create(null, 2);
    await fixture.whenStable();

    expect(parentLabels()).toEqual(['None (top level)', 'War', '— Siege']);
    expect((el().querySelector('#chronology-event-parent') as HTMLSelectElement).selectedOptions[0].textContent).toContain('Siege');

    type('#chronology-event-title', 'Breach');
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();
    expect(posts[0].body.parent_event_group).toBe(2);
  });

  it('moves an event to another group from the dropdown', async () => {
    create(makeChronologyEvent(9, { title: 'Battle', manual_description: 'x', parent_event_group: 2, level: 2 }));
    await fixture.whenStable();

    const select = el().querySelector('#chronology-event-parent') as HTMLSelectElement;
    select.value = select.options[0].value; // top level
    select.dispatchEvent(new Event('change'));
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();

    expect(posts[0].endpoint).toBe('chronology-event/update/9');
    expect(posts[0].body.parent_event_group).toBeNull();
  });

  it('does not offer a group itself, or its own groups, as its parent', async () => {
    create(makeChronologyEvent(1, { title: 'War', is_event_group: true }));
    await fixture.whenStable();
    expect(parentLabels()).toEqual(['None (top level)']);
  });

  it('keeps a group with events a group', async () => {
    create(makeChronologyEvent(1, { title: 'War', is_event_group: true, children: [makeChronologyEvent(3)] }));
    await fixture.whenStable();
    expect((el().querySelector('input[name="isEventGroup"]') as HTMLInputElement).disabled).toBeTrue();
    expect(el().textContent).toContain('stays a group');
  });
});
