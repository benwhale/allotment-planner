/** What could be sown or planted from the box, and when. */
import { daysBetween, yearOf } from '../dates';
import type { Start } from '../schedule';
import {
  comesFrom,
  type Packet,
  packetsIn,
  type SeedBox,
  startOf,
  type Wish,
  wishesIn,
} from './box';
import { isUsedUp } from './stock';

export interface Sowable extends Packet {
  /** How it is best started from now on, and when. */
  start: Start;
  /** What the plan already has for it, the first of it first. */
  inPlan: readonly Wish[];
}

export interface Sowables {
  now: Sowable[];
  /** In the next four weeks. */
  soon: Sowable[];
  /** Later in this calendar year. */
  later: Sowable[];
  nextYear: Sowable[];
}

const SOON_DAYS = 28;

/**
 * Every packet with something left in it, by when it can next be started in the way that suits best
 * then. Old seed may still come up, so it is there with its state. Old sets, tubers, cloves and
 * plants are not, because they do not keep.
 */
export function sowableFromBox(box: SeedBox): Sowables {
  const { frost, today } = box;
  const wishes = wishesIn(box);
  const rows = packetsIn(box)
    .filter((p) => !isUsedUp(p.packet) && (p.stock === 'seeds' || p.state !== 'replace'))
    .map(
      (p): Sowable => ({
        ...p,
        start: startOf(p, frost, today),
        inPlan: wishes.filter((wish) => comesFrom(wish, p)),
      }),
    );
  const when = ({ start }: Sowable): keyof Sowables => {
    if (start.isOpen) return 'now';
    const { from } = start.window;
    if (daysBetween(today, from) <= SOON_DAYS) return 'soon';
    return yearOf(from) === yearOf(today) ? 'later' : 'nextYear';
  };
  const rowsFor = (group: keyof Sowables) =>
    rows.filter((row) => when(row) === group).sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  /** The day that matters: when it closes for what is open, and when it opens for the rest. */
  const dayOf = ({ start }: Sowable) => {
    if (!start.isOpen) return start.window.from;
    return start.bestUntil < today ? start.window.to : start.bestUntil;
  };
  return {
    now: rowsFor('now'),
    soon: rowsFor('soon'),
    later: rowsFor('later'),
    nextYear: rowsFor('nextYear'),
  };
}
