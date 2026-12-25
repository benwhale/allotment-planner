/** Where every plant goes when several crops share the same ground. */
import { daysBetween } from '../dates';
import {
  type Fit,
  fitAmong,
  fitBeside,
  type Joining,
  type Spacing,
  spacingOf,
  type Way,
} from '../spacing';
import type { Crop, Planting, Shape } from '../types';
import { isThereWith, MAKES_WAY_DAYS, type Stay } from './grower';
import { isSprawling, wayToShare } from './way';

export interface Member extends Stay {
  planting: Pick<
    Planting,
    'id' | 'hostId' | 'layout' | 'spacing' | 'support' | 'rowDirectionDeg' | 'plantCount'
  > &
    Partial<Pick<Planting, 'createdAt'>>;
  /** With what its variety changes. */
  crop: Crop;
  /** Its ground, bed-local. */
  region: Shape;
}

/**
 * Sets out crops that grow among each other: the host as if it were alone, then the others round
 * it in the order in which they go in, each keeping off what is there already. Pass all that ever
 * grew there together, also a host that is gone, so that the rest stay where they are.
 */
export function fitMix(members: readonly Member[]): Map<string, Fit> {
  const sorted = [...members].sort(byStart);
  const host = sorted.find((m) => isHostIn(sorted, m));
  const guests = sorted.filter((m) => m !== host);
  // Climbers come last, so that what they climb is there, also when that is a guest itself.
  const climbed = new Map(guests.map((m) => [m, climbedBy(m, sorted)]));
  const order = [
    ...(host ? [host] : []),
    ...guests.filter((m) => !climbed.get(m)),
    ...guests.filter((m) => climbed.get(m)),
  ];
  const fits = new Map<string, Fit>();
  for (const [n, m] of order.entries()) {
    const there = order.slice(0, n).filter((other) => isThereWith(other, m));
    const main = climbed.get(m) ?? there.find((o) => o === host) ?? there.find(isInRows);
    const others = there
      .filter((o) => o !== main && !climbed.get(o) && isInTheWay(o, m))
      .map((o) => ({ ...(fits.get(o.planting.id) as Fit), sprawls: isSprawling(o.crop) }));
    fits.set(
      m.planting.id,
      setOut(m, main && { main, fit: fits.get(main.planting.id) as Fit }, others),
    );
  }
  return fits;
}

/**
 * On the same day the one that was planned first has the first choice of places, and after that it
 * goes by name, so that the order in which they are given is all one.
 */
function byStart(a: Member, b: Member): number {
  const plannedOn = (m: Member) => m.planting.createdAt ?? 0;
  return (
    inOrder(a.from ?? '', b.from ?? '') ||
    plannedOn(a) - plannedOn(b) ||
    inOrder(a.crop.id, b.crop.id) ||
    inOrder(a.planting.id, b.planting.id)
  );
}

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The one that the others name. After an undo that one can name another itself. */
function isHostIn(members: readonly Member[], { planting }: Member): boolean {
  const isNamed = members.some((m) => m.planting.hostId === planting.id);
  return isNamed && !members.some((m) => m.planting.id === planting.hostId);
}

const wayOf = (main: Member, m: Member): Way => wayToShare(main.crop, m.crop, m.planting.layout);

/** What a crop goes up, if that is there with it. */
const climbedBy = (m: Member, all: readonly Member[]): Member | undefined =>
  all.find((other) => other !== m && wayOf(other, m) === 'climbs' && isThereWith(other, m));

/** Others can go by its rows, for want of a host. */
const isInRows = ({ planting, crop }: Member): boolean =>
  ['rows', 'block'].includes(planting.layout) && !isSprawling(crop);

/**
 * What is nearly over makes way for the next. A few that sprawl can go in before that, because
 * lettuces come out one by one. Rows of the next crop have to wait until all of them have.
 */
function isInTheWay({ until, soonest = until }: Member, { from, crop }: Member): boolean {
  const end = isSprawling(crop) ? soonest : until;
  return from === null || end === null || daysBetween(from, end) > MAKES_WAY_DAYS;
}

function setOut(
  m: Member,
  among: { main: Member; fit: Fit } | undefined,
  others: Joining['others'],
): Fit {
  const { layout, rowDirectionDeg, plantCount } = m.planting;
  const joining = { layout, rowDirectionDeg, plantCount, others, sprawls: isSprawling(m.crop) };
  if (!among) return fitBeside(m.region, { ...joining, spacing: spacingOf(m.crop, m.planting) });
  const way = wayOf(among.main, m);
  const spacing = way === 'covers' ? sprawling(m) : spacingOf(m.crop, m.planting);
  return fitAmong(m.region, among.fit, way, { ...joining, spacing });
}

/**
 * RHS on squash below sweetcorn: one plant to each square metre. Alone they would get more, but
 * here the ground is lent to them for as long as the tall crop leaves light on it.
 */
const SPRAWL_CM = 100;

function sprawling({ crop, planting }: Member): Spacing {
  const { inRowCm, betweenRowCm } = crop.spacing;
  return (
    planting.spacing ?? {
      inRowCm: Math.min(inRowCm, SPRAWL_CM),
      betweenRowCm: Math.min(betweenRowCm, SPRAWL_CM),
    }
  );
}
