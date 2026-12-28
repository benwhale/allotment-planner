import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  heading,
  mapAtRest,
  misfits,
  openSection,
  openView,
  sheet,
  sheetAtRest,
  tab,
} from './helpers';

const upright = { width: 402, height: 874 };
const sideways = { width: 874, height: 402 };
/** What iOS keeps there: the Dynamic Island, which can be at either end, and the line to go home. */
const KEPT = { top: 20, left: 62, bottom: 20, right: 62 };
const KEPT_UPRIGHT = { top: 62, left: 0, bottom: 34, right: 0 };

/** Has the browser say that the phone keeps those strips. Only Chromium can; else there are none. */
async function keepStrips(page: Page, browserName: string, insets = KEPT): Promise<typeof KEPT> {
  if (browserName !== 'chromium') return { top: 0, left: 0, bottom: 0, right: 0 };
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
  return insets;
}

const bed = (page: Page, name: string) =>
  page
    .getByRole('group', { name: /^Map of/ })
    .getByRole('button', { name: new RegExp(`^${name}\\b`) });
const placeOf = async (thing: Locator) => {
  const box = await thing.boundingBox();
  if (!box) throw new Error('It is not on the screen');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};
const controls = (page: Page) =>
  page.getByRole('button', { name: /^(Turn the map|View options|Zoom|Show the whole plot)/ });

test('nothing to read or to press is under what the phone keeps for itself', async ({
  page,
  browserName,
}) => {
  const kept = await keepStrips(page, browserName);
  await page.setViewportSize(sideways);
  /** What a grid of points in the strips at both ends hits. */
  const inStrips = () =>
    page.evaluate(({ left, right }) => {
      const found = new Set<string>();
      for (let y = 4; y < window.innerHeight; y += 8) {
        for (let x = 4; x < window.innerWidth; x += 8) {
          if (x >= left && x < window.innerWidth - right) continue;
          const at = document.elementFromPoint(x, y);
          const thing = at?.closest('a, button, input, label, h1, h2, h3, p, img, .map-root');
          if (thing) found.add(`${thing.outerHTML.slice(0, 90)} at ${x}, ${y}`);
        }
      }
      return [...found];
    }, kept);
  const isClear = async () => {
    expect(await inStrips()).toEqual([]);
    expect((await misfits(page)).width).toBeLessThanOrEqual(sideways.width);
  };

  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
  await mapAtRest(page);
  await isClear();
  const lowest = sideways.height - kept.bottom;
  // The plot lies between the controls, which stand at both sides of it.
  const plot = await placeOf(page.locator('.map-surface [fill="var(--map-grass)"]').first());
  for (const control of await controls(page).all()) {
    const { x, right, bottom } = await placeOf(control);
    expect(bottom).toBeLessThanOrEqual(lowest);
    expect(Math.max(plot.x - right, x - plot.right)).toBeGreaterThan(0);
  }
  expect((await placeOf(tab(page, 'Settings'))).bottom).toBeLessThanOrEqual(lowest);

  await bed(page, 'Bed 5').press('Enter');
  await expect(sheet(page)).toBeVisible();
  await isClear();
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await sheet(page).getByRole('button', { name: /^Leek/ }).first().click();
  await expect(sheet(page).getByRole('button', { name: /^Plan \d+ leeks/ })).toBeVisible();
  await isClear();

  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(sheet(page)).toBeVisible();
  await isClear();
  expect((await placeOf(page.getByRole('button', { name: 'Done' }))).bottom).toBeLessThanOrEqual(
    lowest,
  );

  for (const name of ['today', 'plan', 'plan/crops', 'journal', 'settings', 'crops/leek']) {
    await page.goto(`./#/${name}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await isClear();
  }
});

test('a sheet opens beside the plot, which keeps its size and shows what was tapped', async ({
  page,
  browserName,
}) => {
  await keepStrips(page, browserName);
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
  const zoom = await mapAtRest(page);
  for (const name of ['Bed 3', 'Strawberry bed', 'Bed 7']) {
    await bed(page, name).press('Enter');
    await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
    expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
    const [paper, shape] = [await placeOf(sheet(page)), await placeOf(bed(page, name))];
    expect([paper.y, paper.bottom, paper.right]).toEqual([0, sideways.height, sideways.width]);
    expect(shape.right).toBeLessThanOrEqual(paper.x);
    expect(shape.x).toBeGreaterThanOrEqual((await placeOf(tab(page, 'Plot'))).right);
    for (const control of await controls(page).all()) {
      const { y, right } = await placeOf(control);
      expect(shape.bottom).toBeLessThanOrEqual(y);
      expect(right).toBeLessThanOrEqual(paper.x);
    }
  }

  // All of it is there from the start: there is nothing to pull up.
  await expect(page.getByRole('button', { name: 'Show more' })).toBeHidden();
  await sheet(page).getByRole('button', { name: 'Watered', exact: true }).click();
  const message = page.getByRole('dialog', { name: /^Watered Bed 7/ });
  await expect(message).toBeVisible();
  expect((await placeOf(message)).right).toBeLessThanOrEqual((await placeOf(sheet(page))).x);

  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
});

test('the whole plot is in sight beside View', async ({ page }) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await openView(page);
  await mapAtRest(page);
  const paper = await placeOf(sheet(page));
  const top = Math.min(
    ...(await Promise.all((await controls(page).all()).map(placeOf))).map((c) => c.y),
  );
  const beds = await page.locator('.map-target[data-target=bed]').all();
  for (const place of await Promise.all(beds.map(placeOf))) {
    expect(place.right).toBeLessThanOrEqual(paper.x);
    expect(place.bottom).toBeLessThanOrEqual(top);
  }
});

test('what has been typed and chosen in a sheet is still there after the phone was turned', async ({
  page,
}) => {
  await page.setViewportSize(upright);
  await page.goto('./#/plot');
  await bed(page, 'Bed 5').press('Enter');
  await page.getByRole('button', { name: 'Show more' }).click();
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  const search = sheet(page).getByPlaceholder('Find a crop or variety');
  await search.fill('leek');
  await page.setViewportSize(sideways);
  await expect(search).toBeInViewport({ ratio: 1 });
  await expect(search).toHaveValue('leek');
  await sheet(page).getByRole('button', { name: /^Leek/ }).first().click();
  await sheet(page).getByText('A month', { exact: true }).click();
  for (const size of [upright, sideways, upright]) {
    await page.setViewportSize(size);
    await expect(sheet(page).getByRole('radio', { name: 'A month' })).toBeChecked();
    // The choice was made before the turn, so it does not tell that the sheet has moved.
    await expect.poll(async () => (await placeOf(sheet(page))).right).toBe(size.width);
    await sheetAtRest(page);
    const { x, bottom } = await placeOf(sheet(page));
    expect(bottom).toBeGreaterThanOrEqual(size.height);
    expect(x > 0).toBe(size === sideways);
  }
  await expect(page.getByRole('button', { name: 'Make smaller' })).toBeVisible();

  // It goes on from where it had been read to. Nothing has the focus after a tap on a phone. Here
  // the choice has it, and WebKit would go back to that.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const first = sheet(page).getByRole('heading', { name: 'Leek' });
  const last = sheet(page).getByRole('heading', { name: 'Again later' });
  for (const size of [sideways, upright]) {
    await last.scrollIntoViewIfNeeded();
    await sheetAtRest(page); // the page hears of a scroll a frame later
    await page.setViewportSize(size);
    await expect(first).not.toBeInViewport();
  }
  await expect(last).toBeInViewport();
});

test('what was read is in view when the phone is turned, and another sheet starts at its top', async ({
  page,
}) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await bed(page, 'Bed 8').press('Enter');
  await openSection(page, 'Rotation');
  const section = sheet(page).getByRole('heading', { level: 3, name: 'Rotation' });
  // Far down in the sheet, whatever sections come after this one.
  await section.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(section).toBeInViewport();
  // The name and the cross stay, however far down it is read.
  await expect(sheet(page).getByRole('heading', { name: 'Bed 8' })).toBeInViewport({ ratio: 1 });
  await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(upright);
  await expect(page.getByRole('button', { name: 'Show more' })).toBeVisible();
  await expect(section).toBeInViewport({ ratio: 1 });

  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await bed(page, 'Bed 5').press('Enter');
  const watered = sheet(page).getByRole('button', { name: 'Watered', exact: true });
  for (const size of [sideways, upright]) {
    await page.setViewportSize(size);
    if (size === upright) await page.getByRole('button', { name: 'Show more' }).click();
    await expect(watered).toBeInViewport({ ratio: 1 });
  }
  // That button is not there beside the plot, and the keyboard goes on from the sheet.
  await page.setViewportSize(sideways);
  await expect(sheet(page)).toBeFocused();
});

test('Edit layout starts low, also after the sheet was read beside the plot', async ({ page }) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await bed(page, 'Bed 5').press('Enter');
  await sheet(page).evaluate((el) => el.scrollTo({ top: 60 }));
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await expect(sheet(page).getByRole('button', { name: 'Duplicate' })).toBeVisible();
  expect(await sheet(page).evaluate((el) => el.scrollTop)).toBe(0);
  await page.setViewportSize(upright);
  await expect(page.getByRole('button', { name: 'Show more' })).toBeVisible();
  await sheetAtRest(page);
  expect((await placeOf(sheet(page))).y).toBeGreaterThan(upright.height / 2);
});

test('nothing in a panel gets under its name, however long that is', async ({ page }) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await bed(page, 'Bed 5').press('Enter');
  await openSection(page, 'Name');
  const long = 'Strawberry and rhubarb bed';
  await sheet(page).getByRole('textbox', { name: 'Name' }).fill(long);
  await page.keyboard.press('Enter');
  const name = sheet(page).getByRole('heading', { name: long, level: 2 });
  await expect(name).toBeInViewport({ ratio: 1 });
  await openSection(page, 'Size and place');
  const field = sheet(page).getByRole('textbox', { name: /^Across/ });
  const above = (await placeOf(field)).y;
  await sheet(page).evaluate((el, top) => el.scrollBy({ top }), above);
  await field.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
  expect((await placeOf(field)).y).toBeGreaterThanOrEqual((await placeOf(name)).bottom);

  // On a wide screen the picture of an odd shape stays in sight too, below the name and the cross.
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await page.setViewportSize({ width: 1194, height: 715 });
  await bed(page, long).press('Enter');
  const panel = page.getByRole('complementary', { name: long });
  await panel.getByRole('button', { name: 'Shape' }).click();
  await panel.getByRole('radio', { name: 'Odd' }).check();
  await panel.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect(panel.getByRole('button', { name: 'Remove the corner' })).toBeInViewport();
  const picture = page.getByTestId('outline-picture');
  await expect(picture).toBeInViewport({ ratio: 1 });
  const title = panel.getByRole('heading', { name: long, level: 2 });
  expect((await placeOf(picture)).y).toBeGreaterThanOrEqual((await placeOf(title)).bottom);
  await panel.getByRole('button', { name: 'Close' }).click(); // nothing lies over it
  await expect(panel).toBeHidden();
});

test('a sketch keeps the size of the plot when a panel opens beside it', async ({ page }) => {
  for (const size of [sideways, { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await page.goto('./#/plot?tool=sketch');
    await expect(page.getByRole('heading', { level: 1, name: /^Sketch/ })).toBeVisible();
    const zoom = await mapAtRest(page);
    await page.getByRole('button', { name: 'Crops', exact: true }).click();
    await expect(page.locator('[data-side-panel]')).toBeVisible();
    expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-side-panel]')).toBeHidden();
  }
});

test('the number that is being typed stays in sight when the phone is turned', async ({ page }) => {
  await page.setViewportSize(upright);
  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await bed(page, 'Bed 5').press('Enter');
  await page.getByRole('button', { name: 'Show more' }).click();
  const field = sheet(page).getByRole('textbox', { name: /^Across/ });
  await field.fill('2.');
  for (const size of [sideways, upright]) {
    await page.setViewportSize(size);
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('2.');
  }
});

test('two quick taps bring a bed close, also where the first brings a sheet or a button', async ({
  page,
  browserName,
}) => {
  await keepStrips(page, browserName);
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
  const whole = await mapAtRest(page);
  for (const name of ['Bed 3', 'Strawberry bed', 'Bed 7']) {
    const { x, y, width, height } = await placeOf(bed(page, name));
    const at = [x + width / 2, y + height / 2] as const;
    // To the page both are of one moment, however slow this computer is, and a second after the last.
    await page.evaluate(() => {
      const moment = Math.max(performance.now(), new Event('now').timeStamp) + 1000;
      Object.defineProperty(Event.prototype, 'timeStamp', {
        get: () => moment,
        configurable: true,
      });
    });
    await page.touchscreen.tap(...at);
    await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
    await page.touchscreen.tap(...at);
    await expect.poll(() => mapAtRest(page)).toBeGreaterThan(whole * 1.2);
    await page.getByRole('button', { name: 'Show the whole plot' }).click();
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toBeHidden();
    await mapAtRest(page, whole);
  }
});

test('the quick actions of a bed open clear of the tabs, the panel and the strips', async ({
  page,
  browserName,
}) => {
  const kept = await keepStrips(page, browserName);
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
  const menuOf = async (name: string) => {
    await mapAtRest(page);
    const { x, y, width, height } = await placeOf(bed(page, name));
    await page.mouse.click(x + width / 2, y + height / 2, { button: 'right' });
    const menu = await placeOf(page.getByRole('menu'));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
    return menu;
  };
  const tabsEnd = (await placeOf(tab(page, 'Plot'))).right;
  expect((await menuOf('Strawberry bed')).right).toBeLessThanOrEqual(sideways.width - kept.right);
  expect((await menuOf('Bed 7')).x).toBeGreaterThanOrEqual(tabsEnd);
  await bed(page, 'Bed 5').press('Enter');
  const edge = (await placeOf(sheet(page))).x;
  expect((await menuOf('Bed 5')).right).toBeLessThanOrEqual(edge);
});

test('a sheet that is all the way up stays clear of the Dynamic Island', async ({
  page,
  browserName,
}) => {
  const { top } = await keepStrips(page, browserName, KEPT_UPRIGHT);
  await page.setViewportSize(upright);
  await page.goto('./#/plot');
  await bed(page, 'Bed 5').press('Enter');
  await page.getByRole('button', { name: 'Show more' }).click();
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByRole('button', { name: 'Make smaller' })).toBeVisible();
  await sheetAtRest(page);
  const paper = await placeOf(sheet(page));
  expect(paper.y).toBe(Math.max(24, top + 8));
  // Its lower end is where the screen ends.
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await expect(sheet(page).getByPlaceholder('Find a crop or variety')).toBeInViewport({ ratio: 1 });
});

test('a sheet beside the plot is not flicked away, and closes with its button or a key', async ({
  page,
}) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await bed(page, 'Bed 5').press('Enter');
  const title = sheet(page).getByRole('heading', { name: 'Bed 5' });
  await expect(title).toBeVisible();
  const before = await placeOf(title);
  for (const [dx, dy] of [
    [180, 0],
    [0, 250],
  ] as const) {
    await page.mouse.move(before.x + 20, before.y + 10);
    await page.mouse.down();
    await page.mouse.move(before.x + 20 + dx, before.y + 10 + dy, { steps: 4 });
    await page.mouse.up();
    expect(await placeOf(title)).toEqual(before);
  }
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await openView(page);
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
});

for (const [width, height] of [
  [667, 320],
  [740, 340],
  [956, 440],
] as const) {
  test(`every tab, and every button of Edit layout, fits down the side of ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./#/today');
    await expect(heading(page, 'Today')).toBeVisible();
    for (const name of ['Today', 'Plot', 'Plan', 'Journal', 'Settings']) {
      await expect(tab(page, name)).toBeInViewport({ ratio: 1 });
    }
    await tab(page, 'Plot').click();
    await openView(page);
    await mapAtRest(page);
    const row = await Promise.all((await controls(page).all()).map(placeOf));
    expect(row).toHaveLength(5);
    row.sort((a, b) => a.x - b.x);
    const { x: edge } = await placeOf(sheet(page));
    for (const [i, { right }] of row.entries()) expect(right).toBeLessThan(row[i + 1]?.x ?? edge);
    expect(await misfits(page)).toEqual({ width, small: [] });

    await page.getByRole('button', { name: 'Edit layout' }).click();
    for (const name of ['Undo', 'Redo', 'Add', 'Done']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
    expect(await misfits(page)).toEqual({ width, small: [] });

    // A block grows with its words.
    const cutOff = () =>
      page.locator('[role=group][tabindex="-1"] > button').evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            const words = document.createRange();
            words.selectNodeContents(button);
            const [inner, outer] = [words.getBoundingClientRect(), button.getBoundingClientRect()];
            return inner.top < outer.top || inner.bottom > outer.bottom;
          })
          .map((button) => button.textContent),
      );
    await bed(page, 'Bed 5').press('Enter');
    await sheet(page).getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Add \d+ bed/ })).toBeInViewport({ ratio: 1 });
    expect(await cutOff()).toEqual([]);
    await page.getByRole('button', { name: 'Less: Beds across' }).click();
    await expect(page.getByRole('button', { name: 'No room for more' })).toBeInViewport({
      ratio: 1,
    });
    expect(await cutOff()).toEqual([]);
  });
}
