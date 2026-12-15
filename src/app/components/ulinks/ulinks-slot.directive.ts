import { Directive } from '@angular/core';
import { ULINKS_OVERRIDABLE } from './ulinks.component';
import { HostSlotDirective } from '../../runtime-templates/host-slot.directive';

// Renders the forum's ulinks (its custom template, if published) inside the page's [app-ulinks] element.
@Directive({
  selector: '[app-ulinks]',
  standalone: true,
})
export class UlinksSlotDirective extends HostSlotDirective {
  protected readonly overridable = ULINKS_OVERRIDABLE;
}
