import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import { GOOD_TOGETHER } from '../../data/tables/sharing';
import { describeReason } from '../reasons';
import { cropNoun, groundPeriod, nextPlan, tasksForPlanting, usualMethod } from '../schedule';
import { aPlanting, frost } from '../schedule/test-crops';
import type { Fit, Layout } from '../spacing';
import type { Crop, Planting, Rect } from '../types';
import {
  companyFrom,
  companyOf,
  fitMix,
  type Grower,
  goWellTogether,
  guestsFor,
  hostOf,
  hostsFor,
  isWarning,
  type Member,
  wayToShare,
} from '.';

const crop = (id: string): Crop => {
  const found = builtInCrops.find((c) => c.id === id);
  if (!found) throw new Error(`No ${id} in the library`);
  return found;
};
const today = '2027-02-01';
const names = { crops: (id: string) => cropNoun(crop(id)) };

/** A crop as the app would plan it, or as the user logged it. */
function growing(id: string, over: Partial<Planting> = {}) {
  const method = usualMethod({ crop: crop(id), variety: undefined }, frost, today);
  const plan = nextPlan({ crop: crop(id), variety: undefined, method }, frost, today);
  const planting = aPlanting(crop(id), { id, methodId: method.id, plan, ...over });
  return { planting, ctx: { crop: crop(id), frost, today } };
}
const said = (guest: Grower, host: Grower) =>
  companyOf(guest, host).reasons.map((r) => describeReason(r, names));

describe('how a crop uses the ground of another', () => {
  it('goes by how tall, wide and strong the two are', () => {
    const way = (host: string, guest: string, layout: Layout = 'rows') =>
      wayToShare(crop(host), crop(guest), layout);
    expect(way('sweetcorn', 'climbing-french-bean')).toBe('climbs');
    expect(way('sunflower', 'runner-bean')).toBe('climbs');
    // Peas are too low, and nothing climbs a tomato.
    expect(way('sweetcorn', 'pea')).toBe('between');
    expect(way('tomato', 'climbing-french-bean')).toBe('between');
    expect(way('sweetcorn', 'winter-squash')).toBe('covers');
    expect(way('runner-bean', 'courgette')).toBe('covers');
    expect(way('parsnip', 'pumpkin')).toBe('between');
    expect(way('parsnip', 'radish')).toBe('between');
    expect(way('climbing-french-bean', 'crimson-clover', 'broadcast')).toBe('under');
  });
});

describe('a mix of crops on the same ground', () => {
  const region: Rect = { type: 'rect', x: 0, y: 0, w: 240, h: 120 };
  const member = (
    id: string,
    from: string,
    until: string,
    over: Partial<Member['planting']> = {},
  ): Member => ({
    planting: { id, layout: 'rows', ...(id !== 'sweetcorn' && { hostId: 'sweetcorn' }), ...over },
    crop: crop(id),
    region,
    from,
    until,
  });
  const corn = member('sweetcorn', '2027-05-26', '2027-09-23', { layout: 'block' });
  const beans = member('climbing-french-bean', '2027-06-12', '2027-10-01');
  const squash = member('winter-squash', '2027-05-26', '2027-10-12');
  const lettuce = member('lettuce-loose-leaf', '2027-04-01', '2027-06-20');
  const countsIn = (fits: Map<string, Fit>) => [...fits].map(([id, { count }]) => [id, count]);

  it('sets out the three sisters round one another', () => {
    const fits = fitMix([squash, beans, corn]);
    expect(countsIn(fits)).toEqual([
      ['sweetcorn', 18],
      ['winter-squash', 2],
      ['climbing-french-bean', 18],
    ]);
    // The main crop stands as it would without the others.
    expect(fits.get('sweetcorn')).toEqual(fitMix([corn]).get('sweetcorn'));
  });

  it('gives two that sprawl no more room than one of them would have', () => {
    const pumpkins = member('pumpkin', '2027-05-26', '2027-10-12');
    const beside = (squashes: number) => {
      const some = { ...squash, planting: { ...squash.planting, plantCount: squashes } };
      return fitMix([corn, some, pumpkins]).get('pumpkin');
    };
    expect(beside(2)).toMatchObject({ count: 1, tight: true });
    expect(beside(1)).toMatchObject({ count: 1, tight: false });
  });

  it('leaves what is there already where it is when another joins', () => {
    const before = fitMix([corn, lettuce]).get('lettuce-loose-leaf');
    expect(before?.count).toBe(32);
    expect(fitMix([corn, squash, lettuce]).get('lettuce-loose-leaf')).toEqual(before);
    // One that comes after the squash has to do with the room that is left.
    const late = { ...lettuce, from: '2027-06-10', until: '2027-08-20' };
    const after = fitMix([corn, squash, late]).get('lettuce-loose-leaf');
    expect(after?.count).toBeLessThan(32);
    expect(after?.count).toBeGreaterThan(16);
    // The first is gone by then, so it takes no room from the next.
    const next = member('spinach', '2027-07-01', '2027-08-20');
    expect(fitMix([corn, lettuce, next]).get('spinach')).toEqual(
      fitMix([corn, next]).get('spinach'),
    );
  });

  it('gives beans to the sweetcorn, also where that is a guest itself', () => {
    const main = member('winter-squash', '2027-05-26', '2027-10-12', { layout: 'block' });
    const named = { hostId: 'winter-squash' };
    const { hostId: _, ...alone } = main.planting;
    const fits = fitMix([
      { ...main, planting: alone },
      { ...corn, planting: { ...corn.planting, ...named } },
      { ...beans, planting: { ...beans.planting, ...named } },
    ]);
    expect(fits.get('climbing-french-bean')).toMatchObject({
      pattern: 'beside',
      count: fits.get('sweetcorn')?.count,
    });
  });

  it('copes without the host, and with one that an undo gave a host of its own', () => {
    // The first of those that are left takes its place.
    const left = fitMix([beans, squash]);
    expect(left.get('winter-squash')).toEqual(
      fitMix([{ ...squash, planting: { id: 'winter-squash', layout: 'rows' } }]).get(
        'winter-squash',
      ),
    );
    expect(left.get('climbing-french-bean')?.count).toBeGreaterThan(0);

    const chain = [
      corn,
      beans,
      { ...squash, planting: { ...squash.planting, hostId: beans.planting.id } },
    ];
    expect(fitMix(chain).size).toBe(3);
    expect(fitMix(chain).get('sweetcorn')?.count).toBe(18);
    expect(fitMix([]).size).toBe(0);
  });

  it('keeps to the spacing and the number that the user chose', () => {
    const planting = { ...squash.planting, spacing: { inRowCm: 60, betweenRowCm: 60 } };
    expect(fitMix([corn, { ...squash, planting }]).get('winter-squash')?.count).toBe(8);
    const five = { ...beans, planting: { ...beans.planting, plantCount: 5 } };
    expect(fitMix([corn, five]).get('climbing-french-bean')).toMatchObject({
      count: 5,
      capacity: 18,
    });
  });
});

describe('what a crop grows among', () => {
  const here = { bedId: 'bed', region: { type: 'rect', x: 0, y: 0, w: 240, h: 120 } } as const;
  const among = { ...here, hostId: 'sweetcorn' };
  const corn = growing('sweetcorn', here);
  const beans = growing('climbing-french-bean', among);
  const squash = growing('winter-squash', among);

  it('is its host, for as long as the two share their ground', () => {
    expect(hostOf(squash, [beans, squash, corn])).toBe(corn);
    expect(hostOf(corn, [beans, squash, corn])).toBeUndefined();
    expect(hostOf(growing('leek', here), [corn])).toBeUndefined();
    // An undo can move one of them back without the other.
    const elsewhere = growing('sweetcorn', { ...here, bedId: 'other' });
    expect(hostOf(squash, [beans, squash, elsewhere])).toBeUndefined();
    // Beans need canes after all once the sweetcorn has blown over.
    const failed = growing('sweetcorn', { ...here, failed: true });
    expect(hostOf(beans, [beans, squash, failed])).toBeUndefined();
  });

  it('is the one that it climbs, also when that is not the host', () => {
    const main = growing('winter-squash', here);
    const maize = growing('sweetcorn', { ...here, hostId: 'winter-squash' });
    const climbers = growing('climbing-french-bean', { ...here, hostId: 'winter-squash' });
    const guests = [maize, climbers];
    expect(hostOf(climbers, [main, ...guests])).toBe(maize);
    expect(hostOf(maize, [main, ...guests])).toBe(main);
    // The squash has gone, and the beans still have the sweetcorn.
    expect(hostOf(climbers, guests)).toBe(maize);
    expect(hostOf(maize, guests)).toBeUndefined();
  });
});

describe('when a crop can join another', () => {
  it('lets beans wait until the sweetcorn is about knee high', () => {
    const corn = growing('sweetcorn');
    const from = companyFrom('climbs', corn) as string;
    const planted = groundPeriod(corn.planting, corn.ctx)?.from as string;
    expect(from > planted).toBe(true);
    // Sweetcorn that went in late is late to climb.
    const late = growing('sweetcorn', { actual: { plantOut: '2027-06-20' } });
    expect((companyFrom('climbs', late) as string) > from).toBe(true);
  });

  it('gives a host that was sown in place a head start, and asks nothing of an old one', () => {
    const sown = growing('climbing-french-bean', {
      methodId: 'direct-sow',
      plan: { sowDirect: { from: '2027-05-20', to: '2027-06-03' } },
    });
    expect(companyFrom('under', sown)).toBe('2027-06-24');
    expect(companyFrom('between', sown)).toBeNull();
    expect(companyFrom('covers', growing('sweetcorn'))).toBeNull();
    expect(companyFrom('under', growing('strawberry', { plan: {}, actual: {} }))).toBeNull();
  });

  it('says why to wait, and gives no jobs about canes to beans that need none', () => {
    const corn = growing('sweetcorn');
    const soon = { sowDirect: { from: '2027-05-26', to: '2027-06-09' } };
    const beans = growing('climbing-french-bean', { methodId: 'direct-sow', plan: soon });
    expect(said(beans, corn)).toEqual([
      'Wait for the sweetcorn to be 30 cm tall, about early Jun',
      'They climb the sweetcorn, so they need no canes',
    ]);
    const company = companyOf(beans, corn);
    const jobs = (date: string) =>
      tasksForPlanting(beans.planting, { ...beans.ctx, today: date, company });
    expect(jobs('2027-05-30')[0]).toMatchObject({ kind: 'wait', reasons: [{ fact: 'too-soon' }] });
    expect(jobs('2027-06-30')[0]).toMatchObject({ kind: 'sow-direct' });

    const runners = growing('runner-bean');
    const about = (tasks: ReturnType<typeof tasksForPlanting>) => tasks.map((t) => t.title);
    expect(about(tasksForPlanting(runners.planting, runners.ctx))).toContain('Put up canes');
    const shared = { ...runners.ctx, company: companyOf(runners, corn) };
    expect(about(tasksForPlanting(runners.planting, shared))).not.toContain('Put up canes');
  });
});

describe('what two crops do for each other', () => {
  it('tells quick crops from ones that end up in the way', () => {
    const parsnips = growing('parsnip');
    expect(said(growing('radish'), parsnips)).toEqual([
      'Picked by about mid May, before they are in the way of the parsnips',
    ]);
    const [reason] = said(growing('beetroot'), parsnips);
    expect(reason).toMatch(/^In the way of the parsnips from about /);
    // Leeks leave room for a row of carrots.
    expect(said(growing('carrot'), growing('leek'))).toEqual([]);
  });

  it('knows who likes shade', () => {
    const corn = growing('sweetcorn');
    expect(said(growing('carrot'), corn)[0]).toMatch(/^In the shade of the sweetcorn from about /);
    const summer = { sowDirect: { from: '2027-06-20', to: '2027-07-04' } };
    const lettuce = growing('lettuce-loose-leaf', { methodId: 'direct-sow', plan: summer });
    expect(said(lettuce, corn)).toEqual([
      'The sweetcorn will shade them in summer, which suits them',
    ]);
  });

  it('warns first of what is too strong for its host', () => {
    expect(said(growing('runner-bean'), growing('sweetcorn')).at(-1)).toBe(
      'They climb the sweetcorn, so they need no canes',
    );
    expect(said(growing('runner-bean'), growing('sweetcorn'))).toContain(
      'They tend to swamp the sweetcorn',
    );
    const clover = growing('crimson-clover', { layout: 'broadcast' });
    expect(said(clover, growing('carrot'))).toContain('They tend to swamp the carrots');
    expect(said(clover, growing('climbing-french-bean')).join()).not.toMatch(/swamp/);
  });
});

describe('crops that are known to go well together', () => {
  it('are in the library, each with where that is from', () => {
    for (const { hosts, guests, source } of GOOD_TOGETHER) {
      for (const id of [...hosts, ...guests]) expect(crop(id).id).toBe(id);
      expect(source).toMatch(/^https:\/\//);
    }
  });

  it('can be found from either side', () => {
    expect(guestsFor('sweetcorn').map((p) => p.cropId)).toEqual([
      'climbing-french-bean',
      'winter-squash',
      'pumpkin',
      'lettuce-loose-leaf',
      'lettuce-hearting',
    ]);
    expect(hostsFor('radish').map((p) => p.cropId)).toEqual(['parsnip', 'brussels-sprouts']);
    expect(guestsFor('rhubarb')).toEqual([]);
    expect(goWellTogether('sweetcorn', 'runner-bean')).toBe(false);
  });

  it('are never said to be in the way of each other', () => {
    for (const { hosts, guests } of GOOD_TOGETHER) {
      for (const [host, guest] of hosts.flatMap((h) => guests.map((g) => [h, g] as const))) {
        const { reasons } = companyOf(growing(guest), growing(host));
        const warnings = reasons.filter((r) => isWarning(r) && r.fact !== 'too-soon');
        expect([host, guest, warnings]).toEqual([host, guest, []]);
      }
    }
  });
});
