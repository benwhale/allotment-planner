import { expect, type Page, test } from '@playwright/test';
import { heading, mapAtRest, sheet, tab } from './helpers';

const upright = { width: 390, height: 844 };
const sideways = { width: 844, height: 390 };
const STATUS_BAR = 47;

/**
 * Turns the phone the way iOS does with an app on its Home Screen: in two steps, after which the
 * page is out of place by the height of the status bar (webkit.org/b/322083). The browsers here do
 * not let a page go where there is nothing, so it gets some room for that.
 */
async function turn(page: Page, { width, height }: { width: number; height: number }) {
  await page.setViewportSize({ width, height: height - STATUS_BAR });
  const place = await page.evaluate(async (shift) => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); // the page hears of it
    document.body.style.paddingBottom = `${shift}px`;
    window.scrollBy(0, shift);
    return window.scrollY;
  }, STATUS_BAR);
  expect(place).toBeGreaterThanOrEqual(STATUS_BAR);
  await page.setViewportSize({ width, height });
}
const place = (page: Page) => page.evaluate(() => window.scrollY);

test('every button of Edit layout answers after the phone was turned, either way', async ({
  page,
}) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Edit layout' }).tap();
  await mapAtRest(page);
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5' })).toBeVisible();

  for (const way of [upright, sideways, upright]) {
    await turn(page, way);
    await expect.poll(() => place(page)).toBe(0);
    await page.getByRole('button', { name: 'Move right by 10 cm' }).tap();
    await page.getByRole('button', { name: 'Undo' }).tap();
    await expect(page.getByText('Undone: Move Bed 5')).toBeAttached();
    await page.getByRole('button', { name: 'Redo' }).tap();
    await expect(page.getByText('Done again: Move Bed 5')).toBeAttached();
  }
  await page.getByRole('button', { name: 'Done' }).tap();
  await expect(heading(page, 'My plot')).toBeVisible();
});

test('the plot follows the phone while it is edited, but not under a number that is being typed', async ({
  page,
}) => {
  /** What the north point says about the way the plot lies. */
  const lies = () => page.getByRole('button', { name: /^Turn the map/ }).getAttribute('aria-label');
  const field = (name: string) =>
    sheet(page).getByRole('textbox', { name: new RegExp(`^${name}`) });
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  const level = await lies();
  await page.setViewportSize(upright);
  await expect.poll(lies).not.toBe(level);

  await page.getByRole('button', { name: 'Show more' }).click();
  await field('Across').fill('1.');
  await page.setViewportSize(sideways);
  await expect(field('Across')).toBeInViewport({ ratio: 1 });
  expect(await lies()).not.toBe(level);
  await page.keyboard.type('37');
  // Once it is typed the plot turns too, and then the same side of the bed is the one that is down.
  await page.keyboard.press('Enter');
  await expect.poll(lies).toBe(level);
  await expect(field('Down')).toHaveValue('1.37');

  // Copies are laid out across and down as well. They stay on their ground until they are made.
  await sheet(page).getByRole('button', { name: 'Repeat' }).click();
  await expect(page.getByRole('button', { name: /^Add \d+ beds?$/ })).toBeVisible();
  await page.setViewportSize(upright);
  await mapAtRest(page);
  expect(await lies()).toBe(level);
  await sheet(page).getByRole('button', { name: 'Repeat' }).click();
  await expect.poll(lies).not.toBe(level);
});

test('the tabs answer after the phone was turned, and a page at its top stays there', async ({
  page,
}) => {
  await page.setViewportSize(sideways);
  await page.goto('./#/plot');
  await expect(heading(page, 'My plot')).toBeVisible();
  for (const name of ['Today', 'Plan', 'Journal', 'Plot']) {
    await turn(page, upright);
    await expect.poll(() => place(page)).toBe(0);
    await tab(page, name).tap();
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
    await turn(page, sideways);
    await expect.poll(() => place(page)).toBe(0);
  }
});
