import { expect, type Locator, type Page, test } from '@playwright/test';
import { heading, listForNextYear, mapAtRest, misfits, tab } from './helpers';

/** From the smallest window that counts as one to a large screen. */
const computer = { width: 1280, height: 720 };
const sizes = [computer, { width: 1920, height: 1080 }];

const today = (page: Page) => page.getByRole('complementary', { name: 'Today' });
/** On the map. A list beside it can name the bed as well. */
const bed = (page: Page) =>
  page.getByRole('group', { name: /^Map of/ }).getByRole('button', { name: /^Bed 5\b/ });
const placeOf = async (thing: Locator) => {
  const box = await thing.boundingBox();
  if (!box) throw new Error('It is not on the screen');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};

/** Takes the line with what is to check from above the map, which is higher once that has gone. */
async function settleChecks(page: Page) {
  const settle = page.getByRole('button', { name: 'They’re all right' });
  await settle.click();
  await expect(settle).toHaveCount(0);
}

test.beforeEach(({ page }) => page.setViewportSize(computer));

test('Today stands beside the plot, and a bed takes its place without moving the map', async ({
  page,
}) => {
  await page.goto('./#/today');
  await expect(heading(page, 'My plot')).toBeVisible();
  await expect(tab(page, 'Plot')).toHaveAttribute('aria-current', 'page');
  await expect(tab(page, 'Today')).toBeHidden();
  await expect(today(page).getByRole('heading', { name: 'Jobs' })).toBeVisible();
  const zoom = await mapAtRest(page);
  const place = await placeOf(bed(page));
  // The whole plot is clear of it.
  const east = await placeOf(page.getByRole('button', { name: /^East hedge\b/ }));
  expect(east.right).toBeLessThanOrEqual((await placeOf(today(page))).x);

  // The button of a bed is for the keyboard. A press goes to the map itself.
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2);
  const panel = page.getByRole('complementary', { name: 'Bed 5' });
  for (const name of ['Watered', 'Log', 'Plant']) {
    await expect(panel.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect(today(page)).toBeHidden();
  expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
  expect(await placeOf(bed(page))).toEqual(place);

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(today(page)).toBeVisible();
  expect(await placeOf(bed(page))).toEqual(place);

  await today(page).getByRole('button', { name: 'Log something you’ve done' }).click();
  await expect(page.getByRole('complementary', { name: 'What did you do?' })).toBeVisible();
});

test('what a mode works with takes the place of Today, and the plot keeps its size and place', async ({
  page,
}) => {
  await page.goto('./#/plot');
  // That line over the map is not there in a mode.
  await settleChecks(page);
  const zoom = await mapAtRest(page);
  const place = await placeOf(bed(page));

  await page.getByRole('button', { name: 'Edit layout' }).click();
  const add = page.getByRole('complementary', { name: 'Add to the plot' });
  await expect(add).toBeVisible();
  await expect(today(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeHidden();
  expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
  expect(await placeOf(bed(page))).toEqual(place);

  // Two clicks are for one bed, so one Undo takes it back.
  await add.getByRole('button', { name: /^Round bed/ }).dblclick();
  const undo = page
    .getByRole('group', { name: 'Edit layout' })
    .getByRole('button', { name: 'Undo' });
  await undo.click();
  await expect(undo).toBeDisabled();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(today(page)).toBeVisible();
  expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
  expect(await placeOf(bed(page))).toEqual(place);
});

test('a crop is dragged from the side onto a bed, and back out of it', async ({ page }) => {
  await listForNextYear(page, 'Leek', 'Courgette');
  await page.goto('./#/plot?tool=sketch&season=2027');
  const waiting = page.getByRole('complementary', { name: 'No bed yet' });
  const leek = waiting.getByRole('button', { name: 'Leek', exact: true });
  await expect(leek).toBeVisible();
  await mapAtRest(page);
  const from = await placeOf(leek);
  const to = await placeOf(bed(page));
  const middle = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  await page.mouse.move(from.x + 40, from.y + 40);
  await page.mouse.down();
  await page.mouse.move(from.x - 40, from.y + 60, { steps: 4 });
  await expect(page.getByTestId('carried')).toBeVisible();
  await page.mouse.move(middle.x, middle.y, { steps: 6 });
  await page.mouse.up();
  await expect(leek).toHaveCount(0);
  await expect(bed(page)).toHaveAccessibleName(/leek/i);

  // At the speed of a hand: the first move ends outside the crop that was near its edge.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(leek).toBeVisible();
  const again = await placeOf(leek);
  await page.mouse.move(again.x + 5, again.y + 40);
  await page.mouse.down();
  await page.mouse.move(middle.x, middle.y, { steps: 5 });
  await page.mouse.up();
  await expect(leek).toHaveCount(0);

  const undo = page.getByRole('button', { name: 'Undo' });
  await undo.click();
  await expect(leek).toBeVisible();
  // Without a drag: the crop, then the bed.
  await leek.click();
  await page.mouse.click(middle.x, middle.y);
  await expect(leek).toHaveCount(0);
});

test('a mouse that rests on a bed is told what it is', async ({ page }) => {
  await page.goto('./#/plot');
  await mapAtRest(page);
  const { x, y, width, height } = await placeOf(bed(page));
  await page.mouse.move(x + width / 2, y + height / 2);
  const name = page.getByTestId('hover-name');
  await expect(name).toHaveText(/^Bed 5\b/);
  const box = await page.getByRole('group', { name: /^Map of/ }).boundingBox();
  if (!box) throw new Error('There is no map');
  await page.mouse.move(box.x + 4, box.y + 4);
  await expect(name).toHaveCount(0);

  // The plot lies the same way round when the sketch is what was opened first.
  const isLevel = width > height;
  await page.goto('./#/plot?tool=sketch&season=2027');
  await page.reload();
  await mapAtRest(page);
  const sketched = await placeOf(bed(page));
  expect(sketched.width > sketched.height).toBe(isLevel);
});

test('the plot is clear of Today again when Done is pressed with a bed open', async ({ page }) => {
  await page.goto('./#/plot');
  // That line comes and goes with the mode, and would have the map look at its size again.
  await settleChecks(page);
  const zoom = await mapAtRest(page);
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await bed(page).press('Enter');
  await expect(page.getByRole('complementary', { name: 'Bed 5' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(today(page)).toBeVisible();
  await mapAtRest(page, zoom);
  const east = await placeOf(page.getByRole('button', { name: /^East hedge\b/ }));
  expect(east.right).toBeLessThanOrEqual((await placeOf(today(page))).x);
});

test('the plot does not turn for a mode in a window that is nearly square', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
  await page.goto('./#/plot');
  await mapAtRest(page);
  const isLevel = async () => {
    const { width, height } = await placeOf(bed(page));
    return width > height;
  };
  const before = await isLevel();
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await mapAtRest(page);
  expect(await isLevel()).toBe(before);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(today(page)).toBeVisible();
  await mapAtRest(page);
  expect(await isLevel()).toBe(before);
});

test('a tool that a form has on leaves the map where it is', async ({ page }) => {
  await page.goto('./#/plot');
  await settleChecks(page);
  await bed(page).press('Enter');
  await page.getByRole('button', { name: 'Plant', exact: true }).click();
  await page.getByRole('button', { name: /^Leek/ }).first().click();
  const own = page.getByText('My own', { exact: true });
  await own.scrollIntoViewIfNeeded();
  const zoom = await mapAtRest(page);
  await own.click();
  await expect(page.getByTestId('planting-space')).toBeAttached();
  await expect(page.locator('[data-standing-panel]')).toBeAttached();
  expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
});

test('what opens from Today opens in its place, and Back finds it as it was', async ({ page }) => {
  await page.goto('./#/plot');
  const zoom = await mapAtRest(page);
  const place = await placeOf(bed(page));
  const stays = async () => {
    expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);
    expect(await placeOf(bed(page))).toEqual(place);
    await expect(tab(page, 'Plot')).toBeVisible();
  };
  const back = page.getByRole('button', { name: 'Back' });
  const row = today(page).getByRole('button', { name: /^No hurry/ });
  await row.click();
  await expect(page.getByRole('complementary', { name: 'No hurry' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No hurry' })).toBeFocused();
  await expect(today(page)).toBeHidden();
  await stays();
  await back.click();
  await expect(row).toBeInViewport();
  await expect(row).toBeFocused();

  await today(page).getByRole('button', { name: 'Log something you’ve done' }).click();
  await page.getByRole('button', { name: 'Watered' }).click();
  const where = page.getByRole('complementary', { name: 'Watered' });
  await stays();
  // A bed can be opened on the plot meanwhile.
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2);
  await expect(page.getByRole('complementary', { name: 'Bed 5' })).toBeVisible();
  await page.keyboard.press('Escape');
  await where.getByRole('button', { name: /^Bed 5/ }).click();
  await expect(today(page)).toBeVisible();
  await stays();

  // From another tab it is a page of its own, and the plot does not jump in.
  await tab(page, 'Journal').click();
  await expect(heading(page, 'Journal')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: /^Log/ }).first().click();
  await expect(heading(page, 'What did you do?')).toBeVisible();
  await expect(page.getByRole('group', { name: /^Map of/ })).toHaveCount(0);
});

test('a mode, a bed and a narrower window leave what is typed beside the plot', async ({
  page,
}) => {
  await page.goto('./#/plot');
  await today(page).getByRole('button', { name: 'Log something you’ve done' }).click();
  await page.getByRole('button', { name: 'Note', exact: true }).click();
  const note = page.getByRole('textbox').first();
  await note.fill('The gate sticks');
  // Another day on the plot would take the note away.
  await expect(page.locator('[data-strip]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit layout' }).click();
  await expect(page.getByRole('complementary', { name: 'Add to the plot' })).toBeVisible();
  await expect(note).toBeHidden();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(note).toHaveValue('The gate sticks');

  // A bed takes its place, and gives it back.
  const place = await placeOf(bed(page));
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2);
  await expect(page.getByRole('complementary', { name: 'Bed 5' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(note).toHaveValue('The gate sticks');

  await page.setViewportSize({ width: 1100, height: 720 });
  await expect(page.getByRole('group', { name: /^Map of/ })).toHaveCount(0);
  await expect(note).toHaveValue('The gate sticks');
  await page.setViewportSize(computer);
  await expect(page.getByRole('group', { name: /^Map of/ })).toBeVisible();
  await expect(note).toHaveValue('The gate sticks');

  // Once it is saved, the next one starts empty.
  await page.getByRole('button', { name: 'Save note' }).click();
  await today(page).getByRole('button', { name: 'Log something you’ve done' }).click();
  await page.getByRole('button', { name: 'Note', exact: true }).click();
  await expect(note).toHaveValue('');
});

test('a window that gets narrower has Today on its own tab again', async ({ page }) => {
  await page.goto('./#/plot');
  await expect(today(page)).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 720 });
  await expect(today(page)).toHaveCount(0);
  await tab(page, 'Today').click();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('the year is planned with the plot at one side and the beds at the other', async ({
  page,
}) => {
  await listForNextYear(page, 'Leek', 'Courgette');
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  const use = page.getByRole('button', { name: 'Apply this plan' });
  await expect(use).toBeVisible();
  const first = page.getByRole('list', { name: 'Beds in 2027' });
  expect((await placeOf(use)).right).toBeLessThan((await placeOf(first)).x);
  // The picture and its buttons stay while the beds are read.
  await page.mouse.move(computer.width - 200, 500);
  await page.getByRole('button', { name: 'Open your seeds' }).scrollIntoViewIfNeeded();
  await expect(use).toBeInViewport();

  await page.goto('./#/plan');
  const open = page.getByRole('button', { name: 'Open my draft' });
  const year = page.getByRole('radio', { name: '2027' });
  expect((await placeOf(open)).right).toBeLessThan((await placeOf(year)).x);
  // The picture is of the season to come, also beside another year.
  await page.getByRole('radio', { name: '2026' }).click();
  const strip = await placeOf(page.getByRole('slider', { name: 'Day shown on the plot' }));
  const bed = page.getByRole('heading', { name: /^Bed \d in 2027$/ });
  await expect(async () => {
    await page.mouse.click((strip.x + strip.right) / 2, strip.y - 45);
    await expect(bed).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.keyboard.press('Escape');
  await expect(bed).toHaveCount(0);
  await page.getByRole('radio', { name: '2027' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  expect((await placeOf(open)).bottom).toBeLessThan((await placeOf(year)).y);
});

test('every page fits', async ({ page }) => {
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const path of [
      'plot',
      'plan',
      'plan/list',
      'plan/calendar',
      'plan/rotation',
      'plan/gaps',
      'plan/crops',
      'plan/choose',
      'journal',
      'settings',
    ]) {
      await page.goto(`./#/${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await misfits(page), path).toEqual({ width: size.width, small: [] });
    }
  }
});
