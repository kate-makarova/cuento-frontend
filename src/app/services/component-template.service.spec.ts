import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentTemplateService } from './component-template.service';

describe('ComponentTemplateService', () => {
  let service: ComponentTemplateService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ComponentTemplateService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the default template shipped with the build', () => {
    let text = '';
    service.loadDefault('src/app/components/wanted-character-card').subscribe(t => (text = t));

    http.expectOne('/template-defaults/wanted-character-card/wanted-character-card.component.html').flush('<div>default</div>');
    expect(text).toBe('<div>default</div>');
  });

  describe('findError', () => {
    const cases: { name: string; component: string; source: string; valid: boolean }[] = [
      { name: 'valid template using the component\'s state', component: 'src/app/components/category', source: '<h2>{{ category.name }}</h2>', valid: true },
      { name: 'valid template using an imported directive', component: 'src/app/components/header', source: '<div id="pun-navlinks" app-navlinks></div><h1>{{ title() }}</h1>', valid: true },
      { name: 'valid navlinks template using routerLink', component: 'src/app/components/navlinks', source: '<ul><li><a routerLink="/">Home</a></li>@if (isAuthenticated()) { <li>in</li> }</ul>', valid: true },
      { name: 'valid ulinks template using the component\'s state', component: 'src/app/components/ulinks', source: '<ul><li><a routerLink="/user-list">Users</a></li>@if (showShopLink()) { <li>shop</li> }</ul>', valid: true },
      { name: 'valid header template using the ulinks slot', component: 'src/app/components/header', source: '<div id="pun-ulinks" class="section" app-ulinks></div>', valid: true },
      { name: 'invalid expression', component: 'src/app/components/category', source: '<h2>{{ category.name + }}</h2>', valid: false },
      { name: 'unclosed control flow block', component: 'src/app/components/header', source: '@if (currentUser()) { <p>hi</p>', valid: false },
      { name: 'unknown component', component: 'src/app/components/nope', source: '<p></p>', valid: false },
    ];
    cases.forEach(({ name, component, source, valid }) => {
      it(name, async () => {
        const error = await service.findError(component, source);
        if (valid) {
          expect(error).toBeNull();
        } else {
          expect(error).toEqual(jasmine.any(String));
        }
      });
    });
  });
});
