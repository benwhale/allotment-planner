/** The app without a finger on the glass: with the Tab key, a switch or a screen reader. */
import { expect, type Page, test } from '@playwright/test';
import { heading, openBed, openList, sheet, sheetAtRest } from './helpers';
import { plotFrom } from './things';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

test.beforeEach(({ page }) => plotFrom(page, () => {}, {}, new Date('2027-06-14T09:30Z')));

/** What has the focus, and whether something lies over its foot, once the page has followed. */
const focused = (page: Page) =>
  page.evaluate(async () => {
    // WebKit scrolls to it with the next frame.
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const has = document.activeElement?.closest('label') ?? document.activeElement;
    // The slider in a strip of the year lets fingers through to the strip that it is in.
    const el = has && getComputedStyle(has).pointerEvents === 'none' ? has.parentElement : has;
    if (!el || el === document.body) return { name: null, isCovered: false };
    const { left, width, bottom } = el.getBoundingClientRect();
    const top = document.elementFromPoint(left + width / 2, bottom - 3);
    const name = `${el.tagName} ${el.textContent} ${Math.round(bottom + window.scrollY)}`;
    return { name, isCovered: !top || !el.contains(top) };
  });

for (const [path, title, last] of [
  ['plan', 'Plan', /^Free ground/],
  ['today', 'Today', /^Log something/],
] as const) {
  test(`what the Tab key comes to on ${title} is in sight`, async ({ page }) => {
    await page.goto(`./#/${path}`);
    await expect(heading(page, title)).toBeVisible();
    await expect(page.getByRole('button', { name: last })).toBeVisible();
    const seen = new Set<string>();
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Tab');
      const { name, isCovered } = await focused(page);
      expect(isCovered, `${name} is covered`).toBe(false);
      if (name) seen.add(name);
    }
    expect(seen.size).toBeGreaterThan(8);
  });
}

test('a button that is always in sight does not move the page', async ({ page }) => {
  await page.goto('./#/today');
  const log = page.getByRole('button', { name: /^Log something/ });
  await expect(log).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 100));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(100);
  await log.evaluate((el) => el.focus());
  await focused(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(100);
});

test('a new page starts at its title, also from a sheet and going back', async ({ page }) => {
  await page.goto('./#/plan');
  await page.getByRole('link', { name: 'Settings' }).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Settings')).toBeFocused();
  await page.goBack();
  await expect(heading(page, 'Plan')).toBeFocused();

  await openList(page);
  await openBed(page, 1);
  // What is further down can have the focus once the sheet is up.
  await sheet(page).getByRole('button', { name: 'Show more' }).press('Enter');
  await sheetAtRest(page);
  const growing = sheet(page).getByRole('list', { name: 'Growing now and next' });
  await growing.getByRole('button').first().press('Enter');
  await expect(page).toHaveURL(/#\/planting\//);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('text at twice its size is not cut off at the side', async ({ page }) => {
  // Each with a part that comes late.
  for (const [path, part] of [
    ['today', 'Needs water'],
    ['settings', 'Who you grow for'],
    ['plan', 'Your plan for 2027'],
  ] as const) {
    await page.goto(`./#/${path}`);
    await expect(page.getByRole('heading', { name: part })).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(over, path).toBeLessThanOrEqual(0);
  }
});
