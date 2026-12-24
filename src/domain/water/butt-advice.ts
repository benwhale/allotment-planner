/**
 * Where a water butt would earn its keep, and how big it should be (docs/03-architecture.md §5.9,
 * research 03 §5). Every tip carries the numbers it rests on, so that the screen can explain it.
 */
import { centroid, distanceToShape, outline } from '../geometry';
import type { BedInfluences } from '../influences';
import type { ClimateStats, Plot, Shape, Structure } from '../types';
import { usualSoak } from './amounts';
import {
  type Grounds,
  type Spot,
  spotByBeds,
  spotByRoof,
  thirstOf,
  usualWeather,
  walkFrom,
} from './butt-spot';
import { type Butt, FIRST_FLUSH_MM, isButt, roofM2Of, roofOf, roofYieldL } from './butts';

export interface ButtAdvice {
  /** Stable, for remembering that a tip was dismissed. */
  key: string;
  /**
   * `link`: a butt stands by a roof, but nobody has said that the roof fills it. `add`: a roof with
   * no butt. `add-capacity`: its butts are too small for it. `move`: a better place by the same
   * roof. `no-roof`: the plot has no roof and no butt yet, so the figures are those of a small shed,
   * and the spot is the best one for a butt that is filled by hand.
   */
  kind: 'link' | 'add' | 'add-capacity' | 'move' | 'no-roof';
  roofId?: string;
  /** The butt to link or move. */
  buttId?: string;
  /** The size to buy or, for `link` and `move`, the size it has. */
  capacityL: number;
  /** How many good soaks of a usual bed there are in it. */
  soaks: number;
  roofM2: number;
  /** What the roof sheds in an ordinary year, and in one storm of 10 mm. */
  yearL: number;
  stormL: number;
  /** Where to stand it. Missing when there is no room for it, or no bed to water. */
  spot?: Spot;
  /** For `move`: the walk from where it stands now. */
  walkNowM?: number;
}

/** Butts as they are sold, up to a second-hand bulk tank, with the ground that each one takes. */
const SIZES = [
  { litres: 100, radiusCm: 20 },
  { litres: 200, radiusCm: 34 },
  { litres: 300, radiusCm: 40 },
  { litres: 500, radiusCm: 45 },
  { litres: 1000, radiusCm: 65 },
];

/**
 * British Standard 8515 stores 5% of what a roof yields in a year, which is some 18 days' worth, as
 * long as that much is used. The beds of a plot use far more.
 */
const STORED_SHARE = 0.05;
/** Butts that hold this much of it, before it is rounded up to a size on sale, are good enough. */
const ENOUGH_SHARE = 0.6;
const STORM_MM = 10;
/** Days with rain in an ordinary year. Each of them wets the roof first. */
const RAIN_DAYS = 150;
/** 1.8 by 2.4 m. */
const SMALL_SHED_M2 = 4.3;
const BY_THE_ROOF_CM = 100;
/** Moving a butt is work: it has to save at least this much of the walk. */
const WORTH_MOVING = { metres: 2, share: 0.3 };

const ROOFED: ReadonlySet<Structure['kind']> = new Set(['shed', 'greenhouse', 'polytunnel']);
/** Whether rain can run off it into a gutter and a butt. */
export const hasRoof = (s: Structure): boolean => ROOFED.has(s.kind);

/** What to do first comes first. */
export function buttAdvice(
  grounds: Grounds & { plot: Pick<Plot, 'defaults'> },
  around: {
    /** What trees and roofs do to each bed, from `plotInfluences`. */
    influences?: ReadonlyMap<string, BedInfluences>;
    /** The usual weather at the plot. */
    normals?: ClimateStats['normals'];
  } = {},
): ButtAdvice[] {
  const { structures } = grounds;
  const usual = usualWeather(around.normals);
  const thirst = thirstOf(grounds.beds, around.influences, usual);
  const soakL = median(thirst.map(({ bed }) => usualSoak(bed, grounds.plot.defaults).soakLitres));

  const yearL = (roofM2: number) =>
    roofYieldL(roofM2, usual.yearRainMm - (RAIN_DAYS - 1) * FIRST_FLUSH_MM);
  const wantedL = (roofM2: number) => STORED_SHARE * yearL(roofM2);
  const figures = (roofM2: number, capacityL: number) => ({
    capacityL,
    soaks: capacityL / soakL,
    roofM2,
    yearL: yearL(roofM2),
    stormL: roofYieldL(roofM2, STORM_MM),
  });

  const roofs = structures.filter(hasRoof);
  if (roofs.length === 0) {
    if (structures.some(({ kind }) => kind === 'waterbutt')) return [];
    const { litres, radiusCm } = sizeFor(wantedL(SMALL_SHED_M2));
    const spot = spotByBeds(radiusCm, grounds, thirst);
    const shed = figures(SMALL_SHED_M2, litres);
    return [{ key: 'butt:no-roof', kind: 'no-roof', ...shed, ...(spot && { spot }) }];
  }

  const butts = structures.filter(isButt).map((butt) => {
    const filledBy = roofOf(butt, structures);
    return { butt, isLinked: filledBy !== undefined, roof: filledBy ?? roofBeside(butt, roofs) };
  });

  const forRoof = (roof: Structure): ButtAdvice[] => {
    const roofM2 = roofM2Of(roof);
    const own = butts.filter((b) => b.roof === roof);
    const tips = own
      .filter(({ isLinked }) => !isLinked)
      .map(
        ({ butt: { id, butt } }): ButtAdvice => ({
          key: `butt:link:${id}`,
          kind: 'link',
          roofId: roof.id,
          buttId: id,
          ...figures(roofM2, butt.capacityL),
        }),
      );

    const heldL = own.reduce((sum, b) => sum + b.butt.butt.capacityL, 0);
    if (heldL < wantedL(roofM2) * ENOUGH_SHARE) {
      const kind = heldL === 0 ? 'add' : 'add-capacity';
      const { litres, spot } = largestThatFits(wantedL(roofM2) - heldL, (radiusCm) =>
        spotByRoof(roof, radiusCm, grounds, thirst),
      );
      const size = figures(roofM2, litres);
      const key = `butt:${kind}:${roof.id}`;
      return [...tips, { key, kind, roofId: roof.id, ...size, ...(spot && { spot }) }];
    }

    for (const { butt, isLinked } of own) {
      if (!isLinked) continue;
      const { capacityL } = butt.butt;
      const now = walkFrom(centroid(butt.shape), thirst);
      // The best place may be the one where it stands. It is not worth moving into the way.
      const others = { ...grounds, structures: structures.filter((s) => s !== butt) };
      const { radiusCm } = sizeFor(capacityL);
      const spot = spotByRoof(roof, radiusCm, others, thirst, { mustPass: true });
      if (!now || !spot) continue;
      const least = Math.max(WORTH_MOVING.metres, now.walkM * WORTH_MOVING.share);
      if (now.walkM - spot.walkM < least) continue;
      const size = figures(roofM2, capacityL);
      const places = { spot, walkNowM: now.walkM };
      const key = `butt:move:${butt.id}`;
      tips.push({ key, kind: 'move', roofId: roof.id, buttId: butt.id, ...size, ...places });
      break; // the best place has room for one
    }
    return tips;
  };

  const rank = { link: 0, add: 1, 'add-capacity': 2, move: 3, 'no-roof': 4 };
  return roofs.flatMap(forRoof).sort((a, b) => rank[a.kind] - rank[b.kind] || b.yearL - a.yearL);
}

/** The roof that a butt stands by, unless the user has said how much roof it has without naming one. */
function roofBeside({ shape, butt }: Butt, roofs: Structure[]): Structure | undefined {
  if (butt.roofAreaM2 !== undefined) return undefined;
  const [nearest] = roofs
    .map((roof) => ({ roof, cm: gapBetween(shape, roof.shape) }))
    .sort((a, b) => a.cm - b.cm);
  return nearest && nearest.cm <= BY_THE_ROOF_CM ? nearest.roof : undefined;
}

/** From the edge of one to the edge of the other. */
const gapBetween = (a: Shape, b: Shape): number =>
  Math.min(
    ...outline(a).map((p) => distanceToShape(b, p)),
    ...outline(b).map((p) => distanceToShape(a, p)),
  );

/** The smallest butt on sale that holds this much, or else the largest there is. */
const sizeFor = (litres: number) =>
  SIZES.find((size) => size.litres >= litres) ?? (SIZES.at(-1) as (typeof SIZES)[number]);

/** The butt to buy for this much water, or the largest smaller one that there is room for. */
function largestThatFits(
  wantedL: number,
  spotFor: (radiusCm: number) => Spot | undefined,
): { litres: number; spot?: Spot } {
  const wanted = sizeFor(wantedL);
  for (const { litres, radiusCm } of SIZES.toReversed()) {
    const spot = litres <= wanted.litres && spotFor(radiusCm);
    if (spot) return { litres, spot };
  }
  return { litres: wanted.litres };
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 100;
}
