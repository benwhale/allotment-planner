/** What the first-run guide stores. */
import { db, readLayout, repo } from '@/db';
import type { ISODate, SoilType } from '@/domain/types';
import { BACKUP_KEY, nextReminder } from './model/backup';
import { bedsOf, type Template } from './model/templates';

/**
 * Puts another layout in the place of the one that the app came with. Gives the step, to undo it
 * with, or null when somebody has entered or restored something by now, also in another tab. That
 * is theirs, and stays.
 */
export async function startFrom(template: Template): Promise<number | null> {
  const { historyId } = await repo.transaction(
    `Start from ${template.title.toLowerCase()}`,
    async (tx) => {
      const { welcome } = await repo.getSetting('onboardingChecklist');
      const layout = await readLayout();
      if (welcome !== false || !layout) return;
      const { plot, areas, structures, trees, beds } = layout;
      for (const { id } of areas) await tx.remove('areas', id);
      for (const { id } of structures) await tx.remove('structures', id);
      for (const { id } of trees) await tx.remove('trees', id);
      for (const { id } of beds) await tx.remove('beds', id); // and what grows in it
      const { widthCm, heightCm } = template;
      await tx.update('plots', plot.id, {
        widthCm,
        heightCm,
        ground: 'grass',
        boundary: undefined,
      });
      for (const bed of bedsOf(template, plot.id, plot.defaults.soil)) await tx.add('beds', bed);
    },
    { scope: 'layout' }, // so that the Undo button of "Edit layout" takes it back later too
  );
  return historyId;
}

/** The soil of the whole plot. A bed that has been given another one in its own sheet keeps that. */
export async function setSoil(soil: SoilType): Promise<number | null> {
  const layout = await readLayout();
  if (!layout) return null;
  const { plot, beds } = layout;
  const { historyId } = await repo.transaction('Soil of the plot', async (tx) => {
    await tx.update('plots', plot.id, { defaults: { ...plot.defaults, soil } });
    for (const bed of beds) {
      if (bed.soil === plot.defaults.soil) await tx.update('beds', bed.id, { soil });
    }
  });
  return historyId;
}

/** Steps of the list that no record can tell of, and whether the list was put away. */
export async function check(patch: Record<string, boolean>): Promise<void> {
  // Read and written in one go, or it could bring back a welcome that has ended in between.
  await db.transaction('rw', db.settings, async () => {
    const now = await repo.getSetting('onboardingChecklist');
    await repo.setSetting('onboardingChecklist', { ...now, ...patch });
  });
}

/** Says nothing of a backup for another week. It is no step to undo, and no change to keep safe. */
export async function remindLater(today: ISODate): Promise<void> {
  const next = { taskKey: BACKUP_KEY, state: 'snoozed', until: nextReminder(today) } as const;
  await repo.transaction(
    'Later',
    async (tx) => {
      const known = await db.taskStates.where('taskKey').equals(BACKUP_KEY).first();
      const row = known && (await tx.get('taskStates', known.id));
      if (row) await tx.update('taskStates', row.id, next);
      else await tx.add('taskStates', next);
    },
    { undoable: false },
  );
}
