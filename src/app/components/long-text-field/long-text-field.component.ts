import { Component, ElementRef, Input, ViewChild, ChangeDetectionStrategy } from '@angular/core';

import { BbToolbarComponent } from '../bb-toolbar/bb-toolbar.component';

@Component({
  selector: 'app-long-text-field',
  imports: [ BbToolbarComponent],
  templateUrl: './long-text-field.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
})
export class LongTextFieldComponent {
  @Input() fieldName: string | undefined;
  @Input() fieldValue: string = '';
  @Input() showFieldName: boolean = true;
  @Input() name: string | undefined;
  @Input() rows: number = 20;
  @Input() forbiddenTags: readonly string[] = [];

  @ViewChild('textareaEl') messageField!: ElementRef<HTMLTextAreaElement>;
}
