import { expect, test } from '@playwright/test';
import { heading, misfits, serveWeather, setLocation } from './helpers';
import { sharpPictures, shoot, snap } from './pictures';

test.use(sharpPictures);
// Requests of a page that has a service worker would not pass the test.
test.use({ serviceWorkers: 'block' });

test('prints the jobs of a month, and nothing of the app round them', async ({ page }, info) => {
  const day = '2026-12-31';
  await page.clock.setFixedTime(Date.parse(`${day}T09:30Z`));
  await serveWeather(page, day);
  await setLocation(page);
  await page.addInitScript(() => {
    window.print = () => document.documentElement.setAttribute('data-printed', '');
  });
  await page.goto('about:blank');
  await page.goto('./#/today');
  await page.getByRole('button', { name: /^Sheet for the shed/ }).click();
  await expect(heading(page, 'Sheet for the shed')).toBeVisible();

  // On the last day of a year it is the next month that somebody wants on the wall.
  const paper = page.getByRole('article', { name: 'January 2027' });
  await expect(paper.getByRole('listitem').first()).toBeVisible();
  await expect(paper.locator('svg').first()).toBeVisible();
  const { width, small } = await misfits(page);
  expect(width).toBe(page.viewportSize()?.width);
  expect(small).toEqual([]);
  await shoot(page, 'shed-sheet', info.project.name);

  // The other way to take the jobs along is one tap away.
  await page.getByRole('button', { name: /^Phone reminders/ }).click();
  await expect(heading(page, 'Phone reminders')).toBeVisible();
  await page.getByRole('button', { name: /^Sheet for the shed/ }).click();
  await expect(heading(page, 'Sheet for the shed')).toBeVisible();

  await page.getByRole('radio', { name: 'February' }).check();
  await expect(page.getByRole('article', { name: 'February 2027' })).toBeVisible();
  await page.getByRole('button', { name: 'Print February' }).click();
  await expect(page.locator('html[data-printed]')).toBeAttached();

  // The dark theme stays on the screen: nothing of it is round the paper.
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  // As a printer has it: the paper starts at the top left, and the title bar and the tabs are gone.
  await page.emulateMedia({ media: 'print' });
  const printed = page.getByRole('article', { name: 'February 2027' });
  await expect(printed).toBeVisible();
  await expect(heading(page, 'Sheet for the shed')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print February' })).toBeHidden();
  await expect(page.locator('nav')).toBeHidden();
  const corner = await printed.evaluate((el) => {
    const { left, top } = el.getBoundingClientRect();
    return [left + window.scrollX, top + window.scrollY];
  });
  expect(corner).toEqual([0, 0]);
  const root = page.locator('html');
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(root).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await snap(page, { path: `screenshots/shed-printed-${info.project.name}.png`, fullPage: true });
});
