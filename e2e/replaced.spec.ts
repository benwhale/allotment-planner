/** A crop goes in where another still stands, by the records. */
import { expect, test } from '@playwright/test';
import { plotFrom } from './things';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

test('a sowing asks what became of the crop that stood there', async ({ page }) => {
  await plotFrom(
    page,
    ({ plots, beds, plantings }) => {
      const bedId = beds?.find((bed) => bed.name === 'Bed 5')?.id;
      const row = (cropId: string, fields: object) => ({
        ...{ id: cropId, cropId, plotId: plots?.[0]?.id, bedId, layout: 'rows', plan: {} },
        ...{ methodId: 'direct-sow', seed: 1, actual: {}, rev: 1 },
        ...{ createdAt: 0, updatedAt: 0, deletedAt: null, ...fields },
      });
      const plan = { sowDirect: { from: '2027-03-10', to: '2027-04-10' } };
      plantings?.splice(
        0,
        plantings.length,
        row('parsnip', { seasonYear: 2026, actual: { sowDirect: '2026-04-15' } }),
        row('broad-bean', { seasonYear: 2027, plan }),
      );
    },
    {},
    new Date('2027-03-20T09:30Z'),
  );
  await page.goto('./#/today');
  await page.getByRole('checkbox', { name: /^Done: Sow broad beans/ }).click();
  const dialog = page.getByRole('dialog', { name: 'What became of the parsnips?' });
  await expect(dialog.getByText(/has just gone in where the parsnips stood/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Picked and used' }).click();
  await expect(dialog).toBeHidden();
  await page.goto('./#/planting/parsnip');
  await expect(page.getByText('Cleared about mid Mar.')).toBeVisible();
});
