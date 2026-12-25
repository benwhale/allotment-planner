import { Bug, NotebookPen, ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { useJournal } from '../data';
import type { Place } from '../model/entries';
import { HarvestForm } from './HarvestForm';
import { NoteForm } from './NoteForm';
import { ProblemForm } from './ProblemForm';

export const LOGS = {
  harvest: { label: 'Harvest', title: 'Log a harvest', icon: ShoppingBasket, Form: HarvestForm },
  problem: { label: 'Problem', title: 'Log a problem', icon: Bug, Form: ProblemForm },
  note: { label: 'Note', title: 'Write a note', icon: NotebookPen, Form: NoteForm },
} as const;
export type LogKind = keyof typeof LOGS;
export const LOG_KINDS = Object.keys(LOGS) as LogKind[];

/** "Log" in the sheet of a bed or a tree: what is there to write down? */
export function LogAction({ target, onDone }: SheetProps & { onDone: () => void }) {
  const today = useToday();
  const journal = useJournal();
  const [kind, setKind] = useState<LogKind | null>(null);
  if (!journal) return <Loading />;
  if (!kind) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {LOG_KINDS.map((one) => (
          <Button
            key={one}
            variant="secondary"
            tall
            icon={LOGS[one].icon}
            onClick={() => setKind(one)}
          >
            {LOGS[one].label}
          </Button>
        ))}
      </div>
    );
  }
  const { Form, title } = LOGS[kind];
  const place: Place = target.kind === 'tree' ? { treeId: target.id } : { bedId: target.id };
  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-heading">{title}</h2>
      <Form journal={journal} today={today} place={place} onDone={onDone} />
      <Button variant="secondary" onClick={() => setKind(null)}>
        Back
      </Button>
    </div>
  );
}
