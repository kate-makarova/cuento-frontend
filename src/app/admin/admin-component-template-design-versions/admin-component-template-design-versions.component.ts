import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../components/breadcrumbs/breadcrumbs.component';
import { SaveButtonComponent, SaveState } from '../save-button/save-button.component';
import { UnsavedChangesModalComponent } from '../../components/unsaved-changes-modal/unsaved-changes-modal.component';
import { ConfirmsLeave, LeaveConfirmation } from '../../guards/unsaved-changes.guard';
import { componentTemplateBreadcrumbs } from '../component-template-breadcrumbs';

export interface ComponentTemplateVersion {
  id: number;
  version_number: number;
  note: string;
  saved_at: string;
  is_active: boolean;
}

interface DesignVersionsPage {
  id: number;
  name: string;
  component_name: string;
  versions: ComponentTemplateVersion[];
  has_more: boolean;
}

type ActionState = 'idle' | 'loading' | 'success' | 'error';

/** One named custom template: its name and its saved versions, newest first. */
@Component({
  selector: 'app-admin-component-template-design-versions',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [RouterLink, BreadcrumbsComponent, SaveButtonComponent, UnsavedChangesModalComponent],
  templateUrl: './admin-component-template-design-versions.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: '../component-template-pages.css',
})
export class AdminComponentTemplateDesignVersionsComponent implements OnInit, ConfirmsLeave {
  private apiService = inject(ApiService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  designId = signal(0);
  componentName = signal('');
  savedName = signal('');
  nameInput = signal('');
  versions = signal<ComponentTemplateVersion[]>([]);
  hasMore = signal(false);
  loading = signal(true);
  loadingMore = signal(false);
  error = signal(false);
  private page = 1;

  renameState = signal<SaveState>('idle');
  publishingVersion = signal<ComponentTemplateVersion | null>(null);
  publishState = signal<ActionState>('idle');

  hasUnsavedChanges = computed(() => this.nameInput().trim() !== this.savedName());
  canRename = computed(() => this.hasUnsavedChanges() && this.nameInput().trim() !== '' && this.renameState() !== 'loading');
  readonly leave = new LeaveConfirmation(() => this.hasUnsavedChanges());

  breadcrumbs = computed<BreadcrumbItem[]>(() =>
    componentTemplateBreadcrumbs(this.componentName(), { id: this.designId(), name: this.savedName() }));

  ngOnInit() {
    this.designId.set(Number(this.route.snapshot.queryParamMap.get('id')));
    this.loadPage(1);
  }

  confirmLeave(): Promise<boolean> {
    return this.leave.confirm();
  }

  loadMore() {
    this.loadingMore.set(true);
    this.loadPage(this.page + 1);
  }

  private loadPage(page: number) {
    this.apiService.get<DesignVersionsPage>(`admin/frontend-templates/design/${this.designId()}/versions?page=${page}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          if (page === 1) {
            this.componentName.set(data.component_name);
            this.savedName.set(data.name);
            this.nameInput.set(data.name);
          }
          this.page = page;
          this.versions.update(list => (page === 1 ? data.versions : [...list, ...data.versions]));
          this.hasMore.set(data.has_more);
          this.loading.set(false);
          this.loadingMore.set(false);
        },
        error: (err) => {
          console.error('Failed to load template versions', err);
          this.loading.set(false);
          this.loadingMore.set(false);
          this.error.set(true);
        },
      });
  }

  // ── Rename ───────────────────────────────────────────────────────────────────

  rename() {
    const name = this.nameInput().trim();
    this.renameState.set('loading');
    this.apiService.post<{ name: string }>(`admin/frontend-templates/design/${this.designId()}/rename`, { name }).subscribe({
      next: (res) => {
        this.savedName.set(res.name);
        this.nameInput.set(res.name);
        this.flashRename('success');
      },
      error: (err) => {
        console.error('Failed to rename template', err);
        this.flashRename('error');
      },
    });
  }

  private flashRename(result: 'success' | 'error') {
    this.renameState.set(result);
    setTimeout(() => this.renameState.set('idle'), 3000);
  }

  // ── Publish ──────────────────────────────────────────────────────────────────

  confirmPublish(version: ComponentTemplateVersion) {
    this.publishingVersion.set(version);
    this.publishState.set('idle');
  }

  cancelPublish() {
    this.publishingVersion.set(null);
    this.publishState.set('idle');
  }

  publish() {
    const version = this.publishingVersion();
    if (!version) return;

    this.publishState.set('loading');
    this.apiService.post(`admin/frontend-templates/component/${version.id}/publish`, {}).subscribe({
      next: () => {
        this.publishState.set('success');
        this.versions.update(list => list.map(v => ({ ...v, is_active: v.id === version.id })));
        setTimeout(() => {
          this.publishingVersion.set(null);
          this.publishState.set('idle');
        }, 1500);
      },
      error: (err) => {
        console.error('Failed to publish version', err);
        this.publishState.set('error');
        setTimeout(() => this.publishState.set('idle'), 3000);
      },
    });
  }
}
