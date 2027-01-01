/** Fields that the forms of the journal share. */
import type { ISODate } from '@/domain/types';
import { Chip } from '@/ui/Chip';
import { SelectField, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { everything, type Place, type Things } from '../model/entries';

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
  journal,
  onChange,
}: {
  value: Place | null;
  anywhere: string;
  journal: Things;
  onChange: (place: Place | null) => void;
}) {
  const { beds, trees } = journal;
  const { bedOf, treeOf } = everything(journal);
  const isGone =
    value && ('bedId' in value ? beds : trees).every(({ id }) => id !== Object.values(value)[0]);
  const gone =
    isGone && ('bedId' in value ? bedOf.get(value.bedId) : treeOf.get(value.treeId))?.name;
  return (
    <SelectField
      label="Where"
      value={fieldValue(value)}
      options={[
        { value: '', label: anywhere },
        ...(isGone
          ? [{ value: fieldValue(value), label: `${gone || 'A place'} (no longer there)` }]
          : []),
        ...beds.map(({ id, name }) => ({ value: `bed:${id}`, label: name })),
        ...trees.map(({ id, name }) => ({ value: `tree:${id}`, label: name })),
      ]}
      onChange={(next) => onChange(placeFrom(next))}
    />
  );
}

/** The same in more places. Each gets an entry of its own, and all are one step to undo. */
export function AlsoField({
  place,
  value,
  journal: { beds, trees },
  onChange,
}: {
  /** Where it is in the first place. */
  place: Place;
  value: readonly Place[];
  journal: Things;
  onChange: (also: Place[]) => void;
}) {
  const first = fieldValue(place);
  const chosen = value.map(fieldValue);
  const others = [
    ...beds.map(({ id, name }) => ({ place: { bedId: id }, name })),
    ...trees.map(({ id, name }) => ({ place: { treeId: id }, name })),
  ].filter((one) => fieldValue(one.place) !== first);
  if (others.length === 0) return null;
  return (
    <More label="It was in other places too" isOpen={value.length > 0}>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-small font-semibold">Also in</legend>
        <div className="flex flex-wrap gap-2">
          {others.map((one) => {
            const key = fieldValue(one.place);
            const isOn = chosen.includes(key);
            return (
              <Chip
                key={key}
                selected={isOn}
                onClick={() =>
                  onChange(
                    isOn
                      ? value.filter((other) => fieldValue(other) !== key)
                      : [...value, one.place],
                  )
                }
              >
                {one.name}
              </Chip>
            );
          })}
        </div>
      </fieldset>
    </More>
  );
}

/** Those that are not where it is in the first place, which can have been changed since. */
export const elsewhere = (place: Place | null, also: readonly Place[]): Place[] =>
  place ? also.filter((other) => fieldValue(other) !== fieldValue(place)) : [];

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
