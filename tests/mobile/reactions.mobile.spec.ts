import { expect, Locator, Page, test } from '@playwright/test';
import { requireId } from './helpers/session';
import { expectInViewport, expectNothingSticksOut, expectTappable } from './helpers/viewport';

// Reaction picker and "who reacted" tooltip on a topic page.
// E2E_TOPIC_ID: a topic the test user can read, with a post by someone else and active reactions.
// Projects share one test user and one topic, so each project uses its own slice of the reactions,
// and the tests in this file run one after another (a failure does not skip the rest).
test.describe.configure({ mode: 'default' });

// Each project and each test reacts with its own reactions, so no two tests can add or remove the same one.
const PROJECT_OFFSET: Record<string, number> = { 'pixel-7': 0, 'iphone-13': 10, 'narrow-360': 20 };
const SLICE = { pushedRight: 0, tooltip: 6, remove: 7 }; // pushedRight uses 6: offsets 0..5
// Known bug: .reaction-picker is absolute inside the 26px "+" wrapper, so it shrinks to its 120px
// min-width and, with many reactions, becomes a tall column opening upward past the top of the screen
// (70 reactions: ~134x874px, top at -341px) without scrolling; at 360px it also passes the right edge.
const PICKER_BUG = 'Reaction picker shrinks to min-width and runs off the top of the screen';

interface Reacted { post_id: number; reaction_id: number }
const added: Reacted[] = [];

// Calls the API as the logged-in test user (same proxy and token the app uses).
function api<T>(page: Page, path: string, body?: unknown): Promise<T> {
  return page.evaluate(async ([p, b]) => {
    const res = await fetch(`/api/${p}`, {
      method: b === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('access_token')}` },
      body: b === undefined ? undefined : JSON.stringify(b),
    });
    if (!res.ok) throw new Error(`${p}: ${res.status} ${await res.text()}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }, [path, body] as const) as Promise<T>;
}

// Reacts to the first post by someone else with this project's slice of the active reactions;
// returns their image file names.
async function react(page: Page, topicId: string, count: number, offset: number): Promise<string[]> {
  const me = await page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}').id);
  const { posts } = await api<{ posts: { id: number; author_user_id: number }[] }>(page, `topic-posts/${topicId}?page=1`);
  const post = posts.find(p => p.author_user_id !== me);
  test.skip(!post, 'No post by another user in E2E_TOPIC_ID');
  const reactions = await api<{ id: number; url: string }[]>(page, 'reaction/list/active');
  const picked = reactions.slice(offset, offset + count);
  for (const r of picked) {
    const item = { post_id: post!.id, reaction_id: r.id };
    await api(page, 'post-reaction/create', item);
    added.push(item);
  }
  return picked.map(r => r.url);
}

// The chip of one reaction, found by its image: other projects' tests react to the same post.
const chipFor = (page: Page, url: string) => page.locator(`.reaction-chip:has(img[src="/reactions/${url}"])`);

test.afterEach(async ({ page }) => {
  for (const item of added.splice(0)) {
    await api(page, 'post-reaction/delete', item);
  }
});

async function openTopic(page: Page, topicId: string): Promise<Locator> {
  await page.goto(`/viewtopic/${topicId}`, { waitUntil: 'networkidle' });
  const addButton = page.locator('.reaction-add-btn').first();
  test.skip(await addButton.count() === 0, 'No post by another user in E2E_TOPIC_ID');
  return addButton;
}

async function openPicker(addButton: Locator): Promise<Locator> {
  await addButton.scrollIntoViewIfNeeded();
  await addButton.tap();
  const picker = addButton.page().locator('.reaction-picker');
  await expect(picker.locator('.reaction-picker-item').first()).toBeAttached();
  return picker;
}

async function expectPickerFits(picker: Locator): Promise<void> {
  await expectInViewport(picker, { allowInnerScroll: true });
  await expectNothingSticksOut(picker);
  await expectTappable(picker.locator('.reaction-picker-item').first());
  await expectTappable(picker.locator('.reaction-picker-item').last());
}

test('reaction picker fits the screen and closes on outside tap', async ({ page }) => {
  test.fail(true, PICKER_BUG);
  const topicId = requireId('E2E_TOPIC_ID');
  const picker = await openPicker(await openTopic(page, topicId));
  await expectPickerFits(picker);

  await page.locator('.reaction-picker-backdrop').tap({ position: { x: 4, y: 4 } });
  await expect(picker).toBeHidden();
});

test('reaction picker fits when opened from a "+" pushed right by reactions', async ({ page }, testInfo) => {
  test.fail(true, PICKER_BUG);
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  await react(page, topicId, 6, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.pushedRight);

  const picker = await openPicker(await openTopic(page, topicId));
  await expectPickerFits(picker);
});

// Known bug: the "who reacted" list and the remove × show only on .reaction-chip:hover. WebKit (iOS)
// gives :hover on tap only to elements with a click handler, and the chip has none, so on an iPhone
// neither appears.
const HOVER_ONLY_BUG = 'Reaction chip tooltip and remove button need :hover, which a tap does not give in WebKit';

test('"who reacted" tooltip fits the screen', async ({ page, browserName }, testInfo) => {
  test.fail(browserName === 'webkit', HOVER_ONLY_BUG);
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  const [url] = await react(page, topicId, 1, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.tooltip);
  await openTopic(page, topicId);

  const chip = chipFor(page, url);
  await chip.scrollIntoViewIfNeeded();
  await chip.tap();

  const tooltip = chip.locator('.reaction-tooltip');
  await expectInViewport(tooltip);
  await expectNothingSticksOut(tooltip);
});

test('own reaction can be removed with a tap', async ({ page, browserName }, testInfo) => {
  test.fail(browserName === 'webkit', HOVER_ONLY_BUG);
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  const [url] = await react(page, topicId, 1, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.remove);
  await openTopic(page, topicId);

  const chip = chipFor(page, url);
  await chip.scrollIntoViewIfNeeded();
  await chip.tap();
  const remove = chip.locator('.reaction-remove-btn');
  // Fail fast (not a 30s timeout) when the button never shows: test.fail expects a failure, not a timeout.
  await expect(remove).toBeVisible({ timeout: 5_000 });
  await expectTappable(remove);
  await remove.tap();
  await expect(chip).toHaveCount(0);
});
