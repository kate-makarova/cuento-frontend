import { Directive, OnInit, ViewContainerRef, inject, input } from '@angular/core';
import { Character } from '../../models/Character';
import { CHARACTER_SHEET_HEADER_OVERRIDABLE } from './character-sheet-header.component';
import { overridableComponent, renderOverridable } from '../../runtime-templates/runtime-templates';

// Renders the forum's character sheet header (its custom template, if published) in place of this ng-container.
@Directive({
  selector: 'ng-container[appCharacterSheetHeader]',
  standalone: true,
})
export class CharacterSheetHeaderSlotDirective implements OnInit {
  character = input.required<Character | null>();
  context = input<'topic' | 'page'>('page');

  private vcr = inject(ViewContainerRef);
  private component = overridableComponent(CHARACTER_SHEET_HEADER_OVERRIDABLE);

  ngOnInit(): void {
    renderOverridable(this.vcr, this.component, {
      character: this.character,
      context: this.context,
    });
  }
}
