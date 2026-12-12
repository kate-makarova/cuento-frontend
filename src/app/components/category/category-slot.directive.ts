import { Directive, OnInit, ViewContainerRef, inject, input } from '@angular/core';
import { Category } from '../../models/Category';
import { CATEGORY_OVERRIDABLE } from './category.component';
import { overridableComponent, renderOverridable } from '../../runtime-templates/runtime-templates';

// Renders the forum's category block (its custom template, if published) in place of this ng-container.
@Directive({
  selector: 'ng-container[appCategory]',
  standalone: true,
})
export class CategorySlotDirective implements OnInit {
  category = input.required<Category>();

  private vcr = inject(ViewContainerRef);
  private component = overridableComponent(CATEGORY_OVERRIDABLE);

  ngOnInit(): void {
    renderOverridable(this.vcr, this.component, { category: this.category });
  }
}
