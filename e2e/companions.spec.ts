import { expect, type Page, test } from '@playwright/test';
import { heading, listForNextYear, misfits, putAway, sheet, sheetAtRest } from './helpers';

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).click();
const ideas = (page: Page) => page.getByRole('list', { name: 'Good companions' });
const inDraft = (page: Page, crop: string) =>
  page
    .getByRole('list', { name: /^Beds in/ })
    .getByRole('button', { name: new RegExp(`\\b${crop}, only in the draft`) });

test('marigolds that nobody listed go in with the tomatoes, once they are asked for', async ({
  page,
}) => {
  await listForNextYear(page, 'Tomato, outdoor');
  await press(page, 'Draft my plan');
  await expect(heading(page, 'Draft my plan')).toBeVisible();
  const add = ideas(page).getByRole('button', { name: /^Add to .*French marigold plants$/ });
  await expect(add).toBeVisible();
  await expect(ideas(page)).toContainText('Among the outdoor tomatoes in');
  await expect(inDraft(page, 'French marigold')).toHaveCount(0);
  const { width, small } = await misfits(page);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  expect(small).toEqual([]);

  await add.click();
  await putAway(page, /French marigold plants added to/);
  await expect(inDraft(page, 'French marigold')).toBeVisible();
  await expect(add).toHaveCount(0);

  // The bed says with whom they stand, and why.
  await inDraft(page, 'French marigold').click();
  await sheetAtRest(page);
  await expect(sheet(page)).toContainText('Among the outdoor tomatoes');
  await expect(sheet(page)).toContainText('Their smell may help to keep whitefly and aphids away.');
  await page.keyboard.press('Escape');

  await press(page, 'Apply this plan');
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
});

test('a crop that is planned already gets them from its bed on My year, with an undo', async ({
  page,
}) => {
  await listForNextYear(page, 'Tomato, outdoor');
  await press(page, 'Draft my plan');
  await press(page, 'Apply this plan');
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
  await page.goto('./#/plan');
  await page.reload(); // the message is gone by that
  await page
    .getByRole('list', { name: /^Beds in/ })
    .getByRole('button', { name: /Tomato, outdoor/ })
    .click();
  await sheetAtRest(page);
  const add = sheet(page).getByRole('button', { name: /^Add to .*French marigold plants$/ });
  await add.click();
  await expect(add).toHaveCount(0);
  await expect(sheet(page).getByRole('button', { name: /^French marigold/ })).toBeVisible();
  await press(page, 'Undo');
  await expect(add).toBeVisible();
});

test('what is only tradition comes after, and says that it is not proven', async ({ page }) => {
  await listForNextYear(page, 'Tomato, outdoor', 'Runner bean');
  await press(page, 'Draft my plan');
  await expect(heading(page, 'Draft my plan')).toBeVisible();
  const rows = ideas(page).getByRole('listitem');
  // There are strawberries as well, and three rows are enough to begin with.
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('French marigold');
  await expect(rows.filter({ hasText: 'basil' })).toContainText('though not proven to help them');
  await press(page, 'Show 1 more');
  await expect(rows.filter({ hasText: 'nasturtium' })).toContainText('that is not proven.');
  const { width, small } = await misfits(page);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  expect(small).toEqual([]);

  await ideas(page)
    .getByRole('button', { name: /nasturtium/ })
    .click();
  await putAway(page, /[Nn]asturtium plants? added to/);
  await inDraft(page, 'Nasturtium').click();
  await sheetAtRest(page);
  await expect(sheet(page)).toContainText('Among the runner beans');
  await expect(sheet(page)).toContainText('Traditionally grown to draw blackfly away');
});
