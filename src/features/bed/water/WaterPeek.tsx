import type { SheetProps } from '@/app/extensions';
import { usePlot } from '@/db';
import { stateDetail } from '@/domain/water';
import { useBedWater } from '@/services/water';
import { StateBadge } from '@/ui/Water';

/** The state of a bed with something growing in it: 'Water soon in about 3 days'. */
export function WaterPeek({ target }: SheetProps) {
  const { water } = useBedWater(target.id);
  const plot = usePlot();
  if (!water?.plantings.length || !plot) return null;
  return <StateBadge level={water.state} detail={stateDetail(water, plot.defaults)} />;
}
