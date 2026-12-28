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
];

/** Fields that hold one entry for each step of a crop, which are logged one at a time. */
const BY_ENTRY: readonly string[] = ['actual'];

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

/** What a merge set aside: the fields that lost, and what they held. A missing value was not set. */
export interface Lost {
  keys: string[];
  values: Record<string, unknown>;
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

function mergeEntries(base: unknown, winner: unknown, loser: unknown) {
  const [was, first, second] = [base, winner, loser].map(
    (v) => (v ?? {}) as Record<string, unknown>,
  ) as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
  const merged: Record<string, unknown> = {};
  let isLost = false;
  for (const k of new Set([...Object.keys(was), ...Object.keys(first), ...Object.keys(second)])) {
    const isChanged = !sameContent(first[k], was[k]);
    const isOther = !sameContent(second[k], was[k]) && !sameContent(first[k], second[k]);
    const value = isChanged || !isOther ? first[k] : second[k];
    if (isChanged && isOther) isLost = true;
    if (value !== undefined) merged[k] = value;
  }
  return { merged, isLost };
}

/**
 * One row that two devices may both have changed since `base`, the version they last shared.
 *
 * - Changed on one of them: that one.
 * - Different fields of a thing that stays: both changes.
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
  if (!mine || (base && isSameVersion(mine, base))) return { row: theirs, lost: null };
  if (base && isSameVersion(theirs, base)) return { row: mine, lost: null };
  if (changedFields(mine, theirs).length === 0) return { row: theirs, lost: null };

  const [winner, loser] = isLater(mine, theirs) ? [mine, theirs] : [theirs, mine];
  const whole = (): Merged => {
    const keys = contentKeys(winner, loser);
    const isEdit = loser.deletedAt === null && (!base || changedFields(base, loser).length > 0);
    return { row: winner, lost: isEdit ? { keys, values: pick(loser, keys) } : null };
  };
  if (winner.deletedAt !== null || loser.deletedAt !== null) return whole();
  if (!base || base.deletedAt !== null || !isLasting(table)) return whole();

  const byWinner = new Set(changedFields(base, winner));
  const byLoser = changedFields(base, loser);
  let row = winner;
  const lostKeys = new Set<string>();
  for (const key of byLoser) {
    if (sameContent(winner[key], loser[key])) continue;
    if (BY_ENTRY.includes(key)) {
      const { merged, isLost } = mergeEntries(base[key], winner[key], loser[key]);
      row = { ...row, [key]: merged };
      if (isLost) lostKeys.add(key);
      continue;
    }
    const partners = TOGETHER.filter((group) => group.includes(key)).flat();
    if ([key, ...partners].some((k) => byWinner.has(k))) lostKeys.add(key);
    else row = withFields(row, [key], pick(loser, [key]));
  }
  if (!isValid(row)) return whole();
  const keys = [...lostKeys];
  return { row, lost: keys.length > 0 ? { keys, values: pick(loser, keys) } : null };
}
