import { test } from '@playwright/test';

// Saved logins written by auth.setup.ts (git-ignored via /playwright/.auth/).
export const USER_STATE = 'playwright/.auth/mobile-user.json';
export const ADMIN_STATE = 'playwright/.auth/mobile-admin.json';

export const hasAdmin = (): boolean => !!process.env['E2E_ADMIN_USER'] && !!process.env['E2E_ADMIN_PASSWORD'];

// Admin-only overlays run only when an admin account is given; the registered test user is a plain member.
export function useAdmin(): void {
  test.skip(!hasAdmin(), 'Set E2E_ADMIN_USER and E2E_ADMIN_PASSWORD to run admin overlay tests');
  test.use({ storageState: ADMIN_STATE });
}

// Overlays that need existing data read its id from the environment, e.g. E2E_EPISODE_TOPIC_ID.
// Call at the top of a test: skips it with a clear message when the variable is not set.
export function requireId(name: string): string {
  const value = process.env[name] ?? '';
  test.skip(!/^\d+$/.test(value), `Set ${name} to run this test`);
  return value;
}
