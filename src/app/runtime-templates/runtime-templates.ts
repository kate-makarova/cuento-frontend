import {
  Binding, ChangeDetectionStrategy, Component, InjectionToken, Type, ViewContainerRef,
  inject, inputBinding, outputBinding, reflectComponentType,
} from '@angular/core';

// A component whose template a forum admin can replace. Each overridable component exports one of these.
// key must match the backend registry (Services.FrontendComponents) and the component's directory name.
export interface OverridableComponent {
  key: string;
  base: Type<unknown>;
  imports: Type<unknown>[];
}

declare global {
  interface Window {
    // Set by /api/frontend-templates/runtime.js, which index.html loads before the app starts.
    __cuentoRuntimeTemplates?: unknown;
  }
}

// Returns the published templates by key, ignoring anything that is not a string.
export function readRuntimeTemplates(source: unknown): Record<string, string> {
  if (!source || typeof source !== 'object') return {};
  return Object.fromEntries(
    Object.entries(source).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
}

// Holds the forum's templates and hands out the component to render for each overridable component:
// the custom template compiled as a subclass of the default, or the default itself.
export class RuntimeTemplateRegistry {
  private resolved = new Map<string, Type<unknown>>();

  constructor(private sources: Record<string, string>) {}

  // Compiles on first use. A template that fails to compile falls back to the default.
  resolve(component: OverridableComponent): Type<unknown> {
    const cached = this.resolved.get(component.key);
    if (cached) return cached;

    let type = component.base;
    const source = this.sources[component.key];
    if (source !== undefined) {
      try {
        type = compileOverride(component, source);
      } catch (err) {
        console.error(`[runtime-templates] custom "${component.key}" template failed to compile; using the default`, err);
      }
    }
    this.resolved.set(component.key, type);
    return type;
  }
}

// Defaults to no custom templates, so tests and any bootstrap without runtime.js render the defaults.
export const RUNTIME_TEMPLATES = new InjectionToken<RuntimeTemplateRegistry>('RUNTIME_TEMPLATES', {
  providedIn: 'root',
  factory: () => new RuntimeTemplateRegistry({}),
});

// Loads the Angular compiler only when the forum has custom templates, then compiles compileNow
// (app-shell components, rendered on every page) so the first render does not wait for them.
export async function prepareRuntimeTemplates(
  sources: Record<string, string>,
  compileNow: OverridableComponent[],
): Promise<RuntimeTemplateRegistry> {
  const registry = new RuntimeTemplateRegistry(sources);
  if (Object.keys(sources).length === 0) return registry;

  await loadCompiler();
  compileNow.forEach(component => registry.resolve(component));
  return registry;
}

// Compiles source against component and returns the error message, or null when it compiles.
// Catches template syntax errors; mistakes such as calling a missing method only surface when rendered.
export async function findTemplateError(component: OverridableComponent, source: string): Promise<string | null> {
  await loadCompiler();
  try {
    compileOverride(component, source);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

// Returns the component to render for an overridable component. Call in an injection context.
export function overridableComponent(component: OverridableComponent): Type<unknown> {
  return inject(RUNTIME_TEMPLATES).resolve(component);
}

// Creates the forum's version of an overridable component next to the caller's anchor, wiring
// inputs (re-read on every change detection) and outputs. Call after the caller's inputs are set (ngOnInit).
export function renderOverridable(
  vcr: ViewContainerRef,
  component: Type<unknown>,
  inputs: Record<string, () => unknown>,
  outputs: Record<string, (event: unknown) => void> = {},
): void {
  const bindings: Binding[] = [
    ...Object.entries(inputs).map(([name, value]) => inputBinding(name, value)),
    ...Object.entries(outputs).map(([name, listener]) => outputBinding(name, listener)),
  ];
  vcr.createComponent(component, { bindings });
}

async function loadCompiler(): Promise<void> {
  await import('@angular/compiler');
}

function compileOverride({ base, imports }: OverridableComponent, template: string): Type<unknown> {
  const subclass = class extends (base as Type<object>) {};
  // Same selector as the default, so the host element (and theme CSS targeting it) is unchanged.
  const selector = reflectComponentType(base)?.selector;
  Component({ selector, template, imports, changeDetection: ChangeDetectionStrategy.Eager })(subclass);
  reflectComponentType(subclass); // reading the component definition runs the JIT compile now
  return subclass;
}
