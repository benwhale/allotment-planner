/** Reading a bed's ledger of what was done to its soil. */
import { addDays, daysBetween, monthOf, onYear, yearOf } from '../dates';
import { area, overlapFraction } from '../geometry';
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
export function ledgerFor(
  bedId: string,
  amendments: readonly Amendment[],
  until: ISODate,
): Amendment[] {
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

/** A crop on this much of a bed has it more or less to itself. */
const MOST_OF_BED = 0.6;
const shareOf = (bed: Pick<Bed, 'shape'>, region: Shape | undefined) =>
  region ? area(region) / area(bed.shape) : 1;
export const fillsBed = (bed: Pick<Bed, 'shape'>, region: Shape | undefined): boolean =>
  shareOf(bed, region) >= MOST_OF_BED;

/** The day a planting was logged as going in the ground. Pricking out does not count. */
export const wentInOn = ({ plan, actual }: Planting): ISODate | undefined =>
  actual.plantOut ?? (plan.plantOut ? undefined : actual.sowDirect);

/**
 * The ledger with what the plantings say about the soil, which is what the rest of this folder
 * needs. A green manure can be added as a planting, and then counts as sown, and as dug in when it
 * is cleared. And one is gone, whether or not anyone logged digging it in, once crops have gone into
 * most of its ground.
 */
export function fullLedger({ beds, plantings, amendments, crops }: SoilContext): Amendment[] {
  const live = plantings.filter((p) => p.bedId && p.deletedAt === null);
  const isGreen = (p: Planting) => crops(p.cropId)?.rotationGroup === 'green-manure';
  const line = (
    { id, createdAt, updatedAt, rev, bedId }: Amendment | Planting,
    kind: Amendment['kind'],
    date: ISODate,
    material?: string,
  ): Amendment => ({
    id: `${id}:${kind}`,
    createdAt,
    updatedAt,
    deletedAt: null,
    rev,
    bedId: bedId ?? '',
    date,
    kind,
    ...(material ? { material } : {}),
  });

  const regions = new Map<string, Shape>();
  const planted = live.flatMap((p) => {
    const { sowDirect, clear } = p.actual;
    if (!isGreen(p) || p.failed || !sowDirect) return [];
    const name = crops(p.cropId)?.name;
    const sown = line(p, 'green-manure-sown', sowDirect, name);
    if (p.region) regions.set(sown.id, p.region);
    return [sown, ...(clear ? [line(p, 'green-manure-dug-in', clear, name)] : [])];
  });
  const lines = [...amendments, ...planted].filter((a) => a.deletedAt === null);

  const overtaken = lines.flatMap((sown) => {
    const bed = beds.find((b) => b.id === sown.bedId);
    if (sown.kind !== 'green-manure-sown' || !bed) return [];
    const here = lines.filter((a) => a.bedId === bed.id);
    if (turnedInOn(sown, here)) return [];

    const since = live
      .flatMap((p) => {
        const day = wentInOn(p);
        const isNext = day && day > sown.date && p.bedId === bed.id && !isGreen(p);
        return isNext ? [{ day, region: p.region }] : [];
      })
      .sort((a, b) => a.day.localeCompare(b.day));
    const ground = regions.get(sown.id);
    const counted: Shape[] = [];
    let share = 0;
    for (const { day, region } of since) {
      const own = ground && region ? overlapFraction(ground, region) : shareOf(bed, region);
      // Two crops in turn on the same ground count once.
      const isRepeat = region && counted.some((c) => overlapFraction(c, region) >= 0.1);
      share = Math.max(own, isRepeat ? share : share + own);
      if (region) counted.push(region);
      if (share < MOST_OF_BED) continue;
      // Nobody knows the day it was dug in, so it gets the benefit of the doubt.
      const inTime = addDays(day, -GREEN_MANURE_RESTS_DAYS);
      const date = inTime > sown.date ? inTime : addDays(sown.date, 1);
      return [line(sown, 'green-manure-dug-in', date, sown.material)];
    }
    return [];
  });
  return [...lines, ...overtaken];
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

/** Green manure needs about a month to break down before anything is sown (RHS, green manures). */
export const GREEN_MANURE_RESTS_DAYS = 28;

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
export function turnedInOn(sown: Amendment, ledger: readonly Amendment[]): Amendment | undefined {
  return ledger
    .filter((a) => endsGreenManure.includes(a.kind) && a.date > sown.date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/**
 * A green manure that is still growing, or was dug in less than a month ago. One with no digging-in
 * on record is taken as gone after a year.
 */
export function greenManureOn(
  ledger: readonly Amendment[],
  on: ISODate,
):
  | { state: 'growing'; sown: Amendment }
  | { state: 'resting'; until: ISODate; dugIn: Amendment }
  | null {
  const last = latest(ledger, ['green-manure-sown', 'green-manure-dug-in'], on, 365);
  if (!last) return null;
  const past = ledger.filter((a) => a.date <= on);
  const dugIn = last.kind === 'green-manure-dug-in' ? last : turnedInOn(last, past);
  if (!dugIn) return { state: 'growing', sown: last };
  const until = addDays(dugIn.date, GREEN_MANURE_RESTS_DAYS);
  return until > on ? { state: 'resting', until, dugIn } : null;
}

/** Whether something put organic matter on the bed. */
export const isOrganic = (a: Amendment): boolean =>
  a.kind === 'manure' ||
  a.kind === 'compost' ||
  a.kind === 'green-manure-dug-in' ||
  (a.kind === 'mulch' && a.mulch === 'compost');
