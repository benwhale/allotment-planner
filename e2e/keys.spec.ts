/** The app without a finger on the glass: with the Tab key, a switch or a screen reader. */
import { expect, test } from '@playwright/test';
import { heading } from './helpers';
import { plotFrom } from './things';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

test('what has the focus is in sight, and a new page starts at its title', async ({ page }) => {
  await plotFrom(page, () => {}, {}, new Date('2027-06-14T09:30Z'));
  await page.goto('./#/plan');
  await expect(heading(page, 'Plan')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Free ground/ })).toBeVisible();
  /** What the Tab key has come to, if the tabs lie over a part of it. */
  const hidden = () =>
    page.evaluate(async () => {
      // WebKit scrolls to it with the next frame.
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      const el = document.activeElement;
      const tabs = document.querySelector('nav');
      if (!el || !tabs || tabs.contains(el) || el === document.body) return null;
      const { bottom } = (el.closest('label') ?? el).getBoundingClientRect();
      return bottom > tabs.getBoundingClientRect().top ? el.outerHTML.slice(0, 120) : null;
    });
  const found: (string | null)[] = [];
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    found.push(await hidden());
  }
  expect(found.filter(Boolean)).toEqual([]);

  await page.getByRole('button', { name: /^Grow list/ }).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Grow list')).toBeFocused();
  await page.goBack();
  await expect(heading(page, 'Plan')).toBeFocused();
});
