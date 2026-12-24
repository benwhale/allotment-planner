import { expect, test } from '@playwright/test';
import { heading, misfits } from './helpers';

/** A made-up file: one crop that the starter plot has, one that it has not, and a structure. */
const contents = {
  app: 'allotment-planner',
  kind: 'records',
  version: 1,
  title: 'A test year',
  plantings: [
    {
      bed: 'Bed 1',
      cropId: 'parsnip',
      methodId: 'direct-sow',
      layout: 'rows',
      seasonYear: 2026,
      actual: { sowDirect: '2026-04-15' },
      region: { type: 'rect', x: 0, y: 40, w: 300, h: 30 },
    },
    {
      bed: 'Bed 5',
      cropId: 'courgette',
      methodId: 'plants',
      layout: 'rows',
      seasonYear: 2026,
      actual: { plantOut: '2026-06-10', clear: '2026-10-10' },
    },
  ],
  structures: [
    { name: 'Compost', kind: 'compost', shape: { type: 'rect', x: 1240, y: 700, w: 90, h: 90 } },
  ],
};

test('records from a file are checked, added and taken back', async ({ page }) => {
  await page.clock.setFixedTime('2027-01-10T10:00:00');
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Add records' }).tap();
  await expect(heading(page, 'Add records')).toBeVisible();

  const choose = (text: string) =>
    page.getByLabel('File of records').setInputFiles({
      name: 'records.json',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
  await choose('{"a":1}');
  await expect(page.getByRole('alert')).toHaveText('That file has no records for this app.');

  await choose(JSON.stringify(contents));
  await expect(page.getByText('In the app already. This adds its place in the bed.')).toBeVisible();
  const { width, small } = await misfits(page);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  expect(small).toEqual([]);

  // What is left out stays on offer.
  await page.getByRole('checkbox', { name: 'Add Compost' }).uncheck({ force: true });
  await page.getByRole('button', { name: 'Add 2 records' }).tap();
  await expect(page.getByText('Added 2 records')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(1);

  // Also after the message with its Undo has gone, and after the app was closed.
  await page.reload();
  await page.getByRole('button', { name: 'Take back what was added last' }).tap();
  await page.getByRole('button', { name: 'Take it back' }).tap();
  await expect(page.getByText('Taken back')).toBeVisible();
  await choose(JSON.stringify(contents));
  await expect(page.getByRole('button', { name: 'Add 3 records' })).toBeVisible();
});
