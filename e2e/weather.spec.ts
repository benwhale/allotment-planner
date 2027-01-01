import { expect, type Page, test } from '@playwright/test';
import { misfits, putAway, serveWeather, setLocation } from './helpers';
import { sharpPictures, snap } from './pictures';

test.use(sharpPictures);

// Requests of a page that has a service worker would not pass the test.
test.use({ serviceWorkers: 'block' });

/** Ten in the morning in Britain, in summer time. */
const NOW = Date.UTC(2026, 3, 20, 9);
const HOUR_MS = 3_600_000;

/** Rain on the day of the test, dry on the others. */
const serveRain = (page: Page) =>
  serveWeather(page, '2026-04-20', (day) =>
    day === 0 ? { rainMm: 6, rainProb: 90, code: 61 } : {},
  );

const card = (page: Page, name: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name }) });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await serveRain(page);
  await page.goto('./#/settings');
});

test('a location brings the weather and 30 years of frost dates', async ({ page }) => {
  const [weather, frost] = [card(page, 'Weather'), card(page, 'Frost dates')];
  await expect(weather).toContainText('once you say where it is');
  await expect(frost).toContainText('typical dates for inland Britain');

  await setLocation(page);
  await expect(weather).toContainText('Rain today, 4 to 12 °C');
  await expect(weather).toContainText('About 6 mm of rain in the next two days');
  await expect(weather).toContainText('Updated just now');
  const springs = frost.getByRole('img', { name: /^Last frost in spring in 30 past years/ });
  await expect(springs).toHaveAccessibleName(/Usually 16 Apr\. Safe from 5 May\.$/);
  await expect(frost).toContainText('Each dot is one of the last 30 years');
  await expect(frost).toContainText('can still freeze until about 18 May');

  // Frost lasts twelve days longer in a hollow, and the choice survives a reload.
  await frost.getByText('Frost pocket', { exact: true }).click();
  await expect(springs).toHaveAccessibleName(/Safe from 17 May\.$/);
  await page.reload();
  await expect(springs).toHaveAccessibleName(/Safe from 17 May\.$/);
});

test('my own dates win, and can be given up again', async ({ page }) => {
  await setLocation(page);
  const frost = card(page, 'Frost dates');
  await expect(frost).toContainText('the last frost came by 5 May.');
  await frost.getByText('Use my own dates').click();
  await frost.getByLabel('No frost after').fill('2026-05-12');
  await expect(frost).toContainText('You said 12 May.');
  await frost.getByLabel('No frost after').fill('2026-09-12');
  await expect(frost.getByRole('alert')).toHaveText('Choose a date from February to July.');
  await expect(frost).toContainText('You said 12 May.');
  await frost.getByText('Use my own dates').click();
  await expect(frost).toContainText('the last frost came by 5 May.');
});

test('without a connection the last weather stays, and says how old it is', async ({ page }) => {
  await setLocation(page);
  const [weather, frost] = [card(page, 'Weather'), card(page, 'Frost dates')];
  await expect(weather).toContainText('Updated just now');
  await expect(frost).toContainText('the last frost came by 5 May.');

  await page.unrouteAll();
  await page.route('https://*.open-meteo.com/**', (route) => route.abort());
  await page.clock.setFixedTime(NOW + 5 * HOUR_MS);
  await page.reload();
  await expect(weather).toContainText('isn’t answering. This is from 5 hours ago.');
  await expect(weather).toContainText('Rain today, 4 to 12 °C');
  await expect(frost).toContainText('the last frost came by 5 May.');

  await page.unrouteAll();
  await serveRain(page);
  await weather.getByRole('button', { name: 'Refresh' }).click();
  await expect(weather).toContainText('Updated just now');
});

test('four readings of a thermometer teach how cold the plot gets', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setLocation(page);
  await putAway(page, 'Location saved');
  await expect(card(page, 'Weather')).toContainText('Updated just now');
  await page.goto('./#/log');
  await page.getByRole('button', { name: 'Thermometer reading' }).click();
  await expect(page.getByText('Type the lowest reading at each visit.')).toBeVisible();

  // The forecast had 4.4 °C every night, and the plot is about 2 °C colder.
  const lowest = page.getByRole('textbox', { name: 'Lowest it shows' });
  for (const [date, reading] of [
    ['2026-03-30', '2'],
    ['2026-04-06', '2.5'],
    ['2026-04-13', '3'],
    ['2026-04-20', '2.5'],
  ] as const) {
    await page.getByLabel('Read on').fill(date);
    await lowest.fill(reading);
    await page.getByRole('button', { name: 'Save the reading' }).click();
    await expect(page.getByRole('list', { name: 'Your readings' })).toContainText(
      `so your plot was ${(4.4 - Number(reading)).toFixed(1)}\u00a0°C colder`,
    );
    await putAway(page, /^Thermometer/);
  }
  await expect(page.getByText('Your plot gets about 2\u00a0°C colder than')).toBeVisible();
  await expect(page.getByText('“Frost pocket”')).toBeVisible();
  expect(await misfits(page)).toEqual({ width: 390, small: [] });
  await page.evaluate(() => document.fonts.ready);
  for (const theme of ['light', 'dark', 'sun']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
    }, theme);
    await page.screenshot({
      path: `screenshots/thermometer-${theme}-${info.project.name}.png`,
      fullPage: true,
    });
  }

  // Tonight's low on Today is the plot's own: 4.4 °C less 1.9.
  await page.goto('./#/today');
  await expect(page.getByText('Down to about 3 °C tonight.')).toBeVisible();
});

test('pictures of the weather and frost settings', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setLocation(page);
  await expect(card(page, 'Frost dates')).toContainText('Each dot');
  await page.getByLabel('Dismiss').click();
  await expect(page.getByText('Location saved')).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  for (const theme of ['light', 'dark', 'sun']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
    }, theme);
    for (const name of ['Weather', 'Frost dates']) {
      const file = `settings-${name.toLowerCase().replace(' ', '-')}-${theme}`;
      await snap(card(page, name), { path: `screenshots/${file}-${info.project.name}.png` });
    }
  }
});
