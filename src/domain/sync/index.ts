/**
 * How the changes of two devices become one (docs/03-architecture.md §8). Pure: which row wins, and
 * what it takes from the other. Where the rows are kept is up to `db/sync.ts`.
 */
import type { SyncMeta } from '../types';

export type SyncedRow = SyncMeta & Record<string, unknown>;

/**
 * Things that stay, and whose fields change at different times and in different places. Undo and
 * sync go field by field for these. A line in a log is taken whole.
 */
const LASTING: readonly string[] = [
  'plots',
  'beds',
  'areas',
  'trees',
  'structures',
  'plantings',
  'growItems',
];

export const isLasting = (table: string): boolean => LASTING.includes(table);

/** Fields that make sense only together, so both change or neither does. */
export const TOGETHER: readonly (readonly string[])[] = [
  ['bedId', 'region', 'hostId'], // measured from that bed, and shared with that planting
  ['cropId', 'varietyId', 'varietyName', 'seedPacketId', 'methodId'],
  ['plan', 'pinned'],
  ['start', 'methodId'], // the day on which that way of growing begins
  ['start', 'seasonYear'], // and the season in which that is
  ['kind', 'butt'],
  ['failed', 'failedWhy'],
];

/**
 * The same for a merge, where two people's worth of changes meet. A field is in one group only, so
 * that a group goes to one device whole: a way of growing fits its crop, and dates fit both.
 */
const MERGED_TOGETHER: readonly (readonly string[])[] = [
  // How many plants there are, and which way their rows run, is worked out for the place.
  ['plotId', 'bedId', 'region', 'hostId', 'rowDirectionDeg', 'plantCount'],
  [
    'cropId',
    'varietyId',
    'varietyName',
    'seedPacketId',
    'methodId',
    'layout',
    'spacing',
    'plan',
    'pinned',
    'start',
    'seasonYear',
  ],
  ['kind', 'butt'],
  ['x', 'y'],
  ['soilDepthCm', 'raised'],
  ['place', 'leftOut'],
  ['failed', 'failedWhy'],
];

const groupOf = (key: string): readonly string[] =>
  MERGED_TOGETHER.find((group) => group.includes(key)) ?? [key];

/** Fields that hold one entry for each step of a crop, which are logged one at a time. */
const BY_ENTRY: readonly string[] = ['actual', 'about'];

/** Equal in content, ignoring key order. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((k) => sameContent(left[k], right[k]));
}

/** The fields that differ between two states of a row, leaving out those that every write changes. */
export function changedFields(a: SyncedRow, b: SyncedRow): string[] {
  const keys = Object.keys({ ...a, ...b }).filter((k) => k !== 'updatedAt' && k !== 'rev');
  return keys.filter((k) => !sameContent(a[k], b[k]));
}

/** Whether two rows are the same version, without looking at what is in them. */
export function isSameVersion(a: SyncMeta, b: SyncMeta): boolean {
  return a.rev === b.rev && a.updatedAt === b.updatedAt && a.deletedAt === b.deletedAt;
}

/** What a merge set aside. `restoreLost` puts it back. */
export interface Lost {
  /** Whole fields, always with the ones that they belong with. */
  keys: string[];
  /** What they held. One that is missing here was not set. */
  values: Record<string, unknown>;
  /** Of a field with an entry for each step, only the entries that lost. Null = it had none. */
  entries?: Record<string, Record<string, unknown>>;
}

export interface Merged {
  row: SyncedRow;
  lost: Lost | null;
}

const pick = (row: SyncedRow, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(keys.filter((k) => row[k] !== undefined).map((k) => [k, row[k]]));

/** The row with some of its fields replaced. A field that `values` does not have is removed. */
export function withFields(
  row: SyncedRow,
  keys: readonly string[],
  values: Record<string, unknown>,
): SyncedRow {
  const kept = Object.entries(row).filter(([k]) => !keys.includes(k));
  return { ...Object.fromEntries(kept), ...values } as SyncedRow;
}

/** The row as it is now, with what a merge set aside in it again. */
export function restoreLost(row: SyncedRow, { keys, values, entries = {} }: Lost): SyncedRow {
  const next = withFields(row, keys, values);
  for (const [key, lost] of Object.entries(entries)) {
    const all = { ...(next[key] as Record<string, unknown> | undefined), ...lost };
    const kept = Object.fromEntries(Object.entries(all).filter(([, v]) => v !== null));
    if (isLeftOut(key, kept)) delete next[key];
    else next[key] = kept;
  }
  return next;
}

/** The later of two versions. Both devices have to choose the same one, so ties go by content. */
export function isLater(a: SyncedRow, b: SyncedRow): boolean {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  if (a.rev !== b.rev) return a.rev > b.rev;
  return JSON.stringify(a) > JSON.stringify(b);
}

/** Everything of a row that the owner wrote. */
const contentKeys = (...rows: SyncedRow[]): string[] =>
  [...new Set(rows.flatMap((r) => Object.keys(r)))].filter(
    (k) => !['id', 'createdAt', 'updatedAt', 'rev', 'deletedAt'].includes(k),
  );

/** Steps whose day both devices changed. Whether that day is only about right goes along with it. */
const settledSteps = (base: SyncedRow, winner: SyncedRow, loser: SyncedRow): Set<string> => {
  const [was, first, second] = [base, winner, loser].map(
    ({ actual }) => (actual ?? {}) as Record<string, unknown>,
  ) as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
  const steps = Object.keys({ ...was, ...first, ...second });
  return new Set(steps.filter((k) => first[k] !== was[k] && second[k] !== was[k]));
};

/** What is optional is left out when nothing is left in it. `actual` is always there. */
const isLeftOut = (key: string, entries: object): boolean =>
  key !== 'actual' && Object.keys(entries).length === 0;

/** `settled` are the entries that the winner decides, also where it did not change them. */
function mergeEntries(
  base: unknown,
  winner: unknown,
  loser: unknown,
  settled: ReadonlySet<string> = new Set(),
) {
  type Entries = Record<string, unknown>;
  const [was, first, second] = [base ?? {}, winner ?? {}, loser ?? {}] as [
    Entries,
    Entries,
    Entries,
  ];
  const merged: Entries = {};
  const lost: Entries = {};
  for (const k of new Set([...Object.keys(was), ...Object.keys(first), ...Object.keys(second)])) {
    const isByWinner = settled.has(k) || !sameContent(first[k], was[k]);
    const isByLoser = !sameContent(second[k], was[k]);
    const value = isByLoser && !isByWinner ? second[k] : first[k];
    if (value !== undefined) merged[k] = value;
    if (isByWinner && isByLoser && !sameContent(first[k], second[k])) lost[k] = second[k] ?? null;
  }
  return { merged, lost };
}

/**
 * One row that two devices may both have changed since `base`, the version they last shared.
 *
 * - Changed on one of them: that one. A change that was taken back is none.
 * - Different fields of a thing that stays: both changes. The row is a new version then, which
 *   neither device has, so it has to be sent.
 * - The same field, or a line in a log: the later one, and `lost` has the other.
 * - Deleted on one and changed on the other: the later one. A deletion that loses is not `lost`,
 *   because the thing is there to be deleted again.
 *
 * `isValid` says whether a mixture of the two can be stored. If not, the later row wins whole.
 */
export function mergeRow(
  table: string,
  base: SyncedRow | undefined,
  mine: SyncedRow | undefined,
  theirs: SyncedRow,
  isValid: (row: SyncedRow) => boolean = () => true,
): Merged {
  if (!mine || changedFields(mine, theirs).length === 0) return { row: theirs, lost: null };
  if (base && changedFields(base, mine).length === 0) return { row: theirs, lost: null };
  if (base && changedFields(base, theirs).length === 0) return { row: mine, lost: null };

  const [winner, loser] = isLater(mine, theirs) ? [mine, theirs] : [theirs, mine];
  const whole = (): Merged => {
    if (loser.deletedAt !== null) return { row: winner, lost: null };
    const all = contentKeys(winner, loser);
    // The steps of a crop that only the winner has stay when the rest is put back.
    const stepped = all.filter((k) => BY_ENTRY.includes(k));
    const keys = all.filter((k) => !stepped.includes(k));
    const lost: Lost = { keys, values: pick(loser, keys) };
    if (stepped.length === 0) return { row: winner, lost };
    return { row: winner, lost: { ...lost, entries: pick(loser, stepped) as Lost['entries'] } };
  };
  if (winner.deletedAt !== null || loser.deletedAt !== null) return whole();
  if (!base || base.deletedAt !== null || !isLasting(table)) return whole();

  const byWinner = new Set(changedFields(base, winner));
  let mixture = winner;
  const lostKeys: string[] = [];
  const entries: Record<string, Record<string, unknown>> = {};
  for (const group of new Set(changedFields(base, loser).map(groupOf))) {
    const key = group[0] ?? '';
    if (BY_ENTRY.includes(key)) {
      const settled = key === 'about' ? settledSteps(base, winner, loser) : undefined;
      const { merged, lost } = mergeEntries(base[key], winner[key], loser[key], settled);
      mixture = withFields(mixture, [key], isLeftOut(key, merged) ? {} : { [key]: merged });
      if (Object.keys(lost).length > 0) entries[key] = lost;
    } else if (!group.some((k) => byWinner.has(k))) {
      mixture = withFields(mixture, group, pick(loser, group));
    } else if (!group.every((k) => sameContent(winner[k], loser[k]))) {
      lostKeys.push(...group);
    }
  }
  if (!isValid(mixture)) return whole();
  const isMixed = changedFields(mixture, winner).length > 0;
  const row = isMixed
    ? { ...mixture, updatedAt: winner.updatedAt, rev: Math.max(mine.rev, theirs.rev) + 1 }
    : winner;
  const hasEntries = Object.keys(entries).length > 0;
  if (lostKeys.length === 0 && !hasEntries) return { row, lost: null };
  const lost: Lost = { keys: lostKeys, values: pick(loser, lostKeys) };
  return { row, lost: hasEntries ? { ...lost, entries } : lost };
}
