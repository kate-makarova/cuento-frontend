import { Directive, OnInit, ViewContainerRef, inject, input, output } from '@angular/core';
import { WantedCharacter } from '../../models/WantedCharacter';
import { WANTED_CHARACTER_HEADER_OVERRIDABLE } from './wanted-character-header.component';
import { overridableComponent, renderOverridable } from '../../runtime-templates/runtime-templates';

// Renders the forum's wanted character header (its custom template, if published) in place of this ng-container.
@Directive({
  selector: 'ng-container[appWantedCharacterHeader]',
  standalone: true,
})
export class WantedCharacterHeaderSlotDirective implements OnInit {
  wantedCharacter = input.required<WantedCharacter | null>();
  isAuthenticated = input(false);
  canRevoke = input(false);

  claim = output<void>();
  revoke = output<void>();

  private vcr = inject(ViewContainerRef);
  private component = overridableComponent(WANTED_CHARACTER_HEADER_OVERRIDABLE);

  ngOnInit(): void {
    renderOverridable(this.vcr, this.component, {
      wantedCharacter: this.wantedCharacter,
      isAuthenticated: this.isAuthenticated,
      canRevoke: this.canRevoke,
    }, {
      claim: () => this.claim.emit(),
      revoke: () => this.revoke.emit(),
    });
  }
}
