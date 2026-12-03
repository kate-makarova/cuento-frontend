import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable, of } from 'rxjs';
import { AdminComponentTemplateComponent } from './admin-component-template.component';
import { ApiService } from '../../services/api.service';

const CATEGORY = 'src/app/components/category';

interface Setup {
  query: Record<string, string>;
  data: Record<string, boolean>;
  saveResponse?: { id: number };
}

describe('AdminComponentTemplateComponent', () => {
  let fixture: ComponentFixture<AdminComponentTemplateComponent>;
  let http: HttpTestingController;
  let savedBodies: unknown[];

  function setup({ query, data, saveResponse = { id: 1 } }: Setup) {
    savedBodies = [];
    const api: Partial<ApiService> = {
      get: (<T>(endpoint: string): Observable<T> =>
        of({ name: 'Live version', template_text: '<h2>{{ category.name }}</h2>' } as T)) as ApiService['get'],
      post: (<T>(_endpoint: string, body: unknown): Observable<T> => {
        savedBodies.push(body);
        return of(saveResponse as T);
      }) as ApiService['post'],
    };
    TestBed.configureTestingModule({
      imports: [AdminComponentTemplateComponent],
      providers: [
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

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  async function save(content: string) {
    fixture.componentInstance.updateContent(content);
    await fixture.componentInstance.save();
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
    expect(savedBodies).toEqual([]);
  });

  it('saves a valid template and keeps editing the stored version', async () => {
    setup({ query: { name: CATEGORY }, data: { create: true }, saveResponse: { id: 9 } });
    http.expectOne('/template-defaults/category/category.component.html').flush('');

    await save('<h2>{{ category.name }}</h2>');
    await save('<h3>{{ category.name }}</h3>');

    expect(text()).not.toContain('was not saved');
    expect(savedBodies.length).toBe(2);
    expect((savedBodies[1] as { id?: number }).id).withContext('second save updates the new version').toBe(9);
  });

  it('tells the admin when saving the live version created a new one', async () => {
    setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true }, saveResponse: { id: 4 } });

    await save('<h2>{{ category.name }}!</h2>');

    expect(text()).toContain('Saved as a new version');
  });

  it('does not show the new-version notice when a draft is updated in place', async () => {
    setup({ query: { name: CATEGORY, id: '3' }, data: { edit: true }, saveResponse: { id: 3 } });

    await save('<h2>{{ category.name }}!</h2>');

    expect(text()).not.toContain('Saved as a new version');
  });
});
