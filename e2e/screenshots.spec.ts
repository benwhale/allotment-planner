import { expect, test } from '@playwright/test';

// Pictures of key screens for reviewers. CI uploads screenshots/ in the "playwright" artifact.
const screens = [
  { name: 'today', path: './#/today' },
  { name: 'plot', path: './#/plot' },
  { name: 'sheet', path: './#/plot', sheet: true },
  { name: 'plan', path: './#/plan' },
  { name: 'journal', path: './#/journal' },
  { name: 'settings', path: './#/settings', fullPage: true },
];
// Colours change at once, so no picture catches them half-way.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

const themes = ['light', 'dark', 'sun'];

for (const { name, path, sheet, fullPage } of screens) {
  test(`screenshots of ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (sheet) {
      await page.getByRole('list', { name: 'Beds' }).getByRole('button').first().click();
      await page.getByRole('button', { name: 'Show more' }).click();
      await page.waitForTimeout(400);
    }
    await page.evaluate(() => document.fonts.ready);
    for (const theme of themes) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      await page.screenshot({
        path: `screenshots/${name}-${theme}-${info.project.name}.png`,
        fullPage,
      });
    }
  });
}

test('screenshots of the gallery', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/dev/gallery');
  await page.evaluate(() => document.fonts.ready);
  for (const label of ['Light', 'Dark', 'Bright sun']) {
    const name = label.toLowerCase().replace(' ', '-');
    await page
      .getByRole('region', { name: label, exact: true })
      .screenshot({ path: `screenshots/gallery-${name}-${info.project.name}.png` });
  }
});
