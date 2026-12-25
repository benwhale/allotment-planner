/** What the list and the reminder are worked out from. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { db, plotDefaults, shared, usePlot, useRows, useSetting } from '@/db';
import { DEFAULT_TIME_ZONE } from '@/domain/dates';
import { useIsInstalled } from './install';
import { BACKUP_KEY, isBackupDue } from './model/backup';
import { type Step, stepsFor } from './model/steps';

/** What there is to set up, or undefined while it is being read. */
export function useSteps(): Step[] | undefined {
  const today = useToday();
  const plot = usePlot();
  const beds = useRows('beds');
  const areas = useRows('areas');
  const trees = useRows('trees');
  const structures = useRows('structures');
  const plantings = useRows('plantings');
  const wanted = useRows('growItems');
  const checklist = useSetting('onboardingChecklist');
  const lastBackupAt = useSetting('lastBackupAt');
  const isInstalled = useIsInstalled();
  return useMemo(() => {
    if (!plot || !beds || !areas || !trees || !structures || !plantings || !wanted) return;
    if (!checklist || lastBackupAt === undefined) return;
    return stepsFor({
      plot,
      things: [...beds, ...areas, ...trees, ...structures],
      beds,
      plantings,
      wanted: wanted.length,
      firstSoil: plotDefaults.soil,
      checklist,
      lastBackupAt,
      isInstalled,
      today,
    });
  }, [
    plot,
    beds,
    areas,
    trees,
    structures,
    plantings,
    wanted,
    checklist,
    lastBackupAt,
    isInstalled,
    today,
  ]);
}

/** When anything was entered or changed last. Every step that can be undone leaves its time. */
const useLastChange = shared(['editHistory'], async () => {
  const last = await db.editHistory.orderBy('id').last();
  return last?.at ?? 0;
});

/** Whether it is time for a backup, and when the last one was made. */
export function useBackupDue(): { last: number | null } | null {
  const today = useToday();
  const plot = usePlot();
  const last = useSetting('lastBackupAt');
  const changeAt = useLastChange();
  const states = useRows('taskStates');
  if (!plot || !states || last === undefined || changeAt === undefined) return null;
  const until = states.find(({ taskKey }) => taskKey === BACKUP_KEY)?.until;
  const isDue = isBackupDue(
    { since: plot.createdAt, backupAt: last, changeAt },
    { today, zone: plot.location?.timezone ?? DEFAULT_TIME_ZONE, until },
  );
  return isDue ? { last } : null;
}
