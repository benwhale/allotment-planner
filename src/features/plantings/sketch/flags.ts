/** Which plans are not in a good place, so that their tiles can say it with nobody asking. */
import type { Bed } from '@/domain/types';
import { leaderOf } from '../model/mix';
import { adviceOn, plannedWith } from '../model/plan';
import type { Now } from './data';

export type Flag = 'avoid' | 'caution';

/** By the first of the repeat sowings that a plan goes with, or by the plan itself. */
export type Flags = Readonly<Record<string, Flag>>;

type Judged = Pick<Now, 'all' | 'beds' | 'growing' | 'advice'>;

/**
 * Finds the most serious thing that the sheet of each plan has to say, if it is more than a tip.
 * That takes a phone too long with a whole plot full of plans, so a bed where nothing has changed
 * since the last time keeps what was found then.
 */
export function createFlags(): (now: Judged) => Flags {
  let last = new Map<string, { basis: readonly unknown[]; flags: Flags }>();
  return (now) => {
    const { growing, advice } = now;
    const { amendments, problemLogs, crops, around } = advice;
    const next: typeof last = new Map();
    for (const bed of now.beds) {
      const here = now.all.filter(({ row }) => row.bedId === bed.id);
      const basis = [bed, growing, amendments, problemLogs, crops, around, ...here];
      const before = last.get(bed.id);
      next.set(
        bed.id,
        before && isSame(before.basis, basis)
          ? before
          : { basis, flags: flagsIn(bed, { ...now, all: here }) },
      );
    }
    last = next;
    return Object.assign({}, ...[...next.values()].map(({ flags }) => flags));
  };
}

const isSame = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((part, i) => part === b[i]);

/** Repeat sowings that are to come stand in one bed, whatever became of the others. */
function flagsIn(bed: Bed, { all, growing, advice: records }: Judged): Flags {
  const flags: Record<string, Flag> = {};
  const seen = new Set<string>();
  for (const planting of all) {
    const group = groupOf(planting.row);
    // What is to grow among a plan is on the tile of that.
    const isAlong = leaderOf(planting, all) !== planting;
    if (planting.status !== 'planned' || isAlong || seen.has(group)) continue;
    seen.add(group);
    const [worst] = adviceOn(plannedWith(planting, all), bed, { all, growing, records });
    if (worst && worst.level !== 'tip') flags[group] = worst.level;
  }
  return flags;
}

/** Repeat sowings are one crop to the sketch, with one tile. */
export const groupOf = ({
  id,
  successionGroupId,
}: {
  id: string;
  successionGroupId?: string | undefined;
}): string => successionGroupId ?? id;
