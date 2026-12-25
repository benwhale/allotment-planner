import { MapPin, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { usePlot, useRow } from '@/db';
import { capital, formatDay } from '@/domain/reasons';
import type { Plot } from '@/domain/types';
import {
  type AdvisedBedWater,
  adviceWords,
  canWaitForRain,
  dayWords,
  leaveDryWords,
  type PlantingWater,
  priorityWords,
  stateDetail,
  type WaterDay,
  whyWords,
} from '@/domain/water';
import { useBedWater } from '@/services/water';
import { useWeather } from '@/services/weather';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { StateBadge } from '@/ui/Water';
import { WaterChart } from '@/ui/WaterChart';
import { useReasonNames } from '../names';
import { RainGauge } from './RainGauge';
import { SoilCheckChoice } from './SoilCheck';
import { Waterings } from './Waterings';

/** Two weeks to a chart: a week back, today, and six days to come. */
const DAYS_BACK = 7;
const DAYS_SHOWN = 14;

export function WaterSection({ target }: SheetProps) {
  const { status, water } = useBedWater(target.id);
  const plot = usePlot();
  const bed = useRow('beds', target.id);
  if (status === 'loading' || !plot || !bed) return <Loading />;
  return (
    <div className="flex flex-col gap-6">
      {status === 'no-location' && <NoLocation />}
      {status === 'no-weather' && <NoWeather />}
      {water && <Balance water={water} plot={plot} />}
      <SoilCheckChoice bedId={bed.id} />
      <Waterings bed={bed} plot={plot} />
      {status === 'ready' && <RainGauge plot={plot} />}
    </div>
  );
}

/** What the bed needs, why, and how the water in it has come and goes. */
function Balance({ water, plot }: { water: AdvisedBedWater; plot: Plot }) {
  const names = useReasonNames();
  const advice = adviceWords(water.advice, water.date);
  const canWait = canWaitForRain(water);
  const at = water.series.findIndex((d) => d.when === 'today');
  const start = Math.max(0, at - DAYS_BACK);
  const days = water.series.slice(start, start + DAYS_SHOWN);
  const { plantings, missingDays } = water;
  return (
    <>
      <div className="flex flex-col gap-2">
        {advice && <p className="font-semibold">{advice}</p>}
        <p>{whyWords(water, names)}</p>
        {missingDays > 0 && (
          <p>
            There is no weather for {plural(missingDays, 'day')} of the last fortnight, so this is a
            rougher guess than usual.
          </p>
        )}
      </div>
      {(plantings.length > 1 || plantings.some((p) => p.leaveDry)) && (
        <List label="What is growing here">
          {plantings.map((p) => (
            <ListRow
              key={p.plantingId}
              title={names.crop?.(p.cropId) ?? 'Unknown crop'}
              detail={growingWords(p, plot, canWait)}
              aside={<StateBadge level={p.state} canWait={canWait} inColumn />}
            />
          ))}
        </List>
      )}
      <Chart days={days} canWait={canWait} />
    </>
  );
}

/** What a crop wants, and whether it comes before the others: 'About 30 litres, or 3 cans.' */
function growingWords(planting: PlantingWater, { defaults }: Plot, canWait: boolean): string {
  const { leaveDry, needLitres, priority } = planting;
  if (leaveDry) return leaveDryWords(leaveDry);
  const { because } = priority;
  const isFirst = because && needLitres > 0 && !canWait;
  const detail = capital(stateDetail(planting, defaults, canWait) ?? '');
  return isFirst ? `${detail}. Water it first: ${priorityWords(because)}.` : detail;
}

/** Two weeks as a picture, and in words for whoever wants the figures or cannot see it. */
function Chart({ days, canWait }: { days: readonly WaterDay[]; canWait: boolean }) {
  const [showsDays, setShowsDays] = useState(false);
  const [first, last] = [days[0], days.at(-1)];
  if (!first || !last) return null;
  return (
    <div className="flex flex-col gap-2">
      <WaterChart
        days={days}
        label={`Rain, watering and the water in the soil, ${formatDay(first.date)} to ${formatDay(last.date)}`}
      />
      <Button
        variant="quiet"
        className="-ml-4 self-start"
        aria-expanded={showsDays}
        onClick={() => setShowsDays(!showsDays)}
      >
        {showsDays ? 'Hide the days' : 'Show each day'}
      </Button>
      {showsDays && (
        <List label="Day by day">
          {days.map((day) => (
            <ListRow
              key={day.date}
              title={day.when === 'today' ? 'Today' : formatDay(day.date)}
              detail={dayWords(day)}
              aside={
                <StateBadge level={day.state} canWait={canWait && day.when === 'today'} inColumn />
              }
            />
          ))}
        </List>
      )}
    </div>
  );
}

function NoLocation() {
  const navigate = useNavigate();
  return (
    <Missing
      action={
        <Button variant="secondary" icon={MapPin} onClick={() => void navigate('/settings')}>
          Say where it is
        </Button>
      }
    >
      Once the app knows where your plot is, it works out from the local rain, sun and wind when
      this bed needs water.
    </Missing>
  );
}

function NoWeather() {
  const { problem, refresh } = useWeather();
  return (
    <Missing
      action={
        <Button variant="secondary" icon={RotateCw} onClick={refresh}>
          Try again
        </Button>
      }
    >
      There is no recent weather to work from.{' '}
      {problem?.kind === 'offline'
        ? 'The phone is offline, and the app asks again as soon as it is not.'
        : 'The weather service did not answer.'}
    </Missing>
  );
}

/** One sentence on what is missing, and one block to put it right. */
function Missing({ children, action }: { children: ReactNode; action: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p>{children}</p>
      {action}
    </div>
  );
}
