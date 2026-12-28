import { Chip } from './Chip';

/** One answer out of more than fit side by side. Nothing is chosen until the user does. */
export function ChipChoice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-small font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip key={option.id} selected={option.id === value} onClick={() => onChange(option.id)}>
            {option.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}
