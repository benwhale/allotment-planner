import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { addDays, daysBetween } from '../dates';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  Planting,
  StageKey,
  Variety,
} from '../types';
import {
  canWaitUntil,
  cropsBeforeFrost,
  dayOfGrowth,
  editWindow,
  expectationOf,
  frostUnderCover,
  type GapPlan,
  groundPeriod,
  growthOn,
  isRoughly,
  isSeasonTooShort,
  lastStartDate,
  logStage,
  mostSowings,
  nextPlan,
  type Plan,
  planForGap,
  planFrom,
  reflow,
  resetWindow,
  resolveMethod,
  type ScheduleContext,
  type Scheduled,
  seasonYearOf,
  statusOf,
  successionPlan,
  withHarvests,
} from '.';
import { frostInYear, weeksWindow } from './anchors';
import { type CropChoice, methodOf, transplantAgeDays } from './crop';
import {
  aPlanting,
  colder,
  firstEarlyPotato,
  frost,
  garlic,
  kale,
  leek,
  lettuce,
  parsnip,
  phacelia,
  rhubarb,
  runnerBean,
  rye,
  sproutingBroccoli,
  strawberry,
  tomato,
} from './test-crops';

const choice = (crop: typeof tomato, variety?: Variety, id = crop.methods[0]?.id): CropChoice => ({
  crop,
  variety,
  method: methodOf(crop, id ?? 'direct-sow'),
});
const day = (date: string) => ({ from: date, to: date });
/** A mild coast, where the last frost is over in early March and the first comes at Christmas. */
const mild: FrostDates = {
  ...frost,
  lastMedian: '2027-02-20',
  lastSafe: '2027-03-01',
  lastGrassSafe: '2027-03-10',
  firstSafe: '2027-12-24',
  firstMedian: '2028-01-20',
};

describe('dates for a way of growing', () => {
  it('takes a tomato from sowing to clearing in order, waiting for the frost', () => {
    const plan = resolveMethod(choice(tomato), frost, 2027);
    expect(plan).toEqual({
      sowIndoors: { from: '2027-03-20', to: '2027-04-03' },
      prickOut: { from: '2027-04-03', to: '2027-04-27' },
      hardenOff: { from: '2027-05-08', to: '2027-05-22' },
      plantOut: { from: '2027-05-22', to: '2027-06-05' },
      firstHarvest: { from: '2027-07-21', to: '2027-08-29' },
      // Ninety days of picking would run past the first frost.
      lastHarvest: { from: '2027-10-15', to: '2027-10-15' },
      clear: { from: '2027-10-15', to: '2027-10-22' },
    });
    const lead = daysBetween(plan.hardenOff?.from ?? '', plan.plantOut?.from ?? '');
    expect(lead).toBeGreaterThanOrEqual(10);
    expect(lead).toBeLessThanOrEqual(14);
    expect(daysBetween(frost.lastSafe, plan.plantOut?.from ?? '')).toBeGreaterThanOrEqual(0);
  });

  it('never plants a tender crop out before the ground frosts are over', () => {
    const [method] = tomato.methods;
    const eager = { ...tomato, methods: [{ ...method, plantOutWeeks: [-2, 3] }] } as typeof tomato;
    expect(resolveMethod(choice(eager), frost, 2027).plantOut?.from).toBe(frost.lastGrassSafe);
    expect(nextPlan(choice(eager), frost, '2027-01-01').plantOut?.from).toBe(frost.lastGrassSafe);
  });

  it('moves spring sowings with the last frost, and leaves garlic alone', () => {
    const later = resolveMethod(choice(parsnip), colder(14), 2027);
    expect(later.sowDirect?.from).toBe('2027-03-20');
    expect(resolveMethod(choice(garlic), colder(14), 2026)).toEqual(
      resolveMethod(choice(garlic), frost, 2026),
    );
  });

  it('sows for autumn earlier where the first frost comes earlier', () => {
    const autumn = {
      ...methodOf(parsnip, 'direct-sow'),
      anchor: 'first-frost' as const,
      frostShift: 'against-frost' as const,
    };
    expect(weeksWindow(autumn, [-10, -8], frost, 2027).from).toBe('2027-08-06');
    expect(weeksWindow(autumn, [-10, -8], colder(14), 2027).from).toBe('2027-07-23');
  });

  it('gives a crop under cover a longer season', () => {
    const tunnel = resolveMethod(choice(tomato), frostUnderCover(frost, 'polytunnel'), 2027);
    expect(tunnel.plantOut?.from).toBe('2027-04-24');
    // Ninety days of picking, which the frost outside would have cut short.
    expect(tunnel.lastHarvest?.to).toBe('2027-10-30');
    expect(frostUnderCover(frost, 'mesh')).toBe(frost);
  });

  it('uses frost dates from any year, also when the first frost falls after new year', () => {
    const mildest = { ...frost, firstSafe: '2027-12-20', firstMedian: '2028-01-08' };
    expect(frostInYear(mildest, 2030)).toMatchObject({
      lastGrassSafe: '2030-05-15',
      firstSafe: '2030-12-20',
      firstMedian: '2031-01-08',
    });
  });

  it('lets the season decide when garlic and sprouting broccoli are ready', () => {
    const early = nextPlan(choice(garlic), frost, '2026-10-20');
    const late = nextPlan(choice(garlic), frost, '2026-12-10');
    expect(early.firstHarvest).toEqual(late.firstHarvest);
    expect(early.firstHarvest?.from).toBe('2027-06-10');
    expect(early.lastHarvest?.to).toBe('2027-07-15');
    expect(seasonYearOf(early)).toBe(2027);

    const plan = resolveMethod(choice(sproutingBroccoli), frost, 2027);
    expect(plan.firstHarvest?.from).toBe('2028-02-15');
    expect(seasonYearOf(plan)).toBe(2028);
    const lateVariety: Variety = { id: 'late', name: 'Late', harvestDates: ['04-01', '05-20'] };
    const latest = resolveMethod(choice(sproutingBroccoli, lateVariety), frost, 2027);
    expect(latest.firstHarvest?.from).toBe('2028-04-01');
    expect(latest.lastHarvest?.to).toBe('2028-05-20');
  });

  it('goes by the season of a quicker way of growing, whatever the days of the crop say', () => {
    // Autumn garlic takes 230 days or more. In spring it is in the ground for five months.
    const plan = nextPlan(choice(garlic, undefined, 'sets'), frost, '2027-01-05');
    expect(plan.plantOut?.from).toBe('2027-02-01');
    expect(plan.firstHarvest?.from).toBe('2027-07-15');
  });

  it('does not take a crop that stands the winter to be ready the same spring', () => {
    const sown = nextPlan(choice(sproutingBroccoli), mild, '2027-02-10');
    expect(sown.sowIndoors?.from).toBe('2027-02-10');
    expect(sown.firstHarvest?.from).toBe('2028-02-15');
  });

  it('plants out in the season that a sowing at new year belongs to', () => {
    const plan = nextPlan(choice(leek), mild, '2026-12-15');
    expect(plan.sowIndoors?.from).toBe('2026-12-15');
    expect(plan.plantOut?.from).toBe('2027-03-24');
  });

  it('says when frost leaves no time for a crop, and plans the first week worth a try', () => {
    const [method] = runnerBean.methods as [CropMethod];
    const slow = choice({ ...runnerBean, methods: [{ ...method, lastSowWeeks: -16 }] });
    expect(isSeasonTooShort(slow, frost, 2027)).toBe(false);
    const valley = colder(28);
    expect(isSeasonTooShort(slow, valley, 2027)).toBe(true);
    const week = { from: '2027-06-12', to: '2027-06-18' };
    expect(resolveMethod(slow, valley, 2027).sowDirect).toEqual(week);
    expect(nextPlan(slow, valley, '2027-01-01').sowDirect).toEqual(week);
    expect(nextPlan(slow, valley, '2027-06-19').sowDirect?.from).toBe('2028-06-12');
  });

  it('guesses autumn for a custom crop that is planted in autumn', () => {
    const [autumn] = garlic.methods as [CropMethod];
    const { sowDates: _, harvestDates: __, ...bare } = autumn;
    const plan = nextPlan(choice({ ...garlic, methods: [bare] }), frost, '2027-01-05');
    expect(plan.plantOut?.from).toBe('2027-10-01'); // two weeks before the first frost
    expect(plan.firstHarvest?.from).toBe(addDays('2027-10-01', 230));
  });

  it("puts a variety's days to maturity before the crop's", () => {
    const quick: Variety = { id: 'quick', name: 'Quick', daysToMaturity: [50, 60] };
    const plan = resolveMethod(choice(tomato, quick), frost, 2027);
    expect(plan.firstHarvest?.from).toBe('2027-07-11');
  });

  it("moves a method's own days by as much as the variety differs from the crop", () => {
    const method: CropMethod = { ...methodOf(tomato, 'indoor-sow'), daysToMaturity: [100, 120] };
    const first = (variety?: Variety) =>
      resolveMethod({ crop: tomato, variety, method }, frost, 2027).firstHarvest?.from;
    expect(first()).toBe(addDays('2027-05-22', 100));
    // Ten days quicker than other tomatoes.
    const quick: Variety = { id: 'quick', name: 'Quick', daysToMaturity: [50, 60] };
    expect(first(quick)).toBe(addDays('2027-05-22', 90));
  });

  it('counts from planting when nothing was sown here', () => {
    const plants = { ...methodOf(leek, 'indoor-sow'), id: 'plants' as const };
    const start = { from: '2027-06-01', to: '2027-06-10' };
    const plan = planFrom({ crop: leek, method: plants }, start, frost);
    expect(plan).not.toHaveProperty('sowIndoors');
    expect(plan.firstHarvest?.from).toBe(addDays('2027-06-01', 170));
  });

  it('gives a perennial time to settle before its first harvest', () => {
    const plan = nextPlan(choice(rhubarb), frost, '2026-12-23');
    // Planted at Christmas, in the window that opened in November.
    expect(plan.plantOut?.from).toBe('2026-12-23');
    expect(plan.firstHarvest).toEqual({ from: '2028-04-01', to: '2028-07-15' });
    expect(plan.clear).toBeUndefined();
  });

  it('does not have a herb cut before it is planted, or in its first weeks', () => {
    const method: CropMethod = {
      id: 'plants',
      label: 'Plant out',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['03-15', '06-30'],
    };
    const mint = {
      ...rhubarb,
      methods: [method],
      perennial: {
        harvestWindows: [['05-01', '10-31'] as [string, string]],
        yearsToFirstHarvest: 0,
        yearlyCare: [],
      },
    };
    const first = (from: string) => nextPlan(choice(mint), frost, from).firstHarvest;
    expect(first('2027-03-15')).toEqual({ from: '2027-05-14', to: '2027-10-31' });
    expect(first('2027-06-20')).toEqual({ from: '2027-08-19', to: '2027-10-31' });
  });

  it('has frost end a tender crop that is sown too late to give anything', () => {
    const beans = choice(runnerBean);
    const sown = (date: string) => planFrom(beans, day(date), frost);
    expect(sown('2027-07-20').firstHarvest).toEqual({ from: '2027-10-08', to: '2027-10-15' });
    const hopeless = sown('2027-08-10');
    expect(hopeless.firstHarvest).toEqual(day('2027-10-15'));
    expect(hopeless.clear?.to).toBe('2027-10-22');
    expect(cropsBeforeFrost(beans, hopeless, frost)).toBe(false);
  });

  it('ends a green manure by cutting it down', () => {
    const plan = nextPlan(choice(phacelia), frost, '2027-04-10');
    expect(Object.keys(plan)).toEqual(['sowDirect', 'clear']);
    expect(plan.clear?.from).toBe(addDays('2027-04-10', 60));
    // Rye stands the winter, however soon it was sown.
    expect(nextPlan(choice(rye), frost, '2027-08-15').clear).toEqual({
      from: '2028-03-01',
      to: '2028-04-15',
    });
  });
});

describe('the next chance to grow something', () => {
  it('plans for next spring at Christmas', () => {
    expect(nextPlan(choice(tomato), frost, '2026-12-23').sowIndoors).toEqual({
      from: '2027-03-20',
      to: '2027-04-03',
    });
  });

  it('takes a fortnight out of a window that lasts for months', () => {
    expect(nextPlan(choice(lettuce), frost, '2027-01-01').sowDirect).toEqual({
      from: '2027-03-27',
      to: '2027-04-10',
    });
    expect(nextPlan(choice(lettuce), frost, '2027-05-20').sowDirect).toEqual({
      from: '2027-05-20',
      to: '2027-06-03',
    });
  });

  it('starts today when the window is open, and waits a year when it has closed', () => {
    expect(nextPlan(choice(parsnip), frost, '2027-04-20').sowDirect).toEqual({
      from: '2027-04-20',
      to: '2027-05-01',
    });
    expect(nextPlan(choice(parsnip), frost, '2027-05-02').sowDirect?.from).toBe('2028-03-06');
  });
});

describe('repeat sowings', () => {
  it('sows lettuce every fortnight and stops at the last viable date', () => {
    const run = successionPlan(choice(lettuce), frost, { firstSow: '2027-04-10' });
    expect(run.intervalDays).toBe(14);
    expect(run.lastSowDate).toBe(lastStartDate(choice(lettuce), frost, 2027));
    expect(run.lastSowDate).toBe('2027-08-06'); // ten weeks before the first frost
    expect(run.sowings.map((s) => s.date)).toEqual([
      '2027-04-10',
      '2027-04-24',
      '2027-05-08',
      '2027-05-22',
      '2027-06-05',
      '2027-06-19',
      '2027-07-03',
      '2027-07-17',
      '2027-07-31',
    ]);
    expect(run.stoppedBySeason).toBe(true);
    expect(run.sowings[3]?.plan.sowDirect).toEqual({ from: '2027-05-22', to: '2027-05-28' });
  });

  it('waits for the season after a first sowing that is too early', () => {
    const run = successionPlan(choice(lettuce), frost, { firstSow: '2027-01-10', count: 3 });
    expect(run.sowings.map((s) => s.date)).toEqual(['2027-01-10', '2027-03-27', '2027-04-10']);
  });

  it('carries on over new year where the season opens in December', () => {
    const mild = frostUnderCover(colder(-60), 'polytunnel');
    const spring = lettuce.methods.find((m) => m.id === 'indoor-sow') as CropMethod;
    const run = successionPlan({ crop: lettuce, method: spring }, mild, {
      firstSow: '2026-12-20',
      count: 4,
    });
    expect(run.sowings.map((s) => s.date)).toEqual([
      '2026-12-20',
      '2027-01-03',
      '2027-01-17',
      '2027-01-31',
    ]);
  });

  it('makes as many as asked when they fit', () => {
    const run = successionPlan(choice(lettuce), frost, {
      firstSow: '2027-04-10',
      count: 4,
      intervalDays: 21,
    });
    expect(run.sowings).toHaveLength(4);
    expect(run.sowings.at(-1)?.date).toBe('2027-06-12');
    expect(run.stoppedBySeason).toBe(false);
  });

  it('does not repeat a tender crop that the frost would catch', () => {
    const run = successionPlan(choice(runnerBean), frost, {
      firstSow: '2027-05-20',
      count: 6,
      intervalDays: 14,
    });
    // Sowing after 19 June is past this crop's window.
    expect(run.sowings.map((s) => s.date)).toEqual(['2027-05-20', '2027-06-03', '2027-06-17']);
  });

  it('says how many sowings are worth offering, whatever the interval', () => {
    const most = (crop: typeof lettuce, first: string, every: number) =>
      mostSowings(choice(crop), frost, first, every).length;
    expect(most(lettuce, '2027-04-10', 14)).toBe(9);
    expect(most(lettuce, '2027-04-10', 28)).toBe(5);
    expect(most(lettuce, '2027-04-10', 3)).toBe(12); // never more than a dozen
    expect(most(runnerBean, '2027-05-20', 14)).toBe(3);
    expect(most(lettuce, '2027-08-20', 14)).toBe(1); // too late, but the first one is their choice
  });
});

describe('following one crop with another', () => {
  const today = '2027-01-05';
  const potatoes = aPlanting(firstEarlyPotato);
  const ground = groundPeriod(potatoes, { crop: firstEarlyPotato, frost, today });

  it('raises leeks to be ready when the first early potatoes come out', () => {
    const { until, soonest } = ground as { until: string; soonest: string };
    // The middle of the clearing window, or a week after the crop is ready if it is all lifted.
    expect([soonest, until]).toEqual(['2027-07-11', '2027-07-21']);
    const lifted = '2027-07-05';
    const fit = planForGap(choice(leek), frost, { from: lifted, to: null }, today);
    // Ten weeks before the ground is free is 26 April.
    expect(fit?.plan.sowIndoors?.from).toBe('2027-04-26');
    expect(fit?.plan.plantOut?.from).toBe(lifted);
    expect(fit).toMatchObject({ idleDays: 0, holdDays: 0, overrunDays: 0, clearBy: null });
  });

  it('goes by how long the crop says its plants can wait, and the last day for planting them', () => {
    // Sowing leeks closes on 17 April, ten weeks before 26 June.
    const gapFrom = (from: string, over: Partial<CropMethod>) => {
      const method = { ...(leek.methods[0] as CropMethod), ...over };
      return planForGap({ crop: leek, method }, frost, { from, to: '2028-03-01' }, today);
    };
    const waits = gapFrom('2027-07-20', {});
    expect(waits?.plan.plantOut?.from).toBe('2027-07-20');
    expect(waits?.holdDays).toBeGreaterThan(7);
    expect(gapFrom('2027-07-20', { holdDaysMax: 0 })).toBeNull();
    expect(gapFrom('2027-07-20', { lastPlantDate: '07-15' })).toBeNull();
    expect(gapFrom('2027-07-10', { lastPlantDate: '07-15' })?.plan.plantOut).toEqual({
      from: '2027-07-10',
      to: '2027-07-15',
    });
  });

  it('hurries the crop before only when nothing would fit after it otherwise', () => {
    const { until, soonest } = ground as { until: string; soonest: string };
    const gap = { from: until, soonest, to: null };
    expect(planForGap(choice(leek), frost, gap, today)?.clearBy).toBeNull();
    // Kale has to be sown by mid June and planted by the end of July.
    const late = { from: '2027-09-20', soonest: '2027-07-20', to: '2028-04-30' };
    const fit = planForGap(choice(kale), frost, late, today);
    expect(fit).toMatchObject({ clearBy: '2027-07-20', idleDays: 0 });
    expect(fit?.plan.plantOut?.from).toBe('2027-07-20');
    // Without that, it could only go in next year.
    expect(planForGap(choice(kale), frost, { ...late, soonest: null }, today)).toBeNull();
  });

  it('holds young plants in pots when sowing closes before the ideal day', () => {
    const fit = planForGap(choice(leek), frost, { from: '2027-07-20', to: null }, '2027-01-05');
    expect(fit?.plan.sowIndoors?.to).toBe('2027-05-01');
    expect(fit?.plan.plantOut?.from).toBe('2027-07-20');
    expect(fit?.holdDays).toBe(daysBetween(addDays('2027-05-01', 70), '2027-07-20'));
    // Five weeks more is as long as leeks can wait. After that the ground is for something else.
    const late = planForGap(choice(leek), frost, { from: '2027-08-20', to: null }, '2027-01-05');
    expect(late?.plan.plantOut?.from).toBe('2028-05-29');
  });

  it('says how far a crop outstays a gap, and refuses one it cannot fill', () => {
    const gap = { from: '2027-07-10', to: '2027-10-15' };
    const short = planForGap(choice(lettuce), frost, gap, '2027-07-01');
    expect(short?.plan.sowDirect?.from).toBe('2027-07-10');
    expect(short?.overrunDays).toBeGreaterThan(0);
    const tiny = { from: '2027-07-10', to: '2027-08-01' };
    expect(planForGap(choice(lettuce), frost, tiny, '2027-07-01')).toBeNull();
    // Rhubarb never leaves.
    const forever = { from: '2026-12-01', to: '2029-12-01' };
    expect(planForGap(choice(rhubarb), frost, forever, '2026-12-01')?.overrunDays).toBe(Infinity);
  });
});

describe('what really happened', () => {
  const at = (today: string) => ({ crop: tomato, frost, today });

  it('changes nothing while everything is on time', () => {
    const planting = aPlanting(tomato);
    expect(reflow(planting, at('2027-01-05'))).toEqual(planting.plan);
    expect(expectationOf(planting, at('2027-01-05')).driftDays).toBe(0);
  });

  it('moves later stages when a sowing is late', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-04-13' } });
    const e = expectationOf(planting, at('2027-04-13'));
    // Ten days after the window closed. They are eight weeks old on 8 June.
    expect(e.get('plantOut')?.expected).toEqual({ from: '2027-06-08', to: '2027-06-15' });
    expect(e.get('hardenOff')?.expected.from).toBe('2027-05-25');
    expect(e.get('firstHarvest')?.expected).toEqual({ from: '2027-08-07', to: '2027-09-08' });
    expect(e.driftDays).toBe(10);
    expect(e.next?.stage).toBe('prickOut');
    // Still picked until the frost.
    expect(e.get('lastHarvest')?.expected.to).toBe('2027-10-15');
  });

  it('waits for seedlings to be old enough, on whatever day of the window they were sown', () => {
    const plan = nextPlan(choice(kale), frost, '2027-01-01');
    expect(plan).toMatchObject({
      sowIndoors: { from: '2027-04-24', to: '2027-05-08' },
      hardenOff: { from: '2027-05-22', to: '2027-06-12' },
      plantOut: { from: '2027-05-29', to: '2027-06-19' },
    });
    const sown = (date: string) =>
      reflow(aPlanting(kale, { plan, actual: { sowIndoors: date } }), {
        crop: kale,
        frost,
        today: date,
      });
    expect(sown('2027-04-24').plantOut).toEqual(plan.plantOut);
    // Five weeks from the last day of the window, and hardened off for the last of them.
    expect(sown('2027-05-08').plantOut).toEqual({ from: '2027-06-12', to: '2027-06-19' });
    expect(sown('2027-05-08').hardenOff?.from).toBe('2027-06-05');
  });

  it('loses no more time than it has to when a sowing is late', () => {
    // Leeks sown in February wait for the end of May. Sown three weeks late, they still make it.
    const planting = aPlanting(leek, {
      plan: nextPlan(choice(leek), frost, '2027-01-01'),
      actual: { sowIndoors: '2027-03-20' },
    });
    const e = expectationOf(planting, { crop: leek, frost, today: '2027-03-20' });
    expect(e.get('plantOut')?.due).toEqual(planting.plan.plantOut);
    expect(e.driftDays).toBe(11); // half of the three weeks, because they no longer wait in pots
  });

  it('keeps to the planned day for planting out when the sowing was early', () => {
    const planting = aPlanting(kale, {
      plan: nextPlan(choice(kale), frost, '2027-05-20'),
      actual: { sowIndoors: '2027-05-10' },
    });
    expect(planting.plan.plantOut?.from).toBe('2027-06-24');
    const { plantOut } = reflow(planting, { crop: kale, frost, today: '2027-05-10' });
    expect(plantOut).toEqual(planting.plan.plantOut);
  });

  it('leaves the dates that the user chose alone while they can be kept', () => {
    const own = {
      firstHarvest: { from: '2027-10-01', to: '2027-10-10' },
      lastHarvest: { from: '2027-11-20', to: '2027-11-30' },
      clear: { from: '2027-12-05', to: '2027-12-12' },
    };
    const plan = { ...nextPlan(choice(parsnip), frost, '2027-04-01'), ...own };
    const pinned = (['firstHarvest', 'lastHarvest', 'clear'] as const).map((stage) => ({
      stage,
      sooner: 0,
    }));
    const sownOn = (sowDirect: string) => {
      const planting = aPlanting(parsnip, { plan, actual: { sowDirect } });
      return reflow({ ...planting, pinned }, { crop: parsnip, frost, today: sowDirect });
    };
    expect(plan.sowDirect).toEqual({ from: '2027-04-01', to: '2027-04-15' });
    for (const date of ['2027-03-23', '2027-04-01', '2027-04-24']) {
      expect(sownOn(date), date).toMatchObject(own);
    }
    // Sown on the 10th of May, they are not ready before the 7th of October. The rest still stays.
    expect(sownOn('2027-05-10')).toMatchObject({
      ...own,
      firstHarvest: { from: '2027-10-07', to: '2027-10-16' },
    });
  });

  it('puts the harvest back on its planned dates after an early sowing', () => {
    const plan = planFrom(choice(parsnip), day('2027-03-20'), frost);
    const planned = plan.firstHarvest as DateWindow;
    const planting = aPlanting(parsnip, { plan, actual: { sowDirect: '2027-03-06' } });
    const now = { crop: parsnip, frost, today: '2027-03-10' };
    expect(reflow(planting, now).firstHarvest?.from).toBe(addDays(planned.from, -14));
    const edited = { ...planting, ...editWindow(planting, 'firstHarvest', planned, now) };
    expect(reflow(edited, now).firstHarvest).toEqual(planned);
  });

  it('never sends plants to a bed before the crop in it is out, however early they were sown', () => {
    const today = '2027-01-05';
    const potatoes = aPlanting(firstEarlyPotato);
    const taken = groundPeriod(potatoes, { crop: firstEarlyPotato, frost, today });
    const { until, soonest } = taken as { until: string; soonest: string };
    for (const { method } of [choice(leek), choice(kale)]) {
      const crop = method === leek.methods[0] ? leek : kale;
      for (const from of [soonest, until]) {
        const gap = { from, to: null };
        const { plan, pinned } = planForGap({ crop, method }, frost, gap, today) as GapPlan;
        for (const daysEarly of [3, 14, 30]) {
          const sowIndoors = addDays(plan.sowIndoors?.from as string, -daysEarly);
          const next = { ...aPlanting(crop, { plan, actual: { sowIndoors } }), pinned };
          const period = groundPeriod(next, { crop, frost, today: sowIndoors });
          expect((period?.from ?? '') >= from, `${crop.id} sown ${sowIndoors}`).toBe(true);
        }
      }
    }
  });

  it('lets plants go out as young as the user planned', () => {
    const planned = aPlanting(kale, { plan: nextPlan(choice(kale), frost, '2027-01-01') });
    const ctx = { crop: kale, frost, today: '2027-05-08' };
    const sown = { ...planned, actual: { sowIndoors: '2027-05-08' } };
    const wanted = { from: '2027-05-29', to: '2027-06-01' };
    const dates = editWindow(sown, 'plantOut', wanted, ctx);
    expect(reflow({ ...sown, ...dates }, ctx).plantOut).toEqual(wanted);
  });

  it('does not bring planting out forward into the frost when a sowing is early', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-02-20' } });
    const e = expectationOf(planting, at('2027-02-20'));
    expect(e.get('plantOut')?.expected).toEqual(planting.plan.plantOut);
    expect(e.driftDays).toBe(0);
  });

  it('narrows the harvest once the planting date is known', () => {
    const planting = aPlanting(tomato, {
      actual: { sowIndoors: '2027-03-25', plantOut: '2027-05-29' },
    });
    const { firstHarvest } = reflow(planting, at('2027-05-29'));
    expect(firstHarvest).toEqual({
      from: addDays('2027-05-29', 60),
      to: addDays('2027-05-29', 85),
    });
  });

  it('calls nothing late while there is still time in the window', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-03-25' } });
    expect(expectationOf(planting, at('2027-06-01')).driftDays).toBe(0);
    const picked = { ...planting, actual: { ...planting.actual, firstHarvest: '2027-09-05' } };
    expect(expectationOf(picked, at('2027-09-06')).driftDays).toBe(7);
  });

  it('is worked out once for each planting, until something it goes by is different', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-03-25' } });
    const now = { ...at('2027-04-01'), crop: tomato };
    const first = expectationOf(planting, now);
    expect(expectationOf(planting, { ...now })).toBe(first);

    const due = (stage: StageKey, over: Partial<ScheduleContext> = {}) =>
      expectationOf(planting, { ...now, ...over }).get(stage)?.due.from as string;
    const [out, picked] = [due('plantOut'), due('firstHarvest')];
    expect(due('plantOut', { frost: colder(14) })).toBe(addDays(out, 14));
    expect(due('plantOut')).toBe(out);
    // A custom crop can be changed while its plantings stay as they are.
    const slower: [number, number] = [80, 105];
    expect(due('firstHarvest', { crop: { ...tomato, daysToMaturity: slower } })).toBe(
      addDays(picked, 20),
    );
    expect(due('firstHarvest')).toBe(picked);
    const variety = { id: 'late', name: 'Late', daysToMaturity: slower };
    expect(due('firstHarvest', { variety })).toBe(addDays(picked, 20));
    expect(expectationOf(planting, { ...now, today: '2027-08-20' }).next?.stage).toBe(
      'firstHarvest',
    );
    expect(expectationOf({ ...planting, actual: {} }, now).next?.stage).toBe('sowIndoors');
  });

  it('keeps an answer for what it was asked, whatever becomes of the question', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-03-25' } });
    const asked = at('2027-04-01');
    expect(expectationOf(planting, asked).next?.stage).toBe('prickOut');
    asked.today = '2027-08-20';
    expect(expectationOf(planting, asked).next?.stage).toBe('firstHarvest');
  });

  it('allows for the days that plants still need after a sowing late in its window', () => {
    const plan = nextPlan(choice(tomato), frost, '2027-01-01');
    const sown = aPlanting(tomato, { plan, actual: { sowIndoors: '2027-04-03' } });
    const driftWhenOut = (planting: Scheduled, plantOut: string) => {
      const out = { ...planting, actual: { ...planting.actual, plantOut } };
      return expectationOf(out, at(plantOut)).driftDays;
    };
    // They were to go out from 22 May, so a day soon after that is no change of plan.
    expect(driftWhenOut(sown, '2027-05-24')).toBe(0);
    // The week that was chosen is over by 5 June, but these plants were not ready for it.
    const chosen = { from: '2027-05-22', to: '2027-05-29' };
    const dates = editWindow({ ...sown, actual: {} }, 'plantOut', chosen, at('2027-01-01'));
    expect(driftWhenOut({ ...sown, ...dates }, '2027-06-05')).toBe(0);
  });

  it('takes plants that were raised to be in their bed when nobody logged it', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-03-25' } });
    const e = expectationOf(planting, at('2027-08-20'));
    expect(e.get('plantOut')).toMatchObject({ state: 'skipped', expected: { from: '2027-05-22' } });
    expect(e.next?.stage).toBe('firstHarvest');
    expect(groundPeriod(planting, at('2027-08-20'))?.from).toBe('2027-05-22');
  });

  it('gives part of the time back to a crop held up in its pots', () => {
    const planting = aPlanting(leek, {
      plan: nextPlan(choice(leek), frost, '2027-01-01'),
      actual: { sowIndoors: '2027-02-20', plantOut: '2027-07-02' },
    });
    const e = expectationOf(planting, { crop: leek, frost, today: '2027-07-02' });
    // Planted twenty days after the last day planned, so ten days late.
    expect(e.driftDays).toBe(10);
    // They were due out on 1 May and waited for 62 days: 170 days, and half of those again.
    expect(e.get('firstHarvest')?.expected.from).toBe(addDays('2027-02-20', 170 + 31));
  });

  it('never has a crop ready before it is in the ground', () => {
    const plan = nextPlan(choice(lettuce, undefined, 'indoor-sow'), frost, '2027-03-01');
    const waiting = aPlanting(lettuce, {
      methodId: 'indoor-sow',
      plan,
      actual: { sowIndoors: '2027-03-01', plantOut: '2027-07-01' },
    });
    const e = expectationOf(waiting, { crop: lettuce, frost, today: '2027-07-01' });
    expect(e.get('firstHarvest')?.expected.from).toBe('2027-07-22');
    // Nor one that the season brings on.
    const late = aPlanting(kale, { actual: { sowIndoors: '2027-06-10', plantOut: '2027-09-10' } });
    const { firstHarvest } = reflow(late, { crop: kale, frost, today: '2027-09-10' });
    expect(firstHarvest?.from).toBe('2027-09-22');
  });

  it('picks a crop started late in the same season, only later', () => {
    const planned = aPlanting(kale);
    expect(planned.plan.sowIndoors?.to).toBe('2027-06-12');
    const start = (sowIndoors: string) => {
      const planting = { ...planned, actual: { sowIndoors } };
      return reflow(planting, { crop: kale, frost, today: sowIndoors }).firstHarvest?.from;
    };
    expect(start('2027-06-12')).toBe('2027-09-01');
    expect(start('2027-06-20')).toBe('2027-09-01');
    expect(start('2027-07-20')).toBe('2027-09-18');
  });

  it('gives plants their full time to harden off when that starts late', () => {
    const actual = { sowIndoors: '2027-03-25', hardenOff: '2027-05-30' };
    const e = expectationOf(aPlanting(tomato, { actual }), at('2027-05-30'));
    expect(e.get('plantOut')?.due).toEqual({ from: '2027-06-13', to: '2027-06-20' });
    expect(e.driftDays).toBe(8);
  });

  it('gives the bed back when plants fail before they get there', () => {
    const actual = { sowIndoors: '2027-03-25' };
    const lost = aPlanting(tomato, { actual, failed: true });
    expect(groundPeriod(lost, at('2027-04-20'))).toBeNull();
    expect(groundPeriod(lost, at('2027-12-20'))).toBeNull();
    const eaten = { ...lost, actual: { ...actual, plantOut: '2027-05-29' } };
    expect(groundPeriod(eaten, at('2027-06-10'))?.until).toBe('2027-06-10');
  });

  it('takes no ground for plants that died in their pots, on the day that was noted', () => {
    const today = '2027-08-20';
    const died = (clear: string) =>
      groundPeriod(aPlanting(leek, { actual: { sowIndoors: '2027-03-01', clear }, failed: true }), {
        crop: leek,
        frost,
        today,
      });
    expect(died('2027-04-10')).toBeNull();
    // By then they had been taken to their bed, whether or not anybody said so.
    expect(died('2027-08-10')?.until).toBe('2027-08-10');
  });

  it('has everything planted in one season come into crop together', () => {
    const first = (plantOut: string) =>
      reflow(aPlanting(strawberry, { actual: { plantOut } }), {
        crop: strawberry,
        frost,
        today: plantOut,
      }).firstHarvest?.from;
    expect(first('2027-08-10')).toBe('2028-06-05');
    expect(first('2027-10-20')).toBe('2028-06-05');
    expect(first('2028-03-20')).toBe('2029-06-05');
  });

  it('knows until when a crop can wait to go into its bed', () => {
    const now = { crop: lettuce, frost, today: '2027-05-01' };
    const planned = (id: CropMethod['id']) => {
      const plan = nextPlan(choice(lettuce, undefined, id), frost, '2027-01-01');
      return aPlanting(lettuce, { methodId: id, plan });
    };
    const sown = planned('direct-sow');
    const last = (id: CropMethod['id']) =>
      lastStartDate(choice(lettuce, undefined, id), frost, 2027);
    expect(canWaitUntil(sown, now)).toBe(last('direct-sow'));
    // Plants in pots do not keep for as long as seed.
    const raised = planned('indoor-sow');
    const inPots = { ...raised, actual: { sowIndoors: raised.plan.sowIndoors?.from as string } };
    const due = expectationOf(inPots, now).get('plantOut')?.due.to as string;
    expect(canWaitUntil(inPots, now)).toBe(addDays(due, 21));
    expect(addDays(due, 21) < last('indoor-sow')).toBe(true);
    // One that is there, or that nobody planned a start for, has nothing to wait for.
    expect(canWaitUntil({ ...sown, actual: { sowDirect: '2027-04-20' } }, now)).toBeNull();
    expect(canWaitUntil({ ...sown, plan: {} }, now)).toBeNull();
  });

  it('pushes a job nobody has done along with today, but remembers when it was due', () => {
    const planting = aPlanting(parsnip, {
      plan: nextPlan(choice(parsnip), frost, '2027-03-06'),
    });
    const e = expectationOf(planting, { crop: parsnip, frost, today: '2027-04-10' });
    expect(e.get('sowDirect')).toMatchObject({
      state: 'next',
      due: { from: '2027-03-06', to: '2027-03-20' },
      expected: { from: '2027-04-10', to: '2027-04-10' },
    });
    expect(e.get('firstHarvest')?.expected.from).toBe(addDays('2027-04-10', 150));
    expect(e.lapsed).toBe(false);
  });

  it('gives up on a sowing once its season has gone', () => {
    const planting = aPlanting(parsnip);
    const ctx = { crop: parsnip, frost, today: '2027-08-01' };
    const e = expectationOf(planting, ctx);
    expect(e).toMatchObject({ lapsed: true, next: null });
    expect(groundPeriod(planting, ctx)).toBeNull();
  });

  it('closes a planting when its last harvest comes early', () => {
    const lifted = aPlanting(firstEarlyPotato, {
      actual: { plantOut: '2027-03-30', firstHarvest: '2027-06-20', lastHarvest: '2027-06-20' },
    });
    const ctx = { crop: firstEarlyPotato, frost, today: '2027-06-21' };
    expect(statusOf(lifted, ctx.today, firstEarlyPotato)).toBe('cleared');
    expect(groundPeriod(lifted, ctx)).toEqual({
      from: '2027-03-30',
      until: '2027-06-20',
      soonest: '2027-06-20',
    });
    expect(expectationOf(lifted, ctx).next).toBeNull();

    // Bean plants are still standing after the last picking.
    const beans = aPlanting(runnerBean, {
      actual: { sowDirect: '2027-05-20', lastHarvest: '2027-08-30' },
    });
    const e = expectationOf(beans, { crop: runnerBean, frost, today: '2027-09-01' });
    expect(statusOf(beans, '2027-09-01', runnerBean)).toBe('harvesting');
    expect(e.next).toMatchObject({
      stage: 'clear',
      expected: { from: '2027-08-30', to: '2027-09-06' },
    });
  });

  it('works out the rest when a start was never planned', () => {
    const bought = aPlanting(tomato, { plan: {}, actual: { plantOut: '2027-06-01' } });
    expect(reflow(bought, at('2027-06-01')).firstHarvest?.from).toBe(addDays('2027-06-01', 60));

    // Planned in modules, but sown straight in the bed.
    const direct = aPlanting(lettuce, {
      methodId: 'indoor-sow',
      actual: { sowDirect: '2027-05-01' },
    });
    const plan = reflow(direct, { crop: lettuce, frost, today: '2027-05-01' });
    expect(plan.plantOut).toBeUndefined();
    expect(plan.firstHarvest).toEqual({
      from: addDays('2027-05-01', 70),
      to: addDays('2027-05-01', 98),
    });
  });

  it('leaves a planting that was already growing alone', () => {
    const old = aPlanting(leek, { plan: {}, actual: {} });
    const e = expectationOf(old, { crop: leek, frost, today: '2026-12-23' });
    expect(e).toMatchObject({ established: true, lapsed: false, next: null });
    expect(statusOf(old, '2026-12-23')).toBe('planted-out');
    expect(groundPeriod(old, { crop: leek, frost, today: '2026-12-23' })).toEqual({
      from: null,
      until: null,
      soonest: null,
    });
  });

  it('takes the clearing of such a crop along when its harvest is moved past that', () => {
    const now = { crop: leek, frost, today: '2027-03-01' };
    const old = aPlanting(leek, { plan: {}, actual: {} });
    const april = { from: '2027-04-01', to: '2027-04-08' };
    const clearing = { ...old, ...editWindow(old, 'clear', april, now) };
    const may = { from: '2027-05-10', to: '2027-05-17' };
    const later = { ...clearing, ...editWindow(clearing, 'firstHarvest', may, now) };
    expect(reflow(later, now)).toEqual({ firstHarvest: may, clear: may });
    expect((groundPeriod(later, now)?.until as string) > may.from).toBe(true);
  });

  it('keeps an uncleared crop in its bed until someone says it is gone, or it must be', () => {
    const standing = aPlanting(parsnip, { actual: { sowDirect: '2027-03-20' } });
    const ctx = { crop: parsnip, frost, today: '2028-05-01' };
    expect(expectationOf(standing, ctx).gone).toBeNull();
    expect(groundPeriod(standing, ctx)?.until).toBe('2028-05-02');
    expect(groundPeriod({ ...standing, failed: true }, ctx)?.until).toBe('2028-01-12');
    const later = { ...ctx, today: '2028-07-01' };
    expect(expectationOf(standing, later).gone).toBe('2028-02-10');
    expect(groundPeriod(standing, later)?.until).toBe('2028-01-12');
  });

  it('moves the day that the user set for clearing when a few more are picked after it', () => {
    const chard = builtInCatalogue.crop('chard') as Crop;
    const ctx = { crop: chard, frost, today: '2027-09-20' };
    const row = aPlanting(chard, {
      ...{ methodId: 'direct-sow', plan: {} },
      actual: { sowDirect: '2027-05-01', firstHarvest: '2027-07-15' },
    });
    const day = '2027-09-15';
    const set = { ...row, ...editWindow(row, 'clear', { from: day, to: day }, ctx) };
    const picked = withHarvests(set, [{ plantingId: set.id, date: '2027-09-17' }]);
    const e = expectationOf(picked, ctx);
    expect(e.get('clear')?.due).toEqual({ from: '2027-09-17', to: '2027-09-17' });
    expect(e.again).toBeNull();
  });

  it('expects leaf beet that stood the winter to crop once more, until May', () => {
    const chard = builtInCatalogue.crop('chard') as Crop;
    const row = aPlanting(chard, {
      methodId: 'direct-sow',
      plan: {},
      actual: { sowDirect: '2027-05-01' },
    });
    const on = (today: string, over = {}) =>
      expectationOf({ ...row, ...over }, { crop: chard, frost, today });
    expect(on('2027-12-25').again).toEqual({ from: '2028-03-15', to: '2028-05-31' });
    expect([on('2028-06-30').gone, on('2028-08-01').gone]).toEqual([null, '2028-05-31']);
    // Whoever has cleared it, or has said when to, knows better.
    expect(on('2027-12-25', { actual: { ...row.actual, clear: '2027-12-20' } }).again).toBeNull();
    const clear = { from: '2027-11-01', to: '2027-11-10' };
    const plan = { sowDirect: { from: '2027-05-01', to: '2027-05-01' }, clear };
    expect(on('2027-12-25', { plan, pinned: [{ stage: 'clear', sooner: 0 }] }).again).toBeNull();
  });

  it('frees the bed when an established perennial is to be cleared', () => {
    const plan = { clear: { from: '2027-07-20', to: '2027-07-30' } };
    const old = aPlanting(strawberry, { plan, actual: {} });
    const ctx = { crop: strawberry, frost, today: '2027-01-05' };
    expect(groundPeriod(old, ctx)).toEqual({
      from: null,
      until: '2027-07-25',
      soonest: '2027-07-20',
    });
  });

  it('counts the first logged harvest as the first harvest', () => {
    const planting = aPlanting(tomato, { actual: { plantOut: '2027-05-29' } });
    const log = [
      { plantingId: 'p1', date: '2027-08-20' },
      { plantingId: 'p1', date: '2027-08-12' },
      { plantingId: 'other', date: '2027-07-01' },
    ];
    expect(withHarvests(planting, log).actual.firstHarvest).toBe('2027-08-12');
    expect(withHarvests(planting, [])).toBe(planting);
  });
});

describe('changing dates', () => {
  const ctx = { crop: tomato, frost, today: '2027-04-20' };
  /** While everything is still on time. */
  const early = { ...ctx, today: '2027-03-01' };

  it('comes out at the window the user chose, also after a late start', () => {
    const late = aPlanting(tomato, { actual: { sowIndoors: '2027-04-13' } });
    const wanted = { from: '2027-08-20', to: '2027-09-01' };
    const dates = editWindow(late, 'firstHarvest', wanted, ctx);
    expect(reflow({ ...late, ...dates }, ctx).firstHarvest).toEqual(wanted);
  });

  it('plans afresh, frost and all, when the start moves', () => {
    const planting = aPlanting(tomato);
    const { plan } = editWindow(planting, 'sowIndoors', day('2027-03-01'), ctx);
    expect(plan.sowIndoors).toEqual(day('2027-03-01'));
    expect(plan.plantOut?.from).toBe('2027-05-22');
  });

  it('carries later stages along', () => {
    const planting = aPlanting(tomato);
    const wanted = { from: '2027-06-01', to: '2027-06-15' };
    const { plan } = editWindow(planting, 'plantOut', wanted, early);
    expect(plan.firstHarvest).toEqual({ from: '2027-07-31', to: '2027-09-08' });
    expect(plan.sowIndoors).toEqual(planting.plan.sowIndoors);
  });

  it('puts back a harvest date that the user chose only when the crop cannot be ready', () => {
    const planned = aPlanting(tomato, { plan: nextPlan(choice(tomato), frost, '2027-01-01') });
    const harvestFor = (wanted: DateWindow, sown: string) => {
      const chosen = { ...planned, ...editWindow(planned, 'firstHarvest', wanted, early) };
      const done = reflow({ ...chosen, actual: { sowIndoors: sown } }, { ...ctx, today: sown });
      // It makes no difference whether a sowing is planned for a day or was done on it.
      const moved = { ...chosen, ...editWindow(chosen, 'sowIndoors', day(sown), early) };
      expect(reflow(moved, early).firstHarvest?.from).toBe(done.firstHarvest?.from);
      return done.firstHarvest;
    };
    expect(planned.plan.firstHarvest).toEqual({ from: '2027-07-21', to: '2027-08-29' });
    // Sown ten days late, they are ready from the 7th of August.
    expect(harvestFor(day('2027-08-20'), '2027-04-13')).toEqual(day('2027-08-20'));
    expect(harvestFor(day('2027-08-01'), '2027-04-13')).toEqual(day('2027-08-07'));
    // Someone who counts on having them four days sooner than the app thinks still gets that.
    const wanted = { from: '2027-07-17', to: '2027-08-25' };
    for (const early of ['2027-03-10', '2027-03-20'])
      expect(harvestFor(wanted, early)).toEqual(wanted);
    expect(harvestFor(wanted, '2027-04-03')).toEqual({ from: '2027-07-24', to: '2027-08-25' });
    expect(harvestFor(wanted, '2027-04-13')).toEqual({ from: '2027-08-03', to: '2027-09-04' });
  });

  it('forgets no date that the user chose, whatever is moved or logged after that', () => {
    const planned = aPlanting(parsnip, { plan: nextPlan(choice(parsnip), frost, '2027-01-01') });
    const start = planned.plan.sowDirect as DateWindow;
    const now = { crop: parsnip, frost, today: '2027-01-05' };
    const wanted = { from: '2027-09-05', to: '2027-09-20' };
    const chosen = { ...planned, ...editWindow(planned, 'firstHarvest', wanted, now) };
    // The sowing is put off for months, or until next year, and then moved back.
    for (const by of [80, 365]) {
      const later = day(addDays(start.from, by));
      const putOff = { ...chosen, ...editWindow(chosen, 'sowDirect', later, now) };
      expect((reflow(putOff, now).firstHarvest?.from ?? '') > wanted.from).toBe(true);
      const back = { ...putOff, ...editWindow(putOff, 'sowDirect', start, now) };
      expect(reflow(back, now)).toEqual(reflow(chosen, now));
    }
    // It was sown on time but not logged, so in late April it looks far too late. Then that is put right.
    const inApril = { ...now, today: '2027-04-25' };
    expect((reflow(chosen, inApril).firstHarvest?.from ?? '') > wanted.from).toBe(true);
    const clear = { from: '2027-12-01', to: '2027-12-08' };
    const cleared = { ...chosen, ...editWindow(chosen, 'clear', clear, inApril) };
    const logged = { ...cleared, actual: { sowDirect: start.from } };
    expect(reflow(logged, inApril)).toMatchObject({ firstHarvest: wanted, clear });
  });

  it('moves planting out, and hardening off with it', () => {
    const planned = aPlanting(tomato);
    const wanted = { from: '2027-06-12', to: '2027-06-19' };
    const { plan } = editWindow(planned, 'plantOut', wanted, early);
    expect(plan.hardenOff).toEqual({ from: '2027-05-29', to: '2027-06-05' });
    // Once they are hardening off, asking for sooner or later still means that.
    const actual = { sowIndoors: '2027-03-25', hardenOff: '2027-05-20' };
    for (const from of ['2027-05-28', '2027-06-12']) {
      const hardening = { ...planned, actual };
      const now = { ...ctx, today: '2027-05-21' };
      const moved = editWindow(hardening, 'plantOut', { from, to: '2027-06-19' }, now);
      expect(reflow({ ...hardening, ...moved }, now).plantOut?.from).toBe(from);
    }
  });

  it('tells plants that go out young from plants that were not hardened off for long', () => {
    const planned = aPlanting(tomato);
    const start = planned.plan.sowIndoors?.from;
    const wanted = { from: '2027-05-23', to: '2027-05-30' };
    // Eight weeks old by then, but put outside only three days before.
    const actual = { sowIndoors: '2027-03-25', hardenOff: '2027-05-20' };
    const cut = editWindow({ ...planned, actual }, 'plantOut', wanted, {
      ...ctx,
      today: '2027-05-21',
    });
    expect(cut.pinned).toEqual([{ stage: 'plantOut', sooner: 0, hardenDays: 3, start }]);
    // Sown three weeks later, they would be five weeks old, with all their time to harden off.
    const young = { ...planned, actual: { sowIndoors: '2027-04-15' } };
    const now = { ...ctx, today: '2027-04-15' };
    expect(editWindow(young, 'plantOut', wanted, now).pinned).toEqual([
      { stage: 'plantOut', sooner: 18, start },
    ]);
  });

  it('has no plants out before they are sown, whatever day is asked for', () => {
    const planned = aPlanting(tomato);
    const { from } = planned.plan.sowIndoors as DateWindow;
    const moved = editWindow(planned, 'plantOut', day(addDays(from, -5)), early);
    expect(reflow({ ...planned, ...moved }, early).plantOut?.from).toBe(from);
  });

  it('has the picking done by the day that the user wants the bed cleared', () => {
    const planting = aPlanting(parsnip, { plan: nextPlan(choice(parsnip), frost, '2027-01-01') });
    const now = { crop: parsnip, frost, today: '2027-01-05' };
    const before = reflow(planting, now);
    const wanted = { from: '2027-10-20', to: '2027-10-31' };
    expect((before.lastHarvest?.from ?? '') > wanted.to).toBe(true);
    const edited = { ...planting, ...editWindow(planting, 'clear', wanted, now) };
    const after = reflow(edited, now);
    expect(after.clear).toEqual(wanted);
    expect(after.lastHarvest).toEqual(wanted);
    // Putting it back puts the harvest back too, and so does letting it follow the harvest again.
    const undone = editWindow(edited, 'clear', before.clear as DateWindow, now);
    expect(reflow({ ...edited, ...undone }, now)).toEqual(before);
    expect(resetWindow(edited, 'clear', now)).toEqual({ plan: planting.plan, pinned: [] });
  });

  it('keeps the day chosen for clearing when the harvest is moved, unless it is moved past it', () => {
    const plan = nextPlan(choice(lettuce), frost, '2027-01-01');
    const sown = plan.sowDirect?.from as string;
    const planting = aPlanting(lettuce, { plan, actual: { sowDirect: sown } });
    const now = { crop: lettuce, frost, today: addDays(sown, 5) };
    const shift = (w: DateWindow | undefined, days: number): DateWindow => ({
      from: addDays(w?.from ?? '', days),
      to: addDays(w?.to ?? '', days),
    });
    const clear = shift(reflow(planting, now).clear, -7);
    const cleared = { ...planting, ...editWindow(planting, 'clear', clear, now) };
    const first = reflow(cleared, now).firstHarvest;
    for (const days of [-7, -3, 3]) {
      const wanted = shift(first, days);
      const dates = editWindow(cleared, 'firstHarvest', wanted, now);
      expect(reflow({ ...cleared, ...dates }, now)).toMatchObject({ firstHarvest: wanted, clear });
    }
    const past = shift(clear, 10);
    const moved = editWindow(cleared, 'lastHarvest', past, now);
    expect(reflow({ ...cleared, ...moved }, now)).toMatchObject({
      lastHarvest: past,
      clear: past,
    });
    // Moved right over it, it comes to the same as if no day had been chosen.
    const over = shift(clear, daysBetween(clear.from, clear.to) + 1);
    const beyond = { ...cleared, ...editWindow(cleared, 'lastHarvest', over, now) };
    const plain = { ...planting, ...editWindow(planting, 'lastHarvest', over, now) };
    expect(reflow(beyond, now)).toEqual(reflow(plain, now));
  });

  it('keeps the dates that the user chose when the sowing is planned for another day', () => {
    const today = '2027-01-05';
    const now = { crop: parsnip, frost, today };
    const before = aPlanting(parsnip);
    const clear = day('2027-10-20');
    const planting = { ...before, ...editWindow(before, 'clear', clear, now) };
    const moved = editWindow(planting, 'sowDirect', day('2027-05-01'), now);
    const fresh = planFrom(choice(parsnip), day('2027-05-01'), frost);
    // They are ready from 28 September, and have to be out by the 20th of October.
    const firstHarvest = { from: '2027-09-28', to: '2027-10-20' };
    expect(moved).toEqual({
      plan: { ...fresh, firstHarvest, lastHarvest: clear, clear },
      pinned: [
        { stage: 'clear', sooner: 0, start: planting.plan.sowDirect?.from },
        { stage: 'sowDirect', sooner: 0, start: '2027-05-01' },
      ],
    });
    expect(editWindow(before, 'sowDirect', day('2027-05-01'), now)).toEqual({
      plan: fresh,
      pinned: [{ stage: 'sowDirect', sooner: 0, start: '2027-05-01' }],
    });
  });

  it('keeps plants waiting for their bed when the sowing is planned for another day', () => {
    const now = { crop: leek, frost, today: '2027-01-05' };
    const gap = { from: '2027-08-04', to: null };
    const { plan, pinned } = planForGap(choice(leek), frost, gap, now.today) as GapPlan;
    const sowFrom = plan.sowIndoors?.from as string;
    expect(pinned).toEqual([{ stage: 'plantOut', sooner: 0, start: sowFrom }]);
    const planting = { ...aPlanting(leek, { plan }), pinned };
    const plantedOut = (daysEarly: number) => {
      const start = day(addDays(sowFrom, -daysEarly));
      const moved = { ...planting, ...editWindow(planting, 'sowIndoors', start, now) };
      expect(moved.plan.plantOut).toEqual(plan.plantOut);
      return reflow(moved, now).plantOut;
    };
    expect(plantedOut(10)).toEqual(plan.plantOut);
    // Not when they are sown a year sooner, because that is another plan altogether.
    expect((plantedOut(365)?.from ?? '') < '2027-01-01').toBe(true);
  });

  it('lets a date that the user chose go once events have overtaken it', () => {
    const today = '2027-01-05';
    const before = aPlanting(tomato);
    const wanted = { from: '2027-08-20', to: '2027-08-27' };
    const dates = editWindow(before, 'clear', wanted, { crop: tomato, frost, today });
    const datesWith = (actual: Planting['actual'], on: string) =>
      reflow({ ...before, ...dates, actual }, { crop: tomato, frost, today: on });
    const starts = { sowIndoors: '2027-04-20', plantOut: '2027-06-25' };
    expect(datesWith(starts, '2027-06-25').clear).toEqual(wanted);
    // Picking only began in September, so the bed is not cleared in August.
    const late = datesWith({ ...starts, firstHarvest: '2027-09-10' }, '2027-09-10');
    expect((late.lastHarvest?.from ?? '') > '2027-09-10').toBe(true);
    expect((late.clear?.from ?? '') > '2027-09-10').toBe(true);
  });

  it('keeps a day a day when the harvest is moved past it', () => {
    const chosen = editWindow(aPlanting(tomato), 'clear', day('2027-08-10'), early);
    const cleared = { ...aPlanting(tomato), ...chosen };
    const clearOf = (firstHarvest: DateWindow) => {
      const moved = { ...cleared, ...editWindow(cleared, 'firstHarvest', firstHarvest, early) };
      return reflow(moved, early).clear;
    };
    expect(clearOf(day('2027-08-05'))).toEqual(day('2027-08-10'));
    // The first may not be ripe until the 20th, so the bed is not cleared before that.
    expect(clearOf({ from: '2027-08-01', to: '2027-08-20' })).toEqual(day('2027-08-20'));
  });

  it('keeps a clearing date that events have overtaken out of it when the harvest is moved', () => {
    const sowDirect = { from: '2027-03-27', to: '2027-04-10' };
    const planting = aPlanting(lettuce, { plan: planFrom(choice(lettuce), sowDirect, frost) });
    const now = { crop: lettuce, frost, today: '2027-01-05' };
    const clear = { from: '2027-06-20', to: '2027-06-27' };
    const cleared = { ...planting, ...editWindow(planting, 'clear', clear, now) };
    // Sown in July, it cannot be gone in June, so the clearing follows the harvest again.
    const putOff = { ...cleared, ...editWindow(cleared, 'sowDirect', day('2027-07-01'), now) };
    const fresh = planFrom(choice(lettuce), day('2027-07-01'), frost);
    expect(reflow(putOff, now)).toEqual(fresh);
    // Also when the harvest is moved after that.
    const by = (w: DateWindow | undefined, days: number): DateWindow => ({
      from: addDays(w?.from ?? '', days),
      to: addDays(w?.to ?? '', days),
    });
    const wanted = by(fresh.firstHarvest, 3);
    const moved = { ...putOff, ...editWindow(putOff, 'firstHarvest', wanted, now) };
    expect(reflow(moved, now)).toEqual({
      ...fresh,
      firstHarvest: wanted,
      lastHarvest: by(fresh.lastHarvest, 3),
      clear: by(fresh.clear, 3),
    });
    // Sown when it was going to be, it is to be gone by the day that was chosen after all.
    const back = { ...putOff, ...editWindow(putOff, 'sowDirect', sowDirect, now) };
    expect(reflow(back, now).clear).toEqual(clear);
  });

  it('goes by new frost dates for everything that the user did not choose', () => {
    const planted = aPlanting(tomato, { plan: nextPlan(choice(tomato), frost, '2027-01-01') });
    const pocket = { crop: tomato, frost: colder(12), today: '2027-01-05' };
    const start = day(addDays(planted.plan.sowIndoors?.from as string, 7));
    // They wait for the frost to be over in the new place, whether or not anything is moved.
    expect(reflow(planted, pocket).plantOut?.from).toBe('2027-06-03');
    const { plan } = editWindow(planted, 'sowIndoors', start, pocket);
    expect(plan).toEqual(planFrom(choice(tomato), start, colder(12)));
    // A day that the user chose stays, frost or not.
    const chosen = { ...planted, ...editWindow(planted, 'plantOut', day('2027-05-25'), early) };
    expect(reflow(chosen, pocket).plantOut).toEqual(day('2027-05-25'));
  });

  it('lets a stage follow the others again', () => {
    const planned = aPlanting(tomato);
    const later = editWindow(planned, 'plantOut', day('2027-07-01'), early);
    expect(later.plan.hardenOff).toEqual(day('2027-06-17'));
    const own = { ...planned, ...later };
    expect(resetWindow(own, 'plantOut', early)).toEqual({ plan: planned.plan, pinned: [] });
  });

  it('forgets a clearing that only the user could want when it is let go', () => {
    const now = { crop: strawberry, frost, today: '2027-01-05' };
    for (const start of [{}, { plantOut: '2026-09-01' }]) {
      const bed = aPlanting(strawberry, { plan: {}, actual: start });
      const when = { from: '2028-07-20', to: '2028-07-30' };
      const ending = { ...bed, ...editWindow(bed, 'clear', when, now) };
      expect(groundPeriod(ending, now)?.until).toBe('2028-07-25');
      const staying = { ...ending, ...resetWindow(ending, 'clear', now) };
      expect(staying.pinned).toEqual([]);
      expect(groundPeriod(staying, now)?.until).toBeNull();
    }
  });

  it('has a perennial there all along when the day it went in is taken back', () => {
    const now = { crop: strawberry, frost, today: '2027-01-05' };
    const bed = aPlanting(strawberry, { plan: {}, actual: { plantOut: '2025-04-01' } });
    const when = { from: '2028-07-20', to: '2028-07-30' };
    const ending = { ...bed, ...editWindow(bed, 'clear', when, now) };
    expect(ending.plan).toEqual({ clear: when });
    // Nobody planned to plant it, so this is not a planting that came to nothing.
    const old = { ...ending, ...logStage(ending, 'plantOut', null, strawberry) };
    expect(expectationOf(old, now)).toMatchObject({ established: true, lapsed: false });
    expect(groundPeriod(old, now)).toMatchObject({ from: null, until: '2028-07-25' });

    // One that is still to be planted does have a start in its plan, also after an edit.
    const plan = { plantOut: { from: '2027-08-01', to: '2027-08-31' } };
    const wish = aPlanting(strawberry, { plan, actual: {} });
    const { plan: dated } = editWindow(wish, 'clear', when, now);
    expect(dated).toMatchObject({ ...plan, clear: when });
  });

  it('means the same after an edit for a crop that was started in another way', () => {
    const direct = aPlanting(lettuce, {
      methodId: 'indoor-sow',
      actual: { sowDirect: '2027-05-01' },
    });
    const now = { crop: lettuce, frost, today: '2027-05-01' };
    const before = reflow(direct, now);
    const wanted = before.clear as DateWindow;
    const edited = { ...direct, ...editWindow(direct, 'clear', wanted, now) };
    expect(reflow(edited, now)).toEqual(before);
    expect(reflow({ ...edited, ...resetWindow(edited, 'clear', now) }, now)).toEqual(before);
  });

  it('can end a crop a day or two before the frost would, however late it was sown', () => {
    const late = aPlanting(tomato, {
      plan: nextPlan(choice(tomato), frost, '2027-01-01'),
      actual: { sowIndoors: '2027-04-13' },
    });
    const wanted = { from: '2027-10-10', to: '2027-10-13' };
    const dates = editWindow(late, 'lastHarvest', wanted, ctx);
    expect(reflow({ ...late, ...dates }, ctx).lastHarvest).toEqual(wanted);
  });

  it('clears the ground with the last of a lifted crop, and can take that back', () => {
    const planting = aPlanting(garlic, { actual: { plantOut: '2026-10-20' } }, 2026);
    const done = logStage(planting, 'lastHarvest', '2027-07-01', garlic);
    expect(done.actual).toMatchObject({ lastHarvest: '2027-07-01', clear: '2027-07-01' });
    expect(logStage(done, 'lastHarvest', null, garlic).actual).toEqual(planting.actual);
    expect(
      logStage(planting, 'lastHarvest', '2027-07-01', runnerBean).actual.clear,
    ).toBeUndefined();
  });

  it('marks a day that is only about right, until it is put right', () => {
    const planting = aPlanting(garlic, { actual: { plantOut: '2026-10-20' } }, 2026);
    const rough = {
      ...planting,
      ...logStage(planting, 'lastHarvest', '2027-07-01', garlic, { isRough: true }),
    };
    expect(rough.about).toEqual({ lastHarvest: '2027-07-01', clear: '2027-07-01' });
    expect(isRoughly(rough, 'clear')).toBe(true);
    expect(isRoughly(rough, 'plantOut')).toBe(false);
    expect(logStage(rough, 'lastHarvest', '2027-07-01', garlic)).toHaveProperty('about', undefined);
    // Another device can have changed the date alone.
    const other = { ...rough, actual: { ...rough.actual, clear: '2027-07-05' } };
    expect(isRoughly(other, 'clear')).toBe(false);
    expect(logStage(planting, 'clear', '2027-07-01', garlic)).not.toHaveProperty('about');
  });

  it('leaves a perennial in the ground with the last of its season, also one that is dug up', () => {
    const artichoke = { ...rhubarb, name: 'Jerusalem artichoke', glyph: 'root' } as const;
    const old = aPlanting(artichoke, { plan: {}, actual: { firstHarvest: '2025-11-20' } });
    const done = { ...old, ...logStage(old, 'lastHarvest', '2027-03-02', artichoke) };
    expect(done.actual).toEqual({ firstHarvest: '2025-11-20', lastHarvest: '2027-03-02' });
    expect(statusOf(done, '2027-03-03', artichoke)).toBe('planted-out');
    const today = '2027-03-03';
    expect(groundPeriod(done, { crop: artichoke, frost, today })?.until).toBeNull();
  });
});

describe('status', () => {
  it.each([
    [{}, 'planned'],
    [{ sowIndoors: '2027-03-25' }, 'sown'],
    [{ sowIndoors: '2027-03-25', prickOut: '2027-04-12' }, 'pricked-out'],
    [{ sowIndoors: '2027-03-25', hardenOff: '2027-05-10' }, 'hardening'],
    [{ sowIndoors: '2027-03-25', plantOut: '2027-05-25' }, 'planted-out'],
    [{ plantOut: '2027-05-25', firstHarvest: '2027-08-01' }, 'harvesting'],
    [{ plantOut: '2027-05-25', clear: '2027-10-01' }, 'cleared'],
    // Not yet: the date is still to come.
    [{ sowIndoors: '2027-03-25', plantOut: '2027-12-25' }, 'sown'],
  ] as const)('%j is %s', (actual, status) => {
    expect(statusOf(aPlanting(tomato, { actual }), '2027-12-01')).toBe(status);
  });

  it('is failed whatever else happened', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-03-25' }, failed: true });
    expect(statusOf(planting, '2027-05-01')).toBe('failed');
  });

  it('has rhubarb cropping only in its season', () => {
    const old = aPlanting(rhubarb, { plan: {}, actual: { firstHarvest: '2025-04-10' } });
    expect(statusOf(old, '2027-05-01', rhubarb)).toBe('harvesting');
    expect(statusOf(old, '2027-12-01', rhubarb)).toBe('planted-out');
  });
});

describe('growth', () => {
  const planting = aPlanting(parsnip, { actual: { sowDirect: '2027-04-01' } });
  const ctx = { crop: parsnip, frost, today: '2027-04-10' };

  it('goes from seed to harvest, never shrinking', () => {
    expect(growthOn(planting, '2027-03-31', ctx)).toBeNull();
    const steps = [0, 30, 80, 150, 180].map((n) =>
      growthOn(planting, addDays('2027-04-01', n), ctx),
    );
    expect(steps.map((g) => g?.stage)).toEqual([0, 1, 2, 3, 4]);
    const sizes = steps.map((g) => g?.sizeCm ?? 0);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    expect(sizes.at(-1)).toBeCloseTo(parsnip.spreadCm);
  });

  it('shows a transplant in its bed from planting out, with leaves', () => {
    const plan = aPlanting(tomato).plan as Required<Plan>;
    const now = { crop: tomato, frost, today: '2027-01-01' };
    expect(growthOn(aPlanting(tomato), addDays(plan.plantOut.from, -1), now)).toBeNull();
    const first = growthOn(aPlanting(tomato), plan.plantOut.from, now);
    expect(first?.stage).toBeGreaterThanOrEqual(1);
  });

  it('is gone on the day it is cleared', () => {
    const cleared = { ...planting, actual: { ...planting.actual, clear: '2027-11-01' } };
    const later = { ...ctx, today: '2027-11-01' };
    expect(growthOn(cleared, '2027-10-31', later)).not.toBeNull();
    expect(growthOn(cleared, '2027-11-01', later)).toBeNull();
  });

  it('has a perennial die back and come again', () => {
    const old = aPlanting(rhubarb, { plan: {} });
    const stages = ['2027-01-10', '2027-03-15', '2027-05-01', '2027-09-01'].map(
      (d) => growthOn(old, d, { crop: rhubarb, today: '2027-01-10' })?.stage,
    );
    expect(stages).toEqual([1, 2, 4, 3]);
  });

  it('has what is picked in April only just come up by then', () => {
    const spears: Crop = {
      ...rhubarb,
      perennial: { yearsToFirstHarvest: 2, harvestWindows: [['04-20', '06-21']], yearlyCare: [] },
    };
    const days = ['2027-04-01', '2027-04-19', '2027-04-20', '2027-06-22'];
    const stages = (plantedOn?: string) => {
      const bed = aPlanting(spears, { plan: {}, actual: plantedOn ? { plantOut: plantedOn } : {} });
      return days.map((d) => growthOn(bed, d, { crop: spears, today: '2027-01-10' })?.stage);
    };
    expect(stages()).toEqual([2, 2, 4, 3]);
    // Not cut in its first years, so it goes into leaf.
    expect(stages('2026-03-20')).toEqual([2, 2, 3, 3]);
  });

  it('knows on which day a crop is so far on', () => {
    const [half, ripe] = [0.5, 1].map((n) => dayOfGrowth(planting, n, ctx) as string);
    expect(growthOn(planting, half as string, ctx)?.progress).toBeCloseTo(0.5, 1);
    expect(growthOn(planting, ripe as string, ctx)?.progress).toBe(1);
    expect(dayOfGrowth(planting, 0, ctx)).toBe('2027-04-01');
    // Plants were sown some weeks before they were planted, whoever raised them.
    const bought = aPlanting(leek, { plan: {}, actual: { plantOut: '2027-06-20' } });
    const born = dayOfGrowth(bought, 0, { crop: leek, frost, today: '2027-06-20' });
    expect(born).toBe(addDays('2027-06-20', -transplantAgeDays(leek)));
    // A perennial comes back every year, and nobody knows how old an established crop is.
    const old = aPlanting(rhubarb, { plan: {}, actual: {} });
    expect(dayOfGrowth(old, 0.5, { crop: rhubarb, frost, today: '2027-01-10' })).toBeNull();
    const standing = aPlanting(leek, { plan: {}, actual: {} });
    expect(dayOfGrowth(standing, 0.5, { crop: leek, frost, today: '2027-01-10' })).toBeNull();
  });

  it('shows a perennial cropping from its very first season', () => {
    const young = aPlanting(strawberry, { actual: { plantOut: '2027-08-20' } });
    const stage = (date: string) =>
      growthOn(young, date, { crop: strawberry, frost, today: '2027-09-01' })?.stage;
    expect(stage('2028-05-01')).toBe(3);
    expect(stage('2028-06-20')).toBe(4);
  });
});
