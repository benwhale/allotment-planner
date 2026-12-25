import { type ButtLevel, holdsWords } from '../domain/water';
import { SegmentedControl } from './SegmentedControl';

const TAP = '';

/** Where the water came from: the tap or a butt. While there is no butt, there is nothing to ask. */
export function WaterSource({
  butts,
  value,
  onChange,
}: {
  /** By id. */
  butts: ReadonlyMap<string, Pick<ButtLevel, 'name' | 'levelL' | 'capacityL'>>;
  /** The id of a butt. Without one it came from the tap. */
  value: string | undefined;
  onChange: (buttId: string | undefined) => void;
}) {
  if (butts.size === 0) return null;
  const chosen = butts.get(value ?? TAP);
  return (
    <div className="flex flex-col gap-1">
      <SegmentedControl
        label="Water from"
        showLabel
        value={value ?? TAP}
        options={[
          { value: TAP, label: 'Tap' },
          ...[...butts].map(([id, { name }]) => ({ value: id, label: name })),
        ]}
        onChange={(id) => onChange(id || undefined)}
      />
      {chosen && <p className="text-small text-ink-muted">{holdsWords(chosen)}</p>}
    </div>
  );
}
