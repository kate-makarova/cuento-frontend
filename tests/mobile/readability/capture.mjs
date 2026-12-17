// Mobile readability capture: opens each page on three phones, saves screenshots and layout metrics.
// Used by the mobile-readability agent (agents/mobile-readability.md in the claude repo); it judges the output.
//
//   node tests/mobile/readability/capture.mjs --out <dir> [--base http://localhost:4200]
//        [--state playwright/.auth/mobile-user.json | --guest] [--probe <css selector>]...
//        [--phones narrow-360,iphone-13] [--no-screenshots] name=/path ...
//
// Writes <out>/<name>/<phone>-screen.png (first screen), <phone>-full.png (whole page),
// <phone>-tile-<n>.png (screen-sized parts of long pages) and <out>/metrics.json. Measures against documentElement.clientWidth, not innerWidth: Chromium phones
// widen the layout viewport when the page overflows (see tests/mobile/helpers/viewport.ts).
import { chromium, webkit, devices } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PHONES = [
  { name: 'pixel-7', engine: chromium, device: devices['Pixel 7'] },
  { name: 'iphone-13', engine: webkit, device: devices['iPhone 13'] },
  { name: 'narrow-360', engine: chromium, device: { ...devices['Pixel 7'], viewport: { width: 360, height: 640 } } },
];


function parseArgs(argv) {
  const opts = { base: process.env.BASE_URL ?? 'http://localhost:4200', state: 'playwright/.auth/mobile-user.json', pages: [], probes: [], phones: null, screenshots: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') opts.out = argv[++i];
    else if (a === '--base') opts.base = argv[++i];
    else if (a === '--state') opts.state = argv[++i];
    else if (a === '--guest') opts.state = null;
    else if (a === '--probe') opts.probes.push(argv[++i]);
    else if (a === '--phones') opts.phones = argv[++i].split(',');
    else if (a === '--no-screenshots') opts.screenshots = false;
    else if (a.includes('=')) {
      const [name, path] = a.split(/=(.*)/s);
      opts.pages.push({ name, path });
    } else throw new Error(`unknown argument ${a}`);
  }
  if (!opts.out || opts.pages.length === 0) {
    throw new Error('usage: capture.mjs --out <dir> [--base url] [--state file | --guest] [--probe selector]... [--phones a,b] [--no-screenshots] name=/path ...');
  }
  const unknown = (opts.phones ?? []).filter((p) => !PHONES.some((ph) => ph.name === p));
  if (unknown.length) throw new Error(`unknown phone(s) ${unknown.join(', ')}; known: ${PHONES.map((p) => p.name).join(', ')}`);
  if (opts.state && !existsSync(opts.state)) throw new Error(`no login state at ${opts.state}: run the mobile auth setup first, or pass --guest`);
  return opts;
}

// Runs inside the page. Everything is measured in CSS px against the phone's width.
function collectMetrics({ probes }) {
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const round = Math.round;
  const describe = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += `#${el.id}`;
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter((c) => c && c !== 'ng-star-inserted').slice(0, 3) : [];
    if (cls.length) s += '.' + cls.join('.');
    return s;
  };
  const path = (el) => {
    const parts = [];
    for (let n = el; n && n !== document.body && parts.length < 4; n = n.parentElement) parts.unshift(describe(n));
    return parts.join(' > ');
  };
  const visible = (el) => {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // Page content is the routed component (Angular inserts it right after <router-outlet>); everything
  // else is site chrome (header, link rows, widget panels, footer, player), styled by the forum theme and
  // custom templates. Works whatever header template the forum uses.
  const outlet = document.querySelector('#pun router-outlet, router-outlet');
  const contentRoot = outlet?.nextElementSibling ?? null;
  const inChrome = (el) => !contentRoot || !contentRoot.contains(el);
  // Fixed and sticky boxes stay on the screen whatever the page width; they are not page overflow.
  const pinned = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (['fixed', 'sticky'].includes(getComputedStyle(n).position)) return true;
    }
    return false;
  };
  // The nearest ancestor that clips or scrolls along an axis ('x' or 'y'), if any, following CSS:
  // a display: contents element has no box and clips nothing; a fixed box is clipped by nothing above it;
  // an absolute box is not clipped by the static ancestors between it and its positioned container.
  const clipper = (el, axis) => {
    const position = getComputedStyle(el).position;
    if (position === 'fixed') return null;
    let skipStatic = position === 'absolute';
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const st = getComputedStyle(n);
      if (st.display === 'contents') continue;
      if (skipStatic && st.position === 'static') continue;
      skipStatic = false;
      const o = st[axis === 'x' ? 'overflowX' : 'overflowY'];
      if (['auto', 'scroll', 'hidden', 'clip'].includes(o)) return { node: n, scrolls: o === 'auto' || o === 'scroll' };
      if (st.position === 'fixed') return null;
      if (st.position === 'absolute') skipStatic = true;
    }
    return null;
  };

  const ownText = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent.trim()).join(' ').trim();
  // Where the element's own text is drawn (its line boxes), not its padding box: an h1 whose padding
  // runs past a clipping header still shows all its letters.
  const textBox = (el) => {
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (const n of el.childNodes) {
      if (n.nodeType !== Node.TEXT_NODE || !n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width === 0 || r.height === 0) continue;
        box.left = Math.min(box.left, r.left);
        box.top = Math.min(box.top, r.top);
        box.right = Math.max(box.right, r.right);
        box.bottom = Math.max(box.bottom, r.bottom);
      }
    }
    return box.left === Infinity ? null : box;
  };
  const all = Array.from(document.body.querySelectorAll('*')).filter(visible);
  const split = (items) => ({ content: items.filter((i) => !i.chrome), chrome: items.filter((i) => i.chrome) });

  // Boxes sticking out past a screen edge (not inside a clipping or scrolling ancestor).
  const offenders = all.filter((el) => {
    const r = el.getBoundingClientRect();
    return (r.right > width + 1 || r.left < -1) && !clipper(el, 'x') && !pinned(el);
  });
  const offenderSet = new Set(offenders);
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { element: path(el), chrome: inChrome(el), left: round(r.left), right: round(r.right), width: round(r.width), cssWidth: getComputedStyle(el).width };
  };
  const hasOffenderAncestor = (el) => {
    for (let n = el.parentElement; n; n = n.parentElement) if (offenderSet.has(n)) return true;
    return false;
  };
  const outermost = offenders.filter((el) => !hasOffenderAncestor(el)).map(box);
  const deepest = offenders.filter((el) => !offenders.some((o) => o !== el && el.contains(o))).map(box);
  // A page wider than the phone is shown zoomed out to fit (or scrolls sideways), so text and tap
  // targets look this much smaller on the device than their CSS size.
  const fitScale = Math.min(1, round((100 * width) / document.documentElement.scrollWidth) / 100);

  // Text cut off: a text box reaching past the edge of an ancestor that hides overflow (worse than
  // visible overflow: the words are gone), sideways or vertically (e.g. a fixed-height name row slicing
  // the second line). Scrolling ancestors are listed apart: reachable, but a scroll inside the page.
  // Self-clipped text is listed per element; text hidden by an ancestor is grouped per clipping element
  // and direction (worst element, how many), since one wrapper usually hides a whole column.
  const cutOff = [];
  const cutByAncestor = new Map();
  const sidewaysScroll = new Map();
  const beyond = (t, c, axis) => round(axis === 'x' ? Math.max(t.right - c.right, c.left - t.left) : Math.max(t.bottom - c.bottom, c.top - t.top));
  for (const el of all) {
    const text = ownText(el);
    const t = text ? textBox(el) : null;
    if (!t) continue;
    const own = getComputedStyle(el);
    const self = el.getBoundingClientRect();
    for (const axis of ['x', 'y']) {
      const overflow = axis === 'x' ? own.overflowX : own.overflowY;
      const hidden = beyond(t, self, axis);
      if (['hidden', 'clip'].includes(overflow) && hidden > 1) {
        cutOff.push({ element: path(el), chrome: inChrome(el), direction: axis === 'x' ? 'sideways' : 'vertical', clippedBy: 'itself',
          hiddenPx: hidden, ellipsis: axis === 'x' && own.textOverflow === 'ellipsis', sample: text.slice(0, 50) });
      }
    }
    for (const axis of ['x', 'y']) {
      const clip = clipper(el, axis);
      if (!clip) continue;
      const past = beyond(t, clip.node.getBoundingClientRect(), axis);
      if (past <= 1) continue;
      if (clip.scrolls) {
        if (axis === 'x') sidewaysScroll.set(clip.node, { element: path(clip.node), chrome: inChrome(clip.node), width: round(clip.node.clientWidth), scrollWidth: clip.node.scrollWidth });
        continue;
      }
      const key = `${axis}:${path(clip.node)}`;
      const prev = cutByAncestor.get(key);
      const entry = { element: path(el), chrome: inChrome(el), direction: axis === 'x' ? 'sideways' : 'vertical', clippedBy: path(clip.node),
        hiddenPx: past, elements: (prev?.elements ?? 0) + 1, chars: (prev?.chars ?? 0) + text.length, sample: text.slice(0, 50) };
      if (!prev || past > prev.hiddenPx || (past === prev.hiddenPx && text.length > prev.sample.length)) cutByAncestor.set(key, entry);
      else { prev.elements = entry.elements; prev.chars = entry.chars; }
    }
  }
  cutOff.push(...cutByAncestor.values());

  // Escaping its card: text reaching past an ancestor drawn as a box (border or background), still on
  // screen and not clipped, so it runs over the card's edge. The closest such ancestor it escapes is named.
  const drawnBox = (n) => {
    const st = getComputedStyle(n);
    const bordered = ['Left', 'Right'].some((side) => parseFloat(st[`border${side}Width`]) > 0 && st[`border${side}Style`] !== 'none');
    const filled = st.backgroundImage !== 'none' || !/rgba\(.*,\s*0\)|transparent/.test(st.backgroundColor);
    return bordered || filled;
  };
  const escapes = new Map();
  for (const el of all) {
    const text = ownText(el);
    if (!text) continue;
    // A badge or button drawn as a box shows its whole box; plain text shows only its letters.
    const r = drawnBox(el) ? el.getBoundingClientRect() : textBox(el);
    if (!r) continue;
    let card = null;
    let past = 0;
    // Only boxes inside the nearest sideways clipper: beyond it the text is cut off (reported above).
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const st = getComputedStyle(n);
      if (st.display === 'contents') continue;
      if (['auto', 'scroll', 'hidden', 'clip'].includes(st.overflowX)) break;
      if (!drawnBox(n)) continue;
      const c = n.getBoundingClientRect();
      past = round(Math.max(r.right - c.right, c.left - r.left));
      if (past > 2) { card = n; break; }
    }
    if (!card) continue;
    // One entry per card: its worst text element, and how many escape it.
    const prev = escapes.get(card);
    const count = (prev?.elements ?? 0) + 1;
    const chars = (prev?.chars ?? 0) + text.length;
    if (!prev || past > prev.pastPx || (past === prev.pastPx && text.length > prev.sample.length)) {
      escapes.set(card, { element: path(el), chrome: inChrome(el), card: describe(card), pastPx: past, elements: count, chars, sample: text.slice(0, 50) });
    } else {
      prev.elements = count;
      prev.chars = chars;
    }
  }

  // Narrow columns: block boxes under 200px whose text wraps to 3+ lines while their parent is much wider
  // (side-by-side layout that should stack). Independent of text length, so short test data shows it too.
  const blockish = (el) => ['block', 'flex', 'grid', 'table-cell', 'list-item', 'flow-root', 'inline-block'].includes(getComputedStyle(el).display);
  const narrow = [];
  for (const el of all) {
    const text = (el.textContent ?? '').trim();
    if (text.length < 15 || !blockish(el)) continue;
    const w = el.getBoundingClientRect().width;
    const parent = el.parentElement;
    if (w >= 200 || !parent) continue;
    const pw = parent.getBoundingClientRect().width;
    if (pw < 1.6 * w || pw < 250) continue;
    const st = getComputedStyle(el);
    const lineHeight = parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.2;
    const h = el.getBoundingClientRect().height;
    if (h < 3 * lineHeight) continue;
    // The sibling taking the width: usually the rule to change (a fixed avatar or author column).
    const widest = Array.from(parent.children).filter((c) => c !== el && visible(c))
      .map((c) => ({ c, r: c.getBoundingClientRect() })).sort((a, b) => b.r.width - a.r.width)[0];
    narrow.push({ element: path(el), chrome: inChrome(el), width: round(w), parentWidth: round(pw), lines: round(h / lineHeight), chars: text.length,
      besideIt: widest ? { element: describe(widest.c), width: round(widest.r.width), height: round(widest.r.height), cssWidth: getComputedStyle(widest.c).width } : null,
      sample: text.slice(0, 50) });
  }

  // Text sizes, weighted by characters: CSS size and size as seen on the phone (CSS x fitScale).
  const textStats = (chrome) => {
    const sizes = [];
    for (const el of all) {
      if (inChrome(el) !== chrome) continue;
      const t = ownText(el);
      if (!t) continue;
      sizes.push({ size: parseFloat(getComputedStyle(el).fontSize), n: t.length, element: path(el), sample: t.slice(0, 40) });
    }
    const chars = sizes.reduce((a, s) => a + s.n, 0);
    const share = (pred) => (chars ? round((100 * sizes.filter(pred).reduce((a, s) => a + s.n, 0)) / chars) : 0);
    return {
      chars,
      cssUnder12pxPercent: share((s) => s.size < 12),
      seenUnder12pxPercent: share((s) => s.size * fitScale < 12),
      seenUnder14pxPercent: share((s) => s.size * fitScale < 14),
      // The sizes most of the text uses (with an example element), then the very smallest.
      bySize: Object.values(sizes.reduce((acc, s) => {
        const key = s.size.toFixed(2);
        acc[key] ??= { cssPx: Math.round(s.size * 100) / 100, seenPx: Math.round(s.size * fitScale * 10) / 10, chars: 0, example: s.element, exampleChars: 0 };
        acc[key].chars += s.n;
        if (s.n > acc[key].exampleChars) Object.assign(acc[key], { example: s.element, exampleChars: s.n });
        return acc;
      }, {})).sort((a, b) => b.chars - a.chars).slice(0, 5).map((b) => ({ ...b, percent: chars ? round((100 * b.chars) / chars) : 0 })),
      smallestCss: sizes.filter((s) => s.n >= 3).sort((a, b) => a.size - b.size).slice(0, 3),
    };
  };

  // Tap targets below the WCAG 2.2 minimum (24 px, as seen); count below the 44 px platform guideline.
  const tapStats = (chrome) => {
    const tappable = all.filter((el) => inChrome(el) === chrome
      && el.matches('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [routerlink], [tabindex]:not([tabindex="-1"])'));
    const tiny = [];
    let under44 = 0;
    let inline = 0;
    // WCAG 2.5.8 exempts links inside a sentence: an inline link whose parent also has its own text.
    const inSentence = (el) => getComputedStyle(el).display === 'inline' && !!el.parentElement && !!ownText(el.parentElement);
    for (const el of tappable) {
      if (inSentence(el)) { inline++; continue; }
      const r = el.getBoundingClientRect();
      // Sizes as seen on the phone (CSS px x fitScale), like the thresholds.
      const w = r.width * fitScale;
      const h = r.height * fitScale;
      if (Math.min(w, h) < 44) under44++;
      if (Math.min(w, h) < 24) tiny.push({ element: path(el), seenW: round(w), seenH: round(h), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30) });
    }
    tiny.sort((a, b) => Math.min(a.seenW, a.seenH) - Math.min(b.seenW, b.seenH));
    return { total: tappable.length, inSentence: inline, under24: tiny.length, under44, smallest: tiny.slice(0, 10) };
  };

  const wideMedia = all.filter((el) => el.matches('img, video, iframe, table, pre'))
    .filter((el) => el.getBoundingClientRect().width > width + 1)
    .map((el) => ({ element: path(el), chrome: inChrome(el), width: round(el.getBoundingClientRect().width) }));

  const fixedOffScreen = all.filter((el) => getComputedStyle(el).position === 'fixed').filter((el) => {
    const r = el.getBoundingClientRect();
    return r.right > width + 1 || r.left < -1;
  }).map(box);

  const minContent = (el) => {
    const prev = el.style.width;
    el.style.width = 'min-content';
    const w = round(el.getBoundingClientRect().width);
    el.style.width = prev;
    return w;
  };
  // Requested selectors: the computed layout of the first few matches, to find which rule sizes them.
  const probeResults = probes.map((selector) => ({
    selector,
    matches: Array.from(document.querySelectorAll(selector)).slice(0, 5).map((el) => {
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        element: path(el), visible: visible(el), left: round(r.left), right: round(r.right), width: round(r.width), height: round(r.height),
        parentWidth: el.parentElement ? round(el.parentElement.getBoundingClientRect().width) : null,
        css: { display: st.display, position: st.position, float: st.float, width: st.width, minWidth: st.minWidth, maxWidth: st.maxWidth,
          flex: st.flex, flexDirection: st.flexDirection, flexWrap: st.flexWrap, marginLeft: st.marginLeft, overflowX: st.overflowX,
          fontSize: st.fontSize, whiteSpace: st.whiteSpace, wordBreak: st.wordBreak, overflowWrap: st.overflowWrap,
          height: st.height, maxHeight: st.maxHeight, lineHeight: st.lineHeight, overflowY: st.overflowY },
        // Narrowest the element can get (its longest word or widest child): why min-width:auto stops shrinking.
        minContentWidth: minContent(el),
        // The child that sets that minimum, to probe further down.
        widestChild: (() => {
          const kids = Array.from(el.children).filter(visible).slice(0, 30).map((c) => ({ element: describe(c), minContentWidth: minContent(c) }));
          return kids.sort((a, b) => b.minContentWidth - a.minContentWidth)[0] ?? null;
        })(),
      };
    }),
  }));

  const contentHeading = Array.from(contentRoot?.querySelectorAll('h1, h2, h3, h4, .character-name') ?? [])
    .find((el) => visible(el) && el.textContent.trim());

  return {
    url: location.pathname + location.search,
    contentComponent: contentRoot?.tagName.toLowerCase() ?? null,
    title: document.title,
    heading: contentHeading ? contentHeading.textContent.trim().replace(/\s+/g, ' ').slice(0, 80) : null,
    viewportMeta: document.querySelector('meta[name=viewport]')?.getAttribute('content') ?? null,
    screen: { width, height },
    page: { scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight, screens: round((10 * document.documentElement.scrollHeight) / height) / 10 },
    fitScale,
    // Where the page content starts: chrome above it (header, banners) pushes it down the first screen.
    contentTop: contentRoot ? round(contentRoot.getBoundingClientRect().top + window.scrollY) : null,
    contentTopScreens: contentRoot ? round((10 * (contentRoot.getBoundingClientRect().top + window.scrollY)) / height) / 10 : null,
    overflowing: { count: offenders.length, outermost: split(outermost).content.slice(0, 8), outermostChrome: split(outermost).chrome.slice(0, 5),
      deepest: split(deepest).content.slice(0, 15), deepestChrome: split(deepest).chrome.slice(0, 8) },
    cutOff: split(cutOff.slice(0, 30)),
    escapesCard: split(Array.from(escapes.values()).slice(0, 15)),
    sidewaysScroll: split(Array.from(sidewaysScroll.values()).slice(0, 10)),
    narrowColumns: split(narrow.slice(0, 20)),
    text: { content: textStats(false), chrome: textStats(true) },
    tapTargets: { content: tapStats(false), chrome: tapStats(true) },
    wideMedia,
    fixedOffScreen,
    probes: probeResults,
  };
}

// Long pages give full-page images too tall to read, so also save screen-sized parts: the first three
// screens, then evenly spaced ones down to the last screen, at most MAX_TILES in all.
const MAX_TILES = 8;
async function saveTiles(tab, dir, phoneName) {
  const { pageWidth, pageHeight, screen } = await tab.evaluate(() => ({
    pageWidth: document.documentElement.scrollWidth,
    pageHeight: document.documentElement.scrollHeight,
    screen: document.documentElement.clientHeight,
  }));
  const screens = Math.ceil(pageHeight / screen);
  if (screens <= 1) return 0;
  const picks = new Set([0, 1, 2].filter((i) => i < screens));
  const rest = MAX_TILES - picks.size;
  for (let k = 1; k <= rest && screens > 3; k++) picks.add(Math.min(screens - 1, Math.round(2 + (k * (screens - 3)) / rest)));
  let n = 0;
  for (const i of Array.from(picks).sort((a, b) => a - b)) {
    const y = Math.min(i * screen, pageHeight - screen);
    await tab.screenshot({ path: join(dir, `${phoneName}-tile-${String(i + 1).padStart(2, '0')}.png`), fullPage: true, clip: { x: 0, y, width: pageWidth, height: screen } });
    n++;
  }
  return n;
}

async function capturePage(context, opts, page, phone) {
  const tab = await context.newPage();
  const dir = join(opts.out, page.name);
  mkdirSync(dir, { recursive: true });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  const response = await tab.goto(new URL(page.path, opts.base).href, { waitUntil: 'domcontentloaded' });
  // The app keeps a WebSocket open, so wait for idle HTTP with a cap, then for late renders.
  await tab.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await tab.waitForTimeout(1_000);
  const metrics = await tab.evaluate(collectMetrics, { probes: opts.probes });
  let tiles = 0;
  if (opts.screenshots) {
    await tab.screenshot({ path: join(dir, `${phone.name}-screen.png`) });
    await tab.screenshot({ path: join(dir, `${phone.name}-full.png`), fullPage: true });
    tiles = await saveTiles(tab, dir, phone.name);
  }
  await tab.close();
  return { phone: phone.name, status: response?.status() ?? null, errors, tiles, ...metrics };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  mkdirSync(opts.out, { recursive: true });
  const results = {};
  const phones = PHONES.filter((p) => !opts.phones || opts.phones.includes(p.name));
  for (const phone of phones) {
    const browser = await phone.engine.launch();
    const context = await browser.newContext({ ...phone.device, ...(opts.state ? { storageState: opts.state } : {}) });
    for (const page of opts.pages) {
      results[page.name] ??= { path: page.path, base: opts.base, viewer: opts.state ? opts.state : 'guest', phones: [] };
      try {
        results[page.name].phones.push(await capturePage(context, opts, page, phone));
      } catch (e) {
        results[page.name].phones.push({ phone: phone.name, failed: String(e.message).slice(0, 300) });
      }
    }
    await browser.close();
  }
  writeFileSync(join(opts.out, 'metrics.json'), JSON.stringify(results, null, 2));
  console.log(`wrote ${join(opts.out, 'metrics.json')} for ${opts.pages.length} page(s) x ${phones.length} phone(s)`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
