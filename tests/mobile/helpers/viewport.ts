import { expect, Locator, Page } from '@playwright/test';

// Sub-pixel rounding allowance.
const TOLERANCE = 1;

interface Fit {
  rect: { left: number; top: number; right: number; bottom: number };
  viewport: { width: number; height: number };
  // True when the element or one of its ancestors scrolls vertically and that scroller itself is on screen,
  // so content taller than the phone is still reachable.
  scrollsInside: boolean;
}

function measure(locator: Locator): Promise<Fit> {
  return locator.evaluate((el: Element) => {
    // The phone's width/height in CSS px. Not window.innerWidth: when something on the page is wider
    // than the phone, mobile browsers widen the layout viewport to match and innerWidth grows with it.
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const onScreen = (r: DOMRect) => r.top >= -1 && r.bottom <= height + 1;
    let scrollsInside = false;
    for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
      const overflowY = getComputedStyle(node).overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight
          && onScreen(node.getBoundingClientRect())) {
        scrollsInside = true;
        break;
      }
    }
    const r = el.getBoundingClientRect();
    return {
      rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
      viewport: { width, height },
      scrollsInside,
    };
  });
}

/**
 * The element is fully on screen horizontally, and vertically either fully on screen
 * or (with allowInnerScroll) taller than the screen but scrolling inside its own container.
 */
export async function expectInViewport(locator: Locator, opts: { allowInnerScroll?: boolean } = {}): Promise<void> {
  await expect(locator).toBeVisible();
  const { rect, viewport, scrollsInside } = await measure(locator);
  const where = `box ${JSON.stringify(rect)} in viewport ${viewport.width}x${viewport.height}`;

  expect(rect.left, `left edge off screen: ${where}`).toBeGreaterThanOrEqual(-TOLERANCE);
  expect(rect.right, `right edge off screen: ${where}`).toBeLessThanOrEqual(viewport.width + TOLERANCE);

  const fitsVertically = rect.top >= -TOLERANCE && rect.bottom <= viewport.height + TOLERANCE;
  if (opts.allowInnerScroll) {
    expect(fitsVertically || scrollsInside, `taller than the screen and does not scroll inside: ${where}`).toBe(true);
  } else {
    expect(fitsVertically, `top/bottom edge off screen: ${where}`).toBe(true);
  }
}

/** The page cannot be scrolled sideways (nothing sticks out past the right edge). */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `page scrolls sideways: scrollWidth ${scrollWidth} > clientWidth ${clientWidth}`)
    .toBeLessThanOrEqual(clientWidth + TOLERANCE);
}

/**
 * Nothing inside the overlay sticks out past the left or right screen edge, except inside a
 * horizontal scroller within the overlay. Checked per overlay rather than page-wide so the
 * forum theme's own header/layout (uploaded per forum) does not decide the result.
 */
export async function expectNothingSticksOut(overlay: Locator): Promise<void> {
  const offenders = await overlay.evaluate((root: Element) => {
    const width = document.documentElement.clientWidth;
    const clipsX = (el: Element) => ['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(el).overflowX);
    const found: string[] = [];
    for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || (r.left >= -1 && r.right <= width + 1)) continue;
      let clipped = false;
      for (let a = el.parentElement; a && a !== root.parentElement; a = a.parentElement) {
        if (clipsX(a)) { clipped = true; break; }
      }
      if (!clipped) found.push(`<${el.tagName.toLowerCase()} class="${el.className}"> ${Math.round(r.left)}..${Math.round(r.right)}`);
    }
    return { width, found: found.slice(0, 5) };
  });
  expect(offenders.found, `sticks out of the ${offenders.width}px screen`).toEqual([]);
}

/**
 * Scrolls the page so the element sits mid-screen, unless it is already fully on the phone's screen.
 * Use instead of scrollIntoViewIfNeeded / scrollIntoView: on a page wider than the phone, those measure
 * against the widened (taller) layout viewport, can leave the element below the visible screen, and the
 * following tap then lands on something else.
 */
export async function scrollToScreenCenter(locator: Locator): Promise<void> {
  await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    const screenHeight = document.documentElement.clientHeight;
    if (r.top >= 0 && r.bottom <= screenHeight) return;
    window.scrollBy(0, r.top - (screenHeight - r.height) / 2);
  });
}

/** A control can be scrolled into view, sits inside the screen and is not covered by anything. */
export async function expectTappable(locator: Locator): Promise<void> {
  await scrollToScreenCenter(locator);
  await expectInViewport(locator);
  await locator.tap({ trial: true });
}

/**
 * The standard check for a modal dialog: its content box fits (or scrolls inside), the page does not
 * scroll sideways, and every given control (close, confirm, cancel) is reachable and tappable.
 */
export async function expectModalFits(content: Locator, controls: Locator[]): Promise<void> {
  await expectInViewport(content, { allowInnerScroll: true });
  await expectNothingSticksOut(content);
  for (const control of controls) {
    await expectTappable(control);
  }
}

/**
 * For the app's form modals (.modal-content with a submit button, and its last type="button" being
 * Cancel/Close): checks the fit, then closes it with that button. Nothing was edited, so no
 * unsaved-changes prompt is expected.
 */
export async function expectFormModalFitsAndCloses(content: Locator): Promise<void> {
  const exit = content.locator('button[type="button"]').last();
  const submit = content.locator('button[type="submit"]');
  const controls = await submit.count() > 0 ? [submit.first(), exit] : [exit];
  await expectModalFits(content, controls);
  await exit.tap();
  await expect(content).toBeHidden();
}

/** Taps the dimmed backdrop in its top-left corner, outside the dialog box. */
export async function tapBackdrop(overlay: Locator): Promise<void> {
  await overlay.tap({ position: { x: 4, y: 4 } });
}
