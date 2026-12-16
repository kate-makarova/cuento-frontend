import { expect, test } from '@playwright/test';
import { requireId, useAdmin } from './helpers/session';
import { expectFormModalFitsAndCloses, expectModalFits, tapBackdrop } from './helpers/viewport';

// Modals on pages of existing records. Needs the admin account plus the record ids:
// E2E_EPISODE_TOPIC_ID, E2E_FACTION_ID, E2E_CHRONOLOGY_ID. Each test skips when its id is not set.
useAdmin();

test('scene actions modal', async ({ page }) => {
  const topicId = requireId('E2E_EPISODE_TOPIC_ID');
  await page.goto(`/viewtopic/${topicId}`);
  await page.locator('.episode-actions-btn').tap();

  const modal = page.locator('app-episode-actions-modal .modal-content');
  const close = modal.locator('button[type="button"]').last();
  await expectModalFits(modal, [close]);

  await tapBackdrop(page.locator('app-episode-actions-modal .modal-overlay'));
  await expect(modal).toBeHidden();
});

test('faction edit modal', async ({ page }) => {
  const factionId = requireId('E2E_FACTION_ID');
  await page.goto(`/faction/${factionId}`);
  await page.locator('.faction-page-edit').tap();
  await expectFormModalFitsAndCloses(page.locator('app-faction-edit-modal .modal-content'));
});

test.describe('chronology edit mode', () => {
  test.beforeEach(async ({ page }) => {
    const chronologyId = requireId('E2E_CHRONOLOGY_ID');
    await page.goto(`/chronology/${chronologyId}`);
    await page.locator('.chronology-edit-mode').tap();
  });

  test('chronology edit modal', async ({ page }) => {
    await page.locator('.chronology-edit').tap();
    await expectFormModalFitsAndCloses(page.locator('app-chronology-form-modal .modal-content'));
  });

  test('chronology event modal', async ({ page }) => {
    await page.locator('.chronology-add-event').tap();
    await expectFormModalFitsAndCloses(page.locator('app-chronology-event-form-modal .modal-content'));
  });
});
