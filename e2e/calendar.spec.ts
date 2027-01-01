import { expect, type Page, test } from '@playwright/test';
import { heading, listForNextYear, misfits } from './helpers';

const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true });

test('a month says what the plan needs, what is ready and what else to sow', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-26T10:00:00');
  await listForNextYear(page, 'Leek', 'Carrot');
  await page.getByRole('button', { name: 'Draft my plan', exact: true }).click();
  await page.getByRole('button', { name: 'Apply this plan' }).click();
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();

  await page.goto('./#/plan/calendar');
  await expect(page.getByRole('radio', { name: 'December' })).toBeChecked();
  await expect(list(page, 'Ready to pick')).toContainText('Leek');
  await page.getByRole('radio', { name: 'March, jobs in your plan' }).click();
  await expect(page.getByRole('heading', { name: 'Your plan for March 2027' })).toBeVisible();
  await expect(list(page, 'Your plan')).toContainText('Leek');

  await page.getByRole('radio', { name: 'All crops' }).click();
  await expect(list(page, 'Sow outdoors')).toContainText('Parsnip');
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  // A crop leads to its page, and Back to the same month.
  await list(page, 'Sow outdoors')
    .getByRole('button', { name: /^Parsnip/ })
    .click();
  await expect(heading(page, 'Parsnip')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('radio', { name: /^March/ })).toBeChecked();
});
