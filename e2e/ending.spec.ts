/** Saying what became of a crop: one that failed, one that nobody sowed, and one that soon cannot be. */
import { expect, type Page, type TestInfo, test } from '@playwright/test';
import { misfits } from './helpers';
import { snap } from './pictures';
import { plotFrom } from './things';

// Requests of a page that has a service worker would not pass the test.
test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const NOW = new Date('2027-07-12T09:30Z');

async function shoot(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  for (const theme of ['light', 'dark', 'sun']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
    }, theme);
    await snap(page, { path: `screenshots/ending-${name}-${theme}-${info.project.name}.png` });
  }
  expect(await misfits(page)).toEqual({ width: 390, small: [] });
}

test.beforeEach(async ({ page }) => {
  await plotFrom(
    page,
    ({ plots, beds, plantings }) => {
      const bedIn = (name: string) => beds?.find((bed) => bed.name === name)?.id;
      const row = (id: string, bed: string, fields: object) => ({
        ...{ id, cropId: id, plotId: plots?.[0]?.id, bedId: bedIn(bed), layout: 'rows', plan: {} },
        ...{ methodId: 'direct-sow', seasonYear: 2027, seed: 1, actual: {}, rev: 1 },
        ...{ createdAt: 0, updatedAt: 0, deletedAt: null, ...fields },
      });
      const window = (from: string, to: string) => ({ from, to });
      plantings?.splice(
        0,
        plantings.length,
        row('tomato', 'Bed 4', {
          methodId: 'indoor-sow',
          actual: { sowIndoors: '2027-03-28', plantOut: '2027-06-05' },
        }),
        row('parsnip', 'Bed 5', { plan: { sowDirect: window('2027-04-01', '2027-04-20') } }),
        row('carrot', 'Bed 6', { plan: { sowDirect: window('2027-06-20', '2027-07-05') } }),
      );
    },
    {},
    NOW,
  );
  await page.goto('./#/today');
});

test('a crop fails, and what could have its ground is one tap away', async ({ page }, info) => {
  await page.goto('./#/planting/tomato');
  await page.getByRole('button', { name: 'It failed' }).click();
  const dialog = page.getByRole('dialog', { name: 'Outdoor tomatoes failed' });
  await dialog.getByRole('button', { name: 'Blight', exact: true }).click();
  await dialog.getByRole('button', { name: 'Early Jul' }).click();
  await shoot(page, info, 'why');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('It failed about early Jul. Blight.')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Do that' })).toBeVisible();
  const instead = page.getByRole('list', { name: 'What could go in its place' });
  await expect(instead.getByRole('button').first()).toBeVisible();
  await shoot(page, info, 'failed');
  await page.goto('./#/journal');
  await expect(page.getByText('Outdoor tomatoes failed').first()).toBeVisible();
  await expect(page.getByText(/^About early Jul\. Blight\./)).toBeVisible();
  await expect(page.getByText('Outdoor tomatoes cleared')).toHaveCount(0);
  await shoot(page, info, 'journal');
});

test('a last chance is on top, and a crop that nobody sowed is asked about', async ({
  page,
}, info) => {
  const last = page.getByRole('list', { name: 'Last chance this year' });
  await expect(last.getByText('Sow carrots')).toBeVisible();
  await expect(last.getByText(/last chance, by Thu 15 Jul/)).toBeVisible();
  await shoot(page, info, 'today');
  await page.getByRole('checkbox', { name: /Did you sow parsnips/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Did you sow parsnips?' });
  await expect(dialog.getByRole('button', { name: 'Yes, it’s in' })).toBeDisabled();
  await shoot(page, info, 'missed');
  await dialog.getByRole('button', { name: 'No, not this year' }).click();
  await page.getByRole('button', { name: 'What could go there?' }).click();
  await expect(page.getByText(/^You left it out\./)).toBeVisible();
  const instead = page.getByRole('list', { name: 'What could go in its place' });
  await expect(instead.getByRole('button').first()).toBeVisible();
  await expect(instead.getByText('Parsnips')).toHaveCount(0);
  await shoot(page, info, 'left-out');
});
