import { Component, EventEmitter, Input, OnInit, OnChanges, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WantedCharacter } from '../../models/WantedCharacter';
import { CustomFieldsData, CustomFieldValue } from '../../models/Character';
import { FieldTemplate } from '../../models/FieldTemplate';
import { FieldDisplayComponent } from '../field-display/field-display.component';
import type { OverridableComponent } from '../../runtime-templates/runtime-templates';

export const WANTED_CHARACTER_HEADER_IMPORTS = [RouterLink, FieldDisplayComponent];

@Component({
  selector: 'app-wanted-character-header',
  standalone: true,
  imports: WANTED_CHARACTER_HEADER_IMPORTS,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './wanted-character-header.component.html',
})
export class WantedCharacterHeaderComponent implements OnInit, OnChanges {
  @Input() wantedCharacter!: WantedCharacter | null;
  @Input() isAuthenticated = false;
  @Input() canRevoke = false;

  @Output() claim = new EventEmitter<void>();
  @Output() revoke = new EventEmitter<void>();

  customFields: any[] = [];

  ngOnInit() {
    this.updateCustomFields();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['wantedCharacter']) {
      this.updateCustomFields();
    }
  }

  getField(machineName: string): any | undefined {
    return this.customFields.find(f => f.fieldMachineName === machineName);
  }

  get factionsHeader(): string {
    const level0 = (this.wantedCharacter?.factions ?? []).find(f => f.level === 0 && f.faction_setting_name);
    return level0?.faction_setting_name ?? 'Factions';
  }

  private updateCustomFields() {
    if (this.wantedCharacter?.custom_fields) {
      this.customFields = this.processCustomFields(this.wantedCharacter.custom_fields);
    } else {
      this.customFields = [];
    }
  }

  private processCustomFields(data: CustomFieldsData): any[] {
    if (!data || !data.field_config) return [];

    return data.field_config.map((config: FieldTemplate) => {
      const customField: CustomFieldValue | undefined = data.custom_fields ? data.custom_fields[config.machine_field_name] : undefined;
      let fieldValue: any = '';

      if (customField) {
        let content = customField.content;
        if (config.content_field_type === 'dropdown' || config.content_field_type === 'radiobox') {
          fieldValue = content?.value ?? '';
        } else {
          if (content !== null && content !== undefined && typeof content === 'object') {
            content = 'content' in content ? (content as any).content : '';
          }
          if (config.content_field_type === 'long_text') {
            fieldValue = customField.content_html || (content != null ? String(content) : '');
          } else {
            fieldValue = content;
          }
        }
      }

      return {
        fieldMachineName: config.machine_field_name,
        fieldName: config.human_field_name,
        fieldValue: fieldValue ?? '',
        type: config.content_field_type,
        showFieldName: true,
        order: config.order
      };
    }).sort((a, b) => a.order - b.order);
  }
}

// Lets a forum admin replace this component's template (see runtime-templates.ts).
export const WANTED_CHARACTER_HEADER_OVERRIDABLE: OverridableComponent = { key: 'wanted-character-header', base: WantedCharacterHeaderComponent, imports: WANTED_CHARACTER_HEADER_IMPORTS };
