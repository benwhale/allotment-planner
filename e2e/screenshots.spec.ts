import { expect, test } from '@playwright/test';

// Pictures of key screens for reviewers. CI uploads screenshots/ in the "playwright" artifact.
const screens = [
  { name: 'today', path: './#/today' },
  { name: 'plot', path: './#/plot' },
  { name: 'plot-list', path: './#/plot', list: true },
  { name: 'sheet', path: './#/plot', sheet: true },
  // What is chosen must show on every ground: a tree over soil and grass, a hedge at the plot's edge.
  { name: 'plot-tree', path: './#/plot', select: /^Apple tree\b/ },
  { name: 'plot-hedge', path: './#/plot', select: /^East hedge\b/ },
  // The title bar and the buttons that a mode such as "Edit layout" has, under a sheet.
  { name: 'mode', path: './#/dev/gallery', press: ['Mode', 'Add'] },
  { name: 'plan', path: './#/plan' },
  { name: 'journal', path: './#/journal' },
  { name: 'settings', path: './#/settings', fullPage: true },
];
// Colours change at once, so no picture catches them half-way.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

const themes = ['light', 'dark', 'sun'];

for (const { name, path, list, sheet, select, press = [], fullPage } of screens) {
  test(`screenshots of ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (list) await page.getByRole('button', { name: 'Show as a list' }).click();
    if (select) {
      await page.getByRole('button', { name: select }).press('Enter');
      await page.waitForTimeout(400);
    }
    if (sheet) {
      await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
      await page.getByRole('button', { name: 'Show more' }).click();
      await page.waitForTimeout(400);
    }
    for (const button of press) await page.getByRole('button', { name: button }).last().click();
    if (press.length > 0) await page.waitForTimeout(400);
    await page.evaluate(() => document.fonts.ready);
    for (const theme of themes) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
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
  // The same with the colour taken out: a stamp, a block and what is chosen must still be told apart.
  for (const label of ['Light', 'Dark', 'Bright sun']) {
    const name = label.toLowerCase().replace(' ', '-');
    const region = page.getByRole('region', { name: label, exact: true });
    await region.evaluate((el) => {
      el.style.filter = 'grayscale(1)';
    });
    await region.screenshot({ path: `screenshots/gallery-${name}-grey-${info.project.name}.png` });
  }
});
