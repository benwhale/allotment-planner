import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { frost } from '../schedule/test-crops';
import { fitOf, type Standing } from '../sharing';
import { aBed, idsOf, inBed, later, libraryCrop, startedFrom, today } from '../sharing/test-bed';
import type { Bed, Planting, Rect } from '../types';
import { followersOf, guestsThere, settle } from './company';
import { neighbourFrom } from './room';
import { aloneIn, sharedIn, type Wanted } from './wanted';

const wanted = (cropId: string, over: Partial<Wanted> = {}): Wanted => ({
  crop: libraryCrop(cropId),
  variety: undefined,
  seasonYear: 2027,
  ...over,
});
const bed = aBed as unknown as Bed;

/** With whom a crop shares the bed that these are in, and how it stands there. */
function sharersOf(crop: Wanted, all: readonly Standing[], day = today) {
  const here = all.filter(({ planting }) => planting.bedId === bed.id);
  const neighbours = here.flatMap((one) => neighbourFrom(one, day));
  const place = { bed, neighbours, frost, today: day };
  return sharedIn(crop, aloneIn(crop, place), { place, bedId: bed.id, all });
}
const withWhom = (...asked: Parameters<typeof sharersOf>) => {
  const { among, around } = sharersOf(...asked) ?? {};
  return { among: idsOf(among), around: idsOf(around) };
};

const half: Rect = { ...aBed.shape, w: 150 };
const corn = inBed('sweetcorn');
const squash = inBed('winter-squash');
const beans = inBed(
  'climbing-french-bean',
  startedFrom('climbing-french-bean', 'direct-sow', { from: '2027-06-20', to: '2027-06-25' }),
);
/** Among the sweetcorn. */
const guest = (one: Standing, over: Partial<Planting> = {}) =>
  later(one, today, { hostId: corn.planting.id, ...over });

describe('a crop that is new to a bed', () => {
  it('goes in among one that it does well with, when there is no other ground for it', () => {
    expect(withWhom(wanted('climbing-french-bean'), [corn])).toEqual({ among: ['sweetcorn'] });
    const there = sharersOf(wanted('climbing-french-bean'), [corn])?.there.planting;
    expect(there).toMatchObject({ hostId: 'sweetcorn', methodId: 'direct-sow', seasonYear: 2027 });
    // All that grows there already counts, and there is no room for a second crop that sprawls.
    const two = [corn, guest(squash)];
    expect(withWhom(wanted('climbing-french-bean'), two)).toEqual({
      among: ['sweetcorn', 'winter-squash'],
    });
    expect(sharersOf(wanted('pumpkin'), two)).toBeUndefined();
  });

  it('takes in those that do well among it', () => {
    expect(withWhom(wanted('sweetcorn'), [squash])).toEqual({ around: ['winter-squash'] });
    expect(withWhom(wanted('sweetcorn'), [squash, beans])).toEqual({
      around: ['winter-squash', 'climbing-french-bean'],
    });
    const there = sharersOf(wanted('sweetcorn'), [squash])?.there;
    expect(there?.planting).toMatchObject({ cropId: 'sweetcorn', bedId: 'bed', region: undefined });
    expect(there?.planting.hostId).toBeUndefined();
  });

  it('has ground of its own wherever there is any', () => {
    const inHalf = later(corn, today, { region: half });
    expect(sharersOf(wanted('climbing-french-bean'), [])).toBeUndefined();
    expect(sharersOf(wanted('climbing-french-bean'), [inHalf])).toBeUndefined();
    expect(
      sharersOf(wanted('sweetcorn'), [later(squash, today, { region: half })]),
    ).toBeUndefined();
  });

  it('is on its own among crops that it is not known to do well with', () => {
    expect(sharersOf(wanted('leek'), [corn])).toBeUndefined();
    expect(sharersOf(wanted('runner-bean'), [corn])).toBeUndefined();
    // Sweetcorn does well with the squash, but not with the leeks, and they take half of the bed.
    const leeks = inBed('leek', { region: half });
    const rest = later(squash, today, { region: { ...half, x: 150 } });
    expect(sharersOf(wanted('sweetcorn'), [leeks, rest])).toBeDefined();
    expect(sharersOf(wanted('sweetcorn'), [inBed('leek'), squash])).toBeUndefined();
  });

  it('is on its own when something speaks against it at that time', () => {
    const onDay = (day: string) =>
      wanted('climbing-french-bean', {
        methodId: 'direct-sow',
        start: { from: day, to: day },
      });
    expect(withWhom(onDay('2027-06-25'), [corn]).among).toEqual(['sweetcorn']);
    // Beans that are up before the sweetcorn is as tall as a foot pull it over.
    expect(sharersOf(onDay('2027-05-25'), [corn])).toBeUndefined();
    // And a year later the sweetcorn has gone.
    expect(sharersOf(wanted('climbing-french-bean', { seasonYear: 2028 }), [corn])).toBeUndefined();
  });

  it('has a time and a place for each of its repeat sowings', () => {
    const again = { everyDays: 14, times: 3 };
    const lettuces = wanted('lettuce-loose-leaf');
    expect(withWhom(lettuces, [corn])).toEqual({ among: ['sweetcorn'] });
    expect(sharersOf({ ...lettuces, repeat: again }, [corn])).toBeUndefined();
  });
});

describe('a plan in a bed', () => {
  const moved = ({ planting }: Standing) => {
    const { id, cropId, methodId, plan } = planting;
    return wanted(cropId, { own: [id], methodId, kept: [{ plan, pinned: [] }] });
  };

  it('stays as it is there, and shares its ground where it goes', () => {
    const own = later(beans, today, { id: 'own' });
    expect(sharersOf(moved(own), [corn, own])).toBeUndefined();
    const elsewhere = later(own, today, { bedId: 'other' });
    expect(withWhom(moved(elsewhere), [corn, elsewhere])).toEqual({ among: ['sweetcorn'] });
  });

  it('keeps its dates there, unless the others cannot take it that early', () => {
    const planned = (from: string, to: string) =>
      later(beans, today, {
        ...startedFrom('climbing-french-bean', 'direct-sow', { from, to }),
        id: 'own',
        bedId: 'other',
      });
    const [inTime, early] = [
      planned('2027-06-20', '2027-06-25'),
      planned('2027-05-15', '2027-05-25'),
    ].map((own) => ({ own, found: sharersOf(moved(own), [corn, own]) }));
    expect(inTime?.found?.anew).toBeUndefined();
    expect(inTime?.found?.there.planting.plan).toEqual(inTime?.own.planting.plan);
    expect(early?.found?.anew?.id).toBe('direct-sow');
    const sown = early?.found?.there.planting.plan.sowDirect?.from as string;
    expect(sown > addDays(corn.ground?.from as string, 7)).toBe(true);
    // Those that are to grow among it wait for a main crop too, and it keeps its dates.
    const main = later(corn, today, { bedId: 'other' });
    const found = sharersOf(moved(main), [main, inBed('winter-squash')]);
    expect(idsOf(found?.around)).toEqual(['winter-squash']);
    expect(found?.there.planting.plan).toEqual(main.planting.plan);
  });

  it('does not go in among anything itself while others are to grow among it', () => {
    const own = later(beans, today, { id: 'own', bedId: 'other' });
    const lettuces = inBed('lettuce-loose-leaf', { bedId: 'other', hostId: 'own' });
    expect(sharersOf(moved(own), [corn, own, lettuces])).toBeUndefined();
  });
});

describe('what a new main crop finds in a bed', () => {
  const sweetcorn = {
    growing: { crop: libraryCrop('sweetcorn'), variety: undefined },
    usual: corn.ground as NonNullable<Standing['ground']>,
  };
  const found = (...here: Standing[]) => idsOf(guestsThere(sweetcorn, here));

  it('is all that does well among it and is there at the same time', () => {
    expect(found(squash, beans, inBed('leek'))).toEqual(['winter-squash', 'climbing-french-bean']);
    const nextYear = startedFrom('winter-squash', 'direct-sow', {
      from: '2028-05-25',
      to: '2028-05-30',
    });
    expect(found(inBed('winter-squash', nextYear))).toEqual([]);
  });

  it('is nothing that has gone, or that never came', () => {
    expect(found(later(squash, today, { failed: true }))).toEqual([]);
    expect(found(later(squash, '2027-08-20'))).toEqual([]);
  });

  it('is only what does not belong to another crop', () => {
    const calabrese = inBed('calabrese');
    const lettuces = inBed('lettuce-loose-leaf', { hostId: 'calabrese' });
    expect(found(lettuces)).toEqual(['lettuce-loose-leaf']);
    expect(found(calabrese, lettuces)).toEqual([]);
    // Once that has failed, they are free again.
    expect(found(later(calabrese, today, { failed: true }), lettuces)).toEqual([
      'lettuce-loose-leaf',
    ]);
  });
});

describe('what goes along with a main crop', () => {
  it('is what is to grow among it and is not in the ground yet', () => {
    const inPots = guest(squash, { actual: { sowIndoors: '2027-01-02' } });
    const inGround = guest(beans, { id: 'in', actual: { sowDirect: '2027-01-02' } });
    const lost = guest(beans, { id: 'lost', failed: true });
    const missed = later(guest(beans, { id: 'missed' }), '2027-08-20');
    const elsewhere = guest(beans, { id: 'away', bedId: 'other' });
    const all = [corn, guest(beans), inPots, inGround, lost, missed, elsewhere, inBed('leek')];
    expect(idsOf(followersOf([corn], all))).toEqual([
      'climbing-french-bean',
      'winter-squash',
      'missed',
    ]);
  });
});

describe('what is in a bed already when a main crop comes', () => {
  const into = (main: Standing, ...guests: Standing[]) =>
    settle(main, guests, { to: aBed, from: aBed, all: guests });

  it('stays on its own ground, with its number and its dates, and belongs to it from then on', () => {
    const inTime = startedFrom('winter-squash', 'indoor-sow', {
      from: '2027-05-13',
      to: '2027-05-19',
    });
    const few = later(squash, today, { ...inTime, region: half, plantCount: 1 });
    const [settled] = into(corn, few);
    expect(settled?.guest).toBe(few);
    const itself = { ...few.planting, pinned: [] };
    expect(settled?.there.planting).toEqual({ ...itself, hostId: 'sweetcorn' });
    expect(settled?.fit.count).toBe(1);
    expect(idsOf(settled?.among)).toEqual(['sweetcorn']);
  });

  it('has fewer plants when that is all that there is room for', () => {
    const before = fitOf(beans, aBed, []).count;
    const many = later(beans, today, { plantCount: before });
    const [settled] = into(corn, many);
    expect(settled?.fit.count).toBe(settled?.fit.capacity);
    expect(settled?.fit.count).toBeLessThan(before);
  });

  it('goes in later when the main crop has to come first', () => {
    const early = inBed(
      'climbing-french-bean',
      startedFrom('climbing-french-bean', 'direct-sow', { from: '2027-05-20', to: '2027-05-25' }),
    );
    const [settled] = into(corn, early);
    const sown = settled?.there.planting.plan.sowDirect?.from as string;
    expect(sown > (corn.ground?.from as string)).toBe(true);
    // What is in the ground stays as it is.
    const up = later(early, '2027-05-30', { actual: { sowDirect: '2027-05-25' }, plantCount: 40 });
    const [stays] = into(later(corn, '2027-05-30'), up);
    expect(stays?.there.planting).toEqual({ ...up.planting, hostId: 'sweetcorn' });
  });

  it('is left alone when the two do not meet, or have different ground', () => {
    const next = { from: '2028-05-25', to: '2028-05-30' };
    const corn28 = inBed('sweetcorn', startedFrom('sweetcorn', 'direct-sow', next));
    const up = later(beans, '2027-06-26', { actual: { sowDirect: '2027-06-25' } });
    expect(into(later(corn28, '2027-06-26'), up)).toEqual([]);
    const left = later(corn, today, { region: half });
    expect(into(left, later(squash, today, { region: { ...half, x: 150 } }))).toEqual([]);
  });
});
