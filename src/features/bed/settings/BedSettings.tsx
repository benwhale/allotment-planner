import type { SheetProps } from '@/app/extensions';
import { soils } from '@/data/tables/soil';
import { type RecordPatch, repo, useRow, useRows, useSetting } from '@/db';
import { isNoDig } from '@/domain/beds';
import { type KeptFor, keptFor } from '@/domain/grow-list/beds';
import type { Bed } from '@/domain/types';
import { Loading } from '@/ui/EmptyState';
import { SelectField, SwitchRow } from '@/ui/Fields';
import { formatLength } from '@/ui/format';
import { SavedText } from '@/ui/SavedText';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { coverNames, mulchNames } from '../condition/kinds';

const uses: Record<Bed['use'], string> = {
  annual: 'Vegetables, in rotation',
  perennial: 'Crops that stay',
  nursery: 'Seedlings to move on',
  fallow: 'Resting this year',
};

/** What that means for which crops the app suggests for it. */
const suggested: Record<KeptFor, string> = {
  any: 'Any crop can be suggested for it.',
  staying: 'Only crops that come back every year are suggested for it.',
  trees: 'It is left to the trees in it. No other crop is suggested for it.',
  seedlings: 'No crop is suggested for it.',
  rest: 'No crop is suggested for it this year.',
};

const exposures: Record<Bed['exposure'], string> = {
  sheltered: 'Sheltered',
  normal: 'Average',
  exposed: 'Windy',
};

/** The usual depths of boxes and of dug ground, in cm. */
const depths = [15, 20, 30, 45, 60];

/** What the bed is like. Each answer is saved at once and moves its water and its advice. */
export function BedSettings({ target }: SheetProps) {
  const bed = useRow('beds', target.id);
  const trees = useRows('trees');
  const unit = useSetting('lengthUnit') ?? 'm';
  if (!bed || !trees) return <Loading />;

  const save = (patch: RecordPatch<'beds'>) =>
    void repo.update('beds', bed.id, patch, 'Bed settings');
  const depthOptions = [...new Set([...depths, bed.soilDepthCm ?? 30])].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-5">
      <SavedText label="Name" value={bed.name} isNeeded onSave={(name) => save({ name })} />
      <SelectField
        label="What it is for"
        hint={suggested[keptFor(bed, trees)]}
        value={bed.use}
        options={choices(uses)}
        onChange={(use) => save({ use })}
      />
      <SelectField
        label="Soil"
        hint={`${soils[bed.soil].hint}.`}
        value={bed.soil}
        options={choices(soils, (soil) => soil.label)}
        onChange={(soil) => save({ soil })}
      />
      <SelectField
        label="How deep roots can go"
        value={String(bed.soilDepthCm ?? 'open')}
        options={[
          { value: 'open', label: 'No limit, open ground' },
          ...depthOptions.map((cm) => ({
            value: String(cm),
            label: formatLength(cm, unit === 'm' ? 'cm' : unit),
          })),
        ]}
        onChange={(depth) => save({ soilDepthCm: depth === 'open' ? null : Number(depth) })}
      />
      <SwitchRow
        label="Raised bed"
        detail="The map shows it standing above the ground."
        checked={bed.raised}
        onChange={(raised) => save({ raised })}
      />
      <SwitchRow
        label="No-dig"
        detail={
          bed.use === 'perennial'
            ? 'Crops that stay have mulching among their own jobs.'
            : 'Today asks for a top-up of compost once a year.'
        }
        checked={isNoDig(bed)}
        onChange={(noDig) => save({ noDig })}
      />
      <SelectField
        label="Cover"
        value={bed.cover}
        options={[{ value: 'open', label: 'None' }, ...choices(coverNames)]}
        onChange={(cover) => save({ cover })}
      />
      <SelectField
        label="Mulch"
        value={bed.mulch}
        options={[{ value: 'none', label: 'None' }, ...choices(mulchNames)]}
        onChange={(mulch) => save({ mulch })}
      />
      <SegmentedControl
        label="How windy it is"
        showLabel
        value={bed.exposure}
        options={choices(exposures)}
        onChange={(exposure) => save({ exposure })}
      />
      <SwitchRow
        label="On a slope"
        detail="Part of a heavy shower runs off."
        checked={bed.slope}
        onChange={(slope) => save({ slope })}
      />
    </div>
  );
}

function choices<K extends string>(names: Record<K, string>): { value: K; label: string }[];
function choices<K extends string, V>(
  names: Record<K, V>,
  label: (v: V) => string,
): { value: K; label: string }[];
function choices<K extends string, V>(names: Record<K, V>, label = (v: V) => String(v)) {
  return (Object.entries(names) as [K, V][]).map(([value, v]) => ({ value, label: label(v) }));
}
