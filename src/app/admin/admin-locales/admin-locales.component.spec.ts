import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { AdminLocalesComponent } from './admin-locales.component';
import { ApiService } from '../../services/api.service';
import { Locale } from '../../models/Locale';

const LOCALES: Locale[] = [
  { id: 1, human_name: 'English', code: 'en-CA', front_end_file_name: 'en.ts', back_end_file_name: 'en.json', is_installed: true },
  { id: 2, human_name: 'Russian', code: 'ru-RU', front_end_file_name: 'ru.ts', back_end_file_name: 'ru.json', is_installed: true },
  { id: 3, human_name: 'Deutsch', code: 'de-DE', front_end_file_name: 'de.ts', back_end_file_name: 'de.json', is_installed: false },
];

describe('AdminLocalesComponent', () => {
  let fixture: ComponentFixture<AdminLocalesComponent>;
  let posts: string[];
  let failPosts: boolean;

  function setup() {
    posts = [];
    failPosts = false;
    const api: Partial<ApiService> = {
      get: (<T>(): Observable<T> => of(structuredClone(LOCALES) as T)) as ApiService['get'],
      post: (<T>(endpoint: string): Observable<T> => {
        posts.push(endpoint);
        return failPosts ? throwError(() => new Error('500')) : of({} as T);
      }) as ApiService['post'],
    };
    TestBed.configureTestingModule({
      imports: [AdminLocalesComponent],
      providers: [{ provide: ApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(AdminLocalesComponent);
    fixture.detectChanges();
  }

  function row(code: string): HTMLElement {
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')) as HTMLElement[];
    const match = rows.find(r => r.textContent?.includes(`(${code})`));
    if (!match) throw new Error(`no row for ${code}`);
    return match;
  }

  function buttons(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('button')).map(b => b.textContent?.trim() ?? '');
  }

  function click(el: HTMLElement, label: string) {
    const button = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.trim() === label);
    if (!button) throw new Error(`no ${label} button in ${el.textContent}`);
    button.click();
    fixture.detectChanges();
  }

  function modal(): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector('.modal-content');
  }

  beforeEach(() => setup());

  it('shows the actions each locale allows', () => {
    expect(buttons(row('en-CA'))).not.toContain('Uninstall');
    expect(buttons(row('en-CA'))).not.toContain('Reupload files');
    expect(row('en-CA').textContent).toContain('Default');

    expect(buttons(row('ru-RU'))).toEqual(jasmine.arrayContaining(['Uninstall', 'Reupload files']));
    expect(buttons(row('ru-RU'))).not.toContain('Delete');

    expect(buttons(row('de-DE'))).toEqual(jasmine.arrayContaining(['Install', 'Delete', 'Reupload files']));
  });

  it('installs without a rebuild and marks the locale installed', () => {
    click(row('de-DE'), 'Install');
    expect(modal()?.textContent).toContain('It takes effect on the next page load.');
    expect(modal()?.textContent).not.toContain('rebuilt');

    click(modal()!, 'Install');

    expect(posts).toEqual(['admin/locale/3/install']);
    expect(row('de-DE').textContent).toContain('Installed');
    expect(buttons(row('de-DE'))).toContain('Uninstall');
  });

  it('uninstalls and marks the locale not installed', () => {
    click(row('ru-RU'), 'Uninstall');
    expect(modal()?.textContent).toContain('Those who use it will see the site in English.');

    click(modal()!, 'Uninstall');

    expect(posts).toEqual(['admin/locale/2/uninstall']);
    expect(row('ru-RU').textContent).toContain('Not installed');
  });

  it('deletes and removes the row', () => {
    click(row('de-DE'), 'Delete');
    click(modal()!, 'Delete');

    expect(posts).toEqual(['admin/locale/3/delete']);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('(de-DE)');
  });

  it('keeps the locale unchanged and reports a failed action', () => {
    failPosts = true;
    click(row('de-DE'), 'Install');
    click(modal()!, 'Install');

    expect(modal()?.textContent).toContain('Failed');
    expect(row('de-DE').textContent).toContain('Not installed');
  });

  it('cancelling sends nothing', () => {
    click(row('ru-RU'), 'Uninstall');
    click(modal()!, 'Cancel');

    expect(modal()).toBeNull();
    expect(posts).toEqual([]);
  });
});
