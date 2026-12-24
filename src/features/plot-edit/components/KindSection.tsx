import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { useCatalogue } from '@/db';
import type { Area, Surface, Tree } from '@/domain/types';
import { SelectField, SwitchRow } from '@/ui/Fields';
import { changeSort, changeTree } from '../adding';
import { change } from '../edits';
import { type Sort, sortsFor } from '../model/kinds';
import { sortOf, type Thing } from '../thing';
import { useThing } from '../use-thing';

/** What a thing is, for whatever was drawn as something else or added in a hurry. */
export function KindSection({ target }: SheetProps) {
  const thing = useThing(target)?.thing;
  if (!thing) return null;
  return (
    <div className="flex flex-col gap-3">
      {target.kind === 'tree' ? <TreeKind thing={thing} /> : <SortField thing={thing} />}
      <SurfaceField thing={thing} />
      <EvergreenField thing={thing} />
    </div>
  );
}

function SortField({ thing }: { thing: Thing }) {
  const today = useToday();
  const sort = sortOf(thing);
  if (!sort) return null;
  const options = (Object.entries(sortsFor(today)) as [Sort, { word: string }][])
    .map(([value, { word }]) => ({ value, label: value === 'area:other' ? 'Other ground' : word }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return (
    <SelectField
      label="Kind"
      value={sort}
      options={options}
      onChange={(to) => void changeSort(thing, to, today)}
    />
  );
}

const UNKNOWN = '';

function TreeKind({ thing }: { thing: Thing }) {
  const catalogue = useCatalogue();
  const { cropId = UNKNOWN } = thing.record as Tree;
  const trees = catalogue?.crops.filter((crop) => crop.glyph === 'tree') ?? [];
  const wordOf = (id: string) => {
    const crop = trees.find((c) => c.id === id);
    return crop ? `${crop.name} tree` : 'Tree';
  };
  if (!catalogue) return null;
  return (
    <SelectField
      label="Kind"
      value={trees.some((c) => c.id === cropId) ? cropId : UNKNOWN}
      options={[
        ...trees.map((crop) => ({ value: crop.id, label: crop.name })),
        { value: UNKNOWN, label: 'Another tree' },
      ]}
      onChange={(id) =>
        void changeTree(thing, id || undefined, { before: wordOf(cropId), now: wordOf(id) })
      }
    />
  );
}

const surfaces: Record<Surface, string> = {
  woodchip: 'Bark or woodchip',
  grass: 'Grass',
  gravel: 'Gravel',
  paving: 'Slabs or bricks',
  soil: 'Bare soil',
};

function SurfaceField({ thing }: { thing: Thing }) {
  if (thing.target.kind !== 'area') return null;
  const { kind, surface } = thing.record as Area;
  if (kind !== 'path' && kind !== 'other') return null;
  return (
    <SelectField
      label="Made of"
      value={surface ?? (kind === 'path' ? 'woodchip' : 'grass')}
      options={(Object.entries(surfaces) as [Surface, string][]).map(([value, label]) => ({
        value,
        label,
      }))}
      onChange={(next) =>
        void change(thing, { surface: next }, `Change what ${thing.name} is made of`)
      }
    />
  );
}

function EvergreenField({ thing }: { thing: Thing }) {
  const { record, name } = thing;
  const canBe = thing.target.kind === 'tree' || sortOf(thing) === 'area:hedge';
  if (!canBe) return null;
  const isEvergreen = (record as Tree | Area).evergreen ?? false;
  return (
    <SwitchRow
      label="Evergreen"
      detail="Keeps its leaves in winter, and gives shade all year."
      checked={isEvergreen}
      onChange={(evergreen) =>
        void change(thing, { evergreen }, `Change whether ${name} is evergreen`)
      }
    />
  );
}
