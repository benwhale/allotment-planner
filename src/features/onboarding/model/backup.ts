/** When to remind of a backup. What is entered is on one phone only, and phones get lost. */
import { addDays, dateInZone } from '@/domain/dates';
import type { ISODate } from '@/domain/types';

/** The key under which "Later" is remembered. */
export const BACKUP_KEY = 'backup';
const EVERY_DAYS = 7;

export interface LastTimes {
  /** Milliseconds, as everything here. The plot is on this device since then. */
  since: number;
  backupAt: number | null;
  /** When anything was entered or changed last. */
  changeAt: number;
}

/** A week after the last one, but not while there is nothing new to lose. */
export function isBackupDue(
  { since, backupAt, changeAt }: LastTimes,
  { today, zone, until }: { today: ISODate; zone: string; until?: ISODate | undefined },
): boolean {
  // Times that are still to come were written while the clock of the phone was wrong.
  if (until && today < until && until <= nextReminder(today)) return false;
  const isPast = (at: number | null) => at !== null && dateInZone(at, zone) <= today;
  const from = [backupAt, since].find(isPast) ?? 0;
  return changeAt > from && today >= addDays(dateInZone(from, zone), EVERY_DAYS);
}

export const nextReminder = (today: ISODate): ISODate => addDays(today, EVERY_DAYS);
