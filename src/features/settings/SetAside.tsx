import { useState } from 'react';
import { repo, useSyncClashes } from '@/db';
import type { RecordTable, SyncClash } from '@/db/schema';
import { Button } from '@/ui/Button';
import { formatAgo, plural } from '@/ui/format';
import { More } from '@/ui/More';
import { showToast } from '@/ui/Toast';

const things: Partial<Record<RecordTable, string>> = {
  plots: 'your plot',
  areas: 'an area',
  beds: 'a bed',
  trees: 'a tree',
  structures: 'a structure',
  plantings: 'a planting',
  harvests: 'a harvest',
  wateringEvents: 'a watering',
  growItems: 'something on the grow list',
  seedPackets: 'a seed packet',
  amendments: 'something you put on a bed',
  notes: 'a note',
};

/** The words among what was set aside: a name or a text. The rest cannot be said in a line. */
function wordsOf({ values }: SyncClash): string | undefined {
  const words = [values.name, values.text, values.notes].find((v) => typeof v === 'string' && v);
  return words === undefined ? undefined : String(words);
}

/** Changes that lost against a later one on another device. Each can be put back. */
export function SetAside() {
  const clashes = useSyncClashes();
  const [busy, setBusy] = useState<number>();
  if (!clashes || clashes.length === 0) return null;

  const act = async (id: number, work: () => Promise<void>, title: string) => {
    setBusy(id);
    try {
      await work();
      showToast({ title });
    } catch {
      showToast({ title: 'That did not work. Nothing was changed.' });
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <More label={`See ${plural(clashes.length, 'change')} set aside`}>
      <p>
        Two devices changed the same thing. The later change was kept, and these were set aside.
      </p>
      <ul className="flex flex-col gap-4">
        {clashes.map((clash) => {
          const words = wordsOf(clash);
          return (
            <li
              key={clash.id}
              className="flex flex-col gap-2 border-t-(length:--stroke) border-rule pt-3"
            >
              <p>
                A change to {things[clash.table] ?? 'one of your records'}
                {words ? `, “${words}”` : ''}, set aside {formatAgo(clash.at, Date.now())}.
              </p>
              <Button
                variant="secondary"
                disabled={busy !== undefined}
                onClick={() => void act(clash.id, () => repo.sync.putBack(clash.id), 'Put back')}
              >
                Put it back
              </Button>
            </li>
          );
        })}
      </ul>
    </More>
  );
}
