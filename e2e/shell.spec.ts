import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import {
  beds,
  heading,
  misfits,
  openBed,
  openList,
  sheet,
  sheetAtRest,
  showExamples,
  showList,
  tab,
} from './helpers';

// The sheet's movement is part of what this file tests.
test.use({ reducedMotion: 'no-preference' });

test('there is a plot from the start, and four tabs that work', async ({ page }) => {
  await page.goto('./#/today');
  for (const name of ['Today', 'Plan', 'Journal']) {
    await tab(page, name).click();
    await expect(heading(page, name)).toBeVisible();
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
  }
  await tab(page, 'Plot').click();
  await showList(page);
  await expect(beds(page).first()).toBeVisible();
  const count = await beds(page).count();
  expect(count).toBeGreaterThan(5);

  await page.reload();
  await showList(page);
  await expect(beds(page)).toHaveCount(count);
});

test('the title and the buttons beside it stay in one place from page to page', async ({
  page,
}) => {
  await page.goto('./#/today');
  await expect(heading(page, 'Today')).toBeVisible();
  const cog = page.getByRole('link', { name: 'Settings' });
  const places = async () => ({
    cog: await cog.boundingBox(),
    title: (await heading(page, /./).boundingBox())?.y,
  });
  const first = await places();
  for (const name of ['Plot', 'Plan', 'Journal']) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
    await expect.poll(places).toEqual(first);
  }

  // Only the list has a second line in its title.
  await openList(page);
  await expect(page.locator('header p')).toHaveText(/ by /);
  expect(await places()).toEqual(first);
  await page.getByRole('button', { name: 'Show the map' }).click();
  await expect(page.getByRole('button', { name: 'View options' })).toBeVisible();
  expect(await places()).toEqual(first);
});

const top = async (page: Page) => Math.round((await sheet(page).boundingBox())?.y ?? 0);

/** The same once the sheet has stopped moving. */
async function restingTop(page: Page): Promise<number> {
  await sheetAtRest(page);
  return top(page);
}

/** Drags the sheet by its header, with the mouse. */
async function drag(page: Page, by: number, ms: number) {
  await sheetAtRest(page);
  const box = await sheet(page).boundingBox();
  if (!box) throw new Error('No sheet');
  const [x, y] = [box.x + 120, box.y + 30];
  const steps = Math.round(ms / 25);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x, y + (by * i) / steps);
    await page.waitForTimeout(ms / steps);
  }
  await page.mouse.up();
}

/**
 * Flicks the sheet by its header, in five frames. What makes a flick is its speed, and a slow
 * machine can take so long to pass on the mouse's moves that it gets a drag. So the page makes the
 * events itself, and their times are always those of a phone that keeps up.
 */
async function flick(page: Page, by: number) {
  await sheetAtRest(page);
  await sheet(page)
    .getByRole('heading')
    .first()
    .evaluate(async (el, by) => {
      const { x, y } = el.getBoundingClientRect();
      const start = performance.now();
      const send = async (type: string, frame: number, buttons: number) => {
        const event = new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x + 20,
          clientY: y + 10 + by * Math.min(frame / 4, 1),
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          button: type === 'pointermove' ? -1 : 0,
          buttons,
        });
        Object.defineProperty(event, 'timeStamp', { value: start + frame * 16 });
        el.dispatchEvent(event);
        await new Promise(requestAnimationFrame);
      };
      await send('pointerdown', 0, 1);
      for (const frame of [1, 2, 3, 4]) await send('pointermove', frame, 1);
      await send('pointerup', 5, 0);
    }, by);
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
  // Half way, or higher where the head of the sheet would leave too little under it.
  const isHalf = () =>
    expect.poll(async () => Math.abs((await top(page)) - middle)).toBeLessThan(3);
  const isFull = () => expect.poll(() => top(page)).toBeLessThan(60);

  await flick(page, -100);
  const middle = await restingTop(page);
  expect(middle).toBeLessThan(height / 2 + 3);
  expect(middle).toBeGreaterThan(height / 4 - 3);
  await flick(page, -100);
  await isFull();
  await flick(page, 100);
  await isHalf();
  await drag(page, -height * 0.4, 700);
  await isFull();
  await drag(page, height * 0.4, 700);
  await isHalf();
  await flick(page, 100);
  await expect.poll(() => top(page)).toBe(peek);
  await flick(page, 50);
  await expect(sheet(page)).toBeHidden();
});

test('a short sheet is as high as what is in it, and a flick or a long pull closes it', async ({
  page,
}) => {
  await page.goto('./#/dev/gallery');
  const button = page.getByRole('button', { name: 'Short sheet' });
  const choice = sheet(page).getByRole('switch', { name: 'A choice about the page' });
  for (const pull of [() => flick(page, 60), () => drag(page, 110, 600)]) {
    await button.press('Enter');
    await sheetAtRest(page);
    const box = await sheet(page).boundingBox();
    expect(box?.height).toBeLessThan(200);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(page.viewportSize()?.height ?? 0, 0);
    await button.click(); // which is on the page behind it
    await flick(page, -60);
    await expect(choice).toBeVisible();
    await pull();
    await expect(sheet(page)).toBeHidden();
    await expect(button).toBeFocused();
  }
});

test('closing sheets with the cross leaves nothing to go back through', async ({ page }) => {
  await page.goto('./#/today');
  await tab(page, 'Plot').click();
  await showList(page);
  for (const i of [0, 1, 2]) {
    await openBed(page, i);
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toBeHidden();
  }
  // Going forward to a sheet that was closed brings it back, and it closes again.
  await page.goForward();
  await sheetAtRest(page);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('a page opens at its top, and Back returns to where it was left', async ({ page }) => {
  const place = () => page.evaluate(() => Math.round(window.scrollY));
  await page.goto('./#/today');
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(heading(page, 'Settings')).toBeVisible();
  // What stands above the place it scrolls to has to be there, or it pushes the page on as it loads.
  await expect(page.getByRole('button', { name: 'Type coordinates' })).toBeVisible();
  await expect(page.getByText('Use my own dates')).toBeVisible();
  // A few lines out is no matter: the page moves a little under Safari as the last of it loads.
  const isNear = async (y: number) => Math.abs((await place()) - y) < 40;
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => isNear(400)).toBe(true);

  await tab(page, 'Journal').click();
  await expect(heading(page, 'Journal')).toBeVisible();
  expect(await place()).toBe(0);

  await page.goBack();
  await expect(heading(page, 'Settings')).toBeVisible();
  await expect.poll(() => isNear(400)).toBe(true);

  // The same page, opened anew, starts at the top again.
  await tab(page, 'Today').click();
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(heading(page, 'Settings')).toBeVisible();
  expect(await place()).toBe(0);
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

test('a feature folder alone adds a route, a card, a question and parts of the sheet', async ({
  page,
}) => {
  await page.goto('./#/today');
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(page.getByText('Example card')).toHaveCount(0);

  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/example');
  await expect(heading(page, 'Example')).toBeVisible();
  await page.goto('./#/today');
  await expect(page.getByText('Example card')).toBeVisible();

  // It can come up over any page. The example has its reason for that in the address.
  await page.goto('./#/plan/crops?example=question');
  const question = page.getByRole('dialog', { name: 'Example question' });
  await question.getByRole('button', { name: 'Skip' }).click();
  await expect(question).toBeHidden();

  await openList(page);
  await openBed(page);
  await expect(page.getByText('Example peek line')).toBeVisible();
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  // Only the first section starts open, and the example's comes after those of the app itself.
  const notes = page.getByRole('button', { name: 'Example notes' });
  await notes.click();
  await expect(page.getByText('No example notes.')).toBeVisible();
  await page.getByRole('button', { name: 'Example note', exact: true }).click();
  await page.getByRole('textbox', { name: 'Example note' }).fill('Slugs about');
  await page.getByRole('button', { name: 'Save note' }).click();
  // The sheet moves once it is saved, and a tap on the way can miss.
  await expect(notes).toBeVisible();
  await sheetAtRest(page);
  await notes.click();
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
  await openBed(page);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheetAtRest(page);
  const before = await restingTop(page);
  await page.getByRole('button', { name: 'Example note', exact: true }).click();
  await page.reload();
  const field = page.getByRole('textbox', { name: 'Example note' });
  await expect(field).toBeInViewport();
  // Typing needs the room above the keyboard. Afterwards the plot comes back into view.
  if (hasTouch) await field.tap();
  else await field.click();
  await expect.poll(() => top(page)).toBeLessThan(60);
  await field.fill('Still here');

  await page.goBack();
  await expect(field).toBeHidden();
  await expect(sheet(page).getByRole('heading', { name: 'Fruit bed' })).toBeVisible();
  await expect.poll(() => top(page)).toBe(before);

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
  await page.getByRole('button', { name: /^Bed 1\b/ }).press('Enter');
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
    if (width > height)
      await expect.poll(() => top(page)).toBe(0); // beside the page
    else await expect.poll(async () => height - (await top(page))).toBeLessThan(300);
  }
});

test('messages leave room to go on, and an Undo is there for all of its time', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  const screen = page.viewportSize()?.height ?? 0;
  const messages = page.getByRole('dialog', { name: 'Watered 3 beds' });
  const show = page.getByRole('button', { name: 'Toast with two actions' });
  await show.click();
  await show.click();
  await expect(messages).toHaveCount(2);
  await expect(messages.getByText('Undo')).toHaveCount(2);
  await expect(messages.getByText('Change amount')).toHaveCount(1); // the older one is in short
  const tops = await messages.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
  expect(Math.min(...tops)).toBeGreaterThan(screen / 2);

  // The last thing on a page can be scrolled clear of a message.
  await messages.first().getByLabel('Dismiss').click();
  await expect(messages).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.locator('main > :last-child').boundingBox();
  const message = await messages.boundingBox();
  expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThan(message?.y ?? 0);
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
  await openBed(page);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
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
    fresh.getByLabel('Backup file').setInputFiles({ name, mimeType: 'application/json', buffer });
  await choose('holiday.json', Buffer.from('{"a":1}'));
  const refusal = fresh.getByText('That file isn’t a backup from this app.');
  await expect(refusal)
    .toBeVisible()
    .catch(async (error: unknown) => {
      // It once stayed away for reasons unknown, and the report only has the screen of the first phone.
      console.log(`The second phone:\n${await fresh.locator('body').ariaSnapshot()}`);
      throw error;
    });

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
  // Nobody went through the welcome on that phone, and now it must not offer another layout.
  await fresh.goto('about:blank');
  await fresh.goto('./');
  await expect(fresh.getByRole('navigation')).toBeVisible();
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
        window.addEventListener('fix', () => found({ coords } as GeolocationPosition));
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
    await page.evaluate(() => window.dispatchEvent(new Event('fix')));
    await page.waitForTimeout(400); // nothing should come of it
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
    expect(await misfits(page), path).toEqual({ width: 390, small: [] });
  }
});

test('a mode’s buttons stay in reach under a sheet of any height', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  await page.getByRole('button', { name: 'Mode', exact: true }).click();
  const bar = page.getByRole('group', { name: 'A mode' });
  await expect(page.getByRole('heading', { level: 1, name: 'A mode' })).toBeVisible();
  await bar.getByRole('button', { name: 'Add' }).click();
  const top = (await bar.boundingBox())?.y ?? 0;
  for (const next of ['Show more', 'Make smaller']) {
    await sheetAtRest(page);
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
  await sheetAtRest(page);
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
