import { test } from '@playwright/test';

// Pictures of key screens for reviewers. CI uploads screenshots/ in the "playwright" artifact.
const screens = [{ name: 'home', path: './' }];
const themes = ['light', 'dark', 'sun'];

for (const { name, path } of screens) {
  test(`screenshots of ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    for (const theme of themes) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      await page.screenshot({ path: `screenshots/${name}-${theme}-${info.project.name}.png` });
    }
  });
}
