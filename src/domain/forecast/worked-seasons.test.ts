import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../dates';
import type { CropMethod, HarvestForecast, MilestoneKey } from '../types';
import { cropNamed, foresee, grown, picked, saw } from './test-season';

const width = ({ firstHarvest: { from, to } }: HarvestForecast) => daysBetween(from, to);

/** A crop, how and when it was started, its milestones with their days, and the first picking. */
const seasons: [string, CropMethod['id'], string, [MilestoneKey, string][], string][] = [
  ['broad-bean', 'autumn-direct-sow', '2026-11-05', [['first-flower', '2027-04-28']], '2027-06-10'],
  [
    'broad-bean',
    'direct-sow',
    '2027-03-15',
    [
      ['first-flower', '2027-05-26'],
      ['pods-filling', '2027-06-28'],
    ],
    '2027-07-06',
  ],
  ['pea', 'direct-sow', '2027-04-05', [['first-flower', '2027-06-08']], '2027-06-30'],
  ['dwarf-french-bean', 'direct-sow', '2027-05-25', [['first-flower', '2027-07-08']], '2027-07-26'],
  [
    'tomato',
    'indoor-sow',
    '2027-03-28',
    [
      ['first-flower', '2027-06-20'],
      ['colouring', '2027-08-16'],
    ],
    '2027-08-22',
  ],
  ['courgette', 'indoor-sow', '2027-05-01', [['first-flower', '2027-06-28']], '2027-07-06'],
  ['winter-squash', 'indoor-sow', '2027-05-01', [['fruit-set', '2027-07-20']], '2027-09-15'],
  [
    'sweetcorn',
    'indoor-sow',
    '2027-05-01',
    [
      ['tasselling', '2027-07-16'],
      ['silking', '2027-07-28'],
    ],
    '2027-08-26',
  ],
  ['onion', 'sets', '2027-03-25', [['tops-falling', '2027-08-01']], '2027-08-14'],
  ['garlic', 'autumn-sets', '2026-10-25', [['dying-back', '2027-06-24']], '2027-07-06'],
  ['potato-second-early', 'tubers', '2027-04-10', [['first-flower', '2027-06-20']], '2027-07-08'],
  ['calabrese', 'indoor-sow', '2027-04-10', [['heading', '2027-07-01']], '2027-07-24'],
  [
    'purple-sprouting-broccoli',
    'indoor-sow',
    '2027-05-01',
    [['heading', '2028-03-01']],
    '2028-03-20',
  ],
];

describe.each(seasons)('%s, %s', (cropId, methodId, start, milestones, first) => {
  const planting = grown(cropId, methodId, start);

  it('is known better after each milestone, and when it is picked', () => {
    let before = foresee(planting, addDays(start, 1));
    expect(before.firstHarvest.from <= before.likelyFirst).toBe(true);
    expect(before.likelyFirst <= before.firstHarvest.to).toBe(true);
    const observations = [];
    for (const [milestone, date] of milestones) {
      expect(cropNamed(cropId).milestones?.map(({ key }) => key)).toContain(milestone);
      observations.push(saw(cropId, date, { milestone }));
      const now = foresee(planting, date, { observations });
      expect(width(now)).toBeLessThan(width(before));
      expect(now.basis[0]).toMatchObject({ kind: 'counted-since', event: milestone, date });
      before = now;
    }
    // What was picked was in the window, or near enough: these are ordinary dates.
    expect(first >= addDays(before.firstHarvest.from, -4)).toBe(true);
    expect(first <= addDays(before.firstHarvest.to, 4)).toBe(true);
    const harvests = [picked(cropId, first)];
    const now = foresee(planting, first, { observations, harvests });
    expect(now.firstHarvest).toEqual({ from: first, to: first });
    expect(now.confidence).toBe('high');
  });

  it('does not go by its start any more once a milestone has been seen', () => {
    const [milestone, date] = milestones.at(-1) as [MilestoneKey, string];
    const observations = [saw(cropId, date, { milestone })];
    const on = (day: string) => foresee(grown(cropId, methodId, day), date, { observations });
    expect(on(addDays(start, 5)).likelyFirst).toBe(on(start).likelyFirst);
  });
});
