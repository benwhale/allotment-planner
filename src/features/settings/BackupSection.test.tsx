import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, exportBackup, repo } from '@/db';
import { aPlot } from '@/test/db';
import { BackupSection } from './BackupSection';

vi.mock('@/ui/Toast', () => ({ showToast: () => {} }));

beforeEach(async () => {
  await db.open();
});
afterEach(async () => {
  cleanup();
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
