/** Things that the starter plot does not have, for the tests of what they do to it. */
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { Structure } from '../src/domain/types';
import { type MadeUpWeather, setPlace, summerWeather } from './weather';

export type Thing = Pick<Structure, 'id' | 'name' | 'kind' | 'shape' | 'butt'>;

/** It stands on the grass between the beds and the hedge in the east. */
export const shed: Thing = {
  id: 'shed',
  name: 'Shed',
  kind: 'shed',
  shape: { type: 'rect', x: 1255, y: 300, w: 180, h: 240 },
};

/** Opens the plot with more things on it, which come out of a backup, as from another phone. */
export async function plotWith(page: Page, things: Thing[], weather: MadeUpWeather = {}) {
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
