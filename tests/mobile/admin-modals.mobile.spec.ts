import { test } from '@playwright/test';
import { useAdmin } from './helpers/session';
import { expectFormModalFitsAndCloses } from './helpers/viewport';

// Modals opened from admin-only buttons. Needs E2E_ADMIN_USER / E2E_ADMIN_PASSWORD.
// Button texts without a stable class are matched in English and Russian.
useAdmin();

test('user edit modal (admin users page)', async ({ page }) => {
  await page.goto('/admin/users');
  await page.getByRole('button', { name: /^(Edit|Редактировать)$/ }).first().tap();
  await expectFormModalFitsAndCloses(page.locator('app-user-edit-modal .modal-content'));
});

test('add transaction modal', async ({ page }) => {
  await page.goto('/');
  const adminId = await page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}').id);
  await page.goto(`/profile/${adminId}/transactions`);
  await page.getByRole('button', { name: /^(Add Transaction|Добавить транзакцию)$/ }).tap();
  await expectFormModalFitsAndCloses(page.locator('app-add-transaction-modal .modal-content'));
});

test('faction create modal (character list)', async ({ page }) => {
  await page.goto('/character-list');
  await page.getByRole('button', { name: /^(Add|Добавить) / }).filter({ hasNotText: /claim/ }).first().tap();
  await expectFormModalFitsAndCloses(page.locator('app-faction-create-modal .modal-content'));
});

test('claim create modal (character list)', async ({ page }) => {
  await page.goto('/character-list');
  await page.getByRole('button', { name: /^(Add claim|Придержать роль)$/ }).tap();
  await expectFormModalFitsAndCloses(page.locator('app-claim-create-modal .modal-content'));
});

test('chronology create modal', async ({ page }) => {
  await page.goto('/chronologies');
  await page.locator('button.chronology-create').tap();
  await expectFormModalFitsAndCloses(page.locator('app-chronology-form-modal .modal-content'));
});
