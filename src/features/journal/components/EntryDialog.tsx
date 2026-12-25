import { saved, useSaving } from '@/app/shell';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { type Entry, everything, type JournalRecords } from '../model/entries';
import { removeEntry, removeHarvest } from '../writes';
import { HarvestChange } from './HarvestForm';
import { NoteForm } from './NoteForm';
import { ProblemForm } from './ProblemForm';

/** The kinds of entry that are changed here. The others have a page of their own. */
export type OwnEntry = Entry & { kind: 'harvest' | 'problem' | 'note' };

export const isOwn = (entry: Entry): entry is OwnEntry =>
  entry.kind === 'harvest' || entry.kind === 'problem' || entry.kind === 'note';

/** Changes an entry, or deletes it. */
export function EntryDialog({
  entry,
  journal,
  today,
  onClose,
}: {
  entry: OwnEntry;
  journal: JournalRecords;
  today: string;
  onClose: () => void;
}) {
  const [isSaving, saveOnce, letAgain] = useSaving();
  const note = journal.notes.find(({ id }) => id === entry.id);
  const problem = journal.problemLogs.find(({ id }) => id === entry.id);
  const harvest = journal.harvests.find(({ id }) => id === entry.id);
  const { plantingOf, treeOf } = everything(journal);
  const source = plantingOf.get(harvest?.plantingId ?? '') ?? treeOf.get(harvest?.treeId ?? '');
  const crop = journal.library.crop(source?.cropId ?? '');
  const form = { journal, today, onDone: onClose };

  const remove = async () => {
    const what = { harvest: 'Harvest', problem: 'Problem', note: 'Note' }[entry.kind];
    const said = `${what} deleted`;
    if (note) await saved(said, removeEntry(said, 'notes', note));
    else if (problem) await saved(said, removeEntry(said, 'problemLogs', problem));
    else if (harvest) await saved(said, removeHarvest(said, harvest, crop));
    letAgain();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={entry.title}
      actions={
        <Button variant="quiet" disabled={isSaving} onClick={() => saveOnce(remove)}>
          Delete
        </Button>
      }
    >
      {note && <NoteForm {...form} before={note} />}
      {problem && <ProblemForm {...form} before={problem} />}
      {harvest && <HarvestChange harvest={harvest} crop={crop} today={today} onDone={onClose} />}
    </Dialog>
  );
}
