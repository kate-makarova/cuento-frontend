import { test, expect } from '@playwright/test';
import { expectInViewport, expectNothingSticksOut, expectTappable, scrollToScreenCenter } from './helpers/viewport';

// Arrange mode of the BB toolbar smile picker (signature editor on Settings, any member):
// the arrange bar must fit the phone, and dragging a smile must save a new order.
test.describe('smile picker arrange mode', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/settings');
    const button = page.locator('#form-buttons span:has(> i.bi-emoji-smile)').first();
    await scrollToScreenCenter(button);
    await button.tap();
    await expect(page.locator('#tags #smile-area .smile-arrange-toggle')).toBeVisible();
  });

  test('arrange bar fits the screen and toggles back', async ({ page }) => {
    const area = page.locator('#tags #smile-area');
    const toggle = area.locator('.smile-arrange-toggle');

    await toggle.tap();
    await expect(area.locator('.smile-arrange-hint')).toBeVisible();
    await expect(area.locator('app-smile-arrange')).toBeVisible();
    await scrollToScreenCenter(area);
    await expectInViewport(area, { allowInnerScroll: true });
    await expectNothingSticksOut(area);
    await expectInViewport(area.locator('.smile-arrange-bar'));
    await expectTappable(toggle);

    await toggle.tap();
    await expect(area.locator('.smile-arrange-hint')).toBeHidden();
  });

  test('dragging a smile saves the new order of its section', async ({ page }) => {
    const area = page.locator('#tags #smile-area');
    const firstList = area.locator('.smile-category:not(.uploaded-smiles) .smile-list').first();
    const icons = firstList.locator('.smile-icon');
    test.skip(await icons.count() < 3, 'Needs an admin smile category with at least 3 smiles');

    await area.locator('.smile-arrange-toggle').tap();
    // The drag view is loaded on demand and replaces the insertable smiles.
    await expect(area.locator('app-smile-arrange .smile-icon').first()).toBeVisible();
    await scrollToScreenCenter(firstList);
    const draggedSrc = await icons.nth(0).getAttribute('src');
    const from = (await icons.nth(0).boundingBox())!;
    const to = (await icons.nth(2).boundingBox())!;

    const saved = page.waitForRequest(r => r.url().endsWith('/smile/order') && r.method() === 'POST');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
    await page.mouse.up();

    const body = (await saved).postDataJSON() as { smile_ids: number[] };
    expect(body.smile_ids.length).toBeGreaterThan(2);
    await expect(icons.nth(0)).not.toHaveAttribute('src', draggedSrc!);
    await expect(area.locator('.uploaded-smile-error')).toHaveCount(0);
  });
});
