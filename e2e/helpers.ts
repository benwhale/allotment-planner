import { expect, type Page } from '@playwright/test';

export const tab = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true });
export const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name });
export const sheet = (page: Page) =>
  page.getByRole('dialog').filter({ has: page.getByLabel('Close') });
export const beds = (page: Page) => page.getByRole('list', { name: 'Beds' }).getByRole('button');

/** The Plot tab starts as a map. Its list stays open until the app is loaded again. */
export async function openList(page: Page): Promise<void> {
  await page.goto('./#/plot');
  await page.getByRole('button', { name: 'Show as a list' }).click();
}

/** Switches the example feature on in the gallery. The app loads again, so wait for that. */
export async function showExamples(page: Page): Promise<void> {
  const example = page.getByRole('switch', { name: 'Show the example feature' });
  await Promise.all([page.waitForEvent('load'), example.click()]);
  await expect(example).toBeChecked();
}

/** What the page is too wide for, or too small to tap. Links inside a sentence are let off. */
export const misfits = (page: Page) =>
  page.evaluate(() => {
    const small = [...document.querySelectorAll('button, a[href], input, select')]
      .filter((el) => el.checkVisibility() && !el.closest('p'))
      .map((el) => ({ el, box: (el.closest('label') ?? el).getBoundingClientRect() }))
      .filter(({ box }) => box.width > 1 && (box.height < 47.5 || box.width < 44))
      .map(({ el, box }) => `${el.outerHTML.slice(0, 80)} ${box.width}×${box.height}`);
    return { width: document.documentElement.scrollWidth, small };
  });
