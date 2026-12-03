import {Component, effect, inject, OnInit, OnDestroy, ChangeDetectionStrategy} from '@angular/core';
import {RouterLink} from '@angular/router';
import {Title} from '@angular/platform-browser';
import {Subject} from 'rxjs';
import {takeUntil} from 'rxjs/operators';
import {BoardService} from '../services/board.service';
import {CategoryService} from '../services/category.service';
import {NotificationService} from '../services/notification.service';
import {NgComponentOutlet} from '@angular/common';
import {FOOTER_STATISTICS_OVERRIDABLE} from '../components/footer-statistics/footer-statistics.component';
import { RouterLinksDirective } from '../directives/router-links.directive';
import { SafeHtmlPipe } from '../pipes/safe-html.pipe';
import { CategorySlotDirective } from '../components/category/category-slot.directive';
import { overridableComponent } from '../runtime-templates/runtime-templates';

@Component({
  selector: 'app-home',
  host: { class: 'pun-page' },
  standalone: true,
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    RouterLink,
    NgComponentOutlet,
    RouterLinksDirective,
    SafeHtmlPipe,
    CategorySlotDirective
  ]
})
export class HomeComponent implements OnInit, OnDestroy {
  private titleService = inject(Title);
  private notificationService = inject(NotificationService);
  boardService = inject(BoardService);
  categoryService = inject(CategoryService);
  footerStatisticsComponent = overridableComponent(FOOTER_STATISTICS_OVERRIDABLE);
  board = this.boardService.board;
  categories = this.categoryService.homeCategories;

  private destroy$ = new Subject<void>();

  constructor() {
    effect(() => {
      const name = this.board().site_name;
      if (name) this.titleService.setTitle(name);
    });
  }

  ngOnInit() {
    this.boardService.loadBoard();
    this.categoryService.loadHomeCategories();

    this.notificationService.pageChanged$
      .pipe(takeUntil(this.destroy$))
      .subscribe(event => {
        if (event.data.page_type === 'index') {
          const noHighlight = event.data.no_highlight ? event.data.subforum_id : null;
          this.categoryService.loadHomeCategories(noHighlight);
        }
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
