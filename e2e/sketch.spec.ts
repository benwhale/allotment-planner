import { expect, type Locator, type Page, test } from '@playwright/test';
import { heading, mapAtRest, misfits, openView, putOnList, sheet, sheetAtRest } from './helpers';

/** Two days before Christmas, with the whole of next year to plan. */
const goToDate = (page: Page) => page.clock.setFixedTime('2026-12-23T10:00:00');

const map = (page: Page) => page.getByRole('group', { name: /^Map of/ });
const bed = (page: Page, name: string) =>
  map(page).getByRole('button', { name: new RegExp(`^${name}\\b`) });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/** The crops that have no bed yet, at the foot of the plot. */
const waiting = (page: Page) =>
  page.getByRole('group', { name: 'No bed yet', exact: true }).getByRole('button');
/** What the title bar says was done, or is to be done now. */
const says = (page: Page, words: string | RegExp) =>
  expect(page.getByRole('paragraph').filter({ hasText: words })).toBeVisible();

/** Puts crops on the grow list from the Crops view. */
async function list(page: Page, ...crops: string[]) {
  await page.goto('./#/plan/crops');
  for (const crop of crops) await putOnList(page, crop);
  // Their messages would lie over the crops of the sketch, and are gone once the page loads again.
  await page.reload();
}

/** Begins with these crops on the list and none of them in a bed. */
async function sketch(page: Page, ...crops: string[]) {
  await goToDate(page);
  await list(page, ...crops);
  await page.goto('./#/plot?tool=sketch');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await mapAtRest(page);
}

const placeIn = async (item: Locator, across = 0.5, down = 0.5) => {
  const box = await item.boundingBox();
  if (!box) throw new Error('Not on the page');
  const { x, y, width, height } = box;
  return { x: x + width * across, y: y + height * down, isLevel: width > height };
};
const middleOf = (item: Locator) => placeIn(item);
/** Where the only crop in a bed has its tile: behind the bed's name, or under it. */
const tileIn = async (page: Page, name: string) => {
  const { isLevel } = await placeIn(bed(page, name));
  return isLevel ? placeIn(bed(page, name), 0.78) : placeIn(bed(page, name), 0.5, 0.78);
};
const tap = (page: Page, { x, y }: { x: number; y: number }) => page.touchscreen.tap(x, y);
/**
 * Opens the sheet of the only crop in a bed. A tap does nothing until the crop that was put down
 * last is stored, which takes a moment, so it is repeated until it counts.
 */
async function openCrop(page: Page, name: string, by: 'finger' | 'key' = 'finger') {
  await expect(async () => {
    if (by === 'key') await bed(page, name).press('Enter');
    else await tap(page, await tileIn(page, name));
    await expect(sheet(page)).toBeVisible({ timeout: 500 });
  }).toPass();
}

/** Drags from one place on the screen to another, in as many steps as a hand would make. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 12, { steps: 2 });
  await page.mouse.move(to.x, to.y, { steps: 8 });
}

test('a crop goes from the grow list into a bed with two taps, and stays a plan', async ({
  page,
  context,
}) => {
  await goToDate(page);
  await list(page, 'Leek', 'Garlic');
  await page.goto('./#/plan/list');
  await context.setOffline(true);
  await press(page, 'Sketch on the plot');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await says(page, 'Pick a crop below, or tap a bed.');
  await expect(waiting(page)).toHaveText(['Garlic', 'Leek']);
  await mapAtRest(page);

  await waiting(page).filter({ hasText: 'Leek' }).tap();
  await says(page, /^(Best|Good) in .*Tap/);
  // Every bed says how well it suits, also to whoever does not see the signs. The beds with
  // strawberries and rhubarb have no room, and leeks grew in one of the others.
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/, good$/);
  await expect(bed(page, 'Bed 8')).toHaveAccessibleName(/, could work$/);
  await expect(page.getByRole('list', { name: 'What the signs mean' })).toHaveText(
    /GoodCould workBetter not/,
  );

  await tap(page, await tileIn(page, 'Bed 5'));
  await says(page, '40 leeks planned in Bed 5.');
  await expect(waiting(page)).toHaveText(['Garlic']);
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/Leek/);
  await press(page, 'Undo');
  await says(page, 'Undone: 40 leeks planned in Bed 5.');
  await expect(waiting(page)).toHaveText(['Garlic', 'Leek']);
  await press(page, 'Redo');
  await expect(waiting(page)).toHaveText(['Garlic']);

  // It ends where it began, and nothing has been done yet.
  await press(page, 'Done');
  await expect(heading(page, 'Grow list')).toBeVisible();
  await expect(page.getByRole('list', { name: 'In a bed' }).getByRole('listitem')).toContainText([
    /^LeekBed 5\. Planned: sow in a seedbed/,
  ]);
});

test('a plan is dragged from bed to bed, and back to the crops without one', async ({ page }) => {
  await sketch(page, 'Garlic', 'Leek');
  await drag(
    page,
    await middleOf(waiting(page).filter({ hasText: 'Garlic' })),
    await tileIn(page, 'Bed 8'),
  );
  // Before it is let go, the plot shows where it would be, and the title how good that is. There
  // are leeks in Bed 8 until then.
  await says(page, 'Bed 8: could work. Free from mid Mar.');
  await expect(page.getByTestId('carried')).toBeVisible();
  const { x, y } = await tileIn(page, 'Bed 5');
  await page.mouse.move(x, y, { steps: 4 });
  await says(page, 'Bed 5: good.');
  await page.mouse.up();
  await expect(page.getByTestId('carried')).toHaveCount(0);
  await says(page, /^40 garlic plants planned in Bed 5\.$/);
  await expect(waiting(page)).toHaveText(['Leek']);

  // A plan keeps its day, and the leeks are still there then.
  await drag(page, await tileIn(page, 'Bed 5'), await tileIn(page, 'Bed 8'));
  await says(page, 'Bed 8: better not. No room for it.');
  await page.mouse.up();
  await says(page, 'Garlic moved to Bed 8. No room for it.');
  await expect(bed(page, 'Bed 5')).not.toHaveAccessibleName(/Garlic/);

  // Beside the beds it is left where it was, and so it is over the title.
  for (const nowhere of [
    { x: 380, y: 420 },
    { x: 200, y: 20 },
  ]) {
    await drag(page, await tileIn(page, 'Bed 8'), nowhere);
    await page.mouse.up();
    await expect(page.getByTestId('carried')).toHaveCount(0);
    await expect(bed(page, 'Bed 8')).toHaveAccessibleName(/Garlic/);
  }

  const strip = page.getByRole('region', { name: 'Crops without a bed' });
  await drag(page, await tileIn(page, 'Bed 8'), await middleOf(strip));
  await page.mouse.up();
  await says(page, 'Garlic taken out of Bed 8.');
  await expect(waiting(page)).toHaveText(['Garlic', 'Leek']);
  await expect(bed(page, 'Bed 8')).not.toHaveAccessibleName(/Garlic/);
});

test('a tap on a crop says how it does there, and changes it', async ({ page }) => {
  await sketch(page, 'Garlic');
  await waiting(page).tap();
  await tap(page, await tileIn(page, 'Bed 8'));
  // The leeks that are there now have to go first.
  await says(page, 'Planned in Bed 8. Free from mid Mar.');
  await openCrop(page, 'Bed 8');
  await expect(sheet(page).getByRole('heading', { name: 'Garlic' })).toBeVisible();
  // The onion family was there this year, which the sign on the tile stands for.
  await expect(sheet(page).getByText(/^Its family was here lately\./)).toBeVisible();
  await sheetAtRest(page);

  await sheet(page).getByRole('button', { name: 'Change' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Change the plan' })).toBeVisible();
  await sheet(page).getByText('A quarter', { exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Save the plan' }).click();
  await expect(sheet(page)).toBeHidden();
  await says(page, /garlic plants/);

  await openCrop(page, 'Bed 8');
  await sheet(page).getByRole('button', { name: 'Move' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByText('In hand: Garlic, from Bed 8')).toBeVisible();
  await tap(page, await tileIn(page, 'Bed 4'));
  await says(page, /garlic plants moved to Bed 4\.$/);

  await openCrop(page, 'Bed 4');
  await sheet(page).getByRole('button', { name: 'Take out' }).click();
  await says(page, 'Garlic taken out of Bed 4.');
  await expect(waiting(page)).toHaveText(['Garlic']);
});

test('a bare bed is given a crop, and the list a few more', async ({ page }) => {
  await sketch(page);
  await expect(
    page.getByText('Your list for 2027 is empty. Add what you want to grow.'),
  ).toBeVisible();
  await tap(page, await middleOf(bed(page, 'Bed 5')));
  await expect(sheet(page).getByRole('heading', { name: 'What goes in Bed 5?' })).toBeVisible();
  await sheet(page).getByRole('searchbox').fill('beetroot');
  await sheet(page)
    .getByRole('button', { name: /^Beetroot/ })
    .click();
  await says(page, /beetroot plants planned in Bed 5\.$/);
  await expect(page.getByText('Everything on your list for 2027 has a bed.')).toBeVisible();

  await press(page, 'Crops');
  await expect(sheet(page).getByRole('heading', { name: 'Crops for 2027' })).toBeVisible();
  const add = (name: string) =>
    sheet(page).getByRole('button', { name: `${name} on your list for 2027`, exact: true });
  for (const name of ['Aubergine', 'Basil']) {
    await add(name).click();
    await expect(add(name)).toHaveAttribute('aria-pressed', 'true');
  }
  await add('Aubergine').click();
  await expect(add('Aubergine')).toHaveAttribute('aria-pressed', 'false');
  await sheet(page).getByLabel('Close').click();
  await expect(waiting(page)).toHaveText(['Basil']);
});

test('a crop stays in the season that is sketched, however full the bed is', async ({ page }) => {
  const crops = ['Leek', 'Beetroot', 'Carrot'];
  await sketch(page, ...crops);
  const day = page.getByRole('slider', { name: 'Day shown on the plot' });
  for (const [crop, words] of [
    ['Leek', '40 leeks planned in Bed 5.'],
    ['Beetroot', '25 beetroot plants planned in Bed 5.'],
    // What is left is too little, and next year there would be a whole bed.
    ['Carrot', /^Planned in Bed 5\. Free from/],
  ] as const) {
    // A tap does nothing until the crop that was put down last is stored.
    await expect(async () => {
      await waiting(page).filter({ hasText: crop }).tap();
      await expect(bed(page, 'Bed 5')).toHaveAccessibleName(
        crop === 'Carrot' ? /, could work$/ : /, good$/,
        { timeout: 1000 },
      );
    }).toPass();
    // Nor does a press on a bed. Once the crop has its bed, one more would open that.
    await expect(async () => {
      const isInHand = (await waiting(page).filter({ hasText: crop }).count()) > 0;
      if (isInHand) await bed(page, 'Bed 5').press('Enter');
      await expect(waiting(page).filter({ hasText: crop })).toHaveCount(0, { timeout: 1000 });
    }).toPass();
    await says(page, words);
    await expect(bed(page, 'Bed 5')).toHaveAccessibleName(new RegExp(crop, 'i'));
    await expect(day).toHaveAttribute('aria-valuetext', '10 Jul 2027');
  }
  await expect(page.getByText('Everything on your list for 2027 has a bed.')).toBeVisible();
});

test('it says so when a crop is too late for the season, and Undo brings that back', async ({
  page,
}) => {
  await page.clock.setFixedTime('2027-07-24T10:00:00');
  await page.goto('./#/plot?tool=sketch');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await mapAtRest(page);
  await press(page, 'Crops');
  await sheet(page).getByRole('searchbox').fill('broad bean');
  await sheet(page)
    .getByRole('button', { name: 'Broad bean on your list for 2027', exact: true })
    .click();
  await sheet(page).getByLabel('Close').click();
  await waiting(page).tap();
  await says(page, 'Too late for 2027, so for 2028. Tap a bed.');
  const day = page.getByRole('slider', { name: 'Day shown on the plot' });
  await tap(page, await tileIn(page, 'Bed 5'));
  await says(page, /planned in Bed 5 for 2028\.$/);
  // The plot turns to a day on which they are there, which is not one of the summer of 2027.
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/Broad bean/);
  await expect(day).toHaveAttribute('aria-valuetext', / 2028$/);
  await press(page, 'Undo');
  await expect(waiting(page)).toHaveText(['Broad bean']);
  await expect(day).toHaveAttribute('aria-valuetext', '10 Jul 2027');
  await press(page, 'Redo');
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/Broad bean/);
});

test('a plan that is a few days late keeps its time, and the signs go by it', async ({ page }) => {
  await sketch(page, 'Potato, maincrop');
  await waiting(page).tap();
  await tap(page, await tileIn(page, 'Bed 3'));
  await says(page, /planned in Bed 3\.$/);
  // Two days after the last of its planting time. It can still go in, and is not for next year yet.
  await page.clock.setFixedTime('2027-05-10T10:00:00');
  await page.reload();
  await mapAtRest(page);
  await openCrop(page, 'Bed 3');
  await expect(sheet(page).getByText(/^Bed 3\. Plant soon\./)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Move' }).click();
  await says(page, /^(Best|Good) in .*Tap/);
  // Last year's crops are still in some of the beds.
  await expect(bed(page, 'Bed 6')).toHaveAccessibleName(/, better not$/);
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/, good$/);
  await tap(page, await tileIn(page, 'Bed 5'));
  await says(page, /moved to Bed 5\.$/);
});

test('the strip of the year shows what is in the ground when', async ({ page }) => {
  await sketch(page, 'Kale');
  await waiting(page).tap();
  await tap(page, await tileIn(page, 'Bed 5'));
  const day = page.getByRole('slider', { name: 'Day shown on the plot' });
  await expect(day).toHaveAttribute('aria-valuetext', '10 Jul 2027');
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/^Bed 5, Kale/);
  // It goes out in May, and stands through the winter.
  await day.fill('14');
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/^Bed 5, empty/);
  await day.fill('50');
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/^Bed 5, Kale/);
});

test('the sketch needs no finger', async ({ page }) => {
  await sketch(page, 'Leek');
  await waiting(page).press('Enter');
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/, good$/);
  await page.keyboard.press('Escape');
  await expect(bed(page, 'Bed 5')).toHaveAccessibleName(/^Bed 5, empty$/);
  await waiting(page).press('Enter');
  await bed(page, 'Bed 5').press('Enter');
  await says(page, '40 leeks planned in Bed 5.');

  // The first press on a bed is for its crop, and the next for what else could go in it.
  await openCrop(page, 'Bed 5', 'key');
  await expect(sheet(page).getByRole('heading', { name: 'Leek' })).toBeVisible();
  // The sheet takes the focus a moment after it shows, and a press before that would go to it.
  await expect(sheet(page)).toBeFocused();
  await bed(page, 'Bed 5').press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'What goes in Bed 5?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect(waiting(page)).toHaveText(['Leek']);
  await page.keyboard.press('Control+Shift+z');
  await expect(waiting(page)).toHaveCount(0);
});

test('the page of a crop leads to its place on the plot, and back', async ({ page }) => {
  await goToDate(page);
  await page.goto('./#/crops/beetroot');
  await press(page, 'Choose a bed');
  await press(page, 'Choose on the plot');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await expect(page.getByText('In hand: Beetroot', { exact: true })).toBeVisible();
  // It is only named to begin with, so a page that loads again does not pick it up once more.
  await expect(page).not.toHaveURL(/crop=/);

  await press(page, 'Beds');
  await expect(
    sheet(page).getByRole('heading', { name: 'Where will the beetroot go?' }),
  ).toBeVisible();
  await sheet(page)
    .getByRole('list', { name: 'Good places' })
    .getByRole('button', { name: /^Bed 5/ })
    .click();
  await says(page, /beetroot plants planned in Bed 5\.$/);
  await press(page, 'Done');
  await expect(heading(page, 'Beetroot')).toBeVisible();
  await expect(page.getByRole('list', { name: 'On your plot' })).toHaveText(
    /Bed 5Planned: sow outdoors/,
  );
});

test('the sketch takes the place of View, and leads back to the plot', async ({ page }) => {
  await goToDate(page);
  await page.goto('./#/plot');
  await openView(page);
  await press(page, 'Sketch');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await press(page, 'Done');
  await expect(page.getByRole('button', { name: 'Sketch', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/#\/plot$/);
  await expect(heading(page, 'View')).toBeHidden();
});

test('the sketch fits a phone', async ({ page }) => {
  const isRoomy = async () => expect(await misfits(page)).toMatchObject({ small: [] });
  await sketch(page, 'Leek', 'Garlic', 'Kale', 'Carrot', 'Parsnip');
  await isRoomy();
  await waiting(page).first().tap();
  await isRoomy();
  await tap(page, await tileIn(page, 'Bed 5'));
  await openCrop(page, 'Bed 5');
  await sheetAtRest(page);
  await isRoomy();
  await sheet(page).getByRole('button', { name: 'Move' }).click();
  await isRoomy();
});
