/** Crops that were planned and never went in. */
import type { Planting } from '../types';

/** It was planned, and left out before anything was done. One that failed has the day of that. */
export const isLeftOutOf = ({
  failed,
  plan: { sowIndoors, sowDirect, plantOut },
  actual,
}: Pick<Planting, 'failed' | 'plan' | 'actual'>): boolean =>
  Boolean(failed && (sowIndoors ?? sowDirect ?? plantOut)) && Object.keys(actual).length === 0;
