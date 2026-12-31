import { expect, test } from '@playwright/test';
import { misfits, serveWeather, setLocation, sheet } from './helpers';

test.use({ serviceWorkers: 'block' });

test('repeat sowings are spaced for even pickings, so many a week', async ({ page }) => {
  await serveWeather(page, '2026-12-28');
  await page.clock.setFixedTime('2026-12-28T10:00:00');
  await setLocation(page);
  await page.goto('./#/plot');
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('hearting');
  await sheet(page)
    .getByRole('button', { name: /^Lettuce, hearting/ })
    .click();
  await sheet(page).getByLabel('How to start it').selectOption('Sow in the ground');
  await sheet(page).getByRole('radio', { name: 'A day' }).check();
  await sheet(page).getByLabel('Start on').fill('2027-04-05');
  await sheet(page).getByRole('switch', { name: 'Repeat sowings' }).check();
  await expect(sheet(page).getByRole('textbox', { name: 'Days between pickings' })).toHaveValue(
    '14',
  );
  await sheet(page).getByRole('textbox', { name: 'Heads a week' }).fill('2');
  await expect(sheet(page).getByRole('textbox', { name: 'Plants in each sowing' })).toHaveValue(
    '4',
  );
  const until = sheet(page).getByLabel('Keep picking until');
  const last = await until.locator('option').last().innerText();
  await until.selectOption(last);
  await expect(until.locator('option:checked')).toHaveText(last);
  await expect(sheet(page).getByText(/^Start them \d+, \d+/)).toBeVisible();
  expect((await misfits(page)).small).toEqual([]);

  // The plan is the same when it is opened again.
  const sowings = sheet(page).getByRole('textbox', { name: 'Sowings', exact: true });
  const count = await sowings.inputValue();
  expect(Number(count)).toBeGreaterThan(4);
  const dates = await sheet(page).getByRole('table').innerText();
  await sheet(page)
    .getByRole('button', { name: `Plan ${count} sowings` })
    .click();
  await sheet(page)
    .getByRole('list', { name: 'Growing now and next' })
    .getByRole('button')
    .first()
    .click();
  await page.getByRole('button', { name: 'Change the plan' }).click();
  await expect(sheet(page).getByRole('table')).toHaveText(dates.replace(/[\t\n]+/g, ''));
  await expect(sheet(page).getByRole('textbox', { name: 'Days between pickings' })).toHaveValue(
    '14',
  );
});
