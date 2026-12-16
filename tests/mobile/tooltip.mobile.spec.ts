import { Page, test } from '@playwright/test';
import { expectInViewport, expectNothingSticksOut } from './helpers/viewport';

const LONG_TEXT = 'A long tooltip description that wraps over several lines on a phone screen. '.repeat(4);

// Anchor positions as fractions of the visible screen (0 = left/top edge, 1 = right/bottom edge);
// edges and corners are where the bubble has to flip or clamp.
const ANCHORS = {
  'top-left': { x: 0, y: 0 },
  'top-right': { x: 1, y: 0 },
  'center': { x: 0.4, y: 0.5 },
  'bottom-left': { x: 0, y: 1 },
  'bottom-right': { x: 1, y: 1 },
};

// Puts a [tooltip] element, as the BBCode parser renders it, at a fixed spot on the screen.
// Built with DOM APIs in the test page only; the app itself renders it from post HTML.
// Placed with left/top computed from the visible size: a theme that makes the page wider than the
// phone also widens the layout viewport, so right/bottom offsets would land off screen.
async function addTooltip(page: Page, anchor: { x: number; y: number }): Promise<void> {
  await page.waitForFunction(() => !!customElements.get('tooltip-box'));
  await page.evaluate(([at, text]) => {
    const holder = document.createElement('div');
    holder.setAttribute('data-test', 'tooltip-holder');
    Object.assign(holder.style, { position: 'fixed', zIndex: '500', left: '0', top: '0' });
    const box = document.createElement('tooltip-box');
    box.textContent = 'hint';
    const tip = document.createElement('tooltip-text');
    tip.hidden = true;
    tip.textContent = text;
    box.appendChild(tip);
    holder.appendChild(box);
    document.body.appendChild(holder);
    const margin = 8;
    const { clientWidth, clientHeight } = document.documentElement;
    const span = (size: number, own: number, f: number) => margin + f * (size - own - 2 * margin);
    holder.style.left = `${span(clientWidth, holder.offsetWidth, at.x)}px`;
    holder.style.top = `${span(clientHeight, holder.offsetHeight, at.y)}px`;
  }, [anchor, LONG_TEXT] as const);
}

// Known bug: TooltipBoxComponent.place() clamps to window.innerWidth. When the page is wider than the
// phone (the default theme's header overflow), Chromium widens the layout viewport and innerWidth with
// it, so bubbles not anchored at the left edge spill past the screen. WebKit keeps innerWidth = screen.
const CLAMPED_WRONG = ['top-right', 'center', 'bottom-right'];

for (const [name, anchor] of Object.entries(ANCHORS)) {
  test(`tooltip bubble stays on screen: anchor ${name}`, async ({ page, browserName }) => {
    test.fail(browserName === 'chromium' && CLAMPED_WRONG.includes(name), 'Bubble clamped to window.innerWidth');
    await page.goto('/');
    await addTooltip(page, anchor);

    await page.locator('[data-test="tooltip-holder"] tooltip-box').tap();

    const bubble = page.getByRole('tooltip');
    await expectInViewport(bubble);
    await expectNothingSticksOut(bubble);
  });
}
