import { expect, type Page, test } from '@playwright/test';
import { heading, misfits, sheet } from './helpers';

const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true });

test('Plan opens on the year ahead, bed by bed, and a row leads to its planting', async ({
  page,
}) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan');
  await expect(page.getByRole('radio', { name: 'Timeline' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '2027' })).toBeChecked();

  // A bed that is only for its trees is not an empty one.
  await expect(list(page, 'Fruit bed')).toContainText('Apple tree');
  await expect(page.getByText(/have nothing planned for 2027\./)).not.toContainText('Fruit bed');
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  // The same words on both screens.
  const leeks = list(page, 'Bed 8').getByRole('button').first();
  const words = (await leeks.locator('.text-small').first().textContent()) ?? '';
  const [ready = ''] = words.match(/Ready .*$/) ?? [];
  expect(ready).not.toBe('');
  await leeks.click();
  await expect(heading(page, /^Leek/)).toBeVisible();
  await expect(page.getByText(ready).first()).toBeVisible();
});

test('by crop, for another year, and the choice is kept', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan/timeline');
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
