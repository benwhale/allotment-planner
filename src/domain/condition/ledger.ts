/** Reading a bed's ledger of what was done to its soil. */
import { addDays, daysBetween, monthOf, onYear, yearOf } from '../dates';
import { contains, localBedShape, samplePoints, type Vec } from '../geometry';
import { dueInOn, groundUseOn, wentInOn } from '../rotation/ground';
import type {
  Amendment,
  Bed,
  Cover,
  Crop,
  DateWindow,
  ISODate,
  Mulch,
  Planting,
  Shape,
} from '../types';

/** A bed's live lines dated up to a day, oldest first. */
export function ledgerFor<A extends Amendment>(
  bedId: string,
  amendments: readonly A[],
  until: ISODate,
): A[] {
  return amendments
    .filter((a) => a.bedId === bedId && a.deletedAt === null && a.date <= until)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
    );
}

/** What the soil is worked out from. Rows may cover beds that are not listed. */
export interface SoilContext<B = Pick<Bed, 'id' | 'shape'>> {
  beds: readonly B[];
  plantings: readonly Planting[];
  amendments: readonly Amendment[];
  crops: (cropId: string) => Crop | undefined;
}

/** A line of the ledger, or one that was worked out from the plantings. */
export type LedgerLine = Amendment & {
  /** The one green manure that this put an end to. Digging that was logged ends all there is. */
  ends?: string;
  /** The part of the bed that a green manure is in, for one that was added as a planting. */
  region?: Shape;
};

/** Whether a line about a green manure stands for a planting. */
export const isFromPlanting = (line: LedgerLine): boolean => line.id.endsWith(':green-manure-sown');

const isGreenManure = (p: Planting, crops: SoilContext['crops']) =>
  crops(p.cropId)?.rotationGroup === 'green-manure';

/**
 * The ledger with what the plantings say about the soil, which is what the rest of this folder
 * needs. A green manure can be added as a planting, and then counts as sown, and as cut down when it
 * is cleared. And one is gone, whether or not anyone logged cutting it down, once crops have gone
 * into most of its ground. Digging that bed over afterwards does not bring it back.
 */
export function fullLedger(ctx: SoilContext): LedgerLine[] {
  const { beds, plantings, amendments, crops } = ctx;
  const line = (
    { id, createdAt, updatedAt, rev, bedId }: Amendment | Planting,
    kind: Amendment['kind'],
    date: ISODate,
    { material, ends, region }: Pick<LedgerLine, 'material' | 'ends' | 'region'>,
  ): LedgerLine => ({
    id: `${id}:${kind}`,
    createdAt,
    updatedAt,
    deletedAt: null,
    rev,
    bedId: bedId ?? '',
    date,
    kind,
    ...(material && { material }),
    ...(ends && { ends }),
    ...(region && { region }),
  });

  const planted = plantings.flatMap((p) => {
    const { sowDirect, clear } = p.actual;
    const isLive = p.bedId && p.deletedAt === null && !p.failed;
    if (!isLive || !sowDirect || !isGreenManure(p, crops)) return [];
    const material = crops(p.cropId)?.name;
    const sown = line(p, 'green-manure-sown', sowDirect, { material, region: p.region });
    if (!clear) return [sown];
    return [sown, line(p, 'green-manure-dug-in', clear, { material, ends: sown.id })];
  });
  const lines = [...amendments, ...planted].filter((a) => a.deletedAt === null);

  const overtaken = lines.flatMap((sown) => {
    const bed = beds.find((b) => b.id === sown.bedId);
    if (sown.kind !== 'green-manure-sown' || !bed) return [];
    const here = lines.filter((a) => a.bedId === bed.id);
    const { ground, since } = greenManureGround(sown, bed, here, ctx);
    const last = since.find((_, i) => takesMost(since.slice(0, i + 1), ground));
    if (!last) return [];
    // What was logged says when, but not if crops had the ground by then: that was later work.
    const logged = turnedInOn(sown, here);
    if (logged && logged.date <= last.day) return [];
    // Nobody knows the day it was cut down, so it gets the benefit of the doubt.
    const inTime = addDays(last.day, -UNDER_COVER_DAYS);
    const date = inTime > sown.date ? inTime : addDays(sown.date, 1);
    return [line(sown, 'green-manure-dug-in', date, { material: sown.material, ends: sown.id })];
  });
  return [...lines, ...overtaken];
}

/** Something that takes up ground. With no region it has the whole bed. */
interface OnGround {
  region?: Shape | undefined;
}

/** Whether something is on a spot in the bed. */
export const isOn = ({ region }: OnGround, spot: Vec): boolean => !region || contains(region, spot);

/** Once crops are on this much of its ground, no green manure worth speaking of is left. */
const MOST_OF_GROUND = 0.6;
/** Nobody sows a green manure in the strip that is left when crops have all but this much. */
const NEXT_TO_NOTHING = 0.1;

/** Whether these take most of some ground between them. */
export function takesMost(uses: readonly OnGround[], ground: readonly Vec[]): boolean {
  const taken = ground.filter((spot) => uses.some((use) => isOn(use, spot)));
  return taken.length >= MOST_OF_GROUND * ground.length;
}

/**
 * The ground that a green manure is on, as points spread over it, and what has gone into the bed
 * since, in order. One that was added as a planting has its own ground. Any other was sown beside
 * what stood in the bed that day, or was due in by then, and is beside what comes too soon to cut
 * it down for. When either would leave next to nothing of the bed for it, that was not so: it was
 * undersown, or nobody logged the clearing, or the new crop takes its place. `here` is the bed's
 * lines.
 */
export function greenManureGround(
  sown: LedgerLine,
  bed: Pick<Bed, 'id' | 'shape'>,
  here: readonly LedgerLine[],
  { plantings, crops }: Pick<SoilContext, 'plantings' | 'crops'>,
): { ground: Vec[]; since: (OnGround & { day: ISODate })[] } {
  const others = plantings.filter(
    (p) => p.bedId === bed.id && p.deletedAt === null && !isGreenManure(p, crops),
  );
  const [stood, soon]: [OnGround[], OnGround[]] = [[], []];
  for (const p of others) {
    const crop = crops(p.cropId);
    const use = crop && groundUseOn(sown.date, p, crop);
    const isOver = !use || use.state === 'gone' || (use.to !== null && use.to <= sown.date);
    const wentIn = wentInOn(p);
    // What went in after the sowing counts, even if it has failed since or was planned to be over.
    if ((isOver || p.failed) && !(wentIn && wentIn > sown.date)) continue;
    // By the day it was due as well, so that nothing changes when somebody logs a late one.
    const due = isOver ? wentIn : dueInOn(p);
    if (!due || due <= sown.date) stood.push(p);
    else if (cutDownWindow(due).from <= sown.date) soon.push(p);
  }
  const all = samplePoints(sown.region ?? localBedShape(bed.shape));
  const beside = (ground: Vec[], uses: OnGround[]) => {
    const free = ground.filter((spot) => !uses.some((use) => isOn(use, spot)));
    return free.length < NEXT_TO_NOTHING * all.length ? ground : free;
  };
  const ground = isFromPlanting(sown) ? all : beside(beside(all, stood), soon);

  // The next green manure takes its place as well as any crop does.
  const greens = here.filter((a) => a.kind === 'green-manure-sown');
  const since = [
    ...others.map((p) => ({ day: wentInOn(p) ?? '', region: p.region })),
    ...greens.map((a) => ({ day: a.date, region: a.region })),
  ]
    .filter((use) => use.day > sown.date)
    .sort((a, b) => a.day.localeCompare(b.day));
  return { ground, since };
}

/** The latest line of some kinds, if it is less than `withinDays` old on a day. */
export function latest(
  ledger: readonly Amendment[],
  kinds: readonly Amendment['kind'][],
  on: ISODate,
  withinDays = Number.POSITIVE_INFINITY,
): Amendment | undefined {
  return ledger.findLast(
    (a) => kinds.includes(a.kind) && a.date <= on && daysBetween(a.date, on) < withinDays,
  );
}

const ROTTED = '(rotted|composted|broken down)';
const freshWords = [
  /\bfresh(ly)?\b/i,
  /\braw\b/i,
  new RegExp(`\\bun-?${ROTTED}`, 'i'),
  new RegExp(
    `\\b(not|half|semi|part|partly|partially|barely)\\b[ -]?([a-z]+[ -]){0,2}${ROTTED}`,
    'i',
  ),
  /\b(days?|weeks?) old\b/i,
];
const rottedWords = [/\bnot fresh\b/i, new RegExp(`\\b${ROTTED}`, 'i'), /\b(aged|years? old)\b/i];

/**
 * Whether manure went on fresh. The user's tick wins, then the words they wrote. Undefined when
 * neither says.
 */
export function isFresh(manure: Amendment): boolean | undefined {
  if (manure.fresh !== undefined) return manure.fresh;
  const says = (words: RegExp[]) => words.some((w) => w.test(manure.material ?? ''));
  if (says(rottedWords.slice(0, 1))) return false;
  if (says(freshWords)) return true;
  return says(rottedWords) ? false : undefined;
}

/** The repository writes a new bed and the line for its first cover in one go. */
const TOGETHER_MS = 1000;

/**
 * What was on the bed that day. Pass every line, later ones too: a bed whose ledger never mentions
 * a cover (or a mulch) has always had its current one, and otherwise it was bare before the first
 * line, unless it came to the app with that cover on.
 */
export function surfaceOn(
  bed: Pick<Bed, 'id' | 'cover' | 'mulch' | 'createdAt'>,
  amendments: readonly Amendment[],
  on: ISODate,
): { cover: Cover; coveredOn?: ISODate; mulch: Mulch; mulchedOn?: ISODate } {
  const all = ledgerFor(bed.id, amendments, '9999-12-31');
  const lineOf = (kinds: Amendment['kind'][]) => {
    const lines = all.filter((a) => kinds.includes(a.kind));
    const cameWithBed = lines[0] && Math.abs(lines[0].createdAt - bed.createdAt) < TOGETHER_MS;
    const line = lines.findLast((a) => a.date <= on) ?? (cameWithBed ? lines[0] : undefined);
    return { never: lines.length === 0, line };
  };
  const covering = lineOf(['covered', 'uncovered']);
  const mulching = lineOf(['mulch', 'mulch-removed']);
  const cover = covering.never ? bed.cover : (covering.line?.cover ?? 'open');
  const mulch = mulching.never ? bed.mulch : (mulching.line?.mulch ?? 'none');
  return {
    cover,
    ...(covering.line && cover !== 'open' ? { coveredOn: covering.line.date } : {}),
    mulch,
    ...(mulching.line && mulch !== 'none' ? { mulchedOn: mulching.line.date } : {}),
  };
}

export interface PhReading {
  ph: number;
  date: ISODate;
  /** False when the bed was limed, fed or manured in the three months before (RHS). */
  reliable: boolean;
}

/**
 * Lime, feed and organic matter upset a pH test for this long (RHS, lime and liming). The same gap
 * keeps lime and manure apart.
 */
export const PH_SETTLES_DAYS = 90;
export const upsetsPh = ['lime', 'fertiliser', 'manure', 'compost', 'leafmould'] as const;

/** The last pH test in two years, unless lime has gone on since and changed it. */
export function phOn(ledger: readonly Amendment[], on: ISODate): PhReading | null {
  const past = ledger.filter((a) => a.date <= on);
  const at = past.findLastIndex((a) => a.kind === 'ph-test' && a.ph !== undefined);
  const test = past[at];
  if (test?.ph === undefined || daysBetween(test.date, on) >= PH_LASTS_DAYS) return null;
  // By their order and not their dates, because people test and lime on the same day.
  const [before, after] = [past.slice(0, at), past.slice(at + 1)];
  if (after.some((a) => a.kind === 'lime')) return null;
  return {
    ph: test.ph,
    date: test.date,
    reliable: !latest(before, upsetsPh, test.date, PH_SETTLES_DAYS),
  };
}

/** How long a pH test, or a dressing of lime, is worth going by. Our own reading: two years. */
export const PH_LASTS_DAYS = 730;

/**
 * The reading to plan with. Beds on one plot have much the same soil, so a test in another bed will
 * do for one that has none of its own, as long as neither has been limed.
 */
export function phFor(
  bedId: string,
  amendments: readonly Amendment[],
  on: ISODate,
): { ph: number; date: ISODate; elsewhere: boolean } | null {
  const ledger = ledgerFor(bedId, amendments, on);
  const own = phOn(ledger, on);
  if (own?.reliable) return { ph: own.ph, date: own.date, elsewhere: false };
  if (latest(ledger, ['lime'], on, PH_LASTS_DAYS)) return null;

  const others = new Set(amendments.map((a) => a.bedId));
  others.delete(bedId);
  const readings = [...others].flatMap((id) => {
    const lines = ledgerFor(id, amendments, on);
    // As it was on the day: lime put on since says nothing about this bed.
    const then = lines.slice(0, lines.findLastIndex((a) => a.kind === 'ph-test') + 1);
    const reading = phOn(then, on);
    if (!reading?.reliable || latest(then, ['lime'], reading.date, PH_LASTS_DAYS)) return [];
    return { ph: reading.ph, date: reading.date, elsewhere: true };
  });
  return readings.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

/**
 * The plot is not dug, so a green manure is cut down and left on the bed under cardboard. That takes
 * six to eight weeks before the next crop goes in
 * (https://www.rhs.org.uk/advice/grow-your-own/in-month/september-jobs). The records call it
 * 'green-manure-dug-in' all the same, from before that was so.
 */
const UNDER_COVER_DAYS = 42;
/** One that was dug in after all has to be left for a month (RHS, green manures). */
const DUG_IN_DAYS = 28;

/** When to cut down a green manure so that the ground is ready on a date. */
export const cutDownWindow = (ready: ISODate): DateWindow => ({
  from: addDays(ready, -UNDER_COVER_DAYS - 14),
  to: addDays(ready, -UNDER_COVER_DAYS),
});

/** For how long after its end nothing should be sown there. */
export const restDaysOf = ({ kind }: Pick<Amendment, 'kind'>): number =>
  kind === 'green-manure-dug-in' ? UNDER_COVER_DAYS : DUG_IN_DAYS;

const endsGreenManure: Amendment['kind'][] = ['green-manure-dug-in', 'dug', 'forked'];

/**
 * When a green manure has to go, so that it does not flower. RHS: a summer one stands two or three
 * months, and a winter one goes in the following spring.
 */
export function beforeItFlowers(sown: ISODate): DateWindow {
  if (monthOf(sown) < 8) return { from: addDays(sown, 60), to: addDays(sown, 90) };
  const year = yearOf(sown) + 1;
  return { from: onYear('03-01', year), to: onYear('04-15', year) };
}

/** The line that ended a green manure. Digging or forking the bed over ends it too. */
export function turnedInOn(sown: Amendment, ledger: readonly LedgerLine[]): LedgerLine | undefined {
  return ledger
    .filter((a) => endsGreenManure.includes(a.kind) && a.date > sown.date)
    .filter((a) => a.ends === undefined || a.ends === sown.id)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/**
 * The green manures that are growing in a bed on a day, in the order they were sown. One with no
 * end on record is taken as gone after a year.
 */
export function greenManuresOn(ledger: readonly LedgerLine[], on: ISODate): LedgerLine[] {
  const past = ledger.filter((a) => a.date <= on);
  const isRecent = (a: LedgerLine) => daysBetween(a.date, on) < 365;
  return past.filter((a) => a.kind === 'green-manure-sown' && isRecent(a) && !turnedInOn(a, past));
}

/** The last green manure that is still growing, or else one whose ground is not ready yet. */
export function greenManureOn(
  ledger: readonly LedgerLine[],
  on: ISODate,
):
  | { state: 'growing'; sown: Amendment }
  | { state: 'resting'; until: ISODate; ended: Amendment }
  | null {
  const sown = greenManuresOn(ledger, on).at(-1);
  if (sown) return { state: 'growing', sown };
  const past = ledger.filter((a) => a.date <= on && daysBetween(a.date, on) < 365);
  const ended = past
    .flatMap((a) => {
      if (a.kind === 'green-manure-sown') return turnedInOn(a, past) ?? [];
      return a.kind === 'green-manure-dug-in' ? a : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  if (!ended) return null;
  const until = addDays(ended.date, restDaysOf(ended));
  return until > on ? { state: 'resting', until, ended } : null;
}

/** Whether something put organic matter on the bed. */
export const isOrganic = (a: Amendment): boolean =>
  a.kind === 'manure' ||
  a.kind === 'compost' ||
  a.kind === 'green-manure-dug-in' ||
  (a.kind === 'mulch' && a.mulch === 'compost');

/** Manure or compost feeds a bed for about this long. */
const FED_DAYS = 365;

/** What the bed was last fed with, if it still has something of that on a day. */
export function fedOn(
  bedId: string,
  amendments: readonly Amendment[],
  date: ISODate,
): Amendment | undefined {
  const fed = ledgerFor(bedId, amendments, date).findLast(isOrganic);
  return fed && daysBetween(fed.date, date) < FED_DAYS ? fed : undefined;
}
