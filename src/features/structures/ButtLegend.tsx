import { useEffect, useEffectEvent } from 'react';
import { usePlotSheet, useToday } from '@/app/shell';
import { useLayout } from '@/db';
import { type ButtLevel, isButt, totalWords } from '@/domain/water';
import { useMapStore } from '@/map';
import { usePlotWater } from '@/services/water';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { plural } from '@/ui/format';
import { ButtGauge } from '@/ui/Water';
import { buttLook } from './looks';
import { choosePlace, TIP_SHEET } from './places';
import { TipSheet } from './TipSheet';
import { usePlaces } from './tips';

/**
 * The key to the layer "Water butts", in one line, because it takes its height from the plot: how
 * much there is in all of them, and the way to the tips.
 */
export function ButtLegend() {
  const layout = useLayout();
  const tips = usePlaces();
  const { status, butts } = usePlotWater();
  const { isOpen, open, close } = usePlotSheet(TIP_SHEET);
  // The tips are about the plot as it is, and change it. On another day there are only the levels.
  const isOtherDay = useMapStore((s) => s.mode === 'date');
  const leave = useEffectEvent(close);
  useEffect(() => {
    if (isOtherDay) leave();
  }, [isOtherDay]);
  if (!layout || !tips || status === 'loading') return null;
  if (isOtherDay) {
    return butts.size > 0 ? (
      <Total butts={[...butts.values()]} />
    ) : (
      <p className="text-small">No water butts to show the level of</p>
    );
  }
  const [first] = tips;
  const isAnyWithoutSize = layout.structures.some((s) => s.kind === 'waterbutt' && !isButt(s));
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-2 text-small',
        // Room for the lower edge of the button.
        first && 'pb-2',
      )}
    >
      {butts.size > 0 ? (
        <Total butts={[...butts.values()]} />
      ) : isAnyWithoutSize ? (
        <Line isPlanned>Tap a butt to set its size</Line>
      ) : first?.spot ? (
        <Line isPlanned>{tips.length > 1 ? 'Good places for one' : 'A good place for one'}</Line>
      ) : (
        !first && <NoPlaces hasBeds={layout.beds.length > 0} />
      )}
      {first && (
        <Button
          variant="quiet"
          // It is higher than its word, and may reach over the lines above and below.
          className="-my-3"
          aria-expanded={isOpen}
          onClick={() => {
            if (isOpen) return close();
            choosePlace(first.key);
            open();
          }}
        >
          {plural(tips.length, 'tip')}
        </Button>
      )}
      {butts.size > 0 && isAnyWithoutSize && (
        <Line isPlanned className="basis-full">
          Tap a dashed butt to set its size
        </Line>
      )}
      <TipSheet tips={tips} />
    </div>
  );
}

const Line = ({
  fill = 0,
  isPlanned,
  className,
  children,
}: {
  fill?: number;
  isPlanned?: boolean;
  className?: string;
  children: string;
}) => (
  <p className={cn('flex items-center gap-2', className)}>
    <span className="text-water">
      <ButtGauge fill={fill} isPlanned={isPlanned} className="size-5" />
    </span>
    {children}
  </p>
);

/** What all of them hold on the date that the map shows. The mark of each one is on the map. */
function Total({ butts }: { butts: readonly ButtLevel[] }) {
  const today = useToday();
  const date = useMapStore((s) => s.drawnDate ?? s.date) ?? today;
  const levels = butts.map((butt) => buttLook(butt, date, today).levelL ?? Number.NaN);
  const levelL = levels.reduce((sum, level) => sum + level, 0);
  const capacityL = butts.reduce((sum, butt) => sum + butt.capacityL, 0);
  if (Number.isNaN(levelL)) return <p>Too far off to say how full</p>;
  return <Line fill={levelL / capacityL}>{totalWords({ levelL, capacityL })}</Line>;
}

const NoPlaces = ({ hasBeds }: { hasBeds: boolean }) => (
  <p>
    {hasBeds
      ? 'No tips now. A good place for a water butt shows here when there is one.'
      : 'Draw your beds first. Then the app can say where a water butt would help most.'}
  </p>
);
