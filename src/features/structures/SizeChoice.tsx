import type { Structure } from '@/domain/types';
import { BUTT_SIZES } from '@/domain/water';
import { usePlotTime } from '@/services/weather';
import { SavedStepper } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { setSize } from './writes';

const thousands = new Intl.NumberFormat('en-GB');
/** What most people have. */
const USUAL_L = 200;

/** How much a water butt holds: a size that is sold, or what is printed on it. */
export function SizeChoice({ structure }: { structure: Structure }) {
  const now = usePlotTime();
  const capacityL = structure.butt?.capacityL;
  const isOnSale = BUTT_SIZES.some(({ litres }) => litres === capacityL);
  const save = (litres: number) => void setSize(structure, litres, now);
  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl
        label="How many litres it holds"
        showLabel
        value={isOnSale ? String(capacityL) : ''}
        options={BUTT_SIZES.map(({ litres }) => ({
          value: String(litres),
          label: thousands.format(litres),
        }))}
        onChange={(litres) => save(Number(litres))}
      />
      <More label="Another size" isOpen={capacityL !== undefined && !isOnSale}>
        <SavedStepper
          label="It holds"
          unit="litres"
          value={capacityL ?? USUAL_L}
          min={20}
          max={5000}
          step={10}
          onSave={save}
        />
      </More>
    </div>
  );
}
