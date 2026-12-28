import { expect, type Page, test } from '@playwright/test';
import { beds, heading, misfits, showList } from './helpers';

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();
const row = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

test('the first opening asks where the plot is and what to start from', async ({ page }) => {
  await page.goto('./');
  // In Safari on an iPhone, the app on the home screen would not see what is entered here.
  if (test.info().project.name === 'iPhone') {
    await expect(heading(page, 'Welcome')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveCount(3);
    await press(page, 'Carry on in the browser');
  }
  await expect(heading(page, 'Where is your plot?')).toBeVisible();
  await expect(page.getByRole('navigation')).toBeHidden();
  await press(page, 'Not now');

  await expect(heading(page, 'What is on it?')).toBeVisible();
  await row(page, 'A half plot').click();
  await expect(heading(page, 'My plot')).toBeVisible();
  const said = page.getByRole('dialog', { name: 'Tap a bed to see it' });
  await expect(said).toBeVisible();

  // The plan from before comes back with Undo, and nobody is asked twice, by going back either.
  await said.getByRole('button', { name: 'Undo' }).click();
  await showList(page);
  await expect(beds(page).filter({ hasText: 'Rhubarb bed' })).toHaveCount(1);
  await page.goBack();
  await expect(heading(page, 'My plot')).toBeVisible();
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page.getByRole('navigation')).toBeVisible();
});

test('a plot can come out of a backup instead', async ({ page }) => {
  await page.goto('./#/welcome/start');
  await row(page, 'A backup').click();
  // Further down in Settings than one screen.
  await expect(page.getByRole('heading', { name: 'Backup' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Restore from a backup' })).toBeInViewport();
  // Whoever does not have the file at hand can still start from something else.
  await page.goBack();
  await expect(heading(page, 'What is on it?')).toBeVisible();
});

test('the list on Today gets shorter with what is done', async ({ page }) => {
  await page.goto('./#/today/later');
  await press(page, /^Show \d more$/);
  await row(page, 'Say what your soil is like').click();
  await expect(heading(page, 'Your soil')).toBeVisible();
  await row(page, 'Clay loam').click();
  await expect(heading(page, 'No hurry')).toBeVisible();
  await expect(page.getByText('The plot is clay loam now')).toBeVisible();
  await expect(row(page, 'Say what your soil is like')).toHaveCount(0);

  await press(page, /^Show \d more$/);
  await press(page, 'Put this list away');
  await expect(page.getByRole('heading', { name: 'Set up' })).toHaveCount(0);
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: 'Show it under “No hurry”' }).click();
  await page.goto('./#/today/later');
  await expect(page.getByRole('heading', { name: 'Set up' })).toBeVisible();
});

test('fits a narrow phone, in every theme', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ['welcome', 'welcome/place', 'welcome/start', 'install', 'soil']) {
    await page.goto(`./#/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const theme of ['light', 'dark', 'sun']) {
      await page.locator('html').evaluate((el, name) => el.setAttribute('data-theme', name), theme);
      expect(await misfits(page), `${path}, ${theme}`).toEqual({ width: 320, small: [] });
    }
  }
});
