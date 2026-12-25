import { expect, it } from 'vitest';
import { testDb } from '@/test/db';
import { decide } from './writes';

it('keeps one record for each planting that a warning is about, and Undo takes it back', async () => {
  const on = testDb();
  const rows = async () =>
    (await on.db.taskStates.toArray()).filter((row) => row.deletedAt === null);
  const keys = ['alert:blight:2027:a', 'alert:blight:2027:b'];
  await decide('Later', keys, { state: 'snoozed', until: '2027-07-13' }, [], on);
  const step = await decide(
    'Done',
    keys,
    { state: 'done', doneAt: '2027-07-13' },
    await rows(),
    on,
  );
  const done = await rows();
  expect(done.map((row) => row.taskKey).sort()).toEqual(keys);
  expect(done.every((row) => row.state === 'done' && row.until === undefined)).toBe(true);
  await on.repo.undo({ historyId: step ?? -1 });
  expect((await rows()).map((row) => row.state)).toEqual(['snoozed', 'snoozed']);
});
