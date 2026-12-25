import { expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { logHarvest } from '@/services/harvest';
import { aBed, aPlot, testDb } from '@/test/db';
import { changeHarvest, removeEntry, removeHarvest, saveNote, saveProblem } from './writes';

const aPhoto = (key: string) => ({
  key,
  photo: { jpeg: new TextEncoder().encode(key).buffer, width: 4, height: 3, takenAt: 0 },
});
const date = '2027-07-10';

async function setUp() {
  const on = testDb();
  const plot = (await on.repo.add('plots', aPlot())).result;
  const bed = (await on.repo.add('beds', aBed(plot.id))).result;
  const live = async (table: 'notes' | 'problemLogs' | 'photos' | 'harvests') =>
    (await on.db.table(table).toArray()).filter((row) => row.deletedAt === null);
  const undo = (step: number | null) => on.repo.undo({ historyId: step ?? -1 });
  return { on, plot, bed, live, undo, place: { bedId: bed.id } };
}

it('keeps a note with its photos, changes them, and deletes them together', async () => {
  const { on, live, undo, place } = await setUp();
  const draft = { date, text: 'First beans', place, photos: [aPhoto('a'), aPhoto('b')] };
  await saveNote('Note', draft, undefined, on);
  const [note] = await live('notes');
  expect(note.photoIds).toHaveLength(2);
  expect(await live('photos')).toHaveLength(2);

  const [first] = note.photoIds;
  await saveNote('Change', { ...draft, place: null, photos: [{ id: first }] }, note, on);
  const [changed] = await live('notes');
  expect(changed.photoIds).toEqual([first]);
  expect(changed.bedId).toBeUndefined();
  expect(await live('photos')).toHaveLength(1);

  const step = await removeEntry('Delete', 'notes', changed, on);
  expect([await live('notes'), await live('photos')]).toEqual([[], []]);
  await undo(step);
  expect(await live('photos')).toHaveLength(1);
  expect((await live('photos'))[0].jpeg).toBeDefined();
});

it('logs a problem, and says when it was over', async () => {
  const { on, live, place } = await setUp();
  const draft = {
    date,
    title: 'Blight',
    problemId: 'late-blight',
    severity: 2 as const,
    place,
    photos: [],
  };
  await saveProblem('Problem', draft, date, undefined, on);
  const [log] = await live('problemLogs');
  expect(log).toMatchObject({ title: 'Blight', severity: 2, bedId: place.bedId });
  await saveProblem('Over', { ...draft, isOver: true }, '2027-07-20', log, on);
  const [over] = await live('problemLogs');
  expect(over.resolvedAt).toBe('2027-07-20');
  // A later change of something else keeps the day.
  await saveProblem('Notes', { ...draft, isOver: true, notes: 'Cut down' }, '2027-07-25', over, on);
  expect((await live('problemLogs'))[0]).toMatchObject({
    resolvedAt: '2027-07-20',
    notes: 'Cut down',
  });
});

it('changes a harvest, and takes back the last of it with its harvest', async () => {
  const { on, plot, bed, live, undo } = await setUp();
  const crop = builtInCatalogue.crop('leek');
  if (!crop) throw new Error('No leeks');
  const planting = (
    await on.repo.add('plantings', {
      plotId: plot.id,
      bedId: bed.id,
      cropId: 'leek',
      methodId: 'indoor-sow',
      layout: 'rows',
      plan: {},
      actual: { plantOut: '2027-06-01' },
      seed: 1,
      seasonYear: 2027,
    })
  ).result;
  const { result } = await logHarvest(
    {
      from: { plantingId: planting.id, bedId: bed.id },
      crop,
      date,
      quantity: { kind: 'count', n: 5 },
      isLast: true,
    },
    on,
  );
  const actual = async () => (await on.db.plantings.get(planting.id))?.actual;
  expect(await actual()).toMatchObject({ lastHarvest: date, clear: date });
  const later = '2027-07-12';
  await changeHarvest('Change', result, { date: later, quantity: { kind: 'count', n: 6 } }, on);
  expect(await actual()).toMatchObject({ lastHarvest: later, clear: later });
  const [harvest] = await live('harvests');
  expect(harvest.quantity.n).toBe(6);
  const step = await removeHarvest('Delete', harvest, on);
  expect(await actual()).toEqual({ plantOut: '2027-06-01' });
  await undo(step);
  expect(await actual()).toMatchObject({ lastHarvest: later, clear: later });
});
