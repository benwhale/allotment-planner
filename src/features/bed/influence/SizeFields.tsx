import { hedgeDefaults, rootstocks, treeDefaults } from '@/data/tables/trees';
import { type RecordPatch, repo, useCatalogue, useSetting } from '@/db';
import type { Area, Tree } from '@/domain/types';
import { Button } from '@/ui/Button';
import { SelectField, SwitchRow } from '@/ui/Fields';
import { formatLength } from '@/ui/format';
import { LengthField } from '../fields/LengthField';
import { NameField } from '../fields/NameField';

/** What a tree is and how big. Each answer is saved at once, and the beds around it follow. */
export function TreeFields({ tree }: { tree: Tree }) {
  const catalogue = useCatalogue();
  const unit = useSetting('lengthUnit') ?? 'm';
  const save = (patch: RecordPatch<'trees'>) => repo.update('trees', tree.id, patch, 'Tree');
  const kinds = catalogue?.crops.filter((crop) => crop.glyph === 'tree') ?? [];
  const usualCm = treeDefaults(tree).canopyRadiusCm;
  const isApple = tree.cropId === 'apple';
  return (
    <>
      <NameField key={tree.name} name={tree.name} onSave={(name) => void save({ name })} />
      <SelectField
        label="Kind"
        value={tree.cropId ?? ''}
        options={[
          ...kinds.map(({ id, name }) => ({ value: id, label: name })),
          { value: '', label: 'Another tree' },
        ]}
        onChange={(cropId) => void save({ cropId: cropId || undefined })}
      />
      {isApple && (
        <SelectField
          label="Rootstock"
          hint="On the nursery’s label. It settles how big an apple tree grows."
          value={tree.rootstock ?? ''}
          options={[
            { value: '', label: 'Not known' },
            ...withOwn(Object.keys(rootstocks), tree.rootstock).map((name) => ({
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
        onSave={(cm) => void save({ canopyRadiusCm: Math.round(cm / 2) })}
      />
      {isApple && tree.rootstock && usualCm !== tree.canopyRadiusCm && (
        <Button variant="secondary" onClick={() => void save({ canopyRadiusCm: usualCm })}>
          Use {formatLength(usualCm * 2, unit)}, the usual width on {tree.rootstock}
        </Button>
      )}
      <LengthField
        label="Height"
        cm={tree.heightCm}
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
  const save = (patch: RecordPatch<'areas'>) => repo.update('areas', hedge.id, patch, 'Hedge');
  return (
    <>
      <NameField
        key={hedge.name}
        name={hedge.name ?? 'Hedge'}
        onSave={(name) => void save({ name })}
      />
      <LengthField
        label="Height"
        cm={hedge.heightCm ?? hedgeDefaults(hedge).heightCm}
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
