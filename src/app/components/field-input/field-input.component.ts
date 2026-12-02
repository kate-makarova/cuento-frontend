import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { FieldTemplate } from '../../models/FieldTemplate';
import { BoardService } from '../../services/board.service';
import { ShortTextFieldComponent } from '../short-text-field/short-text-field.component';
import { LongTextFieldComponent } from '../long-text-field/long-text-field.component';
import { NumberFieldComponent } from '../number-field/number-field.component';
import { ImageFieldComponent } from '../image-field/image-field.component';
import { CroppedImageFieldComponent } from '../cropped-image-field/cropped-image-field.component';
import { FreeFormatDateFieldComponent } from '../free-format-date-field/free-format-date-field.component';
import { SelectFieldComponent } from '../select-field/select-field.component';

@Component({
  selector: 'app-field-input',
  standalone: true,
  imports: [ShortTextFieldComponent, LongTextFieldComponent, NumberFieldComponent, ImageFieldComponent, CroppedImageFieldComponent, FreeFormatDateFieldComponent, SelectFieldComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './field-input.component.html'
})
export class FieldInputComponent {
  field = input.required<FieldTemplate>();
  fieldValue = input<any>(null);
  characterIds = input<number[]>([]);
  forbiddenBbTags = input<readonly string[]>([]);

  private boardService = inject(BoardService);
  readonly canUpload = computed(() => this.boardService.board().use_image_uploading === 'y');
}
