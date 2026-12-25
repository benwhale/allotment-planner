import type { SheetProps } from '@/app/extensions';
import { areaShade, structureShade } from '@/data/tables/shade';
import { type RecordPatch, repo, useRow, useSetting } from '@/db';
import { Loading } from '@/ui/EmptyState';
import { LengthField } from '@/ui/LengthField';
import { SavedText } from '@/ui/SavedText';
import { changeStructure } from './writes';

/** What it is called, and how tall it is if it stands high enough to cast a shadow. */
export function StructureSettings({ target: { id } }: SheetProps) {
  const structure = useRow('structures', id);
  if (!structure) return <Loading />;
  const usual = structureShade[structure.kind];
  return (
    <div className="flex flex-col gap-5">
      <SavedText
        label="Name"
        value={structure.name}
        isNeeded
        onSave={(name) => void changeStructure(id, { name }, 'Name')}
      />
      {usual.opacity > 0 && (
        <Height
          cm={structure.heightCm ?? usual.heightCm}
          onSave={(heightCm) => void changeStructure(id, { heightCm }, 'Height')}
        />
      )}
    </div>
  );
}

export function FenceSettings({ target: { id } }: SheetProps) {
  const fence = useRow('areas', id);
  if (!fence) return <Loading />;
  const save = (patch: RecordPatch<'areas'>) => void repo.update('areas', id, patch, 'Fence');
  return (
    <div className="flex flex-col gap-5">
      <SavedText
        label="Name"
        value={fence.name ?? 'Fence'}
        isNeeded
        onSave={(name) => save({ name })}
      />
      <Height
        cm={fence.heightCm ?? areaShade.fence?.heightCm ?? 0}
        onSave={(heightCm) => save({ heightCm })}
      />
    </div>
  );
}

function Height({ cm, onSave }: { cm: number; onSave: (cm: number) => void }) {
  const unit = useSetting('lengthUnit') ?? 'm';
  return (
    <div className="flex flex-col gap-1">
      <LengthField label="Height" cm={cm} unit={unit} onSave={onSave} />
      <p className="text-small text-ink-muted">
        How much shade it gives, and how much shelter from the rain, goes by this.
      </p>
    </div>
  );
}
