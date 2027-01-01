import { readFile } from 'node:fs/promises';
import { expect, type Page, type TestInfo, test } from '@playwright/test';
import { heading, putAway, sheet, sheetAtRest } from './helpers';
import { sharpPictures, snap } from './pictures';

test.use(sharpPictures);

const TODAY = '2026-07-14';
const PHOTO = 'public/icons/apple-touch-icon.png';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(Date.parse(`${TODAY}T09:30Z`));
});

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const said = (page: Page, words: string) => page.getByText(words, { exact: true });

/** Opens "Log" in the sheet of a bed, and one of its three forms. */
async function log(page: Page, bed: RegExp, what: 'Picked' | 'Problem' | 'Note') {
  await page.goto('./#/plot');
  await button(page, bed).press('Enter');
  await button(page, 'Show more').press('Enter');
  await sheetAtRest(page);
  await sheet(page).getByRole('button', { name: 'Log', exact: true }).click();
  await sheet(page).getByRole('button', { name: what, exact: true }).click();
}

async function addPhoto(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer } = PHOTO,
) {
  const choosing = page.waitForEvent('filechooser');
  await button(page, 'Add a photo').click();
  await (await choosing).setFiles(file);
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible();
}

test('a problem is logged with a photo, and shows on the bed and in the journal', async ({
  page,
}) => {
  await log(page, /^Bed 6\b/, 'Problem');
  await addPhoto(page);
  await expect(page.getByRole('list', { name: 'Likely now' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search all problems' }).fill('clubroot');
  await button(page, /^Clubroot/).click();
  await expect(page.getByText(/Keep what it affects out of this bed until 2033\.$/)).toBeVisible();
  await sheet(page).getByText('Bad', { exact: true }).click();
  await button(page, 'Log problem').click();
  await expect(said(page, 'Clubroot: logged')).toBeVisible();
  await button(page, 'Show more').press('Enter');
  await sheetAtRest(page);
  await sheet(page).getByRole('button', { name: 'Problems and notes' }).click();
  const history = sheet(page).getByRole('list', { name: 'Problems and notes' });
  await expect(history.getByRole('button', { name: /^Clubroot/ })).toBeVisible();

  await page.goto('./#/journal');
  await expect(history).toBeHidden();
  await button(page, /^Clubroot/).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('switch', { name: /It is over/ }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/It is over\./)).toBeVisible();
  await button(page, /^Open photo 1/).click();
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
});

test('a harvest counts towards the year, and can be put right', async ({ page }) => {
  await log(page, /^Strawberry bed\b/, 'Picked');
  await sheet(page).getByText('Trug', { exact: true }).click();
  await button(page, 'Log harvest').click();
  await expect(said(page, 'Harvest logged: strawberries')).toBeVisible();
  // The form goes a step back in the history to close. Going on before that has happened is undone.
  await expect(page).not.toHaveURL(/do=log/);

  await page.goto('./#/journal');
  const totals = page.getByRole('list', { name: 'Harvest in 2026' });
  await expect(totals.getByText('1 trug, in 1 picking')).toBeVisible();
  await button(page, /^Picked strawberries/).click();
  await page.getByRole('dialog').getByText('Bowl', { exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(totals.getByText('1 bowl, in 1 picking')).toBeVisible();

  await button(page, /^Picked strawberries/).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(totals).toBeHidden();
  await page.getByRole('dialog', { name: 'Harvest deleted' }).getByText('Undo').click();
  await expect(totals.getByText('1 bowl, in 1 picking')).toBeVisible();
});

test('a photo is taken away from a note and from a problem', async ({ page }) => {
  await log(page, /^Bed 6\b/, 'Note');
  await page.getByLabel('What do you want to remember?').fill('Slugs about');
  await addPhoto(page);
  await button(page, 'Save note').click();
  await expect(said(page, 'Note saved')).toBeVisible();
  await expect(page).not.toHaveURL(/do=log/);
  await log(page, /^Bed 6\b/, 'Problem');
  await addPhoto(page);
  await page.getByRole('searchbox', { name: 'Search all problems' }).fill('clubroot');
  await button(page, /^Clubroot/).click();
  await button(page, 'Log problem').click();
  await expect(said(page, 'Clubroot: logged')).toBeVisible();
  await expect(page).not.toHaveURL(/do=log/);

  await page.goto('./#/journal');
  const photos = button(page, /^Open photo/);
  await expect(photos).toHaveCount(2);
  for (const [entry, left] of [
    [/^Note on Bed 6/, 1],
    [/^Clubroot/, 0],
  ] as const) {
    await button(page, entry).click();
    await button(page, 'Take photo 1 away').click();
    await page.getByRole('dialog').getByRole('button', { name: /^Save/ }).click();
    await expect(page.getByRole('dialog').getByLabel('Date')).toBeHidden();
    await expect(photos).toHaveCount(left);
  }
});

test('a note is written in the journal, found by its bed, and its photo goes to a file', async ({
  page,
}) => {
  await page.goto('./#/journal');
  await page.getByRole('button', { name: 'Log something you’ve done' }).click();
  await page.getByRole('button', { name: 'Note', exact: true }).click();
  await page.getByLabel('What do you want to remember?').fill('The first beans are in flower');
  const large = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3200;
    canvas.height = 2400;
    canvas.getContext('2d')?.fillRect(0, 0, 3200, 2400);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  await addPhoto(page, {
    name: 'large.png',
    mimeType: 'image/png',
    buffer: Buffer.from(large, 'base64'),
  });
  await page.getByLabel('Where').selectOption({ label: 'Bed 3' });
  await button(page, 'Save note').click();
  await expect(said(page, 'Note saved')).toBeVisible();
  await expect(button(page, /^Note on Bed 3/)).toBeVisible();
  await page.getByLabel('Where').selectOption({ label: 'Bed 4' });
  await expect(button(page, /^Note on Bed 3/)).toBeHidden();

  await page.goto('./#/settings');
  await expect(page.getByText(/^You have 1 photo,/)).toBeVisible();
  const saving = page.waitForEvent('download');
  await button(page, 'Save photos').click();
  const path = await (await saving).path();
  const zip = await readFile(path);
  expect(zip.subarray(0, 2).toString()).toBe('PK');
  // Made small before it was kept.
  expect(zip.includes('_1600x1200.jpg')).toBe(true);
  const choosing = page.waitForEvent('filechooser');
  await button(page, 'Load photos').click();
  await (await choosing).setFiles({
    name: 'photos.zip',
    mimeType: 'application/zip',
    buffer: await readFile(path),
  });
  await expect(said(page, 'All of them were here already')).toBeVisible();
});

test.describe('pictures', () => {
  const shoot = async (page: Page, info: TestInfo, name: string) => {
    await page.evaluate(() => document.fonts.ready);
    for (const theme of ['light', 'dark', 'sun']) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      await snap(page, {
        path: `screenshots/journal-${name}-${theme}-${info.project.name}.png`,
      });
    }
  };

  test('the journal, and what is logged from a bed', async ({ page }, info) => {
    await log(page, /^Bed 6\b/, 'Problem');
    await shoot(page, info, 'problem');
    await button(page, /^Slugs|^Cabbage/)
      .first()
      .click();
    await shoot(page, info, 'problem-named');
    await button(page, 'Log problem').click();
    await putAway(page, /: logged$/);
    await log(page, /^Strawberry bed\b/, 'Picked');
    await shoot(page, info, 'harvest');
    await button(page, 'Log harvest').click();
    await putAway(page, /^Harvest logged/);
    await page.goto('./#/journal');
    await expect(heading(page, 'Journal')).toBeVisible();
    await page.getByRole('button', { name: 'Log something you’ve done' }).click();
    await page.getByRole('button', { name: 'Note', exact: true }).click();
    await page.getByLabel('What do you want to remember?').fill('The first beans are in flower');
    await addPhoto(page);
    await shoot(page, info, 'note');
    await button(page, 'Save note').click();
    await putAway(page, 'Note saved');
    await expect(button(page, /^Open photo 1/)).toBeVisible();
    await shoot(page, info, 'tab');
  });
});

test('one entry is written for several beds, and taken back in one go', async ({ page }) => {
  await page.goto('./#/today');
  await button(page, 'Log something you’ve done').click();
  await button(page, 'Fed or mulched').click();
  await page.getByRole('checkbox', { name: 'Tick Bed 2' }).check();
  await page.getByRole('checkbox', { name: 'Tick Bed 3' }).check();
  // A tap beside the box ticks as well by now.
  await button(page, /^Bed 4\b/).click();
  await expect(page.getByRole('checkbox', { name: 'Tick Bed 4' })).toBeChecked();
  // In sight above the tabs, however long the list is.
  const goOn = await button(page, 'Go on with 3 beds').boundingBox();
  const tabs = await page.getByRole('navigation').first().boundingBox();
  expect((goOn?.y ?? 0) + (goOn?.height ?? 0)).toBeLessThanOrEqual(tabs?.y ?? 0);
  await button(page, 'Go on with 3 beds').click();
  await button(page, 'Back').click();
  await expect(page.getByRole('checkbox', { name: 'Tick Bed 3' })).toBeChecked();
  await button(page, 'Go on with 3 beds').click();
  await button(page, 'Fed').click();
  await button(page, 'Tomato feed').click();
  await button(page, 'Log it for 3 beds').click();
  await expect(page.getByRole('dialog', { name: /3 beds$/ })).toBeVisible();
  await expect(heading(page, 'Today')).toBeVisible();
  await page
    .getByRole('dialog', { name: /3 beds$/ })
    .getByText('Undo')
    .click();
  await page.goto('./#/journal');
  await expect(page.getByText(/Tomato feed/)).toHaveCount(0);
});

test('a bed that was ticked is asked about, and says what it had that day already', async ({
  page,
}) => {
  await page.goto('./#/log/water');
  await page.getByRole('checkbox', { name: 'Tick Bed 2' }).check();
  await button(page, 'Go on with 1 bed').click();
  await expect(page.getByText('How much did it get?')).toBeVisible();
  await button(page, 'Log watering for 1 bed').click();
  await expect(page.getByRole('dialog', { name: 'Watered 1 bed' })).toBeVisible();

  const lime = async () => {
    await page.goto('./#/log/condition');
    await page.getByRole('checkbox', { name: 'Tick Bed 2' }).check();
    await page.getByRole('checkbox', { name: 'Tick Bed 3' }).check();
    await button(page, 'Go on with 2 beds').click();
    await button(page, 'Limed').click();
  };
  const already = page.getByText(/^Already logged for that day: Beds 2 and 3\./);
  await lime();
  await expect(already).toHaveCount(0);
  await button(page, 'Log it for 2 beds').click();
  await expect(heading(page, 'Today')).toBeVisible();
  await lime();
  await expect(already).toBeVisible();
});

test('several beds get the same water, on the day it was', async ({ page }) => {
  await page.goto('./#/log/water');
  await button(page, 'All beds').click();
  await button(page, /^Go on with \d+ beds$/).click();
  await page.getByText('Yesterday', { exact: true }).click();
  await button(page, /^Log watering for \d+ beds$/).click();
  await expect(page.getByRole('dialog', { name: /^Watered \d+ beds$/ })).toBeVisible();
  await expect(page.getByText(/^About .* in all/)).toBeVisible();
});

test('a note is written for several places at once', async ({ page }) => {
  await page.goto('./#/log/note');
  await page.getByLabel('What do you want to remember?').fill('Netted against pigeons');
  await page.getByLabel('Where').selectOption({ label: 'Bed 3' });
  await button(page, 'It was in other places too').click();
  await button(page, 'Bed 4').click();
  await button(page, 'Save note').click();
  await expect(said(page, 'Note saved in 2 places')).toBeVisible();
  await page.goto('./#/journal');
  await expect(button(page, /^Note on Bed 3/)).toBeVisible();
  await expect(button(page, /^Note on Bed 4/)).toBeVisible();
});

test('watering is logged at once from Today, and nothing has to be confirmed', async ({ page }) => {
  await page.goto('./#/today');
  await button(page, 'Log something you’ve done').tap();
  await button(page, 'Watered').tap();
  await button(page, /^Bed 2\b/).tap();
  await expect(page.getByRole('dialog', { name: /^Watered Bed 2/ })).toBeVisible();
  await expect(heading(page, 'Today')).toBeVisible();
  // The same day again asks first, on what was logged.
  // Two taps within a second would count as one, and the clock stands still here.
  await page.clock.setFixedTime(Date.parse(`${TODAY}T09:35Z`));
  await button(page, 'Log something you’ve done').tap();
  await button(page, 'Watered').tap();
  await button(page, /^Bed 2\b/).tap();
  await expect(page).toHaveURL(/plot\/bed\/.*do=water/);
});
