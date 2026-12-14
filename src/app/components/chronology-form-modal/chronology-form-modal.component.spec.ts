import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ChronologyFormModalComponent } from './chronology-form-modal.component';
import { ApiService } from '../../services/api.service';
import { Chronology } from '../../models/Chronology';

describe('ChronologyFormModalComponent', () => {
  let fixture: ComponentFixture<ChronologyFormModalComponent>;
  let posts: { endpoint: string; body: any }[];
  let failPost: boolean;

  beforeEach(() => {
    posts = [];
    failPost = false;
    const api = {
      get: (endpoint: string) => {
        switch (endpoint) {
          case 'calendars': return of([{ id: 1, name: 'Gregorian' }, { id: 2, name: 'Dragon Age' }]);
          case 'factions/get': return of([
            { id: 7, name: 'Realm', level: 0, free_format_date_id: null },
            { id: 8, name: 'House', level: 1, free_format_date_id: 2 },
          ]);
          case 'template/episode/get': return of({
            fields: [
              { machine_field_name: 'when', human_field_name: 'When', field_type: 'free_format_date' },
              { machine_field_name: 'summary', human_field_name: 'Summary', field_type: 'text' },
              { machine_field_name: 'rating', human_field_name: 'Rating', field_type: 'int' },
            ],
          });
          default: return of([]);
        }
      },
      post: (endpoint: string, body: any) => {
        posts.push({ endpoint, body });
        return failPost ? throwError(() => ({ error: { error: 'The calendar cannot be changed while the chronology has events.' } })) : of({ id: 12 });
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
  });

  async function create(inputs: { chronology?: Chronology; factionId?: number }) {
    fixture = TestBed.createComponent(ChronologyFormModalComponent);
    if (inputs.chronology) fixture.componentRef.setInput('chronology', inputs.chronology);
    if (inputs.factionId) fixture.componentRef.setInput('factionId', inputs.factionId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function optionLabels(selector: string): string[] {
    return Array.from(el().querySelectorAll(`${selector} option`)).map(o => o.textContent!.trim());
  }

  function setTitle(value: string) {
    const input = el().querySelector('#chronology-title') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('offers only fitting scene fields for the date and description', async () => {
    await create({});
    expect(optionLabels('#chronology-date-field')).toEqual(['None — enter by hand', 'When']);
    expect(optionLabels('#chronology-description-field')).toEqual(['None — enter by hand', 'Summary']);
    expect(optionLabels('#chronology-faction')).toEqual(['No faction', 'Realm', '— House']);
  });

  it('starts a faction\'s chronology in the faction\'s calendar and creates it', async () => {
    await create({ factionId: 8 });
    setTitle('House history');
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();

    expect(posts[0].endpoint).toBe('chronology/create');
    expect(posts[0].body).toEqual({
      title: 'House history', faction_id: 8, free_format_date_id: 2, episode_date_field: '', episode_description_field: '',
    });
  });

  it('cannot be saved without a title', async () => {
    await create({});
    expect((el().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('edits an existing chronology and shows the server\'s error', async () => {
    failPost = true;
    await create({
      chronology: {
        id: 5, title: 'Ages', faction_id: null, faction_name: null, free_format_date_id: 1,
        episode_date_field: 'when', episode_description_field: null, created_by: 2, can_edit: true, can_delete: true, can_manage_access: false,
      },
    });
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(posts[0].endpoint).toBe('chronology/update/5');
    expect(posts[0].body.episode_date_field).toBe('when');
    expect(el().querySelector('.chronology-error')!.textContent).toContain('calendar cannot be changed');
  });
});
