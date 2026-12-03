import { Directive, OnInit, ViewContainerRef, inject, input, output } from '@angular/core';
import { WantedCharacter } from '../../models/WantedCharacter';
import { WANTED_CHARACTER_CARD_OVERRIDABLE } from './wanted-character-card.component';
import { overridableComponent, renderOverridable } from '../../runtime-templates/runtime-templates';

// Renders the forum's wanted character card (its custom template, if published) in place of this ng-container.
@Directive({
  selector: 'ng-container[appWantedCharacterCard]',
  standalone: true,
})
export class WantedCharacterCardSlotDirective implements OnInit {
  wantedCharacter = input.required<WantedCharacter>();
  expanded = input(false);
  canRevoke = input(false);
  isAuthenticated = input(false);

  expand = output<void>();
  collapse = output<void>();
  claim = output<void>();
  revoke = output<void>();

  private vcr = inject(ViewContainerRef);
  private component = overridableComponent(WANTED_CHARACTER_CARD_OVERRIDABLE);

  ngOnInit(): void {
    renderOverridable(this.vcr, this.component, {
      wantedCharacter: this.wantedCharacter,
      expanded: this.expanded,
      canRevoke: this.canRevoke,
      isAuthenticated: this.isAuthenticated,
    }, {
      expand: () => this.expand.emit(),
      collapse: () => this.collapse.emit(),
      claim: () => this.claim.emit(),
      revoke: () => this.revoke.emit(),
    });
  }
}
