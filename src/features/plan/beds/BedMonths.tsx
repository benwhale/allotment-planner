import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CropTile } from '@/art';
import { yearOf } from '@/domain/dates';
import { dayOf } from '@/domain/grow-list/season-days';
import type { Gap } from '@/domain/suggest';
import type { ISODate } from '@/domain/types';
import { useFrostBands } from '@/services/weather';
import { BedCalendar, BedCalendarKey, type CalendarRow, type Zoom } from '@/ui/BedCalendar';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Drafted } from '../draft/data';
import { type Timeline, type TimelineInput, timelineOf } from '../timeline/model';
import { BedSheet, type BedSheetProps } from './BedSheet';
import { bedYears } from './model';
import { spokenYear } from './words';

const TILE_PX = 19;

/** The day that the flag is on: today, or the height of summer in another year, until it is moved. */
export function useDayIn(year: number, today: ISODate): [ISODate, (day: ISODate) => void] {
  const [day, setDay] = useState<ISODate>(today);
  return [yearOf(day) === year ? day : dayOf('summer', year), setDay];
}

const isZoom = (value: string | null): value is Zoom => value === 'quarter' || value === 'month';

/** How close in the calendar is, kept in the address. */
export function useZoom(): [Zoom, (zoom: Zoom) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get('zoom');
  return [
    isZoom(asked) ? asked : 'year',
    (zoom) => {
      params.set('zoom', zoom);
      setParams(params, { replace: true });
    },
  ];
}

export const ZoomChoice = ({ zoom, onChange }: { zoom: Zoom; onChange: (zoom: Zoom) => void }) => (
  <SegmentedControl<Zoom>
    label="How much to show"
    value={zoom}
    options={[
      { value: 'year', label: 'Year' },
      { value: 'quarter', label: '3 months' },
      { value: 'month', label: 'Month' },
    ]}
    onChange={onChange}
  />
);

/** A year bed by bed on one calendar. A tap on a bed says it in words, with what can be done. */
export function BedMonths({
  input,
  timeline: known,
  year,
  drafted,
  spare,
  zoom,
  date,
  onDate,
  bedId,
  onBed,
  ...actions
}: {
  input: TimelineInput;
  timeline?: Timeline;
  year: number;
  /** The draft of that year, if there is one. */
  drafted: Drafted | undefined;
  /** What stays free in it. */
  spare: readonly Gap[];
  zoom: Zoom;
  date: ISODate;
  onDate: (date: ISODate) => void;
  /** The bed that is open. */
  bedId: string | null;
  onBed: (bedId: string | null) => void;
} & Pick<BedSheetProps, 'onCrop' | 'onUse' | 'isSaving'>) {
  const { today, beds } = input;
  const frost = useFrostBands(year);
  const years = useMemo(() => {
    const timeline = known ?? timelineOf(input, year);
    const placements = drafted?.draft.beds.flatMap((bed) => bed.placements) ?? [];
    return bedYears({ timeline, beds, placements, gaps: spare, today });
  }, [known, input, year, drafted, spare, beds, today]);
  const rows = useMemo(
    () =>
      years.map(
        (one): CalendarRow => ({
          id: one.id,
          name: one.name,
          spoken: spokenYear(one, year),
          lanes: one.lanes.map((lane) =>
            lane.map(({ crop, ...bar }) => ({
              ...bar,
              ...(crop && { picture: <CropTile crop={crop} size={TILE_PX} /> }),
            })),
          ),
        }),
      ),
    [years, year],
  );
  return (
    <div className="flex flex-col gap-3">
      <BedCalendar
        year={year}
        date={date}
        today={today}
        zoom={zoom}
        frost={frost}
        rows={rows}
        onDate={onDate}
        onSelect={onBed}
      />
      <BedCalendarKey rows={rows} />
      <BedSheet
        bed={years.find(({ id }) => id === bedId)}
        year={year}
        today={today}
        drafted={drafted}
        onClose={() => onBed(null)}
        {...actions}
      />
    </div>
  );
}
