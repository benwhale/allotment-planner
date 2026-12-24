import { useState } from 'react';
import type { Crop } from '@/domain/types';
import { Chip, ChipRow } from '@/ui/Chip';
import { TextField } from '@/ui/Fields';
import type { VarietyChoice } from '../model/known';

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
  const [typed, setTyped] = useState(choice.id ? '' : (choice.name ?? ''));
  const [isNaming, setNaming] = useState(typed !== '');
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
    </div>
  );
}
