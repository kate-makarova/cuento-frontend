import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { AdminSearchComponent, SonicCursorItem } from './admin-search.component';
import { ApiService } from '../../services/api.service';

const BEFORE: SonicCursorItem[] = [
  { bucket: 'game_posts', last_id: 40, date_ingested: null, date_ingested_localized: 'yesterday', current_max_id: 50 },
  { bucket: 'episodes', last_id: 7, date_ingested: null, date_ingested_localized: 'today', current_max_id: 7 },
];
const AFTER: SonicCursorItem[] = [
  { bucket: 'game_posts', last_id: 50, date_ingested: null, date_ingested_localized: 'just now', current_max_id: 50 },
  BEFORE[1],
];

describe('AdminSearchComponent', () => {
  let fixture: ComponentFixture<AdminSearchComponent>;
  let posts: string[];
  let gets: number;
  let postResult: () => Observable<unknown>;

  beforeEach(() => {
    posts = [];
    gets = 0;
    postResult = () => of({});
    const api: Partial<ApiService> = {
      get: (<T>(): Observable<T> => of(structuredClone(gets++ === 0 ? BEFORE : AFTER) as T)) as ApiService['get'],
      post: (<T>(endpoint: string): Observable<T> => {
        posts.push(endpoint);
        return postResult() as Observable<T>;
      }) as ApiService['post'],
    };
    TestBed.configureTestingModule({
      imports: [AdminSearchComponent],
      providers: [{ provide: ApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(AdminSearchComponent);
    fixture.detectChanges();
  });

  function row(bucket: string): HTMLElement {
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')) as HTMLElement[];
    const match = rows.find(r => r.querySelector('td')?.textContent?.trim() === bucket);
    if (!match) throw new Error(`no row for ${bucket}`);
    return match;
  }

  function button(el: HTMLElement, label: string): HTMLButtonElement | undefined {
    return Array.from(el.querySelectorAll('button')).find(b => b.textContent?.trim() === label);
  }

  function click(el: HTMLElement, label: string) {
    const b = button(el, label);
    if (!b) throw new Error(`no ${label} button`);
    b.click();
    fixture.detectChanges();
  }

  it('offers Rebuild on every bucket and Sync only when out of date', () => {
    expect(button(row('game_posts'), 'Rebuild')).toBeTruthy();
    expect(button(row('game_posts'), 'Sync')).toBeTruthy();
    expect(button(row('episodes'), 'Rebuild')).toBeTruthy();
    expect(button(row('episodes'), 'Sync')).toBeUndefined();
  });

  it('sends nothing when the rebuild is not confirmed', () => {
    spyOn(window, 'confirm').and.returnValue(false);
    click(row('game_posts'), 'Rebuild');
    expect(posts).toEqual([]);
  });

  it('rebuilds after confirmation and shows the reloaded cursor', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    click(row('game_posts'), 'Rebuild');

    expect(posts).toEqual(['admin/sonic/rebuild/game_posts']);
    expect(row('game_posts').textContent).toContain('just now');
    expect(button(row('game_posts'), 'Sync')).toBeUndefined();
  });

  it('disables the row while the rebuild runs and re-enables it after a failure', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    const pending = new Subject<unknown>();
    postResult = () => pending;
    click(row('game_posts'), 'Rebuild');

    expect(button(row('game_posts'), 'Rebuild')!.disabled).toBeTrue();
    expect(button(row('game_posts'), 'Sync')!.disabled).toBeTrue();
    expect(button(row('episodes'), 'Rebuild')!.disabled).toBeFalse();

    spyOn(console, 'error');
    pending.error(new Error('500'));
    fixture.detectChanges();

    expect(button(row('game_posts'), 'Rebuild')!.disabled).toBeFalse();
    expect(row('game_posts').textContent).toContain('yesterday');
  });

  it('marks a bucket in sync after Sync', () => {
    postResult = () => of({});
    click(row('game_posts'), 'Sync');
    expect(posts).toEqual(['admin/sonic/catchup/game_posts']);
    expect(button(row('game_posts'), 'Sync')).toBeUndefined();
  });

  it('keeps Sync available when it fails', () => {
    postResult = () => throwError(() => new Error('500'));
    spyOn(console, 'error');
    click(row('game_posts'), 'Sync');
    expect(button(row('game_posts'), 'Sync')!.disabled).toBeFalse();
  });
});
