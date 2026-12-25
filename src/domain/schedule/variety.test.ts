import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import type { Crop, CropMethod, ISODate, Variety } from '../types';
import { bestWays, methodOf, suitedWays, suitOf, varietiesFor } from './crop';
import { lastStartDate, resolveMethod, seasonOf, startWindow } from './resolve';
import { nextStart, usualMethod } from './start';
import { frost } from './test-crops';
import { bestTimes, varietyHint } from './variety';
import { daysFor, methodFor, monthAhead, offSeason, offSeasonWords, usualMonths } from './wanted';
import { whichVariety } from './words';

const CHRISTMAS = '2026-12-24';

const cropOf = (id: string) => builtInCatalogue.crop(id) as Crop;
const growing = (cropId: string, varietyId?: string) => {
  const crop = cropOf(cropId);
  const variety = crop.varieties.find(({ id }) => id === varietyId);
  if (varietyId && !variety) throw new Error(`No ${varietyId}`);
  return { crop, variety };
};
const aquadulce = growing('broad-bean', 'aquadulce-claudia');
const witkiem = growing('broad-bean', 'witkiem-manita');
const sutton = growing('broad-bean', 'the-sutton');
const mersley = growing('garlic', 'mersley-wight');

const ids = (ways: readonly CropMethod[]) => ways.map(({ id }) => id);
const way = ({ crop }: { crop: Crop }, id: CropMethod['id']) => methodOf(crop, id);

describe('how a way of growing suits a variety', () => {
  it('is best, second best or not at all, and the same for all without ways of its own', () => {
    const suits = ({ crop, variety }: typeof aquadulce) =>
      crop.methods.map((method) => suitOf(variety, method));
    expect(ids(aquadulce.crop.methods)).toEqual(['direct-sow', 'indoor-sow', 'autumn-direct-sow']);
    expect(suits(aquadulce)).toEqual(['second-best', 'second-best', 'best']);
    expect(suits(witkiem)).toEqual(['best', 'best', 'unsuited']);
    expect(suits(sutton)).toEqual(['best', 'best', 'best']);
    expect(suits(growing('broad-bean'))).toEqual(['best', 'best', 'best']);
  });

  it('puts what it is meant for first', () => {
    expect(ids(bestWays(aquadulce))).toEqual(['autumn-direct-sow']);
    expect(ids(suitedWays(aquadulce))).toEqual(['autumn-direct-sow', 'direct-sow', 'indoor-sow']);
    expect(ids(suitedWays(witkiem))).toEqual(['direct-sow', 'indoor-sow']);
  });

  it('takes the next best when a crop has lost its best ways, and any before none', () => {
    const without = (lost: string) => ({
      ...aquadulce,
      crop: { ...aquadulce.crop, methods: aquadulce.crop.methods.filter(({ id }) => id !== lost) },
    });
    expect(ids(bestWays(without('autumn-direct-sow')))).toEqual(['direct-sow', 'indoor-sow']);
    const stranger = { ...aquadulce.variety, methods: [{ id: 'sets' }] } as Variety;
    expect(bestWays({ ...aquadulce, variety: stranger })).toEqual(aquadulce.crop.methods);
  });
});

describe('a variety with a season of its own', () => {
  it('is started in the season that it is meant for', () => {
    const next = (variety: typeof aquadulce, today: ISODate) =>
      usualMethod(variety, frost, today).id;
    expect(next(aquadulce, CHRISTMAS)).toBe('autumn-direct-sow');
    expect(next(aquadulce, '2027-03-05')).toBe('autumn-direct-sow');
    expect(next(witkiem, CHRISTMAS)).toBe('direct-sow');
    expect(next(witkiem, '2027-10-25')).toBe('direct-sow');
    expect(next(sutton, '2027-10-25')).toBe('autumn-direct-sow');
    expect(next(mersley, '2027-10-10')).toBe('sets');
    expect(nextStart(aquadulce, frost, CHRISTMAS).window.from).toMatch(/^2027-10/);
  });

  it('has a window and a last day of its own, for a season of any year', () => {
    const spring = { ...aquadulce, method: way(aquadulce, 'direct-sow') };
    const all = { crop: aquadulce.crop, variety: undefined, method: spring.method };
    const [its, any] = [startWindow(spring, frost, 2027), startWindow(all, frost, 2027)];
    expect(its.from).toBe(any.from);
    expect(its.to < any.to).toBe(true);
    expect(lastStartDate(spring, frost, 2027)).toBe(its.to);

    const autumn = { ...mersley, method: way(mersley, 'autumn-sets') };
    expect(startWindow(autumn, frost, 2027)).toEqual({ from: '2027-11-15', to: '2027-12-10' });
    expect(seasonOf(autumn, frost, '2027-11-20')).toBe(2027);
  });

  it('is planted out when plants from that window are old enough', () => {
    const fennel = growing('florence-fennel', 'sweet-florence');
    const choice = { ...fennel, method: way(fennel, 'indoor-sow') };
    const { sowIndoors, plantOut } = resolveMethod(choice, frost, 2027);
    expect(plantOut && sowIndoors && plantOut.from > sowIndoors.from).toBe(true);
  });
});

describe('a variety at a chosen time', () => {
  const at = (variety: typeof aquadulce, month: number) => {
    const start = monthAhead(month, '2027-01-01');
    const method = methodFor(variety, start, frost);
    return { id: method.id, off: offSeason(variety, start, frost)?.why ?? null };
  };

  it('is grown in a way that suits it, though it is not what it is for', () => {
    expect(at(aquadulce, 3)).toEqual({ id: 'direct-sow', off: null });
    expect(at(aquadulce, 11)).toEqual({ id: 'autumn-direct-sow', off: null });
  });

  it('can be grown in another way, with a caution that names those that suit it', () => {
    expect(at(witkiem, 11)).toEqual({ id: 'autumn-direct-sow', off: 'unsuited' });
    const words = (variety: typeof aquadulce, date: ISODate) => {
      const off = offSeason(variety, daysFor({ from: date, to: date }, date), frost);
      return off && offSeasonWords(off, variety.crop, date);
    };
    expect(words(witkiem, '2027-11-05')).toEqual({
      title: 'Not how Witkiem Manita is usually grown',
      detail:
        'Choose a variety that suits this, such as Aquadulce Claudia, The Sutton or De Monica.',
    });
    // Nearly all the others would do.
    expect(words(growing('onion', 'radar'), '2027-03-25')).toEqual({
      title: 'Not how Radar is usually grown',
      detail: 'Most other varieties suit this better.',
    });
  });

  it('is late once its own window has closed, while others still go in', () => {
    expect(at(aquadulce, 5)).toMatchObject({ off: 'late' });
    expect(at(sutton, 5)).toMatchObject({ off: null });
  });

  it('says so of a way that was chosen by hand', () => {
    const autumn = way(witkiem, 'autumn-direct-sow');
    const november = monthAhead(11, CHRISTMAS);
    expect(offSeason({ ...witkiem, method: autumn }, november, frost)?.why).toBe('unsuited');
    expect(offSeason({ ...sutton, method: autumn }, november, frost)).toBeNull();
  });
});

describe('the season of a variety in words', () => {
  const words = (cropId: string, varietyId?: string) =>
    bestTimes(growing(cropId, varietyId), frost, CHRISTMAS);

  it('is the best time, and any other that works', () => {
    expect(words('broad-bean', 'aquadulce-claudia')).toEqual([
      'Best sown in November.',
      'You can also sow it from February to March.',
    ]);
    expect(words('garlic', 'mersley-wight')).toEqual([
      'Best planted from February to March.',
      'You can also plant it from November to December.',
    ]);
    expect(words('pea', 'early-onward')).toEqual(['Best sown from February to June.']);
    expect(words('broad-bean', 'the-sutton')).toEqual([
      'Best sown from February to April and in November.',
    ]);
  });

  it('tells sets from seed', () => {
    expect(words('onion', 'sturon')).toEqual([
      'Best planted from March to April or sown from January to April.',
    ]);
  });

  it('is not worth a word when it is grown like the rest', () => {
    expect(words('leek', 'musselburgh')).toBeNull();
    expect(words('broad-bean')).toBeNull();
  });

  it('has the months of the best ways alone', () => {
    expect(usualMonths(aquadulce, frost, CHRISTMAS)).toEqual([11]);
  });
});

describe('the varieties for a way of growing', () => {
  const names = (cropId: string, id: CropMethod['id']) => {
    const crop = cropOf(cropId);
    return varietiesFor(crop, methodOf(crop, id)).map(({ name }) => name);
  };

  it('are named when it is for the few', () => {
    expect(names('broad-bean', 'autumn-direct-sow')).toEqual([
      'Aquadulce Claudia',
      'The Sutton',
      'De Monica',
    ]);
    expect(names('pea', 'autumn-direct-sow')).toEqual(['Meteor', 'Douce Provence']);
    expect(names('spring-onion', 'autumn-direct-sow')).toEqual(['White Lisbon Winter Hardy']);
  });

  it('are not when it suits most', () => {
    expect(names('broad-bean', 'direct-sow')).toEqual([]);
    expect(names('garlic', 'autumn-sets')).toEqual([]);
    expect(names('carrot', 'direct-sow')).toEqual([]);
  });

  it('are only those that are known to suit it', () => {
    const pea = cropOf('pea');
    const own = { ...pea, varieties: [...pea.varieties, { id: 'own', name: 'Grandad’s' }] };
    const autumn = methodOf(pea, 'autumn-direct-sow');
    expect(varietiesFor(own, autumn)).toEqual(varietiesFor(pea, autumn));
  });
});

describe('what is said beside the choice of a variety', () => {
  const hint = (choice: typeof aquadulce, id: CropMethod['id']) =>
    varietyHint({ ...choice, method: way(choice, id) }, frost, CHRISTMAS);

  it('is when the one that is chosen is best started, whatever the way of growing', () => {
    const words = 'Best sown in November. You can also sow it from February to March.';
    expect(hint(aquadulce, 'autumn-direct-sow')).toBe(words);
    expect(hint(aquadulce, 'direct-sow')).toBe(words);
  });

  it('is which ones to look for while none is chosen, if this way is for the few', () => {
    const which = 'Choose a variety that suits this, such as Meteor or Douce Provence.';
    expect(hint(growing('pea'), 'autumn-direct-sow')).toBe(which);
    expect(whichVariety(cropOf('pea'), methodOf(cropOf('pea'), 'autumn-direct-sow'))).toBe(which);
    expect(hint(growing('pea'), 'direct-sow')).toBeNull();
  });
});
