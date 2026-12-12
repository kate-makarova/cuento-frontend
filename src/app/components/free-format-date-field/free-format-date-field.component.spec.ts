import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { FreeFormatDateFieldComponent } from './free-format-date-field.component';
import { ApiService } from '../../services/api.service';

const calendar = {
  id: 1, name: 'Years',
  free_format_date: {
    format_strings: ['$1 $0'],
    placeholders: [
      { type: 'number', name: 'year', position: 0, is_nullable: false },
      { type: 'list', name: 'month', position: 1, is_nullable: false, value_list: ['May', 'June'] },
    ],
  },
};

// Only the fixed-calendar mode (templateId) is covered here; the faction-based mode predates these tests.
describe('FreeFormatDateFieldComponent with a fixed calendar', () => {
  let fixture: ComponentFixture<FreeFormatDateFieldComponent>;
  let gets: string[];

  beforeEach(() => {
    gets = [];
    const api = {
      get: (endpoint: string) => {
        gets.push(endpoint);
        return of(calendar);
      },
      post: (endpoint: string) => {
        gets.push(endpoint);
        return of([]);
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    fixture = TestBed.createComponent(FreeFormatDateFieldComponent);
  });

  function setInputs(inputs: Record<string, unknown>) {
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  it('loads only the given calendar and offers no other calendars', () => {
    setInputs({ templateId: 1, characterIds: [3] });

    expect(gets).toEqual(['calendar/1']);
    expect(fixture.nativeElement.querySelector('.ffd-btn-custom')).toBeNull();
    expect(fixture.nativeElement.querySelector('.ffd-hint')).toBeNull();
    expect(fixture.nativeElement.querySelector('.ffd-input-number')).not.toBeNull();
  });

  it('fills in a stored value and serializes it with the calendar id', () => {
    setInputs({ templateId: 1, fieldValue: { format_string: '{month} {year}', placeholders: { year: 1200, month: 'June' } } });

    expect(JSON.parse(fixture.componentInstance.serializedValue)).toEqual({
      free_format_date_id: 1,
      format_string: '{month} {year}',
      placeholders: { year: 1200, month: 'June' },
    });
  });
});

@Component({
  standalone: true,
  imports: [FreeFormatDateFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-free-format-date-field [templateId]="1" [fieldValue]="value" />`,
})
class OnPushHostComponent {
  value = { format_string: '{month} {year}', placeholders: { year: 1200, month: 'June' } };
}

describe('FreeFormatDateFieldComponent inside an OnPush host', () => {
  it('shows the stored date once the calendar arrives after the first render', async () => {
    const response = new Subject<typeof calendar>();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: { get: () => response } }] });
    const fixture = TestBed.createComponent(OnPushHostComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.ffd-input-number')).toBeNull();

    response.next(calendar);
    await fixture.whenStable();

    const year = fixture.nativeElement.querySelector('.ffd-input-number') as HTMLInputElement;
    expect(year).not.toBeNull();
    expect(year.value).toBe('1200');
  });
});
