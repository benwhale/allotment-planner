import { FileInput, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { reportUndo, Screen, saved, useToday } from '@/app/shell';
import { repo, useCatalogue, usePlot, useRows, useSetting, useUndoState } from '@/db';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { TickBox } from '@/ui/TickBox';
import { showToast } from '@/ui/Toast';
import { type FileProblem, type RecordsFile, readRecords } from './model/file';
import { type Item, planRecords } from './model/plan';
import { itemDetail, itemTitle } from './model/words';
import { addRecords, SCOPE } from './writes';

const problems: Record<FileProblem, string> = {
  'not-records': 'That file has no records for this app.',
  backup: 'That is a backup. Restore it under Backup in Settings.',
  newer: 'That file is for a newer version of the app. Update the app, then try again.',
  damaged: 'That file is damaged, so none of it can be added.',
};

export function RecordsScreen() {
  const [file, setFile] = useState<RecordsFile>();
  const [error, setError] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);
  const { canUndo } = useUndoState(SCOPE);

  const read = async (chosen: File) => {
    setError(undefined);
    setFile(undefined);
    try {
      const found = readRecords(await chosen.text());
      if (typeof found === 'string') setError(problems[found]);
      else setFile(found);
    } catch {
      setError('That file could not be read.');
    }
  };

  const takeBack = async () => {
    const result = await repo.undo({ scope: SCOPE });
    if (result.ok) showToast({ title: 'Taken back' });
    else reportUndo(result);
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
        <Button icon={Undo2} variant="secondary" onClick={() => void takeBack()}>
          Take back what was added last
        </Button>
      )}
      {file && <Review file={file} />}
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
            plotId: plot.id,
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
  const items = useItems(file);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  if (!items) return <Loading />;

  const open = items.filter((item) => item.state === 'change');
  const stuck = items.filter((item) => item.state === 'stuck');
  const known = items.length - open.length - stuck.length;
  const chosen = open.filter((item) => !left.has(item.key));
  const groups = [...new Set(open.map((item) => item.bed))].sort((a, b) =>
    (a ?? '').localeCompare(b ?? '', 'en-GB', { numeric: true }),
  );

  const choose = (key: string, isIn: boolean) => {
    const next = new Set(left);
    if (isIn) next.delete(key);
    else next.add(key);
    setLeft(next);
  };
  const add = async () => {
    setBusy(true);
    const changes = chosen.map((item) => item.change);
    await saved(`Added ${plural(changes.length, 'record')}`, addRecords(changes, file.title));
    setBusy(false);
  };

  return (
    <>
      <div>
        <h2 className="text-heading">{file.title}</h2>
        <p>
          {open.length > 0
            ? 'Untick anything that is wrong. You can change the rest later in its bed.'
            : 'There is nothing left to add from this file.'}
          {known > 0 && open.length > 0 && ` ${plural(known, 'record')} of it are there already.`}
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
                    ? `Your plot has no bed called ${item.bed}.`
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
                      checked={!left.has(item.key)}
                      onChange={(isIn) => choose(item.key, isIn)}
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
    </>
  );
}
