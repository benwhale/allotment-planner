import { expect, type Page, test } from '@playwright/test';
import { openSection, sheet } from './helpers';
import { setPlace, summerWeather } from './weather';

test.use({ serviceWorkers: 'block' }); // for the made-up weather

// Pictures of the bed's sheet for reviewers, in a June with some of everything in it.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

const rain = {
  [-52]: 12,
  [-45]: 15,
  [-38]: 9,
  [-31]: 16,
  [-24]: 11,
  [-17]: 14,
  [-11]: 6,
  [-6]: 9,
  [-3]: 2,
  3: 9,
};

test('pictures of the bed sheet', async ({ page }, info) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await summerWeather(page, { rain, chance: { 3: 45 } });
  await setPlace(page);
  await page.goto('./#/plot');
  await page.reload();
  const { open, press, shoot } = driver(page, info.project.name);

  await open('Bed 1');
  await shoot('peek');
  await press('Show more');
  await press('Watered');
  await shoot('watered');
  await press('Change amount');
  await sheet(page).getByRole('radio', { name: '6', exact: true }).click();
  await shoot('amounts');
  await press('Done');
  await openSection(page, 'Water');
  await shoot('water');
  await sheet(page).getByText('How does the soil feel?').scrollIntoViewIfNeeded();
  await sheet(page).getByRole('list', { name: 'Waterings' }).scrollIntoViewIfNeeded();
  await shoot('water-more');

  await press('Condition');
  await press('Manured');
  await press('Dug');
  await shoot('condition');
  await press('Manured');
  await sheet(page).getByRole('radio', { name: 'Horse' }).click();
  await shoot('condition-details');
  await press('Back to the list');
  await press('Done');
  await openSection(page, 'Condition');
  await shoot('ledger');

  await openSection(page, 'Rotation');
  await press('Add what grew here before');
  const before = page.getByRole('dialog', { name: 'What grew in Bed 1?' });
  await before.getByRole('button', { name: 'Potato, first early' }).click();
  await shoot('rotation-before');
  await before.getByRole('radio', { name: '2023' }).click();
  await before.getByRole('searchbox', { name: 'Find a crop' }).fill('onion');
  await before.getByRole('button', { name: 'Onion', exact: true }).click();
  await before.getByRole('button', { name: 'Close' }).click();
  await shoot('rotation');
  await openSection(page, 'Bed settings');
  await shoot('settings');

  await page.goto('./#/plot');
  await open('Apple tree');
  await openSection(page, 'Size and roots');
  await shoot('tree');
});

function driver(page: Page, project: string) {
  const press = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  return {
    press,
    async open(name: string) {
      await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).press('Enter');
      await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
    },
    async shoot(name: string) {
      await page.waitForTimeout(400);
      for (const theme of ['light', 'dark', 'sun', 'grey']) {
        await page.evaluate((theme) => {
          const { documentElement: root } = document;
          root.dataset.theme = theme === 'grey' ? 'light' : theme;
          root.style.filter = theme === 'grey' ? 'grayscale(1)' : '';
          return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        }, theme);
        await page.screenshot({ path: `screenshots/bed-${name}-${theme}-${project}.png` });
      }
      await page.evaluate(() => {
        document.documentElement.style.filter = '';
        document.documentElement.dataset.theme = 'light';
      });
    },
  };
}
