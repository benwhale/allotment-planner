import { formatRange } from '@/domain/reasons';
import type { ISODate } from '@/domain/types';
import type { BedBar, BedYear } from './model';

/** The row of a bed for a screen reader: 'Leek, about mid Jul to late Dec, ready mid Oct to late Dec.' */
export function spokenYear({ lanes }: Pick<BedYear, 'lanes'>, year: number): string {
  const [first, last] = [`${year}-01-01`, `${year}-12-31`];
  const within = (from: ISODate | null, to: ISODate | null) =>
    formatRange(
      { from: from && from > first ? from : first, to: to && to < last ? to : last },
      { about: true },
    );
  const isInYear = ({ from, to }: Pick<BedBar, 'from' | 'to'>) =>
    (from ?? first) <= last && (to ?? last) >= first;
  const bars = lanes
    .flat()
    .filter(isInYear)
    .sort(
      (a, b) =>
        Number(!!a.isNote) - Number(!!b.isNote) || (a.from ?? '').localeCompare(b.from ?? ''),
    );
  if (bars.length === 0) return 'Nothing.';
  return bars
    .map(({ title, from, to, picks, isDraft, hasCaution, isNote }) => {
      if (isNote) return `${title}.`;
      const ready = picks.filter(isInYear).map((pick) => within(pick.from, pick.to));
      return `${[
        `${title}${isDraft ? ', only in the draft' : ''}`,
        within(from, to),
        ...(ready.length > 0 ? [`ready ${ready.join(' and ')}`] : []),
        ...(hasCaution ? ['with a caution'] : []),
      ].join(', ')}.`;
    })
    .join(' ');
}
