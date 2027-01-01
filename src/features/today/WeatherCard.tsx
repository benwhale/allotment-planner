import { CloudOff, MapPin, Thermometer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useSetting } from '@/db';
import { rainAheadWords, skyWords, weekAhead, weekOfWater } from '@/domain/tasks';
import { buildTimeline } from '@/domain/water';
import { rainAhead } from '@/domain/weather';
import { useWeather, weatherSource } from '@/services/weather';
import { BalanceBars } from '@/ui/BalanceBars';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { Notice } from '@/ui/Notice';
import { WeatherIcon } from '@/ui/WeatherIcon';
import { useDay } from './day';

/** Older than this, the weather says how old it is. */
const STALE_MS = 12 * 3_600_000;

/** What it is like out there. The rain of the last week and the days ahead are a tap away. */
export function WeatherCard() {
  const { today, hour, frostSettings, records } = useDay();
  const { status, days, problem, age, updatedAt } = useWeather();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const windUnit = useSetting('windUnit');

  if (status === 'loading') return <Loading label="Getting the weather" />;
  if (status === 'no-location') {
    return (
      <Notice
        icon={MapPin}
        title="Where is your plot?"
        action={<Button onClick={() => navigate('/settings')}>Say where it is</Button>}
      >
        With its weather, this page can tell you when to water and when a frost is coming.
      </Notice>
    );
  }

  const now = { date: today, hour };
  const sky = skyWords(days, now, frostSettings, windUnit);
  const timeline = buildTimeline({
    weather: days,
    rainReadings: records.rainReadings,
    today,
    hour,
  });
  if (!sky || !timeline) {
    return (
      <Notice icon={CloudOff} title="No weather yet">
        {problem?.kind === 'offline'
          ? 'This phone has no connection. '
          : 'The weather service isn’t answering. '}
        Until it’s back, this page can’t tell which beds are dry.
      </Notice>
    );
  }

  const ahead = rainAhead(days, now);
  const { rainMm, lostMm } = weekOfWater(timeline);
  const isStale = updatedAt !== null && problem !== null && Date.now() - updatedAt > STALE_MS;
  const more = [sky.night, rainAheadWords(ahead, now), isStale && `This forecast is from ${age}.`];
  return (
    <Card>
      <List label="Weather">
        <ListRow
          lead={<WeatherIcon conditions={sky.conditions} className="size-8" />}
          title={sky.day}
          detail={more.filter(Boolean).join(' ')}
          onSelect={() => setIsOpen(true)}
        />
      </List>
      <Dialog open={isOpen} onClose={() => setIsOpen(false)} title="The week ahead">
        <div className="mb-4">
          <BalanceBars
            label="Rain, against what sun and wind took"
            unit="mm"
            bars={[
              { label: 'Rain in the last 7 days', value: rainMm, look: 'water' },
              { label: 'Lost to sun and wind', value: lostMm, look: 'lost' },
              { label: aheadLabel(ahead.probPct), value: Math.round(ahead.mm), look: 'ahead' },
            ]}
          />
        </div>
        <List label="The week ahead">
          {weekAhead(days, today, frostSettings, windUnit).map(
            ({ date, name, conditions, sky, gusts, rainMm, probPct }) => (
              <ListRow
                key={date}
                lead={<WeatherIcon conditions={conditions} />}
                title={name}
                detail={gusts ? `${sky}. ${gusts}` : sky}
                aside={
                  <span className="shrink-0 text-right">
                    {rainMm > 0 ? (
                      <>
                        <span className="font-display text-heading">{rainMm}</span>{' '}
                        <span className="text-small font-semibold">mm</span>
                      </>
                    ) : (
                      <span className="text-small">Dry</span>
                    )}
                    {probPct !== undefined && (
                      <span className="block text-small text-ink-muted">{probPct}% likely</span>
                    )}
                  </span>
                }
              />
            ),
          )}
        </List>
        <Button
          variant="secondary"
          icon={Thermometer}
          className="mt-4"
          onClick={() => navigate('/thermometer')}
        >
          Your thermometer
        </Button>
        <div className="mt-3 text-small text-ink-muted">
          {age && <p>Updated {age}.</p>}
          <a
            href={weatherSource.href}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center underline underline-offset-4"
          >
            {weatherSource.text}
          </a>
        </div>
      </Dialog>
    </Card>
  );
}

const aheadLabel = (probPct: number | undefined): string =>
  `Rain in the next two days${probPct === undefined ? '' : ` (${Math.round(probPct)}% likely)`}`;
