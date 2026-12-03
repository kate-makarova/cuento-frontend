import { Component, EventEmitter, Input, Output, Type, ViewChild, ViewContainerRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  OverridableComponent, RUNTIME_TEMPLATES, RuntimeTemplateRegistry, findTemplateError,
  prepareRuntimeTemplates, readRuntimeTemplates, renderOverridable,
} from './runtime-templates';

@Component({
  selector: 'test-greeting',
  standalone: true,
  template: '<p class="greeting">Default {{ name }}</p>',
})
class GreetingComponent {
  @Input() name = '';
  @Output() poke = new EventEmitter<string>();

  get shout(): string {
    return this.name.toUpperCase();
  }
}

const GREETING: OverridableComponent = { key: 'greeting', base: GreetingComponent, imports: [] };
const CUSTOM_GREETING = '<p class="greeting custom">Custom {{ shout }}</p><button (click)="poke.emit(name)">poke</button>';

// Hosts an overridable component the way the slot directives do (next to an ng-container anchor).
@Component({
  selector: 'test-host',
  standalone: true,
  template: '<div class="slot"><ng-container #anchor /></div>',
})
class HostComponent {
  name = signal('ada');
  poked: string[] = [];
  @ViewChild('anchor', { read: ViewContainerRef, static: true }) private anchor!: ViewContainerRef;

  render(type: Type<unknown>): void {
    renderOverridable(this.anchor, type, { name: this.name }, { poke: event => this.poked.push(event as string) });
  }
}

function renderInHost(type: Type<unknown>) {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.render(type);
  fixture.detectChanges();
  return fixture;
}

describe('runtime templates', () => {
  beforeAll(async () => {
    await import('@angular/compiler');
  });

  describe('readRuntimeTemplates', () => {
    const cases: { name: string; input: unknown; expected: Record<string, string> }[] = [
      { name: 'missing script', input: undefined, expected: {} },
      { name: 'not an object', input: 'header', expected: {} },
      { name: 'null', input: null, expected: {} },
      { name: 'keeps only string templates', input: { header: '<p>h</p>', category: 42, card: null }, expected: { header: '<p>h</p>' } },
    ];
    cases.forEach(({ name, input, expected }) => {
      it(name, () => {
        expect(readRuntimeTemplates(input)).toEqual(expected);
      });
    });
  });

  describe('RuntimeTemplateRegistry', () => {
    it('returns the default component when the forum has no custom template', () => {
      expect(new RuntimeTemplateRegistry({}).resolve(GREETING)).toBe(GreetingComponent);
    });

    it('renders the custom template with the default component\'s state and outputs', () => {
      const type = new RuntimeTemplateRegistry({ greeting: CUSTOM_GREETING }).resolve(GREETING);
      const fixture = renderInHost(type);
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('.greeting')?.textContent?.trim()).toBe('Custom ADA');
      expect(el.querySelector('test-greeting')).withContext('keeps the default selector').not.toBeNull();

      fixture.componentInstance.name.set('grace');
      fixture.detectChanges();
      expect(el.querySelector('.greeting')?.textContent?.trim()).toBe('Custom GRACE');

      (el.querySelector('button') as HTMLButtonElement).click();
      expect(fixture.componentInstance.poked).toEqual(['grace']);
    });

    it('falls back to the default when the custom template does not compile', () => {
      spyOn(console, 'error');
      const type = new RuntimeTemplateRegistry({ greeting: '<p>{{ name + }}</p>' }).resolve(GREETING);

      expect(type).toBe(GreetingComponent);
      const el: HTMLElement = renderInHost(type).nativeElement;
      expect(el.querySelector('.greeting')?.textContent?.trim()).toBe('Default ada');
    });

    it('compiles each template once', () => {
      const registry = new RuntimeTemplateRegistry({ greeting: CUSTOM_GREETING });
      expect(registry.resolve(GREETING)).toBe(registry.resolve(GREETING));
    });
  });

  describe('RUNTIME_TEMPLATES default', () => {
    it('renders defaults when nothing was provided', () => {
      expect(TestBed.inject(RUNTIME_TEMPLATES).resolve(GREETING)).toBe(GreetingComponent);
    });
  });

  describe('prepareRuntimeTemplates', () => {
    it('resolves to defaults when there are no templates', async () => {
      const registry = await prepareRuntimeTemplates({}, [GREETING]);
      expect(registry.resolve(GREETING)).toBe(GreetingComponent);
    });

    it('compiles the listed components up front', async () => {
      const registry = await prepareRuntimeTemplates({ greeting: CUSTOM_GREETING }, [GREETING]);
      const el: HTMLElement = renderInHost(registry.resolve(GREETING)).nativeElement;
      expect(el.querySelector('.greeting.custom')).not.toBeNull();
    });
  });

  describe('findTemplateError', () => {
    it('accepts a template that compiles', async () => {
      expect(await findTemplateError(GREETING, CUSTOM_GREETING)).toBeNull();
    });

    const broken: { name: string; source: string }[] = [
      { name: 'invalid expression', source: '<p>{{ name + }}</p>' },
      { name: 'unclosed @if block', source: '@if (name) { <p>{{ name }}</p>' },
      { name: 'stray closing tag', source: '<p>{{ name }}</span>' },
    ];
    broken.forEach(({ name, source }) => {
      it(`reports ${name}`, async () => {
        expect(await findTemplateError(GREETING, source)).toEqual(jasmine.any(String));
      });
    });

    it('accepts an unclosed interpolation, which Angular renders as text', async () => {
      expect(await findTemplateError(GREETING, '<p>{{ name </p>')).toBeNull();
    });
  });
});
