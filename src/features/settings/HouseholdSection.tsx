import { repo, usePlot } from '@/db';
import { USUAL_HOUSEHOLD } from '@/domain/grow-list/numbers';
import { SavedStepper } from '@/ui/Fields';

export function HouseholdSection() {
  const plot = usePlot();
  if (!plot) return null;
  return (
    <div className="flex flex-col gap-2">
      <SavedStepper
        label="People you grow for"
        value={plot.household ?? USUAL_HOUSEHOLD}
        min={1}
        max={12}
        onSave={(household) =>
          void repo.update('plots', plot.id, { household }, 'Household', { undoable: false })
        }
      />
      <p className="text-small">
        Sets how many plants your grow list and draft suggest. Numbers you’ve set yourself won’t
        change.
      </p>
    </div>
  );
}
