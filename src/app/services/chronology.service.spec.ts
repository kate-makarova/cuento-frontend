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
  parentGroupOptions,
  parseFreeFormatDate,
  removeChronologyEvent,
} from './chronology.service';
import { makeChronologyEvent } from './chronology.testing';
import { FieldTemplate } from '../models/FieldTemplate';
import { ChronologyEvent, ChronologyEventGroup } from '../models/Chronology';

describe('chronologyEventInputs', () => {
  it('asks for everything for a manual event', () => {
    expect(chronologyEventInputs('manual', null, false)).toEqual({ title: true, characters: true, date: true, description: true });
  });

  it('asks for nothing until a scene is picked', () => {
    expect(chronologyEventInputs('episode', null, false)).toEqual({ title: false, characters: false, date: false, description: false });
  });

  it('asks only for what the scene does not provide', () => {
    expect(chronologyEventInputs('episode', { date: false, description: true }, false))
      .toEqual({ title: false, characters: false, date: true, description: false });
    expect(chronologyEventInputs('episode', { date: true, description: false }, false))
      .toEqual({ title: false, characters: false, date: false, description: true });
    expect(chronologyEventInputs('episode', { date: true, description: true }, false))
      .toEqual({ title: false, characters: false, date: false, description: false });
  });

  it('asks for the description when the event overrides the scene\'s', () => {
    expect(chronologyEventInputs('episode', { date: true, description: true }, true))
      .toEqual({ title: false, characters: false, date: false, description: true });
  });

  it('ignores the override until a scene is picked', () => {
    expect(chronologyEventInputs('episode', null, true).description).toBeFalse();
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
    overrideDescription: true,
    isEventGroup: false,
    parentEventGroup: 4,
  };

  it('sends every value of a manual event, trimmed, and no scene', () => {
    expect(buildChronologyEventRequest(form, chronologyEventInputs('manual', null, false))).toEqual({
      episode_id: null,
      title: 'Battle',
      date: { format_string: '{year}', placeholders: { year: 1200 } },
      description: 'It happened',
      character_ids: [1, 2],
      override_description: false,
      is_event_group: false,
      parent_event_group: 4,
    });
  });

  it('sends a group as a manual event with the group flag', () => {
    const group = { ...form, isEventGroup: true, parentEventGroup: null };
    expect(buildChronologyEventRequest(group, chronologyEventInputs('manual', null, false)))
      .toEqual(jasmine.objectContaining({ episode_id: null, is_event_group: true, parent_event_group: null }));
  });

  it('sends only the scene and the inputs shown for a linked event', () => {
    const linked = { ...form, mode: 'episode' as const };
    expect(buildChronologyEventRequest(linked, chronologyEventInputs('episode', { date: false, description: true }, false))).toEqual({
      episode_id: 9,
      title: '',
      date: { format_string: '{year}', placeholders: { year: 1200 } },
      description: '',
      character_ids: [],
      override_description: true,
      is_event_group: false,
      parent_event_group: 4,
    });
  });

  it('sends the overriding description of a linked event', () => {
    const linked = { ...form, mode: 'episode' as const };
    const request = buildChronologyEventRequest(linked, chronologyEventInputs('episode', { date: true, description: true }, true));
    expect(request.description).toBe('It happened');
    expect(request.override_description).toBeTrue();
  });
});

describe('parentGroupOptions', () => {
  // War (0) > Siege (1); Peace (0)
  const groups: ChronologyEventGroup[] = [
    { id: 1, title: 'War', level: 0, parent_event_group: null },
    { id: 2, title: 'Siege', level: 1, parent_event_group: 1 },
    { id: 3, title: 'Peace', level: 0, parent_event_group: null },
  ];
  const ids = (options: { id: number }[]) => options.map(o => o.id);

  it('offers every group with room to an event, labelled by depth', () => {
    expect(parentGroupOptions(groups, null, false)).toEqual([
      { id: 1, label: 'War' }, { id: 2, label: '— Siege' }, { id: 3, label: 'Peace' },
    ]);
  });

  it('offers a group only top-level groups, so its own events stay within three levels', () => {
    expect(ids(parentGroupOptions(groups, null, true))).toEqual([1, 3]);
  });

  it('leaves out the edited group and the groups inside it', () => {
    expect(ids(parentGroupOptions(groups, 1, true))).toEqual([3]);
    expect(ids(parentGroupOptions(groups, 2, true))).toEqual([1, 3]);
  });
});

describe('removeChronologyEvent', () => {
  const tree: ChronologyEvent[] = [
    makeChronologyEvent(1, { is_event_group: true, children: [makeChronologyEvent(2), makeChronologyEvent(3)] }),
    makeChronologyEvent(4),
  ];

  it('removes a top-level event', () => {
    expect(removeChronologyEvent(tree, 4).map(e => e.id)).toEqual([1]);
  });

  it('removes a nested event and keeps its siblings', () => {
    expect(removeChronologyEvent(tree, 2)[0].children.map(e => e.id)).toEqual([3]);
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
