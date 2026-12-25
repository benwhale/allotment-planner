import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { useJournal } from '../data';
import { entriesOf, isAt, type Place } from '../model/entries';
import { EntryList } from './EntryList';

const FEW = 4;

/** "Problems and notes" in the sheet of a bed or a tree, with the way to its whole story. */
export function HistorySection({ target }: SheetProps) {
  const navigate = useNavigate();
  const today = useToday();
  const journal = useJournal();
  const isTree = target.kind === 'tree';
  const here = useMemo(() => {
    const place: Place = isTree ? { treeId: target.id } : { bedId: target.id };
    return journal && entriesOf(journal).filter((entry) => isAt(entry, place));
  }, [journal, isTree, target.id]);
  if (!journal || !here) return <Loading />;
  const written = here.filter(({ kind }) => kind === 'problem' || kind === 'note');
  return (
    <div className="flex flex-col items-start gap-3">
      {written.length > 0 ? (
        <div className="self-stretch">
          <EntryList
            entries={written.slice(0, FEW)}
            journal={journal}
            today={today}
            label="Problems and notes"
          />
        </div>
      ) : (
        <p>Nothing noted yet. Tap Log to add a problem, a note or a photo.</p>
      )}
      {here.length > 0 && (
        <Button
          variant="secondary"
          onClick={() =>
            navigate(`/journal?${isTree ? 'tree' : 'bed'}=${encodeURIComponent(target.id)}`)
          }
        >
          See everything that happened here
        </Button>
      )}
    </div>
  );
}
