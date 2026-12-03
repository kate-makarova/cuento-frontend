import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ComponentTemplateService } from '../../services/component-template.service';
import { HtmlEditorComponent } from '../../components/html-editor/html-editor.component';
import { BreadcrumbsComponent } from '../../components/breadcrumbs/breadcrumbs.component';
import { SaveButtonComponent } from '../save-button/save-button.component';

type SaveState = 'idle' | 'loading' | 'success' | 'error';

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
  readonly = signal(false);
  isCreate = signal(false);
  isEdit = signal(false);
  saveState = signal<SaveState>('idle');
  templateError = signal<string | null>(null);
  savedAsNewVersion = signal(false);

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
      this.apiService.get<{ template_text: string; name: string }>(`admin/frontend-templates/component/version/${id}`).subscribe({
        next: (data) => {
          this.content.set(data.template_text);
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
    const error = await this.componentTemplateService.findError(this.name(), this.content());
    this.templateError.set(error);
    if (error) {
      this.flash('error');
      return;
    }

    const body: Record<string, unknown> = {
      component_name: this.name(),
      name: this.versionName(),
      content: this.content(),
    };
    if (this.versionId() !== null) {
      body['id'] = this.versionId();
    }
    this.apiService
      .post<{ id: number }>('admin/frontend-templates/component/save', body)
      .subscribe({
        next: (res) => {
          // Saving over the published version stores a new version; keep editing that one.
          const previousId = this.versionId();
          this.savedAsNewVersion.set(previousId !== null && res.id !== previousId);
          this.versionId.set(res.id);
          this.flash('success');
        },
        error: (err) => {
          console.error('Failed to save component template', err);
          this.flash('error');
        },
      });
  }

  private flash(state: 'success' | 'error') {
    this.saveState.set(state);
    setTimeout(() => this.saveState.set('idle'), 3000);
  }
}
