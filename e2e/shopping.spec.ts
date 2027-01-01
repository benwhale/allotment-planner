import { expect, test } from '@playwright/test';
import { misfits } from './helpers';

test('What to buy adds up what the plan needs besides seed, and keeps what is ticked', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'));
  await page.goto('./#/plan/choose?season=2027');
  for (const crop of ['Runner bean', 'Kale', 'Carrot']) {
    await page.getByRole('searchbox').fill(crop);
    await page.getByRole('button', { name: crop, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Draft my plan', exact: true }).click();
  await page.getByRole('button', { name: 'Apply this plan', exact: true }).click();
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();

  await page.goto('./#/plan');
  await page.getByRole('button', { name: /^What to buy/ }).click();
  const rows = (list: string) =>
    page.getByRole('list', { name: list, exact: true }).getByRole('listitem');
  const compost = rows('Compost and manure').first();
  await expect(compost).toContainText(/About [\d,]+ litres, or \d+ bags? of 50\./);
  await expect(rows('Covers').filter({ hasText: 'Insect mesh' }).first()).toContainText(
    /About [\d.]+ by [\d.]+ m, .*Needed in the week of /,
  );
  await expect(rows('Canes and supports').first()).toContainText(/\d+ canes of/);
  expect(await misfits(page)).toMatchObject({ small: [] });

  // It stays where it is until the page is left, and is among what is there already after that.
  const canes = page.getByRole('checkbox', { name: 'Got it: For the runner beans' });
  await canes.click();
  await expect(canes).toBeChecked();
  await expect(rows('Canes and supports')).toHaveCount(1);
  await page.reload();
  await expect(rows('Got already')).toHaveText([/^For the runner beans/]);

  await page.getByRole('button', { name: /^Seed, sets and tubers/ }).click();
  await expect(page.getByRole('radio', { name: /^Replace/ })).toBeChecked();
});
