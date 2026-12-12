import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { NavlinksSlotDirective } from './navlinks-slot.directive';
import { RUNTIME_TEMPLATES, RuntimeTemplateRegistry } from '../../runtime-templates/runtime-templates';

@Component({
  standalone: true,
  imports: [NavlinksSlotDirective],
  template: `@if (shown()) { <div id="pun-navlinks" class="section" app-navlinks></div> }`,
})
class HeaderLikeComponent {
  shown = signal(true);
}

function render(templates: Record<string, string>) {
  TestBed.configureTestingModule({
    imports: [HeaderLikeComponent],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RUNTIME_TEMPLATES, useValue: new RuntimeTemplateRegistry(templates) },
    ],
  });
  const fixture = TestBed.createComponent(HeaderLikeComponent);
  fixture.detectChanges();
  return fixture;
}

function navlinksElement(root: HTMLElement): HTMLElement {
  return root.querySelector('#pun-navlinks') as HTMLElement;
}

describe('NavlinksSlotDirective', () => {
  beforeAll(async () => {
    await import('@angular/compiler');
  });

  it('renders the default navlinks inside the page element, keeping its id and class', () => {
    const host = navlinksElement(render({}).nativeElement);

    expect(host).not.toBeNull();
    expect(host.classList).toContain('section');
    expect(host.querySelector('#navindex a')?.textContent?.trim()).toBe('Home');
    expect(host.querySelectorAll('div').length).toBe(1); // only the default's .container, no extra host element
  });

  it('renders the published custom template instead of the default', () => {
    const host = navlinksElement(render({
      navlinks: '<nav class="custom-nav"><a routerLink="/">Start</a></nav>',
    }).nativeElement);

    expect(host.querySelector('.custom-nav a')?.textContent).toBe('Start');
    expect(host.querySelector('#navindex')).toBeNull();
  });

  it('applies the menu toggle to the page element', () => {
    const fixture = render({});
    const host = navlinksElement(fixture.nativeElement);

    (host.querySelector('.nav-burger') as HTMLElement).click();
    fixture.detectChanges();
    TestBed.tick();

    expect(host.classList).toContain('nav-open');
  });

  it('removes the navlinks when the page element goes away', () => {
    const fixture = render({ navlinks: '<p class="custom-nav">x</p>' });
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.custom-nav')).toBeNull();
    expect(document.querySelector('.custom-nav')).toBeNull();
  });
});
