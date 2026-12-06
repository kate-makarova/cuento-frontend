import { TestBed } from '@angular/core/testing';
import { HttpParams } from '@angular/common/http';
import { of } from 'rxjs';
import { ApiService } from './api.service';
import {
  ChronologyEventFormValues,
  ChronologyService,
  buildChronologyEventRequest,
  chronologyEventInputs,
  episodeFieldsFor,
  parseFreeFormatDate,
} from './chronology.service';
import { FieldTemplate } from '../models/FieldTemplate';

describe('chronologyEventInputs', () => {
  it('asks for everything for a manual event', () => {
    expect(chronologyEventInputs('manual', null)).toEqual({ title: true, characters: true, date: true, description: true });
  });

  it('asks for nothing until a scene is picked', () => {
    expect(chronologyEventInputs('episode', null)).toEqual({ title: false, characters: false, date: false, description: false });
  });

  it('asks only for what the scene does not provide', () => {
    expect(chronologyEventInputs('episode', { date: false, description: true }))
      .toEqual({ title: false, characters: false, date: true, description: false });
    expect(chronologyEventInputs('episode', { date: true, description: false }))
      .toEqual({ title: false, characters: false, date: false, description: true });
    expect(chronologyEventInputs('episode', { date: true, description: true }))
      .toEqual({ title: false, characters: false, date: false, description: false });
  });
});

describe('parseFreeFormatDate', () => {
  it('parses the serialized date input', () => {
    expect(parseFreeFormatDate('{"format_string":"{year}","placeholders":{"year":1200}}'))
      .toEqual({ format_string: '{year}', placeholders: { year: 1200 } });
  });

  it('treats empty, broken and non-object values as no date', () => {
    expect(parseFreeFormatDate('')).toBeNull();
    expect(parseFreeFormatDate('{broken')).toBeNull();
    expect(parseFreeFormatDate('42')).toBeNull();
  });
});

describe('buildChronologyEventRequest', () => {
  const form: ChronologyEventFormValues = {
    mode: 'manual',
    episodeId: 9,
    title: '  Battle  ',
    date: '{"format_string":"{year}","placeholders":{"year":1200}}',
    description: ' It happened ',
    characterIds: [1, 2],
  };

  it('sends every value of a manual event, trimmed, and no scene', () => {
    expect(buildChronologyEventRequest(form, chronologyEventInputs('manual', null))).toEqual({
      episode_id: null,
      title: 'Battle',
      date: { format_string: '{year}', placeholders: { year: 1200 } },
      description: 'It happened',
      character_ids: [1, 2],
    });
  });

  it('sends only the scene and the inputs shown for a linked event', () => {
    const linked = { ...form, mode: 'episode' as const };
    expect(buildChronologyEventRequest(linked, chronologyEventInputs('episode', { date: false, description: true }))).toEqual({
      episode_id: 9,
      title: '',
      date: { format_string: '{year}', placeholders: { year: 1200 } },
      description: '',
      character_ids: [],
    });
  });
});

describe('episodeFieldsFor', () => {
  const fields = [
    { machine_field_name: 'when', field_type: 'free_format_date' },
    { machine_field_name: 'summary', field_type: 'text' },
    { machine_field_name: 'tagline', field_type: 'string' },
    { machine_field_name: 'count', field_type: 'int' },
  ] as FieldTemplate[];

  it('offers free-format date fields for the date', () => {
    expect(episodeFieldsFor('date', fields).map(f => f.machine_field_name)).toEqual(['when']);
  });

  it('offers text and string fields for the description', () => {
    expect(episodeFieldsFor('description', fields).map(f => f.machine_field_name)).toEqual(['summary', 'tagline']);
  });
});

describe('ChronologyService', () => {
  let calls: { endpoint: string; params?: HttpParams }[];

  beforeEach(() => {
    calls = [];
    TestBed.configureTestingModule({
      providers: [{
        provide: ApiService,
        useValue: {
          get: (endpoint: string, params?: HttpParams) => {
            calls.push({ endpoint, params });
            return of({ fields: undefined });
          },
        },
      }],
    });
  });

  it('lists all chronologies, or one faction\'s', () => {
    const service = TestBed.inject(ChronologyService);
    service.list(2, null).subscribe();
    service.list(1, 7).subscribe();

    expect(calls[0].params!.get('page')).toBe('2');
    expect(calls[0].params!.has('faction_id')).toBeFalse();
    expect(calls[1].params!.get('faction_id')).toBe('7');
  });

  it('returns no scene fields when the template has none', () => {
    let result: FieldTemplate[] | undefined;
    TestBed.inject(ChronologyService).episodeFields().subscribe(fields => result = fields);
    expect(result).toEqual([]);
  });
});
