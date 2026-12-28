import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useSheet, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { useCatalogue, useLayout, useRows } from '@/db';
import { monthOf, yearOf } from '@/domain/dates';
import { MONTH_NAMES } from '@/domain/reasons/format';
import { useForecasts } from '@/services/forecast';
import { useFrostDates, useIsWeatherAwaited } from '@/services/weather';
import { Card, List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { MonthField } from '@/ui/MonthField';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Split } from '@/ui/Split';
import { pathToCrop, pathToPlanting } from '../draft/paths';
import {
  allIn,
  busyMonths,
  type CalendarInput,
  type CalendarRow,
  type Choice,
  jobsIn,
  monthAhead,
  readyIn,
  yoursIn,
} from './model';

/** What to sow, plant and pick in a month, as a view of Plan. */
export function CalendarView() {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const forecasts = useForecasts();
  const items = useRows('growItems');
  const packets = useRows('seedPackets');
  const frost = useFrostDates(yearOf(today));
  const input = useMemo((): CalendarInput | undefined => {
    if (!catalogue || !layout || !forecasts || !items || !packets) return undefined;
    const { crops, crop: cropOf, variety: varietyOf } = catalogue;
    const { beds, trees } = layout;
    return { crops, cropOf, varietyOf, beds, trees, forecasts, items, packets, frost, today };
  }, [catalogue, layout, forecasts, items, packets, frost, today]);
  const isAwaited = useIsWeatherAwaited();
  return input && !isAwaited ? <Months input={input} /> : <Loading label="Looking up the month" />;
}

const starts = [
  { start: 'sowIndoors', title: 'Sow indoors' },
  { start: 'sowDirect', title: 'Sow outdoors' },
  { start: 'plantOut', title: 'Plant' },
] as const;

const belongs: Record<NonNullable<Choice['mine']>, string> = {
  plan: 'In your plan',
  list: 'Grow list',
  box: 'Seed box',
  grown: 'Grown before',
};

function Months({ input }: { input: CalendarInput }) {
  const { today } = input;
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get('month'));
  const month = Number.isInteger(asked) && asked >= 1 && asked <= 12 ? asked : monthOf(today);
  const when = useMemo(() => monthAhead(month, today), [month, today]);
  const busy = useMemo(() => busyMonths(input), [input]);
  const jobs = useMemo(() => jobsIn(input, when), [input, when]);
  const ready = useMemo(() => readyIn(input, when), [input, when]);
  const mine = useMemo(() => yoursIn(input, when), [input, when]);
  const all = useMemo(() => allIn(input, when), [input, when]);
  const isAll = params.get('show') === 'all' || mine.length === 0;
  const choose = (key: string, value: string) => {
    params.set(key, value);
    setParams(params, { replace: true });
  };
  const name = `${MONTH_NAMES[month - 1]} ${yearOf(when.from)}`;
  return (
    <div className="flex flex-col gap-5">
      <Split
        stays="first"
        first={
          <>
            <MonthField
              label="Month"
              value={month}
              usual={busy}
              usualLabel="jobs in your plan"
              onChange={(one) => choose('month', String(one))}
            />
            <Card title={`Your plan for ${name}`}>
              {jobs.length > 0 ? (
                <Rows label="Your plan" rows={jobs} />
              ) : (
                <p>Nothing to sow or plant.</p>
              )}
            </Card>
            <Card title="Ready to pick">
              {ready.length > 0 ? (
                <Rows label="Ready to pick" rows={ready} />
              ) : (
                <p>Nothing is expected to be ready.</p>
              )}
            </Card>
          </>
        }
        second={
          <Card title="What else could be started">
            {all.length === 0 ? (
              <p>It is not the time to sow or plant anything.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {mine.length > 0 ? (
                  <SegmentedControl
                    label="Which crops"
                    value={isAll ? 'all' : 'mine'}
                    options={[
                      { value: 'mine', label: 'Your crops' },
                      { value: 'all', label: 'All crops' },
                    ]}
                    onChange={(show) => choose('show', show)}
                  />
                ) : (
                  <p>None of your crops is started in this month. These could be.</p>
                )}
                {starts.map(({ start, title }) => {
                  const rows = (isAll ? all : mine)
                    .filter((one) => one.start === start)
                    .map((one) => ({ ...one, aside: one.mine ? belongs[one.mine] : undefined }));
                  if (rows.length === 0) return null;
                  return (
                    <section key={start}>
                      <h3 className="text-body font-semibold">{title}</h3>
                      <Rows label={title} rows={rows} />
                    </section>
                  );
                })}
              </div>
            )}
          </Card>
        }
      />
    </div>
  );
}

function Rows({ label, rows }: { label: string; rows: readonly CalendarRow[] }) {
  const navigate = useNavigate();
  const { open } = useSheet();
  const onSelect = ({ kind, id }: CalendarRow) => {
    if (kind === 'tree') open({ kind: 'tree', id });
    else navigate(kind === 'crop' ? pathToCrop(id) : pathToPlanting(id));
  };
  return (
    <List label={label}>
      {rows.map((row) => (
        <ListRow
          key={row.key}
          picture={<CropTile crop={row.crop} />}
          title={row.title}
          detail={
            <>
              {row.aside && <span className="block">{row.aside}</span>}
              {row.words}
            </>
          }
          onSelect={() => onSelect(row)}
        />
      ))}
    </List>
  );
}
