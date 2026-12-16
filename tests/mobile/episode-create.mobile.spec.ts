import { expect, Page, test } from '@playwright/test';
import { expectModalFits, tapBackdrop } from './helpers/viewport';

test.beforeEach(async ({ page }) => {
  await page.goto('/episode-create');
});

// A routerLink in the nav links, so the canDeactivate guard runs. page.goto, history.back across
// full page loads, and plain href links (the site title) reload the document and bypass the router.
const leaveViaHeader = (page: Page) => page.locator('a[routerlink="/user-list"]').first().tap();

test('unsaved-changes modal fits the screen and both buttons work', async ({ page, browserName }) => {
  // Known bug: default theme .modal-content is a fixed 400px wide, and on a page widened by the header
  // overflow Chromium centres it in the wider layout viewport (box ~45..603px on a 360px phone).
  test.fail(browserName === 'chromium', 'Default theme modal width/centering off screen');
  const subject = page.locator('#fld3');
  await subject.fill('Mobile test scene');

  await leaveViaHeader(page);
  const modal = page.locator('app-unsaved-changes-modal .modal-content');
  const keep = modal.locator('.keep-editing');
  const discard = modal.locator('.discard');
  await expectModalFits(modal, [keep, discard]);

  await keep.tap();
  await expect(modal).toBeHidden();
  await expect(page).toHaveURL(/\/episode-create/);
  await expect(subject).toHaveValue('Mobile test scene');

  await leaveViaHeader(page);
  await discard.tap();
  await expect(page).not.toHaveURL(/\/episode-create/);
});

test('rating help modal fits the screen and closes on backdrop tap', async ({ page }) => {
  const help = page.locator('.rating-help-link');
  test.skip(await help.count() === 0, 'Rating fields are turned off on this forum');
  await help.scrollIntoViewIfNeeded();
  await help.tap();

  const modal = page.locator('.rating-help-modal');
  await expectModalFits(modal, []);

  await tapBackdrop(page.locator('.modal-overlay', { has: modal }));
  await expect(modal).toBeHidden();
});
