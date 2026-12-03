import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Category } from '../../models/Category';
import { RouterLinksDirective } from '../../directives/router-links.directive';
import { SafeHtmlPipe } from '../../pipes/safe-html.pipe';
import type { OverridableComponent } from '../../runtime-templates/runtime-templates';

export const CATEGORY_IMPORTS = [RouterLink, RouterLinksDirective, SafeHtmlPipe];

@Component({
  selector: 'app-category',
  standalone: true,
  imports: CATEGORY_IMPORTS,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './category.component.html',
})
export class CategoryComponent {
  @Input() category!: Category;
}

// Lets a forum admin replace this component's template (see runtime-templates.ts).
export const CATEGORY_OVERRIDABLE: OverridableComponent = { key: 'category', base: CategoryComponent, imports: CATEGORY_IMPORTS };
