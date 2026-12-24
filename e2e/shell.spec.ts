import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { beds, heading, openList, sheet, showExamples, tab } from './helpers';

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

const top = async (page: Page) => Math.round((await sheet(page).boundingBox())?.y ?? 0);

/** The same once the sheet has come up and stopped moving. */
async function restingTop(page: Page): Promise<number> {
  const { height } = page.viewportSize() ?? { height: 0 };
  let now = height;
  await expect
    .poll(async () => {
      const before = now;
      now = await top(page);
      return now < height - 40 && now === before;
    })
    .toBe(true);
  return now;
}

/**
 * Waits until the sheet has stopped. For the last frame of a movement, WebKit takes the sheet to be
 * where the movement began, so that a press then lands on the page behind it.
 */
const settled = (page: Page) =>
  sheet(page).evaluate(async (el) => {
    await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
    await new Promise(requestAnimationFrame);
  });

/** Drags the sheet by its header: as fast as it goes for a flick, or over some time. */
async function pull(page: Page, by: number, ms = 0) {
  await settled(page);
  const box = await sheet(page).boundingBox();
  if (!box) throw new Error('No sheet');
  const [x, y] = [box.x + 120, box.y + 30];
  const steps = ms ? Math.round(ms / 25) : 4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x, y + (by * i) / steps);
    if (ms) await page.waitForTimeout(ms / steps);
  }
  await page.mouse.up();
}

test('the sheet opens, grows, and closes with Back', async ({ page }) => {
  await openList(page);
  await beds(page).first().click();
  await expect(sheet(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/plot\/bed\//);

  const more = page.getByRole('button', { name: 'Show more' });
  const peek = await restingTop(page);
  await more.click();
  await expect.poll(() => top(page)).toBeLessThan(peek - 50);
  await more.click();
  await expect.poll(() => top(page)).toBeLessThan(60);
  await page.getByRole('button', { name: 'Make smaller' }).click();
  await expect.poll(() => top(page)).toBe(peek);
  await sheet(page).getByRole('heading', { name: 'Fruit bed' }).click();
  await expect.poll(() => top(page)).toBeLessThan(peek - 50);

  // The page behind stays usable: another bed takes over the sheet, at the same height.
  const half = await restingTop(page);
  await beds(page).nth(1).click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 1' })).toBeVisible();
  expect(await restingTop(page)).toBe(half);
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
});

test('a flick or a drag moves the sheet one height at a time', async ({ page }) => {
  await openList(page);
  await beds(page).first().click();
  await expect(sheet(page)).toBeVisible();
  const peek = await restingTop(page);
  const { height } = page.viewportSize() ?? { height: 0 };
  const isHalf = () =>
    expect.poll(async () => Math.abs((await top(page)) - height / 2)).toBeLessThan(3);
  const isFull = () => expect.poll(() => top(page)).toBeLessThan(60);

  await pull(page, -100);
  await isHalf();
  await pull(page, -100);
  await isFull();
  await pull(page, 100);
  await isHalf();
  await pull(page, -height * 0.4, 700);
  await isFull();
  await pull(page, height * 0.4, 700);
  await isHalf();
  await pull(page, 100);
  await expect.poll(() => top(page)).toBe(peek);
  await pull(page, 50);
  await expect(sheet(page)).toBeHidden();
});

test('closing sheets with the cross leaves nothing to go back through', async ({ page }) => {
  await page.goto('./#/today');
  await tab(page, 'Plot').click();
  await page.getByRole('button', { name: 'Show as a list' }).click();
  for (const i of [0, 1, 2]) {
    await beds(page).nth(i).click();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toBeHidden();
  }
  // Going forward to a sheet that was closed brings it back, and it closes again.
  await page.goForward();
  await expect(sheet(page)).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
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
  await showExamples(page);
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

test('the choices of an action survive a reload, and Back leads to the sheet', async ({
  page,
  hasTouch,
}) => {
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await openList(page);
  await beds(page).first().click();
  await page.getByRole('button', { name: 'Show more' }).click();
  await page.getByRole('button', { name: 'Example note', exact: true }).click();
  await page.reload();
  const field = page.getByRole('textbox', { name: 'Example note' });
  await expect(field).toBeInViewport();
  const half = await restingTop(page);
  // Typing needs the room above the keyboard. Afterwards the plot comes back into view.
  if (hasTouch) await field.tap();
  else await field.click();
  await expect.poll(() => top(page)).toBeLessThan(60);
  await field.fill('Still here');

  await page.goBack();
  await expect(field).toBeHidden();
  await expect(sheet(page).getByRole('heading', { name: 'Fruit bed' })).toBeVisible();
  await expect.poll(() => top(page)).toBe(half);

  // With a keyboard, the focus stays on the action both ways.
  const button = page.getByRole('button', { name: 'Example note', exact: true });
  await button.press('Enter');
  await expect(field).toBeVisible();
  await expect(button).toBeFocused();
  await button.press('Enter');
  await expect(field).toBeHidden();
  await expect(button).toBeFocused();

  // Another bed takes the place of the sheet and its action, so Back closes that one too.
  await button.click();
  await page.getByRole('button', { name: 'Show as a list' }).click(); // a map since the reload
  await beds(page).nth(1).click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 1' })).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
  await page.goBack();
  await expect(heading(page, 'Gallery')).toBeVisible();
});

test('the sheet stays on the screen when the phone is turned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openList(page);
  await beds(page).first().click();
  await expect(sheet(page)).toBeVisible();
  const cross = sheet(page).getByRole('button', { name: 'Close' });
  for (const [width, height] of [
    [844, 390],
    [390, 844],
    [390, 640],
    [390, 780],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(cross).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => height - (await top(page))).toBeLessThan(200);
  }
});

test('a failure that nothing handled is not silent', async ({ page }) => {
  await page.goto('./#/today');
  await expect(heading(page, 'Today')).toBeVisible();
  await page.evaluate(() => void Promise.reject(new Error('Disk full')));
  await expect(page.getByText('That didn’t work')).toBeVisible();
});

test('opens even when the browser never answers about storage', async ({ page }) => {
  await page.addInitScript(() => {
    if (navigator.storage) navigator.storage.persist = () => new Promise(() => {});
  });
  await page.goto('./#/today');
  await expect(heading(page, 'Today')).toBeVisible();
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

  // Saving first, as the dialog suggests, shows a toast. It must not cover the dialog's buttons.
  await fresh.getByRole('button', { name: 'Save a backup' }).click();
  await expect(fresh.getByText('Backup saved')).toBeVisible();
  await choose('backup.json', contents);
  await fresh.getByRole('button', { name: 'Cancel' }).click({ trial: true, timeout: 2000 });
  await fresh.getByRole('button', { name: 'Replace with backup' }).click({ timeout: 2000 });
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

  test('a slow position fix does not overrule a town chosen meanwhile', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (found) => {
        const coords = { latitude: 51.5, longitude: -1.5 };
        setTimeout(() => found({ coords } as GeolocationPosition), 1200);
      };
    });
    // The longest place name in Britain also has to fit.
    const name = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch';
    await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
      route.fulfill({ json: { results: [{ id: 1, name, latitude: 50.1, longitude: -1.9 }] } }),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./#/settings');
    await page.getByRole('button', { name: 'I’m at the plot now' }).click();
    await page.getByRole('searchbox', { name: 'Village or town' }).fill('Llanfair');
    await page.getByRole('button', { name }).click();
    await expect(page.getByText('50.10, -1.90')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByText('50.10, -1.90')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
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
  const paths = ['today', 'plan', 'journal', 'settings', 'dev/gallery', 'plot', 'list', 'sheet'];
  for (const path of paths) {
    if (path === 'list') await openList(page);
    else if (path === 'sheet') await beds(page).first().click();
    else await page.goto(`./#/${path}`);
    await expect(
      page.getByRole('heading', { level: path === 'sheet' ? 2 : 1 }).first(),
    ).toBeVisible();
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

test('a mode’s buttons stay in reach under a sheet of any height', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  await page.getByRole('button', { name: 'Mode', exact: true }).click();
  const bar = page.getByRole('group', { name: 'A mode' });
  await expect(page.getByRole('heading', { level: 1, name: 'A mode' })).toBeVisible();
  await bar.getByRole('button', { name: 'Add' }).click();
  await expect(sheet(page)).toBeVisible();
  const top = (await bar.boundingBox())?.y ?? 0;
  for (const next of ['Show more', 'Make smaller']) {
    await page.getByRole('button', { name: next }).click();
    // The end of the sheet is behind the bar, so its header must be clear above it.
    const heading = page.getByRole('heading', { name: 'A sheet' });
    await expect
      .poll(async () => {
        const box = await heading.boundingBox();
        return box !== null && box.y > 0 && box.y + box.height < top;
      })
      .toBe(true);
    // Not covered: a press on each of them arrives.
    await bar.getByRole('button', { name: 'Undo' }).click({ trial: true });
    await bar.getByRole('button', { name: 'Done' }).click({ trial: true });
  }
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  // A toast stays clear of them too, on a screen that has no tabs.
  await page.getByRole('button', { name: 'Toast', exact: true }).click();
  const toast = page.getByRole('dialog', { name: 'Watered 3 beds' });
  await expect
    .poll(async () => {
      const box = await toast.boundingBox();
      return box !== null && box.y + box.height < top;
    })
    .toBe(true);
  await bar.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Gallery' })).toBeVisible();
});

test('a mode’s buttons fit on the narrowest phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/dev/gallery');
  await page.getByRole('button', { name: 'Mode', exact: true }).click();
  const buttons = page.getByRole('group', { name: 'A mode' }).getByRole('button');
  const boxes = await buttons.evaluateAll((all) =>
    all.map((b) => ({
      ...b.getBoundingClientRect().toJSON(),
      over: b.scrollWidth - b.clientWidth,
    })),
  );
  expect(boxes).toHaveLength(4);
  for (const [i, box] of boxes.entries()) {
    expect(box.left - (boxes[i - 1]?.right ?? 0)).toBeGreaterThanOrEqual(12);
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(box.over).toBeLessThanOrEqual(0);
  }
  expect(boxes.at(-1)?.right).toBeLessThanOrEqual(320 - 12);
});

test('the water chart fits a narrow phone with its figures whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('./#/dev/gallery');
  const chart = page.getByRole('img', { name: 'A bed’s water over a fortnight' }).first();
  await expect(chart).toBeVisible();
  const found = await chart.evaluate((el) => {
    const figures = [...el.querySelectorAll('span')].filter((s) => /^\d+$/.test(s.innerHTML));
    const lines = (figure: Element) => {
      const text = document.createRange();
      text.selectNodeContents(figure);
      return text.getClientRects().length;
    };
    return { figures: figures.length, broken: figures.filter((f) => lines(f) > 1).length };
  });
  expect(found).toEqual({ figures: 5, broken: 0 });
});
