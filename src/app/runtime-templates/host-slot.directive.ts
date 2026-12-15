import {
  ApplicationRef, ComponentRef, Directive, ElementRef, EnvironmentInjector, Injector, OnDestroy, OnInit,
  createComponent, inject,
} from '@angular/core';
import { OverridableComponent, RUNTIME_TEMPLATES } from './runtime-templates';

// Renders the forum's version of an overridable component inside the directive's own element, so the
// element's id, classes and the component's host bindings stay on the element headers and theme CSS already use.
@Directive()
export abstract class HostSlotDirective implements OnInit, OnDestroy {
  protected abstract readonly overridable: OverridableComponent;

  private host = inject(ElementRef<HTMLElement>);
  private appRef = inject(ApplicationRef);
  private environmentInjector = inject(EnvironmentInjector);
  private elementInjector = inject(Injector);
  private registry = inject(RUNTIME_TEMPLATES);
  private ref?: ComponentRef<unknown>;

  ngOnInit(): void {
    this.ref = createComponent(this.registry.resolve(this.overridable), {
      hostElement: this.host.nativeElement,
      environmentInjector: this.environmentInjector,
      elementInjector: this.elementInjector,
    });
    this.appRef.attachView(this.ref.hostView);
  }

  ngOnDestroy(): void {
    this.ref?.destroy();
  }
}
