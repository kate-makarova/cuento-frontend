import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import {
  AdminComponentTemplateDesignVersionsComponent, ComponentTemplateVersion,
} from './admin-component-template-design-versions.component';
import { ApiService } from '../../services/api.service';

const HEADER = 'src/app/components/header';

function version(id: number, number: number, overrides: Partial<ComponentTemplateVersion> = {}): ComponentTemplateVersion {
  return { id, version_number: number, note: '', saved_at: '15 Dec 2026, 10:00', is_active: false, ...overrides };
}

interface Page {
  versions: ComponentTemplateVersion[];
  has_more: boolean;
}

describe('AdminComponentTemplateDesignVersionsComponent', () => {
  let fixture: ComponentFixture<AdminComponentTemplateDesignVersionsComponent>;
  let gets: string[];
  let posts: { endpoint: string; body: unknown }[];
  let renameFails: boolean;

  function setup(pages: Page[] | 'error') {
    gets = [];
    posts = [];
    renameFails = false;
    const api: Partial<ApiService> = {
      get: (<T>(endpoint: string): Observable<T> => {
        gets.push(endpoint);
        if (pages === 'error') return throwError(() => new Error('down'));
        return of({ id: 7, name: 'Winter', component_name: HEADER, ...pages[gets.length - 1] } as T);
      }) as ApiService['get'],
      post: (<T>(endpoint: string, body: { name?: string }): Observable<T> => {
        posts.push({ endpoint, body });
        if (endpoint.endsWith('/rename') && renameFails) return throwError(() => new Error('down'));
        return of((endpoint.endsWith('/rename') ? { name: body.name } : {}) as T);
      }) as ApiService['post'],
    };
    TestBed.configureTestingModule({
      imports: [AdminComponentTemplateDesignVersionsComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ id: '7' }) } } },
      ],
    });
    fixture = TestBed.createComponent(AdminComponentTemplateDesignVersionsComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const rows = () => Array.from(el().querySelectorAll('tbody tr'));
  const nameInput = () => el().querySelector<HTMLInputElement>('#template-name')!;

  function typeName(value: string) {
    nameInput().value = value;
    nameInput().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('lists the versions with number, save date, note and status', () => {
    setup([{ versions: [version(31, 2, { note: 'menu fix' }), version(30, 1, { is_active: true })], has_more: false }]);

    expect(gets).toEqual(['admin/frontend-templates/design/7/versions?page=1']);
    expect(el().querySelector('h2')?.textContent).toBe('Winter');
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('v2');
    expect(rows()[0].textContent).toContain('15 Dec 2026, 10:00');
    expect(rows()[0].textContent).toContain('menu fix');
    expect(rows()[0].textContent).toContain('Not published');
    expect(rows()[1].textContent).toContain('Published');
    expect(rows()[0].querySelector('a')?.getAttribute('href')).toBe('/admin/frontend-templates/component-edit?id=31');
  });

  it('offers Publish only for versions that are not live', () => {
    setup([{ versions: [version(31, 2), version(30, 1, { is_active: true })], has_more: false }]);

    expect(rows()[0].querySelector('.button--publish')).not.toBeNull();
    expect(rows()[1].querySelector('.button--publish')).toBeNull();
  });

  it('publishes a version after confirmation and marks it as the only live one', () => {
    setup([{ versions: [version(31, 2), version(30, 1, { is_active: true })], has_more: false }]);

    fixture.componentInstance.confirmPublish(fixture.componentInstance.versions()[0]);
    fixture.detectChanges();
    expect(text()).toContain('Publish v2 of «Winter»?');

    fixture.componentInstance.publish();
    fixture.detectChanges();

    expect(posts.map(p => p.endpoint)).toEqual(['admin/frontend-templates/component/31/publish']);
    expect(fixture.componentInstance.versions().map(v => v.is_active)).toEqual([true, false]);
  });

  it('shows an error when loading fails', () => {
    setup('error');

    expect(text()).toContain('Failed to load versions.');
  });

  it('loads more versions on request', () => {
    setup([{ versions: [version(31, 2)], has_more: true }, { versions: [version(30, 1)], has_more: false }]);

    (el().querySelector('.load-more') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(gets[1]).toBe('admin/frontend-templates/design/7/versions?page=2');
    expect(rows().length).toBe(2);
    expect(el().querySelector('.load-more')).toBeNull();
  });

  describe('renaming', () => {
    it('enables Rename only for a changed, non-blank name', () => {
      setup([{ versions: [version(30, 1)], has_more: false }]);

      expect(fixture.componentInstance.canRename()).toBeFalse();
      typeName('   ');
      expect(fixture.componentInstance.canRename()).toBeFalse();
      typeName('Spring');
      expect(fixture.componentInstance.canRename()).toBeTrue();
    });

    it('renames and takes the new name as saved', () => {
      setup([{ versions: [version(30, 1)], has_more: false }]);
      typeName('  Spring ');

      fixture.componentInstance.rename();
      fixture.detectChanges();

      expect(posts).toEqual([{ endpoint: 'admin/frontend-templates/design/7/rename', body: { name: 'Spring' } }]);
      expect(el().querySelector('h2')?.textContent).toBe('Spring');
      expect(fixture.componentInstance.hasUnsavedChanges()).toBeFalse();
    });

    it('keeps the old name when renaming fails', () => {
      setup([{ versions: [version(30, 1)], has_more: false }]);
      renameFails = true;
      typeName('Spring');

      fixture.componentInstance.rename();
      fixture.detectChanges();

      expect(el().querySelector('h2')?.textContent).toBe('Winter');
      expect(fixture.componentInstance.hasUnsavedChanges()).toBeTrue();
    });
  });

  describe('leaving', () => {
    it('leaves without asking when the name is unchanged', async () => {
      setup([{ versions: [version(30, 1)], has_more: false }]);

      expect(await fixture.componentInstance.confirmLeave()).toBeTrue();
    });

    it('asks before discarding an unsaved name', async () => {
      setup([{ versions: [version(30, 1)], has_more: false }]);
      typeName('Spring');

      const leaving = fixture.componentInstance.confirmLeave();
      fixture.detectChanges();
      expect(el().querySelector('app-unsaved-changes-modal')).not.toBeNull();

      fixture.componentInstance.leave.discard();
      expect(await leaving).toBeTrue();
    });
  });
});
