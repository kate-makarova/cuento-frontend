import { Component, inject, computed, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';
import type { OverridableComponent } from '../../runtime-templates/runtime-templates';

export const ULINKS_IMPORTS = [RouterLink];

// Rendered by UlinksSlotDirective into the page's [app-ulinks] element; templates never use this selector.
@Component({
  selector: '[app-ulinks-content]',
  standalone: true,
  imports: ULINKS_IMPORTS,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './ulinks.component.html',
})
export class UlinksComponent {
  private authService = inject(AuthService);
  private boardService = inject(BoardService);

  public isAuthenticated = this.authService.isAuthenticated;
  public showAutoArchiveLink = computed(() => this.boardService.board().auto_archiving_show_page_link === 'y');
  public showShopLink = computed(() => this.boardService.board().features?.['currency'] === 1);
}

// Lets a forum admin replace this component's template (see runtime-templates.ts).
export const ULINKS_OVERRIDABLE: OverridableComponent = { key: 'ulinks', base: UlinksComponent, imports: ULINKS_IMPORTS };
