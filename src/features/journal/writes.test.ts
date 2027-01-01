import { expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { problemById } from '@/data/problems';
import { soilDiseases } from '@/domain/rotation';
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
  await saveNote(
    'Change',
    { ...draft, place: null, photos: [{ id: first }], hadPhotos: note.photoIds },
    note,
    on,
  );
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

it('keeps a photo that came from another device while a note or a problem was open', async () => {
  const { on, live, place } = await setUp();
  const draft = { date, place, photos: [aPhoto('a'), aPhoto('b')] };
  const problem = { ...draft, title: 'Slugs', severity: 1 as const };
  await saveNote('Note', { ...draft, text: 'Beans' }, undefined, on);
  await saveProblem('Problem', problem, date, undefined, on);
  for (const table of ['notes', 'problemLogs'] as const) {
    const [opened] = await live(table);
    const hadPhotos: string[] = opened.photoIds;
    const [first = ''] = hadPhotos;
    const late = (await on.repo.add('photos', aPhoto('late').photo)).result.id;
    await on.repo.update(table, opened.id, { photoIds: [...hadPhotos, late] });

    // The form took the second one away, and never showed the late one.
    const photos = [{ id: first }];
    const [now] = await live(table);
    if (table === 'notes') {
      await saveNote('Change', { ...draft, text: 'Beans', photos, hadPhotos }, now, on);
    } else {
      await saveProblem('Change', { ...problem, photos, hadPhotos }, date, now, on);
    }
    expect((await live(table))[0].photoIds).toEqual([first, late]);
    const kept = (await live('photos')).map(({ id }) => id);
    expect(kept).toEqual(expect.arrayContaining([first, late]));
    expect(kept).not.toContain(hadPhotos[1]);
  }
});

it('does not put back a photo that was taken away elsewhere while its entry was open', async () => {
  const { on, live, undo, place } = await setUp();
  const draft = { date, place, text: 'Beans' };
  await saveNote('Note', { ...draft, photos: [aPhoto('a'), aPhoto('b')] }, undefined, on);
  const [opened] = await live('notes');
  const hadPhotos: string[] = opened.photoIds;
  const [first = '', second = ''] = hadPhotos;
  const photos = hadPhotos.map((id) => ({ id }));
  const elsewhere = { ...draft, photos: [{ id: second }], hadPhotos };
  await saveNote('Elsewhere', elsewhere, opened, on);
  await saveNote('Change', { ...draft, text: 'Peas', photos, hadPhotos }, opened, on);
  expect((await live('notes'))[0]).toMatchObject({ text: 'Peas', photoIds: [second] });
  expect((await live('photos')).map(({ id }) => id)).not.toContain(first);

  // The same when the adding of it was undone.
  const [before] = await live('notes');
  const more = { ...draft, photos: [{ id: second }, aPhoto('c')], hadPhotos: [second] };
  const step = await saveNote('More', more, before, on);
  const [reopened] = await live('notes');
  await undo(step);
  const had: string[] = reopened.photoIds;
  expect(had).toHaveLength(2);
  const unchanged = { ...draft, photos: had.map((id) => ({ id })), hadPhotos: had };
  await saveNote('Save', unchanged, reopened, on);
  expect((await live('notes'))[0].photoIds).toEqual([second]);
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
  await changeHarvest(
    'Change',
    result,
    { date: later, quantity: { kind: 'count', n: 6 } },
    crop,
    on,
  );
  expect(await actual()).toMatchObject({ lastHarvest: later, clear: later });
  const [harvest] = await live('harvests');
  expect(harvest.quantity.n).toBe(6);
  const step = await removeHarvest('Delete', harvest, crop, on);
  expect(await actual()).toEqual({ plantOut: '2027-06-01' });
  await undo(step);
  expect(await actual()).toMatchObject({ lastHarvest: later, clear: later });
});

it('leaves the ground cleared that was cleared by hand, whatever happens to the harvest', async () => {
  const { on, plot, bed } = await setUp();
  const crop = builtInCatalogue.crop('tomato');
  if (!crop) throw new Error('No tomatoes');
  const { result: planting } = await on.repo.add('plantings', {
    plotId: plot.id,
    bedId: bed.id,
    cropId: 'tomato',
    methodId: 'indoor-sow',
    layout: 'rows',
    plan: {},
    actual: { plantOut: '2027-06-01', clear: date },
    seed: 1,
    seasonYear: 2027,
  });
  const from = { plantingId: planting.id, bedId: bed.id };
  const quantity = { kind: 'rough', size: 'bowl' } as const;
  const { result } = await logHarvest({ from, crop, date, quantity, isLast: true }, on);
  const cleared = async () => (await on.db.plantings.get(planting.id))?.actual.clear;
  await changeHarvest('Change', result, { date: '2027-07-08', quantity }, crop, on);
  expect(await cleared()).toBe(date);
  await removeHarvest('Delete', result, crop, on);
  expect(await cleared()).toBe(date);
});

it('keeps hosts out of a bed after a disease of the soil was logged there', async () => {
  const { on, live, place } = await setUp();
  const draft = { date, title: 'Clubroot', problemId: 'clubroot', severity: 3 as const };
  await saveProblem('Problem', { ...draft, place, photos: [] }, date, undefined, on);
  const found = soilDiseases(place.bedId, {
    plantings: [],
    crops: builtInCatalogue.crop,
    problemLogs: await live('problemLogs'),
    problems: problemById,
  });
  expect(found).toMatchObject([{ problemId: 'clubroot', avoidUntilYear: 2034 }]);
});

it('writes a note for several places, each with photos of its own, in one step', async () => {
  const { on, plot, live, undo, place } = await setUp();
  const other = { bedId: (await on.repo.add('beds', aBed(plot.id))).result.id };
  const draft = { date, text: 'Slugs', place, also: [other], photos: [aPhoto('a')] };
  const step = await saveNote('Note', draft, undefined, on);
  const notes = await live('notes');
  expect(notes.map(({ bedId }) => bedId).sort()).toEqual([place.bedId, other.bedId].sort());
  expect(await live('photos')).toHaveLength(2);
  // One goes with its photo, and the other keeps its own.
  const deleted = await removeEntry('Delete', 'notes', notes[0], on);
  const [left] = await live('notes');
  expect((await live('photos')).map(({ id }) => id)).toEqual(left.photoIds);
  await undo(deleted);
  await undo(step);
  expect([await live('notes'), await live('photos')]).toEqual([[], []]);
});

it('logs a problem in several places, each with its own plants', async () => {
  const { on, plot, live, undo, place } = await setUp();
  const other = { bedId: (await on.repo.add('beds', aBed(plot.id))).result.id };
  const draft = { date, title: 'Slugs', severity: 1 as const, photos: [] };
  const also = [{ place: other, plantingId: 'there' }];
  const said = { ...draft, place, plantingId: 'here', also };
  const step = await saveProblem('Problem', said, date, undefined, on);
  const byBed = Object.fromEntries(
    (await live('problemLogs')).map(({ bedId, plantingId }) => [bedId, plantingId]),
  );
  expect(byBed).toEqual({ [place.bedId]: 'here', [other.bedId]: 'there' });
  await undo(step);
  expect(await live('problemLogs')).toEqual([]);
});
