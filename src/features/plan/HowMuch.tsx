import { askFor, isCounted, MOST, plantsEach, stepFor } from '@/domain/grow-list/numbers';
import { AMOUNTS } from '@/domain/suggest';
import type { Crop, GrowItem } from '@/domain/types';
import { SavedStepper } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { AMOUNT_NAMES } from './draft/tweaks';

type Asked = Pick<GrowItem, 'amount' | 'plants'>;

/** How many plants of a crop there are to be, or how much of one that nobody counts. */
export function HowMuch({
  crop,
  item,
  household,
  of,
  onChange,
}: {
  crop: Crop;
  item: GrowItem;
  household: number | undefined;
  /** The crop by name, where there are several of these on a screen. */
  of?: string;
  onChange: (asked: Asked) => void;
}) {
  const plants = isCounted(crop) ? plantsEach(crop, item, household) : null;
  if (plants === null) {
    return (
      <SegmentedControl
        label={of ? `How much: ${of}` : 'How much'}
        showLabel={!of}
        value={item.amount ?? 'some'}
        options={AMOUNTS.map((value) => ({ value, label: AMOUNT_NAMES[value] }))}
        onChange={(value) => onChange({ amount: value === 'some' ? undefined : value })}
      />
    );
  }
  return (
    <SavedStepper
      label={item.succession ? 'Plants each time' : 'Plants'}
      value={plants}
      min={1}
      max={MOST}
      step={stepFor(plants)}
      onSave={(next) => onChange(askFor(crop, next, item, household))}
    />
  );
}
