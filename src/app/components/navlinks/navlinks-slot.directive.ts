import { Directive } from '@angular/core';
import { NAVLINKS_OVERRIDABLE } from './navlinks.component';
import { HostSlotDirective } from '../../runtime-templates/host-slot.directive';

// Renders the forum's navlinks (its custom template, if published) inside the page's [app-navlinks] element.
@Directive({
  selector: '[app-navlinks]',
  standalone: true,
})
export class NavlinksSlotDirective extends HostSlotDirective {
  protected readonly overridable = NAVLINKS_OVERRIDABLE;
}
