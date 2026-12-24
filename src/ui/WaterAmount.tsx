import { useState } from 'react';
import type { Plot, WateringEvent } from '../domain/types';
import { howMany, type WateringChoice } from '../domain/water';
import { Stepper } from './Fields';
import { plural } from './format';
import { More } from './More';
import { SegmentedControl } from './SegmentedControl';

/** The numbers that can be picked in one tap. */
const CANS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const HOSE_MINUTES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 45, 60];
const DRIP_MINUTES = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];

/**
 * How much water a bed was given, in the ways people say it: light or a good soak, a number of cans,
 * minutes with the hose, or litres. Each tap is a whole answer, so there is nothing to confirm.
 */
export function WaterAmount({
  value,
  defaults,
  onChange,
}: {
  /** What was written down. For a round of beds, any one of them. */
  value: Pick<WateringEvent, 'kind' | 'litres'> | undefined;
  /** How the plot is watered: it decides whether cans or minutes come first. */
  defaults: Plot['defaults'];
  onChange: (choice: WateringChoice) => void;
}) {
  const { wateringMethod, canLitres, hoseLitresPerMin } = defaults;
  const { kind, litres = 0 } = value ?? {};
  /** Ahead of the record until the button is let go. */
  const [litresToBe, setLitresToBe] = useState<number | null>(null);
  const say = (choice: WateringChoice) => {
    setLitresToBe(choice.kind === 'litres' ? choice.litres : null);
    onChange(choice);
  };

  const cans = (
    <Numbers
      label={`Cans of ${plural(canLitres, 'litre')}`}
      numbers={CANS}
      value={kind === 'cans' ? howMany(litres, canLitres) : null}
      onChange={(n) => say({ kind: 'cans', cans: n })}
    />
  );
  const isDrip = wateringMethod === 'drip';
  const minutes = (
    <Numbers
      label={isDrip ? 'Minutes of the drip line' : 'Minutes with the hose'}
      numbers={isDrip ? DRIP_MINUTES : HOSE_MINUTES}
      value={kind === 'minutes' ? howMany(litres, hoseLitresPerMin) : null}
      onChange={(n) => say({ kind: 'minutes', minutes: n })}
    />
  );
  const usesCan = wateringMethod === 'can';
  const isUnusual = kind === 'litres' || kind === (usesCan ? 'minutes' : 'cans');

  return (
    <div className="flex flex-col gap-5">
      <SegmentedControl<'light' | 'soak' | ''>
        label="How much"
        value={kind === 'light' || kind === 'soak' ? kind : ''}
        options={[
          { value: 'light', label: 'Light' },
          { value: 'soak', label: 'Good soak' },
        ]}
        onChange={(size) => size && say({ kind: size })}
      />
      {usesCan ? cans : minutes}
      <More isOpen={isUnusual} label="Measure it another way">
        {usesCan ? minutes : cans}
        <Stepper
          label="Litres"
          value={litresToBe ?? litres}
          min={0}
          max={5000}
          step={5}
          onChange={setLitresToBe}
          onCommit={(next) => next > 0 && say({ kind: 'litres', litres: next })}
        />
      </More>
    </div>
  );
}

/** Numbers to pick from in one tap. */
function Numbers({
  label,
  numbers,
  value,
  onChange,
}: {
  label: string;
  numbers: readonly number[];
  value: number | null;
  onChange: (n: number) => void;
}) {
  return (
    <SegmentedControl
      label={label}
      showLabel
      value={String(value ?? '')}
      options={numbers.map((n) => ({ value: String(n), label: String(n) }))}
      onChange={(n) => onChange(Number(n))}
    />
  );
}
