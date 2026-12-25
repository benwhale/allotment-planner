/** Crops that share the same ground, with the three sisters as the example. */
import { expect, type Page, test } from '@playwright/test';
import { heading, mapAtRest, misfits, putAway, sheet } from './helpers';

const goToDate = (page: Page, date: string) => page.clock.setFixedTime(`${date}T10:00:00`);
const sisters = 'Sweetcorn, climbing French beans and winter squashes';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const growing = (page: Page) =>
  sheet(page).getByRole('list', { name: 'Growing now and next' }).getByRole('button');
const tick = (page: Page, name: RegExp | string) =>
  sheet(page).getByRole('switch', { name }).check();

/** Opens the form for a crop in the bed whose sheet is open. */
async function plant(page: Page, crop: string) {
  await button(page, 'Plant').click();
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill(crop);
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${crop}`) })
    .click();
}

/** Opens the form for sweetcorn in a bed that has nothing in it. */
async function plantSweetcorn(page: Page) {
  await goToDate(page, '2027-03-20');
  await page.goto('./#/plot');
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  await button(page, 'Show more').press('Enter');
  await plant(page, 'Sweetcorn');
}

/** Plans sweetcorn with climbing beans and squash among it, in one step. */
async function planSisters(page: Page) {
  await plantSweetcorn(page);
  await tick(page, 'Grow something among the sweetcorn');
  await tick(page, 'Climbing French bean');
  await tick(page, 'Winter squash');
  await button(page, 'Plan 3 crops').click();
  await expect(growing(page)).toHaveCount(3);
  await putAway(page, `${sisters} planned in Bed 5`);
}

/** Opens the page of the sweetcorn from its bed. */
async function openSweetcorn(page: Page) {
  await growing(page)
    .filter({ hasText: /^Sweetcorn/ })
    .click();
  await expect(heading(page, 'Sweetcorn')).toBeVisible();
}

test('the three sisters go into a bed in one step', async ({ page }) => {
  await plantSweetcorn(page);
  // What does well there is only listed for those who want it.
  const beans = sheet(page).getByRole('switch', { name: 'Climbing French bean' });
  await expect(beans).toHaveCount(0);
  await tick(page, 'Grow something among the sweetcorn');
  await expect(sheet(page).getByText(/these are the three sisters/)).toBeVisible();
  await expect(
    sheet(page).getByText('They climb the sweetcorn, so they need no canes.'),
  ).toBeVisible();
  await beans.check();
  await tick(page, 'Winter squash');
  // Squash and pumpkins both cover the ground, and there is not enough of that for both.
  await expect(sheet(page).getByRole('switch', { name: 'Pumpkin' })).toBeDisabled();
  expect(await misfits(page)).toEqual({ width: page.viewportSize()?.width, small: [] });
  await button(page, 'Plan 3 crops').click();

  await expect(page.getByText(`${sisters} planned in Bed 5`)).toBeVisible();
  await expect(growing(page)).toHaveText([
    /^SweetcornSow indoors /,
    /^Climbing French beanAmong the sweetcorn\. Sow outdoors /,
    /^Winter squashAmong the sweetcorn\. Sow indoors /,
  ]);
  await button(page, 'Undo').click();
  await expect(growing(page)).toHaveCount(0);
});

test('beans for a bed that is full of sweetcorn go up it, unless they are to wait', async ({
  page,
}) => {
  await plantSweetcorn(page);
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ sweetcorn/ })
    .click();
  await putAway(page, /sweetcorn.* planned in Bed 5$/);
  await plant(page, 'Climbing French bean');
  const among = sheet(page).getByRole('switch', { name: 'Among the sweetcorn' });
  await expect(among).toBeChecked();
  await expect(among).toHaveAccessibleDescription(
    'They climb the sweetcorn, so they need no canes.',
  );
  await among.uncheck();
  await expect(sheet(page).getByText(/^They go in after the sweetcorn/)).toBeVisible();
  // What it would come to can be read before it is ticked again.
  await expect(among).toHaveAccessibleDescription(/^\d+ plants\. Sow outdoors from .+ no canes\.$/);
  await among.check();
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ climbing French bean plants$/ })
    .click();
  await expect(growing(page)).toHaveText([
    /^SweetcornSow indoors /,
    /^Climbing French beanAmong the sweetcorn\. Sow outdoors /,
  ]);
});

test('what grows among a crop goes along to another bed, and out of it', async ({ page }) => {
  await planSisters(page);
  await openSweetcorn(page);
  await button(page, 'Move to another bed').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Bed 7/ })
    .click();
  await expect(
    sheet(page).getByText('What is planned among the sweetcorn goes along.'),
  ).toBeVisible();
  await button(page, 'Move 3 crops here').click();
  await putAway(page, `${sisters} moved to Bed 7`);
  await expect(sheet(page).getByRole('heading', { name: 'Bed 7' })).toBeVisible();
  await expect(growing(page)).toHaveText([
    /^Sweetcorn/,
    /Among the sweetcorn/,
    /Among the sweetcorn/,
  ]);

  await openSweetcorn(page);
  const together = page.getByRole('switch', {
    name: 'With the climbing French beans and winter squashes',
  });
  await expect(together).toBeChecked();
  await button(page, 'Take them all out of the bed').click();
  await expect(growing(page)).toHaveCount(0);
  await button(page, 'Show the list').click();
  const waiting = page.getByRole('list', { name: 'No bed yet' });
  for (const crop of ['Sweetcorn', 'Climbing French bean', 'Winter squash']) {
    await expect(waiting.getByRole('button', { name: crop })).toBeVisible();
  }
});

test('a crop joins others on the ground that they have', async ({ page }) => {
  await planSisters(page);
  await openSweetcorn(page);
  const mates = page.getByRole('list', { name: 'What shares its ground' }).getByRole('button');
  await expect(mates).toHaveText([/^Climbing French bean/, /^Winter squash/]);
  await button(page, 'Grow something among it').click();
  await tick(page, 'Lettuce, hearting');
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ hearting lettuce plants$/ })
    .click();
  await expect(growing(page)).toHaveCount(4);

  // Each has a page of its own, which leads to the others.
  await growing(page)
    .filter({ hasText: /^Lettuce, hearting/ })
    .click();
  await expect(heading(page, 'Lettuce, hearting')).toBeVisible();
  await expect(page.getByText(/before they are in the way of the sweetcorn\.$/)).toBeVisible();
  await mates.filter({ hasText: 'Climbing French bean' }).click();
  await expect(heading(page, 'Climbing French bean')).toBeVisible();
  await expect(page.getByText('One at the foot of each plant that they climb.')).toBeVisible();

  // It can have ground of its own again, or leave the others where they are.
  await button(page, 'Drop it').click();
  await expect(growing(page)).toHaveText([/^Sweetcorn/, /^Lettuce/, /^Winter squash/]);
});

test('a mix that was missed is planned again together', async ({ page }) => {
  await planSisters(page);
  await openSweetcorn(page);
  await goToDate(page, '2027-08-01');
  await page.reload();
  const missed = page.getByText('Too late this season.');
  await expect(missed).toBeVisible();
  await expect(
    page.getByText('The climbing French beans and winter squashes among it go along.'),
  ).toBeVisible();
  await button(page, 'Plan it again').click();
  await putAway(page, 'Planned again');
  await expect(missed).toBeHidden();
  const mates = page.getByRole('list', { name: 'What shares its ground' }).getByRole('button');
  await expect(mates).toHaveText([/^Climbing French bean/, /^Winter squash/]);
  await mates.filter({ hasText: 'Climbing French bean' }).click();
  await expect(heading(page, 'Climbing French bean')).toBeVisible();
  await expect(missed).toBeHidden();
  await expect(page.getByText('They climb the sweetcorn, so they need no canes.')).toBeVisible();
  await expect(page.getByText('Too soon for the sweetcorn.')).toBeHidden();
});

test('what is too late for this year is not on offer among a crop', async ({ page }) => {
  await plantSweetcorn(page);
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ sweetcorn/ })
    .click();
  await openSweetcorn(page);
  for (const [date, step] of [
    ['2027-05-01', 'Sow indoors'],
    ['2027-06-08', 'Plant out'],
  ] as const) {
    await goToDate(page, date);
    await page.reload();
    await page.getByRole('checkbox', { name: `${step}: done today` }).click();
    await expect(page.getByRole('checkbox', { name: `${step}: done today` })).toHaveCount(0);
  }
  await goToDate(page, '2027-07-06');
  await page.reload();
  await button(page, 'Grow something among it').click();
  await expect(
    sheet(page).getByText(
      'It is too late to start climbing French beans, winter squashes and pumpkins there.',
    ),
  ).toBeVisible();
  const open = sheet(page).getByRole('list', { name: 'What does well among the sweetcorn' });
  await expect(open.getByRole('switch')).toHaveCount(2);

  // Any other crop that would only be there after the sweetcorn has the bed to itself.
  await button(page, 'Choose another crop').click();
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('Broad bean');
  await sheet(page)
    .getByRole('button', { name: /^Broad bean/ })
    .click();
  await expect(
    sheet(page).getByText(/together with the sweetcorn for long enough, so they/),
  ).toBeVisible();
  await expect(sheet(page).getByRole('switch', { name: 'Among the sweetcorn' })).toHaveCount(0);
});

test('the sketch has one tile for crops that share their ground, and moves them together', async ({
  page,
}) => {
  await planSisters(page);
  await page.goto('./#/plot?tool=sketch&season=2027');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await mapAtRest(page);
  const map = page.getByRole('group', { name: /^Map of/ });
  const bed = (name: string) => map.getByRole('button', { name: new RegExp(`^${name}\\b`) });
  await expect(map.getByText('+2', { exact: true })).toBeVisible();
  await bed('Bed 5').press('Enter');
  await expect(
    page.getByText('With climbing French beans and winter squashes among it.'),
  ).toBeVisible();
  await button(page, 'Move').click();
  await bed('Bed 7').press('Enter');
  await expect(page.getByRole('paragraph').filter({ hasText: 'moved to Bed 7' })).toBeVisible();
  await expect(bed('Bed 7')).toHaveAccessibleName(/Sweetcorn/);
  await expect(bed('Bed 7')).toHaveAccessibleName(/Winter squash/);
  await expect(bed('Bed 5')).not.toHaveAccessibleName(/Sweetcorn|squash|bean/);
});
