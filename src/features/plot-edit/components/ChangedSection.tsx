import { useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { yearOf } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import type { Bed, ISODate } from '@/domain/types';
import { ChipChoice } from '@/ui/ChipChoice';
import { TextField } from '@/ui/Fields';
import { daysFor, sayPutRight, sayWhen } from '../changed';
import { useThing } from '../use-thing';

/** For a bed that has been moved, turned or resized: earlier days show it as it was until then. */
export function ChangedSection({ target }: SheetProps) {
  const today = useToday();
  const thing = useThing(target)?.thing;
  const [isOther, setOther] = useState(false);
  const [typed, setTyped] = useState<ISODate | ''>('');
  const bed = thing?.record as Bed | undefined;
  const last = bed?.earlier?.at(-1);
  if (!thing || !bed || !last) return null;
  const { min, max } = daysFor(bed, today);
  const day = `${formatDay(last.until)} ${yearOf(last.until)}`;
  const isGood = typed !== '' && typed <= max && (!min || typed >= min);
  const error =
    typed === '' || isGood
      ? undefined
      : typed > max
        ? 'That day is still to come.'
        : 'It was changed before on a later day than that.';
  const save = () => {
    if (!isGood) return;
    setOther(false);
    setTyped('');
    void sayWhen(thing, typed);
  };
  return (
    <div className="flex flex-col gap-3">
      <p>Days before {day} show this bed as it was then.</p>
      <ChipChoice
        label="Is that right?"
        options={[
          { id: 'day', label: `It changed on ${formatDay(last.until)}` },
          { id: 'other', label: 'On another day' },
          { id: 'drawing', label: 'I only put the drawing right' },
        ]}
        value={isOther ? 'other' : 'day'}
        onChange={(id) => {
          setOther(id === 'other');
          if (id === 'drawing') void sayPutRight(thing);
        }}
      />
      {isOther && (
        <TextField
          type="date"
          label="Which day"
          min={min}
          max={max}
          error={error}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={save}
        />
      )}
    </div>
  );
}
