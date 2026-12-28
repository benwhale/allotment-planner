import { Download, Share, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useToday } from '@/app/shell';
import {
  type BackupContents,
  db,
  ImportError,
  type ImportProblem,
  readBackup,
  refileVarieties,
  repo,
  usePlot,
  useSetting,
} from '@/db';
import { DEFAULT_TIME_ZONE, dateInZone, yearOf } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import { canShareFiles, saveBackup } from '@/services/backup';
import { Button } from '@/ui/Button';
import { ConfirmDialog } from '@/ui/Dialog';
import { formatAgo, plural } from '@/ui/format';
import { showToast } from '@/ui/Toast';

const problems: Record<ImportProblem, string> = {
  'not-a-backup': 'That file isn’t a backup from this app.',
  'newer-version':
    'That backup is from a newer version of the app. Update the app, then try again.',
  damaged: 'That backup is damaged, so nothing was changed.',
};

export function BackupSection() {
  const last = useSetting('lastBackupAt');
  const isPaired = Boolean(useSetting('sync'));
  const today = useToday();
  const picker = useRef<HTMLInputElement>(null);
  const zone = usePlot()?.location?.timezone ?? DEFAULT_TIME_ZONE;
  // The file stays while the dialog slides away, so that its words do not change on the way.
  const [chosen, setChosen] = useState<BackupContents | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const save = async (how: 'download' | 'share') => {
    setError(undefined);
    try {
      const isDone = await saveBackup(how, today);
      if (isDone) showToast({ title: how === 'share' ? 'Backup shared' : 'Backup saved' });
    } catch {
      setError('The backup could not be made. Please try again.');
    }
  };

  const read = async (file: File) => {
    setError(undefined);
    try {
      setChosen(readBackup(await file.text()));
      setAsking(true);
    } catch (e) {
      setError(e instanceof ImportError ? problems[e.problem] : 'That file could not be read.');
    }
  };

  const restore = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      await repo.importBackup(chosen, 'replace');
      // The app does this again whenever it opens, so the backup is no worse for a failure here.
      await refileVarieties(db, repo).catch(() => undefined);
      // What is here now is in that file, so there is no need for another one yet.
      await repo.setSetting('lastBackupAt', Date.parse(chosen.exportedAt));
      showToast({ title: 'Backup restored' });
    } catch {
      setError('The backup could not be restored. Nothing was changed.');
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const date = chosen ? dateInZone(Date.parse(chosen.exportedAt), zone) : today;
  const exported =
    yearOf(date) === yearOf(today) ? formatDay(date) : `${formatDay(date)} ${yearOf(date)}`;

  return (
    <div className="flex flex-col gap-3">
      <p>
        {last ? `Last backup ${formatAgo(last, Date.now())}.` : 'No backup yet on this device.'}{' '}
        <span className="text-ink-muted">
          A backup is one file with everything except photos. It includes your plot’s location.
        </span>
      </p>
      {canShareFiles() && (
        <Button icon={Share} onClick={() => void save('share')}>
          Share a backup
        </Button>
      )}
      <Button
        icon={Download}
        variant={canShareFiles() ? 'secondary' : 'primary'}
        onClick={() => void save('download')}
      >
        Save a backup
      </Button>
      <Button icon={Upload} variant="secondary" onClick={() => picker.current?.click()}>
        Restore from a backup
      </Button>
      <input
        ref={picker}
        type="file"
        accept="application/json,.json"
        hidden
        aria-label="Backup file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void read(file);
          e.target.value = ''; // so that the same file can be chosen again
        }}
      />
      {error && (
        <p role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      )}
      <StorageStatus />
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void restore()}
        title="Replace what’s here?"
        confirmLabel="Replace with backup"
        busy={busy}
      >
        <p>
          The backup from {exported} has {plural(chosen?.counts.beds ?? 0, 'bed')},{' '}
          {plural(chosen?.counts.plantings ?? 0, 'planting')} and{' '}
          {plural(chosen?.counts.harvests ?? 0, 'harvest')}.
        </p>
        <p className="mt-2">
          {isPaired
            ? 'It replaces everything on this device and on all the devices that it syncs with, and that can’t be undone.'
            : 'It replaces everything now on this device, and that can’t be undone.'}{' '}
          Save a backup first if you might want it back.
        </p>
      </ConfirmDialog>
    </div>
  );
}

/** Whether the browser has promised not to clear the data. */
function StorageStatus() {
  const [kept, setKept] = useState<boolean>();
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setKept);
  }, []);
  if (kept === undefined) return null;
  return (
    <p className="text-small text-ink-muted">
      {kept
        ? 'This browser will keep your data until you delete it.'
        : 'This browser may clear your data if you don’t open the app for a while. Add it to your home screen, and make backups.'}
    </p>
  );
}
