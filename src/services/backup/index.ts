/** Makes the backup file and hands it to the phone, for Settings and for the weekly reminder. */
import { db, exportBackup, repo } from '@/db';
import type { ISODate } from '@/domain/types';

async function makeFile(today: ISODate): Promise<File> {
  const backup = await exportBackup(db, Date.now());
  const name = `allotment-backup-${today}.json`;
  return new File([JSON.stringify(backup)], name, { type: 'application/json' });
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Whether this browser can hand a file to another app, such as Files or a mail. It can depend on the
 * kind of file, which is that of a backup unless one is given.
 */
export const canShareFiles = (
  file = new File(['{}'], 'a.json', { type: 'application/json' }),
): boolean => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

/**
 * Shares or saves a backup, and remembers when. Says false when the share sheet was closed without
 * a choice, which is not a failure. Anything else that goes wrong is thrown.
 */
export async function saveBackup(how: 'share' | 'download', today: ISODate): Promise<boolean> {
  const isDone = await handOver(await makeFile(today), how, 'Allotment backup');
  if (isDone) await repo.setSetting('lastBackupAt', Date.now());
  return isDone;
}

/** Gives a file to the phone. False when the share sheet was closed without a choice. */
export async function handOver(
  file: File,
  how: 'share' | 'download',
  title: string,
): Promise<boolean> {
  try {
    if (how === 'share') await navigator.share({ files: [file], title });
    else download(file);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false;
    throw error;
  }
  return true;
}
