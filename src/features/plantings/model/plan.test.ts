import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { garlic, leek, lettuce } from '@/domain/schedule/test-crops';
import { companyFor, isWarning } from '@/domain/sharing';
import type { Bed, GrowItem, Planting } from '@/domain/types';
import { adviceFor, type Records, upsetAdvice } from './advice';
import { type Grown, placeIn } from './grown';
import { following } from './guests';
import { besides, type Sharers } from './mix';
import {
  adviceAlong,
  adviceOn,
  amongFor,
  doubtsOn,
  leavingWith,
  nextTime,
  plannedWith,
  recordsBeside,
  wayOutOf,
} from './plan';
import { without } from './propose';
import { proposalFor } from './subject';
import {
  aBed,
  aGrown,
  day,
  growing,
  libraryCrop,
  onMixGround,
  recordsOn,
  threeSisters,
} from './test-grown';
import type { Own } from './when';

const today = '2027-01-05';
const item = { id: 'lettuces', cropId: 'lettuce', seasonYear: 2027 } as GrowItem;
/** Three sowings of a crop on the list, of which the first ones may have been made. */
const sowings = (made = 0, growItemId?: string) =>
  [0, 1, 2].map((n) =>
    aGrown(today, lettuce, {
      id: `sowing-${n}`,
      methodId: 'direct-sow',
      successionGroupId: 'group',
      successionIndex: n,
      ...(growItemId && { growItemId }),
      ...(n < made && { actual: { sowDirect: '2027-01-02' } }),
    }),
  );
const ids = (some: { row: { id: string } }[]) => some.map(({ row }) => row.id);

describe('what is planned together', () => {
  it('is a crop with the repeat sowings that nobody has made', () => {
    const all = [...sowings(1), aGrown(today, lettuce, { id: 'other' })];
    const [first, second] = all;
    if (!first || !second) throw new Error('no sowings');
    expect(ids(plannedWith(second, all))).toEqual(['sowing-1', 'sowing-2']);
    expect(ids(plannedWith(first, all))).toEqual(['sowing-1', 'sowing-2']);
    expect(ids(plannedWith(all[3] ?? first, all))).toEqual(['other']);
  });
});

describe('the way out of a bed', () => {
  it('leads back to the crop on the list, or to a new entry', () => {
    const plan = sowings(0, item.id);
    expect(wayOutOf(plan, plan, [item])).toEqual({ wanted: item, isOpen: true, hasBegun: false });
    const unlisted = sowings();
    expect(wayOutOf(unlisted, unlisted, [item])).toMatchObject({ wanted: undefined, isOpen: true });
    expect(wayOutOf([], [], [item]).isOpen).toBe(false);
  });

  it('is closed once the crop has been started', () => {
    const all = sowings(1);
    expect(wayOutOf(all.slice(1), all, [])).toEqual({
      wanted: undefined,
      isOpen: false,
      hasBegun: true,
    });
  });

  it('is closed while another planting is for the same crop on the list', () => {
    const plan = sowings(0, item.id);
    const elsewhere = aGrown(today, lettuce, { id: 'elsewhere', growItemId: item.id });
    const out = wayOutOf(plan, [...plan, elsewhere], [item]);
    expect(out).toEqual({ wanted: undefined, isOpen: false, hasBegun: false });
  });
});

describe('a plan with others among it', () => {
  const [corn, beans, squash] = threeSisters(today);
  const leeks = onMixGround(today, 'leek');
  const all = [corn, beans, squash, leeks];

  it('is not in the way of itself, and nor is what goes along', () => {
    expect(ids(besides([corn], all))).toEqual(['leek']);
    // One of the others leaves the rest where they are.
    expect(ids(besides([beans], all))).toEqual(['sweetcorn', 'winter-squash', 'leek']);
  });

  it('is what its guests are to grow among, for as long as they stay in that bed', () => {
    expect(amongFor([beans], aBed, all)?.map(({ row }) => row.id)).toEqual([
      'sweetcorn',
      'winter-squash',
    ]);
    expect(amongFor([beans], { id: 'other' }, all)).toBeUndefined();
    expect(amongFor([corn], aBed, all)).toBeUndefined();
    const failed = onMixGround(today, 'sweetcorn', { ...corn.row, failed: true });
    const gone = onMixGround(today, 'winter-squash', { ...squash.row, failed: true });
    expect(amongFor([beans], aBed, [failed, beans, gone])).toBeUndefined();
  });

  it('leaves with what is only planned among it, each on its own way out', () => {
    const wanted = { id: 'squash', cropId: 'winter-squash', seasonYear: 2027 } as GrowItem;
    const listed = onMixGround(today, 'winter-squash', { ...squash.row, growItemId: wanted.id });
    expect(leavingWith([corn], [corn, beans, listed], [wanted])).toEqual([
      { plantings: [beans], wanted: undefined, isOpen: true },
      { plantings: [listed], wanted, isOpen: true },
    ]);
    // What has been sown already stays where it is.
    const sown = { ...squash.row, actual: { sowIndoors: '2027-01-02' } };
    const pots = onMixGround(today, 'winter-squash', sown);
    expect(leavingWith([corn], [corn, pots], [])).toEqual([]);
    expect(leavingWith([beans], all, [])).toEqual([]);
  });
});

describe('the next time for a crop that was missed', () => {
  const late = '2027-08-01';
  const bed = { ...aBed, plotId: 'plot' };
  const on = (...some: ReturnType<typeof threeSisters>) =>
    some.map(({ crop, row }) => onMixGround(late, crop.id, row));
  const all = on(...threeSisters(today));
  const [corn, beans] = all as [Grown, Grown];
  const yearOf = (plan: Planting['plan']) => (plan.sowDirect ?? plan.plantOut)?.from.slice(0, 4);

  it('is in another year, together with what is to grow among it', () => {
    expect(all.map(({ expectation }) => expectation.lapsed)).toEqual([true, true, true]);
    const { dates, followers } = nextTime(corn, bed, all);
    expect(yearOf(dates.plan)).toBe('2028');
    expect(followers.map(({ grown: { crop }, fields }) => [crop.id, yearOf(fields.plan)])).toEqual([
      ['climbing-french-bean', '2028'],
      ['winter-squash', '2028'],
    ]);
    const warnings = followers.flatMap(({ grown, among }) =>
      companyFor(grown, among)?.reasons.filter(isWarning),
    );
    expect(warnings).toEqual([]);
    expect(nextTime(corn, null, all).followers).toEqual([]);
  });

  it('waits for the main crop, if that is planned for then', () => {
    const { dates } = nextTime(corn, bed, all);
    const again = onMixGround(late, 'sweetcorn', { ...corn.row, ...dates });
    const { plan } = nextTime(beans, bed, [again, beans]).dates;
    const alone = nextTime(beans, bed, [beans]).dates.plan;
    expect(yearOf(plan)).toBe('2028');
    expect((plan.sowDirect?.from ?? '') > (alone.sowDirect?.from ?? '')).toBe(true);
    const there = onMixGround(late, 'climbing-french-bean', { ...beans.row, plan });
    expect(companyFor(there, [again, there])?.reasons.filter(isWarning)).toEqual([]);
  });
});

describe('the advice on a plan', () => {
  const bed = { ...aBed, name: 'Bed 1' } as Bed;
  const records = (all: ReturnType<typeof aGrown>[]) =>
    recordsOn(today, { plantings: all.map(({ row }) => row) });
  const advised = (plan: ReturnType<typeof aGrown>[], others: ReturnType<typeof aGrown>[]) => {
    const all = [...others, ...plan];
    return adviceOn(plan, bed, { all, growing: growing(today), records: records(all) });
  };

  it('is what its form would say, and takes no notice of the plan itself', () => {
    const leeks = aGrown(today, leek, { id: 'leeks' });
    expect(advised([leeks], [])).toEqual([]);
    const before = aGrown(today, garlic, {
      id: 'garlic',
      seasonYear: 2026,
      plan: {},
      actual: { plantOut: '2025-11-01', clear: '2026-07-20' },
    });
    expect(advised([leeks], [before])).toMatchObject([
      { id: 'rotation', level: 'caution', title: 'Its family was here lately' },
    ]);
  });

  it('tells what to look out for with each crop among it, by its name', () => {
    const [corn, beans, squash] = threeSisters(today);
    const early = { ...beans.row, plan: { ...beans.row.plan, sowDirect: day('2027-06-02') } };
    const all = [corn, onMixGround(today, 'climbing-french-bean', early), squash];
    const advice = adviceOn([corn], bed, {
      all,
      growing: growing(today, { catalogue: builtInCatalogue }),
      records: { ...records(all), crops: builtInCatalogue.crop },
    });
    expect(advice).toMatchObject([
      {
        level: 'caution',
        title: 'Climbing French beans',
        detail: expect.stringMatching(/^Too soon for the sweetcorn\. /),
      },
      { level: 'tip', title: 'Add manure or compost first' },
    ]);
  });

  it('is the same for each crop that goes along, while the form is still open', () => {
    const [corn, ...guests] = threeSisters(today);
    const site = {
      bed,
      place: placeIn(bed, [], growing(today)),
      records: { ...records([corn, ...guests]), crops: builtInCatalogue.crop },
    };
    const saidFor = (own: Own) =>
      following(
        [corn],
        proposalFor(corn, own, site.place),
        { ...bed, plotId: 'plot' },
        bed,
        [corn, ...guests],
        site.place,
      ).map((follower) => [
        follower.grown.crop.id,
        adviceAlong(follower, site).map(({ title }) => title),
      ]);
    expect(saidFor({ kept: [{ plan: corn.row.plan, pinned: [] }] })).toEqual([
      ['winter-squash', []],
      ['climbing-french-bean', []],
    ]);
    expect(saidFor({ start: { from: '2027-06-01', to: '2027-06-30' } })).toEqual([
      ['winter-squash', ['Too strong for the sweetcorn']],
      ['climbing-french-bean', ['Too strong for the sweetcorn']],
    ]);
    expect(saidFor({ start: { from: '2027-11-01', to: '2027-11-30' } })).toEqual([
      ['winter-squash', ['Without the sweetcorn']],
      ['climbing-french-bean', ['Without the sweetcorn']],
    ]);
  });

  it('tells what speaks against sharing its ground, for itself and for each of the others', () => {
    const [corn, beans, squash] = threeSisters(today);
    const lettuces = onMixGround(today, 'lettuce-loose-leaf', {
      hostId: 'sweetcorn',
      methodId: 'direct-sow',
      plan: {
        sowDirect: day('2027-05-25'),
        firstHarvest: day('2027-07-10'),
        clear: day('2027-09-01'),
      },
    });
    const offered = (cropId: string, sharers: Sharers, on = today) => {
      const all = [...(sharers.around ?? []), ...(sharers.among ?? [])];
      const there = growing(on, { catalogue: builtInCatalogue });
      const place = placeIn(bed, all, there);
      const offer = proposalFor({ crop: libraryCrop(cropId), variety: undefined }, sharers, place);
      const site = {
        bed,
        place: without(place, offer.wish.around),
        records: { ...records(all), crops: builtInCatalogue.crop },
      };
      const followers = following([], offer, { ...bed, plotId: 'plot' }, undefined, all, place);
      return { offer, followers, site, doubts: doubtsOn(offer, followers, site) };
    };
    expect(offered('climbing-french-bean', { among: [corn] }).doubts).toEqual([]);
    expect(offered('pumpkin', { among: [corn, squash] }).doubts).toEqual([
      'No room left for them. There is less than they need among the sweetcorn.',
    ]);
    // Squash would creep over the lettuces that are there.
    const creeping = offered('winter-squash', { among: [corn, lettuces] });
    expect(creeping.doubts).toEqual(['Loose-leaf lettuce: they would crowd each other.']);
    expect(upsetAdvice(creeping.offer)).toMatchObject([
      {
        level: 'caution',
        title: 'Loose-leaf lettuce',
        detail: expect.stringMatching(/^They would crowd each other\. /),
      },
    ]);
    // As many beans as fit into the bed are more than there is sweetcorn for them to climb.
    const alone = (one: Grown) =>
      onMixGround(today, one.crop.id, { ...one.row, hostId: undefined, region: undefined });
    const full = offered('sweetcorn', { around: [alone(beans)] });
    const [{ fit, cutFrom } = {}] = full.followers;
    expect(cutFrom).toBeGreaterThan(fit?.count as number);
    expect(full.doubts).toEqual([
      `Climbing French beans: room for ${fit?.count} of the ${cutFrom}.`,
    ]);
    // They are as many when they are in the ground.
    const inMay = '2027-05-25';
    const full30 = { ...alone(beans).row, plantCount: 30, actual: { sowDirect: '2027-05-20' } };
    const sown = onMixGround(inMay, 'climbing-french-bean', full30);
    expect(offered('sweetcorn', { around: [sown] }, inMay).doubts).toEqual([
      'Climbing French beans: room for 21 of the 30.',
    ]);
    // Sowings of their own time that would both have to wait for the sweetcorn.
    const sowings = [day('2027-04-14'), day('2027-05-05')].map((sowIndoors, nth) => {
      const { row } = alone(squash);
      const plan = { ...row.plan, sowIndoors, plantOut: day(`2027-06-0${nth + 1}`) };
      return alone({
        ...squash,
        row: { ...row, id: `squash ${nth}`, plan, plantCount: 1, successionGroupId: 'squash' },
      });
    });
    expect(offered('sweetcorn', { around: sowings }).doubts).toEqual([
      'Winter squashes: the sowings would come closer together.',
    ]);
    // What it takes in is not in the way of itself.
    const taken = offered('sweetcorn', { around: [alone(squash)] });
    expect(taken.doubts).toEqual([]);
    expect(taken.followers.flatMap((one) => adviceAlong(one, taken.site))).toEqual([]);
  });

  it('does not hold the plan against itself when it goes to another year', () => {
    const inMay = '2027-05-25';
    const all = threeSisters(today).map(({ crop, row }) => onMixGround(inMay, crop.id, row));
    const [corn] = all as [Grown];
    const place = placeIn(bed, [], growing(inMay));
    const april = { start: { from: '2028-04-01', to: '2028-04-30' } };
    const proposal = proposalFor(corn, april, place);
    const along = following([corn], proposal, { ...bed, plotId: 'plot' }, bed, all, place);
    const saidWith = (records: Records) =>
      [
        ...adviceFor(proposal, bed, place, records),
        ...along.flatMap((follower) => adviceAlong(follower, { bed, place, records })),
      ].map(({ id }) => id);
    // The beans had nearly all of the bed, so they are what its rotation goes by.
    const corner = { type: 'rect', x: 0, y: 0, w: 20, h: 20 } as const;
    const grown = all.map((one) => {
      const isBeans = one.crop.id === 'climbing-french-bean';
      return isBeans ? one : { ...one, row: { ...one.row, region: corner } };
    });
    const known = { ...records(grown), crops: builtInCatalogue.crop };
    expect(saidWith(known)).toContain('rotation');
    expect(saidWith(recordsBeside([corn], along, known))).not.toContain('rotation');
    // What the main crop takes in while that is growing counts as before.
    const [guest] = along;
    if (!guest) throw new Error('nothing goes along');
    const kept = (isGrowing: boolean) => {
      const { row, crop } = guest.before;
      const before = onMixGround(inMay, crop.id, {
        ...row,
        ...(isGrowing && { actual: { sowIndoors: '2027-05-12' } }),
      });
      return recordsBeside([corn], [{ isTakenIn: true, before }], known).plantings.length;
    };
    expect([kept(false), kept(true)]).toEqual([1, 2]);
  });

  it('tells of another crop that has the same ground', () => {
    const leeks = aGrown(today, leek, { id: 'leeks' });
    const others = aGrown(today, lettuce, { id: 'salad', plan: leeks.row.plan });
    expect(advised([leeks], [others]).map(({ id }) => id)).toContain('room');
    expect(advised([], [others])).toEqual([]);
  });
});
