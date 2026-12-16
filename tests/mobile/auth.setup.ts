import { expect, Page, test as setup } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { ADMIN_STATE, USER_STATE, hasAdmin } from './helpers/session';

const waitForToken = (page: Page) =>
  page.waitForFunction(() => !!localStorage.getItem('access_token'), undefined, { timeout: 15_000 });

// A fresh plain member per run: no stored credentials, no state left over from earlier runs.
setup('register mobile test user', async ({ page }) => {
  const username = `mob_${Date.now().toString(36)}`;
  const password = randomUUID();

  await page.goto('/register');
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#confirmPassword').fill(password);
  await page.locator('input[type="submit"]').click();

  await expect(page).toHaveURL(/\/recovery-codes/, { timeout: 30_000 });
  await waitForToken(page);
  await page.context().storageState({ path: USER_STATE });
});

setup('log in admin (optional)', async ({ page }) => {
  if (!hasAdmin()) {
    // Admin specs skip themselves; the file must still exist because test.use() reads it.
    mkdirSync(dirname(ADMIN_STATE), { recursive: true });
    writeFileSync(ADMIN_STATE, JSON.stringify({ cookies: [], origins: [] }));
    return;
  }
  await page.goto('/login');
  await page.locator('#username').fill(process.env['E2E_ADMIN_USER']!);
  await page.locator('#password').fill(process.env['E2E_ADMIN_PASSWORD']!);
  await page.locator('button[type="submit"]').click();
  await waitForToken(page);
  await page.context().storageState({ path: ADMIN_STATE });
});
