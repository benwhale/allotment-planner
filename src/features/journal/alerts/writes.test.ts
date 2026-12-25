import { expect, it } from 'vitest';
import { aBed, testDb } from '@/test/db';
import { decide } from './writes';

it('keeps one record for each planting that a warning is about, and Undo takes it back', async () => {
  const on = testDb();
  const rows = async () =>
    (await on.db.taskStates.toArray()).filter((row) => row.deletedAt === null);
  const keys = ['alert:blight:2027:a', 'alert:blight:2027:b'];
  await decide('Later', keys, { state: 'snoozed', until: '2027-07-13' }, [], null, on);
  const step = await decide(
    'Done',
    keys,
    { state: 'done', doneAt: '2027-07-13' },
    await rows(),
    null,
    on,
  );
  const done = await rows();
  expect(done.map((row) => row.taskKey).sort()).toEqual(keys);
  expect(done.every((row) => row.state === 'done' && row.until === undefined)).toBe(true);
  await on.repo.undo({ historyId: step ?? -1 });
  expect((await rows()).map((row) => row.state)).toEqual(['snoozed', 'snoozed']);
});

it('writes down that the mesh is off, in the same step', async () => {
  const on = testDb();
  let bedId = '';
  await on.repo.transaction('Bed', async (tx) => {
    bedId = (await tx.add('beds', aBed('plot', { cover: 'mesh' }))).id;
  });
  const cover = async () => (await on.db.beds.get(bedId))?.cover;
  const uncovered = { bedIds: [bedId], date: '2027-04-11' };
  on.clock.now += 86_400_000;
  const step = await decide('Off', ['alert:uncover:x:a'], { state: 'done' }, [], uncovered, on);
  expect(await cover()).toBe('open');
  await on.repo.undo({ historyId: step ?? -1 });
  expect(await cover()).toBe('mesh');
});
