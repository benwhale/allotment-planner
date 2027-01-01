import { Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Screen, useExtensions } from '@/app/shell';
import { type Layout, useLayout } from '@/db';
import { laterOf, yearOf } from '@/domain/dates';
import { formatDay, plural } from '@/domain/reasons';
import { jobSheet, type SheetPlace, sheetMonths } from '@/domain/tasks';
import type { ISODate } from '@/domain/types';
import { PlotPicture, useMapStore } from '@/map';
import { useForecasts } from '@/services/forecast';
import { useFrostDates, usePlotTime } from '@/services/weather';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { TodayIcon } from '@/ui/icons';
import { Paper, PaperRow, PaperSection } from '@/ui/Paper';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { namesIn } from './day';
import { useRecords } from './records';
import { SHEET_TITLE } from './SheetRow';
import { useTapeUnit } from './tape';

/** With more lines than this, headings included, there is no room to write under each of them. */
const ROOM_TO_WRITE = 36;
/** A line of notes takes this much of the room of a job with a line to write on. */
const NOTE_ROOM = 0.45;
/** So many letters go on a line in one of the two columns. */
const NOTE_LETTERS = 50;

/** How much of the page the jobs take, if each has a line to write on. */
const roomFor = (places: readonly SheetPlace[]): number =>
  places.reduce((sum, { jobs }) => {
    const notes = jobs.flatMap(({ how }) => how.map((one) => Math.ceil(one.length / NOTE_LETTERS)));
    return sum + 1 + jobs.length + NOTE_ROOM * notes.reduce((all, lines) => all + lines, 0);
  }, 0);

/** The jobs of a month as they will be on paper, with a button that prints them. */
export function SheetScreen() {
  const { date: today } = usePlotTime();
  const { months, likely } = useMemo(() => sheetMonths(today), [today]);
  const [chosen, setChosen] = useState<ISODate>(likely.first);
  // At midnight on the last of the month, the one that was chosen can be gone.
  const month = months.find(({ first }) => first === chosen) ?? likely;
  const records = useRecords();
  const layout = useLayout();
  const frost = useFrostDates(yearOf(today));
  const forecasts = useForecasts()?.of;
  const unit = useTapeUnit();
  const navigate = useNavigate();

  const places = useMemo(() => {
    if (!records?.plot || !forecasts) return undefined;
    const { plot, library } = records;
    const outlook = { library, today, frost, frostSettings: plot.frost, forecasts };
    return jobSheet({ ...records, plot }, outlook, month, namesIn(records, plot), unit);
  }, [records, forecasts, today, frost, month, unit]);

  // With no plot, or none yet.
  const isEmpty = records?.plot === null || layout === null;
  const count = places?.reduce((sum, { jobs }) => sum + jobs.length, 0) ?? 0;
  return (
    <Screen
      title={SHEET_TITLE}
      back="/today"
      foot={
        <Button block icon={Printer} disabled={count === 0} onClick={() => window.print()}>
          Print {month.name}
        </Button>
      }
    >
      <SegmentedControl
        label="Month"
        value={month.first}
        options={months.map(({ first, name }) => ({ value: first, label: name }))}
        onChange={setChosen}
      />
      {isEmpty || (places && count === 0) ? (
        <EmptyState icon={TodayIcon} title={`No jobs for ${month.name}`}>
          Once something is planned or growing, its jobs go on the sheet.
        </EmptyState>
      ) : places && layout ? (
        <Paper
          title={`${month.name} ${month.year}`}
          detail={`${plural(count, 'job')}, as planned on ${formatDay(today)} ${yearOf(today)}. The dates can move with the weather.`}
          picture={<SmallMap layout={layout} date={laterOf(month.first, today)} />}
        >
          <Places places={places} hasLines={roomFor(places) <= ROOM_TO_WRITE} />
        </Paper>
      ) : (
        <Loading label="Making the sheet" />
      )}
      <List label="In your calendar">
        <ListRow
          title="Phone reminders"
          detail="The jobs of the year in your phone’s own calendar"
          onSelect={() => navigate('/plan/reminders')}
        />
      </List>
    </Screen>
  );
}

const Places = ({ places, hasLines }: { places: readonly SheetPlace[]; hasLines: boolean }) =>
  places.map(({ key, place, jobs }) => (
    <PaperSection key={key} title={place}>
      {jobs.map(({ key: job, title, when, how }) => (
        <PaperRow key={job} title={title} aside={when} notes={how} hasLine={hasLines} />
      ))}
    </PaperSection>
  ));

/** It is drawn for this width, so that there is room for longer names, and shown somewhat smaller. */
const MAP_PX = 400;

/** Which bed is which, the way round that the map on the screen is. */
function SmallMap({ layout, date }: { layout: Layout; date: ISODate }) {
  const turn = useMapStore((s) => s.turn);
  const looks = useExtensions('mapSources').map((source) =>
    // The list is the same for as long as the app is open.
    // biome-ignore lint/correctness/useHookAtTopLevel: always the same hooks in the same order
    source.useLooks(layout, date),
  );
  const plants = looks.flatMap((look) => look.plants ?? []);
  return <PlotPicture layout={layout} widthPx={MAP_PX} date={date} turn={turn} plants={plants} />;
}
