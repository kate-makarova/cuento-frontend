import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ComponentTemplateService } from '../../services/component-template.service';
import { HtmlEditorComponent } from '../../components/html-editor/html-editor.component';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../components/breadcrumbs/breadcrumbs.component';
import { SaveButtonComponent, SaveState } from '../save-button/save-button.component';
import { UnsavedChangesModalComponent } from '../../components/unsaved-changes-modal/unsaved-changes-modal.component';
import { ConfirmsLeave, LeaveConfirmation } from '../../guards/unsaved-changes.guard';
import { componentTemplateBreadcrumbs } from '../component-template-breadcrumbs';

interface TemplateVersionDetail {
  id: number;
  version_number: number;
  is_active: boolean;
  template_text: string;
  design_id: number;
  design_name: string;
  component_name: string;
}

interface SavedVersion {
  id: number;
  version_number: number;
  created: boolean;
}

interface CreatedDesign {
  design_id: number;
  id: number;
  version_number: number;
}

/**
 * Edits a component template. Routes: component-default (read-only default), component-create
 * (a new named template; its first save is version 1) and component-edit?id= (a saved version;
 * every save with changes adds the next version of the same template, the live site never changes).
 */
@Component({
  selector: 'app-admin-component-template',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [HtmlEditorComponent, BreadcrumbsComponent, SaveButtonComponent, UnsavedChangesModalComponent],
  templateUrl: './admin-component-template.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './admin-component-template.component.css',
})
export class AdminComponentTemplateComponent implements OnInit, ConfirmsLeave {
  private apiService = inject(ApiService);
  private route = inject(ActivatedRoute);
  private componentTemplateService = inject(ComponentTemplateService);

  componentName = signal('');
  filePath = signal('');
  content = signal('');
  private savedContent = signal('');
  designId = signal<number | null>(null);
  designName = signal('');
  note = signal('');
  versionId = signal<number | null>(null);
  versionNumber = signal<number | null>(null);
  isPublished = signal(false);
  readonly = signal(false);
  saveState = signal<SaveState>('idle');
  publishState = signal<SaveState>('idle');
  templateError = signal<string | null>(null);
  nameMissing = signal(false);
  /** Version number of the version the last save added, for the notice. */
  addedVersion = signal<number | null>(null);

  /** A new template that has not been saved yet: its first save creates it. */
  isNew = computed(() => !this.readonly() && this.designId() === null);
  showStatus = computed(() => !this.readonly() && this.versionId() !== null);
  canPublish = computed(() => !this.readonly() && !this.isPublished());
  hasUnsavedChanges = computed(() => !this.readonly() && (
    this.content() !== this.savedContent()
    || this.note().trim() !== ''
    || (this.isNew() && this.designName().trim() !== '')
  ));
  readonly leave = new LeaveConfirmation(() => this.hasUnsavedChanges());

  title = computed(() => (this.isNew() || this.readonly() ? this.componentName() : this.designName()));
  versionLabel = computed(() => {
    const number = this.versionNumber();
    return number === null ? '' : $localize`:@@admin.componentTemplate.versionBadge:v${number}:INTERPOLATION:`;
  });

  breadcrumbs = computed<BreadcrumbItem[]>(() => {
    if (this.readonly()) {
      return componentTemplateBreadcrumbs(this.componentName(), undefined, $localize`:@@admin.componentTemplate.readonlyBadge:default`);
    }
    const designId = this.designId();
    if (designId === null) {
      return componentTemplateBreadcrumbs(this.componentName(), undefined, $localize`:@@admin.componentTemplate.createBadge:new template`);
    }
    return componentTemplateBreadcrumbs(this.componentName(), { id: designId, name: this.designName() }, this.versionLabel());
  });

  ngOnInit() {
    const query = this.route.snapshot.queryParamMap;
    const id = query.get('id');
    this.readonly.set(!!this.route.snapshot.data['readonly']);

    if (this.route.snapshot.data['edit'] && id) {
      this.apiService.get<TemplateVersionDetail>(`admin/frontend-templates/component/version/${id}`).subscribe({
        next: (data) => this.loadVersion(data),
        error: (err) => console.error('Failed to load component template version', err),
      });
      return;
    }

    const name = query.get('name') ?? '';
    this.componentName.set(name);
    this.filePath.set(query.get('path') ?? '');
    this.componentTemplateService.loadDefault(name).subscribe({
      next: (text) => this.setLoadedContent(text),
      error: (err) => console.error('Failed to load default component template', err),
    });
  }

  confirmLeave(): Promise<boolean> {
    return this.leave.confirm();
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

  private loadVersion(data: TemplateVersionDetail) {
    this.componentName.set(data.component_name);
    this.designId.set(data.design_id);
    this.designName.set(data.design_name);
    this.versionId.set(data.id);
    this.versionNumber.set(data.version_number);
    this.isPublished.set(data.is_active);
    this.setLoadedContent(data.template_text);
  }

  private setLoadedContent(text: string) {
    this.content.set(text);
    this.savedContent.set(text);
  }

  // Validates and stores the editor's content; returns whether the editor's content is stored.
  private async store(): Promise<boolean> {
    const error = await this.componentTemplateService.findError(this.componentName(), this.content());
    this.templateError.set(error);
    if (error) return false;

    if (this.isNew()) {
      return this.createDesign();
    }
    if (!this.hasUnsavedChanges()) {
      return true; // the current version already holds this content
    }
    try {
      const res = await firstValueFrom(this.apiService.post<SavedVersion>('admin/frontend-templates/component/save', {
        design_id: this.designId(),
        note: this.note(),
        content: this.content(),
      }));
      if (res.created) {
        this.isPublished.set(false);
        this.addedVersion.set(res.version_number);
      }
      this.markSaved(res.id, res.version_number);
      return true;
    } catch (err) {
      console.error('Failed to save component template', err);
      return false;
    }
  }

  private async createDesign(): Promise<boolean> {
    const name = this.designName().trim();
    this.nameMissing.set(name === '');
    if (name === '') return false;
    try {
      const res = await firstValueFrom(this.apiService.post<CreatedDesign>('admin/frontend-templates/design/create', {
        component_name: this.componentName(),
        name,
        note: this.note(),
        content: this.content(),
      }));
      this.designId.set(res.design_id);
      this.designName.set(name);
      this.isPublished.set(false);
      this.addedVersion.set(res.version_number);
      this.markSaved(res.id, res.version_number);
      return true;
    } catch (err) {
      console.error('Failed to create component template', err);
      return false;
    }
  }

  private markSaved(versionId: number, versionNumber: number) {
    this.versionId.set(versionId);
    this.versionNumber.set(versionNumber);
    this.savedContent.set(this.content());
    this.note.set('');
  }

  private flash(state: typeof this.saveState, result: 'success' | 'error') {
    state.set(result);
    setTimeout(() => state.set('idle'), 3000);
  }
}
