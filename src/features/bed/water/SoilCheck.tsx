import { toastUndo, useNow, useToday } from '@/app/shell';
import { repo, useRowsWhere } from '@/db';
import type { SoilCheck } from '@/domain/types';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { justFound } from './checks';

type Feel = SoilCheck['state'];

/** What a finger in the soil says. It sets the estimate right from today on. */
export function SoilCheckChoice({ bedId }: { bedId: string }) {
  const today = useToday();
  const now = useNow();
  const checks = useRowsWhere('soilChecks', 'bedId', bedId);
  const waterings = useRowsWhere('wateringEvents', 'bedId', bedId);
  if (!checks || !waterings) return null;
  const current = justFound(now, checks, waterings);

  const save = async (state: Feel) => {
    const { historyId } = current
      ? await repo.update('soilChecks', current.id, { state }, 'Soil check')
      : await repo.add('soilChecks', { bedId, date: today, state }, 'Soil check');
    toastUndo(`Noted: the soil is ${state}`, historyId);
  };
  return (
    <div className="flex flex-col gap-1">
      <SegmentedControl<Feel | ''>
        label="How does the soil feel?"
        showLabel
        value={current?.state ?? ''}
        options={[
          { value: 'wet', label: 'Wet' },
          { value: 'moist', label: 'Moist' },
          { value: 'dry', label: 'Dry' },
        ]}
        onChange={(state) => state && void save(state)}
      />
      <p className="text-small text-ink-muted">
        Push a finger in between the plants, as deep as it goes. What you find counts for more than
        the estimate.
      </p>
    </div>
  );
}
