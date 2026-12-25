/**
 * How full each water butt is (docs/03-architecture.md §5.9, research 03 §5): the level the user last
 * saw, with what its roof has shed since, less what was drawn from it for watering.
 */

import { clockAt } from '../clock';
import { addDays } from '../dates';
import { areaM2 } from '../geometry';
import type { ISODate, Plot, Structure, WateringEvent } from '../types';
import type { PlotTime } from '../weather';
import { resolveWatering, type SoakSize } from './amounts';
import { type DayWeather, LIKELY_PCT, type Timeline } from './timeline';

/** Share of the rain on a roof that reaches the butt, past the splashes, the gutter and the diverter. */
const CATCH = 0.8;
/** The first rain of a day only wets the roof. */
export const FIRST_FLUSH_MM = 0.5;
/** Less than a can: the tap runs dry above the last of it. */
export const EMPTY_L = 10;
/** Watering is averaged over this long to say when a butt will run out. */
const USE_DAYS = 14;
const NOTABLE_RAIN_MM = 2;

export type Butt = Structure & { butt: NonNullable<Structure['butt']> };

export interface ButtDay {
  date: ISODate;
  when: 'past' | 'today' | 'forecast';
  /** At the end of the day. For today, now. */
  levelL: number;
  caughtL: number;
  drawnL: number;
  /** Today only: what the rain that is still likely should bring. Tomorrow's level counts it. */
  laterL?: number;
}

export interface ButtLevel {
  structureId: string;
  name: string;
  /** Now, without the rain that is still to come today. */
  levelL: number;
  capacityL: number;
  /**
   * The roof that feeds it from now on, or 0 when it is filled by hand. The butts that share a roof
   * all have the same figure, which leaves out what others have to themselves.
   */
  roofM2: number;
  /**
   * What has come and gone since the level was last seen, and no more than was in it, whatever was
   * written down. `missesRain` when there is no weather for part of that time.
   */
  since: { caughtL: number; drawnL: number; missesRain: boolean };
  /** Litres a day drawn over the last fortnight. */
  useLPerDay: number;
  /** At that rate, with the rain that is likely. 0 when it is empty now, null beyond the forecast. */
  daysUntilEmpty: number | null;
  /**
   * The next rain that is likely and worth having, and what the series has it add. `spillsL` is what
   * none of the butts on its roof has room for. When nobody knows in which hour of today the level
   * was seen, the rest of today is left out, so null does not always mean that no rain is coming.
   */
  nextRain: { date: ISODate; mm: number; probPct: number; addsL: number; spillsL: number } | null;
  /** From the day the level was last seen, or the first with weather, through the forecast. */
  series: ButtDay[];
}

export const isButt = (s: Structure): s is Butt => s.kind === 'waterbutt' && s.butt !== undefined;

const ROOFED: ReadonlySet<Structure['kind']> = new Set(['shed', 'greenhouse', 'polytunnel']);
/** Whether rain can run off it into a gutter and a butt. */
export const hasRoof = (s: Structure): boolean => ROOFED.has(s.kind);

/** The roof over a structure, seen from above, which is what the rain falls on. */
export const roofM2Of = (s: Structure): number => areaM2(s.shape);

/** Litres that a day's rain brings off a roof. */
export const roofYieldL = (roofM2: number, rainMm: number): number =>
  roofM2 * Math.max(0, rainMm - FIRST_FLUSH_MM) * CATCH;

/** The structure whose roof a butt collects from, if it is still there. */
export const roofOf = (butt: Butt, structures: readonly Structure[]): Structure | undefined =>
  structures.find((s) => s.id === butt.butt.roofStructureId && hasRoof(s));

/** Who fills from a roof: the butts that share it, and how much of it the others leave for them. */
export function shareOfRoof(
  roof: Structure,
  structures: readonly Structure[],
): { sharing: Butt[]; roofM2: number } {
  const own = structures.filter(isButt).filter(({ butt }) => butt.roofStructureId === roof.id);
  const parts = own.map(({ butt }) => butt.roofAreaM2 ?? 0);
  return {
    sharing: own.filter(({ butt }) => butt.roofAreaM2 === undefined),
    roofM2: Math.max(0, roofM2Of(roof) - sum(parts)),
  };
}

const isFrom = (at: PlotTime, start: PlotTime) =>
  at.date > start.date || (at.date === start.date && at.hour >= start.hour);

/** Rain from this hour on is not in the level that the user saw. Without the hour, the day is over. */
const seenAt = ({ butt }: Butt): PlotTime => ({ date: butt.levelAt, hour: butt.levelHour ?? 24 });

/** By structure id. The timeline is the one the beds use, or `noWeather`. */
export function buttLevels(input: {
  structures: Structure[];
  /** Those that were deleted. Until then a roof filled its butts, and a butt had its share of it. */
  removed?: readonly Structure[];
  waterings: WateringEvent[];
  timeline: Timeline;
}): Map<string, ButtLevel> {
  const { structures, removed = [], waterings, timeline } = input;
  const all = [...structures, ...removed];
  const butts = all.filter(isButt);
  const roofs = new Map(all.filter(hasRoof).map((roof) => [roof.id, roof]));
  const clock = (epochMs: number) => clockAt(epochMs, timeline.timeZone);
  const added = new Map(butts.map((b) => [b, clock(b.createdAt)]));
  const cameAt = (b: Butt) => added.get(b) ?? seenAt(b);
  const wentAt = new Map(removed.map((s) => [s.id, clock(s.deletedAt ?? 0)]));
  const isGone = (id: string, at: PlotTime) => {
    const went = wentAt.get(id);
    return went !== undefined && isFrom(at, went);
  };
  /** Whether it was there to take its part of the rain. */
  const isThere = (b: Butt, at: PlotTime) =>
    !isGone(b.id, at) && (isFrom(at, cameAt(b)) || isFrom(at, seenAt(b)));
  const run = (sharing: Butt[], onRoof: Butt[], roofM2At: (at: PlotTime) => number) => {
    const ids = new Set(onRoof.flatMap((b) => [b.id, b.butt.roofStructureId ?? '']));
    const changes = [
      ...onRoof.flatMap((b) => [cameAt(b), seenAt(b)]),
      ...[...ids].flatMap((id) => wentAt.get(id) ?? []),
    ];
    return levelsOnRoof({ butts: sharing, changes, roofM2At, isThere, waterings, timeline });
  };

  // Butts share the roof they stand by, but for the parts of it that some have to themselves.
  const shared = [...roofs.values()].flatMap((roof) => {
    const own = butts.filter(({ butt }) => butt.roofStructureId === roof.id);
    const sharing = own.filter(({ butt }) => butt.roofAreaM2 === undefined);
    const wholeM2 = roofM2Of(roof);
    return run(sharing, own, (at) => {
      if (isGone(roof.id, at)) return 0;
      const parts = own.map((b) => (isThere(b, at) ? (b.butt.roofAreaM2 ?? 0) : 0));
      return Math.max(0, wholeM2 - sum(parts));
    });
  });
  const alone = butts
    .filter(({ butt }) => butt.roofAreaM2 !== undefined || !roofs.has(butt.roofStructureId ?? ''))
    .flatMap((b) => {
      const { roofStructureId: roofId, roofAreaM2 = 0 } = b.butt;
      // Without a name it is a roof elsewhere, of which the plan knows nothing.
      const isDry = (at: PlotTime) => !!roofId && (!roofs.has(roofId) || isGone(roofId, at));
      return run([b], [b], (at) => (isDry(at) ? 0 : roofAreaM2));
    });
  const levels = [...shared, ...alone].filter(({ structureId }) => !wentAt.has(structureId));
  return new Map(levels.map((level) => [level.structureId, level]));
}

interface Run {
  butt: Butt;
  levelL: number;
  /** What was written down. A butt never gives more than it has, so it may have been less. */
  drawnOn: ReadonlyMap<ISODate, number>;
  /** What it gave since the level was seen, that day and today included. */
  drawnL: number;
  useLPerDay: number;
  series: ButtDay[];
}

function startOf(butt: Butt, waterings: WateringEvent[], timeline: Timeline): Run {
  const { days, today } = timeline;
  const drawnOn = new Map<ISODate, number>();
  for (const { sourceButtId, date, litres } of waterings) {
    if (sourceButtId === butt.id && date <= today) {
      drawnOn.set(date, (drawnOn.get(date) ?? 0) + litres);
    }
  }
  const drawn = (from: ISODate, before: ISODate) =>
    sum([...drawnOn].flatMap(([date, litres]) => (date >= from && date < before ? litres : [])));
  const { levelL, levelAt } = butt.butt;
  // What fell before the first day with weather is not known, but what was drawn is written down.
  const drawnL = Math.min(levelL, drawn(levelAt, days[0]?.date ?? addDays(today, 1)));
  const run = { butt, levelL: levelL - drawnL, drawnOn, drawnL, useLPerDay: 0, series: [] };
  return { ...run, useLPerDay: meanUseL(run, today) };
}

/** What it gave in a day, over the last fortnight. */
function meanUseL({ butt, drawnOn, series }: Run, today: ISODate): number {
  const given = new Map(series.map((day) => [day.date, day.drawnL]));
  const { capacityL } = butt.butt;
  const days = Array.from({ length: USE_DAYS }, (_, i) => addDays(today, -i));
  // How full it was before somebody looked is not known, but it held no more than it can.
  return sum(days.map((d) => given.get(d) ?? Math.min(capacityL, drawnOn.get(d) ?? 0))) / USE_DAYS;
}

/** Butts on one roof fill evenly, and one that is full passes its share on. */
function levelsOnRoof({
  butts,
  changes,
  roofM2At,
  isThere,
  waterings,
  timeline,
}: {
  butts: Butt[];
  /** When something changes in who gets how much of the rain. */
  changes: PlotTime[];
  /** What they share of it. */
  roofM2At: (at: PlotTime) => number;
  isThere: (butt: Butt, at: PlotTime) => boolean;
  waterings: WateringEvent[];
  timeline: Timeline;
}): ButtLevel[] {
  const { days, today, todayIndex } = timeline;
  const runs = butts.map((butt) => startOf(butt, waterings, timeline));

  /**
   * Shares out the rain of a stretch of a day, from one depth in the gauge to another. Adds what goes
   * into each butt to `caught`, and returns the litres that run over.
   */
  const fill = (at: PlotTime, [fromMm, toMm]: Depths, caught: Map<Run, number>): number => {
    const roofM2 = roofM2At(at);
    let left = roofYieldL(roofM2, toMm) - roofYieldL(roofM2, fromMm);
    let open = runs.filter(({ butt }) => isThere(butt, at) && isFrom(at, seenAt(butt)));
    // How full a butt was before that is not known, but it has taken its share since it came.
    const others = runs.filter((run) => isThere(run.butt, at) && !open.includes(run)).length;
    while (left > 0.01 && open.length > 0) {
      const each = left / (open.length + others);
      left -= each * others;
      for (const run of open) {
        const taken = Math.min(each, room(run));
        run.levelL += taken;
        left -= taken;
        caught.set(run, (caught.get(run) ?? 0) + taken);
      }
      open = open.filter((run) => room(run) > 0.01);
    }
    return left;
  };
  /** What will run over of the rain to come. */
  const spills = new Map<ISODate, number>();

  for (const [index, day] of days.entries()) {
    const { date } = day;
    const when = index < todayIndex ? 'past' : index === todayIndex ? 'today' : 'forecast';
    const live = runs.filter(({ butt }) => when !== 'past' || date >= butt.butt.levelAt);
    const caught = new Map<Run, number>();
    const drawn = new Map<Run, number>();
    const draw = (run: Run) => {
      const wanted = when === 'forecast' ? run.useLPerDay : (run.drawnOn.get(date) ?? 0);
      const litres = Math.min(wanted, run.levelL);
      run.levelL = Math.min(run.butt.butt.capacityL, run.levelL - litres);
      drawn.set(run, litres);
    };
    // On the day that a level was seen, `levelSeen` has added what was drawn. It goes off first, or
    // there would be no room for the rain that followed.
    const isSeenNow = ({ butt }: Run) => butt.butt.levelAt === date;
    live.filter(isSeenNow).forEach(draw);
    if (when === 'forecast') {
      spills.set(date, fill({ date, hour: 0 }, [0, day.rainMm], caught));
    } else {
      for (const { hour, mm } of stretches(day, changes)) fill({ date, hour }, mm, caught);
    }
    for (const run of live) {
      if (!isSeenNow(run)) draw(run);
      const { levelL } = run;
      const [caughtL = 0, drawnL = 0] = [caught.get(run), drawn.get(run)];
      run.series.push({ date, when, levelL, caughtL, drawnL });
      if (when !== 'forecast') run.drawnL += drawnL;
      if (when === 'today') run.useLPerDay = meanUseL(run, today);
    }
    if (when === 'today') {
      const later = new Map<Run, number>();
      spills.set(date, fill({ date, hour: 23 }, [day.fallenMm, day.rainMm], later));
      for (const [run, litres] of later) {
        const now = run.series.at(-1);
        if (now) now.laterL = litres;
      }
    }
  }

  const roofM2 = roofM2At({ date: addDays(today, 1), hour: 0 });
  const firstDay = days[0]?.date ?? addDays(today, 1);
  return runs.map((run) => {
    const { butt, drawnL, useLPerDay, series } = run;
    const ahead = series.filter((d) => d.when !== 'past');
    const levelL = ahead[0]?.levelL ?? Math.min(run.levelL, butt.butt.capacityL);
    const empty = levelL < EMPTY_L ? 0 : ahead.findIndex((d) => d.levelL < EMPTY_L);
    return {
      structureId: butt.id,
      name: butt.name,
      levelL,
      capacityL: butt.butt.capacityL,
      roofM2,
      since: {
        caughtL: sum(series.map((d) => (d.when === 'forecast' ? 0 : d.caughtL))),
        drawnL,
        missesRain: firstDay > addDays(butt.butt.levelAt, 1),
      },
      useLPerDay,
      daysUntilEmpty: empty < 0 ? null : empty,
      nextRain: roofM2 > 0 ? nextRain(run, timeline, spills) : null,
      series,
    };
  });
}

const room = ({ butt, levelL }: Run) => Math.max(0, butt.butt.capacityL - levelL);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** How deep the day's rain stood at the start and at the end of a stretch. */
type Depths = readonly [fromMm: number, toMm: number];

/**
 * What has fallen on a day, cut at the hours in which a butt came or its level was seen, so that each
 * gets the rain that came after. It is all one stretch where nobody knows the hours.
 */
function stretches(day: DayWeather, changes: PlotTime[]): { hour: number; mm: Depths }[] {
  const { date, fallenMm, fallenByHourMm: hours } = day;
  const cuts = changes.filter((at) => hours && at.date === date && at.hour > 0 && at.hour < 24);
  const starts = [0, ...new Set(cuts.map(({ hour }) => hour).sort((a, b) => a - b))];
  const depthAt = (hour: number | undefined) =>
    hour === undefined ? fallenMm : sum(hours?.slice(0, hour) ?? []);
  return starts.map((hour, i) => ({ hour, mm: [depthAt(hour), depthAt(starts[i + 1])] }));
}

function nextRain(
  { butt, series }: Run,
  { days }: Timeline,
  spills: ReadonlyMap<ISODate, number>,
): ButtLevel['nextRain'] {
  for (const { date, forecast } of days) {
    if (!forecast || forecast.rainMm < NOTABLE_RAIN_MM || forecast.probPct < LIKELY_PCT) continue;
    if (!isFrom({ date, hour: 23 }, seenAt(butt))) continue; // it is in the level that was seen
    const day = series.find((d) => d.date === date);
    const addsL = (day?.when === 'today' ? day.laterL : day?.caughtL) ?? 0;
    const spillsL = spills.get(date) ?? 0;
    return { date, mm: forecast.rainMm, probPct: forecast.probPct, addsL, spillsL };
  }
  return null;
}

/** The butt that the last watering came from. Undefined stands for the tap. */
export function lastButt(
  waterings: readonly WateringEvent[],
  levels: ReadonlyMap<string, ButtLevel>,
): ButtLevel | undefined {
  const last = waterings.reduce<WateringEvent | undefined>(
    (a, b) => (a && a.createdAt > b.createdAt ? a : b),
    undefined,
  );
  return levels.get(last?.sourceButtId ?? '');
}

/**
 * Where a good soak for these beds comes from unless somebody says otherwise: the same butt as last
 * time, as long as there is enough in it for all of them. Undefined stands for the tap.
 */
export function usualSource(
  last: Pick<ButtLevel, 'structureId' | 'levelL'> | undefined,
  beds: readonly SoakSize[],
  defaults: Plot['defaults'],
): string | undefined {
  const litres = sum(beds.map((bed) => resolveWatering({ kind: 'soak' }, bed, defaults).litres));
  return last && litres <= last.levelL ? last.structureId : undefined;
}

// ── What the user saw ────────────────────────────────────────────────────────

/**
 * The fields to store when the user says how full a butt looks. What was drawn from it that day is
 * added, because the estimate takes it off again.
 */
export function levelSeen(
  { id, butt }: Butt,
  seenL: number,
  { date, hour }: PlotTime,
  waterings: readonly WateringEvent[],
): Pick<Butt['butt'], 'levelL' | 'levelAt' | 'levelHour'> {
  const drawn = waterings.filter((w) => w.sourceButtId === id && w.date === date);
  return {
    levelL: Math.min(seenL, butt.capacityL) + sum(drawn.map((w) => w.litres)),
    levelAt: date,
    levelHour: hour,
  };
}

/** The part of the stored level that `levelSeen` has added to what the user saw. */
function addedL(butt: Butt, waterings: readonly WateringEvent[], timeZone: string): number {
  const seen = seenAt(butt);
  const isFromBefore = ({ createdAt }: WateringEvent) => {
    const made = clockAt(createdAt, timeZone);
    // Within the hour of the look, what was written down before it is older than the butt's record.
    const isThatHour = made.date === seen.date && made.hour === seen.hour;
    return isThatHour ? createdAt <= butt.updatedAt : !isFrom(made, seen);
  };
  const thatDay = waterings.filter((w) => w.sourceButtId === butt.id && w.date === seen.date);
  return sum(thatDay.filter(isFromBefore).map((w) => w.litres));
}

/**
 * The level to store once waterings are put right. Those from before the user looked are in what they
 * saw, so the level that they saw stays.
 */
export const levelCorrected = (
  butt: Butt,
  was: readonly WateringEvent[],
  is: readonly WateringEvent[],
  timeZone: string,
): number =>
  Math.max(0, butt.butt.levelL - addedL(butt, was, timeZone) + addedL(butt, is, timeZone));

/** The level to store for another size: the user saw a share of it, whatever was drawn before. */
export function levelResized(
  butt: Butt,
  capacityL: number,
  waterings: readonly WateringEvent[],
  timeZone: string,
): number {
  const added = addedL(butt, waterings, timeZone);
  return Math.max(0, ((butt.butt.levelL - added) * capacityL) / butt.butt.capacityL) + added;
}
