import { formatRange } from '@/domain/reasons/format';
import type { Bed } from '@/domain/types';
import type { YearSpan } from '@/ui/YearTrack';
import type { TimelineRow } from './model';

const inWords = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** 'Bed 2, Bed 4 and Bed 5 have nothing planned for 2027.' */
export function emptyWords(beds: readonly Pick<Bed, 'name'>[], year: number, isOver: boolean) {
  const names = inWords.format(beds.map(({ name }) => name));
  const has = beds.length === 1 ? 'has' : 'have';
  return `${names} ${has} nothing ${isOver ? `on record for ${year}` : `planned for ${year}`}.`;
}

const names: Record<YearSpan['look'], string> = {
  raised: 'In pots or a seedbed',
  ground: 'In the ground',
  harvest: 'Harvest',
};

/** The bars of a row for a screen reader: 'Planned: In the ground early Mar to late Jul.' */
export const spokenWords = ({ spans }: Pick<TimelineRow, 'spans'>, year: number): string =>
  spans
    .map(({ look, isPlanned, from, to }) => {
      const [first, last] = [`${year}-01-01`, `${year}-12-31`];
      const within = {
        from: from && from > first ? from : first,
        to: to && to < last ? to : last,
      };
      const when = `${names[look]} ${formatRange(within, { about: true })}.`;
      return isPlanned ? `Planned: ${when}` : when;
    })
    .join(' ');
