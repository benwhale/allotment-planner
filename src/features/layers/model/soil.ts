/** What last went on the soil of a bed, as one colour, a letter and a few words. */
import {
  type ConditionBadge,
  conditionOf,
  type LedgerLine,
  ledgerFor,
  turnedInOn,
} from '@/domain/condition';
import { daysBetween } from '@/domain/dates';
import { formatMonth } from '@/domain/reasons/format';
import type { Bed, ISODate } from '@/domain/types';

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
  /** All that is known: what the bed's sheet has a label for, and then the rest of that year. */
  labels: readonly string[];
}

/** From what says most about what may grow there next to what says least. */
const TELLING = ['green-manure', 'manure', 'compost', 'dug-in', 'mould', 'lime'] as const;
type Telling = (typeof TELLING)[number];

/** One thing that went on. A feed has no colour of its own. */
interface Entry {
  label: string;
  since: ISODate | null;
  tells?: Telling | undefined;
}

const YEAR = 365;

function tellingOf({ kind, label }: ConditionBadge): Telling | undefined {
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
}

/**
 * What the sheet has no label for any more. Those are about the bed as it is now, and forget a feed
 * after six weeks, a green manure six weeks after it was cut down, and a mulch that was taken off.
 */
function goneBy(
  labelled: readonly ConditionBadge[],
  here: readonly LedgerLine[],
  date: ISODate,
): Entry[] {
  const latestOf = (lines: readonly LedgerLine[], word: string, tells?: Telling): Entry[] => {
    const line = lines
      .toSorted((a, b) => a.date.localeCompare(b.date))
      .findLast((l) => daysBetween(l.date, date) < YEAR);
    return line ? [{ label: `${word} ${formatMonth(line.date)}`, since: line.date, tells }] : [];
  };
  const isLabelled = (is: (badge: ConditionBadge) => boolean) => labelled.some(is);

  const entries: Entry[] = [];
  if (!isLabelled((b) => b.kind === 'green-manure')) {
    const turnedIn = here.flatMap((line) =>
      line.kind === 'green-manure-sown' ? (turnedInOn(line, here) ?? []) : [],
    );
    const dugIn = here.filter((line) => line.kind === 'green-manure-dug-in');
    entries.push(...latestOf([...turnedIn, ...dugIn], 'Green manure cut down', 'dug-in'));
  }
  if (!isLabelled((b) => b.kind === 'mulched' && tellingOf(b) === 'compost')) {
    const mulched = here.filter((line) => line.kind === 'mulch' && line.mulch === 'compost');
    entries.push(...latestOf(mulched, 'Compost mulch', 'compost'));
  }
  if (!isLabelled((b) => b.kind === 'fed')) {
    entries.push(
      ...latestOf(
        here.filter((line) => line.kind === 'fertiliser'),
        'Fed',
      ),
    );
  }
  return entries;
}

export function soilOn(bed: Bed, ledger: readonly LedgerLine[], date: ISODate): BedSoil {
  const { badges } = conditionOf(bed, ledger, date);
  const all: Entry[] = [
    ...badges.map((badge) => ({ ...badge, tells: tellingOf(badge) })),
    ...goneBy(badges, ledgerFor(bed.id, ledger, date), date),
  ];
  const first = TELLING.flatMap((telling) => all.find(({ tells }) => tells === telling) ?? [])[0];
  const { tells = null, since = null } = first ?? {};
  return {
    kind: tells === 'dug-in' ? 'green-manure' : tells,
    since,
    labels: all.map(({ label }) => label),
  };
}

/** From the longest to the shortest, for a plate that has little room: 'Manure Nov '26', 'M'. */
export function soilWords({ kind, since }: BedSoil): [string, string, string] | null {
  if (!kind) return null;
  const { letter, name } = soilLooks[kind];
  const when = since ? ` ${formatMonth(since)}` : '';
  return [`${name}${when}`, `${letter}${when}`, letter];
}
