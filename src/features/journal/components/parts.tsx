/** Fields that the forms of the journal share. */
import type { ISODate } from '@/domain/types';
import { SelectField, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import type { JournalRecords, Place } from '../model/entries';

const fieldValue = (place: Place | null) =>
  !place ? '' : 'bedId' in place ? `bed:${place.bedId}` : `tree:${place.treeId}`;

function placeFrom(value: string): Place | null {
  const [kind, id = ''] = value.split(/:(.*)/);
  if (kind === 'bed') return { bedId: id };
  return kind === 'tree' ? { treeId: id } : null;
}

/** Which bed or tree. `anywhere` is what stands first, for one that need not have a place. */
export function PlaceField({
  value,
  anywhere,
  journal: { beds, trees },
  onChange,
}: {
  value: Place | null;
  anywhere: string;
  journal: Pick<JournalRecords, 'beds' | 'trees'>;
  onChange: (place: Place | null) => void;
}) {
  return (
    <SelectField
      label="Where"
      value={fieldValue(value)}
      options={[
        { value: '', label: anywhere },
        ...beds.map(({ id, name }) => ({ value: `bed:${id}`, label: name })),
        ...trees.map(({ id, name }) => ({ value: `tree:${id}`, label: name })),
      ]}
      onChange={(next) => onChange(placeFrom(next))}
    />
  );
}

/** Today, unless somebody says otherwise. */
export function DayField({
  label,
  value,
  today,
  onChange,
}: {
  label: string;
  value: ISODate;
  today: ISODate;
  onChange: (date: ISODate) => void;
}) {
  return (
    <More label="It was on another day" isOpen={value !== today}>
      <TextField
        type="date"
        label={label}
        max={today}
        error={value > today ? 'That day is still to come.' : undefined}
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </More>
  );
}
