/** The plantings on record, joined with what the layers ask about them. */
import type { Catalogue } from '@/data/crops';
import {
  type Expectation,
  expectationOf,
  frostUnderCover,
  type GroundPeriod,
  groundPeriod,
  type ScheduleContext,
  withHarvests,
} from '@/domain/schedule';
import type { Bed, FrostDates, Harvest, ISODate, Planting } from '@/domain/types';

/** A planting, with its harvests and with what is known of its dates. */
export interface Grown {
  planting: Planting;
  ctx: ScheduleContext;
  expectation: Expectation;
  ground: GroundPeriod | null;
}

export interface Known {
  catalogue: Pick<Catalogue, 'crop' | 'variety'>;
  beds: readonly Pick<Bed, 'id' | 'cover'>[];
  harvests: readonly Harvest[];
  frost: FrostDates;
  today: ISODate;
}

/** Those that grew somewhere, or will: not a plan that was never carried out and is now too late. */
export function grownOf(plantings: readonly Planting[], known: Known): Grown[] {
  const { catalogue, beds, harvests, frost, today } = known;
  const covers = new Map(beds.map((bed) => [bed.id, bed.cover]));
  return plantings.flatMap((row) => {
    const crop = catalogue.crop(row.cropId);
    if (!crop) return [];
    const ctx = {
      crop,
      variety: catalogue.variety(row.cropId, row.varietyId),
      frost: frostUnderCover(frost, covers.get(row.bedId ?? '') ?? 'open'),
      today,
    };
    const planting = withHarvests(row, harvests);
    const expectation = expectationOf(planting, ctx);
    if (expectation.lapsed) return [];
    return [{ planting, ctx, expectation, ground: groundPeriod(planting, ctx) }];
  });
}
