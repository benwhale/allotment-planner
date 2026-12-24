import { type ReactNode, useState } from 'react';
import { repo, usePlot } from '@/db';
import { monthOf, onYear, yearOf } from '@/domain/dates';
import { type FrostRanges, frostRanges, type Microclimate, microclimates } from '@/domain/frost';
import { formatRange } from '@/domain/reasons';
import type { FrostDates, FrostSettings, ISODate, MonthDay } from '@/domain/types';
import { useFrostDates, usePlotTime, useWeather } from '@/services/weather/hooks';
import { DateDots, type DateMark } from '@/ui/DateDots';
import { SwitchRow, TextField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

/** '5 May', which a line never breaks in two. */
const dayOf = (date: ISODate) => formatRange({ from: date, to: date }).replace(' ', '\u00A0');

export function FrostSection() {
  const plot = usePlot();
  const { climate } = useWeather();
  const { date: today } = usePlotTime();
  // Once summer is here, the next spring is what there is to plan for.
  const year = monthOf(today) >= 7 ? yearOf(today) + 1 : yearOf(today);
  const dates = useFrostDates(year);
  if (!plot) return null;

  const frost = plot.frost ?? { microclimate: 'average' };
  const ranges = frostRanges(climate, frost.microclimate, year);
  const save = (next: FrostSettings) =>
    void repo.update('plots', plot.id, { frost: next }, 'Frost dates', { undoable: false });

  return (
    <div className="flex flex-col gap-6">
      <Source years={ranges?.years} />
      <Spring dates={dates} ranges={ranges} own={frost.override?.lastFrost} />
      <Autumn dates={dates} ranges={ranges} own={frost.override?.firstFrost} />
      <PlotKind
        value={frost.microclimate}
        onChange={(kind) => save({ ...frost, microclimate: kind })}
      />
      <OwnDates
        dates={dates}
        year={year}
        own={frost.override}
        onChange={(override) =>
          save({ microclimate: frost.microclimate, ...(override && { override }) })
        }
      />
    </div>
  );
}

function Season({
  title,
  dates,
  marks,
  children,
}: {
  title: string;
  /** Null until the history has loaded. */
  dates: ISODate[] | undefined;
  marks: DateMark[];
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-sans text-body font-semibold">{title}</h3>
      {dates && <DateDots label={title} dates={dates} marks={marks} />}
      <p className="text-small text-ink-muted">{children}</p>
    </div>
  );
}

interface SeasonProps {
  dates: FrostDates;
  ranges: FrostRanges | null;
  own: MonthDay | undefined;
}

function Spring({ dates, ranges, own }: SeasonProps) {
  const [usual, safe, tender] = [dates.lastMedian, dates.lastSafe, dates.lastGrassSafe].map(dayOf);
  const marks = own
    ? [{ date: dates.lastSafe, label: 'Your date' }]
    : [
        { date: dates.lastMedian, label: 'Usually' },
        { date: dates.lastSafe, label: 'Safe from' },
      ];
  return (
    <Season title="Last frost in spring" dates={ranges?.last.dates} marks={marks}>
      {own ? (
        `You said ${safe}. Tender plants such as courgettes and beans can go out from then.`
      ) : (
        <>
          {ranges
            ? `In nine years out of ten, the last frost came by ${safe}. `
            : `Usually about ${usual}, and safe from about ${safe}. `}
          {tender !== safe && (
            <>
              The ground can still freeze until about{' '}
              <strong className="font-semibold text-ink">{tender}</strong>, so wait until then with
              tender plants such as courgettes and beans.
            </>
          )}
        </>
      )}
    </Season>
  );
}

function Autumn({ dates, ranges, own }: SeasonProps) {
  const usual = dayOf(dates.firstMedian);
  return (
    <Season
      title="First frost in autumn"
      dates={ranges?.first.dates}
      marks={[{ date: dates.firstMedian, label: own ? 'Your date' : 'Usually' }]}
    >
      {own
        ? `You said ${usual}.`
        : ranges
          ? `In one year out of ten, it came before ${dayOf(ranges.first.early)}.`
          : `Usually about ${usual}.`}
    </Season>
  );
}

function Source({ years }: { years: number | undefined }) {
  const { status, refreshing } = useWeather();
  const text = years
    ? `Each dot is one of the last ${years} years near your plot.`
    : status === 'no-location'
      ? 'These are typical dates for inland Britain. Say where your plot is to see its own.'
      : refreshing
        ? 'Working out your own dates from 30 years of weather. Until then these are typical ones.'
        : '30 years of local weather have not loaded yet. Until then these are typical dates.';
  return <p className="text-small text-ink-muted">{text}</p>;
}

const kinds: { value: Microclimate; label: string; where: string }[] = [
  {
    value: 'frost-pocket',
    label: 'Frost pocket',
    where: 'Low ground, or a hedge or wall that stops cold air from draining away.',
  },
  { value: 'average', label: 'Average', where: 'Open and fairly level, like most plots.' },
  { value: 'sheltered', label: 'Sheltered', where: 'In a town, or warmed by walls and buildings.' },
];

/** What the choice does, in the numbers that the calculation uses. */
function effectOf(kind: Microclimate): string {
  const { springDays, tempC } = microclimates[kind];
  if (springDays === 0) return '';
  const [spring, autumn] = springDays > 0 ? ['later', 'earlier'] : ['earlier', 'later'];
  const [days, degrees] = [Math.abs(springDays), Math.abs(tempC)];
  return ` Frost ends ${days} days ${spring} and starts ${days} days ${autumn}, and nights count as ${degrees} °C ${tempC < 0 ? 'colder' : 'warmer'}.`;
}

function PlotKind({
  value,
  onChange,
}: {
  value: Microclimate;
  onChange: (kind: Microclimate) => void;
}) {
  const where = kinds.find((k) => k.value === value)?.where;
  return (
    <div className="flex flex-col gap-1">
      <SegmentedControl
        label="Your plot is"
        showLabel
        value={value}
        options={kinds}
        onChange={onChange}
      />
      <p className="text-label text-ink-muted">
        {where}
        {effectOf(value)}
      </p>
    </div>
  );
}

function OwnDates({
  dates,
  year,
  own,
  onChange,
}: {
  dates: FrostDates;
  year: number;
  own: FrostSettings['override'];
  onChange: (own: FrostSettings['override']) => void;
}) {
  const isOn = Boolean(own?.lastFrost || own?.firstFrost);
  const monthDay = (date: ISODate): MonthDay => date.slice(5);
  return (
    <div>
      <SwitchRow
        label="Use my own dates"
        detail="Neighbours often know best."
        checked={isOn}
        onChange={(on) =>
          onChange(
            on
              ? { lastFrost: monthDay(dates.lastSafe), firstFrost: monthDay(dates.firstMedian) }
              : undefined,
          )
        }
      />
      {isOn && (
        <div className="flex flex-col gap-3 pt-1">
          <DateField
            label="No frost after"
            value={dates.lastSafe}
            year={year}
            months={['02-01', '07-31']}
            wrong="Choose a date from February to July."
            onChange={(lastFrost) => onChange({ ...own, lastFrost })}
          />
          <DateField
            label="First frost around"
            value={dates.firstMedian}
            year={year}
            months={['08-01', '12-31']}
            wrong="Choose a date from August to December."
            onChange={(firstFrost) => onChange({ ...own, firstFrost })}
          />
        </div>
      )}
    </div>
  );
}

function DateField({
  label,
  value,
  year,
  months: [from, to],
  wrong,
  onChange,
}: {
  label: string;
  value: ISODate;
  year: number;
  months: [MonthDay, MonthDay];
  wrong: string;
  onChange: (date: MonthDay) => void;
}) {
  const [isWrong, setIsWrong] = useState(false);
  return (
    <TextField
      type="date"
      label={label}
      value={value}
      min={onYear(from, year)}
      max={onYear(to, year)}
      error={isWrong ? wrong : undefined}
      onChange={(e) => {
        // The year does not matter. An emptied field keeps the date it had.
        const picked = e.target.value.slice(5);
        const isInSeason = picked >= from && picked <= to;
        setIsWrong(picked !== '' && !isInSeason);
        if (isInSeason) onChange(picked);
      }}
    />
  );
}
