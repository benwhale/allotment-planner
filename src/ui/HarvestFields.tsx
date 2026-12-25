import type { Harvest, ISODate } from '@/domain/types';
import { SwitchRow, TextField } from './Fields';
import { HarvestAmount } from './HarvestAmount';
import { More } from './More';

export interface Picked {
  quantity: Harvest['quantity'];
  isLast: boolean;
  on: ISODate;
}

export interface HarvestFieldsProps {
  value: Picked;
  today: ISODate;
  /** What it is counted in, or undefined for a crop that comes by the bowl. */
  counted: string | undefined;
  /** What it means that it was the last of it. */
  lastWords: string;
  onChange: (picked: Picked) => void;
}

/** What is asked about a harvest: how much, whether that was the last of it, and the day. */
export function HarvestFields({ value, today, counted, lastWords, onChange }: HarvestFieldsProps) {
  const say = (part: Partial<Picked>) => onChange({ ...value, ...part });
  return (
    <>
      <HarvestAmount
        value={value.quantity}
        counted={counted}
        onChange={(quantity) => say({ quantity })}
      />
      <SwitchRow
        label="That was the last of it"
        detail={lastWords}
        checked={value.isLast}
        onChange={(isLast) => say({ isLast })}
      />
      <More label="It was on another day">
        <TextField
          type="date"
          label="Picked on"
          max={today}
          error={value.on > today ? 'That day is still to come.' : undefined}
          value={value.on}
          onChange={(e) => e.target.value && say({ on: e.target.value })}
        />
      </More>
    </>
  );
}
