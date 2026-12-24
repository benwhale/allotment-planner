import { useState } from 'react';
import type { Crop } from '@/domain/types';
import { Chip, ChipRow } from '@/ui/Chip';
import { TextField } from '@/ui/Fields';
import type { VarietyChoice } from '../writes';

/** The varieties in the library, or the name of any other. */
export function VarietyPicker({
  crop,
  choice,
  onChange,
}: {
  crop: Crop;
  choice: VarietyChoice;
  onChange: (choice: VarietyChoice) => void;
}) {
  const [isNaming, setNaming] = useState(Boolean(choice.name && !choice.id));
  const pick = (next: VarietyChoice, isOwn = false) => {
    setNaming(isOwn);
    onChange(next);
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
        <Chip selected={isNaming} onClick={() => pick({}, true)}>
          Another
        </Chip>
      </ChipRow>
      {isNaming && (
        <TextField
          label="Name of the variety"
          value={choice.name ?? ''}
          autoComplete="off"
          onChange={(e) => onChange({ name: e.target.value || undefined })}
        />
      )}
    </div>
  );
}
