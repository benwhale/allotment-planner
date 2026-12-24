import { FileInput, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Screen, toastUndo, useToday } from '@/app/shell';
import { useCatalogue, usePlot, useRows, useSetting, useUndoState } from '@/db';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { Section } from '@/ui/Section';
import { TickBox } from '@/ui/TickBox';
import { showToast } from '@/ui/Toast';
import { type FileProblem, type RecordsFile, readRecords } from './model/file';
import { type Item, planRecords } from './model/plan';
import { itemDetail, itemTitle } from './model/words';
import { addRecords, SCOPE, type TakenBack, takeBackRecords } from './writes';

const problems: Record<FileProblem, string> = {
  'not-records': 'That file has no records for this app.',
  backup: 'That is a backup. Restore it under Backup in Settings.',
  newer: 'That file is for a newer version of the app. Update the app, then try again.',
  damaged: 'That file is damaged, so none of it can be added.',
};

const takenBack: Record<TakenBack, { title: string; detail?: string }> = {
  done: { title: 'Taken back' },
  'in-use': {
    title: 'That can’t be taken back now',
    detail: 'You have logged something about these crops since. Remove single ones in their bed.',
  },
  changed: {
    title: 'That can’t be taken back now',
    detail: 'Some of it has changed since. Remove single records in their bed.',
  },
};

export function RecordsScreen() {
  const [file, setFile] = useState<RecordsFile>();
  /** Counts the files, so that each is looked through from the start. */
  const [reading, setReading] = useState(0);
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const { canUndo } = useUndoState(SCOPE);

  const read = async (chosen: File) => {
    setError(undefined);
    setFile(undefined);
    try {
      const found = readRecords(await chosen.text());
      if (typeof found === 'string') setError(problems[found]);
      else {
        setFile(found);
        setReading((n) => n + 1);
      }
    } catch {
      setError('That file could not be read.');
    }
  };

  const takeBack = async () => {
    setAsking(false);
    try {
      showToast(takenBack[await takeBackRecords()]);
    } catch {
      showToast({ title: 'That could not be saved', detail: 'Nothing was changed. Try again.' });
    }
  };

  return (
    <Screen title="Add records" back="/settings">
      <p>
        Adds what is in a file to your plot. You see all of it first, and what you have entered
        yourself stays as it is.
      </p>
      <Button
        icon={FileInput}
        variant={file ? 'secondary' : 'primary'}
        onClick={() => picker.current?.click()}
      >
        {file ? 'Choose another file' : 'Choose a file'}
      </Button>
      <input
        ref={picker}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label="File of records"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          if (chosen) void read(chosen);
          e.target.value = ''; // so that the same file can be chosen again
        }}
      />
      {error && (
        <p role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      )}
      {canUndo && (
        <Button icon={Undo2} variant="secondary" onClick={() => setAsking(true)}>
          Take back what was added last
        </Button>
      )}
      {file && <Review key={reading} file={file} />}
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void takeBack()}
        title="Take it all back?"
        confirmLabel="Take it back"
      >
        <p>
          Everything that the last file added goes, and what it took off the map comes back. What
          you have done elsewhere in the app stays.
        </p>
      </ConfirmDialog>
    </Screen>
  );
}

/** Follows the plot, so that what has just been added is no longer offered. */
function useItems(file: RecordsFile): Item[] | undefined {
  const plot = usePlot();
  const beds = useRows('beds');
  const plantings = useRows('plantings');
  const amendments = useRows('amendments');
  const areas = useRows('areas');
  const structures = useRows('structures');
  const crops = useCatalogue()?.crop;
  return useMemo(
    () =>
      plot && beds && plantings && amendments && areas && structures && crops
        ? planRecords(file, {
            plot,
            beds,
            plantings,
            amendments,
            areas,
            structures,
            crops,
          })
        : undefined,
    [file, plot, beds, plantings, amendments, areas, structures, crops],
  );
}

function Review({ file }: { file: RecordsFile }) {
  const today = useToday();
  const unit = useSetting('lengthUnit');
  const crops = useCatalogue()?.crop;
  const items = useItems(file);
  /** Those that the user ticked or unticked. All are ticked at first, except the doubtful ones. */
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  if (!items || !crops) return <Loading />;

  const open = items.filter((item) => item.state === 'change');
  const stuck = items.filter((item) => item.state === 'stuck');
  const known = items.filter((item) => item.state === 'known');
  const isTicked = (item: (typeof open)[number]) =>
    turned.has(item.key) === Boolean(item.isDoubtful);
  const chosen = open.filter(isTicked);
  const groups = [...new Set(open.map((item) => item.bed))].sort((a, b) =>
    (a ?? '').localeCompare(b ?? '', 'en-GB', { numeric: true }),
  );

  const turn = (key: string) => {
    const next = new Set(turned);
    if (!next.delete(key)) next.add(key);
    setTurned(next);
  };
  const add = async () => {
    setBusy(true);
    try {
      const keys = new Set(chosen.map((item) => item.key));
      const { historyId, count } = await addRecords(file, keys, crops);
      if (count > 0) toastUndo(`Added ${plural(count, 'record')}`, historyId);
    } catch {
      showToast({ title: 'That could not be saved', detail: 'Nothing was changed. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div>
        <h2 className="text-heading">{file.title}</h2>
        <p>
          {open.length > 0
            ? 'Untick anything that is wrong. You can change the rest later in its bed.'
            : 'There is nothing left to add from this file.'}
        </p>
      </div>
      {stuck.length > 0 && (
        <Card title="Can’t be added">
          <List label="Can’t be added">
            {stuck.map((item) => (
              <ListRow
                key={item.key}
                title={itemTitle(item)}
                detail={
                  item.why === 'no-bed'
                    ? `Your plot has no bed called ${item.bed}. If you gave it another name, change it back for now and choose the file again.`
                    : 'The crop library does not have this crop, or this way of growing it.'
                }
              />
            ))}
          </List>
        </Card>
      )}
      {groups.map((bed) => (
        <Card key={bed ?? ''} title={bed ?? 'The layout'}>
          <List label={bed ?? 'The layout'}>
            {open
              .filter((item) => item.bed === bed)
              .map((item) => (
                <ListRow
                  key={item.key}
                  lead={
                    <TickBox
                      label={`Add ${itemTitle(item)}`}
                      checked={isTicked(item)}
                      onChange={() => turn(item.key)}
                    />
                  }
                  title={itemTitle(item)}
                  detail={itemDetail(item, today, unit)}
                />
              ))}
          </List>
        </Card>
      ))}
      {open.length > 0 && (
        <Button block disabled={busy || chosen.length === 0} onClick={() => void add()}>
          {chosen.length === 0 ? 'Nothing is ticked' : `Add ${plural(chosen.length, 'record')}`}
        </Button>
      )}
      {known.length > 0 && (
        <Section title={`There already (${known.length})`}>
          <List label="There already">
            {known.map((item) => (
              <ListRow
                key={item.key}
                title={`${item.bed ? `${item.bed}: ` : ''}${itemTitle(item)}`}
                detail={
                  item.table === 'gone' ? 'Not on the map any more.' : itemDetail(item, today, unit)
                }
              />
            ))}
          </List>
        </Section>
      )}
    </>
  );
}
