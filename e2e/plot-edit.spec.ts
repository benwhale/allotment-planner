import { expect, type Locator, type Page, test } from '@playwright/test';
import { mapAtRest, misfits, openSection, sheet, sheetAtRest, showList } from './helpers';

const map = (page: Page) => page.getByRole('group', { name: /^Map of/ });
/** By its name, whatever the map says of it after that: "Bed 5, empty". But not "Bed 50". */
const thing = (page: Page, name: string) =>
  map(page).getByRole('button', {
    name: new RegExp(`^${name.replace(/[()]/g, '\\$&')}(?!\\w)`),
  });
const bar = (page: Page) => page.getByRole('group', { name: 'Edit layout' });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const field = (page: Page, name: string) =>
  sheet(page).getByRole('textbox', { name: new RegExp(`^${name}`) });

const middleOf = async (item: Locator) => {
  const box = await item.boundingBox();
  if (!box) throw new Error('Not on the page');
  return { ...box, midX: box.x + box.width / 2, midY: box.y + box.height / 2 };
};

async function startEditing(page: Page) {
  await page.goto('./#/plot');
  await press(page, 'Edit layout');
  await expect(bar(page)).toBeVisible();
}

/** The map makes room for the sheet, so it comes to rest after it. */
async function atRest(page: Page) {
  await sheetAtRest(page);
  await mapAtRest(page);
}

/** Selects something in Edit layout, and waits for the map to come close. */
async function choose(page: Page, name: string) {
  await thing(page, name).press('Enter');
  await expect(sheet(page).getByRole('heading', { name })).toBeVisible();
  await expect(thing(page, name)).toHaveAttribute('aria-pressed', 'true');
  await atRest(page);
}

/** The handle that is seen furthest out in a direction. The plot can lie either way round. */
async function handleTowards(page: Page, x: number, y: number): Promise<Locator> {
  const handles = page.locator('[data-handle^="size"]');
  const furthest = await handles.evaluateAll(
    (all, way) => {
      const reach = all.map((el) => {
        const box = el.getBoundingClientRect();
        return (box.x + box.width / 2) * way.x + (box.y + box.height / 2) * way.y;
      });
      return reach.indexOf(Math.max(...reach));
    },
    { x, y },
  );
  return handles.nth(furthest);
}

/** Drags by hand: a small move first, which a finger makes before the drag counts. */
async function drag(page: Page, item: Locator, dx: number, dy: number) {
  const { midX, midY } = await middleOf(item);
  await page.mouse.move(midX, midY);
  await page.mouse.down();
  await page.mouse.move(midX + Math.sign(dx) * 9, midY + Math.sign(dy) * 9);
  await page.mouse.move(midX + dx, midY + dy, { steps: 6 });
}

/** From half its height by way of the whole of it, which is what its one button does. */
async function lowerSheet(page: Page) {
  await press(page, 'Show more');
  await press(page, 'Make smaller');
  await atRest(page);
}

const names = ['Across', 'Down', 'From the left', 'From the top', 'Turned'] as const;
/** The numbers in the sheet, in centimetres and degrees. */
async function numbers(page: Page) {
  await press(page, 'Show more');
  const read = async (name: string) => Number(await field(page, name).inputValue());
  const [w, d, x, y, deg] = await Promise.all(names.map(read));
  await lowerSheet(page);
  const cm = (m = 0) => Math.round(m * 100);
  return { across: cm(w), down: cm(d), left: cm(x), top: cm(y), turned: deg };
}

/** They may have to be read more than once, and that takes some seconds each time when all is slow. */
const expectNumbers = (page: Page) => expect.poll(() => numbers(page), { timeout: 15_000 });

test('a bed is dragged to another place, and Undo puts it back', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  const before = await numbers(page);
  const from = await middleOf(thing(page, 'Bed 5'));
  await drag(page, thing(page, 'Bed 5'), 43, 57);
  // The label beside the finger says where the bed is now.
  await expect(page.getByTestId('live-size')).toHaveText(
    /^[\d.]+ m from the left[\d.]+ m from the top$/,
  );
  // It is under the finger, or in line with something close by.
  const to = await middleOf(thing(page, 'Bed 5'));
  expect(Math.abs(to.midX - from.midX - 43)).toBeLessThan(14);
  expect(Math.abs(to.midY - from.midY - 57)).toBeLessThan(14);
  await page.mouse.up();
  await expect(page.getByTestId('live-size')).toBeHidden();
  const after = await numbers(page);
  expect(after).toMatchObject({ across: before.across, down: before.down });
  expect(after.left).toBeGreaterThan(before.left);
  expect(after.top).toBeGreaterThan(before.top);

  await press(page, 'Undo');
  await expectNumbers(page).toEqual(before);
  await press(page, 'Redo');
  await expectNumbers(page).toEqual(after);
});

test('a bed is resized and turned by its handles', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  const before = await numbers(page);
  await drag(page, await handleTowards(page, 1, 1), 30, 30);
  await expect(page.getByTestId('live-size')).toHaveText(/^[\d.]+ × [\d.]+ m/);
  await page.mouse.up();
  const larger = await numbers(page);
  expect(larger.across + larger.down).toBeGreaterThan(before.across + before.down);

  // The handle stands above the bed. Dragged to the right of its middle, it is a quarter turn on.
  const handle = await middleOf(page.locator('[data-handle="turn"]'));
  const bed = await middleOf(thing(page, 'Bed 5'));
  const reach = bed.midY - handle.midY;
  await drag(page, page.locator('[data-handle="turn"]'), reach, reach);
  await expect(page.getByTestId('live-size')).toHaveText('Turned 90°');
  await page.mouse.up();
  const turned = await numbers(page);
  expect(turned).toMatchObject({ across: larger.down, down: larger.across, turned: 90 });
});

test('what a tape says is typed, to the centimetre, and is still there tomorrow', async ({
  page,
}) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  await press(page, 'Show more');
  for (const [name, value] of [
    ['Across', '1.37'],
    ['Down', '282'], // centimetres, because no bed is 282 m long
    ['From the left', '4.05'],
    ['From the top', '3.11'],
    ['Turned', '0'],
  ] as const) {
    await field(page, name).fill(value);
    await field(page, name).press('Enter');
  }
  await expect(field(page, 'Down')).toHaveValue('2.82');
  await press(page, 'Done');
  await expect(bar(page)).toBeHidden();
  await page.reload();
  await press(page, 'Edit layout');
  await choose(page, 'Bed 5');
  expect(await numbers(page)).toEqual({ across: 137, down: 282, left: 405, top: 311, turned: 0 });
});

test('every drag has a button', async ({ page }) => {
  test.slow(); // half of the usual time on an iPhone with nothing beside it
  await startEditing(page);
  await choose(page, 'Bed 5');
  const before = await numbers(page);
  for (const way of ['right', 'right', 'down', 'down', 'left', 'up'])
    await press(page, `Move ${way} by 10 cm`);
  await expectNumbers(page).toMatchObject({ left: before.left + 10, top: before.top + 10 });
  await press(page, 'Turn by 90 degrees');
  const after = await numbers(page);
  expect(after).toMatchObject({ across: before.down, down: before.across, turned: 90 });
  await press(page, 'Show more');
  await press(page, 'More: Across');
  await expect(field(page, 'Across')).toHaveValue(String((before.down + 10) / 100));
  await press(page, 'Make smaller');

  // All of it can be undone. Quick presses are one step, so their number depends on the pace.
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(async () => {
    if (await undo.isEnabled()) await undo.click();
    await expect(undo).toBeDisabled({ timeout: 200 });
  }).toPass();
  expect(await numbers(page)).toEqual(before);
});

test('a deleted bed comes back with its crops, even after the app was closed', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 8');
  await press(page, 'Show more');
  await press(page, 'Delete');
  await expect(page.getByText('Bed 8 and its 1 crop deleted')).toBeVisible();
  await expect(thing(page, 'Bed 8')).toBeHidden();
  await expect(sheet(page)).toBeHidden();
  await page.reload();
  await expect(thing(page, 'Bed 5')).toBeVisible();
  await expect(thing(page, 'Bed 8')).toBeHidden();
  await press(page, 'Edit layout');
  await press(page, 'Undo');
  await expect(thing(page, 'Bed 8')).toBeVisible();
  await press(page, 'Done');
  await thing(page, 'Bed 8').press('Enter');
  await expect(
    sheet(page)
      .getByText(/^Leeks?\b/)
      .first(),
  ).toBeVisible();
});

test('a locked bed stays where it is until it is unlocked', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  await expect(page.getByTestId('edit-handles')).toBeVisible();
  await press(page, 'Show more');
  await press(page, 'Lock');
  await expect(sheet(page).getByText(/^Locked, so that it stays as it is/)).toBeVisible();
  await lowerSheet(page);
  await expect(page.getByTestId('edit-handles')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Move right by 10 cm' })).toBeHidden();
  await press(page, 'Show more');
  await press(page, 'Unlock');
  await expect(page.getByTestId('edit-handles')).toBeVisible();
});

test('a tree gets its real spread, and the stump its real place', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Apple tree');
  await expect(sheet(page).getByText('4 m wide, 3.5 m tall', { exact: true })).toBeVisible();
  await drag(page, await handleTowards(page, -1, 0), 40, 0);
  await expect(page.getByTestId('live-size')).toHaveText(/m across/);
  await page.mouse.up();
  await expect(sheet(page).getByText('4 m wide, 3.5 m tall', { exact: true })).toBeHidden();
  await press(page, 'Show more');
  // Whoever changes a thing has looked at it.
  await expect(sheet(page).getByText(/read from a picture/)).toBeHidden();
  await field(page, 'Across').fill('3.2');
  await field(page, 'Across').press('Enter');
  await expect(sheet(page).getByText('3.2 m wide, 3.5 m tall')).toBeVisible();

  await choose(page, 'Tree stump');
  await expect(sheet(page).getByText(/read from a picture/)).toBeVisible();
  await field(page, 'From the left').fill('5');
  await field(page, 'From the left').press('Enter');
  await expect(sheet(page).getByText(/read from a picture/)).toBeHidden();
});

/** Puts something from the list on the plot, where it is chosen at once. */
async function add(page: Page, label: string, name = label) {
  await press(page, 'Add');
  const list = page.getByRole('dialog', { name: 'Add to the plot' });
  await expect(list).toBeVisible();
  await list.getByRole('button', { name: new RegExp(`^${label}\\b`) }).click();
  await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(thing(page, name)).toHaveAttribute('aria-pressed', 'true');
  await atRest(page);
}

test('a shed and a water butt are put on the plot, and stay there', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 }); // the plot lies on its side there
  await startEditing(page);
  await add(page, 'Shed');
  await expect(page.getByTestId('edit-handles')).toBeInViewport();
  await expect(sheet(page).getByText('1.2 × 1.8 m', { exact: true })).toBeVisible();
  await press(page, 'Show more');
  await field(page, 'Across').fill('2.4');
  await field(page, 'Across').press('Enter');
  await expect(sheet(page).getByText('2.4 × 1.8 m', { exact: true })).toBeVisible();
  // It has come up all the way, to make room for the keyboard.
  await press(page, 'Make smaller');
  await atRest(page);
  await add(page, 'Water butt');
  await press(page, 'Done');
  await page.reload();
  await expect(thing(page, 'Shed')).toBeVisible();
  await expect(thing(page, 'Water butt')).toBeVisible();

  // Every step comes off again, also after the app was closed.
  await press(page, 'Edit layout');
  await press(page, 'Undo');
  await expect(thing(page, 'Water butt')).toBeHidden();
  await press(page, 'Undo');
  await press(page, 'Undo');
  await expect(thing(page, 'Shed')).toBeHidden();
  await press(page, 'Redo');
  await expect(thing(page, 'Shed')).toBeVisible();
});

test('a bed can be added raised, and set to ground level later', async ({ page }) => {
  await startEditing(page);
  await add(page, 'Raised bed', 'Bed 10');
  await press(page, 'Done');
  await expect(bar(page)).toBeHidden();
  await thing(page, 'Bed 10').press('Enter');
  await openSection(page, 'Bed settings');
  const raised = sheet(page).getByRole('switch', { name: 'Raised bed' });
  await expect(raised).toBeChecked();
  await raised.click();
  await expect(raised).not.toBeChecked();
});

test('a new bed is like the others, and a copy stands beside the first', async ({ page }) => {
  await startEditing(page);
  await add(page, 'Ground-level bed', 'Bed 10');
  const { across, down } = await numbers(page);
  expect([across, down].sort()).toEqual([120, 300]);

  // The plot has room for this, and none for another bed.
  await add(page, 'Compost bay');
  const first = await numbers(page);
  await press(page, 'Show more');
  await press(page, 'Duplicate');
  await expect(sheet(page).getByRole('heading', { name: 'Compost bay 2' })).toBeVisible();
  await atRest(page);
  const copy = await numbers(page);
  expect(copy).toMatchObject({ across: first.across, down: first.down, turned: first.turned });
  expect(Math.hypot(copy.left - first.left, copy.top - first.top)).toBeGreaterThan(100);
});

test('a thing is repeated in rows, which the map shows before they are made', async ({ page }) => {
  await startEditing(page);
  await add(page, 'Compost bay');
  await press(page, 'Show more');
  await press(page, 'Repeat');
  await expect(page.getByTestId('edit-copies')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add 1 copy' })).toBeVisible();
  // The numbers that say how many are in reach, below a map that shows the copies.
  await expect(page.getByRole('button', { name: 'More: Down' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'More: Down', exact: true }).tap();
  await expect(page.getByTestId('edit-copies')).toBeInViewport();
  await page.getByRole('button', { name: /^Add [23] copies$/ }).click();
  await expect(page.getByTestId('edit-copies')).toBeHidden();
  // The sheet has gone down again, to show them.
  await expect(page.getByRole('button', { name: 'Move right by 10 cm' })).toBeInViewport();
  await sheetAtRest(page);
  const room = await sheet(page).boundingBox();
  expect(room?.y).toBeGreaterThan((page.viewportSize()?.height ?? 0) / 2);
  await expect(thing(page, 'Compost bay 2')).toBeVisible();
  await expect(thing(page, 'Compost bay 3')).toBeVisible();
  // However many there are, they are one step.
  await press(page, 'Undo');
  await expect(thing(page, 'Compost bay 2')).toBeHidden();
  await expect(thing(page, 'Compost bay 3')).toBeHidden();
  await expect(thing(page, 'Compost bay')).toBeVisible();
});

/**
 * Taps twice in one place, as a wet thumb does. The second tap meets what has come there once
 * something has gone. To the page they are of one moment, however slow this computer is, and that
 * moment is a second after all that was pressed before.
 */
async function tapTwice(page: Page, item: Locator, across = 0.5, gone = item) {
  const { x, width, midY } = await middleOf(item);
  await page.evaluate(() => {
    const moment = Math.max(performance.now(), new Event('now').timeStamp) + 1000;
    Object.defineProperty(Event.prototype, 'timeStamp', { get: () => moment, configurable: true });
  });
  await page.touchscreen.tap(x + width * across, midY);
  await expect(gone).toBeHidden();
  await page.touchscreen.tap(x + width * across, midY);
  await atRest(page);
}

test('two quick taps are one, also where other buttons come up', async ({ page }) => {
  test.slow(); // half of the usual time on an iPhone with nothing beside it
  await startEditing(page);
  await choose(page, 'Bed 5');
  const [undo, redo] = ['Undo', 'Redo'].map((name) =>
    page.getByRole('button', { name, exact: true }),
  ) as [Locator, Locator];
  // One step that Undo would take back, and one that Redo would bring again.
  await press(page, 'Move right by 10 cm');
  await press(page, 'Turn by 90 degrees');
  await undo.click();
  await expect(redo).toBeEnabled();
  const before = await numbers(page);
  const isAsBefore = async () => {
    expect(await numbers(page)).toEqual(before);
    await expect(undo).toBeEnabled();
    await expect(redo).toBeEnabled();
  };
  const copies = page.getByTestId('edit-copies');
  const openRepeat = async () => {
    await press(page, 'Show more');
    await press(page, 'Repeat');
    await expect(copies).toBeVisible();
    await sheetAtRest(page);
  };

  const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
  for (const place of [0.1, 0.5]) {
    await openRepeat();
    await tapTwice(page, cancel, place);
    await isAsBefore();
  }
  await openRepeat();
  const back = sheet(page).getByRole('button', { name: 'Repeat', exact: true });
  await tapTwice(page, back, 0.1, copies);
  await lowerSheet(page);
  await isAsBefore();

  // "Done" is where the copy was asked for. The sheet makes way for what there is to see now.
  await openRepeat();
  await tapTwice(page, page.getByRole('button', { name: 'Add 1 bed' }), 0.8);
  await expect(thing(page, 'Bed 10')).toBeVisible();
  await expect(thing(page, 'Bed 11')).toBeHidden();
  expect(await numbers(page)).toEqual(before);

  // The list goes too. What was chosen from it stays chosen, whatever is under the finger then.
  await press(page, 'Add');
  const list = page.getByRole('dialog', { name: 'Add to the plot' });
  await expect(list).toBeVisible();
  await expect(sheet(page)).toHaveCount(1);
  await sheetAtRest(page);
  await tapTwice(page, list.getByRole('button', { name: /^Ground-level bed\b/ }));
  await expect(sheet(page).getByRole('heading', { name: 'Bed 11', exact: true })).toBeVisible();
  await expect(thing(page, 'Bed 11')).toHaveAttribute('aria-pressed', 'true');
  await expect(thing(page, 'Bed 12')).toBeHidden();
});

test('all the copies are in view while their number is chosen', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  await press(page, 'Show more');
  await press(page, 'Repeat');
  const copies = page.getByTestId('edit-copies');
  await expect(copies).toBeVisible();
  for (const way of ['Beds across', 'Beds down']) {
    const more = page.getByRole('button', { name: `More: ${way}`, exact: true });
    while (await more.isEnabled()) await more.tap();
  }
  await atRest(page);
  const [shown, covered] = await Promise.all([middleOf(copies), middleOf(sheet(page))]);
  expect(shown.x).toBeGreaterThanOrEqual(0);
  expect(shown.x + shown.width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  expect(shown.y).toBeGreaterThan(0);
  expect(shown.y + shown.height).toBeLessThanOrEqual(covered.y);
});

const sides = (page: Page) => sheet(page).getByRole('textbox', { name: /^Side/ });
const lengths = (page: Page) =>
  sides(page).evaluateAll((all) => all.map((el) => Number((el as HTMLInputElement).value)));

test('a bed becomes an L-shape, with its sides as long as the tape says', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  await press(page, 'Show more');
  await openSection(page, 'Shape');
  await sheet(page).getByRole('radio', { name: 'L-shape' }).check();
  await expect(sides(page)).toHaveCount(6);
  for (const [side, metres] of [
    ['Side C', '0.45'],
    ['Side D', '0.7'],
    ['Side F', '1.15'],
  ] as const) {
    await field(page, side).fill(metres);
    await field(page, side).press('Enter');
  }
  // With D it is longer than F, and one of the two has to give way.
  await field(page, 'Side B').fill('0.5');
  await field(page, 'Side B').press('Enter');
  await expect(sheet(page).getByRole('status')).toHaveText('Side D is 0.65 m now, to fit side B.');
  const all = await lengths(page);
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = all;
  expect([b, c, d, f]).toEqual([0.5, 0.45, 0.65, 1.15]);
  // Every corner is square still, so the longest side each way is as long as the two opposite it.
  for (const alike of [
    [a, c, e],
    [b, d, f],
  ]) {
    expect(alike.reduce((sum, m) => sum + m)).toBeCloseTo(Math.max(...alike) * 2);
  }
  // The picture with the letters stays in view above them, and the map has them too.
  await field(page, 'Side F').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('outline-picture')).toBeInViewport({ ratio: 1 });
  await press(page, 'Make smaller');
  await atRest(page);
  await expect(page.getByTestId('edit-handles').getByText('F', { exact: true })).toBeVisible();

  await press(page, 'Done');
  await expect(bar(page)).toBeHidden();
  await page.reload();
  await press(page, 'Edit layout');
  await choose(page, 'Bed 5');
  await press(page, 'Show more');
  await openSection(page, 'Shape');
  await expect(sheet(page).getByRole('radio', { name: 'L-shape' })).toBeChecked();
  expect(await lengths(page)).toEqual(all);
  for (let i = 0; i < 5; i++) await press(page, 'Undo');
  await expect(sheet(page).getByRole('radio', { name: 'Rectangle' })).toBeChecked();
});

test('a corner of an odd shape is chosen on the map, and moved by itself', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  await press(page, 'Show more');
  await openSection(page, 'Shape');
  await sheet(page).getByRole('radio', { name: 'Odd' }).check();
  await press(page, 'Make smaller');
  await atRest(page);
  const corner = sheet(page).getByRole('combobox', { name: 'Corner', exact: true });
  await expect(corner).toHaveValue('1');
  const { midX, midY } = await middleOf(page.locator('[data-handle="corner 0"]'));
  await page.mouse.click(midX, midY);
  await expect(corner).toHaveValue('0');
  const before = await lengths(page);
  await drag(page, page.locator('[data-handle="corner 0"]'), -30, 0);
  await expect(page.getByTestId('live-size')).toHaveText(/^Side A [\d.]+ mSide D [\d.]+ m$/);
  await page.mouse.up();
  await expect(page.getByTestId('live-size')).toBeHidden();
  const after = await lengths(page);
  // The two sides that meet in it, and no other.
  expect(after.map((length, i) => length !== before[i])).toEqual([true, false, false, true]);
  // The arrows go on with the same corner. At half its height the sheet has no room for the picture
  // to stay above them, and the map is in view.
  await press(page, 'Show more');
  await press(page, 'Move the corner down by 10 cm');
  await expect.poll(() => lengths(page)).not.toEqual(after);
  await press(page, 'Add a corner');
  await expect(sides(page)).toHaveCount(5);
  await press(page, 'Remove the corner');
  await expect(sides(page)).toHaveCount(4);
});

test('the plot itself gets its size, its ground and its north', async ({ page }) => {
  await startEditing(page);
  await press(page, 'The plot');
  await expect(sheet(page).getByRole('heading', { name: 'The plot', exact: true })).toBeVisible();
  await press(page, 'Show more');
  await field(page, 'Across').fill('9.4');
  await field(page, 'Across').press('Enter');
  await sheet(page).getByLabel('What lies between the beds').selectOption('Gravel');
  await field(page, 'The top of the map faces').fill('45');
  await field(page, 'The top of the map faces').press('Enter');
  await expect(
    sheet(page).getByText(/about north-east, so north is at the top left/),
  ).toBeVisible();

  // Narrower than what stands on it, and then everything is moved on.
  await field(page, 'Across').fill('5');
  await field(page, 'Across').press('Enter');
  await expect(sheet(page).getByText(/not stand wholly on the plot/)).toBeVisible();
  await press(page, 'Move onto the plot');
  await expect(sheet(page).getByText(/not stand wholly on the plot/)).toBeHidden();
  await press(page, 'Undo');
  await press(page, 'Undo');
  await expect(field(page, 'Across')).toHaveValue('9.4');
  await press(page, 'Done');
  await expect(bar(page)).toBeHidden();
  await page.reload();
  await press(page, 'Edit layout');
  await press(page, 'The plot');
  await expect(field(page, 'Across')).toHaveValue('9.4');
  await expect(field(page, 'The top of the map faces')).toHaveValue('45');
});

test('the list of what can be added makes way for what is chosen on the map', async ({ page }) => {
  await startEditing(page);
  await press(page, 'Add');
  const list = page.getByRole('dialog', { name: 'Add to the plot' });
  await expect(list).toBeVisible();
  await thing(page, 'Bed 5').press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5' })).toBeVisible();
  await expect(list).toBeHidden();
});

test('a hedge that is something else is put right', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Hedge (south-east corner)');
  await openSection(page, 'What it is');
  await sheet(page).getByRole('combobox', { name: 'Kind' }).selectOption('Tree stump');
  const name = 'Tree stump (south-east corner)';
  await expect(sheet(page).getByRole('heading', { name })).toBeVisible();
  await expect(sheet(page).getByText(/read from a picture/)).toBeHidden();
  await openSection(page, 'What it is'); // by now this is the sheet of another thing
  await sheet(page).getByRole('combobox', { name: 'Kind' }).selectOption('Fence');
  await expect(
    sheet(page).getByRole('heading', { name: 'Fence (south-east corner)' }),
  ).toBeVisible();
  // The message offers a way back too, for a slip in a long list.
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect(thing(page, name)).toBeVisible();
  await bar(page).getByRole('button', { name: 'Undo' }).click();
  await expect(thing(page, 'Hedge (south-east corner)')).toBeVisible();
});

test('a bed in the wrong place is moved from its own sheet, on the map or in the list', async ({
  page,
}) => {
  await page.goto('./#/plot');
  await thing(page, 'Bed 5').press('Enter');
  await press(page, 'Show more');
  await press(page, 'Move or resize');
  await expect(bar(page)).toBeVisible();
  // The sheet makes way for the map, with the arrows where the thumb is.
  await sheetAtRest(page);
  await expect(page.getByRole('button', { name: 'Move right by 10 cm' })).toBeInViewport();
  const room = await sheet(page).boundingBox();
  expect(room?.y).toBeGreaterThan((page.viewportSize()?.height ?? 0) / 2);
  await expect(page.getByTestId('edit-handles')).toBeInViewport();
  await press(page, 'Done');

  await showList(page);
  await page.getByRole('button', { name: /^Bed 6\b/ }).click();
  await press(page, 'Show more');
  await press(page, 'Move or resize');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 6' })).toBeVisible();
  await expect(thing(page, 'Bed 6')).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Done');
  await expect(page.getByRole('button', { name: 'Show the map' })).toBeVisible();
});

test('the map comes close to a bed, until someone moves it themselves', async ({ page }) => {
  await startEditing(page);
  const width = async () => (await middleOf(thing(page, 'Bed 5'))).width;
  const far = await width();
  await choose(page, 'Bed 5');
  await expect.poll(width).toBeGreaterThan(far * 1.5);
  await press(page, 'Done');
  await expect.poll(width).toBeLessThan(far * 1.1);

  await press(page, 'Edit layout');
  await choose(page, 'Bed 5');
  await expect.poll(width).toBeGreaterThan(far * 1.5);
  await press(page, 'Show the whole plot');
  await expect.poll(width).toBeLessThan(far * 1.1);
  const out = await width();
  await drag(page, thing(page, 'Bed 5'), 20, 60);
  await page.mouse.up();
  await expect(page.getByTestId('edit-handles')).toBeVisible();
  expect(await width()).toBeCloseTo(out, 0);
});

test('a handle beside the edge of the map gives a bed no more than the finger asks for', async ({
  page,
}) => {
  await startEditing(page);
  // From one side of the plot to the other, the map moves only as far as it has to.
  await choose(page, 'Bed 3');
  await choose(page, 'Bed 5');
  const size = page.getByTestId('live-size');
  const handle = await handleTowards(page, -1, 0);
  const { midX, midY } = await middleOf(handle);
  expect(midX).toBeLessThan(44); // so close that the map would move along
  await drag(page, handle, -24, 0);
  const asked = await size.innerText();
  await page.evaluate(async () => {
    for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame);
  });
  expect(await size.innerText()).toBe(asked);
  // A finger that goes on from there does bring the map along.
  await page.mouse.move(1, midY);
  const further = await size.innerText();
  await expect(size).not.toHaveText(further);
  await page.mouse.up();
});

test('a bed stays in sight, whatever moves it', async ({ page }) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  const width = page.viewportSize()?.width ?? 0;
  const isInSight = async () => {
    await mapAtRest(page);
    const { x, width: w } = await middleOf(page.getByTestId('edit-handles'));
    return x >= 0 && x + w <= width;
  };
  expect(await isInSight()).toBe(true);
  for (let i = 0; i < 40; i++) await press(page, 'Move right by 10 cm');
  await expect.poll(isInSight).toBe(true);
  await press(page, 'Undo');
  await expect.poll(isInSight).toBe(true);
});

test('a number counts once it is typed to its end, and a name also when Back is pressed', async ({
  page,
}) => {
  await startEditing(page);
  await choose(page, 'Bed 5');
  const before = await numbers(page);
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await press(page, 'Show more');

  // Somebody rings in the middle of it: the page is hidden, and the field hears of a blur.
  const across = field(page, 'Across');
  await across.fill('0.');
  await across.evaluate((el) => {
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(across).toHaveValue('0.');
  await across.pressSequentially('9');
  await across.press('Enter');
  await expect(across).toHaveValue('0.9');
  await undo.click();
  await expect(across).toHaveValue(String(before.across / 100));
  await expect(undo).toBeDisabled(); // it was one step

  // A field that is rubbed out figure by figure takes its number back, and the bed stays put.
  await across.press('End');
  for (const _ of '1.2') await across.press('Backspace');
  await expect(across).toHaveValue('');
  await press(page, 'More: Across');
  await expect(across).toHaveValue(String((before.across + 10) / 100));
  await undo.click();
  await expect(across).toHaveValue(String(before.across / 100));

  // A step goes on from what the typed number means, also when the button is held for a moment.
  await across.fill('282');
  await page.getByRole('button', { name: 'More: Across', exact: true }).click({ delay: 120 });
  await expect(across).toHaveValue('2.92');
  await undo.click();
  await expect(across).toHaveValue(String(before.across / 100));

  // An emptied one goes along with the bed again.
  const left = field(page, 'From the left');
  await left.fill('');
  await left.press('Enter');
  await expect(left).toHaveValue(String(before.left / 100));
  await expect(undo).toBeDisabled();
  await press(page, 'Make smaller'); // a field that is typed in has the sheet all the way up
  await atRest(page);
  await press(page, 'Move right by 10 cm');
  await press(page, 'Show more');
  await expect(left).toHaveValue(String((before.left + 10) / 100));

  await openSection(page, 'Name');
  await field(page, 'Name').fill('Bean bed');
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await expect(thing(page, 'Bean bed')).toBeVisible();
});

test('nothing moves before Edit layout is on, or after Done', async ({ page }) => {
  await page.goto('./#/plot');
  const wayIn = page.getByRole('button', { name: 'Edit layout', exact: true });
  await expect(thing(page, 'Bed 5')).toBeVisible();
  await press(page, 'Edit layout');
  await choose(page, 'Bed 5');
  const before = await numbers(page);
  await press(page, 'Done');
  await expect(sheet(page)).toBeHidden();
  await expect(wayIn).toBeFocused();

  await thing(page, 'Bed 5').press('Enter');
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByTestId('edit-handles')).toBeHidden();
  await drag(page, thing(page, 'Bed 5'), 60, 40);
  await page.mouse.up();
  await press(page, 'Edit layout');
  expect(await numbers(page)).toEqual(before);
});

test('it fits a phone, in reach of a thumb', async ({ page }) => {
  const fits = async () => {
    const { width, small } = await misfits(page);
    expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
    expect(small).toEqual([]);
  };
  await startEditing(page);
  await press(page, 'Add');
  await expect(page.getByRole('dialog', { name: 'Add to the plot' })).toBeVisible();
  await fits();
  await press(page, 'Close');
  await press(page, 'The plot');
  await expect(page.getByRole('dialog', { name: 'The plot' })).toBeVisible();
  await press(page, 'Show more');
  await fits();
  await press(page, 'Close');
  await choose(page, 'Bed 5');
  await press(page, 'Show more');
  await fits();
  await openSection(page, 'Shape');
  await sheet(page).getByRole('radio', { name: 'Odd' }).check();
  await fits();
  await sheet(page).getByRole('radio', { name: 'Rectangle' }).check();
  await press(page, 'Repeat');
  await sheetAtRest(page);
  await expect(page.getByRole('button', { name: /^Add \d+ beds?$/ })).toBeVisible();
  await fits();
});

test('a bed is moved and turned from one row of buttons on the narrowest phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await startEditing(page);
  await choose(page, 'Bed 5');
  const row = sheet(page).getByRole('button', { name: /^(Move \w+ by|Turn by 90)/ });
  await expect(row).toHaveCount(5);
  const tops = await row.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  expect(await misfits(page)).toEqual({ width: 320, small: [] });
  await press(page, 'Turn by 90 degrees');
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
});
