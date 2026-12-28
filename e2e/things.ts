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

type Tables = Record<string, Record<string, unknown>[]>;

/** Opens the starter plot with other records, which come out of a backup, as from another phone. */
export async function plotFrom(
  page: Page,
  change: (tables: Tables) => void,
  weather: MadeUpWeather = {},
  now?: Date,
) {
  await summerWeather(page, weather, now);
  await setPlace(page);
  // What the weather says comes in above the button, and would move it away under the press.
  await page.getByText('Updated just now').waitFor();
  await page.getByText('30 years of local weather have not loaded yet').waitFor();
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const backup = JSON.parse(await readFile(await (await saving).path(), 'utf8'));
  change(backup.tables);
  const buffer = Buffer.from(JSON.stringify(backup));
  const file = { name: 'backup.json', mimeType: 'application/json', buffer };
  await page.getByLabel('Backup file').setInputFiles(file);
  await page.getByRole('button', { name: 'Replace with backup' }).click();
  await page.getByText('Backup restored').waitFor();
  await page.goto('./#/plot');
  await page.reload(); // without what was said on the way
}

/** Opens the plot with more things on it. */
export const plotWith = (page: Page, things: Thing[], weather: MadeUpWeather = {}) =>
  plotFrom(
    page,
    ({ plots, structures }) => {
      const row = { plotId: plots?.[0]?.id, z: 9, createdAt: 0, updatedAt: 0, deletedAt: null };
      structures?.push(...things.map((thing) => ({ ...row, rev: 1, ...thing })));
    },
    weather,
  );
