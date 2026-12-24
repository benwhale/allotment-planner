import { expect, type Page, test } from '@playwright/test';
import { heading, mapAtRest, misfits, sheet, sheetAtRest } from './helpers';

/** The app takes the date from the clock, so a test can visit any season. */
const goToDate = (page: Page, date: string) => page.clock.setFixedTime(`${date}T10:00:00`);

async function openBed(page: Page, name: string) {
  await page.goto('./#/plot');
  await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).press('Enter');
  // With a key, because the sheet grows by a line when it knows whose roots reach the bed. A tap in
  // that moment ends beside the button.
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
}

/** Opens the form for a crop in a bed. */
async function choose(page: Page, bed: string, crop: string) {
  await openBed(page, bed);
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${crop}`) })
    .click();
}
const add = (page: Page) => sheet(page).getByRole('button', { name: /^Add \d/ });

const growing = (page: Page) =>
  sheet(page).getByRole('list', { name: 'Growing now and next' }).getByRole('button');
const step = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Steps' }).getByRole('button', { name });

test('a bed is planted in four taps, without a connection', async ({ page, context }) => {
  await goToDate(page, '2027-02-20');
  await openBed(page, 'Bed 5');
  await context.setOffline(true);
  await expect(sheet(page).getByText('Nothing has been planted here yet.')).toBeVisible();

  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).tap();
  await sheet(page).getByRole('button', { name: /^Leek/ }).tap();
  await sheet(page).getByRole('button', { name: 'Musselburgh' }).tap();
  // The bed is 3 m by 1.2 m. Leeks stand 15 cm apart in rows 30 cm apart: 4 rows of 20.
  await expect(sheet(page).getByText('4 rows of 20, 15 cm apart')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Add 80 leeks' }).tap();

  await expect(page.getByText('80 leeks added to Bed 5')).toBeVisible();
  await expect(growing(page)).toHaveText([/^Leek ‘Musselburgh’Sow /]);
  await page.getByRole('button', { name: 'Undo' }).tap();
  await expect(growing(page)).toHaveCount(0);
});

test('the map is close to a bed for as long as its sheet is open for planting', async ({
  page,
}) => {
  await goToDate(page, '2027-02-20');
  await page.goto('./#/plot');
  const whole = await mapAtRest(page);
  const isClose = () => expect.poll(() => mapAtRest(page)).toBeGreaterThan(whole * 1.2);
  const close = async () => {
    await sheetAtRest(page);
    await sheet(page).getByLabel('Close').tap();
    await expect(sheet(page)).toBeHidden();
    await mapAtRest(page, whole);
  };
  const plant = () => sheet(page).getByRole('button', { name: 'Plant', exact: true }).tap();
  await openBed(page, 'Bed 5');
  await plant();
  await isClose();
  // The sheet comes all the way up for the keyboard, and goes back down with the new plants.
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('leek');
  await sheet(page).getByRole('button', { name: /^Leek/ }).tap();
  await add(page).tap();
  await expect(growing(page)).toHaveCount(1);
  await sheetAtRest(page);
  await isClose();
  await close();

  // Closed halfway, with the list of crops still on the sheet as it slides away.
  await openBed(page, 'Bed 5');
  await plant();
  await isClose();
  await close();
});

test('repeat sowings are changed one at a time or together', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await openBed(page, 'Bed 5');
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('loose leaf');
  await sheet(page)
    .getByRole('button', { name: /^Lettuce, loose-leaf/ })
    .click();
  await sheet(page).getByLabel('How to start it').selectOption('Sow in the ground');
  await sheet(page).getByText('Pick a date').click();
  await sheet(page).getByLabel('Sow from').fill('2027-05-01');
  await sheet(page).getByRole('switch', { name: 'Repeat sowings' }).check();
  await sheet(page).getByRole('textbox', { name: 'Days between them' }).fill('20');
  await sheet(page).getByRole('button', { name: 'Add 4 sowings' }).click();
  const planned = ['1 to 7 May', '21 to 27 May', '10 to 16 Jun', '30 Jun to 6 Jul'];
  await expect(growing(page)).toHaveText(
    planned.map((when, i) => new RegExp(`Sowing ${i + 1} of 4. Sow outdoors ${when}.`)),
  );

  // The second one and those after it, a week later.
  await growing(page).nth(1).click();
  await step(page, 'Sow outdoors').click();
  await page.getByLabel('From').fill('2027-05-28');
  await page.getByText('This and later ones').click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(step(page, 'Sow outdoors')).toContainText('28 May to 3 Jun');
  const others = page.getByRole('list', { name: 'The other sowings' }).getByRole('button');
  await expect(others).toHaveText([/1 to 7 May/, /17 to 23 Jun/, /7 to 13 Jul/]);

  // The variety of them all.
  await page.getByRole('button', { name: 'Say which variety' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salad Bowl' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await others.last().click();
  await expect(heading(page, 'Lettuce, loose-leaf ‘Salad Bowl’')).toBeVisible();
  await expect(page.getByText('Sowing 4 of 4.')).toBeVisible();

  // Only the last one goes.
  await page.getByRole('button', { name: 'Delete this sowing' }).click();
  await expect(growing(page)).toHaveText([/Sowing 1 of 3/, /Sowing 2 of 3/, /Sowing 3 of 3/]);
});

test('a late sowing moves the rest of the plan', async ({ page }) => {
  await goToDate(page, '2027-04-20');
  await choose(page, 'Bed 5', 'Beetroot');
  await add(page).click();
  await growing(page).first().click();
  const harvest = step(page, 'Start lifting');
  const planned = await harvest.innerText();

  // Five weeks later it is sown at last.
  await goToDate(page, '2027-05-25');
  await page.reload();
  await page.getByRole('checkbox', { name: 'Sow outdoors: done today' }).click();
  await expect(step(page, 'Sown outdoors')).toContainText('Tue 25 May');
  await expect(harvest).not.toHaveText(planned);
  await expect(page.getByText('Sown outdoors Tue 25 May. Ready to lift from about')).toBeVisible();
});

test('a crop that is in the ground already is dated from the day it was sown', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await choose(page, 'Bed 5', 'Broad bean');
  await sheet(page).getByText('Pick a date').click();
  await sheet(page).getByLabel('Sow from').fill('2026-11-10');
  await expect(sheet(page).getByText('That day has gone by.')).toBeVisible();
  await expect(add(page)).toBeDisabled();

  await sheet(page).getByText('Growing now', { exact: true }).click();
  await sheet(page).getByLabel('Sown on').fill('2026-11-10');
  await add(page).click();
  // Sown in autumn, so for early summer. Beans that are sown in spring are later.
  await expect(growing(page)).toHaveText([
    /Sown outdoors Tue 10 Nov. Ready to pick from about \w+ (May|Jun)./,
  ]);
});

test('a few plants are counted one by one', async ({ page }) => {
  await goToDate(page, '2027-05-10');
  await choose(page, 'Bed 5', 'Tomato, outdoor');
  await expect(add(page)).toHaveText('Add 6 outdoor tomato plants');
  await sheet(page).getByRole('button', { name: 'Less: Plants' }).click();
  await expect(add(page)).toHaveText('Add 5 outdoor tomato plants');
});

test('what is picked every year stays until it is cleared', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await openBed(page, 'Rhubarb bed');
  await expect(growing(page)).toHaveText([/Start pulling from about \w+ (Mar|Apr)./]);
  await expect(sheet(page).getByRole('checkbox')).toHaveCount(0);

  await growing(page).click();
  // It was there before the app. Whoever knows since when can still say so.
  await expect(page.getByRole('checkbox', { name: /^Planted/ })).toHaveCount(0);
  await step(page, 'Planted Not noted').click();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await page.getByLabel('Done on').fill('2019-03-10');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Rhubarb planted in Mar 2019')).toBeVisible();
  await expect(page.getByText(/^Planted Mar 2019\. Start pulling from about/)).toBeVisible();

  // A season that would only come after the clearing is not one to plan for.
  const from = page.getByRole('textbox', { name: 'From' });
  await step(page, 'Clear the ground Not planned').click();
  await page.getByRole('radio', { name: 'Change the plan' }).check();
  await from.fill('2027-10-01');
  await page.getByRole('button', { name: 'Save' }).click();
  await step(page, 'Start pulling').click();
  await from.fill('2027-09-01');
  await expect(page.getByText(/^The ground is cleared on Fri 1 Oct, before that/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await page.keyboard.press('Escape');

  // Once it is to go before it can be picked again, nobody asks about picking it.
  await step(page, 'Clear the ground').click();
  await from.fill('2027-01-04');
  await expect(page.getByText(/^Nothing to pull before the ground is cleared/)).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Planted Mar 2019. Clear the ground from Mon 4 Jan.')).toBeVisible();
  await expect(page.getByText('Start pulling')).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'Clear the ground: done today' }).click();
  await expect(page.getByText('Cleared Thu 24 Dec.')).toBeVisible();
  await page.getByRole('button', { name: 'Show Rhubarb bed' }).click();
  await expect(sheet(page).getByText('Nothing is growing here')).toBeVisible();
});

test('deleting a planting leads to its bed, also when nothing was open before', async ({
  page,
  context,
}) => {
  await goToDate(page, '2027-04-20');
  await choose(page, 'Bed 5', 'Beetroot');
  await add(page).click();
  await growing(page).click();
  await expect(heading(page, 'Beetroot')).toBeVisible();

  const other = await context.newPage();
  await goToDate(other, '2027-04-20');
  await other.goto(page.url());
  await other.getByRole('button', { name: 'Delete it' }).click();
  await expect(sheet(other).getByRole('heading', { name: 'Bed 5' })).toBeVisible();
});

test('fits a phone, with every control big enough', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = { width: 390, small: [] };
  await openBed(page, 'Bed 8');
  expect(await misfits(page), 'the bed').toEqual(fits);
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  expect(await misfits(page), 'the crops').toEqual(fits);
  await sheet(page)
    .getByRole('button', { name: /^Lettuce, loose-leaf/ })
    .click();
  await sheet(page).getByRole('switch', { name: 'Repeat sowings' }).check();
  expect(await misfits(page), 'the form').toEqual(fits);
  await sheet(page)
    .getByRole('button', { name: /^Add \d sowings/ })
    .click();
  await growing(page).nth(1).click();
  await expect(page.getByRole('list', { name: 'Steps' })).toBeVisible();
  expect(await misfits(page), 'a planting').toEqual(fits);
  await page.getByRole('list', { name: 'Steps' }).getByRole('button').first().click();
  await expect(page.getByRole('dialog', { name: /^Sow/ })).toBeVisible();
  expect(await misfits(page), 'a date').toEqual(fits);
});
