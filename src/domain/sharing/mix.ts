/** Where every plant goes when several crops share the same ground. */
import { type Fit, fitAmong, fitPlants, type Spacing, spacingOf, type Way } from '../spacing';
import type { Crop, ISODate, Planting, Shape } from '../types';
import { canCarry, wayToShare } from './way';

export interface Member {
  planting: Pick<
    Planting,
    'id' | 'hostId' | 'layout' | 'spacing' | 'rowDirectionDeg' | 'plantCount'
  >;
  /** With what its variety changes. */
  crop: Crop;
  /** Its ground, bed-local. */
  region: Shape;
  /** Its time in the ground, as `groundPeriod` has it. */
  from: ISODate | null;
  until: ISODate | null;
}

/**
 * Sets out crops that grow among each other: the host as if it were alone, then the others round
 * it in the order in which they go in, each keeping off what is there already. Without the host,
 * the first one that went in takes its place.
 */
export function fitMix(members: readonly Member[]): Map<string, Fit> {
  const inOrder = [...members].sort((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
  const host = hostIn(inOrder);
  const fits = new Map<string, Fit>();
  if (!host) return fits;
  fits.set(host.planting.id, fitAlone(host));
  const guests = inOrder.filter((m) => m !== host);
  const wayOf = (m: Member): Way => wayToShare(carrierFor(m).crop, m.crop, m.planting.layout);
  const carrierFor = (m: Member): Member => {
    const carrier = canCarry(host.crop) ? host : guests.find((g) => canCarry(g.crop));
    const climbs =
      carrier && m !== carrier && wayToShare(carrier.crop, m.crop, m.planting.layout) === 'climbs';
    return climbs ? carrier : host;
  };
  // Climbers come last, so that what they climb is there, also when that is a guest itself.
  const isClimbing = (m: Member) => wayOf(m) === 'climbs';
  for (const m of [
    ...guests.filter((g) => !isClimbing(g)),
    ...guests.filter((g) => isClimbing(g)),
  ]) {
    const way = wayOf(m);
    const { layout, plantCount } = m.planting;
    const spacing = way === 'covers' ? sprawling(m) : spacingOf(m.crop, m.planting);
    const others = guests.flatMap((g) => {
      const fit = fits.get(g.planting.id);
      const isInTheWay = fit && !isClimbing(g) && isThereWith(g, m);
      return isInTheWay ? [{ ...fit, sprawls: wayOf(g) === 'covers' }] : [];
    });
    const stands = fits.get(carrierFor(m).planting.id) as Fit;
    fits.set(
      m.planting.id,
      fitAmong(m.region, stands, { way, spacing, layout, plantCount, others }),
    );
  }
  return fits;
}

/** The one that the others name. After an undo that one can name another itself. */
function hostIn(members: readonly Member[]): Member | undefined {
  const isNamed = ({ planting: { id } }: Member) => members.some((m) => m.planting.hostId === id);
  const isGuest = ({ planting: { hostId } }: Member) =>
    members.some((m) => m.planting.id === hostId);
  return members.find((m) => isNamed(m) && !isGuest(m)) ?? members[0];
}

function fitAlone({ region, crop, planting }: Member): Fit {
  const { layout, rowDirectionDeg, plantCount } = planting;
  return fitPlants(region, spacingOf(crop, planting), layout, { rowDirectionDeg, plantCount });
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

const isThereWith = (a: Member, b: Member): boolean =>
  (a.until === null || b.from === null || a.until > b.from) &&
  (b.until === null || a.from === null || b.until > a.from);
