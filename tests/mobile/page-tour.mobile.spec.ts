import { test } from '@playwright/test';
import { PAGES } from '../pages';
import { expectNoHorizontalScroll } from './helpers/viewport';

// Every static page, logged in as the test user: nothing may stick out past the right edge.
for (const { name, path } of PAGES) {
  test(`page fits phone width: ${name}`, async ({ page }) => {
    // Known bug: in the default theme (public/main_style.css) the header nav links (#h-active-topics,
    // #h-absences) run past the right edge on every page, making the page ~536px wide.
    test.fail(true, 'Default theme header nav overflows on phones');
    await page.goto(path, { waitUntil: 'networkidle', timeout: 30_000 });
    await expectNoHorizontalScroll(page);
  });
}
