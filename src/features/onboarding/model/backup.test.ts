import { describe, expect, it } from 'vitest';
import { isBackupDue, nextReminder } from './backup';

const on = (date: string) => Date.parse(`${date}T12:00:00Z`);
const zone = 'Europe/London';
const since = on('2027-01-01');

describe('the reminder of a backup', () => {
  const due = (
    today: string,
    times: { backupAt?: number; changeAt?: number } = {},
    until?: string,
  ) =>
    isBackupDue(
      { since, backupAt: null, changeAt: on('2027-01-03'), ...times },
      { today, zone, until },
    );

  it('comes a week after the start, and a week after each backup', () => {
    expect(due('2027-01-07')).toBe(false);
    expect(due('2027-01-08')).toBe(true);
    const backupAt = on('2027-01-10');
    expect(due('2027-01-16', { backupAt, changeAt: on('2027-01-12') })).toBe(false);
    expect(due('2027-01-17', { backupAt, changeAt: on('2027-01-12') })).toBe(true);
  });

  it('does not come while nothing has changed since', () => {
    expect(due('2027-02-20', { backupAt: on('2027-01-10') })).toBe(false);
    expect(due('2027-02-20', { changeAt: 0 })).toBe(false);
  });

  it('waits another week when it is put off', () => {
    const until = nextReminder('2027-01-08');
    expect(due('2027-01-14', {}, until)).toBe(false);
    expect(due('2027-01-15', {}, until)).toBe(true);
  });

  it('goes by nothing that is still to come, because the clock was wrong then', () => {
    const later = on('2027-06-01');
    expect(due('2027-01-07', { backupAt: later })).toBe(false);
    expect(due('2027-01-08', { backupAt: later })).toBe(true);
    expect(due('2027-01-08', {}, '2027-06-08')).toBe(true);
    const start = { since: later, backupAt: null, changeAt: later };
    expect(isBackupDue(start, { today: '2027-01-08', zone })).toBe(true);
  });
});
