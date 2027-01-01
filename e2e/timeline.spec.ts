import { expect, type Page, test } from '@playwright/test';
import { heading, misfits, sheet, sheetAtRest } from './helpers';

const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true });

test('Plan opens on the year ahead, bed by bed, and a row leads to its planting', async ({
  page,
}) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan');
  await expect(page.getByRole('radio', { name: 'My year' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '2027' })).toBeChecked();

  // Bed by bed on one calendar. A bed that is only for its trees is not called free.
  const beds = list(page, 'Beds in 2027');
  await expect(beds.getByRole('button', { name: /^Fruit bed.*Apple tree/ })).toBeVisible();
  await expect(beds.getByRole('button', { name: /^Fruit bed.*free/i })).toHaveCount(0);
  await expect(beds.getByRole('button', { name: /^Bed \d.*Free/ }).first()).toBeVisible();
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  // A tap says it in words, and they are the same on the page of the planting.
  await beds.getByRole('button', { name: /^Bed 8/ }).click();
  await sheetAtRest(page);
  const leeks = sheet(page).getByRole('button', { name: /^Leek/ }).first();
  const [ready = ''] = ((await leeks.textContent()) ?? '').match(/Ready .*$/) ?? [];
  expect(ready).not.toBe('');
  await leeks.click();
  await expect(heading(page, /^Leek/)).toBeVisible();
  await expect(page.getByText(ready).first()).toBeVisible();
});

test('closer in, the calendar goes by weeks, and the plot shows the same day', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan');
  await page.getByRole('radio', { name: '3 months' }).click();
  const day = page.getByRole('slider', { name: 'Day on the calendar' });
  const before = await day.inputValue();
  await page.getByText('Week of').scrollIntoViewIfNeeded();
  const box = await list(page, 'Beds in 2027').boundingBox();
  if (!box) throw new Error('It is there');
  // A pull to the left goes on in the year, and opens no bed.
  await page.mouse.move(box.x + box.width - 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 160, box.y + 60, { steps: 6 });
  await page.mouse.up();
  // The page is drawn again a moment after the pull.
  await expect.poll(async () => Number(await day.inputValue())).toBeGreaterThan(Number(before) + 2);
  await expect(sheet(page)).toHaveCount(0);
  // Every step has a key as well.
  await day.fill('10');
  await expect(day).toHaveAttribute('aria-valuetext', /Mar 2027$/);
  await page.getByRole('radio', { name: 'Month', exact: true }).click();
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Month', exact: true })).toBeChecked();
});

test('by crop, for another year, and the choice is kept', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan');
  await page.getByRole('radio', { name: 'By crop' }).click();
  await page.getByRole('radio', { name: '2026' }).click();
  const rows = list(page, 'Crops').getByRole('button');
  await expect(rows.filter({ hasText: 'Leek' }).first()).toContainText('Bed 8');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'By crop' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '2026' })).toBeChecked();
  await page.getByRole('radio', { name: '2027' }).click();
  await rows.filter({ hasText: 'Apple tree' }).first().click();
  await expect(sheet(page)).toBeVisible();
});
