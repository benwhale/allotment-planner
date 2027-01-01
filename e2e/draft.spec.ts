import { expect, type Page, test } from '@playwright/test';
import { heading, listForNextYear, misfits, putAway, sheet, sheetAtRest } from './helpers';

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).click();
/** The row on the calendar of the bed that the draft has a crop in. */
const placed = (page: Page, crop: string) =>
  page
    .getByRole('list', { name: /^Beds in/ })
    .getByRole('button', { name: new RegExp(`\\b${crop}, only in the draft`) });
const bedOf = (page: Page, crop: string) => placed(page, crop).locator('[data-bed]').textContent();
const openBed = async (page: Page, crop: string) => {
  await placed(page, crop).click();
  await sheetAtRest(page);
};

/** Puts crops on the grow list and opens the draft. */
async function draft(page: Page, ...crops: string[]) {
  await listForNextYear(page, ...crops);
  await press(page, 'Draft my plan');
  await expect(heading(page, 'Draft my plan')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try other beds' })).toBeVisible();
}

const openCrop = async (page: Page, crop: string) => {
  await openBed(page, crop);
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${crop} \\w.* of the bed`) })
    .click();
  await expect(sheet(page).getByRole('button', { name: 'Move it' })).toBeVisible();
  // The sheet of the bed is still on its way out while that of the crop comes in.
  await expect(sheet(page)).toHaveCount(1);
  await sheetAtRest(page);
};

test('a grow list becomes a draft, which becomes plans when it is used', async ({ page }) => {
  await draft(page, 'Leek', 'Carrot', 'Garlic');
  await expect(page.getByText('All your 3 crops have a place.')).toBeVisible();
  for (const crop of ['Leek', 'Carrot', 'Garlic']) await expect(placed(page, crop)).toBeVisible();

  // Nobody has noted what grew in some of the beds, and there is a way to do that.
  await openBed(page, 'Garlic');
  await expect(sheet(page).getByText(/Add what grew here before to check/)).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Add what grew here' })).toBeVisible();
  await page.keyboard.press('Escape');

  // It is the same draft later on.
  const where = await bedOf(page, 'Leek');
  await page.goto('./#/plan/list');
  await press(page, 'Open my draft');
  expect(await bedOf(page, 'Leek')).toBe(where);

  await press(page, 'Apply this plan');
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Seed for 2027' })).toBeVisible();
  await press(page, 'See it on the plot');
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`^${where}\\b.*Leek`) })).toBeVisible();
  await page.goto('./#/plan/list');
  const planned = page.getByRole('list', { name: 'In a bed' });
  for (const crop of ['Leek', 'Carrot', 'Garlic']) await expect(planned).toContainText(crop);
});

test('using it can be undone, for all of it and for a bed', async ({ page }) => {
  await draft(page, 'Leek', 'Sweetcorn');
  await openBed(page, 'Leek');
  await press(page, 'Apply this bed only');
  await expect(placed(page, 'Leek')).toHaveCount(0);
  await press(page, 'Undo');
  await expect(placed(page, 'Leek')).toBeVisible();
  await press(page, 'Apply this plan');
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
  const message = page.getByRole('dialog', { name: 'Your plan for 2027' });
  await message.getByRole('button', { name: 'Undo' }).click();
  await expect(placed(page, 'Leek')).toBeVisible();
});

test('a crop is moved, kept there, made larger and left out', async ({ page }) => {
  await draft(page, 'Leek', 'Carrot');
  await openCrop(page, 'Leek');
  await press(page, 'Move it');
  const other = sheet(page).getByRole('list', { name: 'Good places' }).getByRole('button').first();
  const name = /^Bed \d+/.exec((await other.textContent()) ?? '')?.[0].slice(0, 5) ?? '';
  await other.click();
  await expect(sheet(page).getByRole('switch', { name: `Keep it in ${name}` })).toBeChecked();
  const plants = sheet(page).getByRole('textbox', { name: 'Plants' });
  await plants.fill('80');
  await plants.blur();
  await expect(sheet(page).getByText(`All of ${name}`)).toBeVisible();
  await press(page, 'Leave it out');
  await expect(sheet(page)).toHaveCount(0);
  const out = page.getByRole('list', { name: 'Left out for 2027' });
  await expect(out.getByText('Leek')).toBeVisible();
  await press(page, 'Put back: Leek');
  await expect(placed(page, 'Leek')).toBeVisible();
});

test('what its owner put or kept somewhere stays there through another draft', async ({ page }) => {
  const crops = ['Leek', 'Carrot', 'Garlic', 'Runner bean', 'Beetroot', 'Courgette'];
  await draft(page, ...crops);
  await openCrop(page, 'Leek');
  await press(page, 'Move it');
  await sheet(page).getByRole('list', { name: 'Good places' }).getByRole('button').first().click();
  await expect(sheet(page).getByRole('switch', { name: /^Keep it in/ })).toBeChecked();
  await page.keyboard.press('Escape');
  await openCrop(page, 'Carrot');
  const keep = sheet(page).getByRole('switch', { name: /^Keep it in/ });
  await keep.click();
  await expect(keep).toBeChecked();
  await page.keyboard.press('Escape');
  const beds = () => Promise.all(crops.map((crop) => bedOf(page, crop)));
  const before = await beds();
  await press(page, 'Try other beds');
  await expect.poll(beds).not.toEqual(before);
  expect((await beds()).slice(0, 2)).toEqual(before.slice(0, 2));
  await page.reload();
  await expect(placed(page, 'Leek')).toBeVisible();
  expect((await beds()).slice(0, 2)).toEqual(before.slice(0, 2));
});

test('another draft can be tried, and undone', async ({ page }) => {
  await draft(page, 'Leek', 'Carrot', 'Runner bean');
  const beds = () =>
    Promise.all(['Leek', 'Carrot', 'Runner bean'].map((crop) => bedOf(page, crop)));
  const before = await beds();
  await press(page, 'Try other beds');
  await expect.poll(beds).not.toEqual(before);
  await press(page, 'Undo');
  await expect.poll(beds).toEqual(before);
});

test('a crop that comes onto the list later gets a place beside the others', async ({ page }) => {
  await draft(page, 'Leek', 'Tomato, greenhouse');
  const waiting = page.getByRole('list', { name: 'No place yet' });
  await expect(waiting).toHaveText(/needs a bed in a greenhouse/);
  const where = await bedOf(page, 'Leek');
  await page.goto('./#/crops/carrot');
  await press(page, 'Add to grow list');
  await putAway(page, /grow list/);
  await page.goto('./#/plan/draft?season=2027');
  await expect(waiting).toHaveText(/There is room for it/);
  await press(page, 'Find a place for it');
  await expect(placed(page, 'Carrot')).toBeVisible();
  expect(await bedOf(page, 'Leek')).toBe(where);
});

test('the draft fits a phone', async ({ page }) => {
  const isRoomy = async () => {
    const { width, small } = await misfits(page);
    expect(small).toEqual([]);
    expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  };
  await draft(page, 'Leek', 'Garlic', 'Purple sprouting broccoli', 'Tomato, greenhouse');
  await isRoomy();
  await openCrop(page, 'Purple sprouting broccoli');
  await isRoomy();
  await press(page, 'Move it');
  await isRoomy();
});

test('a bed opens from the plot as well, and a crop of the draft from My year', async ({
  page,
}) => {
  await draft(page, 'Leek', 'Carrot');
  await page.getByRole('radio', { name: 'On the plot' }).click();
  const strip = page.getByRole('slider', { name: 'Day shown on the plot' });
  await expect(strip).toBeVisible();
  const box = await strip.boundingBox();
  if (!box) throw new Error('It is there');
  // On the picture over the strip, in the second bed of the lowest row.
  const bed = page.getByRole('dialog').getByRole('heading', { name: /^Bed \d in 2027$/ });
  await expect(async () => {
    await page.mouse.click(box.x + box.width / 2, box.y - 45);
    await expect(bed).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.keyboard.press('Escape');
  await expect(bed).toHaveCount(0);

  await page.goto('./#/plan');
  await openBed(page, 'Leek');
  await sheet(page)
    .getByRole('button', { name: /^Leek \w.* of the bed/ })
    .click();
  await expect(page).toHaveURL(/plan\/draft/);
  await expect(sheet(page).getByRole('button', { name: 'Move it' })).toBeVisible();
});

test('ground that is left gets ideas, and a plan that is not started can be drafted again', async ({
  page,
}) => {
  await draft(page, 'Leek', 'Courgette');
  await press(page, 'Suggest crops');
  const add = page.getByRole('button', { name: /^Add to Bed/ }).first();
  await expect(add).toBeVisible({ timeout: 20_000 });
  const crop = (await add.getAttribute('aria-label'))?.replace(/^.*: /, '') ?? '';
  const { width, small } = await misfits(page);
  expect(small).toEqual([]);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await add.click();
  await expect(page.getByText(/ added to Bed/).first()).toBeVisible();
  await expect(page.getByText('All your 3 crops have a place.')).toBeVisible();
  expect(crop).not.toBe('');

  await press(page, 'Apply this plan');
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
  await press(page, 'Rearrange what isn’t started');
  await expect(placed(page, 'Leek')).toBeVisible();
  await expect(page.getByText('All your 3 crops have a place.')).toBeVisible();
});

test('Plan opens on the year with the one button that comes next', async ({ page }) => {
  await listForNextYear(page, 'Leek', 'Carrot');
  await page.goto('./#/plan');
  await expect(page.getByText('You have 2 crops on your list.')).toBeVisible();
  await press(page, 'Draft my plan');
  await expect(page.getByText('All your 2 crops have a place.')).toBeVisible();
  // The draft is found again from the first screen of Plan.
  await press(page, 'Back');
  await expect(page.getByText(/^Your draft has a place for 2 of your 2 crops\./)).toBeVisible();
  await press(page, 'Open my draft');
  await press(page, 'Apply this plan');
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
  await page.goto('./#/plan');
  await expect(
    page.getByText(/crops are in your beds for 2027\. \d beds have no plan yet\./),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plan the empty beds' })).toBeVisible();
  await page.getByRole('button', { name: /^Move crops on the plot/ }).click();
  await expect(heading(page, 'Sketch 2027')).toBeVisible();
});
