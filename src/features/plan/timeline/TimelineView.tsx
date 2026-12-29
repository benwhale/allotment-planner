import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useSheet, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { useCatalogue, useLayout } from '@/db';
import { toldApart } from '@/domain/geometry';
import { useForecasts } from '@/services/forecast';
import { useFrostBands, useIsWeatherAwaited } from '@/services/weather';
import { List } from '@/ui/Card';
import { YearHead, YearKey, YearRow, YearTable, YearTrack } from '@/ui/YearTrack';
import { byCrop, type CropRow, type Timeline, type TimelineInput } from './model';
import { spokenWords } from './words';

/** What the timeline is drawn from. Undefined while loading. */
export function useTimelineInput(): TimelineInput | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const forecasts = useForecasts();
  const isAwaited = useIsWeatherAwaited();
  return useMemo(
    () =>
      catalogue && layout && forecasts && !isAwaited
        ? {
            forecasts,
            beds: layout.beds,
            trees: toldApart(layout.trees, layout.plot.northBearingDeg),
            cropOf: catalogue.crop,
            today,
          }
        : undefined,
    [catalogue, layout, forecasts, today, isAwaited],
  );
}

/** A year as one list of its crops, each with its own line and how it is doing. */
export function CropsOfYear({
  timeline,
  year,
  today,
}: {
  timeline: Timeline;
  year: number;
  today: string;
}) {
  const frost = useFrostBands(year);
  return (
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
          <YearHead year={year} today={today} frost={frost} />
        </div>
        <List label="Crops">
          {byCrop(timeline).map((row) => (
            <Row key={row.id} row={row} year={year} today={today} />
          ))}
        </List>
      </YearTable>
    </>
  );
}

function Row({
  row: { kind, id, crop, title, words, spans, bed },
  year,
  today,
}: {
  row: CropRow;
  year: number;
  today: string;
}) {
  const navigate = useNavigate();
  const { open } = useSheet();
  return (
    <YearRow
      picture={<CropTile crop={crop} />}
      title={title}
      aside={bed?.name}
      detail={words}
      spoken={spokenWords({ spans }, year)}
      onSelect={() => (kind === 'tree' ? open({ kind: 'tree', id }) : navigate(`/planting/${id}`))}
    >
      <YearTrack year={year} spans={spans} today={today} />
    </YearRow>
  );
}
