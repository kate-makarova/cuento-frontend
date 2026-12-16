import { defineConfig, devices } from '@playwright/test';
import { USER_STATE } from './tests/mobile/helpers/session';

// Mobile UI suite: overlays (modals, tooltips, popups, flyouts) must stay inside the screen.
// Runs against a live instance at BASE_URL. See tests/mobile/README.md.
export default defineConfig({
  testDir: './tests/mobile',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : undefined,
  reporter: [['html', { outputFolder: 'playwright-report/mobile' }]],

  use: {
    baseURL: process.env['BASE_URL'] ?? 'http://localhost:4200',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'pixel-7',
      use: { ...devices['Pixel 7'], storageState: USER_STATE },
      dependencies: ['setup'],
    },
    {
      name: 'iphone-13',
      use: { ...devices['iPhone 13'], storageState: USER_STATE },
      dependencies: ['setup'],
    },
    {
      // Smallest common Android width.
      name: 'narrow-360',
      use: { ...devices['Pixel 7'], viewport: { width: 360, height: 640 }, storageState: USER_STATE },
      dependencies: ['setup'],
    },
  ],
});
