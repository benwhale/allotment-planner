import { CircleHelp } from 'lucide-react';
import { useToday } from '@/app/shell';
import {
  cropOf,
  driftWords,
  forecastInFull,
  isBegun,
  lateCause,
  whatWouldHelp,
} from '@/domain/forecast';
import { describeReasons } from '@/domain/reasons';
import type { Reason } from '@/domain/types';
import { useBedInfluences, usePlotWater } from '@/services/water';
import { Stamp } from '@/ui/Stamp';
import { SurenessStamp } from '@/ui/SurenessStamp';
import { useReasonNames, type Watched } from './data';
import { isToTest, ReadinessTest } from './ReadinessTest';

/** When it will be ready, how sure that is, what it goes by, and what would make it surer. */
export function ForecastPart({ one }: { one: Watched }) {
  const today = useToday();
  const names = useReasonNames();
  const causes = useCauses(one);
  const { forecast } = one;
  if (!forecast) return null;
  const crop = cropOf(one);
  const drift = driftWords(forecast, crop);
  const help = whatWouldHelp(one, today);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lead">{forecastInFull(forecast, crop, today)}</p>
      {!isBegun(forecast) &&
        (forecast.status === 'check' ? (
          <Stamp tone="soon" icon={CircleHelp} detail="It is time to see how far it has come.">
            Have a look.
          </Stamp>
        ) : (
          <SurenessStamp confidence={forecast.confidence} />
        ))}
      <p>
        {describeReasons(forecast.basis, names)} {drift} {describeReasons(causes, names)}
      </p>
      {isToTest(one, today) && <ReadinessTest one={one} />}
      {help && <p>{help}</p>}
    </div>
  );
}

function useCauses(one: Watched): Reason[] {
  const bedId = 'tree' in one ? undefined : (one.planting.bedId ?? undefined);
  const { beds } = usePlotWater();
  const influences = useBedInfluences(bedId);
  if ('tree' in one || !one.forecast) return [];
  const water = bedId ? beds.get(bedId) : undefined;
  return lateCause(one.planting, one.forecast, one.signs, one.ctx, { water, influences });
}
