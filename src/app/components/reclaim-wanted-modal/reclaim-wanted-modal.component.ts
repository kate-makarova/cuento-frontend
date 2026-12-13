import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { CharacterActivationService } from '../../services/character-activation.service';

/**
 * Asks whether a character being activated should claim its wanted listing again.
 * Rendered once in the app shell; CharacterActivationService decides when it shows.
 * Backdrop click and Escape cancel the activation.
 */
@Component({
  selector: 'app-reclaim-wanted-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (activation.prompt(); as wanted) {
      <div class="modal-overlay" (click)="activation.answer('cancel')">
        <div class="modal-content" role="alertdialog" aria-modal="true"
             aria-labelledby="reclaim-wanted-title" (click)="$event.stopPropagation()">
          <h2 id="reclaim-wanted-title" i18n="@@reclaimWanted.title">Claim the wanted character again?</h2>
          <p i18n="@@reclaimWanted.text">This character was created from the wanted character «{{ wanted.name }}», which is free now. Claim it for this character again?</p>
          <div class="buttons">
            <button type="button" class="button reclaim" (click)="activation.answer('reclaim')" i18n="@@reclaimWanted.reclaim">Activate and claim</button>
            <button type="button" class="button skip" (click)="activation.answer('skip')" i18n="@@reclaimWanted.skip">Activate only</button>
            <button type="button" class="button btn-deactivate cancel" (click)="activation.answer('cancel')" i18n="@@reclaimWanted.cancel">Cancel</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ReclaimWantedModalComponent {
  protected activation = inject(CharacterActivationService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.activation.prompt()) this.activation.answer('cancel');
  }
}
