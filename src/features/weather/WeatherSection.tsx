import { CloudOff, RefreshCw } from 'lucide-react';
import { usePlot, useSetting } from '@/db';
import { DEFAULT_TIME_ZONE } from '@/domain/dates';
import { gustWords } from '@/domain/tasks';
import type { WeatherDay } from '@/domain/types';
import { conditionLabels, conditionsOf, type PlotTime, rainAhead } from '@/domain/weather';
import { usePlotTime, useWeather, type Weather } from '@/services/weather/hooks';
import { weatherSource } from '@/services/weather/instance';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { WeatherIcon } from '@/ui/WeatherIcon';

/** A forecast that covers less than this of the next two days says too little about them. */
const ENOUGH_HOURS = 36;

export function WeatherSection() {
  const weather = useWeather();
  const now = usePlotTime();
  const { status, days, refresh } = weather;

  if (status === 'no-location') {
    return (
      <p className="text-ink-muted">
        The weather at your plot shows here once you say where it is.
      </p>
    );
  }
  if (status === 'loading') return <Loading label="Getting the weather" />;

  const today = days.find((day) => day.date === now.date);
  return (
    <div className="flex flex-col gap-3">
      {today && <TodaysWeather today={today} days={days} now={now} />}
      {!today && days.length > 0 && <p>The last forecast ended before today.</p>}
      <div className="flex items-center justify-between gap-3">
        <Freshness weather={weather} />
        <Button variant="secondary" icon={RefreshCw} className="shrink-0" onClick={refresh}>
          Refresh
        </Button>
      </div>
      <a
        href={weatherSource.href}
        target="_blank"
        rel="noreferrer"
        className="-mb-3 flex min-h-12 items-center self-start text-small text-ink-muted underline underline-offset-4"
      >
        {weatherSource.text}
      </a>
    </div>
  );
}

function TodaysWeather({
  today,
  days,
  now,
}: {
  today: WeatherDay;
  days: WeatherDay[];
  now: PlotTime;
}) {
  const { mm, hoursKnown } = rainAhead(days, now);
  const gusts = gustWords(today, useSetting('windUnit'));
  const conditions = conditionsOf(today);
  const rain = mm < 0.5 ? 'No rain to speak of' : `About ${Math.round(mm)} mm of rain`;
  return (
    <p className="flex items-center gap-3">
      <WeatherIcon conditions={conditions} className="size-8" />
      <span>
        <span className="block font-semibold">
          {conditionLabels[conditions]} today, {Math.round(today.tMinC)} to{' '}
          {Math.round(today.tMaxC)} °C
        </span>
        {gusts && <span className="block text-small">{gusts}</span>}
        <span className="block text-small text-ink-muted">
          {hoursKnown < ENOUGH_HOURS
            ? 'This forecast ends before the next two days are over'
            : `${rain} in the next two days`}
        </span>
      </span>
    </p>
  );
}

const problems = {
  offline: 'No connection.',
  busy: 'The weather service is busy.',
  failed: 'The weather service isn’t answering.',
};

/** How old the weather is, and why it is not newer. */
function Freshness({ weather: { age, problem, refreshing } }: { weather: Weather }) {
  const timeZone = usePlot()?.location?.timezone ?? DEFAULT_TIME_ZONE;
  const clock = (at: number) =>
    new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone });

  let [news, more] = ['Updated', age ?? ''];
  if (refreshing) [news, more] = ['Updating…', ''];
  else if (problem) {
    const have = age ? `This is from ${age}.` : 'There is no weather yet.';
    // Without a connection there is no fixed time: it starts again when the connection is back.
    const next = problem.kind === 'offline' ? '' : ` Next try at ${clock(problem.retryAt)}.`;
    [news, more] = [problems[problem.kind], `${have}${next}`];
  }
  return (
    <p className="flex min-w-0 items-center gap-2 text-small text-ink-muted">
      {problem && !refreshing && <CloudOff aria-hidden className="size-5 shrink-0 text-amber" />}
      <span>
        {/* Only the news is read out by itself. The age changes every minute. */}
        <span role="status">{news}</span> {more}
      </span>
    </p>
  );
}
