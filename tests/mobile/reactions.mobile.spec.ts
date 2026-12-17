import { expect, Locator, Page, test, TestInfo } from '@playwright/test';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { requireId } from './helpers/session';
import { expectInViewport, expectNothingSticksOut, expectTappable, scrollToScreenCenter } from './helpers/viewport';

// Reaction picker and "who reacted" tooltip on a topic page.
// E2E_TOPIC_ID: a topic the test user can read, with a post by someone else and active reactions.
// Projects share one test user and one topic, so each project uses its own slice of the reactions,
// and the tests in this file run one after another (a failure does not skip the rest).
// Across projects, each test also holds a lock while it runs: another phone adding or removing its
// chips on the same post reflows it by hundreds of pixels in the narrow post column, which moves the
// "+" off screen and closes an open picker.
test.describe.configure({ mode: 'default' });

const lockPath = (testInfo: TestInfo) => join(testInfo.project.outputDir, 'reactions-topic.lock');
const STALE_LOCK_MS = 60_000; // left behind by a crashed worker

async function lockTopic(testInfo: TestInfo): Promise<void> {
  const lock = lockPath(testInfo);
  mkdirSync(testInfo.project.outputDir, { recursive: true });
  for (;;) {
    try {
      mkdirSync(lock); // atomic: fails with EEXIST while another worker holds it
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    try {
      if (Date.now() - statSync(lock).mtimeMs > STALE_LOCK_MS) rmSync(lock, { recursive: true, force: true });
    } catch { /* released meanwhile */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

test.beforeEach(async ({}, testInfo) => {
  await lockTopic(testInfo);
});

// Each project and each test reacts with its own reactions, so no two tests can add or remove the same one.
const PROJECT_OFFSET: Record<string, number> = { 'pixel-7': 0, 'iphone-13': 10, 'narrow-360': 20 };
const SLICE = { pushedRight: 0, tooltip: 6, remove: 7, rightEdge: 8, userPosts: 9 }; // pushedRight uses 6: 0..5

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

// Reacts to a post by someone else (the topic's first such post, or with `newest` the latest one) with
// this project's slice of the active reactions; returns their image file names.
async function react(page: Page, topicId: string, count: number, offset: number, newest = false): Promise<string[]> {
  const me = await page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}').id);
  const { posts } = await api<{ posts: { id: number; author_user_id: number }[] }>(page, `topic-posts/${topicId}?page=1`);
  const others = posts.filter(p => p.author_user_id !== me);
  const post = newest ? others[others.length - 1] : others[0];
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

test.afterEach(async ({ page }, testInfo) => {
  try {
    for (const item of added.splice(0)) {
      await api(page, 'post-reaction/delete', item);
    }
  } finally {
    rmSync(lockPath(testInfo), { recursive: true, force: true });
  }
});

async function openTopic(page: Page, topicId: string): Promise<Locator> {
  await page.goto(`/viewtopic/${topicId}`, { waitUntil: 'networkidle' });
  const addButton = page.locator('.reaction-add-btn').first();
  test.skip(await addButton.count() === 0, 'No post by another user in E2E_TOPIC_ID');
  return addButton;
}

async function openPicker(addButton: Locator): Promise<Locator> {
  await scrollToScreenCenter(addButton);
  await addButton.tap();
  const picker = addButton.page().locator('.reaction-picker');
  await expect(picker.locator('.reaction-picker-item').first()).toBeAttached();
  return picker;
}

async function expectPickerFits(picker: Locator): Promise<void> {
  await expectInViewport(picker, { allowInnerScroll: true });
  await expectNothingSticksOut(picker);
  await expectTappable(picker.locator('.reaction-picker-item').first());
  // The last reactions are reached by scrolling inside the picker (scrolling the page closes it).
  await picker.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expectTappable(picker.locator('.reaction-picker-item').last());
}

test('reaction picker fits the screen and closes on outside tap', async ({ page }) => {
  const topicId = requireId('E2E_TOPIC_ID');
  const picker = await openPicker(await openTopic(page, topicId));
  await expectPickerFits(picker);

  await page.locator('.reaction-picker-backdrop').tap({ position: { x: 4, y: 4 } });
  await expect(picker).toBeHidden();
});

test('reaction picker fits when opened from a "+" pushed right by reactions', async ({ page }, testInfo) => {
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  await react(page, topicId, 6, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.pushedRight);

  const picker = await openPicker(await openTopic(page, topicId));
  await expectPickerFits(picker);
});

test('"who reacted" tooltip fits the screen', async ({ page }, testInfo) => {
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  const [url] = await react(page, topicId, 1, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.tooltip);
  await openTopic(page, topicId);

  const chip = chipFor(page, url);
  await scrollToScreenCenter(chip);
  await chip.tap();

  const tooltip = chip.locator('.reaction-tooltip');
  await expectInViewport(tooltip);
  await expectNothingSticksOut(tooltip);
});

test('own reaction can be removed with a tap', async ({ page }, testInfo) => {
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  const [url] = await react(page, topicId, 1, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.remove);
  await openTopic(page, topicId);

  const chip = chipFor(page, url);
  await scrollToScreenCenter(chip);
  await chip.tap();
  const remove = chip.locator('.reaction-remove-btn');
  await expect(remove).toBeVisible({ timeout: 5_000 });
  await expectTappable(remove);
  await remove.tap();
  await expect(chip).toHaveCount(0);
});

test('"who reacted" list stays on screen for a chip near the right edge', async ({ page }, testInfo) => {
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  const offset = PROJECT_OFFSET[testInfo.project.name] ?? 0;
  // Six reactions push the last chip toward the right edge of a phone screen.
  const urls = await react(page, topicId, 6, offset + SLICE.pushedRight);
  urls.push(...await react(page, topicId, 1, offset + SLICE.rightEdge));
  await openTopic(page, topicId);

  const chip = chipFor(page, urls[urls.length - 1]);
  await scrollToScreenCenter(chip);
  await chip.tap();
  const tooltip = chip.locator('.reaction-tooltip');
  await expectInViewport(tooltip);
  await expectNothingSticksOut(tooltip);

  // Tapping elsewhere closes it.
  await page.locator('#pun-main h1').first().tap();
  await expect(tooltip).toBeHidden();
});

test('"who reacted" list opens with a tap on the user posts page', async ({ page }, testInfo) => {
  const topicId = requireId('E2E_TOPIC_ID');
  await page.goto('/');
  // The author's newest post is listed first, so it is not in the page's last screen: with the theme's
  // header overflow, Chromium cannot scroll that last screen into view (max scroll uses the widened viewport).
  const [url] = await react(page, topicId, 1, (PROJECT_OFFSET[testInfo.project.name] ?? 0) + SLICE.userPosts, true);
  const { posts } = await api<{ posts: { id: number; author_user_id: number }[] }>(page, `topic-posts/${topicId}?page=1`);
  const me = await page.evaluate(() => JSON.parse(localStorage.getItem('user') ?? '{}').id);
  const author = posts.find(p => p.author_user_id !== me)!.author_user_id;
  await page.goto(`/profile/${author}/posts`, { waitUntil: 'networkidle' });

  const chip = chipFor(page, url).first();
  await scrollToScreenCenter(chip);
  await chip.tap();
  const tooltip = chip.locator('.reaction-tooltip');
  await expectInViewport(tooltip);
  await expectNothingSticksOut(tooltip);
  await expect(chip.locator('.reaction-remove-btn')).toHaveCount(0);
});
