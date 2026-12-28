/** The ground of a bed that is free from a day on, and until when. */
import { addDays } from '../dates';
import { area, intersectionArea, overlapFraction } from '../geometry';
import { groundIn, type Neighbour } from '../grow-list/slot';
import type { Bed, ISODate, Rect } from '../types';
import type { Site, Standing } from './sites';
import { FOR_GOOD } from './timing';

/** Free ground in a bed. */
export interface Gap {
  bed: Bed;
  from: ISODate;
  /** The day on which something else goes in there. Null when nothing is planned. */
  until: ISODate | null;
  /** What that is. */
  next: { cropId: string; isDrafted?: true } | null;
  /** The largest free piece that is square, bed-local. */
  ground: Rect;
  /** How much of the bed that is, from 0 to 1. */
  share: number;
}

/** Ground that is free for less than three weeks is no use to a crop. */
const LEAST_DAYS = 21;
/** How far ahead it is worth looking for one. */
export const YEAR_DAYS = 365;
/** A corner of this much is nothing to speak of. */
const CORNER = 0.02;
/** Ground that is mostly in a gap that was found already is no other one. */
const SAME_SHARE = 0.6;

const neighbourOf = ({ plantingId: id, crop, region, from, until }: Standing): Neighbour => ({
  id,
  region,
  noun: crop.name,
  from: from || null,
  until: until === FOR_GOOD ? null : until,
  soonest: null,
});

/** What is free on a day, and stays so for three weeks or more. */
function gapOn({ bed, standing }: Pick<Site, 'bed' | 'standing'>, day: ISODate): Gap | null {
  const place = { bed, neighbours: standing.map(neighbourOf) };
  const { largest } = groundIn(place, day, addDays(day, LEAST_DAYS - 1));
  if (!largest) return null;
  const [next] = standing
    .filter(
      ({ from, region }) =>
        from > day && (!region || intersectionArea(region, largest) > area(largest) * CORNER),
    )
    .sort((a, b) => a.from.localeCompare(b.from));
  const whole = groundIn({ bed, neighbours: [] }, day, null).largest;
  return {
    bed,
    from: day,
    until: next?.from ?? null,
    next: next ? { cropId: next.crop.id, ...(next.isDrafted && { isDrafted: true }) } : null,
    ground: largest,
    share: whole ? Math.min(1, area(largest) / area(whole)) : 1,
  };
}

/**
 * The gaps of a bed that begin by a day: what is free now, and what comes free as each crop goes. A
 * piece that is part of a gap from before is not named twice.
 */
export function gapsOf(site: Pick<Site, 'bed' | 'standing'>, today: ISODate, by: ISODate): Gap[] {
  const goes = site.standing.flatMap(({ until }) => (until > today && until <= by ? until : []));
  const found: Gap[] = [];
  for (const day of [...new Set([today, ...goes])].sort()) {
    const gap = gapOn(site, day);
    if (!gap) continue;
    const isKnown = found.some(
      (other) =>
        (other.until === null || other.until > day) &&
        overlapFraction(gap.ground, other.ground) >= SAME_SHARE,
    );
    if (!isKnown) found.push(gap);
  }
  return found;
}
