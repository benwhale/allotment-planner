import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import { generalJobs } from '../../data/tables/general-jobs';
import { conditionTasks } from '../condition';
import { describeReasons } from '../reasons';
import type { Amendment, Bed, Planting } from '../types';
import { aBed } from './test-plot';

/**
 * The plot is not dug (docs/01-product-scope.md §2), so no job may ask for it. Moving compost from
 * one bay to the next is not digging.
 */
const DIGS = /\b(dig|digs|digging|dug|fork|forks|forking|rotavat\w*|plough\w*|till|tilling)\b/i;

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

describe('no job asks for digging', () => {
  it('among the general jobs', () => {
    for (const { id, title, why, how } of generalJobs) {
      for (const text of [title, why, ...how])
        expect(text.replace(/no-dig/gi, ''), id).not.toMatch(DIGS);
    }
  });

  it('among the jobs of a crop, apart from lifting what is in the ground', () => {
    const jobs = builtInCrops.flatMap(({ id, care, perennial }) =>
      [...care, ...(perennial?.yearlyCare ?? [])].map(({ name, note = '' }) => ({
        id,
        text: `${name}. ${note}`,
      })),
    );
    const digging = jobs.filter(({ text }) => DIGS.test(text));
    expect(digging.map(({ id, text }) => [id, text.match(/[^.]*\bdig[^.]*/i)?.[0].trim()])).toEqual(
      [
        ['asparagus', 'The roots are shallow, so do not hoe or dig'],
        ['jerusalem-artichoke', 'Dig out every tuber'],
      ],
    );
  });

  it('among the jobs for the soil of a bed, at any time of the year', () => {
    const beds: Bed[] = [aBed('1'), aBed('2'), aBed('3', { soil: 'clay' })];
    const sown = { ...meta, id: 'rye', bedId: '1', date: '2027-09-15' };
    const amendments: Amendment[] = [
      { ...sown, kind: 'green-manure-sown', material: 'Grazing rye' },
      { ...meta, id: 'ph', bedId: '3', date: '2026-10-01', kind: 'ph-test', ph: 5.4 },
    ];
    const potatoes = { from: '2028-04-10', to: '2028-04-30' };
    const planting = (id: string, cropId: string, bedId: string): Planting => ({
      ...meta,
      id,
      plotId: 'plot',
      bedId,
      cropId,
      methodId: 'tubers',
      layout: 'rows',
      seasonYear: 2028,
      plan: { plantOut: potatoes },
      actual: {},
      seed: 1,
    });
    const plantings = [
      planting('a', 'potato-maincrop', '1'),
      planting('b', 'potato-maincrop', '2'),
      planting('c', 'winter-cabbage', '3'),
    ];
    const crops = (id: string) => builtInCrops.find((crop) => crop.id === id);
    const seen = new Set<string>();
    for (let month = 1; month <= 12; month++) {
      const today = `${month < 9 ? 2028 : 2027}-${String(month).padStart(2, '0')}-20`;
      for (const { title, reasons } of conditionTasks(
        { beds, plantings, amendments, crops },
        today,
      )) {
        seen.add(title);
        expect(`${title}. ${describeReasons(reasons)}`).not.toMatch(DIGS);
      }
    }
    // It has seen the ones that did ask for it.
    expect([...seen]).toContain('Cut down the green manure in Bed 1');
    expect([...seen].some((title) => /^Add (manure|compost) to Bed/.test(title))).toBe(true);
  });
});
