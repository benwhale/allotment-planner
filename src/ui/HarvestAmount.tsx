import type { Harvest } from '../domain/types';
import { Stepper } from './Fields';
import { More } from './More';
import { SegmentedControl } from './SegmentedControl';

type Quantity = Harvest['quantity'];
type RoughSize = Extract<Quantity, { kind: 'rough' }>['size'];

const SIZES: readonly { value: RoughSize; label: string }[] = [
  { value: 'handful', label: 'Handful' },
  { value: 'bowl', label: 'Bowl' },
  { value: 'trug', label: 'Trug' },
];
/** The numbers that can be picked in one tap. */
const COUNTS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30];

/**
 * How much was picked, in the ways people say it at the plot: a handful, a bowl or a trug, or how
 * many. What is weighed at home goes in as grams.
 */
export function HarvestAmount({
  value,
  counted,
  onChange,
}: {
  value: Quantity;
  /** For a crop that comes in pieces, what they are: "leeks". It asks first how many. */
  counted?: string | undefined;
  onChange: (quantity: Quantity) => void;
}) {
  const rough = (
    <SegmentedControl<RoughSize | ''>
      label="How much"
      showLabel
      value={value.kind === 'rough' ? value.size : ''}
      options={SIZES}
      onChange={(size) => size && onChange({ kind: 'rough', size })}
    />
  );
  const number = value.kind === 'count' ? value.n : 0;
  const grams = value.kind === 'g' ? value.g : 0;
  const weight = (
    <Stepper
      label="Weight"
      unit="grams"
      min={0}
      max={99_950}
      step={50}
      value={grams}
      onChange={(g) => onChange({ kind: 'g', g })}
    />
  );

  if (counted) {
    return (
      <div className="flex flex-col gap-5">
        <SegmentedControl
          label={`How many ${counted}`}
          showLabel
          value={String(number)}
          options={COUNTS.map((n) => ({ value: String(n), label: String(n) }))}
          onChange={(n) => onChange({ kind: 'count', n: Number(n) })}
        />
        <More label="Measure it another way" isOpen={value.kind !== 'count'}>
          {rough}
          {weight}
        </More>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {rough}
      <More label="Count or weigh it" isOpen={value.kind !== 'rough'}>
        <Stepper
          label="How many"
          min={0}
          max={9999}
          value={number}
          onChange={(n) => onChange({ kind: 'count', n })}
        />
        {weight}
      </More>
    </div>
  );
}
