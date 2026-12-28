import { expect, type Page, test } from '@playwright/test';
import { mapAtRest, misfits, openSection, sheet, sheetAtRest, showLayer } from './helpers';
import { sharpPictures, shoot } from './pictures';
import { plotWith, shed } from './things';

test.use(sharpPictures);

test.use({ serviceWorkers: 'block' }); // for the made-up weather

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });
/** The key ends in the month, which opens the choices. */
const monthButton = (page: Page, month: string) =>
  button(page, `${month}, change the month or the time of day`);
/** The choices of the layer, which its key opens. */
const choices = (page: Page) => page.getByRole('dialog', { name: 'Sun and shade', exact: true });
const choose = (page: Page, name: string) =>
  choices(page).getByRole('radio', { name, exact: true }).check();

async function expectKey(page: Page, words: string, month: string) {
  await expect(page.getByText(words, { exact: true })).toBeVisible();
  await expect(monthButton(page, month)).toBeVisible();
}

/** What stands on the plates of the map. */
async function plates(page: Page) {
  await mapAtRest(page);
  return page.locator('.map-label').allTextContents();
}

async function openChoices(page: Page, month: string) {
  await monthButton(page, month).click();
  await expect(choices(page)).toBeVisible();
  await sheetAtRest(page, choices(page));
}

/** Opens what the sheet of a bed tells about its sun. */
async function openSunOf(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).press('Enter');
  await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
  await openSection(page, 'Sun and shade');
}

test('the layer tells the hours of sun on each bed, in any month', async ({ page }) => {
  await plotWith(page, [shed]);
  await showLayer(page, 'Sun');
  await expectKey(page, 'Hours on a clear day in', 'June');
  await expect(page.getByText('6 or more', { exact: true })).toBeVisible();
  await expect(button(page, 'Bed 4, empty, about 14 hours of sun')).toBeVisible();
  // The trees that grow in it are in leaf, and what comes through leaves is no more than dappled light.
  await expect(button(page, 'Fruit bed, about 3 hours of sun')).toBeVisible();
  await openChoices(page, 'June');
  await choose(page, 'Mar');
  await expectKey(page, 'Hours on a clear day in', 'March');
  await expect(button(page, 'Bed 4, empty, about 9 hours of sun')).toBeVisible();
  await choices(page).getByRole('button', { name: 'Close' }).click();
  await expect(choices(page)).toBeHidden();
  expect(await plates(page)).toContain('9 h');

  // The names come back without the layer.
  await button(page, 'Hide Sun').click();
  await expect(button(page, 'Bed 4, empty')).toBeVisible();
  expect(await plates(page)).not.toContain('9 h');
});

test('the layer shows what is in the sun and what in shade at a time of day', async ({ page }) => {
  await plotWith(page, [shed]);
  await showLayer(page, 'Sun');
  await openChoices(page, 'June');
  await choose(page, '15:00');
  await expectKey(page, 'Shadows at 15:00 in', 'June');
  await expect(page.getByText('6 or more', { exact: true })).toBeHidden();
  await expect(button(page, 'Bed 4, empty, in the sun')).toBeVisible();
  await expect(button(page, 'Fruit bed, partly in shade')).toBeVisible();
  // Bare branches let some of it through.
  await expect(page.getByText('some sun', { exact: true })).toBeHidden();
  await choose(page, 'Mar');
  await expect(page.getByText('some sun', { exact: true })).toBeVisible();
  await choose(page, '18:00');
  await choose(page, 'Dec');
  await expectKey(page, 'The sun is down at 18:00 in', 'December');
  await expect(button(page, 'Bed 4, empty, in shade')).toBeVisible();
  await choose(page, 'All day');
  await expectKey(page, 'Hours on a clear day in', 'December');
  // Back puts the choices away, and the layer stays as it was chosen.
  await page.goBack();
  await expect(choices(page)).toBeHidden();
  await expect(monthButton(page, 'December')).toBeVisible();
});

test('taps alone reach every month, though they do not all fit', async ({ page }) => {
  await plotWith(page, [shed]);
  await showLayer(page, 'Sun');
  await openChoices(page, 'June');
  for (const month of ['Aug', 'Oct', 'Dec', 'Oct', 'Aug', 'Jun', 'Apr', 'Feb', 'Jan']) {
    const cell = choices(page).getByRole('radio', { name: month, exact: true });
    await expect(cell).toBeInViewport({ ratio: 0.95 });
    await cell.check();
  }
  await expectKey(page, 'Hours on a clear day in', 'January');
});

test('a bed tells what takes its sun, through the year', async ({ page }) => {
  await plotWith(page, [shed]);
  await openSunOf(page, 'Rhubarb bed');
  await expect(
    sheet(page).getByText(
      'On a clear day in June it gets about 8 hours of sun, which counts as full sun. In December it gets about 4 hours.',
    ),
  ).toBeVisible();
  const months = sheet(page).getByRole('list', { name: 'Sun on Rhubarb bed in each month' });
  await expect(months.getByRole('listitem').nth(5)).toContainText('June: 8 of 14 hours in the sun');
  const things = sheet(page).getByRole('list', { name: 'What stands in the way' });
  const theShed = things.getByRole('button', { name: /^Shed\b/ });
  await expect(theShed).toContainText(
    'About 2 hours in June, mostly in the morning, and 3 in March',
  );
  await theShed.click();
  await expect(sheet(page).getByRole('heading', { name: 'Shed', exact: true })).toBeVisible();
});

test('fits a phone', async ({ page }) => {
  await plotWith(page, [shed]);
  const { width } = page.viewportSize() ?? { width: 0 };
  await showLayer(page, 'Sun');
  await openChoices(page, 'June');
  expect(await misfits(page)).toEqual({ width, small: [] });
  await openSunOf(page, 'Fruit bed');
  expect(await misfits(page)).toEqual({ width, small: [] });
});

test('pictures of the sun and shade', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await plotWith(page, [shed]);
  const picture = (name: string) => shoot(page, `sun-${name}`, info.project.name);
  await showLayer(page, 'Sun');
  await openChoices(page, 'June');
  await picture('choices');
  await choices(page).getByRole('button', { name: 'Close' }).click();
  await expect(choices(page)).toBeHidden();
  await mapAtRest(page);
  await picture('layer');
  await openChoices(page, 'June');
  await choose(page, '9:00');
  await choices(page).getByRole('button', { name: 'Close' }).click();
  await expect(choices(page)).toBeHidden();
  await mapAtRest(page);
  await picture('shadows');
  await openSunOf(page, 'Fruit bed');
  const title = sheet(page).getByRole('heading', { name: 'Sun and shade', exact: true });
  await title.evaluate((el) => el.scrollIntoView());
  await picture('bed');
});
