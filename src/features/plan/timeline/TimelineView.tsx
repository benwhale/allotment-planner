import { CalendarRange } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useSheet, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { useCatalogue, useLayout } from '@/db';
import { toldApart } from '@/domain/geometry';
import { seasonAfter } from '@/domain/rotation';
import { useForecasts } from '@/services/forecast';
import { useFrostBands, useIsWeatherAwaited } from '@/services/weather';
import { Button } from '@/ui/Button';
import { Card, List } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { YearGroup, YearHead, YearKey, YearRow, YearTable, YearTrack } from '@/ui/YearTrack';
import { byCrop, type TimelineInput, type TimelineRow, timelineOf, yearsOf } from './model';
import { emptyWords, spokenWords } from './words';

/** What grows where through a year, in My year. */
export function TimelineView() {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const forecasts = useForecasts();
  const input = useMemo(
    (): TimelineInput | undefined =>
      catalogue && layout && forecasts
        ? {
            forecasts,
            beds: layout.beds,
            trees: toldApart(layout.trees, layout.plot.northBearingDeg),
            cropOf: catalogue.crop,
            today,
          }
        : undefined,
    [catalogue, layout, forecasts, today],
  );
  const isAwaited = useIsWeatherAwaited();
  return input && !isAwaited ? <Years input={input} /> : <Loading label="Drawing the year" />;
}

function Years({ input }: { input: TimelineInput }) {
  const { today } = input;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const next = seasonAfter(today);
  const years = yearsOf(input, next);
  const asked = Number(params.get('year'));
  const year = years.includes(asked) ? asked : next;
  const isByCrop = params.get('by') === 'crop';
  const frost = useFrostBands(year);
  const timeline = useMemo(() => timelineOf(input, year), [input, year]);
  const choose = (key: string, value: string) => {
    params.set(key, value);
    setParams(params, { replace: true });
  };
  const { groups, empty } = timeline;
  const rowOf = (row: TimelineRow, bed?: string) => (
    <Row key={row.id} row={row} bed={bed} year={year} today={today} />
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 computer:flex-row computer:*:flex-1">
        <SegmentedControl
          label="Year"
          value={String(year)}
          options={years.map((one) => ({ value: String(one), label: String(one) }))}
          onChange={(one) => choose('year', one)}
        />
        <SegmentedControl
          label="Order"
          value={isByCrop ? 'crop' : 'bed'}
          options={[
            { value: 'bed', label: 'By bed' },
            { value: 'crop', label: 'By crop' },
          ]}
          onChange={(by) => choose('by', by)}
        />
      </div>
      {groups.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title={year < next ? `Nothing on record for ${year}` : `Nothing planned for ${year} yet`}
        >
          What grows in each bed shows here from January to December, with when it is ready.
        </EmptyState>
      ) : (
        <>
          <YearKey
            items={[
              { look: 'raised', label: 'In pots or a seedbed' },
              { look: 'ground', label: 'In the ground' },
              { look: 'harvest', label: 'Harvest' },
              { look: 'harvest', isPlanned: true, label: 'Planned' },
            ]}
          />
          <YearTable>
            <div className="sticky top-0 z-10 bg-ground pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-2">
              <YearHead year={year} today={today} frost={frost} isGrouped={!isByCrop} />
            </div>
            {isByCrop ? (
              <List label="Crops">{byCrop(timeline).map((row) => rowOf(row, row.bed?.name))}</List>
            ) : (
              <div className="flex flex-col gap-5 @min-[45rem]/year:gap-0">
                {groups.map(({ bed, rows }) => {
                  const name = bed?.name ?? 'Not in a bed';
                  return (
                    <YearGroup key={bed?.id ?? 'none'} name={name}>
                      {rows.map((row) => rowOf(row))}
                    </YearGroup>
                  );
                })}
              </div>
            )}
          </YearTable>
          {empty.length > 0 && (
            <Card title={year < next ? 'Nothing on record' : 'Nothing planned yet'}>
              <p>{emptyWords(empty, year, year < next)}</p>
              {year >= next && (
                <Button variant="quiet" className="-ml-4" onClick={() => navigate('/plan/gaps')}>
                  See what could go there
                </Button>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Row({
  row: { kind, id, crop, title, words, spans },
  bed,
  year,
  today,
}: {
  row: TimelineRow;
  bed: string | undefined;
  year: number;
  today: string;
}) {
  const navigate = useNavigate();
  const { open } = useSheet();
  return (
    <YearRow
      picture={<CropTile crop={crop} />}
      title={title}
      aside={bed}
      detail={words}
      spoken={spokenWords({ spans }, year)}
      onSelect={() => (kind === 'tree' ? open({ kind: 'tree', id }) : navigate(`/planting/${id}`))}
    >
      <YearTrack year={year} spans={spans} today={today} />
    </YearRow>
  );
}
