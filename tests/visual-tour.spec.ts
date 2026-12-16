import { test } from '@playwright/test';
import { PAGES } from './pages';

const BASE_URL = process.env['BASE_URL'] ?? 'http://localhost:4200';

for (const { name, path } of PAGES) {
  test(`page: ${name}`, async ({ page }, testInfo) => {
    const consoleErrors: string[] = [];
    const networkFailures: string[] = [];

    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    page.on('requestfailed', req => {
      networkFailures.push(`${req.method()} ${req.url()} — ${req.failure()?.errorText ?? 'unknown'}`);
    });

    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });

    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach(name, { body: screenshot, contentType: 'image/png' });

    const debug = {
      page: name,
      url: `${BASE_URL}${path}`,
      finalUrl: page.url(),
      title: await page.title(),
      consoleErrors,
      networkFailures,
      timestamp: new Date().toISOString(),
    };
    await testInfo.attach(`${name}.debug.json`, {
      body: JSON.stringify(debug, null, 2),
      contentType: 'application/json',
    });
  });
}
