import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, readBackup, repo } from '@/db';
import { aPlot } from '@/test/db';
import { canShareFiles, saveBackup } from '.';

const share = vi.fn();
const give = (methods: object) => {
  for (const [name, value] of Object.entries(methods)) {
    Object.defineProperty(navigator, name, { value, configurable: true });
  }
};
beforeEach(async () => {
  await db.open();
  await repo.add('plots', aPlot());
  give({ share, canShare: () => true });
});
afterEach(async () => {
  share.mockReset();
  for (const name of ['share', 'canShare']) Reflect.deleteProperty(navigator, name);
  vi.restoreAllMocks();
  await db.delete();
});
const last = () => repo.getSetting('lastBackupAt');

it('hands over a file that can be restored, and remembers when', async () => {
  const before = Date.now();
  expect(await saveBackup('share', '2027-01-10')).toBe(true);
  const [{ files }] = share.mock.calls[0] as [{ files: File[] }];
  expect(files[0]?.name).toBe('allotment-backup-2027-01-10.json');
  expect(readBackup((await files[0]?.text()) ?? '').counts.plots).toBe(1);
  expect(await last()).toBeGreaterThanOrEqual(before);
});

it('remembers nothing when the share sheet was closed', async () => {
  share.mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
  expect(await saveBackup('share', '2027-01-10')).toBe(false);
  expect(await last()).toBeNull();
});

it('fails aloud when it could not be shared, and remembers nothing either', async () => {
  share.mockRejectedValue(new DOMException('No', 'NotAllowedError'));
  await expect(saveBackup('share', '2027-01-10')).rejects.toThrow('No');
  expect(await last()).toBeNull();
});

it('saves a file where nothing can be shared', async () => {
  give({ canShare: undefined });
  expect(canShareFiles()).toBe(false);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:backup');
  expect(await saveBackup('download', '2027-01-10')).toBe(true);
  expect(click.mock.contexts[0]).toMatchObject({ download: 'allotment-backup-2027-01-10.json' });
  expect(await last()).not.toBeNull();
});
