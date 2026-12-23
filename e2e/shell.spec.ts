import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

const tab = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true });
const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name });
const sheet = (page: Page) => page.getByRole('dialog').filter({ has: page.getByLabel('Close') });
const beds = (page: Page) => page.getByRole('list', { name: 'Beds' }).getByRole('button');
/** The Plot tab starts as a map. Its list stays open until the app is loaded again. */
const openList = async (page: Page) => {
  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Show as a list' }).click();
};

test('first run has the starter plot, and four tabs that work', async ({ page }) => {
  await page.goto('./');
  for (const name of ['Today', 'Plan', 'Journal']) {
    await tab(page, name).click();
    await expect(heading(page, name)).toBeVisible();
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
  }
  await tab(page, 'Plot').click();
  await page.getByRole('button', { name: 'Show as a list' }).click();
  await expect(beds(page).first()).toBeVisible();
  const count = await beds(page).count();
  expect(count).toBeGreaterThan(5);

  await page.reload();
  await page.getByRole('button', { name: 'Show as a list' }).click();
  await expect(beds(page)).toHaveCount(count);
});

test('the sheet opens, grows, and closes with Back', async ({ page }) => {
  await openList(page);
  await beds(page).first().click();
  await expect(sheet(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/plot\/bed\//);

  const more = page.getByRole('button', { name: 'Show more' });
  const top = async () => (await sheet(page).boundingBox())?.y ?? 0;
  const { height } = page.viewportSize() ?? { height: 0 };
  let peekTop = height;
  await expect
    .poll(async () => {
      const before = peekTop;
      peekTop = await top();
      return peekTop < height - 40 && peekTop === before; // up, and at rest
    })
    .toBe(true);
  await more.click();
  await expect.poll(top).toBeLessThan(peekTop - 50);
  await more.click();
  await expect.poll(top).toBeLessThan(60);
  await page.getByRole('button', { name: 'Make smaller' }).click();
  await expect.poll(top).toBeGreaterThan(peekTop - 5);

  // The page behind stays usable: another bed takes over the sheet, and Back goes to the first.
  await beds(page).nth(1).click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 1' })).toBeVisible();
  await page.goBack();
  await expect(sheet(page).getByRole('heading', { name: 'Fruit bed' })).toBeVisible();

  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
});

test('on a wide screen the sheet is a panel beside the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openList(page);
  await beds(page).first().click();
  const panel = page.getByRole('complementary', { name: 'Fruit bed' });
  const left = (await panel.boundingBox())?.x ?? 0;
  const row = await beds(page).first().boundingBox();
  expect((row?.x ?? 0) + (row?.width ?? 0)).toBeLessThan(left);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('an address for something deleted closes the sheet', async ({ page }) => {
  await page.goto('./#/plot/bed/nothing');
  await expect(page).toHaveURL(/#\/plot$/);
  await expect(sheet(page)).toBeHidden();
});

test('a feature folder alone adds a route, a card, and parts of the sheet', async ({ page }) => {
  await page.goto('./#/today');
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(page.getByText('Example card')).toHaveCount(0);

  await page.goto('./#/dev/gallery');
  await page.getByRole('switch', { name: 'Show the example feature' }).click();
  await expect(page.getByRole('switch', { name: 'Show the example feature' })).toBeChecked();
  await page.goto('./#/example');
  await expect(heading(page, 'Example')).toBeVisible();
  await page.goto('./#/today');
  await expect(page.getByText('Example card')).toBeVisible();

  await openList(page);
  await beds(page).first().click();
  await expect(page.getByText('Example peek line')).toBeVisible();
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByText('No example notes.')).toBeVisible();
  await page.getByRole('button', { name: 'Example note', exact: true }).click();
  await page.getByRole('textbox', { name: 'Example note' }).fill('Slugs about');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Slugs about')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('No example notes.')).toBeVisible();
});

test('a backup brings everything back on a new phone', async ({ page, browser, baseURL }) => {
  await openList(page);
  await beds(page).first().click();
  await page.getByRole('button', { name: 'Show more' }).click();
  await page.getByRole('button', { name: 'It’s right' }).click();
  await expect(page.getByText('Marked as right')).toBeVisible();
  await page.goto('./#/plot');
  await expect(beds(page).first()).not.toContainText('Check me');
  const confirmed = await beds(page).allInnerTexts();

  await page.goto('./#/settings');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toMatch(/^allotment-backup-\d{4}-\d\d-\d\d\.json$/);
  const contents = await readFile(await file.path());
  await expect(page.getByText('Last backup just now.')).toBeVisible();

  const phone = await browser.newContext({ baseURL });
  const fresh = await phone.newPage();
  await openList(fresh);
  await expect(beds(fresh).first()).toContainText('Check me');
  await fresh.goto('./#/settings');
  const choose = async (name: string, buffer: Buffer) =>
    fresh.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer });
  await choose('holiday.json', Buffer.from('{"a":1}'));
  await expect(fresh.getByText('That file isn’t a backup from this app.')).toBeVisible();

  await choose('backup.json', contents);
  await fresh.getByRole('button', { name: 'Replace with backup' }).click();
  await expect(fresh.getByText('Backup restored')).toBeVisible();
  await fresh.goto('./#/plot');
  await expect(beds(fresh).first()).toBeVisible();
  expect(await beds(fresh).allInnerTexts()).toEqual(confirmed);
  await phone.close();
});

test('the theme is kept and is right before the app starts', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByRole('radio', { name: 'Bright sun' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sun');
  await page.route('**/*.js', (route) => route.abort());
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sun');
});

test.describe('location', () => {
  test('can be found by name, saved and undone', async ({ page }) => {
    await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
      route.fulfill({
        json: {
          results: [{ id: 1, name: 'Madeup', latitude: 50.1, longitude: -1.9, admin1: 'England' }],
        },
      }),
    );
    await page.goto('./#/settings');
    await page.getByRole('searchbox', { name: 'Village or town' }).fill('Madeup');
    await page.getByRole('button', { name: /Madeup/ }).click();
    await expect(page.getByText('50.10, -1.90')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('searchbox', { name: 'Village or town' })).toBeVisible();
  });

  test('copes when the search does not answer', async ({ page }) => {
    await page.route('https://geocoding-api.open-meteo.com/**', (route) => route.abort());
    await page.goto('./#/settings');
    await page.getByRole('searchbox', { name: 'Village or town' }).fill('Madeup');
    await expect(page.getByText(/The search isn’t answering/)).toBeVisible();
    await page.getByRole('button', { name: 'Type coordinates' }).click();
    await page.getByRole('textbox', { name: 'Latitude, longitude' }).fill('50.1, -1.9');
    await page.getByRole('button', { name: 'Use these' }).click();
    await expect(page.getByText('Location saved')).toBeVisible();
  });
});

test('nothing is wider than a phone, and every control is big enough', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['today', 'plot', 'plan', 'journal', 'settings', 'dev/gallery']) {
    await page.goto(`./#/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const found = await page.evaluate(() => {
      const small = [...document.querySelectorAll('button, a[href], input, select')]
        .filter((el) => el.checkVisibility() && !el.closest('p'))
        .map((el) => ({ el, box: (el.closest('label') ?? el).getBoundingClientRect() }))
        .filter(({ box }) => box.width > 1 && (box.height < 47.5 || box.width < 44))
        .map(({ el, box }) => `${el.outerHTML.slice(0, 80)} ${box.width}×${box.height}`);
      return { width: document.documentElement.scrollWidth, small };
    });
    expect(found, path).toEqual({ width: 390, small: [] });
  }
});
