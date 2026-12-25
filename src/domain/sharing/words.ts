/** What crops on the same ground do for each other, in words. */
import { describeReasons } from '../reasons';
import type { Crop } from '../types';
import { isWarning } from './company';
import type { CompanyKept } from './join';
import { guestsFor } from './partners';

/**
 * What speaks for growing a crop among a main crop: 'They climb the sweetcorn, so they need no
 * canes.' Empty when nobody knows of anything.
 */
export function gainWords(
  guest: Pick<Crop, 'id'>,
  main: Pick<Crop, 'id'>,
  company: Pick<CompanyKept, 'reasons' | 'nounOf'> | undefined,
): string {
  const gains = company?.reasons.filter((reason) => !isWarning(reason)) ?? [];
  if (gains.length > 0) return describeReasons(gains, { crops: company?.nounOf });
  return guestsFor(main.id).find(({ cropId }) => cropId === guest.id)?.why ?? '';
}
