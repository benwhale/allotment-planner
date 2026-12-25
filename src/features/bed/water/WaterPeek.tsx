import type { SheetProps } from '@/app/extensions';
import { usePlot } from '@/db';
import { canWaitForRain, stateDetail } from '@/domain/water';
import { useBedWater } from '@/services/water';
import { StateBadge } from '@/ui/Water';

/**
 * The state of a bed with something growing in it: 'Water soon in about 3 days'. It asks for water
 * only when the map and Today do too.
 */
export function WaterPeek({ target }: SheetProps) {
  const { water } = useBedWater(target.id);
  const plot = usePlot();
  if (!water?.plantings.length || !plot) return null;
  const canWait = canWaitForRain(water);
  return (
    <StateBadge
      level={water.state}
      canWait={canWait}
      detail={stateDetail(water, plot.defaults, canWait)}
    />
  );
}
