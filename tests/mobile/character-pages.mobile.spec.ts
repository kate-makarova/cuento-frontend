import { expect, Locator, Page, test } from '@playwright/test';
import { requireId } from './helpers/session';
import { expectNothingSticksOut } from './helpers/viewport';

// Phone layout of the character page and the character's sheet topic (the block at the end of
// public/main_style.css): the sheet header stacks, the scenes table stacks, posts put the author above
// the text. Needs E2E_CHARACTER_ID and E2E_CHARACTER_TOPIC_ID (that character's sheet topic, with a post).

const SUBPIXEL = 1;

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b, 'element has no box').not.toBeNull();
  return b!;
}

async function expectSheetHeaderStacked(page: Page): Promise<void> {
  const header = page.locator('.character-sheet-header').first();
  await expect(header).toBeVisible();
  await expectNothingSticksOut(header);

  const headerBox = await box(header);
  const info = await box(header.locator('.character-sheet-info'));
  // The fields take the header's width instead of a column beside the avatar.
  expect(info.width, 'fields column is squeezed beside the avatar').toBeGreaterThan(headerBox.width * 0.8);

  const avatar = header.locator('.character-sheet-avatar');
  if (await avatar.count()) {
    const avatarBox = await box(avatar);
    expect(avatarBox.y + avatarBox.height, 'avatar is not above the fields').toBeLessThanOrEqual(info.y + SUBPIXEL);
  }
}

test('character page: sheet header and scenes table stack', async ({ page }) => {
  const characterId = requireId('E2E_CHARACTER_ID');
  await page.goto(`/character/${characterId}`);
  await expectSheetHeaderStacked(page);

  const rows = page.locator('#pun-character .main tbody tr');
  test.skip((await page.locator('#pun-character .main td.tc2').count()) === 0, 'the character has no scenes');
  const row = rows.first();
  const name = await box(row.locator('td.tcl'));
  for (const cell of ['td.tc2', 'td.tcr']) {
    const b = await box(row.locator(cell));
    expect(b.y, `${cell} is not under the scene name`).toBeGreaterThanOrEqual(name.y + name.height - SUBPIXEL);
    expect(b.width, `${cell} is a narrow column`).toBeGreaterThan(name.width * 0.9);
  }
  await expectNothingSticksOut(page.locator('#pun-character .main table'));
});

test('character topic: sheet header stacks and posts show the author above the text', async ({ page }) => {
  const topicId = requireId('E2E_CHARACTER_TOPIC_ID');
  await page.goto(`/viewtopic/${topicId}`);
  await expectSheetHeaderStacked(page);

  const post = page.locator('.post').first();
  const title = await box(post.locator('h3'));
  const author = await box(post.locator('.post-author'));
  const body = await box(post.locator('.post-body'));
  const main = await box(post.locator('.post-main'));

  expect(author.y, 'author block overlaps the post title row').toBeGreaterThanOrEqual(title.y + title.height - SUBPIXEL);
  expect(body.y, 'post text is beside the author block').toBeGreaterThanOrEqual(author.y + author.height - SUBPIXEL);
  expect(body.width, 'post text is a narrow column').toBeGreaterThan(main.width * 0.8);
  await expectNothingSticksOut(post);
});

test.describe('wider screens keep the side-by-side layout', () => {
  test.use({ viewport: { width: 800, height: 900 } });

  test('character topic posts at 800px', async ({ page }) => {
    const topicId = requireId('E2E_CHARACTER_TOPIC_ID');
    await page.goto(`/viewtopic/${topicId}`);
    const post = page.locator('.post').first();
    const author = await box(post.locator('.post-author'));
    const body = await box(post.locator('.post-body'));
    expect(body.x, 'post text is no longer beside the author block').toBeGreaterThanOrEqual(author.x + author.width - SUBPIXEL);
  });
});
