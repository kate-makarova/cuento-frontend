import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { ConfirmsLeave, LeaveConfirmation, unsavedChangesGuard } from './unsaved-changes.guard';

describe('LeaveConfirmation', () => {
  let dirty: boolean;
  let leave: LeaveConfirmation;

  beforeEach(() => {
    dirty = false;
    leave = new LeaveConfirmation(() => dirty);
  });

  it('lets the user leave at once when nothing changed', async () => {
    expect(await leave.confirm()).toBeTrue();
    expect(leave.modalOpen()).toBeFalse();
  });

  it('opens the modal when something changed and leaves on discard', async () => {
    dirty = true;
    const answer = leave.confirm();
    expect(leave.modalOpen()).toBeTrue();
    leave.discard();
    expect(await answer).toBeTrue();
    expect(leave.modalOpen()).toBeFalse();
  });

  it('stays on keep editing', async () => {
    dirty = true;
    const answer = leave.confirm();
    leave.keepEditing();
    expect(await answer).toBeFalse();
    expect(leave.modalOpen()).toBeFalse();
  });

  it('lets exactly one exit through after allowNextLeave', async () => {
    dirty = true;
    leave.allowNextLeave();
    expect(await leave.confirm()).toBeTrue();
    expect(leave.modalOpen()).toBeFalse();

    const second = leave.confirm();
    expect(leave.modalOpen()).toBeTrue();
    leave.keepEditing();
    expect(await second).toBeFalse();
  });

  it('answers an earlier unanswered request with "stay" when asked again', async () => {
    dirty = true;
    const first = leave.confirm();
    const second = leave.confirm();
    expect(await first).toBeFalse();
    leave.discard();
    expect(await second).toBeTrue();
  });
});

describe('unsavedChangesGuard', () => {
  const run = (component: ConfirmsLeave) =>
    unsavedChangesGuard(component, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot) as Promise<boolean>;

  it("returns the page's own answer", async () => {
    expect(await run({ confirmLeave: () => Promise.resolve(false) })).toBeFalse();
    expect(await run({ confirmLeave: () => Promise.resolve(true) })).toBeTrue();
  });
});
