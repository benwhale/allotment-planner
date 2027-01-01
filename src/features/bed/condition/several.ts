import type { ConditionAdvice } from '@/domain/condition';
import type { Bed } from '@/domain/types';

/** What is the same for several beds is said once, with the beds that it is about. */
export function adviceByBeds<B extends Pick<Bed, 'id'>>(
  found: readonly { bed: B; advice: readonly ConditionAdvice[] }[],
): { key: string; advice: ConditionAdvice; beds: B[] }[] {
  const groups = new Map<string, { advice: ConditionAdvice; beds: B[] }>();
  for (const { bed, advice } of found) {
    for (const one of advice) {
      const key = JSON.stringify([one.rule, one.title, one.reasons, one.until]);
      const group = groups.get(key);
      if (group) group.beds.push(bed);
      else groups.set(key, { advice: one, beds: [bed] });
    }
  }
  return [...groups].map(([key, group]) => ({ key, ...group }));
}
