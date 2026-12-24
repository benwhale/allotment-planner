import { Info, TriangleAlert } from 'lucide-react';
import type { ConditionAdvice } from '@/domain/condition';
import { describeReasons, formatDay } from '@/domain/reasons';
import type { ISODate } from '@/domain/types';
import { Stamp } from '@/ui/Stamp';
import { useReasonNames } from '../names';

const marks = {
  avoid: { tone: 'today', icon: TriangleAlert },
  caution: { tone: 'soon', icon: TriangleAlert },
  tip: { tone: 'quiet', icon: Info },
} as const;

/** What to know before doing something to a bed, and when waiting is enough. */
export function AdviceList({
  advice,
  today,
}: {
  advice: readonly ConditionAdvice[];
  today: ISODate;
}) {
  const names = useReasonNames();
  if (advice.length === 0) return null;
  return (
    <ul aria-label="Good to know" className="flex flex-col gap-3">
      {advice.map(({ rule, level, title, reasons, until }) => (
        <li key={rule}>
          <Stamp
            {...marks[level]}
            detail={[
              describeReasons(reasons, names),
              until && until > today && `Fine from ${formatDay(until)}.`,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {title}.
          </Stamp>
        </li>
      ))}
    </ul>
  );
}
