import type { Page } from '@playwright/test';

/**
 * A picture for reviewers in each theme, and one in grey, which shows what is told by colour alone.
 * `npm run validate` leaves them in screenshots/.
 */
export async function shoot(page: Page, name: string, project: string): Promise<void> {
  await page.waitForTimeout(400);
  for (const theme of ['light', 'dark', 'sun', 'grey']) {
    await page.evaluate((theme) => {
      const { documentElement: root } = document;
      root.dataset.theme = theme === 'grey' ? 'light' : theme;
      root.style.filter = theme === 'grey' ? 'grayscale(1)' : '';
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, theme);
    await page.screenshot({ path: `screenshots/${name}-${theme}-${project}.png` });
  }
  await page.evaluate(() => {
    document.documentElement.style.filter = '';
    document.documentElement.dataset.theme = 'light';
  });
}
