import { type Layout, repo } from '../../db';
import { plural } from '../../ui/format';
import { toastUndo } from '../shell';

const TABLES = ['beds', 'trees', 'structures', 'areas'] as const;

/** Something that was read off a picture and that nobody has looked at yet. */
export interface Unchecked {
  table: (typeof TABLES)[number];
  id: string;
}

export const unchecked = (layout: Layout): Unchecked[] =>
  TABLES.flatMap((table) =>
    layout[table].filter((row) => row.needsConfirm).map(({ id }) => ({ table, id })),
  );

/** Says that all of it is right, with one Undo. */
export async function confirmAll(all: readonly Unchecked[]): Promise<void> {
  const said = `${plural(all.length, 'thing')} marked as right`;
  const { historyId } = await repo.transaction(said, async (tx) => {
    for (const { table, id } of all) await tx.update(table, id, { needsConfirm: undefined });
  });
  toastUndo(said, historyId);
}
