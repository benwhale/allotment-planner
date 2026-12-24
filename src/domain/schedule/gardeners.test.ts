/** Gardeners who log things and move dates in any order, on any day. */
import { describe, expect, it } from 'vitest';
import { addDays } from '../dates';
import type { DateWindow, ISODate, StageKey } from '../types';
import {
  editWindow,
  expectationOf,
  frostUnderCover,
  groundPeriod,
  isMovable,
  isPerennial,
  logStage,
  type MovableStage,
  nextPlan,
  type Plan,
  type Scheduled,
  tasksForPlanting,
} from '.';
import { later } from './anchors';
import { hardenOffDays } from './crop';
import { allCrops, aPlanting, colder, frost, type TestPlanting } from './test-crops';

const climates = [frost, colder(28), colder(-60), frostUnderCover(frost, 'polytunnel')];
const crops = allCrops.filter((crop) => !isPerennial(crop));

/** The same numbers every time, so that a failure can be repeated. */
function numbersFrom(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  return { between, oneOf: <T>(list: readonly T[]) => list[between(0, list.length - 1)] as T };
}

/** One gardener's season. Returns what was done and everything that went wrong. */
function season(seed: number): { edits: number; faults: string[] } {
  const { between, oneOf } = numbersFrom(seed);
  const crop = oneOf(crops);
  const method = oneOf(crop.methods);
  const climate = oneOf(climates);
  const plan = nextPlan({ crop, method }, climate, addDays('2027-01-01', between(0, 330)));
  let planting: TestPlanting & Scheduled = aPlanting(crop, { methodId: method.id, plan });
  let today = addDays((plan.sowIndoors ?? plan.sowDirect ?? plan.plantOut)?.from ?? '', -20);
  const story = [`${seed}: ${crop.id} ${method.id}`];
  const faults: string[] = [];
  const check = (isRight: boolean, fault: string) => {
    if (!isRight) faults.push(`${fault}: ${story.join(', ')}`);
  };
  const outlook = () => expectationOf(planting, { crop, frost: climate, today });
  /** Whether they moved planting out once the plants were hardening off. */
  let isCutShort = false;
  const move = (stage: MovableStage, when: DateWindow) => {
    const ctx = { crop, frost: climate, today };
    planting = { ...planting, ...editWindow(planting, stage, when, ctx) };
    if (stage === 'plantOut' && planting.actual.hardenOff) isCutShort = true;
  };
  /** The dates that this gardener chose. */
  const own: Plan = {};
  let edits = 0;

  for (let step = 0; step < 8; step++) {
    const now = outlook();
    if (!now.next || now.lapsed) break;
    if (between(0, 1) === 0) {
      const { stage, due } = now.next;
      today = later(today, addDays(due.from, between(-12, 30)));
      planting = { ...planting, ...logStage(planting, stage, today, crop) };
      story.push(`${stage} done ${today}`);
    } else {
      const open = now.stages.filter((s) => s.state === 'next' || s.state === 'later');
      const { stage, due } = oneOf(open.filter((s) => isMovable(s.stage)));
      if (!isMovable(stage)) continue;
      const shifted = (days: number) => ({
        from: addDays(due.from, days),
        to: addDays(due.to, days),
      });
      if (between(0, 3) === 0 && due.from > earliest(stage, now, today)) {
        // They pick the wrong day, or the wrong year, and put it right at once.
        move(stage, shifted(oneOf([between(1, 90), 365])));
        move(stage, due);
        own[stage] = due;
        story.push(`${stage} moved and moved back`);
        const [was, is] = [now, outlook()].map((e) =>
          e.stages.filter((s) => s.state !== 'done').map((s) => [s.stage, s.due]),
        );
        check(JSON.stringify(was) === JSON.stringify(is), 'a slip that was put right is not');
      }
      const wanted = shifted(between(-20, 25));
      if (wanted.from <= earliest(stage, now, today)) continue;
      move(stage, wanted);
      own[stage] = wanted;
      story.push(`${stage} moved to ${wanted.from}`);
      edits++;
      const got = outlook().get(stage)?.due as DateWindow;
      // The last of it cannot be picked before the first, once that is not cut short any more.
      const first = stage === 'lastHarvest' ? outlook().get('firstHarvest')?.expected.from : '';
      const isAsked = got.from === later(wanted.from, first ?? '') && got.to === wanted.to;
      check(isAsked, `${stage} is due ${got.from} to ${got.to}, not to ${wanted.to}`);
    }
    const { hardenOff, plantOut } = planting.actual;
    if (hardenOff && !plantOut && !isCutShort) {
      const ready = addDays(hardenOff, hardenOffDays({ crop, method }));
      check((outlook().get('plantOut')?.due.from ?? ready) >= ready, 'not hardened off for long');
    }
    const isEndSet = outlook().stages.some(
      (x) => x.pinned && (x.stage === 'lastHarvest' || x.stage === 'clear'),
    );
    for (const x of outlook().stages) {
      const chosen = own[x.stage];
      if (!chosen) continue;
      const kept = planting.plan[x.stage] as DateWindow;
      check(kept.from === chosen.from && kept.to === chosen.to, `${x.stage} is stored otherwise`);
      if (!x.pinned || x.state === 'done' || x.state === 'skipped') continue;
      if (['firstHarvest', 'lastHarvest'].includes(x.stage) && isEndSet) continue;
      check(x.due.from >= chosen.from, `${x.stage} came forward to ${x.due.from}`);
    }
    const [first, last, clear] = (['firstHarvest', 'lastHarvest', 'clear'] as const).map(
      (stage) => outlook().get(stage)?.expected.from ?? '',
    ) as [ISODate, ISODate, ISODate];
    check(!last || first <= last, `last harvest ${last} before the first ${first}`);
    check(!last || last <= clear, `cleared ${clear} before the last harvest ${last}`);
    const ground = groundPeriod(planting, { crop, frost: climate, today });
    check((ground?.from ?? '') <= (ground?.until ?? ''), 'gone before it was planted');
    const keys = tasksForPlanting(planting, { crop, frost: climate, today }).map((t) => t.key);
    check(new Set(keys).size === keys.length, 'the same job twice');
  }
  return { edits, faults };
}

/** The day after which a stage can still be asked for: not in the past, or before what it needs. */
function earliest(stage: StageKey, now: ReturnType<typeof expectationOf>, today: ISODate): ISODate {
  const start = now.get('sowIndoors') ?? now.get('sowDirect');
  const ground = (now.get('plantOut') ?? start)?.expected.from ?? today;
  const needs: Partial<Record<StageKey, ISODate>> = {
    plantOut: later(start?.expected.from ?? today, now.get('hardenOff')?.expected.from ?? today),
    firstHarvest: ground,
    lastHarvest: now.get('firstHarvest')?.expected.from,
    clear: later(ground, now.get('firstHarvest')?.expected.from ?? ground),
  };
  return later(today, needs[stage] ?? today);
}

describe('gardeners who log and move dates in any order', () => {
  // All those seasons take 3 to 6 seconds on the build machines, which is more than the usual limit.
  it('get the date they ask for, and stages that stay in order', { timeout: 30_000 }, () => {
    const seasons = Array.from({ length: 500 }, (_, seed) => season(seed));
    expect(seasons.flatMap((s) => s.faults).slice(0, 5)).toEqual([]);
    expect(seasons.reduce((n, s) => n + s.edits, 0)).toBeGreaterThan(700);
  });
});
