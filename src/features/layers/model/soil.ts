/** What last went on the soil of a bed, as one colour, a letter and a few words. */
import { type ConditionBadge, conditionOf } from '@/domain/condition';
import { formatMonth } from '@/domain/reasons/format';
import type { Amendment, Bed, ISODate } from '@/domain/types';

export const SOIL_KINDS = ['green-manure', 'manure', 'compost', 'mould', 'lime'] as const;
export type SoilKind = (typeof SOIL_KINDS)[number];

export const soilLooks: Record<SoilKind, { fill: string; letter: string; name: string }> = {
  'green-manure': { fill: 'var(--rot-green-manure)', letter: 'G', name: 'Green manure' },
  manure: { fill: 'var(--soil-manure)', letter: 'M', name: 'Manure' },
  compost: { fill: 'var(--soil-compost)', letter: 'C', name: 'Compost' },
  mould: { fill: 'var(--soil-mould)', letter: 'LM', name: 'Leaf mould' },
  lime: { fill: 'var(--soil-lime)', letter: 'L', name: 'Lime' },
};

export interface BedSoil {
  /** The most telling of what went on in the past year, or in two years for lime. */
  kind: SoilKind | null;
  since: ISODate | null;
  /** Everything the bed's sheet has a label for: 'Manured Nov '26', 'pH 6.5'. */
  labels: readonly string[];
}

const kindOf = ({ kind, label }: ConditionBadge): SoilKind | undefined => {
  switch (kind) {
    case 'green-manure':
      return 'green-manure';
    case 'manured':
      return 'manure';
    case 'composted':
      return 'compost';
    case 'leafmould':
      return 'mould';
    case 'limed':
      return 'lime';
    case 'mulched':
      return label.startsWith('Compost') ? 'compost' : undefined;
    default:
      return undefined;
  }
};

export function soilOn(bed: Bed, ledger: readonly Amendment[], date: ISODate): BedSoil {
  const { badges } = conditionOf(bed, ledger, date);
  const labels = badges.map(({ label }) => label);
  const known = badges.flatMap((badge) => {
    const kind = kindOf(badge);
    return kind ? [{ kind, since: badge.since }] : [];
  });
  const [first] = known.sort((a, b) => SOIL_KINDS.indexOf(a.kind) - SOIL_KINDS.indexOf(b.kind));
  return { kind: first?.kind ?? null, since: first?.since ?? null, labels };
}

/** From the longest to the shortest, for a plate that has little room: 'Manure Nov '26', 'M'. */
export function soilWords({ kind, since }: BedSoil): [string, string, string] | null {
  if (!kind) return null;
  const { letter, name } = soilLooks[kind];
  const when = since ? ` ${formatMonth(since)}` : '';
  return [`${name}${when}`, `${letter}${when}`, letter];
}
