import { useId } from 'react';
import type { Crop, CropMethod } from '@/domain/types';
import { SwitchRow } from '@/ui/Fields';

type WayId = CropMethod['id'];

/** The ways of growing a crop that suit one of its varieties: beans for autumn, or onions from seed. */
export function WaysField({
  crop: { methods },
  ways,
  error,
  onChange,
}: {
  crop: Crop;
  ways: readonly WayId[];
  error?: string | undefined;
  onChange: (ways: WayId[]) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? id : undefined} className="flex min-w-0 flex-col">
      <legend className="text-small font-semibold">Ways that suit it</legend>
      {methods.map((way) => (
        <SwitchRow
          key={way.id}
          label={way.label}
          checked={ways.includes(way.id)}
          onChange={(isOn) =>
            onChange(isOn ? [...ways, way.id] : ways.filter((other) => other !== way.id))
          }
        />
      ))}
      {error && (
        <p id={id} role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
