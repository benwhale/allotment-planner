import { expect, type Page, test } from '@playwright/test';
import type { Amendment, Planting } from '../src/domain/types';
import { mapAtRest, misfits, openView, sheet, sheetAtRest, showLayer, showList } from './helpers';
import { sharpPictures, shoot } from './pictures';
import { plotFrom } from './things';

test.use(sharpPictures);

test.use({ serviceWorkers: 'block' }); // for the made-up weather

type Row = Record<string, unknown>;
const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const [left, right] = [0, 150].map((x) => ({ type: 'rect', x, y: 0, w: 150, h: 120 }));

/** Two summers of crops, and what went on the beds. It is 15 June 2026. */
async function openPlot(page: Page) {
  await plotFrom(page, (tables) => {
    const plotId = tables.plots?.[0]?.id;
    const idOf = (name: string) => tables.beds?.find((bed) => bed.name === name)?.id;
    const grew = (
      name: string,
      cropId: string,
      methodId: string,
      actual: Planting['actual'],
      region?: Row,
    ) =>
      tables.plantings?.push({
        ...meta,
        id: `${name} ${cropId}`,
        plotId,
        bedId: idOf(name),
        cropId,
        methodId,
        layout: 'rows',
        seasonYear: Number(Object.values(actual)[0]?.slice(0, 4)),
        plan: {},
        actual,
        seed: 1,
        ...(region && { region }),
      });
    const had = (name: string, kind: Amendment['kind'], date: string) =>
      tables.amendments?.push({ ...meta, id: `${name} ${kind}`, bedId: idOf(name), kind, date });
    grew('Bed 2', 'onion', 'sets', { plantOut: '2026-03-25' }, left);
    grew('Bed 2', 'carrot', 'direct-sow', { sowDirect: '2026-04-20' }, right);
    grew('Bed 3', 'lettuce-hearting', 'direct-sow', { sowDirect: '2026-04-05' }, left);
    grew('Bed 4', 'potato-maincrop', 'tubers', { plantOut: '2025-04-15', clear: '2025-09-10' });
    grew('Bed 5', 'broad-bean', 'direct-sow', { sowDirect: '2025-03-15', clear: '2025-08-10' });
    had('Bed 4', 'manure', '2025-11-20');
    had('Bed 5', 'compost', '2026-03-14');
    had('Bed 7', 'leafmould', '2026-03-01');
    had('Bed 9', 'lime', '2026-02-10');
  });
}

/** The words on the plates of the map, whatever they are about. */
const plates = (page: Page) => page.locator('.map-label').allTextContents();
const bed = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** What stands above the map while a layer is on. */
const key = (page: Page, layer: string) =>
  page.getByRole('button', { name: `Hide ${layer}`, exact: true }).locator('xpath=..');

test('a layer writes what it shows on the beds, and says what its colours mean', async ({
  page,
}) => {
  await openPlot(page);
  await showLayer(page, 'Moisture');
  // After two dry weeks in June. Only those that Today asks to water have the mark of a drop.
  await expect(bed(page, /^Bed 2, .*water today$/)).toBeVisible();
  await expect(key(page, 'Moisture')).toContainText('Water today');

  await showLayer(page, 'Rotation');
  await expect(bed(page, /^Bed 2, .*Alliums, Carrot family in 2026$/)).toBeVisible();
  await expect(bed(page, 'Bed 4, empty, Potato family in 2025')).toBeVisible();
  await expect(key(page, 'Rotation')).toContainText('Alliums');

  await showLayer(page, 'Soil');
  await expect(bed(page, "Bed 4, empty, Manured Nov '25")).toBeVisible();
  await expect(bed(page, 'Bed 8, Leeks, water today')).toBeVisible();
  await expect(key(page, 'Soil')).toHaveText(
    /Manure.*Compost.*Leaf mould.*Lime.*None in the past year/,
  );

  await showLayer(page, 'Harvest');
  await expect(bed(page, /^Bed 3, .*Hearting lettuce now$/)).toBeVisible();
  await expect(key(page, 'Harvest')).toContainText('Now');

  await showLayer(page, 'Gaps');
  await expect(bed(page, 'Bed 4, empty, Free, and nothing is planned')).toBeVisible();
  await expect(bed(page, 'Rhubarb bed, Rhubarb, water today')).toBeVisible();
  await expect(key(page, 'Gaps')).toContainText('Free, and for how long');

  await key(page, 'Gaps').getByRole('button').click();
  await expect(bed(page, 'Bed 4, empty')).toBeVisible();
  expect(await plates(page)).not.toContain('Free');
});

test('the list tells the same in words, for the layer that is chosen there', async ({ page }) => {
  await openPlot(page);
  await showLayer(page, 'Soil');
  await showList(page);
  const rows = (layer: string) => page.getByRole('list', { name: layer, exact: true });
  await expect(
    rows('Soil').getByRole('button', { name: /^Bed 4\b.*Manured Nov '25/ }),
  ).toBeVisible();
  for (const [layer, name, words] of [
    ['Moisture', 'Bed 2', 'Water today'],
    ['Rotation', 'Bed 5', 'Legumes in 2025'],
    ['Sun', 'Bed 4', 'Full sun, about 14 hours on a clear day in June'],
    ['Harvest', 'Bed 3', 'Hearting lettuce now'],
    ['Gaps', 'Bed 4', 'Free, and nothing is planned'],
  ] as const) {
    await page.getByRole('radio', { name: layer, exact: true }).check();
    const row = rows(layer).getByRole('button', { name: new RegExp(`^${name}\\b`) });
    await expect(row).toContainText(words);
  }
  await rows('Gaps')
    .getByRole('button', { name: /^Bed 4\b/ })
    .click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 4', exact: true })).toBeVisible();
  await sheetAtRest(page);
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('radio', { name: 'Natural', exact: true }).check();
  await expect(rows('Beds')).toBeVisible();
});

test('fits a phone', async ({ page }) => {
  await openPlot(page);
  const { width } = page.viewportSize() ?? { width: 0 };
  for (const layer of ['Moisture', 'Rotation', 'Soil', 'Harvest', 'Gaps']) {
    await showLayer(page, layer);
    expect(await misfits(page), layer).toEqual({ width, small: [] });
  }
  await showList(page);
  expect(await misfits(page)).toEqual({ width, small: [] });
});

test('pictures of the layers', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlot(page);
  await openView(page);
  await shoot(page, 'layers-view', info.project.name);
  for (const layer of ['Moisture', 'Rotation', 'Soil', 'Harvest', 'Gaps']) {
    await showLayer(page, layer);
    await page.getByRole('button', { name: 'View options' }).click();
    // Or the next layer is looked for in what is closing.
    await expect(page.getByRole('dialog', { name: 'View', exact: true })).toBeHidden();
    await mapAtRest(page);
    await shoot(page, `layer-${layer.toLowerCase()}`, info.project.name);
  }
  await showList(page);
  await shoot(page, 'layer-list', info.project.name);
});
