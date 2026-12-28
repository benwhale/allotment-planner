import { expect, type Page, test } from '@playwright/test';
import { heading, misfits } from './helpers';

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).click();
/** A crop to tap, in one of the groups. */
const chip = (page: Page, crop: string) => page.getByRole('button', { name: crop, exact: true });
/** A crop on the list, with what is asked of it. */
const row = (page: Page, crop: string) => page.getByRole('group', { name: crop, exact: true });
const need = (page: Page) => page.getByText(/Your list needs|Nothing on your list yet/);

async function choose(page: Page, ...crops: string[]) {
  await page.clock.setFixedTime('2026-12-25T10:00:00');
  await page.goto('./#/plan/list');
  await press(page, /^(Choose|Add) crops$/);
  await expect(heading(page, 'What to grow')).toBeVisible();
  for (const crop of crops) {
    await chip(page, crop).click();
    await expect(chip(page, crop)).toHaveAttribute('aria-pressed', 'true');
    await expect(row(page, crop)).toBeVisible();
  }
}

test('a list is filled without typing, and becomes a draft', async ({ page }) => {
  await choose(page);
  await expect(need(page)).toHaveText('Nothing on your list yet.');
  await expect(chip(page, 'Draft my plan')).toBeDisabled();
  for (const crop of ['Leek', 'Carrot', 'Beetroot']) await chip(page, crop).click();
  await expect(need(page)).toContainText('3 crops so far. Your list needs about');

  const leek = row(page, 'Leek');
  await expect(leek).toContainText('40 plants, for about 7 kg.');
  await leek.getByRole('button', { name: /^More/ }).click();
  await expect(leek).toContainText('45 plants, for about 8 kg. The usual for 2 people is 40.');
  await leek.getByRole('button', { name: 'Must have' }).click();
  await expect(leek.getByRole('button', { name: 'Must have' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await row(page, 'Beetroot').getByRole('button', { name: 'Keep it coming' }).click();
  await expect(row(page, 'Beetroot')).toContainText('at a time');
  await page.reload();
  await expect(row(page, 'Leek')).toContainText('45 plants');

  await press(page, 'Draft my plan');
  await expect(heading(page, 'Draft my plan')).toBeVisible();
  await expect(page.getByText('All your 3 crops have a place.')).toBeVisible();
});

test('the household is set once, and the numbers follow it', async ({ page }) => {
  await choose(page, 'Leek', 'Courgette');
  await row(page, 'Leek').getByRole('button', { name: /^More/ }).click();
  await expect(row(page, 'Leek')).toContainText('45 plants');
  await expect(row(page, 'Courgette')).toContainText('3 plants.');
  await press(page, 'Change how many people you grow for');
  const people = page.getByRole('textbox', { name: 'People you grow for' });
  await expect(people).toHaveValue('2');
  await people.fill('4');
  await people.blur();
  await page.goBack();
  await expect(page.getByText('Plant numbers are for 4 people.')).toBeVisible();
  await expect(row(page, 'Courgette')).toContainText('6 plants.');
  // Their own number stays.
  await expect(row(page, 'Leek')).toContainText('45 plants');
  await expect(row(page, 'Leek')).toContainText('The usual for 4 people is 80.');
});

test('a crop is taken off again, and that can be undone', async ({ page }) => {
  await choose(page, 'Leek');
  await chip(page, 'Leek').click();
  await expect(row(page, 'Leek')).toHaveCount(0);
  await press(page, 'Undo');
  await expect(row(page, 'Leek')).toBeVisible();
  await press(page, 'Take off the list: Leek');
  // The message about it leaves the foot of the page free.
  const message = page.getByRole('dialog', { name: 'The leeks off your list' });
  const [over, foot] = [await message.boundingBox(), await need(page).boundingBox()];
  expect((over?.y ?? 0) + (over?.height ?? 0)).toBeLessThanOrEqual(foot?.y ?? 0);
  await expect(chip(page, 'Leek')).toHaveAttribute('aria-pressed', 'false');
});

test('what is added later finds a place beside the others', async ({ page }) => {
  await choose(page, 'Leek');
  await press(page, 'Draft my plan');
  await expect(page.getByRole('button', { name: /^Leek .* of the bed/ })).toBeVisible();
  await press(page, 'More ways to change it');
  await press(page, 'Change what you grow');
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('celeriac');
  await chip(page, 'Celeriac').click();
  await expect(row(page, 'Celeriac')).toBeVisible();
  await press(page, 'Open my draft');
  await expect(page.getByRole('button', { name: /^Celeriac .* of the bed/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Leek .* of the bed/ })).toBeVisible();
});

test('choosing fits a phone', async ({ page }) => {
  await choose(page, 'Purple sprouting broccoli', 'Beetroot');
  const { width, small } = await misfits(page);
  expect(small).toEqual([]);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
});
