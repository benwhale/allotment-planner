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

test('what grew before the app is filled in for all beds in one go', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan/rotation');
  await page.getByRole('button', { name: 'Add what grew before' }).click();
  await expect(heading(page, 'What grew before')).toBeVisible();
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  const beds = page.getByRole('list', { name: 'Beds', exact: true }).getByRole('button');
  const bed = beds.filter({ hasText: 'Bed 8' });
  await expect(bed).toContainText('2026: leeks');
  await expect(bed).toContainText('2025: nothing written down');
  // It takes no part in the rotation.
  await expect(beds.filter({ hasText: 'Fruit bed' })).toHaveCount(0);

  await bed.click();
  const ask = page.getByRole('dialog', { name: 'What grew in Bed 8?' });
  await expect(ask.getByRole('radio', { name: '2025' })).toBeChecked();
  await ask.getByRole('searchbox', { name: 'Find a crop' }).fill('garl');
  await ask.getByRole('button', { name: 'Garlic' }).click();
  // It stays in sight without the search, to be taken back.
  await ask.getByRole('searchbox', { name: 'Find a crop' }).fill('');
  await expect(ask.getByRole('button', { name: 'Garlic' })).toHaveAttribute('aria-pressed', 'true');
  await ask.getByRole('radio', { name: '2025' }).press('ArrowRight');
  await expect(ask.getByRole('radio', { name: '2024' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(ask.getByRole('radio', { name: '2025' })).toBeChecked();
  await ask.getByRole('button', { name: 'Next: 2024' }).click();
  await expect(ask.getByRole('radio', { name: '2024' })).toBeChecked();
  // What was tapped once is at hand from then on.
  await ask.getByRole('button', { name: 'Garlic' }).click();
  await expect(ask.getByRole('button', { name: 'Garlic' })).toHaveAttribute('aria-pressed', 'true');
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });
  await ask.getByRole('button', { name: 'Close' }).click();
  await expect(bed).toContainText('2025: garlic');
  await expect(bed).toContainText('2024: garlic');

  await page.reload();
  await expect(bed).toContainText('2024: garlic');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(beds.filter({ hasText: 'Bed 8' })).toContainText('2024: Alliums, garlic');
});

test('a crop that stands over winter is in the same season in the list and its dialog', async ({
  page,
}) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await page.goto('./#/plan/before');
  const beds = page.getByRole('list', { name: 'Beds', exact: true }).getByRole('button');
  const bed = beds.filter({ hasText: 'Bed 6' });
  await expect(bed).toContainText('2026: purple sprouting broccoli');
  await bed.click();
  const ask = page.getByRole('dialog', { name: 'What grew in Bed 6?' });
  await ask.getByRole('radio', { name: '2026' }).click();
  await expect(ask.getByText('Already written down for 2026: purple sprouting')).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Purple sprouting broccoli' })).toHaveCount(0);
});
