import { expect, type Locator, type Page, test } from '@playwright/test';
import { heading, listForNextYear, mapAtRest, misfits, tab } from './helpers';

/** From the smallest window that counts as one to a large screen. */
const computer = { width: 1280, height: 720 };
const sizes = [computer, { width: 1920, height: 1080 }];

const today = (page: Page) => page.getByRole('complementary', { name: 'Today' });
const bed = (page: Page) => page.getByRole('button', { name: /^Bed 5\b/ });
const placeOf = async (thing: Locator) => {
  const box = await thing.boundingBox();
  if (!box) throw new Error('It is not on the screen');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};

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
  await expect(heading(page, 'What did you do?')).toBeVisible();
});

test('editing the layout has all the room, and gives it back', async ({ page }) => {
  await page.goto('./#/plot');
  const zoom = await mapAtRest(page);
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await expect(today(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(today(page)).toBeVisible();
  await mapAtRest(page, zoom);
});

test('the plot is clear of Today again when Done is pressed with a bed open', async ({ page }) => {
  await page.goto('./#/plot');
  // That line comes and goes with the mode, and would have the map look at its size again.
  await page.getByRole('button', { name: 'They’re all right' }).click();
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
  await page.getByRole('button', { name: 'They’re all right' }).click();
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
  const use = page.getByRole('button', { name: 'Use this plan' });
  await expect(use).toBeVisible();
  const first = page.getByRole('button', { name: /^Use this bed/ }).first();
  expect((await placeOf(use)).right).toBeLessThan((await placeOf(first)).x);
  // The picture and its buttons stay while the beds are read.
  await page.mouse.move(computer.width - 200, 500);
  await page.getByRole('button', { name: 'Use all of it' }).scrollIntoViewIfNeeded();
  await expect(use).toBeInViewport();

  await page.goto('./#/plan');
  const open = page.getByRole('button', { name: 'Open my draft' });
  const year = page.getByRole('radio', { name: '2027' });
  expect((await placeOf(open)).right).toBeLessThan((await placeOf(year)).x);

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
