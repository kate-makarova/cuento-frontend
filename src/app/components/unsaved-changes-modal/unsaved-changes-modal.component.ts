import { ChangeDetectionStrategy, Component, HostListener, output } from '@angular/core';

/**
 * Warning shown when the user tries to leave a form with unsaved changes.
 * The parent decides when to show it (`@if`) and what "discard" means.
 * Backdrop click and Escape count as "keep editing" — the safe default.
 */
@Component({
  selector: 'app-unsaved-changes-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  // Above other modals: this one usually opens on top of an edit modal.
  styles: `.modal-overlay { z-index: 1100; }`,
  template: `
    <div class="modal-overlay" (click)="keepEditing.emit()">
      <div class="modal-content" role="alertdialog" aria-modal="true"
           aria-labelledby="unsaved-changes-title" (click)="$event.stopPropagation()">
        <h2 id="unsaved-changes-title" i18n="@@unsavedChanges.title">Discard unsaved changes?</h2>
        <p i18n="@@unsavedChanges.text">You have changes that haven't been saved. If you leave now, they will be lost.</p>
        <div class="buttons">
          <button type="button" class="button btn-deactivate discard" (click)="discard.emit()" i18n="@@unsavedChanges.discard">Discard changes</button>
          <button type="button" class="button keep-editing" (click)="keepEditing.emit()" i18n="@@unsavedChanges.keepEditing">Keep editing</button>
        </div>
      </div>
    </div>
  `,
})
export class UnsavedChangesModalComponent {
  readonly discard = output<void>();
  readonly keepEditing = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.keepEditing.emit();
  }
}
