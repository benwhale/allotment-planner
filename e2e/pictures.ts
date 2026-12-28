import {
  devices,
  type Locator,
  type Page,
  type PageScreenshotOptions,
  type TestInfo,
} from '@playwright/test';

/**
 * Whether anybody gets the pictures. They are thrown away with GitHub's machines, so those only take
 * the ones that a test looks at itself (scripts/validate-part.mjs). Every step on the way to a
 * picture and every check is the same with and without them.
 */
const hasPictures = process.env.NO_PICTURES !== '1';

/**
 * As many dots as the phone really has, for the files that look at single dots: `test.use(sharp)`.
 * The other iPhone tests do with one dot per pixel, which takes WebKit a fifth less work without a
 * graphics chip (playwright.config.ts).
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

/** The same, for the files that need it only for their pictures. */
export const sharpPictures = hasPictures ? sharp : {};

/** Lets everything come to rest for a picture. Nothing that a test needs may depend on it. */
export const rest = async (page: Page) => {
  if (hasPictures) await page.waitForTimeout(400);
};

/** Takes a picture for reviewers. For one that the test looks at, call `screenshot` itself. */
export async function snap(of: Page | Locator, options: PageScreenshotOptions): Promise<void> {
  if (hasPictures) await of.screenshot(options);
}

/**
 * A picture for reviewers in each theme, and one in grey, which shows what is told by colour alone.
 * They go to screenshots/ (docs/03-architecture.md, section 9).
 */
export async function shoot(page: Page, name: string, project: string): Promise<void> {
  if (!hasPictures) return;
  await rest(page);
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
