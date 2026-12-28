import { expect, test } from '@playwright/test';
import { heading, misfits, openSection, sheet } from './helpers';

test('Plan shows the rotation, and it agrees with the sheet of a bed', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan');
  await page.getByRole('button', { name: /^Rotation/ }).click();

  const beds = page.getByRole('list', { name: 'Beds', exact: true }).getByRole('button');
  const bed = beds.filter({ hasText: 'Bed 8' });
  await expect(bed).toContainText('2026: Alliums, leeks');
  await expect(page.getByText(/^Fruit bed is for its trees/)).toBeVisible();
  const families = page.getByRole('list', { name: 'Families', exact: true });
  const alliums = families.getByRole('listitem').filter({ hasText: 'Alliums' });
  await expect(alliums).toContainText(/Better left for now: .*Bed 8 until 2029/);
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  await bed.click();
  await openSection(page, 'Rotation');
  await expect(sheet(page)).toContainText('the onion family until 2029');
});

test('from the rotation to the crops for the season', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan/rotation');
  await page.getByRole('button', { name: 'Choose crops for 2027' }).click();
  await expect(page).toHaveURL(/plan\/choose\?season=2027/);
  await expect(heading(page, 'What to grow')).toBeVisible();
});
