import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { FactionService } from '../../services/faction.service';
import { FactionPage } from '../../models/Chronology';
import { LeaveConfirmation } from '../../guards/unsaved-changes.guard';
import { UnsavedChangesModalComponent } from '../unsaved-changes-modal/unsaved-changes-modal.component';

/** Edits a faction's name, description and icon from its public page. */
@Component({
  selector: 'app-faction-edit-modal',
  imports: [FormsModule, UnsavedChangesModalComponent],
  templateUrl: './faction-edit-modal.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FactionEditModalComponent implements OnInit {
  private factionService = inject(FactionService);
  private destroyRef = inject(DestroyRef);

  readonly faction = input.required<FactionPage>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  readonly name = signal('');
  readonly description = signal('');
  readonly icon = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly hasUnsavedChanges = computed(() => {
    const f = this.faction();
    return this.name() !== f.name || this.description() !== f.description || this.icon() !== (f.icon ?? '');
  });
  readonly leave = new LeaveConfirmation(() => this.hasUnsavedChanges());

  ngOnInit() {
    const f = this.faction();
    this.name.set(f.name);
    this.description.set(f.description);
    this.icon.set(f.icon ?? '');
  }

  async close() {
    if (await this.leave.confirm()) this.closed.emit();
  }

  submit() {
    if (this.name().trim() === '' || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.factionService.updateFactionDetails(this.faction().id, { name: this.name().trim(), description: this.description(), icon: this.icon() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.saved.emit();
        },
        error: err => {
          this.busy.set(false);
          this.error.set(err?.error?.error ?? $localize`:@@factionEdit.saveFailed:Could not save. Please try again.`);
        },
      });
  }
}
