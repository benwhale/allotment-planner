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
  const layout = useLayout();
  const { isOpen, open, close } = usePlotSheet(SUN_SHEET);
  const leave = useEffectEvent(close);
  useEffect(() => () => leave(), []); // or it would be back with the layer
  if (!layout) return null;
  if (layout.beds.length === 0) {
    return <p className="text-small">Draw your beds first. Then this shows the sun on each one.</p>;
  }
  const shadows = hour === null ? [] : shadowsAt(layout, midMonth(month), hour);
  return (
    <div className="flex flex-wrap items-center gap-x-6 pb-1 text-small">
      <div className="flex flex-wrap items-center gap-x-1">
        <p>
          {hour === null
            ? 'Hours on a clear day in'
            : `${shadows ? 'Shadows at' : 'The sun is down at'} ${hour}:00 in`}
        </p>
        <Button
          variant="quiet"
          // It is higher than its word, and may reach over the lines above and below.
          className="-my-3 -ml-4"
          aria-label={`${MONTH_NAMES[month - 1]}, change the month or the time of day`}
          aria-expanded={isOpen}
          onClick={isOpen ? close : open}
        >
          {MONTH_NAMES[month - 1]}
        </Button>
      </div>
      {hour === null ? (
        <ul className="flex flex-wrap gap-x-4">
          <Key ink="full">6 or more</Key>
          <Key ink="part">3 to 6</Key>
          <Key ink="shade">under 3</Key>
        </ul>
      ) : (
        shadows && (
          <ul className="flex flex-wrap gap-x-4">
            <Key ink="full">sun</Key>
            {shadows.some((s) => s.isThin) && (
              <Key ink="full" isHatched>
                some sun
              </Key>
            )}
            <Key ink="shade">shade</Key>
          </ul>
        )
      )}
      <SunSheet open={isOpen} onClose={close} />
    </div>
  );
}

/** A small bed as the layer draws it, beside what that means. */
const Key = ({
  ink,
  isHatched,
  children,
}: {
  ink: SunLevel;
  isHatched?: boolean;
  children: ReactNode;
}) => (
  <li className="flex items-center gap-1.5">
    <span
      className="size-3.5 border-(length:--stroke) border-rule"
      style={{ background: sunInks[ink], color: sunInks.shade }}
    >
      {/* Lines as thin as on the map, or there would be no room for them in Bright sun. */}
      {isHatched && <span className="hatch block size-full [--stroke:1.5px]" />}
    </span>
    {children}
  </li>
);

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
