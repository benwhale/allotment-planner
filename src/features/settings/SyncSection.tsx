import { Copy, RefreshCw } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { useToday } from '@/app/shell';
import { usePlot, useSetting } from '@/db';
import { saveBackup } from '@/services/backup';
import {
  canSync,
  joinSync,
  type PhotoProblem,
  problemOf,
  readCode,
  type SyncProblem,
  startSync,
  stopSync,
  syncNow,
  usePhotoState,
  useSyncState,
} from '@/services/sync';
import { Button } from '@/ui/Button';
import { ConfirmDialog, Dialog } from '@/ui/Dialog';
import { TextField } from '@/ui/Fields';
import { formatAgo, plural } from '@/ui/format';
import { showToast } from '@/ui/Toast';
import { SetAside } from './SetAside';

const problems: Record<SyncProblem, string> = {
  unreachable:
    'The sync service can’t be reached. Your changes are safe on this device, and go out when there is signal.',
  'unknown-code':
    'The sync service does not know this code. Sync was turned off on another device, or the code is not right.',
  'in-use':
    'The sync service is in use already. Ask the device that started it for its pairing code.',
  'update-needed':
    'Another device has a newer version of the app. Close the app here and open it again to update it.',
  empty:
    'The other device has not sent its plot yet. Press “Sync now” there first, then join again.',
  failed: 'Sync did not work this time. Your records are still here, and it is tried again later.',
};

const photoProblems: Record<PhotoProblem, string> = {
  unreachable:
    'Photos did not get through this time. Your records did, and photos are tried again.',
  full: 'There is no room for more photos on the sync service. New ones stay on the device that has them. Your records are not affected.',
  'update-needed':
    'A photo comes from a newer version of the app. Close the app here and open it again to update it.',
  failed:
    'A photo could not be sent or fetched. Your records are not affected. It is tried again when you next open the app.',
};

export function SyncSection() {
  const paired = useSetting('sync');
  if (!canSync) return <p>Sync is off in this preview.</p>;
  if (paired === undefined) return null;
  return paired ? <Paired {...paired} /> : <Unpaired />;
}

/** Runs one thing at a time, and says what went wrong with it. */
function useAction() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = async (work: () => Promise<void>) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (e) {
      setError(problems[problemOf(e)]);
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, error, run };
}

function Problem({ children }: { children: string | undefined }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-small font-semibold text-alert">
      {children}
    </p>
  );
}

/** How the photos are doing. They go by themselves, and never hold up the records. */
function PhotosOnTheirWay() {
  const { waiting, problem } = usePhotoState();
  return (
    <>
      {waiting > 0 && <p>{plural(waiting, 'photo')} still to send or fetch.</p>}
      <Problem>{problem ? photoProblems[problem] : undefined}</Problem>
    </>
  );
}

function Unpaired() {
  const hasPlot = Boolean(usePlot());
  const [isJoining, setIsJoining] = useState(false);
  const { isBusy, error, run } = useAction();
  return (
    <div className="flex flex-col gap-3">
      <p>
        Keep your phone and your computer in step.{' '}
        <span className="text-ink-muted">
          Your records are encrypted before they leave this device, and only your own devices can
          read them. Photos follow by themselves.
        </span>
      </p>
      {hasPlot && (
        <Button disabled={isBusy} onClick={() => void run(startSync)}>
          Start with this device
        </Button>
      )}
      <Button variant="secondary" disabled={isBusy} onClick={() => setIsJoining(true)}>
        Join with a pairing code
      </Button>
      <Problem>{error}</Problem>
      <Join open={isJoining} onClose={() => setIsJoining(false)} />
    </div>
  );
}

function Join({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = useToday();
  const [typed, setTyped] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const { isBusy, error, run } = useAction();
  const asked = useRef<AbortController>(null);
  const cancel = () => {
    asked.current?.abort();
    onClose();
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    const code = readCode(typed);
    setIsWrong(!code);
    if (!code) return;
    void run(async () => {
      const request = new AbortController();
      asked.current = request;
      if (!(await joinSync(code, request.signal))) return;
      setTyped('');
      onClose();
      showToast({ title: 'This device is in step' });
    });
  };
  return (
    <Dialog open={open} onClose={cancel} title="Join your other device" closeLabel="Cancel">
      <form onSubmit={join} className="flex flex-col gap-3">
        <TextField
          label="Pairing code"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          hint="It is in Settings on the device that you started with."
          {...(isWrong
            ? {
                error:
                  'That is not a pairing code. It has five groups of five letters and figures.',
              }
            : {})}
        />
        <p>
          This device becomes a copy of the other one. Everything in the app here is replaced, apart
          from photos, and that can’t be undone. Save a backup first if you might want it back.
        </p>
        <Button variant="secondary" onClick={() => void run(() => backUp(today))} disabled={isBusy}>
          Save a backup
        </Button>
        <Button type="submit" variant="destructive" disabled={isBusy}>
          Replace and join
        </Button>
        <Problem>{error}</Problem>
      </form>
    </Dialog>
  );
}

async function backUp(today: string): Promise<void> {
  if (await saveBackup('download', today)) showToast({ title: 'Backup saved' });
}

function Paired({ code, lastSyncedAt }: { code: string; lastSyncedAt: number | null }) {
  const { isBusy, problem } = useSyncState();
  const [isCodeShown, setIsCodeShown] = useState(false);
  const [stopping, setStopping] = useState<'here' | 'everywhere' | null>(null);
  // The words stay while the dialog slides away.
  const [where, setWhere] = useState<'here' | 'everywhere'>('here');
  const stop = useAction();
  const ask = (which: 'here' | 'everywhere') => {
    setWhere(which);
    setStopping(which);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      showToast({ title: 'Pairing code copied' });
    } catch {
      showToast({ title: 'The code could not be copied' });
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p>
        {lastSyncedAt ? `Last in step ${formatAgo(lastSyncedAt, Date.now())}.` : 'Not synced yet.'}
      </p>
      <Problem>{problem ? problems[problem] : undefined}</Problem>
      {!problem && <PhotosOnTheirWay />}
      <Button icon={RefreshCw} variant="secondary" disabled={isBusy} onClick={() => void syncNow()}>
        Sync now
      </Button>
      {isCodeShown ? (
        <>
          <p className="text-small font-semibold">Pairing code</p>
          <p className="text-lead font-semibold select-all">{code}</p>
          <p className="text-small text-ink-muted">
            Type it into Settings on your other device. Keep it to yourself, because whoever has it
            can read and change your records. Write it down somewhere safe as well.
          </p>
          <Button icon={Copy} variant="secondary" onClick={() => void copy()}>
            Copy the code
          </Button>
        </>
      ) : (
        <Button variant="secondary" onClick={() => setIsCodeShown(true)}>
          Show the pairing code
        </Button>
      )}
      <SetAside />
      <Button variant="secondary" onClick={() => ask('here')}>
        Turn off on this device
      </Button>
      <Button variant="destructive" onClick={() => ask('everywhere')}>
        Turn off on all devices
      </Button>
      <Problem>{stop.error}</Problem>
      <ConfirmDialog
        open={stopping !== null}
        onClose={() => setStopping(null)}
        onConfirm={() => void stop.run(() => stopSync(where)).finally(() => setStopping(null))}
        title={where === 'here' ? 'Turn off sync here?' : 'Turn off sync everywhere?'}
        confirmLabel="Turn off sync"
        busy={stop.isBusy}
      >
        <p>
          {where === 'here'
            ? 'This device keeps its records, but no longer gets changes from the others or sends its own. To pair it again you need the code, and its records are then replaced.'
            : 'The encrypted copy on the sync service is deleted. Each device keeps its own records and goes on by itself.'}
        </p>
      </ConfirmDialog>
    </div>
  );
}
