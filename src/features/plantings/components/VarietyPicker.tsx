import { useState } from 'react';
import { varietyHint } from '@/domain/schedule';
import type { Crop, CropMethod, FrostDates, ISODate } from '@/domain/types';
import { Chip, ChipRow } from '@/ui/Chip';
import { TextField } from '@/ui/Fields';
import type { VarietyChoice } from '../model/known';

/** The varieties in the library, or the name of any other. */
export function VarietyPicker({
  crop,
  choice,
  toStart,
  onChange,
}: {
  crop: Crop;
  choice: VarietyChoice;
  /** How it is started, and when that can be. Absent for one that grows already. */
  toStart?: { method: CropMethod; frost: FrostDates; today: ISODate } | undefined;
  onChange: (choice: VarietyChoice) => void;
}) {
  const [typed, setTyped] = useState(choice.id ? '' : (choice.name ?? ''));
  const [isNaming, setNaming] = useState(typed !== '');
  const variety = crop.varieties.find(({ id }) => id === choice.id);
  // Nobody knows the season of a name that somebody typed.
  const hint =
    toStart && (variety || !choice.name)
      ? varietyHint({ crop, variety, method: toStart.method }, toStart.frost, toStart.today)
      : null;
  const pick = (next: VarietyChoice) => {
    setNaming(false);
    onChange(next);
  };
  const type = (text: string) => {
    setNaming(true);
    setTyped(text);
    onChange({ name: text.trim() || undefined });
  };
  return (
    <div className="flex flex-col gap-2">
      <ChipRow label="Variety">
        <Chip selected={!choice.name && !isNaming} onClick={() => pick({})}>
          Any variety
        </Chip>
        {crop.varieties.map(({ id, name }) => (
          <Chip key={id} selected={choice.id === id} onClick={() => pick({ id, name })}>
            {name}
          </Chip>
        ))}
        <Chip selected={isNaming} onClick={() => type(typed)}>
          Another
        </Chip>
      </ChipRow>
      {isNaming && (
        <TextField
          label="Name of the variety"
          value={typed}
          autoComplete="off"
          onChange={(e) => type(e.target.value)}
        />
      )}
      {hint && <p>{hint}</p>}
    </div>
  );
}
