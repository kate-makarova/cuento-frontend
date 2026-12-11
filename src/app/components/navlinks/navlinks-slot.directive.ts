import {
  ApplicationRef, ComponentRef, Directive, ElementRef, EnvironmentInjector, Injector, OnDestroy, OnInit,
  createComponent, inject,
} from '@angular/core';
import { NAVLINKS_OVERRIDABLE } from './navlinks.component';
import { overridableComponent } from '../../runtime-templates/runtime-templates';

// Renders the forum's navlinks (its custom template, if published) inside this element, so the element's
// id, classes and the component's host bindings stay on the element headers and theme CSS already use.
@Directive({
  selector: '[app-navlinks]',
  standalone: true,
})
export class NavlinksSlotDirective implements OnInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private appRef = inject(ApplicationRef);
  private environmentInjector = inject(EnvironmentInjector);
  private elementInjector = inject(Injector);
  private component = overridableComponent(NAVLINKS_OVERRIDABLE);
  private ref?: ComponentRef<unknown>;

  ngOnInit(): void {
    this.ref = createComponent(this.component, {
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
