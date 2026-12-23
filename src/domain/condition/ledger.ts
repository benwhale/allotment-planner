/** Reading a bed's ledger of what was done to its soil. */
import { addDays, daysBetween } from '../dates';
import type { Amendment, Bed, Cover, Crop, ISODate, Mulch, Planting } from '../types';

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

/**
 * Green manures that were added as plantings, as ledger lines: sown, and dug in when cleared. Add
 * them to the amendments so that both ways of recording one count the same.
 */
export function greenManureLines(
  plantings: readonly Planting[],
  crops: (cropId: string) => Crop | undefined,
): Amendment[] {
  return plantings.flatMap((p) => {
    const crop = crops(p.cropId);
    if (!p.bedId || p.deletedAt !== null || crop?.rotationGroup !== 'green-manure') return [];
    const line = (kind: Amendment['kind'], date: ISODate): Amendment => ({
      id: `${p.id}:${kind}`,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      deletedAt: null,
      rev: p.rev,
      bedId: p.bedId ?? '',
      date,
      kind,
      material: crop.name,
    });
    const { sowDirect, clear } = p.actual;
    return [
      ...(sowDirect ? [line('green-manure-sown', sowDirect)] : []),
      ...(clear ? [line('green-manure-dug-in', clear)] : []),
    ];
  });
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

/**
 * Whether manure went on fresh. The user's tick wins, then the words they wrote. Undefined when
 * neither says.
 */
export function isFresh(manure: Amendment): boolean | undefined {
  if (manure.fresh !== undefined) return manure.fresh;
  const material = manure.material ?? '';
  if (/rotted|not fresh|composted|aged/i.test(material)) return false;
  return /fresh|\braw\b/i.test(material) ? true : undefined;
}

/** What was on the bed that day. The ledger knows; the bed's own fields fill in when it is empty. */
export function surfaceOn(
  bed: Pick<Bed, 'cover' | 'mulch'>,
  ledger: readonly Amendment[],
): { cover: Cover; coveredOn?: ISODate; mulch: Mulch; mulchedOn?: ISODate } {
  const covering = ledger.findLast((a) => a.kind === 'covered' || a.kind === 'uncovered');
  const mulching = ledger.findLast((a) => a.kind === 'mulch' || a.kind === 'mulch-removed');
  const cover = covering ? (covering.kind === 'covered' && covering.cover) || 'open' : bed.cover;
  const mulch = mulching ? (mulching.kind === 'mulch' && mulching.mulch) || 'none' : bed.mulch;
  return {
    cover,
    ...(covering && cover !== 'open' ? { coveredOn: covering.date } : {}),
    mulch,
    ...(mulching && mulch !== 'none' ? { mulchedOn: mulching.date } : {}),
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
  const test = ledger.findLast((a) => a.kind === 'ph-test' && a.ph !== undefined && a.date <= on);
  if (test?.ph === undefined || daysBetween(test.date, on) >= 730) return null;
  const limed = latest(ledger, ['lime'], on);
  if (limed && limed.date > test.date) return null;
  const before = ledger.filter((a) => a.date <= test.date);
  return {
    ph: test.ph,
    date: test.date,
    reliable: !latest(before, upsetsPh, test.date, PH_SETTLES_DAYS),
  };
}

/** Green manure needs about a month to break down before anything is sown (RHS, green manures). */
export const GREEN_MANURE_RESTS_DAYS = 28;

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
  if (last.kind === 'green-manure-sown') return { state: 'growing', sown: last };
  const until = addDays(last.date, GREEN_MANURE_RESTS_DAYS);
  return until > on ? { state: 'resting', until, dugIn: last } : null;
}

/** Whether something put organic matter on the bed. */
export const isOrganic = (a: Amendment): boolean =>
  a.kind === 'manure' ||
  a.kind === 'compost' ||
  a.kind === 'green-manure-dug-in' ||
  (a.kind === 'mulch' && a.mulch === 'compost');
