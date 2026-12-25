import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, exportBackup, repo } from '@/db';
import { aPlot } from '@/test/db';
import { BackupSection } from './BackupSection';

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/ui/Toast', () => ({ showToast }));

beforeEach(async () => {
  await db.open();
});
afterEach(async () => {
  cleanup();
  showToast.mockClear();
  for (const name of ['share', 'canShare']) Reflect.deleteProperty(navigator, name);
  await db.delete();
});

it('takes a backup that was restored for the last one', async () => {
  await repo.add('plots', aPlot());
  const at = Date.now() - 3 * 86_400_000;
  const file = new File([JSON.stringify(await exportBackup(db, at))], 'backup.json');
  render(<BackupSection />);
  expect(await screen.findByText(/No backup yet/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Replace with backup' }));
  await waitFor(async () => expect(await repo.getSetting('lastBackupAt')).toBe(at));
  expect(await screen.findByText(/Last backup 3 days ago/)).toBeTruthy();
});

it('says that a backup was shared only when it was', async () => {
  await repo.add('plots', aPlot());
  const share = vi.fn().mockRejectedValueOnce(new DOMException('Share canceled', 'AbortError'));
  for (const [name, value] of Object.entries({ share, canShare: () => true })) {
    Object.defineProperty(navigator, name, { value, configurable: true });
  }
  render(<BackupSection />);
  const button = await screen.findByRole('button', { name: 'Share a backup' });
  fireEvent.click(button);
  await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(showToast).not.toHaveBeenCalled();
  expect(screen.getByText(/No backup yet/)).toBeTruthy();

  fireEvent.click(button);
  expect(await screen.findByText(/Last backup just now/)).toBeTruthy();
  expect(showToast).toHaveBeenCalledWith({ title: 'Backup shared' });
});
