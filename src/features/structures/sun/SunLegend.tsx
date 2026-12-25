import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect } from 'react';
import { ScreenSheet, usePlotSheet } from '@/app/shell';
import { useLayout } from '@/db';
import { type SunLevel, shadowsAt } from '@/domain/influences';
import { MONTH_NAMES } from '@/domain/reasons/format';
import { useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { chooseSun, midMonth, useSunChoice } from './choice';
import { sunInks } from './layer';

const SUN_SHEET = 'sun';

/** The key to the layer "Sun", which ends in the month. That opens the choices. */
export function SunLegend() {
  const { month, hour } = useSunChoice();
  const isDown = useIsSunDown();
  const { isOpen, open, close } = usePlotSheet(SUN_SHEET);
  const leave = useEffectEvent(close);
  useEffect(() => () => leave(), []); // or it would be back with the layer
  return (
    <div className="flex flex-wrap items-center gap-x-6 pb-1 text-small">
      <div className="flex flex-wrap items-center gap-x-1">
        <p>
          {hour === null
            ? 'Hours on a clear day in'
            : `${isDown ? 'The sun is down at' : 'Shadows at'} ${hour}:00 in`}
        </p>
        <Button
          variant="quiet"
          // It is higher than its word, and may reach over the lines above and below.
          className="-my-3 -ml-4"
          aria-expanded={isOpen}
          onClick={isOpen ? close : open}
        >
          {MONTH_NAMES[month - 1]}
        </Button>
      </div>
      {hour === null && (
        <ul className="flex flex-wrap gap-x-4">
          <Level level="full">6 or more</Level>
          <Level level="part">3 to 6</Level>
          <Level level="shade">under 3</Level>
        </ul>
      )}
      <SunSheet open={isOpen} onClose={close} />
    </div>
  );
}

const Level = ({ level, children }: { level: SunLevel; children: ReactNode }) => (
  <li className="flex items-center gap-1.5">
    <span
      className="size-3.5 border-(length:--stroke) border-rule"
      style={{ background: sunInks[level] }}
    />
    {children}
  </li>
);

function useIsSunDown(): boolean {
  const { month, hour } = useSunChoice();
  const layout = useLayout();
  if (!layout || hour === null) return false;
  return shadowsAt(layout, midMonth(month), hour) === null;
}

const DAY = 'day';
const HOURS = [9, 12, 15, 18];

/** Low, so that the plot has room above it and shows at once what each choice does. */
function SunSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { month, hour, isMonthOfMap } = useSunChoice();
  useLayoutEffect(() => {
    if (!open) return;
    const { setShowsWhole } = useMapStore.getState();
    setShowsWhole(true);
    return () => setShowsWhole(false);
  }, [open]);
  return (
    <ScreenSheet open={open} onClose={onClose} title="Sun and shade">
      <div className="flex flex-col gap-3">
        <SegmentedControl
          label="Time of day"
          value={hour === null ? DAY : String(hour)}
          options={[
            { value: DAY, label: 'All day' },
            ...HOURS.map((h) => ({ value: String(h), label: `${h}:00` })),
          ]}
          onChange={(next) => chooseSun({ hour: next === DAY ? null : Number(next) })}
        />
        {!isMonthOfMap && (
          <SegmentedControl
            label="Month"
            value={String(month)}
            options={MONTH_NAMES.map((name, i) => ({
              value: String(i + 1),
              label: name.slice(0, 3),
            }))}
            onChange={(next) => chooseSun({ month: Number(next) })}
          />
        )}
      </div>
    </ScreenSheet>
  );
}
