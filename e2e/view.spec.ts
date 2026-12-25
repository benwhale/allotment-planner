import { expect, type Locator, type Page, test } from '@playwright/test';
import { beds, mapAtRest, misfits, openView, sheet, sheetAtRest, showExamples } from './helpers';

const bed = (page: Page, name: string) =>
  page
    .getByRole('group', { name: /^Map of/ })
    .getByRole('button', { name: new RegExp(`^${name}\\b`) });
const viewButton = (page: Page) => page.getByRole('button', { name: 'View options' });
const grid = (page: Page) => page.getByTestId('map-grid');
const placeOf = async (thing: Locator) => {
  const box = await thing.boundingBox();
  if (!box) throw new Error('It is not on the screen');
  return box;
};
/** Where the lowest edge of any bed is. */
const lowest = (page: Page) =>
  page.evaluate(() => {
    const beds = [...document.querySelectorAll('.map-target[data-target=bed]')];
    return Math.max(...beds.map((el) => el.getBoundingClientRect().bottom));
  });

test.beforeEach(async ({ page }) => {
  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
});

test('what is chosen in View shows at once, with the whole plot in sight above it', async ({
  page,
}) => {
  const home = await mapAtRest(page);
  await openView(page);
  const whole = await mapAtRest(page);
  expect(whole).toBeLessThan(home);
  const above = async () => {
    expect(await lowest(page)).toBeLessThanOrEqual((await placeOf(viewButton(page))).y);
  };
  await above();

  const north = page.getByRole('button', { name: /^Turn the map/ });
  const before = await north.getAttribute('aria-label');
  await sheet(page).getByRole('button', { name: 'Right' }).click();
  await expect(north).not.toHaveAccessibleName(before ?? '');
  await mapAtRest(page);
  await above();
  await sheet(page).getByRole('button', { name: 'Left' }).click();
  await expect(north).toHaveAccessibleName(before ?? '');

  await expect(grid(page)).toBeVisible();
  await sheet(page).getByText('Metre grid').click();
  await expect(grid(page)).toBeHidden();

  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  await mapAtRest(page, home);

  // The grid stays off on this phone until it is switched on again.
  await page.reload();
  await expect(bed(page, 'Bed 5')).toBeVisible();
  await expect(grid(page)).toBeHidden();
  await openView(page);
  await sheet(page).getByText('Metre grid').click();
  await expect(grid(page)).toBeVisible();
});

test('the plot swings round from exactly how it lay, also when it is close', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Holds each turn at its first moment.
  await page.evaluate(() => {
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...how) {
      const turn = animate.apply(this, how);
      turn.pause();
      return turn;
    };
  });
  const north = page.getByRole('button', { name: /^Turn the map/ });
  const place = async () => {
    const { x, y, width, height } = await placeOf(bed(page, 'Bed 5'));
    return [x, y, width, height];
  };
  for (const zooms of [0, 2]) {
    for (let i = 0; i < zooms; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.evaluate(() => document.querySelector('.map-table')?.getAnimations()[0]?.finish());
    await mapAtRest(page);
    const before = await place();
    const name = await north.getAttribute('aria-label');
    await north.click();
    await expect(north).not.toHaveAccessibleName(name ?? '');
    const start = await place();
    for (const [i, px] of before.entries()) expect(Math.abs((start[i] ?? 0) - px)).toBeLessThan(3);
  }
});

test('View makes way for a bed that is tapped, and comes in place of its sheet', async ({
  page,
}) => {
  await openView(page);
  await mapAtRest(page);
  const { x, y, width, height } = await placeOf(bed(page, 'Bed 8'));
  await page.mouse.click(x + width / 2, y + height / 2);
  await expect(sheet(page).getByRole('heading', { name: 'Bed 8' })).toBeVisible();
  await expect(sheet(page)).toHaveCount(1);
  await sheetAtRest(page);

  await viewButton(page).click();
  await expect(sheet(page).getByRole('heading', { name: 'View' })).toBeVisible();
  await expect(sheet(page)).toHaveCount(1);
  await expect(bed(page, 'Bed 8')).toHaveAttribute('aria-pressed', 'false');
  await expect(page).toHaveURL(/#\/plot$/);
  await sheetAtRest(page);

  // The button that opened it closes it as well.
  await viewButton(page).click();
  await expect(sheet(page)).toBeHidden();
});

test('View leads to the list, and the list back to the map', async ({ page }) => {
  await openView(page);
  await sheet(page).getByRole('button', { name: 'Show as a list' }).press('Enter');
  await expect(beds(page).first()).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Show the map' })).toBeFocused();
  await page.getByRole('button', { name: 'Show the map' }).press('Enter');
  await expect(bed(page, 'Bed 5')).toBeVisible();
  await expect(sheet(page)).toBeHidden();
});

test('the grid is always there while the layout is edited, and View is not', async ({ page }) => {
  await openView(page);
  await sheet(page).getByText('Metre grid').click();
  await expect(grid(page)).toBeHidden();
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await expect(grid(page)).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(viewButton(page)).toBeHidden();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(viewButton(page)).toBeVisible();
  await expect(sheet(page)).toBeHidden();
  await expect(grid(page)).toBeHidden();
});

test('a map that someone has moved stays where it is while its view is chosen', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoom = await mapAtRest(page);
  const before = await placeOf(bed(page, 'Bed 5'));
  await openView(page);
  expect(await mapAtRest(page)).toBe(zoom);
  expect(await placeOf(bed(page, 'Bed 5'))).toEqual(before);
});

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [844, 390],
  [1180, 820],
] as const) {
  test(`View fits a screen of ${width} × ${height}, with a layer on`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./#/dev/gallery');
    await showExamples(page);
    await page.goto('./#/plot');
    await viewButton(page).click();
    const example = page.getByText('Example', { exact: true });
    await example.click();
    await expect(page.getByRole('button', { name: 'Hide Example' })).toBeVisible();
    const { width: wide, small } = await misfits(page);
    expect(wide).toBeLessThanOrEqual(width);
    expect(small).toEqual([]);
  });
}
