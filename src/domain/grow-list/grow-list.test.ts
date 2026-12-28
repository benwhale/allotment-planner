import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { addDays } from '../dates';
import { bedHistory } from '../rotation';
import { monthAhead, nextPlan, referenceFrost, seasonYearOf, usualMethod } from '../schedule';
import type { Crop, GrowItem, ISODate, Planting } from '../types';
import {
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
const march = { from: '2027-03-01', to: '2027-03-15' };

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
    const plan = nextPlan({ ...growing(id), method }, frost, from);
    return seasonFor(crop(id), { plan, seasonYear: 0 });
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

  it('is the one before the crop that it makes way for, for a green manure', () => {
    expect(season('grazing-rye', '2027-10-15')).toBe(2027);
    // It is still time to sow it, so it is not too late.
    const rye = outlookFor(growing('grazing-rye'), { seasonYear: 2027 }, frost, '2027-10-15');
    expect(rye).toMatchObject({ seasonYear: 2027 });
    expect(rye.words).toMatch(/^Sow outdoors now, until /);
  });

  it('agrees with what rotation counts, whatever is planted and whenever', () => {
    for (const { id } of builtInCatalogue.crops) {
      for (let month = 1; month <= 12; month++) {
        const today = `2027-${String(month).padStart(2, '0')}-10`;
        const { plan, method, seasonYear } = outlookFor(
          growing(id),
          { seasonYear: 2027 },
          frost,
          today,
        );
        const planting: Planting = {
          ...meta,
          id,
          plotId: 'plot',
          bedId: 'bed',
          cropId: id,
          methodId: method.id,
          seasonYear: seasonYearOf(plan) ?? 0,
          plan,
          actual: {},
          layout: 'rows',
          plantCount: 1,
          seed: 1,
        };
        const known = { crops: crop, today, frost, beds: [], harvests: [] };
        const history = bedHistory('bed', { plantings: [planting], ...known }, 2040);
        expect(history.at(-1)?.year, `${id} on ${today}`).toBe(seasonYear);
      }
    }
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

  it('is not now for what is only wanted next year, though it could be', () => {
    // Bought chives can go in all summer.
    const chives = outlook('chives', { seasonYear: 2028 }, '2027-04-20');
    expect(chives.start.from).toMatch(/^2027-09/);
    expect(chives.words).toBe('Plant from early Sep');
  });

  it('goes by what is left of a month for the way of growing', () => {
    const may = { start: monthAhead(5, '2027-05-28') };
    expect(outlook('sweetcorn', may, '2027-05-28').words).toBe('Sow outdoors in May');
    expect(outlook('sweetcorn', may, '2027-05-02').words).toBe('Sow indoors in May');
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

describe('a variety with a season of its own on the list', () => {
  const aquadulce = {
    crop: crop('broad-bean'),
    variety: crop('broad-bean').varieties.find(({ id }) => id === 'aquadulce-claudia'),
  };
  const outlook = (over: Partial<GrowItem>, today = '2026-12-24') =>
    outlookFor(aquadulce, item('x', { cropId: 'broad-bean', ...over }), frost, today);

  it('is for the season that its own time makes', () => {
    expect(aquadulce.variety).toBeDefined();
    expect(nextSeason(aquadulce, frost, '2026-12-24')).toBe(2028);
    expect(nextSeason(growing('broad-bean'), frost, '2026-12-24')).toBe(2027);
    const { method, start, words, seasonYear } = outlook({ seasonYear: 2028 });
    expect(method.id).toBe('autumn-direct-sow');
    expect(start.from).toMatch(/^2027-10/);
    expect(words).toBe('Sow outdoors from late Oct');
    expect(seasonYear).toBe(2028);
  });

  it('still makes an earlier season in its second best way', () => {
    // It is wanted for this summer, and last autumn has gone.
    const spring = outlook({ seasonYear: 2027 });
    expect(spring).toMatchObject({ seasonYear: 2027, method: { id: 'direct-sow' } });
    expect(spring.start.from).toMatch(/^2027-03/);
    expect(outlook({ seasonYear: 2027 }, '2027-02-14').words).toMatch(/^Sow indoors now, until /);
  });

  it('waits for autumn when its spring has gone too', () => {
    const late = outlook({ seasonYear: 2027 }, '2027-04-20');
    expect(late).toMatchObject({ seasonYear: 2028, method: { id: 'autumn-direct-sow' } });
  });

  it('is in the way that was chosen for it, whatever suits it', () => {
    const chosen = outlook({ seasonYear: 2028, methodId: 'direct-sow' });
    expect(chosen).toMatchObject({ seasonYear: 2028, method: { id: 'direct-sow' } });
    expect(chosen.start.from).toMatch(/^2028-03/);
  });
});

describe('how much of a bed', () => {
  const shares = (id: string, asked: Pick<GrowItem, 'succession'> = {}) =>
    ([undefined, 'little', 'some', 'lots'] as const).map((amount) =>
      shareOfBed(crop(id), { ...asked, amount }),
    );

  it('goes by the amount, and by half as much for what is sown little and often', () => {
    expect(shares('leek')).toEqual([0.5, 0.25, 0.5, 1]);
    expect(shares('beetroot')).toEqual([0.25, 0.125, 0.25, 0.5]);
    expect(shareOfBed(crop('leek'))).toBe(0.5);
  });

  it('is half a bed for each bean and pea, and a row of what is quick', () => {
    const some = (ids: string[]) => ids.map((id) => shareOfBed(crop(id)));
    const pods = ['broad-bean', 'runner-bean', 'dwarf-french-bean', 'climbing-french-bean'];
    expect(some([...pods, 'pea', 'mangetout'])).toEqual(Array(6).fill(0.5));
    expect(some(['radish', 'rocket', 'mizuna', 'spring-onion'])).toEqual(Array(4).fill(1 / 12));
  });

  it('is half as much again for each sowing of a crop that is sown again', () => {
    expect(shares('broad-bean', { succession: true })).toEqual([0.25, 0.125, 0.25, 0.5]);
    expect(shares('beetroot', { succession: true })).toEqual([0.125, 0.0625, 0.125, 0.25]);
  });

  it('is a few plants for a herb', () => {
    expect(shares('parsley')).toEqual([0.125, 0.0625, 0.125, 0.25]);
    expect(shares('coriander', { succession: true })[0]).toBe(0.03125);
  });

  it('has words for it', () => {
    expect(shareWords(crop('leek'))).toBe('about half a bed');
    expect(shareWords(crop('leek'), { amount: 'lots' })).toBe('about a whole bed');
    expect(shareWords(crop('beetroot'))).toBe('about a quarter of a bed');
    expect(shareWords(crop('beetroot'), { succession: true })).toBe('about an eighth of a bed');
    expect(shareWords(crop('radish'))).toBe('a corner of a bed');
    expect(shareWords(crop('parsley'), { amount: 'little' })).toBe('a corner of a bed');
  });
});

describe('a crop on the list and what is in the beds', () => {
  const now = (id: string, today = '2026-12-24') => ({ crop: crop(id), frost, today });

  it('belong together while there is a planting that names it', () => {
    const leeks = [{ growItemId: 'leeks' }, { growItemId: 'leeks' }];
    expect([...plantedItems([...leeks, { growItemId: undefined }, {}])]).toEqual(['leeks']);
  });

  it('are matched by crop, season and variety', () => {
    const wanted = { cropId: 'leek', varietyId: 'musselburgh', seasonYear: 2027, start: march };
    const any = item('any');
    const same = item('same', { varietyId: 'musselburgh' });
    const other = item('other', { varietyId: 'oarsman' });
    const next = item('next', { seasonYear: 2028 });
    const garlic = item('garlic', { cropId: 'garlic' });
    const found = (items: GrowItem[], plantings: { growItemId: string }[] = []) =>
      itemFor(wanted, items, plantings, now('leek'))?.id;
    expect(found([other, next, garlic])).toBeUndefined();
    expect(found([other, any, same])).toBe('same');
    expect(found([any, same], [{ growItemId: 'same' }])).toBe('any');
    // Which variety it is has not been decided yet.
    const undecided = { cropId: 'leek', seasonYear: 2027, start: march };
    expect(itemFor(undecided, [other], [], now('leek'))?.id).toBe('other');
    // One that the library does not know goes by its name.
    const own = item('own', { varietyName: 'From Dad' });
    expect(found([own])).toBeUndefined();
    expect(itemFor(undecided, [own], [], now('leek'))?.id).toBe('own');
    const again = { ...undecided, varietyName: 'From Dad' };
    expect(itemFor(again, [any, own], [], now('leek'))?.id).toBe('own');
  });

  it('are matched by the time of the year when it is wanted at two', () => {
    const spring = item('spring', { cropId: 'carrot', start: monthAhead(4, '2026-12-24') });
    const summer = item('summer', { cropId: 'carrot', start: monthAhead(7, '2026-12-24') });
    const found = (from: ISODate, items = [spring, summer], today = '2026-12-24') =>
      itemFor(
        { cropId: 'carrot', seasonYear: 2027, start: { from, to: addDays(from, 14) } },
        items,
        [],
        now('carrot', today),
      )?.id;
    expect(found('2027-07-05')).toBe('summer');
    expect(found('2027-04-05')).toBe('spring');
    // A little later than they said is still the same wish, and months later is not.
    expect(found('2027-05-10')).toBe('spring');
    expect(found('2027-07-05', [spring])).toBeUndefined();
    // Without a time it can be any.
    const whenever = item('whenever', { cropId: 'carrot' });
    expect(found('2027-07-05', [whenever, spring])).toBe('whenever');
    expect(found('2027-04-05', [whenever, spring])).toBe('spring');
    // At the best time it is the one that was wanted then, though May is not far off.
    const may = item('may', { cropId: 'carrot', start: monthAhead(5, '2026-12-24') });
    expect(found('2027-03-31', [may, whenever])).toBe('whenever');
    expect(found('2027-05-10', [may, whenever])).toBe('may');
    // Nobody got round to it in April, so by June it is wanted as soon as may be.
    expect(found('2027-06-10', [spring], '2027-06-10')).toBe('spring');
    expect(found('2027-06-10', [spring, summer], '2027-06-10')).toBe('summer');
  });
});
