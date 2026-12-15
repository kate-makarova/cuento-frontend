import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable, of } from 'rxjs';
import { AdminComponentTemplateComponent } from './admin-component-template.component';
import { ApiService } from '../../services/api.service';

const CATEGORY = 'src/app/components/category';
const SAVE = 'admin/frontend-templates/component/save';
const CREATE = 'admin/frontend-templates/design/create';
const LIVE_TEXT = '<h2>{{ category.name }}</h2>';

interface Setup {
  query: Record<string, string>;
  data: Record<string, boolean>;
  saveResponse?: { id: number; version_number: number; created: boolean };
  createResponse?: { design_id: number; id: number; version_number: number };
  isActive?: boolean;
}

describe('AdminComponentTemplateComponent', () => {
  let fixture: ComponentFixture<AdminComponentTemplateComponent>;
  let http: HttpTestingController;
  let posts: { endpoint: string; body: Record<string, unknown> }[];

  function setup({
    query, data, isActive = false,
    saveResponse = { id: 4, version_number: 4, created: true },
    createResponse = { design_id: 7, id: 20, version_number: 1 },
  }: Setup) {
    posts = [];
    const api: Partial<ApiService> = {
      get: (<T>(): Observable<T> => of({
        id: 3, version_number: 3, is_active: isActive, template_text: LIVE_TEXT,
        design_id: 7, design_name: 'Winter', component_name: CATEGORY,
      } as T)) as ApiService['get'],
      post: (<T>(endpoint: string, body: Record<string, unknown>): Observable<T> => {
        posts.push({ endpoint, body });
        const response = endpoint === SAVE ? saveResponse : endpoint === CREATE ? createResponse : {};
        return of(response as T);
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

  function setupCreate(defaultText = '') {
    setup({ query: { name: CATEGORY }, data: { create: true } });
    http.expectOne('/template-defaults/category/category.component.html').flush(defaultText);
    fixture.detectChanges();
  }

  function setupEdit(options: Partial<Setup> = {}) {
    setup({ query: { id: '3' }, data: { edit: true }, ...options });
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

  function type(id: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  async function save(content?: string) {
    if (content !== undefined) fixture.componentInstance.updateContent(content);
    await fixture.componentInstance.save();
    fixture.detectChanges();
  }

  async function publish(content?: string) {
    if (content !== undefined) fixture.componentInstance.updateContent(content);
    await fixture.componentInstance.publish();
    fixture.detectChanges();
  }

  describe('a new template', () => {
    it('starts from the default template and asks for a name and a note', () => {
      setupCreate('<div>default category</div>');

      expect(fixture.componentInstance.content()).toBe('<div>default category</div>');
      expect(el().querySelector('#template-name')).not.toBeNull();
      expect(el().querySelector('#version-note')).not.toBeNull();
      expect(text()).toContain('new template');
    });

    it('does not save without a template name', async () => {
      setupCreate();

      await save(LIVE_TEXT);

      expect(text()).toContain('Enter a template name.');
      expect(posts).toEqual([]);
    });

    it('creates the template on the first save, then adds versions to it', async () => {
      setupCreate();
      type('template-name', '  Winter  ');
      type('version-note', 'first try');

      await save(LIVE_TEXT);

      expect(posts[0]).toEqual({ endpoint: CREATE, body: { component_name: CATEGORY, name: 'Winter', note: 'first try', content: LIVE_TEXT } });
      expect(text()).toContain('Saved as v1');
      expect(el().querySelector('#template-name')).withContext('the name is set once the template exists').toBeNull();
      expect((el().querySelector('#version-note') as HTMLInputElement).value).withContext('the note belongs to the saved version').toBe('');

      await save('<h3>{{ category.name }}</h3>');

      expect(posts[1].endpoint).toBe(SAVE);
      expect(posts[1].body).toEqual({ design_id: 7, note: '', content: '<h3>{{ category.name }}</h3>' });
    });

    it('shows the compile error and does not save a broken template', async () => {
      setupCreate();
      type('template-name', 'Winter');

      await save('<h2>{{ category.name + }}</h2>');

      expect(text()).toContain('This template has an error and was not saved');
      expect(posts).toEqual([]);
    });
  });

  describe('a saved version', () => {
    it('shows the template name, the version number and no name field', () => {
      setupEdit();

      expect(el().querySelector('h2')?.textContent).toContain('Winter');
      expect(el().querySelector('.badge-version')?.textContent).toBe('v3');
      expect(el().querySelector('#template-name')).toBeNull();
    });

    it('adds the next version when saved with changes', async () => {
      setupEdit({ isActive: true });
      type('version-note', 'menu fix');

      await save('<h2>{{ category.name }}!</h2>');

      expect(posts).toEqual([{ endpoint: SAVE, body: { design_id: 7, note: 'menu fix', content: '<h2>{{ category.name }}!</h2>' } }]);
      expect(text()).toContain('Saved as v4');
      expect(el().querySelector('.badge-version')?.textContent).toBe('v4');
      expect(text()).withContext('the new version is not live').toContain('Not published');
      expect(buttons()).toContain('Save and publish');
    });

    it('sends nothing when nothing changed', async () => {
      setupEdit();

      await save();

      expect(posts).toEqual([]);
      expect(text()).not.toContain('Saved as');
    });

    it('shows no notice when the server added no version', async () => {
      setupEdit({ saveResponse: { id: 3, version_number: 3, created: false } });

      await save('<h2>{{ category.name }}!</h2>');

      expect(text()).not.toContain('Saved as');
    });
  });

  describe('publishing', () => {
    it('shows a published version as published, with no publish button', () => {
      setupEdit({ isActive: true });

      expect(text()).toContain('Published');
      expect(text()).not.toContain('Not published');
      expect(buttons()).not.toContain('Save and publish');
    });

    it('saves the changes as a new version, then publishes that version', async () => {
      setupEdit();

      await publish('<h2>{{ category.name }}!</h2>');

      expect(posts.map(p => p.endpoint)).toEqual([SAVE, 'admin/frontend-templates/component/4/publish']);
      expect(text()).not.toContain('Not published');
      expect(buttons()).not.toContain('Save and publish');
    });

    it('publishes the opened version as it is when nothing changed', async () => {
      setupEdit();

      await publish();

      expect(posts.map(p => p.endpoint)).toEqual(['admin/frontend-templates/component/3/publish']);
    });

    it('creates and publishes a new template', async () => {
      setupCreate();
      type('template-name', 'Winter');

      await publish(LIVE_TEXT);

      expect(posts.map(p => p.endpoint)).toEqual([CREATE, 'admin/frontend-templates/component/20/publish']);
      expect(text()).toContain('Published');
    });

    it('does not publish a template that does not compile', async () => {
      setupEdit();

      await publish('<h2>{{ category.name + }}</h2>');

      expect(posts).toEqual([]);
      expect(text()).toContain('This template has an error and was not saved');
      expect(text()).toContain('Not published');
    });
  });

  describe('leaving', () => {
    it('leaves without asking when nothing changed', async () => {
      setupEdit();

      expect(await fixture.componentInstance.confirmLeave()).toBeTrue();
      expect(el().querySelector('app-unsaved-changes-modal')).toBeNull();
    });

    it('asks before discarding edited content, and leaves on discard', async () => {
      setupEdit();
      fixture.componentInstance.updateContent('<h2>changed</h2>');

      const leaving = fixture.componentInstance.confirmLeave();
      fixture.detectChanges();
      expect(el().querySelector('app-unsaved-changes-modal')).not.toBeNull();

      fixture.componentInstance.leave.discard();
      expect(await leaving).toBeTrue();
    });

    it('keeps editing when the admin chooses to', async () => {
      setupEdit();
      type('version-note', 'half-written');

      const leaving = fixture.componentInstance.confirmLeave();
      fixture.componentInstance.leave.keepEditing();

      expect(await leaving).toBeFalse();
    });

    it('counts a typed template name as a change', async () => {
      setupCreate();
      type('template-name', 'Winter');

      expect(fixture.componentInstance.hasUnsavedChanges()).toBeTrue();
    });

    it('leaves without asking after a save', async () => {
      setupEdit();
      await save('<h2>{{ category.name }}!</h2>');

      expect(await fixture.componentInstance.confirmLeave()).toBeTrue();
    });
  });

  it('shows no fields, status or buttons for the read-only default', () => {
    setup({ query: { name: CATEGORY }, data: { readonly: true } });
    http.expectOne('/template-defaults/category/category.component.html').flush('');
    fixture.detectChanges();

    expect(text()).not.toContain('Published');
    expect(text()).not.toContain('Not published');
    expect(buttons()).toEqual([]);
    expect(el().querySelector('input')).toBeNull();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBeFalse();
  });

  it('links the breadcrumbs to the component\'s templates and to the template', () => {
    setupEdit();

    const hrefs = Array.from(el().querySelectorAll<HTMLAnchorElement>('#pun-crumbs1 a')).map(a => a.getAttribute('href'));
    expect(hrefs).toContain(`/admin/frontend-templates/designs?name=${encodeURIComponent(CATEGORY)}`);
    expect(hrefs).toContain('/admin/frontend-templates/design?id=7');
  });
});
