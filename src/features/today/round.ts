/** The round of watering that Today speaks of: as much as there is time for, or as somebody can carry. */
import { type AdvisedBedWater, planRound, type RoundPlan } from '@/domain/water';
import { useDay } from './day';

/** More cans than this, or minutes, are more than one round. It starts with what matters most. */
const MANY = 10;

export interface Round extends RoundPlan<AdvisedBedWater> {
  /** Everything that asks for water. */
  all: RoundPlan<AdvisedBedWater>;
  /** It is more than one round. */
  isMuch: boolean;
  /** How many cans or minutes it goes to by itself. */
  usual: number;
}

export function useRound(): Round {
  const { plot, thirsty, carry, visit } = useDay();
  const { defaults } = plot;
  const all = planRound(thirsty, defaults);
  const isMuch = defaults.wateringMethod !== 'drip' && all.units > MANY;
  const hasFirst = all.urgentUnits > 0 && all.urgentUnits < all.units;
  const most = isMuch && hasFirst ? all.urgentUnits : Number.POSITIVE_INFINITY;
  // What has just been planted, or a new forecast, can make more of it urgent than there was.
  const usual = visit ? Math.max(visit.waterLeft, all.urgentUnits) : most;
  return {
    ...planRound(thirsty, defaults, carry.units === undefined ? usual : carry.left),
    all,
    isMuch,
    usual,
  };
}
