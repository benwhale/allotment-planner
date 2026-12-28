import { Bug, type LucideIcon, NotebookPen, ShoppingBasket } from 'lucide-react';
import { useRef, useState } from 'react';
import type { MapTarget, SheetAction, SheetProps } from '@/app/extensions';
import { useExtensions, useSheet, useToday } from '@/app/shell';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { useJournal } from '../data';
import type { Place } from '../model/entries';
import { HarvestForm } from './HarvestForm';
import { NoteForm } from './NoteForm';
import { ProblemForm } from './ProblemForm';

/** What the journal writes down itself. The rest are actions of a bed or a tree. */
export const LOGS = {
  harvest: {
    order: 20,
    label: 'Picked',
    title: 'Log a harvest',
    icon: ShoppingBasket,
    Form: HarvestForm,
  },
  problem: { order: 50, label: 'Problem', title: 'Log a problem', icon: Bug, Form: ProblemForm },
  note: { order: 60, label: 'Note', title: 'Write a note', icon: NotebookPen, Form: NoteForm },
} as const;
export type LogKind = keyof typeof LOGS;
export const isLogKind = (id: string): id is LogKind => Object.hasOwn(LOGS, id);

type LogOf = NonNullable<SheetAction['log']>;
export type LoggedAction = SheetAction & { log: LogOf };

/** The actions that write down something that was done, for a bed, a tree, or either. */
export function useLoggedActions(): LoggedAction[] {
  return useExtensions('sheetActions').filter((one): one is LoggedAction => Boolean(one.log));
}

export const isFor = ({ appliesTo }: SheetAction, kind: 'bed' | 'tree') =>
  [appliesTo].flat().includes(kind);

/**
 * Writes down what an action can say at once, such as a good soak, and opens the choices of one that
 * has to ask. `onDone` follows only when there is nothing more to ask.
 */
export function useLogAction() {
  const today = useToday();
  const { open } = useSheet();
  /** A second tap while the first is still saving must not leave the page twice. */
  const isBusy = useRef(false);
  return async (action: LoggedAction, target: MapTarget, onDone: () => void) => {
    if (isBusy.current) return;
    isBusy.current = true;
    const choose = () => open(target, { action: action.id, params: action.log.params });
    if (!action.run) return choose();
    let isAsked = false;
    try {
      await action.run({
        target,
        today,
        choose: () => {
          isAsked = true;
          choose();
        },
      });
    } catch (error) {
      isBusy.current = false; // so that it can be tried again
      throw error;
    }
    if (!isAsked) onDone();
  };
}

/** Everything there is to write down, in one order wherever it is asked. */
export function LogButtons({
  actions,
  onPick,
}: {
  actions: readonly LoggedAction[];
  /** The id of an action, or a kind of the journal's own. */
  onPick: (id: string) => void;
}) {
  const own = Object.entries(LOGS).map(([id, one]) => ({ id, ...one }));
  const others = actions.map(({ id, icon, log }) => ({ id, icon, ...log }));
  const all: { id: string; order: number; label: string; icon: LucideIcon }[] = [...own, ...others];
  return (
    <div className="grid grid-cols-2 gap-3">
      {all
        .sort((a, b) => a.order - b.order)
        .map(({ id, label, icon }) => (
          <Button key={id} variant="secondary" tall icon={icon} onClick={() => onPick(id)}>
            {label}
          </Button>
        ))}
    </div>
  );
}

/** "Log" in the sheet of a bed or a tree: what is there to write down? */
export function LogAction({ target, onDone }: SheetProps & { onDone: () => void }) {
  const today = useToday();
  const journal = useJournal();
  const log = useLogAction();
  const isTree = target.kind === 'tree';
  const actions = useLoggedActions().filter((one) => isFor(one, isTree ? 'tree' : 'bed'));
  const [kind, setKind] = useState<LogKind | null>(null);
  if (!journal) return <Loading />;
  if (!kind) {
    const pick = (id: string) => {
      if (isLogKind(id)) setKind(id);
      const action = actions.find((one) => one.id === id);
      if (action) void log(action, target, onDone);
    };
    return <LogButtons actions={actions} onPick={pick} />;
  }
  const { Form, title } = LOGS[kind];
  const place: Place = isTree ? { treeId: target.id } : { bedId: target.id };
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
