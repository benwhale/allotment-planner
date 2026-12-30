import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import { GOOD_TOGETHER } from '../../data/tables/sharing';
import { addDays } from '../dates';
import { describeReason } from '../reasons';
import {
  cropNoun,
  firstStage,
  groundPeriod,
  methodOf,
  nextPlan,
  planFrom,
  tasksForPlanting,
  usualMethod,
} from '../schedule';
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
  noteFor,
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
  const growing = { crop: crop(id), variety: undefined };
  const method = over.methodId
    ? methodOf(crop(id), over.methodId)
    : usualMethod(growing, frost, today);
  const plan = nextPlan({ ...growing, method }, frost, today);
  const planting = aPlanting(crop(id), { id, methodId: method.id, plan, ...over });
  return { planting, ctx: { crop: crop(id), frost, today } };
}
/** One that was started on a day, and planned for just that. */
function begun(id: string, methodId: Planting['methodId'], day: string) {
  const choice = { crop: crop(id), variety: undefined, method: methodOf(crop(id), methodId) };
  const plan = planFrom(choice, { from: day, to: day }, frost);
  return growing(id, { methodId, plan, actual: { [firstStage(choice.method)]: day } });
}
/** The same some time later. */
const on = <T extends Grower>(date: string, { planting, ctx }: T) => ({
  planting,
  ctx: { ...ctx, today: date },
});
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
    const pumpkins = member('pumpkin', '2027-05-30', '2027-10-12');
    const beside = (squashes: number) => {
      const some = { ...squash, planting: { ...squash.planting, plantCount: squashes } };
      return fitMix([corn, some, pumpkins]).get('pumpkin');
    };
    expect(beside(2)).toMatchObject({ count: 1, tight: true });
    expect(beside(1)).toMatchObject({ count: 1, tight: false });
  });

  it('gives the first choice of places on a day to the one that was planned first', () => {
    const pumpkins = member('pumpkin', squash.from as string, '2027-10-12');
    const onDay = (m: Member, createdAt: number) => ({
      ...m,
      planting: { ...m.planting, createdAt },
    });
    const counts = (squashAt: number, pumpkinsAt: number) => {
      const fits = fitMix([corn, onDay(squash, squashAt), onDay(pumpkins, pumpkinsAt)]);
      return ['winter-squash', 'pumpkin'].map((id) => fits.get(id)?.tight);
    };
    expect(counts(1, 2)).toEqual([false, true]);
    expect(counts(2, 1)).toEqual([true, false]);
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

  it('has room for as many beans without the sweetcorn', () => {
    const fits = fitMix([beans, squash]);
    expect(fits.get('climbing-french-bean')?.positions.length).toBeGreaterThanOrEqual(18);
    // What was planted is what is there, however many places there are.
    const planted = { ...beans, planting: { ...beans.planting, plantCount: 60 } };
    expect(fitMix([planted, squash]).get('climbing-french-bean')?.count).toBe(60);
    // Without what sprawls, the first one that stands in rows takes the place of the host.
    const spinach = member('spinach', '2027-05-01', '2027-07-20');
    const rows = fitMix([lettuce, spinach]);
    expect(rows.get('lettuce-loose-leaf')).toEqual(fitMix([lettuce]).get('lettuce-loose-leaf'));
    expect(rows.get('spinach')).toMatchObject({ tight: false });
    expect(rows.get('spinach')?.count).toBeGreaterThan(20);
  });

  it('leaves all where they are when the host has gone, but not in the way of the next', () => {
    const gone = { ...corn, until: '2027-08-20' };
    expect(fitMix([gone, beans, squash])).toEqual(fitMix([corn, beans, squash]));
    const garlic = member('garlic', '2027-11-01', '2028-07-10');
    expect(fitMix([gone, garlic]).get('garlic')).toEqual(fitMix([garlic]).get('garlic'));
  });

  it('takes no notice of the order in which they are given', () => {
    const spinach = member('spinach', '2027-04-01', '2027-06-20');
    const all = [corn, squash, beans, lettuce, spinach];
    expect(fitMix([...all].reverse())).toEqual(fitMix(all));
  });

  it('has what is nearly over make way for the next', () => {
    const squashAfter = (until: string, soonest = until) => {
      const early = { ...lettuce, until, soonest };
      return fitMix([corn, early, { ...squash, from: '2027-06-10' }]).get('winter-squash');
    };
    const undisturbed = fitMix([corn, squash]).get('winter-squash');
    expect(squashAfter('2027-06-20')).toEqual(undisturbed);
    expect(squashAfter('2027-07-20')).not.toEqual(undisturbed);
    // Lettuces come out one by one, so a squash can go in while others are still picked.
    expect(squashAfter('2027-07-20', '2027-06-24')).toEqual(undisturbed);
    // The rows of the next crop have to wait until all of them have.
    const nextAfter = (until: string) => {
      const early = { ...lettuce, until, soonest: '2027-06-12' };
      const next = member('lettuce-hearting', '2027-06-10', '2027-08-20');
      return fitMix([corn, early, next]).get('lettuce-hearting');
    };
    expect(nextAfter('2027-06-20')).toMatchObject({ tight: false });
    expect(nextAfter('2027-07-20')).toMatchObject({ count: 1, tight: true });
  });

  it('copes with nobody, and with a guest that an undo gave a host of its own', () => {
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

  it('is its host, for as long as the two share their ground and stand there together', () => {
    expect(hostOf(squash, [beans, squash, corn])).toBe(corn);
    expect(hostOf(corn, [beans, squash, corn])).toBeUndefined();
    expect(hostOf(growing('leek', here), [corn])).toBeUndefined();
    // An undo can move one of them back without the other.
    const elsewhere = growing('sweetcorn', { ...here, bedId: 'other' });
    expect(hostOf(squash, [beans, squash, elsewhere])).toBeUndefined();
    // Beans need canes after all once the sweetcorn has blown over or was cleared.
    for (const over of [{ failed: true }, { actual: { clear: '2027-01-20' } }]) {
      const gone = growing('sweetcorn', { ...here, ...over });
      expect(hostOf(beans, [beans, squash, gone])).toBeUndefined();
    }
    // Nobody sowed it, and by now it is too late for that.
    expect(hostOf(on('2027-08-10', squash), [on('2027-08-10', corn)])).toBeUndefined();
    const garlic = growing('garlic', { ...among, methodId: 'autumn-sets' });
    expect(garlic.planting.plan.plantOut?.from.slice(0, 7)).toBe('2027-10');
    expect(hostOf(garlic, [corn])).toBeUndefined();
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
  it('lets beans and squash wait until the sweetcorn is about knee high', () => {
    const corn = growing('sweetcorn');
    const from = companyFrom('climbs', corn) as string;
    const planted = groundPeriod(corn.planting, corn.ctx)?.from as string;
    expect(from > planted).toBe(true);
    expect(companyFrom('covers', corn)).toBe(from);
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
    expect(companyFrom('covers', sown)).toBe('2027-06-10');
    expect(companyFrom('covers', growing('tomato'))).toBeNull();
    expect(companyFrom('under', growing('strawberry', { plan: {}, actual: {} }))).toBeNull();
    // Leeks go in with leaves on, and garlic without.
    const seedFrom = (id: string, methodId: Planting['methodId']) =>
      companyFrom('under', growing(id, { methodId, actual: { plantOut: '2027-02-20' } }));
    expect(seedFrom('leek', 'indoor-sow')).toBe('2027-03-06');
    expect(seedFrom('garlic', 'sets')).toBe('2027-03-27');
  });

  /** The kind of job to start a crop among another, on each day of a summer. Null when there is none. */
  const startJobs = (guest: Grower, host: Grower) =>
    Array.from({ length: 100 }, (_, i) => {
      const [now, main] = [guest, host].map((g) => on(addDays('2027-05-15', i), g)) as [
        Grower,
        Grower,
      ];
      const jobs = tasksForPlanting(now.planting, { ...now.ctx, company: companyOf(now, main) });
      const job = jobs.find((t) => ['wait', 'sow-direct', 'plant-out'].includes(t.kind));
      return job && job.window.from <= now.ctx.today ? job.kind : null;
    });

  it.each([
    ['sown in place on 22 May', 'direct-sow', { sowDirect: '2027-05-22' }],
    ['sown in place on 9 June', 'direct-sow', { sowDirect: '2027-06-09' }],
    ['planted out on 20 May', 'indoor-sow', { sowIndoors: '2027-04-20', plantOut: '2027-05-20' }],
    ['planted out on 18 June', 'indoor-sow', { sowIndoors: '2027-05-18', plantOut: '2027-06-18' }],
  ] as const)(
    'leaves at least a week for it below sweetcorn that was %s',
    (_, methodId, actual) => {
      const corn = growing('sweetcorn', { methodId, actual });
      for (const id of ['climbing-french-bean', 'runner-bean', 'winter-squash']) {
        const { sowIndoors } = growing(id, { methodId: 'indoor-sow' }).planting.plan;
        const inPots = begun(id, 'indoor-sow', sowIndoors?.from as string);
        // As a file with records has it: sown, and never planned.
        const noted = { ...inPots, planting: { ...inPots.planting, plan: {} } };
        for (const guest of [growing(id, { methodId: 'direct-sow' }), inPots, noted]) {
          const kinds = startJobs(guest, corn);
          const isOpen = kinds.map((kind) => kind !== null && kind !== 'wait');
          expect(isOpen.filter(Boolean).length).toBeGreaterThanOrEqual(7);
          // Once it need not wait any longer, it never has to again.
          expect(kinds.lastIndexOf('wait')).toBeLessThan(isOpen.indexOf(true));
        }
      }
    },
  );

  it('says so when the sweetcorn is late, or too late for the crop', () => {
    const corn = begun('sweetcorn', 'direct-sow', '2027-06-05');
    const beans = growing('climbing-french-bean', { methodId: 'direct-sow' });
    const late = companyOf(beans, corn);
    expect(late.from).toBe('2027-06-24');
    expect(late.ready && late.ready > '2027-07-10').toBe(true);
    expect(said(beans, corn)[0]).toBe('Give the sweetcorn a head start, until about late Jun');
    const [job] = tasksForPlanting(beans.planting, {
      ...on('2027-06-25', beans).ctx,
      company: late,
    });
    expect(job?.kind).toBe('sow-direct');
    expect(job?.reasons[0]).toEqual({
      kind: 'text',
      text: 'The main crop is still small, but any later would be too late for them',
    });
    // Squash can be sown until early June, and there is no sweetcorn before then.
    const squash = growing('winter-squash', { methodId: 'direct-sow' });
    expect(companyOf(squash, corn).from).toBeNull();
    expect(said(squash, corn)[0]).toBe('They tend to swamp the sweetcorn');
  });

  it('says why to wait, and gives no jobs about canes to beans that need none', () => {
    const corn = growing('sweetcorn');
    const soon = { sowDirect: { from: '2027-05-26', to: '2027-06-09' } };
    const beans = growing('climbing-french-bean', { methodId: 'direct-sow', plan: soon });
    expect(said(beans, corn)).toEqual([
      'Wait for the sweetcorn to be 30 cm tall, about early Jun',
      'They climb the sweetcorn, so they need no canes',
    ]);
    // Once they are up there is nothing to wait for.
    const up = { ...beans, planting: { ...beans.planting, actual: { sowDirect: '2027-05-20' } } };
    expect(said(up, corn)).toEqual(['They climb the sweetcorn, so they need no canes']);
    const company = companyOf(beans, corn);
    const jobs = (date: string) =>
      tasksForPlanting(beans.planting, { ...beans.ctx, today: date, company });
    expect(jobs('2027-05-30')[0]).toMatchObject({ kind: 'wait', reasons: [{ fact: 'too-soon' }] });
    expect(jobs('2027-06-30')[0]).toMatchObject({ kind: 'sow-direct' });

    const runners = growing('runner-bean');
    const about = (tasks: ReturnType<typeof tasksForPlanting>) => tasks.map((t) => t.title);
    expect(about(tasksForPlanting(runners.planting, runners.ctx))).toEqual(
      expect.arrayContaining([
        'Put up a double row of canes',
        'Clear the runner beans and take down the canes',
      ]),
    );
    const shared = { ...runners.ctx, company: companyOf(runners, corn) };
    expect(about(tasksForPlanting(runners.planting, shared)).join()).not.toMatch(/canes/);
  });
});

describe('what two crops do for each other', () => {
  it('tells quick crops from ones that end up in the way', () => {
    const parsnips = growing('parsnip');
    expect(said(growing('radish'), parsnips)).toEqual([
      'Picked by about late May, before they are in the way of the parsnips',
    ]);
    expect(said(growing('beetroot'), parsnips)).toEqual([
      'In the way of the parsnips from about late Jun',
    ]);
    // Leeks leave room for a row of carrots.
    expect(said(growing('carrot'), growing('leek'))).toEqual([]);
  });

  it('does not call a crop picked that goes on for months', () => {
    expect(said(growing('perpetual-spinach'), growing('sweetcorn'))).toEqual([
      'In the shade of the sweetcorn from about early Jul',
    ]);
    expect(said(growing('chard'), growing('purple-sprouting-broccoli'))[0]).toMatch(/^In the way/);
  });

  it('warns of a quick crop that comes too late, also of one that is known to do well', () => {
    const radish = begun('radish', 'direct-sow', '2027-07-01');
    // They have been in the way of each other from the first day, so there is no other to name.
    expect(said(radish, growing('parsnip'))).toEqual(['In the way of the parsnips']);
  });

  it('says nothing of a host that is out before it takes the light or the room', () => {
    // Its leaves close over the rows at about the time when garlic is lifted.
    const kale = growing('kale', { plan: {}, actual: { plantOut: '2027-06-10' } });
    const among = (methodId: Planting['methodId'], plantOut: string) =>
      said(kale, growing('garlic', { methodId, plan: {}, actual: { plantOut } }));
    expect(among('autumn-sets', '2026-10-20')).toEqual([]);
    expect(among('sets', '2027-02-20')[0]).toMatch(/^In the way of the garlic from about /);
    // Nobody has noted yet that the sweetcorn is out.
    const corn = growing('sweetcorn', { actual: { sowIndoors: '2027-04-20' } });
    const lettuce = begun('lettuce-loose-leaf', 'direct-sow', '2027-10-01');
    expect(said(on('2027-10-01', lettuce), on('2027-10-01', corn))).toEqual([]);
  });

  it('goes by the seasons of a crop that stays', () => {
    const old = { plan: {}, actual: {} };
    const artichokes = growing('jerusalem-artichoke', old);
    expect(said(growing('radish'), artichokes)[0]).toMatch(/^Picked by about late May/);
    expect(said(growing('beetroot'), artichokes)).toEqual([
      'In the shade of the Jerusalem artichokes from about early Jun',
    ]);
    expect(said(growing('beetroot'), growing('chives', old))).toEqual(['In the way of the chives']);
    // In their first year there is room round them.
    const young = growing('chives', { plan: {}, actual: { plantOut: '2027-04-10' } });
    expect(said(growing('beetroot'), young)[0]).toMatch(/^Picked by about /);
  });

  it('knows who likes shade', () => {
    const corn = growing('sweetcorn');
    const [shade, cover] = said(growing('courgette'), growing('runner-bean'));
    expect(shade).toMatch(/^In the shade of the runner beans from about /);
    expect(cover).toMatch(/^Their leaves cover the soil below the runner beans/);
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

  it('say what one does for the other where that does not follow from how they grow', () => {
    const whyOf = (host: string) =>
      Object.fromEntries(guestsFor(host).map(({ cropId, why }) => [cropId, why]));
    expect(whyOf('runner-bean')['french-marigold']).toBe(
      'Their smell may help to keep aphids away.',
    );
    expect(whyOf('sweetcorn')['climbing-french-bean']).toBeUndefined();
  });

  it('come with what to know before starting, where there is anything', () => {
    const sisters = ['climbing-french-bean', 'winter-squash'];
    const three = /^With climbing beans and squash these are the three/;
    expect(noteFor('sweetcorn', sisters)).toMatch(three);
    expect(noteFor('sweetcorn', ['lettuce-hearting', 'winter-squash'])).toMatch(three);
    // It is no use when it is too late for both of them.
    expect(noteFor('sweetcorn', ['lettuce-hearting'])).toBeUndefined();
    expect(noteFor('parsnip', ['radish'])).toBeUndefined();
    for (const { note } of GOOD_TOGETHER) if (note) expect(note.source).toMatch(/^https:\/\//);
  });

  it('can be found from either side', () => {
    expect(guestsFor('sweetcorn').map((p) => p.cropId)).toEqual([
      'climbing-french-bean',
      'winter-squash',
      'pumpkin',
      'lettuce-loose-leaf',
      'lettuce-hearting',
    ]);
    const hosts = hostsFor('radish').map((p) => p.cropId);
    expect(hosts).toEqual(expect.arrayContaining(['parsnip', 'brussels-sprouts', 'courgette']));
    expect(guestsFor('rhubarb')).toEqual([]);
    expect(goWellTogether('sweetcorn', 'runner-bean')).toBe(false);
    expect(goWellTogether('parsnip', 'radish')).toBe(true);
    expect(goWellTogether('parsnip', 'radish', 'season')).toBe(false);
  });

  it('are not in the way of each other at their usual times', () => {
    for (const { hosts, guests, how } of GOOD_TOGETHER) {
      for (const [host, guest] of hosts.flatMap((h) => guests.map((g) => [h, g] as const))) {
        const { reasons } = companyOf(growing(guest), growing(host));
        const facts = reasons.map((r) => r.fact);
        const warnings = reasons.filter((r) => isWarning(r) && r.fact !== 'too-soon');
        expect([host, guest, warnings]).toEqual([host, guest, []]);
        // The quick ones are out in time by their own dates, and not because the table says so.
        if (how === 'quick') expect([host, guest, facts]).toEqual([host, guest, ['in-time']]);
      }
    }
  });
});
