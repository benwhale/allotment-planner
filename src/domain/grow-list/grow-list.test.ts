import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { monthAhead, nextPlan, planFrom, referenceFrost, usualMethod } from '../schedule';
import type { Crop, DateWindow, GrowItem, ISODate, Planting } from '../types';
import {
  backOnList,
  itemFor,
  nextSeason,
  outlookFor,
  plantedItems,
  seasonFor,
  shareOfBed,
  shareWords,
} from '.';

const frost = referenceFrost(2027);
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const growing = (id: string) => ({ crop: crop(id), variety: undefined });
const day = (date: ISODate) => ({ from: date, to: date });

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const item = (id: string, over: Partial<GrowItem> = {}): GrowItem => ({
  ...meta,
  id,
  plotId: 'plot',
  seasonYear: 2027,
  cropId: 'leek',
  ...over,
});

describe('the season that a crop is for', () => {
  const season = (id: string, from: ISODate) => {
    const method = usualMethod(growing(id), frost, from);
    return seasonFor(crop(id), { plan: nextPlan({ ...growing(id), method }, frost, from) });
  };

  it('is the summer in which it grows, whenever it is sown or picked', () => {
    expect(season('leek', '2027-03-10')).toBe(2027);
    expect(season('garlic', '2027-10-10')).toBe(2028);
    expect(season('garlic', '2027-01-10')).toBe(2027);
    // It is picked in spring, a year after it was sown.
    expect(season('purple-sprouting-broccoli', '2027-04-10')).toBe(2027);
    expect(season('spring-cabbage', '2027-08-01')).toBe(2028);
  });

  it('is the first one that it stands for what comes back every year', () => {
    expect(season('rhubarb', '2027-03-01')).toBe(2027);
    expect(season('strawberry', '2027-09-05')).toBe(2028);
    // Its first spears are cut two years later.
    expect(season('asparagus', '2026-12-24')).toBe(2027);
  });

  it('is that of the next chance for a crop that goes on the list without a date', () => {
    expect(nextSeason(growing('leek'), frost, '2026-12-24')).toBe(2027);
    expect(nextSeason(growing('garlic'), frost, '2026-12-24')).toBe(2027);
    // Bought plants can still go in in July, and in September it is time to think of next year.
    expect(nextSeason(growing('leek'), frost, '2027-07-20')).toBe(2027);
    expect(nextSeason(growing('leek'), frost, '2027-09-20')).toBe(2028);
    expect(nextSeason(growing('garlic'), frost, '2027-07-20')).toBe(2028);
  });
});

describe('when a crop on the list is started', () => {
  const outlook = (id: string, over: Partial<GrowItem>, today = '2026-12-24') =>
    outlookFor(growing(id), item('x', { cropId: id, ...over }), frost, today);

  it('is the best time, when the owner has not said', () => {
    const { method, plan, isPast, words, seasonYear } = outlook('leek', {});
    expect(isPast).toBe(false);
    expect(plan).toEqual(nextPlan({ ...growing('leek'), method }, frost, '2026-12-24'));
    expect(words).toBe('Sow in a seedbed from early Mar');
    expect(seasonYear).toBe(2027);
    expect(outlook('garlic', { seasonYear: 2028 }, '2027-10-20').words).toMatch(
      /^Plant now, until /,
    );
  });

  it('is the best time in the season it is wanted for, and not the next one', () => {
    // Garlic could go in at once, but this is for the year after.
    expect(outlook('garlic', { seasonYear: 2028 }, '2027-02-10').start.from).toMatch(
      /^2027-(09|10|11)/,
    );
    expect(outlook('leek', { seasonYear: 2028 }, '2027-03-10').start.from).toMatch(/^2028-/);
    expect(outlook('radish', { seasonYear: 2028 }, '2027-09-10').start.from).toMatch(/^2028-/);
    // What is open next spring is not open now.
    expect(outlook('radish', { seasonYear: 2028 }, '2027-04-10').words).toMatch(
      /^Sow outdoors from .* 2028$/,
    );
  });

  it('is for a later season when it is too late for the one it was wanted for', () => {
    expect(outlook('courgette', {}, '2027-09-10').seasonYear).toBe(2028);
    expect(outlook('courgette', {}, '2027-05-10').seasonYear).toBe(2027);
  });

  it('is in the month or on the day that they asked for, in the way that suits it', () => {
    const april = monthAhead(4, '2026-12-24');
    const indoors = outlook('sweetcorn', { start: april });
    expect(indoors).toMatchObject({ start: april, method: { id: 'indoor-sow' } });
    expect(indoors.plan.sowIndoors).toEqual(april);
    expect(indoors.words).toBe('Sow indoors in April');
    const later = outlook('sweetcorn', { start: day('2027-06-05') });
    expect(later.start).toEqual({ from: '2027-06-05', to: '2027-06-11' });
    expect(later.method.id).toBe('direct-sow');
    expect(later.words).toBe('Sow outdoors on Sat 5 Jun');
    // Garlic that goes in this autumn is for next year.
    expect(outlook('garlic', { start: monthAhead(10, '2026-12-24') }).seasonYear).toBe(2028);
  });

  it('is in the way that they chose, whatever the time', () => {
    const chosen = outlook('sweetcorn', { start: day('2027-06-05'), methodId: 'indoor-sow' });
    expect(chosen.method.id).toBe('indoor-sow');
    expect(outlook('leek', { methodId: 'direct-sow' }).method.id).toBe('direct-sow');
  });

  it('is the next good time once the one they asked for has gone by', () => {
    const march = monthAhead(3, '2026-12-24');
    const late = outlook('leek', { start: march }, '2027-04-02');
    expect(late.isPast).toBe(true);
    expect(late.start.from >= '2027-04-02').toBe(true);
    expect(late.words).not.toMatch(/March/);
    // The month is not over yet.
    expect(outlook('leek', { start: march }, '2027-03-31')).toMatchObject({
      isPast: false,
      start: day('2027-03-31'),
    });
  });
});

describe('how much of a bed', () => {
  it('goes by the amount, and by half as much for what is sown again and again', () => {
    const shares = (id: string) =>
      ([undefined, 'little', 'some', 'lots'] as const).map((amount) =>
        shareOfBed(crop(id), amount),
      );
    expect(shares('leek')).toEqual([0.5, 0.25, 0.5, 1]);
    expect(shares('radish')).toEqual([0.25, 0.125, 0.25, 0.5]);
    expect(shareWords(crop('leek'))).toBe('about half a bed');
    expect(shareWords(crop('leek'), 'lots')).toBe('about a whole bed');
    expect(shareWords(crop('radish'), 'little')).toBe('about an eighth of a bed');
  });
});

describe('a crop on the list and what is in the beds', () => {
  it('belong together while there is a planting that names it', () => {
    const leeks = [{ growItemId: 'leeks' }, { growItemId: 'leeks' }];
    expect([...plantedItems([...leeks, { growItemId: undefined }, {}])]).toEqual(['leeks']);
  });

  it('are matched by crop, season and variety', () => {
    const wanted = { cropId: 'leek', varietyId: 'musselburgh', seasonYear: 2027 };
    const any = item('any');
    const same = item('same', { varietyId: 'musselburgh' });
    const other = item('other', { varietyId: 'oarsman' });
    const next = item('next', { seasonYear: 2028 });
    const garlic = item('garlic', { cropId: 'garlic' });
    const found = (items: GrowItem[], plantings: { growItemId: string }[] = []) =>
      itemFor(wanted, items, plantings)?.id;
    expect(found([other, next, garlic])).toBeUndefined();
    expect(found([other, any, same])).toBe('same');
    expect(found([any, same], [{ growItemId: 'same' }])).toBe('any');
    // Which variety it is has not been decided yet.
    expect(itemFor({ cropId: 'leek', seasonYear: 2027 }, [other], [])?.id).toBe('other');
  });
});

describe('a crop that is taken out of its bed again', () => {
  const today = '2026-12-24';
  const back = (
    start: DateWindow,
    methodId: Planting['methodId'],
    before?: Pick<GrowItem, 'start' | 'methodId'>,
  ) => {
    const method = crop('leek').methods.find((m) => m.id === methodId);
    if (!method) throw new Error(methodId);
    const plan = planFrom({ ...growing('leek'), method }, start, frost);
    const planting: Pick<Planting, 'plan' | 'methodId' | 'varietyId' | 'varietyName'> = {
      plan,
      methodId,
      varietyId: 'musselburgh',
      varietyName: 'Musselburgh',
    };
    return backOnList(planting, growing('leek'), before, frost, today);
  };
  const usual = usualMethod(growing('leek'), frost, today);
  const best = outlookFor(growing('leek'), { seasonYear: 2027 }, frost, today).start;

  it('keeps its variety, and is started at the best time again', () => {
    expect(back(best, usual.id)).toMatchObject({
      seasonYear: 2027,
      varietyId: 'musselburgh',
      varietyName: 'Musselburgh',
      start: undefined,
      methodId: undefined,
    });
  });

  it('keeps the time that was asked for', () => {
    const start = monthAhead(4, today);
    expect(back(start, usual.id, { start, methodId: usual.id })).toMatchObject({
      start,
      methodId: usual.id,
    });
  });

  it('takes the dates along that it was given since', () => {
    // From a single day, which opens a week.
    expect(back({ from: '2027-05-01', to: '2027-05-07' }, usual.id)).toMatchObject({
      start: day('2027-05-01'),
      methodId: usual.id,
    });
    expect(back(monthAhead(5, today), usual.id)).toMatchObject({ start: monthAhead(5, today) });
  });
});
