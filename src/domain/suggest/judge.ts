/** What there is to say about a place, from what counts for it and against it. */
import type { Reason } from '../types';
import type { Con, Term } from './fits';

/** Each with the most important first. */
export interface Judgement {
  /** What speaks for a place. */
  pros: Reason[];
  /** What speaks against it. */
  cons: Con[];
  /** Small things to know about it, which are no warnings. */
  notes: Reason[];
}

/** What only counts, and says nothing, is left out. */
export function judged(terms: readonly Term[]): Judgement {
  const upwards = terms.toSorted((a, b) => a.points - b.points);
  return {
    pros: upwards.toReversed().flatMap(({ pro }) => pro ?? []),
    cons: inOne(
      upwards
        .flatMap(({ con }) => con ?? [])
        .sort((a, b) => Number(b.level === 'avoid') - Number(a.level === 'avoid')),
    ),
    notes: upwards.flatMap(({ note }) => note ?? []),
  };
}

/** Those with the same title become one, as serious as the first of them. */
function inOne(cons: readonly Con[]): Con[] {
  const byTitle = new Map<string, Con>();
  for (const con of cons) {
    const first = byTitle.get(con.title);
    const reasons = [...(first?.reasons ?? []), ...con.reasons];
    byTitle.set(con.title, { ...(first ?? con), reasons });
  }
  return [...byTitle.values()];
}
