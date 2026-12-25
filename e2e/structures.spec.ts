import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import type { Structure } from '../src/domain/types';
import { mapAtRest, misfits, openSection, sheet, sheetAtRest, showLayer } from './helpers';
import { shoot } from './pictures';
import { type MadeUpWeather, setPlace, summerWeather } from './weather';

test.use({ serviceWorkers: 'block' }); // for the made-up weather

type Thing = Pick<Structure, 'id' | 'name' | 'kind' | 'shape' | 'butt'>;

const shed: Thing = {
  id: 'shed',
  name: 'Shed',
  kind: 'shed',
  shape: { type: 'rect', x: 1255, y: 300, w: 180, h: 240 },
};
const greenhouse: Thing = {
  id: 'greenhouse',
  name: 'Greenhouse',
  kind: 'greenhouse',
  shape: { type: 'rect', x: 1245, y: 20, w: 60, h: 200 },
};
const size = { capacityL: 200, levelL: 100, levelAt: '2026-06-08' };
/** It stands beside the shed. */
const butt: Thing = {
  id: 'butt',
  name: 'Water butt',
  kind: 'waterbutt',
  shape: { type: 'circle', cx: 1290, cy: 580, r: 34 },
  butt: size,
};

/** Opens the plot with more things on it, which come out of a backup, as from another phone. */
async function plotWith(page: Page, things: Thing[], weather: MadeUpWeather = {}) {
  await summerWeather(page, weather);
  await setPlace(page);
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const backup = JSON.parse(await readFile(await (await saving).path(), 'utf8'));
  const plotId = backup.tables.plots[0].id;
  const row = { plotId, z: 9, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  backup.tables.structures.push(...things.map((thing) => ({ ...row, ...thing })));
  const buffer = Buffer.from(JSON.stringify(backup));
  const file = { name: 'backup.json', mimeType: 'application/json', buffer };
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: 'Replace with backup' }).click();
  await page.getByText('Backup restored').waitFor();
  await page.goto('./#/plot');
  await page.reload(); // without what was said on the way
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The sheet over the map that tells about one place. */
const tip = (page: Page, title: string) => page.getByRole('dialog', { name: title, exact: true });

/** Opens the tips from the key of the layer, in the place of the choices of View. */
async function openTips(page: Page, count: string, first: string) {
  await showLayer(page, 'Water butts');
  await button(page, count).click();
  await expect(tip(page, first)).toBeVisible();
  await sheetAtRest(page, tip(page, first));
}
const toast = (page: Page, words: string | RegExp) =>
  page.getByRole('region', { name: 'Notifications' }).getByText(words);
/** How full it is, at the top of its sheet. */
const level = (page: Page) =>
  sheet(page).getByText(/^(Empty|.* full|Full) (holds|about) .* litres$/);

async function open(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).press('Enter');
  await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
}

test('the map says where a butt would earn its keep, and the rain fills it', async ({ page }) => {
  await plotWith(page, [shed], { rain: { 1: 20 } });
  await openTips(page, '1 tip', 'Put a 200 litre butt by the shed');
  await expect(
    page.getByText(/Its roof sheds .* This place is about \d(\.5)? m from the beds on average\.$/),
  ).toBeVisible();

  await button(page, 'Put it here').click();
  await expect(toast(page, 'Water butt added')).toBeVisible();
  await expect(sheet(page).getByRole('heading', { name: 'Water butt', exact: true })).toBeVisible();
  await expect(level(page)).toHaveText('Empty holds 200 litres');
  await openSection(page, 'How full');
  await expect(
    sheet(page).getByText(/The 20 mm of rain expected tomorrow should bring about [67]\d litres/),
  ).toBeVisible();

  // Tomorrow evening.
  await page.clock.fastForward('34:00:00');
  await expect(level(page)).toHaveText(/^A quarter full about [67]\d of 200 litres$/);
});

test('watering from a butt empties it, and what the user sees in it counts for more', async ({
  page,
}) => {
  const filled = { ...butt, butt: { ...size, roofStructureId: 'shed' } };
  await plotWith(page, [shed, filled], { rain: { '-3': 10 } });
  await open(page, 'Water butt');
  await expect(level(page)).toHaveText('Three quarters full about 130 of 200 litres');

  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  await sheet(page).getByRole('button', { name: 'Watered', exact: true }).click();
  await button(page, 'Change amount').click();
  await sheet(page).getByRole('radio', { name: '4', exact: true }).click();
  await sheet(page).getByRole('radio', { name: 'Water butt' }).click();
  await expect(sheet(page).getByRole('status')).toHaveText('4 cans, 40 litres from the water butt');

  await open(page, 'Water butt');
  await expect(level(page)).toHaveText('Half full about 95 of 200 litres');
  await openSection(page, 'How full');
  await expect(sheet(page).getByText(/^Since Mon 8 Jun about 35 litres of rain/)).toContainText(
    'you have taken out about 40 litres.',
  );
  await sheet(page).getByRole('radio', { name: 'Full' }).click();
  await expect(level(page)).toHaveText('Full about 200 litres');
  await toast(page, 'Noted: full').waitFor();
  await button(page, 'Undo').click();
  await expect(level(page)).toHaveText('Half full about 95 of 200 litres');

  // It is seen to be full after all. Correcting what was taken out before that leaves it full.
  await sheet(page).getByRole('radio', { name: 'Full' }).click();
  await expect(level(page)).toHaveText('Full about 200 litres');
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  await sheet(page)
    .getByRole('button', { name: /^Watered today/ })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Watered today' });
  await dialog.getByRole('radio', { name: '2', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('2 cans, 20 litres from the water butt');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await open(page, 'Water butt');
  await expect(level(page)).toHaveText('Full about 200 litres');
});

test('Today takes the water from where the last watering came from', async ({ page }) => {
  await plotWith(page, [{ ...butt, butt: { ...size, levelL: 200 } }]);
  await page.goto('./#/today');
  const watered = (bed: string) => page.getByRole('checkbox', { name: `Watered: ${bed}` });
  await watered('Bed 8').click();
  await expect(toast(page, /^A good soak, about \d+ litres$/)).toBeVisible();
  await button(page, 'Change amount').click();
  const dialog = page.getByRole('dialog', { name: 'How much did Bed 8 get?' });
  await dialog.getByRole('radio', { name: 'Water butt' }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(toast(page, /^A good soak, about \d+ litres from the water butt$/)).toBeVisible();
  await watered('Bed 6').click();
  await expect(toast(page, 'Watered Bed 6')).toBeVisible();
  await expect(toast(page, /^A good soak, about \d+ litres from the water butt$/)).toBeVisible();
});

test('asks whether the roof beside a butt fills it, and forgets a tip that is not wanted', async ({
  page,
}) => {
  await plotWith(page, [shed, butt]);
  const question = 'Does the shed fill the water butt?';
  await openTips(page, '1 tip', question);
  await button(page, 'Yes, it does').click();
  await expect(toast(page, 'Noted: the shed fills it')).toBeVisible();
  await expect(tip(page, question)).toBeHidden();
  await expect(button(page, '1 tip')).toBeHidden();
  await button(page, 'Undo').click();
  await openTips(page, '1 tip', question);
  await button(page, 'No').click();
  await expect(tip(page, question)).toBeHidden();
  await expect(button(page, '1 tip')).toBeHidden();
  await page.reload();
  await showLayer(page, 'Water butts');
  await expect(page.getByText(/^About \d+ of 200 litres$/)).toBeVisible();
  await expect(button(page, '1 tip')).toBeHidden();
});

test('several places have letters, and a tap on one tells about it', async ({ page }) => {
  await plotWith(page, [shed, greenhouse]);
  const byShed = 'A. Put a 200 litre butt by the shed';
  const byGreenhouse = 'B. Put a 100 litre butt by the greenhouse';
  await openTips(page, '2 tips', byShed);
  await button(page, 'Next tip').click();
  await expect(tip(page, byGreenhouse)).toBeVisible();
  await page.goBack();
  await expect(tip(page, byGreenhouse)).toBeHidden();

  /** The map hears the tap, not what is drawn on it. */
  const tapLetter = async (letter: string) => {
    await mapAtRest(page);
    const plate = page.locator('.map-paper text').getByText(letter, { exact: true });
    await plate.click({ force: true });
  };
  await tapLetter('B');
  await expect(tip(page, byGreenhouse)).toBeVisible();
  await sheetAtRest(page, tip(page, byGreenhouse));
  await tapLetter('A');
  await expect(tip(page, byShed)).toBeVisible();
  // A bed takes the place of the tip, and the layer takes the tip with it.
  await page.getByRole('button', { name: /^Bed 1\b/ }).press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 1', exact: true })).toBeVisible();
  await expect(tip(page, byShed)).toBeHidden();
  await openTips(page, '2 tips', byShed);
  await button(page, 'Hide Water butts').click();
  await expect(tip(page, byShed)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
});

test('asks how big a butt is, and then counts what is in it', async ({ page }) => {
  const { butt: _, ...first } = butt;
  const second = { ...first, id: 'second', name: 'Blue butt', shape: { ...butt.shape, cx: 1100 } };
  await plotWith(page, [first, second]);
  await showLayer(page, 'Water butts');
  await expect(page.getByText('Tap a butt to set its size')).toBeVisible();
  await button(page, 'Close').click();
  await mapAtRest(page);
  await button(page, 'Water butt').click({ force: true }); // on the map, which hears the tap itself
  await expect(sheet(page).getByRole('heading', { name: 'Water butt', exact: true })).toBeVisible();
  await expect(sheet(page).getByText('How much it holds is not known yet.')).toBeVisible();
  await openSection(page, 'How full');
  await sheet(page).getByRole('radio', { name: '200', exact: true }).click();
  await expect(level(page)).toHaveText('Empty holds 200 litres');
  await sheet(page).getByRole('radio', { name: '½' }).click();
  await expect(level(page)).toHaveText('Half full about 100 of 200 litres');
  await button(page, 'Close').click();
  await expect(page.getByText('About 100 of 200 litres', { exact: true })).toBeVisible();
  await expect(page.getByText('Tap a dashed butt to set its size')).toBeVisible();
});

test('a cover keeps the rain off a bed', async ({ page }) => {
  await plotWith(page, [], { rain: { 1: 12 } });
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  await button(page, 'Show each day').click();
  const days = sheet(page).getByRole('list', { name: 'Day by day' }).getByRole('listitem');
  const tomorrow = days.filter({ hasText: 'Tue 16 Jun' });
  await expect(tomorrow).toContainText('12 mm of rain');
  await openSection(page, 'Bed settings');
  await sheet(page).getByRole('combobox', { name: 'Cover' }).selectOption('Polytunnel');
  await openSection(page, 'Water');
  await button(page, 'Show each day').click();
  await expect(tomorrow).toContainText('Under cover, so no rain');
});

test('fits a phone', async ({ page }) => {
  await plotWith(page, [shed, butt]);
  const { width } = page.viewportSize() ?? { width: 0 };
  await openTips(page, '1 tip', 'Does the shed fill the water butt?');
  expect(await misfits(page)).toEqual({ width, small: [] });
  for (const [thing, sections] of [
    ['Water butt', ['How full', 'Size and roof', 'Name and height']],
    ['Shed', ['Rain off the roof', 'Name and height']],
  ] as const) {
    await open(page, thing);
    for (const section of sections) {
      await openSection(page, section);
      expect(await misfits(page), section).toEqual({ width, small: [] });
    }
  }
});

test('pictures of the water butts', async ({ page }, info) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  const filled = { ...butt, butt: { ...size, roofStructureId: 'shed' } };
  const rain = { '-6': 8, '-3': 14, 2: 30 };
  await plotWith(page, [shed, filled, greenhouse], { rain });
  const picture = (name: string) => shoot(page, `butts-${name}`, info.project.name);

  await open(page, 'Greenhouse');
  await picture('place');
  await openSection(page, 'Rain off the roof');
  await picture('roof');
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  await sheet(page).getByRole('button', { name: 'Watered', exact: true }).click();
  await button(page, 'Change amount').click();
  await sheet(page).getByRole('radio', { name: 'Water butt' }).click();
  await picture('source');
  await open(page, 'Water butt');
  await openSection(page, 'How full');
  await picture('level');
  await openSection(page, 'Size and roof');
  await picture('size');
  await page.goto('./#/plot');
  await openTips(page, '1 tip', 'Put a 100 litre butt by the greenhouse');
  await picture('tip');
  await button(page, 'Close').click();
  await picture('layer');
});
