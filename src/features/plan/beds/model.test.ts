import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import type { Gap, Placement } from '@/domain/suggest';
import type { Bed, Crop } from '@/domain/types';
import type { TimelineRow } from '../timeline/model';
import { type BedBar, bedYears, freeWords, lanesOf } from './model';
import { spokenYear } from './words';

const TODAY = '2026-12-29';
const crop = (id: string): Crop => {
  const found = builtInCatalogue.crop(id);
  if (!found) throw new Error(id);
  return found;
};
const bed = (n: number) => ({ id: `bed-${n}`, name: `Bed ${n}` }) as Bed;

const row = (
  cropId: string,
  from: string,
  to: string,
  { isPlanned = true, id = `${cropId} ${from}`, picked = '' } = {},
): TimelineRow => ({
  kind: 'planting',
  id,
  crop: crop(cropId),
  title: crop(cropId).name,
  words: '',
  spans: [
    { look: 'ground', from, to, isPlanned },
    ...(picked ? [{ look: 'harvest' as const, from: picked, to, isPlanned }] : []),
  ],
});
const placed = (cropId: string, from: string, until: string, cons: unknown[] = []) =>
  ({
    item: { id: `item-${cropId}` },
    crop: crop(cropId),
    variety: undefined,
    bed: bed(1),
    from,
    until,
    harvest: { from: '2027-10-01', to: until },
    cons,
  }) as unknown as Placement;
const gap = (n: number, share: number, from: string, until: string | null) =>
  ({ bed: bed(n), share, from, until }) as Gap;

const years = (
  rows: TimelineRow[],
  { placements = [], gaps = [] }: { placements?: Placement[]; gaps?: Gap[] } = {},
) =>
  bedYears({
    timeline: { groups: rows.length > 0 ? [{ bed: bed(1), rows }] : [] },
    beds: [bed(1), bed(2)],
    placements,
    gaps,
    today: TODAY,
  });
const drawn = (lanes: readonly (readonly BedBar[])[] = []) =>
  lanes.map((lane) => lane.map(({ name, from, to }) => [name, from, to].join(' ')));

describe('a bed on the calendar', () => {
  it('has one lane for crops that follow each other, also when their dates touch', () => {
    const [first] = years([
      row('leek', '2026-06-01', '2027-03-10', { isPlanned: false }),
      row('courgette', '2027-03-01', '2027-10-01'),
    ]);
    expect(drawn(first?.lanes)).toEqual([
      ['Leeks 2026-06-01 2027-03-01', 'Courgettes 2027-03-01 2027-10-01'],
    ]);
    expect(first?.lanes[0]?.map(({ isGrowing }) => isGrowing)).toEqual([true, false]);
  });

  it('has a lane for each crop that shares it', () => {
    const [first] = years([
      row('leek', '2027-05-01', '2027-12-10'),
      row('beetroot', '2027-04-01', '2027-08-01'),
    ]);
    expect(first?.lanes).toHaveLength(2);
  });

  it('draws sowings of one crop that overlap as one bar with each harvest', () => {
    const [first] = years([
      row('radish', '2027-04-01', '2027-05-20', { picked: '2027-05-01' }),
      row('radish', '2027-04-20', '2027-06-10', { picked: '2027-05-25' }),
    ]);
    expect(drawn(first?.lanes)).toEqual([['Radishes 2027-04-01 2027-06-10']]);
    expect(first?.lanes[0]?.[0]?.picks).toHaveLength(2);
  });

  it('shows what is only drafted, what speaks against it, and the ground that stays free', () => {
    const caution = { level: 'caution', title: 'Too soon', reasons: [] };
    const [first, second] = years([], {
      placements: [placed('leek', '2027-06-01', '2027-12-01', [caution])],
      gaps: [gap(1, 1, TODAY, '2027-06-01'), gap(2, 0.5, TODAY, null)],
    });
    expect(first?.lanes[0]).toMatchObject([
      { name: 'Free' },
      { name: 'Leeks', isDraft: true, hasCaution: true },
    ]);
    expect(second?.lanes).toMatchObject([[{ name: '½ free', to: null }]]);
  });

  it('is free once the crop is out of it', () => {
    const [first] = years([row('parsnip', '2026-04-01', '2027-04-05', { isPlanned: false })], {
      gaps: [gap(1, 1, '2027-03-10', null)],
    });
    expect(drawn(first?.lanes)).toEqual([['Parsnips 2026-04-01 2027-04-05', 'Free 2027-04-05 ']]);
  });

  it('stays free beside a short crop that comes later', () => {
    const [first] = years([row('radish', '2027-04-20', '2027-05-25')], {
      gaps: [gap(1, 0.5, '2027-04-15', '2027-10-01')],
    });
    expect(drawn(first?.lanes)).toEqual([
      ['Radishes 2027-04-20 2027-05-25'],
      ['½ free 2027-04-15 2027-10-01'],
    ]);
  });

  it('says that it is free while its crop is still in pots', () => {
    const inPots: TimelineRow = {
      ...row('onion', '2028-03-01', '2028-08-01'),
      spans: [{ look: 'raised', from: '2027-10-01', to: '2028-03-01', isPlanned: true }],
    };
    const [first] = years([inPots], { gaps: [gap(1, 1, TODAY, null)] });
    expect(drawn(first?.lanes)).toEqual([[`Free ${TODAY} `], ['Onions in pots  ']]);
    expect(first && spokenYear(first, 2027)).toMatch(/^Free, .*\. Onions in pots\.$/);
  });

  it('is there when nothing is in it, and names a crop without a bar', () => {
    expect(years([]).map(({ name, lanes }) => [name, lanes.length])).toEqual([
      ['Bed 1', 0],
      ['Bed 2', 0],
    ]);
    const undated = { ...row('kale', '2025-05-01', '2025-12-01'), spans: [] };
    expect(years([undated])[0]?.lanes).toMatchObject([[{ name: 'Kale' }]]);
    const [alone] = years([undated]);
    expect(alone && spokenYear(alone, 2025)).toBe('Kale.');
    const leeks = row('leek', '2025-05-01', '2025-12-01');
    const [both] = years([leeks, undated]);
    expect(both && spokenYear(both, 2025)).toBe('Leek, early May to early Dec. Also kale.');
    expect(drawn(years([leeks, undated])[0]?.lanes)).toEqual([
      ['Leeks 2025-05-01 2025-12-01'],
      ['Also kale  '],
    ]);
  });

  it('has the harvest that is forecast, and not the one that was planned', () => {
    const real = row('leek', '2026-06-01', '2027-03-10', {
      isPlanned: false,
      picked: '2027-01-10',
    });
    real.spans.push({ look: 'harvest', from: '2026-11-01', to: '2027-02-01', isPlanned: true });
    expect(years([real])[0]?.lanes[0]?.[0]?.picks).toEqual([
      { from: '2027-01-10', to: '2027-03-10' },
    ]);
  });

  it('says the same to a screen reader', () => {
    const [first] = years([row('leek', '2026-06-01', '2027-03-10', { isPlanned: false })], {
      placements: [placed('courgette', '2027-06-01', '2027-10-10')],
    });
    expect(first && spokenYear(first, 2027)).toBe(
      'Leek, early Jan to early Mar. Courgette, only in the draft, early Jun to early Oct, ready early Oct.',
    );
    expect(spokenYear({ lanes: [] }, 2027)).toBe('Nothing.');
  });
});

it('something that stays for good takes a lane to itself', () => {
  const [first] = years([row('leek', '2027-05-01', '2027-06-10')]);
  const [bar] = first?.lanes[0] ?? [];
  if (!bar) throw new Error('There is one');
  expect(lanesOf([{ ...bar, from: null, to: null }, bar])).toHaveLength(2);
});

it('says how much is free in a word', () => {
  expect([1, 0.75, 0.66, 0.5, 0.33, 0.25].map(freeWords)).toEqual([
    'Free',
    '¾ free',
    '⅔ free',
    '½ free',
    '⅓ free',
    '¼ free',
  ]);
});
