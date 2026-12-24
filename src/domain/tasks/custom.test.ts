import { describe, expect, it } from 'vitest';
import type { CustomTask } from '../types';
import { customDone, customIdOf, customJobs } from './custom';

const row = (over: Partial<CustomTask> = {}): CustomTask => ({
  id: 'c1',
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  title: 'Strim the path',
  ...over,
});

describe('customJobs', () => {
  const today = '2027-05-12';

  it('is due on its day, and at any time without one', () => {
    const [dated, open] = customJobs([row({ due: '2027-05-20', bedId: 'b1' }), row()], today);
    expect(dated).toMatchObject({
      key: 'custom:c1:2027-05-20',
      window: { from: '2027-05-20', to: '2027-05-20' },
      bedId: 'b1',
    });
    expect(open).toMatchObject({ key: 'custom:c1', window: { from: today, to: '2028-05-11' } });
  });

  it('goes when it is done, unless it comes round again', () => {
    const doneAt = '2027-05-10';
    const again = row({ doneAt, due: '2027-05-17', repeat: 'weekly' });
    expect(customJobs([row({ doneAt }), again], today)).toEqual([
      expect.objectContaining({
        window: { from: '2027-05-17', to: '2027-05-17' },
        reasons: [{ kind: 'text', text: 'Every week' }],
      }),
    ]);
  });

  it('says which record a job came from', () => {
    for (const job of customJobs([row(), row({ due: today })], today)) {
      expect(customIdOf(job)).toBe('c1');
    }
    expect(customIdOf({ key: 'condition:winter:b1:2026' })).toBeNull();
  });
});

describe('customDone', () => {
  const next = (due: string, repeat: CustomTask['repeat'], doneAt: string) =>
    customDone({ due, repeat }, doneAt).due;

  it('only notes the day for a job that is done once', () => {
    expect(customDone({ due: '2027-05-12' }, '2027-05-13')).toEqual({ doneAt: '2027-05-13' });
  });

  it('keeps a repeating job to its days, whether it was done late or early', () => {
    expect(next('2027-05-10', 'weekly', '2027-05-10')).toBe('2027-05-17');
    expect(next('2027-05-10', 'weekly', '2027-05-12')).toBe('2027-05-17');
    expect(next('2027-05-10', 'weekly', '2027-05-08')).toBe('2027-05-17');
    expect(next('2027-05-10', 'weekly', '2027-06-20')).toBe('2027-06-21');
    expect(next('2027-05-10', 'monthly', '2027-05-12')).toBe('2027-06-10');
    expect(next('2027-05-10', 'yearly', '2027-05-12')).toBe('2028-05-10');
  });

  it('starts a repeating job without a day from when it was done', () => {
    expect(customDone({ repeat: 'weekly' }, '2027-05-12').due).toBe('2027-05-19');
  });

  it('gives the end of a month that is too short', () => {
    expect(next('2027-01-31', 'monthly', '2027-01-31')).toBe('2027-02-28');
    expect(next('2027-12-31', 'monthly', '2027-12-31')).toBe('2028-01-31');
    expect(next('2028-02-29', 'yearly', '2028-02-29')).toBe('2029-02-28');
  });
});
