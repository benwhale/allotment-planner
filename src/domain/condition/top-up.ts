/** The compost that a no-dig bed gets on top each year. */
import { isNoDig } from '../beds';
import type { Amendment, Bed, ISODate } from '../types';
import { ledgerFor } from './ledger';

/** The least that it gets, in cm. */
export const TOP_UP_CM = 2.5;

/** Litres for an area in square metres, on which a centimetre is 10 litres. */
export const topUpLitres = (areaM2: number): number => areaM2 * TOP_UP_CM * 10;

/**
 * Whether a bed still has to get its compost for the season after an autumn. What went on from June
 * counts, because that is when a bed that was full all winter gets it. Crops that stay have
 * mulching among their own jobs.
 */
export const needsTopUp = (
  bed: Pick<Bed, 'id' | 'use' | 'noDig'>,
  amendments: readonly Amendment[],
  autumn: number,
  today: ISODate,
): boolean =>
  isNoDig(bed) &&
  bed.use !== 'perennial' &&
  !ledgerFor(bed.id, amendments, today).some(
    ({ date, kind, mulch }) =>
      date >= `${autumn}-06-01` && (kind === 'compost' || kind === 'manure' || mulch === 'compost'),
  );
