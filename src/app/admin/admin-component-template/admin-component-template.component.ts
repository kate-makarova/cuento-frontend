import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ComponentTemplateService } from '../../services/component-template.service';
import { HtmlEditorComponent } from '../../components/html-editor/html-editor.component';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../components/breadcrumbs/breadcrumbs.component';
import { SaveButtonComponent, SaveState } from '../save-button/save-button.component';

@Component({
  selector: 'app-admin-component-template',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [HtmlEditorComponent, BreadcrumbsComponent, SaveButtonComponent],
  templateUrl: './admin-component-template.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './admin-component-template.component.css',
})
export class AdminComponentTemplateComponent implements OnInit {
  private apiService = inject(ApiService);
  private route = inject(ActivatedRoute);
  private componentTemplateService = inject(ComponentTemplateService);

  name = signal('');
  filePath = signal('');
  content = signal('');
  versionName = signal('');
  versionId = signal<number | null>(null);
  isPublished = signal(false);
  readonly = signal(false);
  isCreate = signal(false);
  isEdit = signal(false);
  saveState = signal<SaveState>('idle');
  publishState = signal<SaveState>('idle');
  templateError = signal<string | null>(null);
  savedAsNewVersion = signal(false);

  // Status and publishing apply to a stored version, never to the read-only default.
  showStatus = computed(() => !this.readonly() && this.versionId() !== null);
  canPublish = computed(() => !this.readonly() && !this.isPublished());

  breadcrumbs = computed<BreadcrumbItem[]>(() => [
    { label: 'Admin', link: '/admin' },
    { label: 'Custom Templates', link: '/admin/frontend-templates' },
    {
      label: $localize`:@@admin.componentTemplate.versionsBreadcrumb:${this.name()}:INTERPOLATION: versions`,
      link: '/admin/frontend-templates/versions',
      queryParams: { name: this.name() },
    },
    { label: this.versionName() || this.name() },
  ]);

  ngOnInit() {
    const name = this.route.snapshot.queryParamMap.get('name') ?? '';
    const filePath = this.route.snapshot.queryParamMap.get('path') ?? '';
    const id = this.route.snapshot.queryParamMap.get('id');
    const versionName = this.route.snapshot.queryParamMap.get('versionName') ?? '';
    const isDefault = !!this.route.snapshot.data['readonly'];
    const isCreate = !!this.route.snapshot.data['create'];
    const isEdit = !!this.route.snapshot.data['edit'];

    this.name.set(name);
    this.filePath.set(filePath);
    this.versionName.set(versionName);
    this.readonly.set(isDefault);
    this.isCreate.set(isCreate);
    this.isEdit.set(isEdit);
    if (id) this.versionId.set(Number(id));

    if (isEdit && id) {
      this.apiService.get<{ template_text: string; name: string; is_active: boolean }>(`admin/frontend-templates/component/version/${id}`).subscribe({
        next: (data) => {
          this.content.set(data.template_text);
          this.isPublished.set(data.is_active);
          if (!versionName) this.versionName.set(data.name);
        },
        error: (err) => console.error('Failed to load component template version', err),
      });
    } else {
      this.componentTemplateService.loadDefault(name).subscribe({
        next: (text) => this.content.set(text),
        error: (err) => console.error('Failed to load default component template', err),
      });
    }
  }

  updateContent(value: string) {
    this.content.set(value);
  }

  async save() {
    this.saveState.set('loading');
    const saved = await this.store();
    this.flash(this.saveState, saved ? 'success' : 'error');
  }

  // Saves what is in the editor first, so the published version is exactly what the admin sees.
  async publish() {
    this.publishState.set('loading');
    const saved = await this.store();
    if (!saved) {
      this.flash(this.publishState, 'error');
      return;
    }
    try {
      await firstValueFrom(this.apiService.post(`admin/frontend-templates/component/${this.versionId()}/publish`, {}));
      this.isPublished.set(true);
      this.flash(this.publishState, 'success');
    } catch (err) {
      console.error('Failed to publish component template', err);
      this.flash(this.publishState, 'error');
    }
  }

  // Validates and stores the editor's content; returns whether it was stored.
  private async store(): Promise<boolean> {
    const error = await this.componentTemplateService.findError(this.name(), this.content());
    this.templateError.set(error);
    if (error) return false;

    const body: Record<string, unknown> = {
      component_name: this.name(),
      name: this.versionName(),
      content: this.content(),
    };
    if (this.versionId() !== null) {
      body['id'] = this.versionId();
    }
    try {
      const res = await firstValueFrom(this.apiService.post<{ id: number }>('admin/frontend-templates/component/save', body));
      // Saving over the published version stores a new, unpublished version; keep editing that one.
      const previousId = this.versionId();
      const isNewVersion = previousId !== null && res.id !== previousId;
      this.savedAsNewVersion.set(isNewVersion);
      if (isNewVersion) this.isPublished.set(false);
      this.versionId.set(res.id);
      return true;
    } catch (err) {
      console.error('Failed to save component template', err);
      return false;
    }
  }

  private flash(state: typeof this.saveState, result: 'success' | 'error') {
    state.set(result);
    setTimeout(() => state.set('idle'), 3000);
  }
}
