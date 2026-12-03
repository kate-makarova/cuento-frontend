import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable, of } from 'rxjs';
import { AdminComponentTemplateComponent } from './admin-component-template.component';
import { ApiService } from '../../services/api.service';

const CATEGORY = 'src/app/components/category';
const SAVE = 'admin/frontend-templates/component/save';

interface Setup {
  query: Record<string, string>;
  data: Record<string, boolean>;
  saveResponse?: { id: number };
  isActive?: boolean;
}

describe('AdminComponentTemplateComponent', () => {
  let fixture: ComponentFixture<AdminComponentTemplateComponent>;
  let http: HttpTestingController;
  let posts: { endpoint: string; body: unknown }[];

  function setup({ query, data, saveResponse = { id: 1 }, isActive = false }: Setup) {
    posts = [];
    const api: Partial<ApiService> = {
      get: (<T>(): Observable<T> =>
        of({ name: 'Live version', template_text: '<h2>{{ category.name }}</h2>', is_active: isActive } as T)) as ApiService['get'],
      post: (<T>(endpoint: string, body: unknown): Observable<T> => {
        posts.push({ endpoint, body });
        return of((endpoint === SAVE ? saveResponse : {}) as T);
      }) as ApiService['post'],
    };
    TestBed.configureTestingModule({
      imports: [AdminComponentTemplateComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query), data } } },
      ],
    });
    fixture = TestBed.createComponent(AdminComponentTemplateComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return el().textContent ?? '';
  }

  function buttons(): string[] {
    return Array.from(el().querySelectorAll('button')).map(b => b.textContent?.trim() ?? '');
  }

  async function save(content: string) {
    fixture.componentInstance.updateContent(content);
    await fixture.componentInstance.save();
    fixture.detectChanges();
  }

  async function publish(content: string) {
    fixture.componentInstance.updateContent(content);
    await fixture.componentInstance.publish();
    fixture.detectChanges();
  }

  it('loads the default template from the build when creating a version', () => {
    setup({ query: { name: CATEGORY }, data: { create: true } });

    http.expectOne('/template-defaults/category/category.component.html').flush('<div>default category</div>');
    expect(fixture.componentInstance.content()).toBe('<div>default category</div>');
  });

  it('shows the compile error and does not save a broken template', async () => {
    setup({ query: { name: CATEGORY }, data: { create: true } });
    http.expectOne('/template-defaults/category/category.component.html').flush('');

    await save('<h2>{{ category.name + }}</h2>');

    expect(text()).toContain('This template has an error and was not saved');
    expect(posts).toEqual([]);
  });

  it('saves a valid template and keeps editing the stored version', async () => {
    setup({ query: { name: CATEGORY }, data: { create: true }, saveResponse: { id: 9 } });
    http.expectOne('/template-defaults/category/category.component.html').flush('');

    await save('<h2>{{ category.name }}</h2>');
    await save('<h3>{{ category.name }}</h3>');

    expect(text()).not.toContain('was not saved');
    expect(posts.length).toBe(2);
    expect((posts[1].body as { id?: number }).id).withContext('second save updates the new version').toBe(9);
  });

  it('tells the admin when saving the live version created a new one', async () => {
    setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true }, saveResponse: { id: 4 }, isActive: true });

    await save('<h2>{{ category.name }}!</h2>');

    expect(text()).toContain('Saved as a new version');
    expect(text()).withContext('the new version is not live').toContain('Not published');
    expect(buttons()).toContain('Save and publish');
  });

  it('does not show the new-version notice when a draft is updated in place', async () => {
    setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true }, saveResponse: { id: 3 } });

    await save('<h2>{{ category.name }}!</h2>');

    expect(text()).not.toContain('Saved as a new version');
  });

  describe('publishing', () => {
    it('shows a published version as published, with no publish button', () => {
      setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true }, isActive: true });

      expect(text()).toContain('Published');
      expect(text()).not.toContain('Not published');
      expect(buttons()).not.toContain('Save and publish');
    });

    it('saves the editor content, then publishes that version', async () => {
      setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true }, saveResponse: { id: 3 } });
      expect(text()).toContain('Not published');

      await publish('<h2>{{ category.name }}!</h2>');

      expect(posts.map(p => p.endpoint)).toEqual([SAVE, 'admin/frontend-templates/component/3/publish']);
      expect((posts[0].body as { content: string }).content).toBe('<h2>{{ category.name }}!</h2>');
      expect(text()).not.toContain('Not published');
      expect(buttons()).not.toContain('Save and publish');
    });

    it('publishes a new version once it is first saved', async () => {
      setup({ query: { name: CATEGORY }, data: { create: true }, saveResponse: { id: 12 } });
      http.expectOne('/template-defaults/category/category.component.html').flush('');
      expect(text()).withContext('no status before the version exists').not.toContain('published');

      await publish('<h2>{{ category.name }}</h2>');

      expect(posts.map(p => p.endpoint)).toEqual([SAVE, 'admin/frontend-templates/component/12/publish']);
      expect(text()).toContain('Published');
    });

    it('does not publish a template that does not compile', async () => {
      setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true } });

      await publish('<h2>{{ category.name + }}</h2>');

      expect(posts).toEqual([]);
      expect(text()).toContain('This template has an error and was not saved');
      expect(text()).toContain('Not published');
    });

    it('shows no status or buttons for the read-only default', () => {
      setup({ query: { name: CATEGORY }, data: { readonly: true } });
      http.expectOne('/template-defaults/category/category.component.html').flush('');

      expect(text()).not.toContain('published');
      expect(text()).not.toContain('Published');
      expect(buttons()).toEqual([]);
    });
  });

  it('links the breadcrumbs to the component\'s versions page', () => {
    setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true } });

    const link = Array.from(el().querySelectorAll<HTMLAnchorElement>('#pun-crumbs1 a'))
      .find(a => a.textContent?.includes('versions'));
    expect(link?.getAttribute('href')).toBe(`/admin/frontend-templates/versions?name=${encodeURIComponent(CATEGORY)}`);
  });
});
