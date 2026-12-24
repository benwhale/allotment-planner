/** Gardeners who log things and move dates in any order, on any day. */
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../dates';
import type { DateWindow, ISODate, StageKey } from '../types';
import {
  editWindow,
  expectationOf,
  frostUnderCover,
  groundPeriod,
  isPerennial,
  logStage,
  nextPlan,
  type Plan,
  type Scheduled,
  tasksForPlanting,
} from '.';
import { later } from './anchors';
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
  /** The dates that this gardener chose, for as long as nothing they do later lets them go. */
  let own: Plan = {};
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
      const { stage, due } = oneOf(open);
      const from = addDays(due.from, between(-20, 25));
      const wanted = { from, to: addDays(from, daysBetween(due.from, due.to)) };
      if (from <= earliest(stage, now, today)) continue;
      const ctx = { crop, frost: climate, today };
      planting = { ...planting, ...editWindow(planting, stage, wanted, ctx) };
      story.push(`${stage} moved to ${from}`);
      edits++;
      const got = outlook().get(stage)?.due as DateWindow;
      const isAsked = got.from === wanted.from && got.to === wanted.to;
      check(isAsked, `${stage} is due ${got.from} to ${got.to}, not to ${wanted.to}`);
      own = { ...own, [stage]: wanted };
      for (const other of alongWith(stage)) delete own[other];
    }
    const pinned = planting.pinned ?? {};
    const isCutShort = 'lastHarvest' in pinned || 'clear' in pinned;
    for (const x of outlook().stages) {
      const chosen = own[x.stage];
      if (!chosen || !(x.stage in pinned) || x.state === 'done' || x.state === 'skipped') continue;
      if (['firstHarvest', 'lastHarvest'].includes(x.stage) && isCutShort) continue;
      check(x.due.from >= chosen.from, `${x.stage} came forward to ${x.due.from}`);
      // Nothing puts back the end of picking or the clearing, unless it can no longer be then.
      if (['lastHarvest', 'clear'].includes(x.stage) && x.pinned) {
        check(x.due.to === chosen.to, `${x.stage} went back to ${x.due.to}`);
      }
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

/** The stages whose own dates may have to give way when the gardener moves this one. */
function alongWith(stage: StageKey): StageKey[] {
  if (stage === 'hardenOff') return ['plantOut'];
  if (stage === 'plantOut') return ['hardenOff'];
  if (stage === 'firstHarvest') return ['lastHarvest', 'clear'];
  return stage === 'lastHarvest' ? ['clear'] : [];
}

/** The day after which a stage can still be asked for: not in the past, or before what it needs. */
function earliest(stage: StageKey, now: ReturnType<typeof expectationOf>, today: ISODate): ISODate {
  const start = now.get('sowIndoors') ?? now.get('sowDirect');
  const ground = (now.get('plantOut') ?? start)?.expected.from ?? today;
  const needs: Partial<Record<StageKey, ISODate>> = {
    prickOut: start?.expected.from,
    hardenOff: start?.expected.from,
    plantOut: later(start?.expected.from ?? today, now.get('hardenOff')?.expected.from ?? today),
    lastHarvest: now.get('firstHarvest')?.expected.from,
    clear: later(ground, now.get('firstHarvest')?.expected.from ?? ground),
  };
  return later(today, needs[stage] ?? today);
}

describe('gardeners who log and move dates in any order', () => {
  it('get the date they ask for, and stages that stay in order', () => {
    const seasons = Array.from({ length: 500 }, (_, seed) => season(seed));
    expect(seasons.flatMap((s) => s.faults).slice(0, 5)).toEqual([]);
    expect(seasons.reduce((n, s) => n + s.edits, 0)).toBeGreaterThan(700);
  });
});
