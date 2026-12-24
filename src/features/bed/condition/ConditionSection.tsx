import { useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useOpenAction, useSheet, useToday } from '@/app/shell';
import { useRow } from '@/db';
import { type ConditionBadge, conditionOf } from '@/domain/condition';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { useLedger } from './data';
import { EntryForm } from './EntryForm';
import { entryDetail, entryTitle } from './words';

/** The facts that fit beside a bed's name. */
const PEEK_BADGES = 2;
/** Lines of the ledger to begin with. */
const FIRST_LINES = 6;

function useCondition(bedId: string) {
  const today = useToday();
  const bed = useRow('beds', bedId);
  const ledger = useLedger(bedId);
  if (!bed || !ledger) return undefined;
  return { today, bed, ledger, condition: conditionOf(bed, ledger.full, today) };
}

/** What was done to the soil, as labels, and the ledger they come from. */
export function ConditionSection({ target }: SheetProps) {
  const found = useCondition(target.id);
  const sheet = useSheet();
  const [openId, setOpenId] = useState<string | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  if (!found) return <Loading />;

  const { today, ledger, condition } = found;
  const lines = ledger.written.toSorted(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
  );
  const open = lines.find((line) => line.id === openId);
  if (lines.length === 0 && condition.badges.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <p>
          Nothing is written down about this bed’s soil yet. What you do to it is kept here, and the
          app warns you when the next crop or job does not go with it.
        </p>
        <Button variant="secondary" onClick={() => sheet.open(target, { action: 'condition' })}>
          Say what was done
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {/* With no more than these, the top of the sheet has them all. */}
      {condition.badges.length > PEEK_BADGES && <Badges badges={condition.badges} />}
      {lines.length > 0 && (
        <List label="What was done">
          {lines.slice(0, showsAll ? lines.length : FIRST_LINES).map((line) => (
            <ListRow
              key={line.id}
              title={entryTitle(line, today)}
              detail={entryDetail(line)}
              onSelect={() => setOpenId(line.id)}
            />
          ))}
        </List>
      )}
      {!showsAll && lines.length > FIRST_LINES && (
        <Button variant="quiet" className="-ml-4 self-start" onClick={() => setShowsAll(true)}>
          Show all {lines.length}
        </Button>
      )}
      <Dialog
        open={open !== undefined}
        onClose={() => setOpenId(null)}
        title={open ? entryTitle(open, today) : ''}
      >
        {open && <EntryForm key={open.id} entry={open} onRemoved={() => setOpenId(null)} />}
      </Dialog>
    </div>
  );
}

function Badges({ badges }: { badges: readonly ConditionBadge[] }) {
  if (badges.length === 0) return null;
  return (
    <ul aria-label="Condition" className="flex flex-wrap gap-2">
      {badges.map(({ kind, label }) => (
        <li key={kind}>
          <Tag>{label}</Tag>
        </li>
      ))}
    </ul>
  );
}

/** The most telling facts. While something is being logged they would push its choices about. */
export function ConditionPeek({ target }: SheetProps) {
  const found = useCondition(target.id);
  const isChoosing = useOpenAction() !== null;
  if (!found || isChoosing) return null;
  return <Badges badges={found.condition.badges.slice(0, PEEK_BADGES)} />;
}
