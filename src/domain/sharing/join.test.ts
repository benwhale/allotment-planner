import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import { frost } from '../schedule/test-crops';
import { usualLayout } from '../spacing';
import type { Planting, Rect } from '../types';
import {
  type Among,
  amongOf,
  companyFor,
  fitOf,
  gainWords,
  groundAmong,
  isPossibleAmong,
  isThereAmong,
  type Joining,
  joined,
  matesOf,
  methodAmong,
  type Standing,
  upsetBy,
  whenAmong,
} from '.';
import { aBed, idsOf, inBed, later, libraryCrop, startedFrom, today } from './test-bed';

const ground: Rect = { ...aBed.shape, w: 240 };
const guest = (cropId: string, over: Partial<Planting> = {}) =>
  inBed(cropId, { region: ground, hostId: 'sweetcorn', ...over });
const corn = inBed('sweetcorn', { region: ground });
const beans = guest(
  'climbing-french-bean',
  startedFrom('climbing-french-bean', 'direct-sow', { from: '2027-06-20', to: '2027-06-25' }),
);
const squash = guest('winter-squash');
const leeks = inBed('leek', { region: { ...ground, x: 240, w: 60 } });
const all = [beans, leeks, squash, corn];

/** A crop that nobody has planned yet. */
const joining = (cropId: string, over: Partial<Joining> = {}): Joining => {
  const crop = libraryCrop(cropId);
  const growing = { crop, variety: undefined };
  return { growing, layout: usualLayout(crop), frost, today, ...over };
};
const wayIn = (cropId: string, among: Among, over: Partial<Joining> = {}) => {
  const newcomer = joining(cropId, over);
  const method = methodAmong(among, newcomer);
  return { method, ...whenAmong(among, newcomer, method) };
};

describe('crops that grow among each other', () => {
  it('are found by their ground, the main crop first', () => {
    expect(idsOf(matesOf(squash, all))).toEqual(['sweetcorn', 'climbing-french-bean']);
    expect(matesOf(leeks, all)).toEqual([]);
    // After that they come in the order in which they go in.
    expect(idsOf(amongOf(corn, all))).toEqual([
      'sweetcorn',
      'winter-squash',
      'climbing-french-bean',
    ]);
    // Nobody sowed the beans, and by now it is too late for them.
    const [now, missed] = [
      later(corn, '2027-08-20', { actual: { plantOut: '2027-06-01' } }),
      later(beans, '2027-08-20'),
    ];
    expect(missed.ground).toBeNull();
    expect(idsOf(amongOf(now, [now, missed]))).toEqual(['sweetcorn']);
  });

  it('are set out round each other, each with a number of its own', () => {
    const counts = [corn, beans, squash, leeks].map((one) => fitOf(one, aBed, all).count);
    expect(counts).toEqual([18, 18, 2, 16]);
    expect(fitOf(squash, aBed, []).count).toBe(2);
  });
});

describe('one more crop among others', () => {
  it('has the ground of the main crop, unless it was there before', () => {
    const { methods } = libraryCrop('pumpkin');
    const id = methods[0]?.id as Planting['methodId'];
    const dates = { plan: {}, actual: {} };
    const there = joined([corn, beans], joining('pumpkin'), id, dates).planting;
    expect(there).toMatchObject({ hostId: 'sweetcorn', bedId: 'bed', region: ground });
    // It comes after the others when two of them ask for the same place on the same day.
    expect(there.createdAt).toBeGreaterThan(beans.planting.createdAt);
    const own = { region: { ...ground, w: 100 } };
    const kept = joined([corn], joining('pumpkin', { ground: own }), id, dates).planting;
    expect(kept.region).toEqual(own.region);
  });

  it('gives up its own ground beside them, and what it cannot climb', () => {
    const groundOf = (cropId: string, region: Rect | undefined, host = corn) =>
      groundAmong([host], joining(cropId, { ground: { region } }));
    const part = (x: number, w: number): Rect => ({ ...ground, x, w });
    // Squash that has all of the bed creeps out from under the sweetcorn.
    expect(groundOf('winter-squash', undefined)).toBeUndefined();
    expect(groundOf('winter-squash', part(100, 200))).toEqual(part(100, 200));
    expect(groundOf('winter-squash', part(200, 100))).toEqual(ground);
    // Beans have nothing to climb there, and are only on part of it if that was theirs.
    expect(groundOf('climbing-french-bean', undefined)).toEqual(ground);
    expect(groundOf('climbing-french-bean', part(100, 200))).toEqual(part(100, 200));
    const small = inBed('sweetcorn', { region: part(0, 100) });
    expect(groundOf('climbing-french-bean', part(0, 200), small)).toEqual(part(0, 100));
  });

  it('goes in once the others can take it, in the way that does best there', () => {
    const [climbs, covers] = [
      wayIn('climbing-french-bean', [corn]),
      wayIn('winter-squash', [corn]),
    ];
    // Sown at the foot of the sweetcorn, about when the squash plants go in from their pots.
    expect(climbs.method.id).toBe('direct-sow');
    expect(covers.method.id).toBe('indoor-sow');
    const out = corn.ground?.from as string;
    for (const day of [climbs.plan.sowDirect?.from, covers.plan.plantOut?.from]) {
      expect(day && day > addDays(out, 7) && day < addDays(out, 35)).toBe(true);
    }
    // Lettuces that are sown among cabbages would still be there when those close over them.
    const cabbages = inBed('summer-cabbage');
    const { method, plan } = wayIn('lettuce-hearting', [cabbages]);
    expect(method.id).toBe('indoor-sow');
    expect(plan.plantOut?.from).toBe(cabbages.ground?.from);
  });

  it('is there with the main crop, and not for the last days of that', () => {
    const until = corn.ground?.until as string;
    const stay = (from: string) => ({ from, until: null, soonest: null });
    expect(isThereAmong(stay(addDays(until, -30)), [corn])).toBe(true);
    expect(isThereAmong(stay(addDays(until, -10)), [corn])).toBe(false);
    expect(isThereAmong(stay(addDays(until, 10)), [corn])).toBe(false);
    // One that stays for good is never on its way out.
    const berries = inBed('strawberry', { plan: {}, actual: {} });
    expect(isThereAmong(stay('2029-07-01'), [berries])).toBe(true);
  });

  it('goes in as late as it can when the others cannot take it any earlier', () => {
    const inJune = { from: '2027-06-14', to: '2027-06-20' };
    const late = inBed('sweetcorn', startedFrom('sweetcorn', 'direct-sow', inJune));
    const newcomer = joining('winter-squash', { today: '2027-05-01' });
    const method = methodAmong([late], newcomer);
    expect(isPossibleAmong([late], newcomer, method)).toBe(false);
    const { plan } = whenAmong([late], newcomer, method);
    const there = joined([late], newcomer, method.id, { plan, actual: {} });
    expect(there.ground && isThereAmong(there.ground, [late])).toBe(true);
    expect(companyFor(there, [late])?.reasons.map(({ fact }) => fact)).toContain('swamps');
    // In August it is for the next year, in which that sweetcorn has gone.
    const next = whenAmong([late], { ...newcomer, today: '2027-08-01' }, method);
    const gone = joined([late], newcomer, method.id, { ...next, actual: {} });
    expect(gone.ground && isThereAmong(gone.ground, [late])).toBe(false);
  });
});

describe('what there is to say about a crop among others', () => {
  const lettuces = guest(
    'lettuce-loose-leaf',
    startedFrom('lettuce-loose-leaf', 'direct-sow', { from: '2027-06-01', to: '2027-06-01' }),
  );
  const factsOf = (one: Standing, mix: readonly Standing[]) =>
    companyFor(one, mix)?.reasons.map(({ fact, cropId }) => [fact, cropId]);

  it('goes by its host, and by what creeps over the ground among them', () => {
    expect(factsOf(lettuces, [corn, beans, lettuces])).toEqual([['cooler', 'sweetcorn']]);
    expect(factsOf(lettuces, [...all, lettuces])).toEqual([
      ['crowded', 'winter-squash'],
      ['cooler', 'sweetcorn'],
    ]);
    const lost = guest('winter-squash', { failed: true });
    expect(factsOf(lettuces, [corn, lost, lettuces])).toEqual([['cooler', 'sweetcorn']]);
  });

  it('leaves out the squash for beans, which climb away from it', () => {
    expect(factsOf(beans, all)).toEqual([['climbs', 'sweetcorn']]);
    expect(companyFor(corn, all)).toBeUndefined();
    expect(companyFor(leeks, all)).toBeUndefined();
  });

  it('is what gets worse for the others when one more comes', () => {
    const upset = (newcomer: Standing, ...mates: Standing[]) =>
      upsetBy(newcomer, [corn, ...mates], aBed).map(({ one, company, short }) => [
        one.planting.id,
        company?.reasons.map(({ fact, cropId }) => [fact, cropId]),
        short && [short.count, short.capacity],
      ]);
    expect(upset(beans, squash)).toEqual([]);
    expect(upset(squash, beans, lettuces)).toEqual([
      ['lettuce-loose-leaf', [['crowded', 'winter-squash']], undefined],
    ]);
    // What creeps over them already has done so without this one.
    expect(upset(guest('winter-squash', { id: 'more' }), squash, lettuces)).not.toContainEqual(
      expect.arrayContaining(['lettuce-loose-leaf']),
    );
    expect(upset(squash, later(lettuces, today, { failed: true }))).toEqual([]);
    // Lettuces that go in a week sooner have the places that these were to have.
    const { count } = fitOf(lettuces, aBed, [corn, lettuces]);
    const hearts = guest(
      'lettuce-hearting',
      startedFrom('lettuce-hearting', 'direct-sow', { from: '2027-05-24', to: '2027-05-24' }),
    );
    const [[id, , places] = []] = upset(hearts, later(lettuces, today, { plantCount: count }));
    expect(id).toBe('lettuce-loose-leaf');
    expect(places).toEqual([count, expect.any(Number)]);
    expect((places as number[])[1]).toBeLessThan(count);
  });

  it('is said with the name of each crop, and only what speaks for it when that is asked for', () => {
    const company = companyFor(lettuces, [...all, lettuces]);
    expect(company?.nounOf('winter-squash')).toBe('winter squashes');
    expect(company?.nounOf('leek')).toBeUndefined();
    expect(gainWords(lettuces.ctx.crop, corn.ctx.crop, company)).toBe(
      'The sweetcorn will shade them in summer, which suits them.',
    );
  });

  it('is what is known of the two when that does not follow from how they grow', () => {
    const marigolds = { id: 'french-marigold' };
    expect(gainWords(marigolds, { id: 'tomato' }, undefined)).toMatch(/aphids/);
    expect(gainWords({ id: 'leek' }, { id: 'tomato' }, undefined)).toBe('');
  });
});
