import { devices, type Page, type TestInfo } from '@playwright/test';

/**
 * As many dots as the phone really has, for the files that take pictures or look at single dots:
 * `test.use(sharp)`. The other iPhone tests do with one dot per pixel, which takes WebKit a fifth
 * less work without a graphics chip (playwright.config.ts).
 */
export const sharp = {
  deviceScaleFactor: async (
    // biome-ignore lint/correctness/noEmptyPattern: Playwright wants to see which fixtures it uses.
    {}: object,
    use: (dots: number) => Promise<void>,
    { project }: TestInfo,
  ) => {
    await use(devices[project.name === 'iPhone' ? 'iPhone 15' : 'Pixel 7'].deviceScaleFactor);
  },
};

/**
 * A picture for reviewers in each theme, and one in grey, which shows what is told by colour alone.
 * They go to screenshots/ (docs/03-architecture.md, section 9).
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
