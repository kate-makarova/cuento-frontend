import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { ChronologyEventFormModalComponent } from './chronology-event-form-modal.component';
import { ApiService } from '../../services/api.service';
import { Chronology, ChronologyEvent, EpisodeEventValues } from '../../models/Chronology';

const chronology: Chronology = {
  id: 5, title: 'Ages', faction_id: null, faction_name: null, free_format_date_id: 1,
  episode_date_field: 'when', episode_description_field: 'summary', created_by: 2, can_edit: true,
};

const calendar = {
  id: 1, name: 'Years',
  free_format_date: { format_strings: ['$0'], placeholders: [{ type: 'number', name: 'year', position: 0, is_nullable: false }] },
};

describe('ChronologyEventFormModalComponent', () => {
  let fixture: ComponentFixture<ChronologyEventFormModalComponent>;
  let posts: { endpoint: string; body: any }[];
  let episodeValues: EpisodeEventValues;

  beforeEach(() => {
    posts = [];
    episodeValues = { date: true, description: true };
    const api = {
      get: (endpoint: string) => {
        if (endpoint === 'calendar/1') return of(calendar);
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

  function create(event: ChronologyEvent | null = null) {
    fixture = TestBed.createComponent(ChronologyEventFormModalComponent);
    fixture.componentRef.setInput('chronology', chronology);
    fixture.componentRef.setInput('event', event);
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
    create({
      id: 9, episode_id: 8, topic_id: 40, title: 'The Siege', date_text: '1200', description_html: '', characters: [],
      manual_date: null, manual_description: null, date_from_episode: true, description_from_episode: true,
    });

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
    create({
      id: 9, episode_id: null, topic_id: null, title: 'Battle', date_text: '1200', description_html: '', characters: [],
      manual_date: null, manual_description: 'It happened', date_from_episode: false, description_from_episode: false,
    });
    await fixture.whenStable(); // ngModel writes input values asynchronously
    expect((el().querySelector('#chronology-event-title') as HTMLInputElement).value).toBe('Battle');

    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();

    expect(posts[0].endpoint).toBe('chronology-event/update/9');
    expect(posts[0].body.description).toBe('It happened');
  });
});
