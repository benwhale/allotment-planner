import { Thermometer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { repo, usePlot } from '@/db';
import { monthOf, onYear, yearOf } from '@/domain/dates';
import {
  type FrostRange,
  frostDates,
  frostRanges,
  type LearnedCold,
  learnedWords,
  type Microclimate,
  microclimates,
} from '@/domain/frost';
import { formatRange } from '@/domain/reasons';
import type { FrostDates, FrostSettings, ISODate, MonthDay } from '@/domain/types';
import { usePlotFrost } from '@/services/weather/cold-readings';
import { usePlotTime, useWeather } from '@/services/weather/hooks';
import { List, ListRow } from '@/ui/Card';
import { DateDots, type DateMark } from '@/ui/DateDots';
import { Loading } from '@/ui/EmptyState';
import { SwitchRow, TextField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { kinds } from './kinds';

/** '5 May', which a line never breaks in two. */
const dayOf = (date: ISODate) => formatRange({ from: date, to: date }).replace(' ', '\u00A0');

/** The dates of one season, in the year whose frost is still ahead. */
interface SeasonDates {
  year: number;
  dates: FrostDates;
  /** Null until the history has loaded. */
  past: { years: number; range: FrostRange } | null;
}

export function FrostSection() {
  const plot = usePlot();
  const { climate, status, refreshing } = useWeather();
  const { date: today } = usePlotTime();
  // The stored history takes a moment when the app opens. After that the section stays on the page,
  // also when the user moves the plot.
  const [isRead, setIsRead] = useState(false);
  if (!isRead && plot && (status !== 'loading' || refreshing)) setIsRead(true);
  if (!plot || !isRead) return <Loading label="Getting the frost dates" />;

  const frost = plot.frost ?? { microclimate: 'average' };
  const inYear = (year: number, season: 'last' | 'first'): SeasonDates => {
    const ranges = frostRanges(climate, frost.microclimate, year);
    return {
      year,
      dates: frostDates(climate, frost, year),
      past: ranges && { years: ranges.years, range: ranges[season] },
    };
  };
  const thisYear = yearOf(today);
  // Once summer is here, the next spring is what there is to plan for. Autumn is still to come.
  const spring = inYear(monthOf(today) >= 7 ? thisYear + 1 : thisYear, 'last');
  const autumn = inYear(thisYear, 'first');
  const save = (next: FrostSettings) =>
    void repo.update('plots', plot.id, { frost: next }, 'Frost dates', { undoable: false });

  return (
    <div className="flex flex-col gap-6">
      <Source years={spring.past?.years} />
      <Spring season={spring} own={frost.override?.lastFrost} />
      <Autumn season={autumn} own={frost.override?.firstFrost} />
      <PlotKind
        value={frost.microclimate}
        onChange={(kind) => save({ ...frost, microclimate: kind })}
      />
      <OwnDates
        spring={spring}
        autumn={autumn}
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
  /** Undefined until the history has loaded. */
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
  season: SeasonDates;
  own: MonthDay | undefined;
}

/** Whether most years had a frost. If not, there is no usual date for it. */
const isUsual = ({ past }: SeasonDates) => !past || past.range.dates.length * 2 > past.years;

/** What the years on record say, with the years that have no dot because they had no frost. */
function pastWords({ past }: SeasonDates, inMostYears: string, when: string): string {
  if (!past) return '';
  const without = past.years - past.range.dates.length;
  if (without === past.years) return `There was none ${when} in any of the ${past.years} years.`;
  const none =
    without > 0 ? ` In ${without} of the ${past.years} years there was none ${when}.` : '';
  return `${inMostYears}${none}`;
}

function Spring({ season, own }: SeasonProps) {
  const { dates, past } = season;
  const [usual, safe, tender] = [dates.lastMedian, dates.lastSafe, dates.lastGrassSafe].map(dayOf);
  const marks = own
    ? [{ date: dates.lastSafe, label: 'Your date' }]
    : [
        ...(isUsual(season) ? [{ date: dates.lastMedian, label: 'Usually' }] : []),
        { date: dates.lastSafe, label: 'Safe from' },
      ];
  return (
    <Season title="Last frost in spring" dates={past?.range.dates} marks={marks}>
      {own ? (
        `You said ${safe}. Tender plants such as courgettes and beans can go out from then.`
      ) : (
        <>
          {past
            ? pastWords(
                season,
                `In nine years out of ten, the last frost came by ${safe}.`,
                'after New Year',
              )
            : `Usually about ${usual}, and safe from about ${safe}.`}
          {tender !== safe && (
            <>
              {' '}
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

function Autumn({ season, own }: SeasonProps) {
  const { dates, past } = season;
  const [usual, ground] = [dates.firstMedian, dates.firstSafe].map(dayOf);
  const mark = { date: dates.firstMedian, label: own ? 'Your date' : 'Usually' };
  return (
    <Season
      title="First frost in autumn"
      dates={past?.range.dates}
      marks={own || isUsual(season) ? [mark] : []}
    >
      {own ? (
        `You said ${usual}. The plan has tender crops finished by then.`
      ) : (
        <>
          {past
            ? pastWords(
                season,
                `In one year out of ten, it came before ${dayOf(past.range.early)}.`,
                'before New Year',
              )
            : `Usually about ${usual}.`}
          {past?.range.dates.length !== 0 && (
            <>
              {' '}
              The ground can freeze from about{' '}
              <strong className="font-semibold text-ink">{ground}</strong>, so the plan has tender
              crops finished by then.
            </>
          )}
        </>
      )}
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

/** What the choice does, in the numbers that the calculation uses. */
function effectOf(kind: Microclimate, learned: LearnedCold | undefined): string {
  const { springDays, tempC } = microclimates[kind];
  const nights = learned ? ` ${learnedWords(learned)}, by your thermometer.` : '';
  if (springDays === 0) return nights;
  const [spring, autumn] = springDays > 0 ? ['later', 'earlier'] : ['earlier', 'later'];
  const [days, degrees] = [Math.abs(springDays), Math.abs(tempC)];
  return ` Frost ends ${days} days ${spring} and starts ${days} days ${autumn}${learned ? `.${nights}` : `, and nights count as ${degrees} °C ${tempC < 0 ? 'colder' : 'warmer'}.`}`;
}

function PlotKind({
  value,
  onChange,
}: {
  value: Microclimate;
  onChange: (kind: Microclimate) => void;
}) {
  const learned = usePlotFrost()?.learned;
  const navigate = useNavigate();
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
      <p className="text-small text-ink-muted">
        {where}
        {effectOf(value, learned)}
      </p>
      <List label="Thermometer">
        <ListRow
          icon={Thermometer}
          title="Your thermometer"
          detail="Its lowest readings teach the frost warning what your plot is like."
          onSelect={() => navigate('/thermometer')}
        />
      </List>
    </div>
  );
}

function OwnDates({
  spring,
  autumn,
  own,
  onChange,
}: {
  spring: SeasonDates;
  autumn: SeasonDates;
  own: FrostSettings['override'];
  onChange: (own: FrostSettings['override']) => void;
}) {
  const isOn = Boolean(own?.lastFrost || own?.firstFrost);
  // They start as the dates that the plan goes by, so turning this on changes nothing by itself.
  const [lastFrost, firstFrost] = [spring.dates.lastGrassSafe, autumn.dates.firstSafe];
  return (
    <div>
      <SwitchRow
        label="Use my own dates"
        detail="Neighbours often know best."
        checked={isOn}
        onChange={(on) =>
          onChange(
            on ? { lastFrost: lastFrost.slice(5), firstFrost: firstFrost.slice(5) } : undefined,
          )
        }
      />
      {isOn && (
        <div className="flex flex-col gap-3 pt-1">
          <DateField
            label="No frost after"
            value={lastFrost}
            year={spring.year}
            months={['02-01', '07-31']}
            wrong="Choose a date from February to July."
            onChange={(date) => onChange({ ...own, lastFrost: date })}
          />
          <DateField
            label="Frost can come from"
            value={firstFrost}
            year={autumn.year}
            months={['08-01', '12-31']}
            wrong="Choose a date from August to December."
            onChange={(date) => onChange({ ...own, firstFrost: date })}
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
