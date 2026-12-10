import { signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

/** A page that may hold unsaved changes and must ask before the user leaves it. */
export interface ConfirmsLeave {
  /** Resolves true when the user may leave: nothing changed, or they chose to discard. */
  confirmLeave(): Promise<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<ConfirmsLeave> = component => component.confirmLeave();

/**
 * Asks the user before leaving a form with unsaved changes. The owning component renders
 * `<app-unsaved-changes-modal>` while `modalOpen()` is true and wires its outputs to
 * `discard()` / `keepEditing()`.
 */
export class LeaveConfirmation {
  readonly modalOpen = signal(false);
  private pending: ((leave: boolean) => void) | null = null;
  private allowNext = false;

  /** @param hasUnsavedChanges reports whether the form differs from its loaded or last saved state. */
  constructor(private readonly hasUnsavedChanges: () => boolean) {}

  confirm(): Promise<boolean> {
    if (this.allowNext) {
      this.allowNext = false;
      return Promise.resolve(true);
    }
    if (!this.hasUnsavedChanges()) return Promise.resolve(true);
    this.pending?.(false);
    this.modalOpen.set(true);
    return new Promise(resolve => (this.pending = resolve));
  }

  /** Lets the next exit through without asking: after a save, or when opening a preview that keeps the form. */
  allowNextLeave(): void {
    this.allowNext = true;
  }

  discard(): void {
    this.answer(true);
  }

  keepEditing(): void {
    this.answer(false);
  }

  private answer(leave: boolean): void {
    this.modalOpen.set(false);
    const resolve = this.pending;
    this.pending = null;
    resolve?.(leave);
  }
}
