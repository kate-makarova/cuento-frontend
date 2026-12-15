import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { AdminComponentTemplateDesignsComponent, ComponentTemplateDesign } from './admin-component-template-designs.component';
import { ApiService } from '../../services/api.service';

const HEADER = 'src/app/components/header';

function design(id: number, overrides: Partial<ComponentTemplateDesign> = {}): ComponentTemplateDesign {
  return { id, name: `Design ${id}`, version_count: 1, last_saved: '15 Dec 2026, 10:00', published_version: 0, ...overrides };
}

interface Page {
  designs: ComponentTemplateDesign[];
  has_more: boolean;
  has_published: boolean;
}

describe('AdminComponentTemplateDesignsComponent', () => {
  let fixture: ComponentFixture<AdminComponentTemplateDesignsComponent>;
  let gets: string[];
  let posts: string[];

  function setup(pages: Page[] | 'error') {
    gets = [];
    posts = [];
    const api: Partial<ApiService> = {
      get: (<T>(endpoint: string): Observable<T> => {
        gets.push(endpoint);
        if (pages === 'error') return throwError(() => new Error('down'));
        return of(pages[gets.length - 1] as T);
      }) as ApiService['get'],
      post: (<T>(endpoint: string): Observable<T> => {
        posts.push(endpoint);
        return of({} as T);
      }) as ApiService['post'],
    };
    TestBed.configureTestingModule({
      imports: [AdminComponentTemplateDesignsComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ name: HEADER }) } } },
      ],
    });
    fixture = TestBed.createComponent(AdminComponentTemplateDesignsComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const rows = () => Array.from(el().querySelectorAll('tbody tr'));
  const buttons = () => Array.from(el().querySelectorAll('button')).map(b => b.textContent?.trim());

  it('lists the templates with their version count, last save and published version', () => {
    setup([{
      designs: [design(1, { name: 'Winter', version_count: 3, published_version: 2 }), design(2, { name: 'Summer' })],
      has_more: false, has_published: true,
    }]);

    expect(gets).toEqual([`admin/frontend-templates/designs/${HEADER}?page=1`]);
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Winter');
    expect(rows()[0].textContent).toContain('3');
    expect(rows()[0].textContent).toContain('15 Dec 2026, 10:00');
    expect(rows()[0].textContent).toContain('Published: v2');
    expect(rows()[1].textContent).toContain('Not published');
    expect(rows()[0].querySelector('a')?.getAttribute('href')).toBe('/admin/frontend-templates/design?id=1');
  });

  it('links New template to the editor for this component', () => {
    setup([{ designs: [], has_more: false, has_published: false }]);

    const link = Array.from(el().querySelectorAll('a')).find(a => a.textContent?.includes('New template'));
    expect(link?.getAttribute('href')).toBe(`/admin/frontend-templates/component-create?name=${encodeURIComponent(HEADER)}`);
  });

  it('shows the empty state', () => {
    setup([{ designs: [], has_more: false, has_published: false }]);

    expect(text()).toContain('No custom templates for this component yet.');
  });

  it('shows an error when loading fails', () => {
    setup('error');

    expect(text()).toContain('Failed to load templates.');
  });

  it('loads more templates on request', () => {
    setup([
      { designs: [design(1)], has_more: true, has_published: false },
      { designs: [design(2)], has_more: false, has_published: false },
    ]);

    (el().querySelector('.load-more') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(gets[1]).toBe(`admin/frontend-templates/designs/${HEADER}?page=2`);
    expect(rows().length).toBe(2);
    expect(el().querySelector('.load-more')).toBeNull();
  });

  describe('unpublishing', () => {
    it('offers Unpublish only when a template of the component is live', () => {
      setup([{ designs: [design(1)], has_more: false, has_published: false }]);

      expect(buttons()).not.toContain('Unpublish');
    });

    it('unpublishes after confirmation and clears the published badges', () => {
      setup([{ designs: [design(1, { published_version: 2 })], has_more: false, has_published: true }]);

      fixture.componentInstance.confirmUnpublish();
      fixture.detectChanges();
      expect(text()).toContain(`Unpublish ${HEADER}?`);

      fixture.componentInstance.unpublish();
      fixture.detectChanges();

      expect(posts).toEqual([`admin/frontend-templates/component/unpublish/${HEADER}`]);
      expect(rows()[0].textContent).toContain('Not published');
      expect(fixture.componentInstance.hasPublished()).toBeFalse();
    });
  });
});
