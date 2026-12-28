import { FileDown, Share } from 'lucide-react';
import { useState } from 'react';
import { useToday } from '@/app/shell';
import { canShareFiles, saveBackup } from '@/services/backup';
import { Button } from '@/ui/Button';
import { formatAgo } from '@/ui/format';
import { Notice } from '@/ui/Notice';
import { showToast } from '@/ui/Toast';
import { useBackupDue } from '../data';
import { remindLater } from '../writes';

/** Once a week, while there is something new to lose. */
export function BackupCard() {
  const due = useBackupDue();
  const today = useToday();
  const [isBusy, setIsBusy] = useState(false);
  if (!due) return null;
  const canShare = canShareFiles();
  const save = async () => {
    setIsBusy(true);
    try {
      if (await saveBackup(canShare ? 'share' : 'download', today)) {
        showToast({ title: canShare ? 'Backup shared' : 'Backup saved' });
      }
    } catch {
      showToast({ title: 'The backup could not be made', detail: 'Please try again.' });
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <Notice
      icon={FileDown}
      title="Time for a backup"
      action={
        <div className="flex flex-wrap gap-3">
          <Button icon={canShare ? Share : undefined} disabled={isBusy} onClick={() => void save()}>
            {canShare ? 'Share a backup' : 'Save a backup'}
          </Button>
          <Button variant="secondary" onClick={() => void remindLater(today)}>
            Later
          </Button>
        </div>
      }
    >
      {due.last === null
        ? 'Everything that you have entered is only on your own devices.'
        : `The last one was ${formatAgo(due.last, Date.now())}. What you have entered since is only on your own devices.`}{' '}
      Keep the file somewhere else, for example in an email to yourself.
    </Notice>
  );
}

export const BackupLine = () => useBackupDue() && <span>Time for a backup.</span>;
