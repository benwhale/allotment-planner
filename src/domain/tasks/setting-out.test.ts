import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { aPlanting } from '../schedule/test-crops';
import type { Bed, Crop, Planting, StageKey } from '../types';
import { placePlantings } from './gather';
import { settingOut, settingOutLines, type TapeUnit } from './setting-out';
import { aBed, aRow, outlook, records } from './test-plot';

const crop = (id: string) => builtInCatalogue.crop(id) as Crop;

/** What the job says, line by line, in a bed of 3 by 1.2 m. */
function linesFor(
  cropId: string,
  stage: StageKey,
  over: Partial<Planting> = {},
  { bed = {}, north = 0, unit = 'cm' as TapeUnit, others = [] as Planting[] } = {},
) {
  const beds: Bed[] = [aBed('1', bed)];
  const plantings = [aRow(aPlanting(crop(cropId), { id: 'it', bedId: '1', ...over })), ...others];
  const at = outlook({ today: '2027-04-20', library: builtInCatalogue });
  const placed = placePlantings(records({ beds, plantings }), at);
  const how = settingOut({ plantingId: 'it', action: { stage } }, placed, beds, north);
  return how && settingOutLines(how, unit).map(({ about, words }) => `${about}: ${words}`);
}

const direct = { methodId: 'direct-sow' } as const;

describe('settingOut', () => {
  it('says how deep, where the rows go and how far apart in them', () => {
    expect(linesFor('beetroot', 'sowDirect', direct)).toEqual([
      'Depth: 2.5 cm',
      'Rows: 15, 45, 75 and 105 cm from the north side',
      'In the row: Sow thinly, then thin to one every 10 cm',
    ]);
  });

  it('measures from the side as it lies on the ground', () => {
    const rows = (over: Parameters<typeof linesFor>[3]) =>
      linesFor('beetroot', 'sowDirect', direct, over)?.[1];
    expect(rows({ north: 90 })).toContain('from the west side');
    const shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120, rotationDeg: 90 } as const;
    expect(rows({ bed: { shape } })).toContain('from the east side');
    const upright = { type: 'rect', x: 0, y: 0, w: 120, h: 300 } as const;
    expect(rows({ bed: { shape: upright } })).toBe(
      'Rows: 15, 45, 75 and 105 cm from the west side',
    );
  });

  it('says where the rows begin and end in part of a bed, and from an end when they run across', () => {
    const region = { type: 'rect', x: 150, y: 60, w: 150, h: 60 } as const;
    expect(linesFor('beetroot', 'sowDirect', { ...direct, region })?.slice(1, 3)).toEqual([
      'Rows: 75 and 105 cm from the north side',
      'Where: Between 155 and 295 cm from the west end',
    ]);
    const across = linesFor('beetroot', 'sowDirect', { ...direct, rowDirectionDeg: 90 });
    expect(across?.[1]).toBe(
      'Rows: 10 rows, about 30 cm apart, from 15 to 285 cm from the west end',
    );
  });

  it('has the depth alone for what does not go into its bed yet', () => {
    expect(linesFor('beetroot', 'sowIndoors', { methodId: 'indoor-sow' })).toEqual([
      'Depth: 2.5 cm',
    ]);
    const seedbed = linesFor('kale', 'sowDirect', direct);
    expect(seedbed).toHaveLength(1);
    expect(seedbed?.[0]).toMatch(/^Depth/);
  });

  it('gives no depth for plants, whose seed it was', () => {
    const lines = linesFor('beetroot', 'plantOut', { methodId: 'indoor-sow' });
    expect(lines).toEqual([
      'Rows: 15, 45, 75 and 105 cm from the north side',
      'In the row: One every 10 cm',
    ]);
  });

  it('gives the depth of what is planted without being sown', () => {
    expect(linesFor('potato-maincrop', 'plantOut', { methodId: 'tubers' })?.[0]).toBe(
      'Depth: 15 cm',
    );
  });

  it('sows a few seeds at each place where that is how it is thinned', () => {
    expect(linesFor('sweetcorn', 'sowDirect', { ...direct, layout: 'block' })?.at(-1)).toMatch(
      /^In the row: 2 or 3 seeds every \d+ cm, then keep the strongest/,
    );
  });

  it('has the place of a single plant, and none for what is scattered', () => {
    const region = { type: 'rect', x: 100, y: 0, w: 100, h: 100 } as const;
    const plants = { methodId: 'plants', layout: 'single', region } as const;
    expect(linesFor('courgette', 'plantOut', plants)).toEqual([
      'Where: 50 cm from the north side and 150 cm from the west end',
    ]);
    expect(linesFor('beetroot', 'sowDirect', { ...direct, layout: 'broadcast' })?.[1]).toBe(
      'Where: Scattered over the ground and raked in',
    );
  });

  it('counts the rows in a bed without a straight side', () => {
    const shape = { type: 'circle', cx: 100, cy: 100, r: 100 } as const;
    const lines = linesFor('beetroot', 'sowDirect', direct, { bed: { shape } });
    expect(lines?.[1]).toMatch(/^Rows: \d rows, 30 cm apart$/);
    expect(lines).toHaveLength(3);
  });

  it('does not call the edge of a round bed its middle', () => {
    const shape = { type: 'circle', cx: 100, cy: 100, r: 100 } as const;
    const plant = (region?: Planting['region']) =>
      linesFor(
        'courgette',
        'plantOut',
        { methodId: 'plants', layout: 'single', region },
        { bed: { shape } },
      );
    expect(plant()).toEqual(['Where: In the middle']);
    expect(plant({ type: 'rect', x: 0, y: 60, w: 80, h: 80 })).toEqual([
      'Where: One, where the map shows it',
    ]);
  });

  it('measures the place of a single plant whichever way its row would run', () => {
    const region = { type: 'rect', x: 0, y: 0, w: 90, h: 90 } as const;
    const plant = { methodId: 'plants', region, rowDirectionDeg: 45 } as const;
    expect(linesFor('courgette', 'plantOut', plant)).toEqual([
      'Where: 45 cm from the north side and 45 cm from the west end',
    ]);
  });

  it('thins as far as the job to thin says, unless the space is the owner’s own', () => {
    const last = (id: string, over: Partial<Planting> = {}) =>
      linesFor(id, 'sowDirect', { ...direct, ...over })?.at(-1);
    expect(last('shallot')).toBe('In the row: Sow thinly, then thin to one every 10 cm');
    expect(last('shallot', { spacing: { inRowCm: 14, betweenRowCm: 30 } })).toContain('14 cm');
    expect(last('sweet-pea')).toBe('In the row: One every 20 cm');
    expect(last('spring-onion')).toBe('In the row: Sow thinly, about one every 2.5 cm');
  });

  it('gives no gap for clumps, which is that of single plants', () => {
    expect(linesFor('spring-onion', 'plantOut', { methodId: 'indoor-sow' })?.at(-1)).toBe(
      'In the row: Plant each clump whole, without splitting it',
    );
  });

  it('does not rake in what goes deep', () => {
    const beans = { methodId: 'autumn-direct-sow', layout: 'broadcast' } as const;
    expect(linesFor('winter-field-bean', 'sowDirect', beans)).toEqual([
      'Depth: 5 cm',
      'Where: Scattered over the ground and covered',
    ]);
  });

  it('says so where part of a bed has no straight end to measure from', () => {
    const points: [number, number][] = [
      [50, 0],
      [300, 0],
      [300, 120],
      [0, 120],
    ];
    const region = { type: 'rect', x: 150, y: 60, w: 150, h: 60 } as const;
    const bed = { shape: { type: 'polygon', points } as const };
    expect(linesFor('beetroot', 'sowDirect', { ...direct, region }, { bed })?.[2]).toBe(
      'Where: In part of the bed, where the map shows them',
    );
  });

  it('is in inches for whoever measures in feet', () => {
    expect(linesFor('beetroot', 'sowDirect', direct, { unit: 'in' })).toEqual([
      'Depth: 1 in',
      'Rows: 6, 18, 30 and 41 in from the north side',
      'In the row: Sow thinly, then thin to one every 4 in',
    ]);
  });

  it('has nothing to say about other jobs', () => {
    expect(linesFor('beetroot', 'firstHarvest', direct)).toBeUndefined();
  });
});
