import { Bug, NotebookPen, ShoppingBasket } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useNavigate } from 'react-router';
import { formatAbout, formatDay } from '@/domain/reasons';
import { Photos } from '@/services/photos/Photos';
import { List, ListRow } from '@/ui/Card';
import { ConditionIcon, PlantIcon } from '@/ui/icons';
import type { Entry, EntryKind, JournalRecords } from '../model/entries';
import { EntryDialog, isOwn, type OwnEntry } from './EntryDialog';

const icons: Record<EntryKind, typeof Bug> = {
  growing: PlantIcon,
  harvest: ShoppingBasket,
  note: NotebookPen,
  problem: Bug,
  soil: ConditionIcon,
};

/** What happened, a row for each. A tap on one is the way to change it. */
export function EntryList({
  entries,
  journal,
  today,
  label,
}: {
  entries: readonly Entry[];
  journal: JournalRecords;
  today: string;
  label: string;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<OwnEntry | null>(null);
  const onSelect = (entry: Entry) => {
    if (isOwn(entry)) setOpen(entry);
    else if (entry.kind === 'growing') navigate(`/planting/${encodeURIComponent(entry.id)}`);
    else if (entry.bedId) navigate(`/plot/bed/${encodeURIComponent(entry.bedId)}`);
  };
  return (
    <>
      <List label={label}>
        {entries.map((entry) => (
          <Fragment key={entry.key}>
            <ListRow
              icon={icons[entry.kind]}
              title={entry.title}
              detail={[
                `${entry.isRough ? `About ${formatAbout(entry.date)}` : formatDay(entry.date)}.`,
                entry.detail,
              ]
                .filter(Boolean)
                .join(' ')}
              onSelect={() => onSelect(entry)}
            />
            {entry.photoIds.length > 0 && (
              <li className="border-t-0! pl-9">
                <Photos ids={entry.photoIds} about={entry.title} />
              </li>
            )}
          </Fragment>
        ))}
      </List>
      {open && (
        <EntryDialog
          key={open.key}
          entry={open}
          journal={journal}
          today={today}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
