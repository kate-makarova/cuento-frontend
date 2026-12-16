import { test } from '@playwright/test';
import { expectInViewport, expectNothingSticksOut } from './helpers/viewport';

// BB toolbar popups on the signature editor (Settings), reachable by any member.
// Each popup opens in the page flow under the toolbar, so it must fit the width and not widen the page.
// brokenOn: projects where the popup is known to overflow (marked test.fail until fixed).
const ALL_PHONES = ['pixel-7', 'iphone-13', 'narrow-360'];
const AREAS: { name: string; icon: string; area: string; brokenOn?: string[]; bug?: string }[] = [
  { name: 'font', icon: 'bi-fonts', area: '#font-area' },
  { name: 'size', icon: 'bi-type-h1', area: '#size-area' },
  { name: 'link', icon: 'bi-link-45deg', area: '#url-area', brokenOn: ALL_PHONES,
    bug: 'URL input + button do not wrap: the row reaches ~453px' },
  { name: 'color', icon: 'bi-palette', area: '#color-area' },
  { name: 'smile', icon: 'bi-emoji-smile', area: '#smile-area' },
  { name: 'video', icon: 'bi-camera-video', area: '#video-area' },
  { name: 'audio', icon: 'bi-music-note', area: '#audio-area' },
  { name: 'tooltip', icon: 'bi-chat-square-text', area: '#tooltip-area' },
  { name: 'grid', icon: 'bi-grid-3x3-gap', area: '#grid-builder-area', brokenOn: ['narrow-360'],
    bug: 'grid builder tools row is ~5px too wide at 360px' },
  { name: 'table', icon: 'bi-table', area: '#table-builder-area', brokenOn: ['narrow-360'],
    bug: 'table builder is ~5px too wide at 360px' },
];

for (const { name, icon, area, brokenOn, bug } of AREAS) {
  test(`toolbar popup fits the screen: ${name}`, async ({ page }, testInfo) => {
    test.fail(!!brokenOn?.includes(testInfo.project.name), bug);
    await page.goto('/settings');
    const button = page.locator(`#form-buttons span:has(> i.${icon})`).first();
    await button.scrollIntoViewIfNeeded();
    await button.tap();

    const popup = page.locator(`#tags ${area}`);
    test.skip(await popup.evaluate(el => el.getBoundingClientRect().height === 0), 'Popup is empty on this instance (e.g. no smiles)');
    // In page flow, so the page itself scrolls: centre it on the phone's screen first. Not
    // scrollIntoView: on a page wider than the phone it centres in the taller layout viewport.
    await popup.evaluate(el => {
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top - (document.documentElement.clientHeight - r.height) / 2);
    });
    await expectInViewport(popup, { allowInnerScroll: true });
    await expectNothingSticksOut(popup);

    // Tapping the same button again closes it.
    await button.tap();
    await test.expect(popup).toBeHidden();
  });
}
