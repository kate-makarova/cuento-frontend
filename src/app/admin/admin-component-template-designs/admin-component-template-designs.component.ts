import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../components/breadcrumbs/breadcrumbs.component';
import { componentTemplateBreadcrumbs } from '../component-template-breadcrumbs';

export interface ComponentTemplateDesign {
  id: number;
  name: string;
  version_count: number;
  last_saved: string;
  published_version: number;
}

interface DesignsPage {
  designs: ComponentTemplateDesign[];
  has_more: boolean;
  has_published: boolean;
}

type ActionState = 'idle' | 'loading' | 'success' | 'error';

/** A component's named custom templates; each opens its own versions page. */
@Component({
  selector: 'app-admin-component-template-designs',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [RouterLink, BreadcrumbsComponent],
  templateUrl: './admin-component-template-designs.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: '../component-template-pages.css',
})
export class AdminComponentTemplateDesignsComponent implements OnInit {
  private apiService = inject(ApiService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  componentName = signal('');
  designs = signal<ComponentTemplateDesign[]>([]);
  hasMore = signal(false);
  hasPublished = signal(false);
  loading = signal(true);
  loadingMore = signal(false);
  error = signal(false);
  private page = 1;

  showUnpublishModal = signal(false);
  unpublishState = signal<ActionState>('idle');

  breadcrumbs = computed<BreadcrumbItem[]>(() => componentTemplateBreadcrumbs(this.componentName()));

  ngOnInit() {
    this.componentName.set(this.route.snapshot.queryParamMap.get('name') ?? '');
    this.loadPage(1);
  }

  loadMore() {
    this.loadingMore.set(true);
    this.loadPage(this.page + 1);
  }

  private loadPage(page: number) {
    this.apiService.get<DesignsPage>(`admin/frontend-templates/designs/${this.componentName()}?page=${page}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.page = page;
          this.designs.update(list => (page === 1 ? data.designs : [...list, ...data.designs]));
          this.hasMore.set(data.has_more);
          this.hasPublished.set(data.has_published);
          this.loading.set(false);
          this.loadingMore.set(false);
        },
        error: (err) => {
          console.error('Failed to load component templates', err);
          this.loading.set(false);
          this.loadingMore.set(false);
          this.error.set(true);
        },
      });
  }

  confirmUnpublish() {
    this.showUnpublishModal.set(true);
    this.unpublishState.set('idle');
  }

  cancelUnpublish() {
    this.showUnpublishModal.set(false);
    this.unpublishState.set('idle');
  }

  unpublish() {
    this.unpublishState.set('loading');
    this.apiService.post(`admin/frontend-templates/component/unpublish/${this.componentName()}`, {}).subscribe({
      next: () => {
        this.unpublishState.set('success');
        this.hasPublished.set(false);
        this.designs.update(list => list.map(d => ({ ...d, published_version: 0 })));
        setTimeout(() => {
          this.showUnpublishModal.set(false);
          this.unpublishState.set('idle');
        }, 1500);
      },
      error: (err) => {
        console.error('Failed to unpublish component', err);
        this.unpublishState.set('error');
        setTimeout(() => this.unpublishState.set('idle'), 3000);
      },
    });
  }
}
