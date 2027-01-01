import { CalendarPlus, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  calendarFile,
  type VisitInput,
  visitsAhead,
  visitTitle,
  type WhichJobs,
  yearOfTasks,
} from '@/domain/calendar';
import { yearOf } from '@/domain/dates';
import { capital, plural } from '@/domain/reasons';
import { dayAhead, placePlantings, settingOut, settingOutWords } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { canShareFiles, handOver } from '@/services/backup';
import { useForecasts } from '@/services/forecast';
import { useFrostDates, usePlotTime } from '@/services/weather';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SelectField } from '@/ui/Fields';
import { TodayIcon } from '@/ui/icons';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { showToast } from '@/ui/Toast';
import { namesIn } from './day';
import { useRecords } from './records';
import { SHEET_DETAIL, SHEET_TITLE } from './SheetRow';
import { useTapeUnit } from './tape';

const DAYS = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'
  .split(' ')
  .map((label, n) => ({ value: String(n), label }));
const HOURS = Array.from({ length: 16 }, (_, n) => n + 6).map((hour) => ({
  value: String(hour),
  label: `${String(hour).padStart(2, '0')}:00`,
}));
const SATURDAY = '5';
const MORNING = '9';
const WHICH: { value: WhichJobs; label: string }[] = [
  { value: 'all', label: 'All jobs' },
  { value: 'growing', label: 'Sow and plant' },
];
/** How many reminders are shown before the file is made. */
const SHOWN = 3;

/** Makes a file of the year's jobs, one reminder a week, for the calendar of the phone. */
export function RemindersView() {
  const input = useVisitInput();
  return input ? <Reminders input={input} /> : <Loading label="Looking up the jobs" />;
}

interface Input extends VisitInput {
  /** How deep and where a crop goes in, for the notes of a reminder. */
  how: (task: Task) => string;
}

function useVisitInput(): Input | undefined {
  const { date: today, hour } = usePlotTime();
  const records = useRecords();
  const frost = useFrostDates(yearOf(today));
  const forecasts = useForecasts()?.of;
  const unit = useTapeUnit();
  return useMemo(() => {
    if (!records?.plot || !forecasts) return undefined;
    const { plot, library, taskStates, customTasks } = records;
    const outlook = { library, today, hour, frost, frostSettings: plot.frost, forecasts };
    const placed = placePlantings(records, outlook);
    return {
      how: (task) => {
        const how = settingOut(task, placed, records.beds, plot.northBearingDeg);
        return how ? settingOutWords(how, unit) : '';
      },
      tasks: yearOfTasks(records, outlook),
      states: taskStates,
      customTasks,
      names: namesIn(records, plot),
      today,
      hour,
    };
  }, [records, today, hour, frost, forecasts, unit]);
}

function Reminders({ input }: { input: Input }) {
  const navigate = useNavigate();
  const [weekday, setWeekday] = useState(SATURDAY);
  const [hour, setHour] = useState(MORNING);
  const [jobs, setJobs] = useState<WhichJobs>('all');
  const [error, setError] = useState<string>();
  const { names, today, how } = input;
  const visits = useMemo(
    () => visitsAhead(input, { weekday: Number(weekday), hour: Number(hour), jobs }),
    [input, weekday, hour, jobs],
  );
  const makeFile = () => {
    const text = calendarFile(visits, { hour: Number(hour), names, today, now: Date.now(), how });
    return new File([text], `allotment-jobs-${today}.ics`, { type: 'text/calendar' });
  };
  const canShare = canShareFiles(new File([''], 'a.ics', { type: 'text/calendar' }));

  const save = async (how: 'share' | 'download') => {
    setError(undefined);
    try {
      const isDone = await handOver(makeFile(), how, 'Allotment jobs');
      if (isDone)
        showToast({ title: how === 'share' ? 'Calendar file shared' : 'Calendar file saved' });
    } catch {
      setError('The file could not be made. Please try again.');
    }
  };

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <p>
        The app makes a file with the jobs of the coming year. Your phone’s own calendar does the
        ringing: once a week at most, and not in a week without jobs. Nothing goes to a server.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Day" value={weekday} options={DAYS} onChange={setWeekday} />
        <SelectField label="Time" value={hour} options={HOURS} onChange={setHour} />
      </div>
      <SegmentedControl
        label="Which jobs"
        showLabel
        value={jobs}
        options={WHICH}
        onChange={setJobs}
      />
      {visits.length === 0 ? (
        <EmptyState icon={TodayIcon} title="No jobs to remind you of">
          Plan or plant something first, and its jobs show here.
        </EmptyState>
      ) : (
        <>
          <Card title={`${plural(visits.length, 'reminder')} in a year`}>
            <List label="The first reminders">
              {visits.slice(0, SHOWN).map((visit) => (
                <ListRow
                  key={visit.date}
                  title={visitTitle(visit, names)}
                  detail={`${capital(dayAhead(visit.date, today))}. ${plural(visit.jobs.length, 'job')}, listed in the notes.`}
                />
              ))}
            </List>
          </Card>
          <div className="flex flex-col gap-3">
            {canShare && (
              <Button block icon={CalendarPlus} onClick={() => void save('share')}>
                Share the calendar file
              </Button>
            )}
            <Button
              block
              icon={Download}
              variant={canShare ? 'secondary' : 'primary'}
              onClick={() => void save('download')}
            >
              Save the calendar file
            </Button>
            {error && (
              <p role="alert" className="text-small font-semibold text-alert">
                {error}
              </p>
            )}
          </div>
        </>
      )}
      <Card title="On an iPhone">
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>
            In the Calendar app, add a calendar called Allotment. That keeps these apart from your
            own events.
          </li>
          <li>
            Share the file from here. Choose Calendar if it is offered. If not, choose Save to Files
            and open it from there.
          </li>
          <li>Add all of the events, and choose the Allotment calendar for them.</li>
        </ol>
      </Card>
      <Card title="On other phones">
        <p>
          Save the file and open it. If the calendar doesn’t take it, Google Calendar can import it
          on a computer: under Settings, Import and export.
        </p>
      </Card>
      <Card title="What it can’t do">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>
            It doesn’t know what you tick off or change here. After a big change, delete the
            Allotment calendar on your phone and add a new file. Without that you may see old
            reminders, or some of them twice.
          </li>
          <li>
            It can’t warn of frost or say when to water, because both hang on the weather of the
            day. Look at Today for those.
          </li>
          <li>
            It leaves out the small jobs of the month, such as cleaning the tools, because they have
            no day. The sheet for the shed has those as well.
          </li>
        </ul>
      </Card>
      <List label="On paper">
        <ListRow
          title={SHEET_TITLE}
          detail={SHEET_DETAIL}
          onSelect={() => navigate('/today/sheet')}
        />
      </List>
    </div>
  );
}
