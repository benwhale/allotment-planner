import { TriangleAlert } from 'lucide-react';
import { whichVariety } from '@/domain/schedule';
import type { Crop, ISODate } from '@/domain/types';
import { Stamp } from '@/ui/Stamp';
import { YearChart } from '@/ui/YearChart';
import type { Way } from '../model/ways';
import { howWords } from '../model/words';

/** One way of growing a crop: its year on this plot, and how to go about it. */
export function WayPart({ crop, way, today }: { crop: Crop; way: Way; today: ISODate }) {
  const which = whichVariety(crop, way.method);
  return (
    <div className="flex flex-col gap-3">
      {way.isTooShort && (
        <Stamp
          tone="soon"
          icon={TriangleAlert}
          detail="Your frosts are likely to come before it is ready."
        >
          Short season.
        </Stamp>
      )}
      <YearChart bars={way.bars} today={today} />
      {way.earlyOrLate && <p>{way.earlyOrLate}</p>}
      <p>{howWords(way.method)}</p>
      {which && <p>{which}</p>}
    </div>
  );
}
