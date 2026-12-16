import { expect, test } from '@playwright/test';
import { expectModalFits, tapBackdrop } from './helpers/viewport';

test('notification feed modal fits the screen and closes', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const block = page.locator('app-notifications .notification-block').first();
  test.skip(await block.count() === 0, 'The test user has no notifications on this instance');
  await block.tap();

  const modal = page.locator('app-notifications .modal-content');
  const close = modal.locator('.close-button');
  await expectModalFits(modal, [close]);

  await close.tap();
  await expect(modal).toBeHidden();

  await block.tap();
  await tapBackdrop(page.locator('app-notifications .modal-overlay'));
  await expect(modal).toBeHidden();
});
