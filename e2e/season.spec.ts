/**
 * A season in the life: one plot, from choosing crops at Christmas to choosing them again a year on.
 * The other files test each screen by itself. This one is about what they make of each other's records.
 */
import { expect, type Page, test } from '@playwright/test';
import type { MadeUpDay } from '../src/test/weather';
import { aSecondDevice } from './devices';
import { heading, serveWeather, setLocation } from './helpers';

test.use({ serviceWorkers: 'block' });

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).click();

/** Opens the app on another day, as somebody does who has not looked at it for weeks. */
async function onDay(page: Page, date: string, path: string, weather: Partial<MadeUpDay> = {}) {
  await page.goto('about:blank');
  await page.unroute(/open-meteo/);
  await page.clock.setFixedTime(new Date(`${date}T09:30Z`));
  await serveWeather(page, date, () => weather);
  await page.goto(`./#/${path}`);
}

const job = (page: Page, name: RegExp) => page.getByRole('checkbox', { name });
async function tick(page: Page, name: RegExp) {
  await expect(heading(page, 'Today')).toBeVisible();
  const more = page.getByRole('button', { name: /^Show \d+ more job/ });
  // The list is drawn again as more records and the weather come in, which can take the button away.
  await expect(async () => {
    if (!(await job(page, name).isVisible())) await more.click({ timeout: 1000 });
    await expect(job(page, name)).toBeVisible({ timeout: 1000 });
  }).toPass();
  await job(page, name).click();
  await expect(job(page, name)).toHaveCount(0);
}

test('a season, from choosing the crops to choosing them again', async ({
  page,
  context,
  browser,
}, info) => {
  test.slow();
  await page.clock.setFixedTime(new Date('2026-12-28T09:30Z'));
  await serveWeather(page, '2026-12-28');
  await setLocation(page);

  await test.step('at Christmas, choices become a plan', async () => {
    await page.goto('./#/plan/choose?season=2027');
    for (const crop of ['Broad bean', 'Garlic', 'Courgette']) await press(page, crop);
    await page.getByRole('searchbox').fill('tomato');
    await press(page, 'Tomato, outdoor');
    await press(page, 'Draft my plan');
    await expect(page.getByText('All your 4 crops have a place.')).toBeVisible();
    await press(page, 'Apply this plan');
    await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();
  });

  await test.step('in spring, the plan becomes jobs, and the jobs become crops', async () => {
    await onDay(page, '2027-02-06', 'today', { minC: 2, maxC: 8 });
    await tick(page, /^Done: Plant garlic/);
    await onDay(page, '2027-03-22', 'today', { minC: 5, maxC: 13, soilC: 10 });
    // The warning asks for the mesh, so no job asks for it again.
    await expect(page.getByRole('button', { name: /^Cover against .*garlic/ })).toBeVisible();
    await tick(page, /^Done: Sow outdoor tomatoes/);
    await expect(job(page, /mesh.*garlic|garlic.*mesh/i)).toHaveCount(0);
    await onDay(page, '2027-06-02', 'today', { minC: 11, maxC: 20, soilC: 16 });
    await tick(page, /^Done: Plant out (the )?outdoor tomatoes/);
  });

  await test.step('in July, blight takes the tomatoes, and every screen knows', async () => {
    await onDay(page, '2027-07-10', 'plan', { minC: 13, maxC: 21, humidityPct: 96, rainMm: 3 });
    await page.getByRole('radio', { name: 'By crop' }).click();
    await page
      .getByRole('button', { name: /^Tomato, outdoor/ })
      .first()
      .click();
    await press(page, 'It failed');
    const failed = page.getByRole('dialog', { name: /failed/ });
    await failed.getByRole('button', { name: 'Blight', exact: true }).click();
    await failed.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/^It failed .*Blight\./)).toBeVisible();
    await expect(page.getByRole('list', { name: 'What could go in its place' })).toBeVisible();
    await page.goto('./#/today');
    await expect(heading(page, 'Today')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /tomatoes/ })).toHaveCount(0);
    await page.goto('./#/journal');
    await expect(page.getByText('Outdoor tomatoes failed').first()).toBeVisible();
  });

  await test.step('a computer that joins now has the season so far', async () => {
    const { pc, other } = await aSecondDevice(context, browser, info);
    await page.goto('./#/settings');
    await press(page, 'Start with this device');
    await press(page, 'Show the pairing code');
    const code = (await page.getByText(/^(\w{5}-){4}\w{5}$/).textContent()) ?? '';
    await expect(page.getByText(/^Last in step/)).toBeVisible();
    await pc.clock.setFixedTime(new Date('2027-07-10T10:30Z'));
    await serveWeather(pc, '2027-07-10');
    await pc.goto('./#/settings');
    await press(pc, 'Join with a pairing code');
    await pc.getByLabel('Pairing code').fill(code);
    await press(pc, 'Replace and join');
    await expect(pc.getByText(/^Last in step/)).toBeVisible();
    await pc.goto('./#/journal');
    await expect(pc.getByText('Outdoor tomatoes failed').first()).toBeVisible();
    await expect(pc.getByText(/garlic/i).first()).toBeVisible();
    await other.close();
  });

  await test.step('at Christmas again, the choices start from how it went', async () => {
    await onDay(page, '2027-12-12', 'plan/choose?season=2028', { minC: 3, maxC: 8 });
    await expect(page.getByText(/^Failed in 2027\. Blight\./)).toBeVisible();
    const grown = page.getByRole('list', { name: 'Also grown in 2027' });
    await expect(grown.getByRole('button', { name: 'Garlic', exact: true })).toBeVisible();
    // They were planned and never sown, so they did not grow.
    await expect(grown.getByRole('button', { name: 'Broad bean', exact: true })).toHaveCount(0);
  });
});
