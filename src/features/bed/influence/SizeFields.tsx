import { hedgeDefaults, rootstocksOf, treeDefaults } from '@/data/tables/trees';
import { type RecordPatch, repo, useCatalogue, useSetting } from '@/db';
import type { Area, Tree } from '@/domain/types';
import { Button } from '@/ui/Button';
import { SelectField, SwitchRow } from '@/ui/Fields';
import { formatLength } from '@/ui/format';
import { LengthField } from '@/ui/LengthField';
import { SavedText } from '@/ui/SavedText';

/** What a tree is and how big. Each answer is saved at once, and the beds around it follow. */
export function TreeFields({ tree }: { tree: Tree }) {
  const catalogue = useCatalogue();
  const unit = useSetting('lengthUnit') ?? 'm';
  const save = (patch: RecordPatch<'trees'>) => repo.update('trees', tree.id, patch, 'Tree');
  const kinds = catalogue?.crops.filter((crop) => crop.glyph === 'tree') ?? [];
  const usualCm = treeDefaults(tree).canopyRadiusCm;
  const rootstocks = rootstocksOf(tree.cropId);
  return (
    <>
      <SavedText label="Name" value={tree.name} isNeeded onSave={(name) => void save({ name })} />
      <SelectField
        label="Kind"
        value={tree.cropId ?? ''}
        options={[
          ...kinds.map(({ id, name }) => ({ value: id, label: name })),
          { value: '', label: 'Another tree' },
        ]}
        // The rootstock and the leaves in winter were those of the old kind, and are not asked again.
        onChange={(cropId) =>
          void save({ cropId: cropId || undefined, rootstock: undefined, evergreen: false })
        }
      />
      {rootstocks.length > 0 && (
        <SelectField
          label="Rootstock"
          hint="On the nursery’s label. It settles how big the tree grows."
          value={tree.rootstock ?? ''}
          options={[
            { value: '', label: 'Not known' },
            ...withOwn(rootstocks, tree.rootstock).map((name) => ({
              value: name,
              label: name,
            })),
          ]}
          onChange={(rootstock) => void save({ rootstock: rootstock || undefined })}
        />
      )}
      <LengthField
        label="Width of the leaves"
        cm={tree.canopyRadiusCm * 2}
        unit={unit}
        onSave={(cm) => void save({ canopyRadiusCm: Math.round(cm / 2) })}
      />
      {rootstocks.includes(tree.rootstock ?? '') && usualCm !== tree.canopyRadiusCm && (
        <Button variant="secondary" onClick={() => void save({ canopyRadiusCm: usualCm })}>
          Use {formatLength(usualCm * 2, unit)}, the usual width on {tree.rootstock}
        </Button>
      )}
      <LengthField
        label="Height"
        cm={tree.heightCm}
        unit={unit}
        onSave={(heightCm) => void save({ heightCm })}
      />
      {/* The fruit trees in the library all drop theirs. */}
      {!tree.cropId && (
        <SwitchRow
          label="Keeps its leaves in winter"
          checked={tree.evergreen}
          onChange={(evergreen) => void save({ evergreen })}
        />
      )}
    </>
  );
}

export function HedgeFields({ hedge }: { hedge: Area }) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const save = (patch: RecordPatch<'areas'>) => repo.update('areas', hedge.id, patch, 'Hedge');
  return (
    <>
      <SavedText
        label="Name"
        value={hedge.name ?? 'Hedge'}
        isNeeded
        onSave={(name) => void save({ name })}
      />
      <LengthField
        label="Height"
        cm={hedge.heightCm ?? hedgeDefaults(hedge).heightCm}
        unit={unit}
        onSave={(heightCm) => void save({ heightCm })}
      />
      <SwitchRow
        label="Keeps its leaves in winter"
        checked={hedge.evergreen ?? false}
        onChange={(evergreen) => void save({ evergreen })}
      />
    </>
  );
}

/** The usual ones, and what the user wrote if it is another. */
const withOwn = (usual: string[], own: string | undefined): string[] =>
  own && !usual.includes(own) ? [...usual, own] : usual;
