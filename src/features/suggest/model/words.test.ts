import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { datesFromText } from '@/domain/grow-list/dates-text';
import { dateWords, type FilledGap, gaps, storedDraft } from '@/domain/suggest';
import type { ISODate, Planting, TaskState } from '@/domain/types';
import { frost, list, planned, plot } from '@/test/drafting';
import { pathToPlant } from '../paths';
import { forToday, isPutOff } from './today';
import { draftWords, gapWords, isRepeated, suggestionWords } from './words';

const APRIL = '2027-04-12';

const inputOn = (today: ISODate, plantings: Planting[], cropIds: string[]) => ({
  crops: builtInCatalogue.crops,
  items: list(...cropIds),
  packets: [],
  records: plot({ plantings }),
  frost,
  today,
});
const find = (today: ISODate, plantings: Planting[] = [], ...cropIds: string[]) =>
  gaps(inputOn(today, plantings, cropIds));
const words = (gap: FilledGap | undefined, today: ISODate) =>
  gap && gapWords(gap, builtInCatalogue.crop, today);

describe('what is said about a gap', () => {
  it('is since when it is free, and until what', () => {
    expect(words(find(APRIL)[0], APRIL)).toBe('Free now, and nothing is planned after that.');
    const [gap] = find(APRIL, [planned('leek', 'Bed 1', '2027-04-15')]);
    expect(words(gap, APRIL)).toMatch(/^Free now, until the leeks in about (early|mid|late) J/);
  });

  it('is how much of the bed it is', () => {
    const region = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const [gap] = find(APRIL, [
      planned('leek', 'Bed 1', '2027-04-15', { region, actual: { plantOut: '2027-04-10' } }),
    ]).filter(({ share }) => share < 1);
    expect(words(gap, APRIL)).toMatch(/^About half of it is free now/);
  });
});

describe('what is said about a crop', () => {
  const [gap] = find(APRIL, [], 'beetroot');
  const listed = gap?.fillers.find(({ cropId }) => cropId === 'beetroot');

  it('is when it goes in, when there is something to pick, and why', () => {
    if (!listed) throw new Error('It should be there');
    expect(dateWords(listed, APRIL)).toMatch(/^Sow outdoors now, until .*, and lift from about /);
    const { goodWords } = suggestionWords(listed, {}, APRIL);
    expect(goodWords?.[0]).toBe('On your grow list.');
    expect(goodWords?.length).toBeLessThanOrEqual(2);
  });

  it('leads to the form of the bed, with the dates that were suggested', () => {
    if (!listed) throw new Error('It should be there');
    const [path, query] = pathToPlant(listed).split('?');
    expect(path).toBe('/plot/bed/Bed%201');
    const { dates, ...known } = Object.fromEntries(new URLSearchParams(query));
    expect(known).toEqual({
      do: 'plant',
      crop: 'beetroot',
      item: 'beetroot',
      method: 'direct-sow',
    });
    const { plan, pinned } = listed.dated;
    expect(datesFromText(dates ?? null)).toEqual({ plan, pinned });
    expect(datesFromText('{"plan":{"sowDirect":"soon"}}')).toBeUndefined();
    expect(datesFromText('?')).toBeUndefined();
  });

  it('does not say that a crop has grown there when it is still to come', () => {
    if (!listed) throw new Error('It should be there');
    const rotation = {
      kind: 'rotation',
      group: 'brassica',
      lastYear: 2027,
      minGapYears: 3,
    } as const;
    const cons = [
      { level: 'caution', title: 'Its family was here lately', reasons: [rotation] },
    ] as const;
    const { warnings } = suggestionWords({ ...listed, cons: [...cons] }, {}, APRIL);
    expect(warnings[0]?.id).toBe('rotation');
    expect(warnings[0]?.detail).toBe('Brassicas have a place here in 2027 as well.');
  });
});

describe('what is said about a draft', () => {
  const place = { seasonYear: 2027, bedId: 'Bed 1', from: 0, to: 12 };
  const items = list(['leek', { place }]);
  const input = { ...inputOn(APRIL, [], []), items };
  const drafted = storedDraft(input);

  it('is what it has for the bed, and that the ground is free until then', () => {
    const words = draftWords(drafted.get('Bed 1') ?? []);
    expect(words).toMatch(/^Your draft has a place here for leeks \(.+\)\.$/);
    expect(draftWords(drafted.get('Bed 2') ?? [])).toBeNull();
    const gap = gaps({ ...input, drafted }).find(({ bed }) => bed.id === 'Bed 1');
    if (!gap) throw new Error('It should be there');
    expect(gapWords(gap, builtInCatalogue.crop, APRIL)).toMatch(
      /^Free now, until the leeks in your draft in about /,
    );
  });

  it('is that it shares the list out, when a crop on that comes up twice', () => {
    expect(isRepeated(find(APRIL, [], 'beetroot'))).toBe(true);
    expect(isRepeated(find(APRIL))).toBe(false);
  });
});

describe('what comes up on Today', () => {
  it('is one crop for each of two beds at most, that can go in now', () => {
    const some = forToday(find(APRIL), APRIL);
    expect(some).toHaveLength(2);
    expect(new Set(some.map(({ bedId }) => bedId)).size).toBe(2);
    expect(new Set(some.map(({ cropId }) => cropId)).size).toBe(2);
  });

  it('is nothing in the middle of winter', () => {
    expect(forToday(find('2026-12-25'), '2026-12-25')).toEqual([]);
  });

  it('waits when it was put off', () => {
    const state = { taskKey: 'gaps', state: 'snoozed', until: '2027-04-26' } as TaskState;
    expect(isPutOff([state], APRIL)).toBe(true);
    expect(isPutOff([state], '2027-04-26')).toBe(false);
    expect(isPutOff([], APRIL)).toBe(false);
  });
});
