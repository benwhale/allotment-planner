import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import type { AllotmentDb } from '@/db';
import { seedIfEmpty } from '@/db/seed';
import type { Planting } from '@/domain/types';
import { testDb } from '@/test/db';
import { addRecords, takeBackRecords } from '../writes';
import { type RecordsFile, readRecords } from './file';
import { type Item, planRecords } from './plan';
import { itemDetail, itemTitle } from './words';

const TODAY = '2027-01-10';

/** A made-up year on the starter plot. */
const contents = {
  app: 'allotment-planner',
  kind: 'records',
  version: 1,
  title: 'A test year',
  plantings: [
    {
      bed: 'Bed 1',
      cropId: 'parsnip',
      methodId: 'direct-sow',
      layout: 'rows',
      seasonYear: 2026,
      actual: { sowDirect: '2026-03-20', firstHarvest: '2026-11-10' },
      region: { type: 'rect', x: 0, y: 40, w: 300, h: 30 },
      notes: 'One row.',
    },
    ...['Romanesco', 'Defender'].map((varietyName) => ({
      bed: 'bed 5',
      cropId: 'courgette',
      varietyName,
      methodId: 'plants',
      layout: 'rows',
      seasonYear: 2026,
      actual: { plantOut: '2026-06-10', clear: '2026-10-10' },
    })),
  ],
  ledger: [
    { bed: 'Bed 5', date: '2026-11-01', kind: 'manure' },
    { bed: 'Bed 6', date: '2026-07-01', kind: 'covered', cover: 'mesh' },
  ],
  gone: [{ table: 'areas', name: 'Hedge (south-east corner)' }],
  structures: [
    { name: 'Compost', kind: 'compost', shape: { type: 'rect', x: 1360, y: 730, w: 120, h: 120 } },
  ],
};

function fileOf(over: object = {}): RecordsFile {
  const file = readRecords(JSON.stringify({ ...contents, ...over }));
  if (typeof file === 'string') throw new Error(file);
  return file;
}

async function starter() {
  const t = testDb();
  t.clock.now = Date.UTC(2027, 0, 10, 12);
  await seedIfEmpty(t.db, t.repo, undefined, TODAY);
  return t;
}

async function plan(db: AllotmentDb, file = fileOf()): Promise<Item[]> {
  const live = <T extends { deletedAt: number | null }>(rows: T[]) =>
    rows.filter((r) => r.deletedAt === null);
  const [plot] = await db.plots.toArray();
  return planRecords(file, {
    plot: plot ?? { id: '', widthCm: 0, heightCm: 0 },
    beds: live(await db.beds.toArray()),
    plantings: live(await db.plantings.toArray()),
    amendments: live(await db.amendments.toArray()),
    areas: live(await db.areas.toArray()),
    structures: live(await db.structures.toArray()),
    crops: builtInCatalogue.crop,
  });
}

type Store = Awaited<ReturnType<typeof starter>>;

/** Adds what is ticked at first, or the records with these keys. */
async function save(store: Store, file = fileOf(), keys?: string[]) {
  const ticked = (await plan(store.db, file)).flatMap((item) =>
    item.state === 'change' && !item.isDoubtful ? [item.key] : [],
  );
  return addRecords(file, new Set(keys ?? ticked), builtInCatalogue.crop, store);
}

const parsnips = async (db: AllotmentDb) =>
  (await db.plantings.toArray()).filter((p) => p.cropId === 'parsnip' && p.deletedAt === null);

describe('a file of records', () => {
  it('is told apart from other files', () => {
    expect(readRecords('hello')).toBe('not-records');
    expect(readRecords('{"a":1}')).toBe('not-records');
    expect(readRecords('{"app":"allotment-planner","schemaVersion":1}')).toBe('backup');
    expect(readRecords(JSON.stringify({ ...contents, version: 2 }))).toBe('newer');
  });

  it('is refused whole when one record in it is wrong', () => {
    const [first] = contents.plantings;
    const bad = { ...first, actual: { sowDirect: 'in spring' } };
    expect(readRecords(JSON.stringify({ ...contents, plantings: [bad] }))).toBe('damaged');
    const line = { bed: 'Bed 1', date: '2026-07-01', kind: 'covered' };
    expect(readRecords(JSON.stringify({ ...contents, ledger: [line] }))).toBe('damaged');
  });
});

it('knows a variety that was filed under the wrong crop when the file was made', () => {
  const [entry] = contents.plantings;
  const old = { ...entry, cropId: 'calabrese', methodId: 'plants', varietyName: 'Tenderette' };
  expect(readRecords(JSON.stringify({ ...contents, plantings: [old] }))).toMatchObject({
    plantings: [{ cropId: 'summer-sprouting-broccoli', varietyId: 'tenderette' }],
  });
});

describe('adding records', () => {
  it('fills in what a crop on the plot lacks, and keeps what was entered', async () => {
    const store = await starter();
    const { db } = store;
    await save(store);
    const rows = await parsnips(db);
    expect(rows).toHaveLength(1);
    // Its own sowing date stays. The guess that it is keeps its mark.
    expect(rows[0]).toMatchObject({
      actual: { sowDirect: '2026-04-15', firstHarvest: '2026-11-10' },
      region: { y: 40, h: 30 },
      varietyName: 'Gladiator',
      needsConfirm: true,
    });
    expect(rows[0]?.notes).toMatch(/^Already growing.* One row\.$/);
  });

  it('leaves a place and dates that the user gave', async () => {
    const store = await starter();
    const { db, repo } = store;
    const [row] = await parsnips(db);
    const region = { type: 'rect' as const, x: 0, y: 0, w: 100, h: 100 };
    const actual = { sowDirect: '2026-05-01', firstHarvest: '2026-12-01' };
    await repo.update('plantings', row?.id ?? '', { region, actual, needsConfirm: undefined });
    await save(store);
    expect((await parsnips(db))[0]).toMatchObject({ region, actual });
  });

  it('does not bring back to life what the user has cleared', async () => {
    const store = await starter();
    const { db, repo } = store;
    const [row] = await parsnips(db);
    const actual = { sowDirect: '2026-04-15', clear: '2026-12-01' };
    await repo.update('plantings', row?.id ?? '', { actual });
    await save(store);
    expect((await parsnips(db))[0]?.actual).toEqual(actual);
  });

  it('finds nothing left to do the second time', async () => {
    const store = await starter();
    const { db } = store;
    await save(store);
    expect((await plan(db)).map((item) => item.state)).toEqual(Array(7).fill('known'));
  });

  it('puts dates to a crop of which only the year was known', async () => {
    const store = await starter();
    const { db, repo } = store;
    const bed = (await db.beds.toArray()).find((b) => b.name === 'Bed 5');
    await repo.add('plantings', {
      plotId: bed?.plotId ?? '',
      bedId: bed?.id ?? null,
      cropId: 'courgette',
      methodId: 'indoor-sow',
      layout: 'block',
      seasonYear: 2026,
      plan: {},
      actual: { clear: '2026-10-31' },
      seed: 1,
    });
    await save(store);
    const courgettes = (await db.plantings.toArray()).filter((p) => p.cropId === 'courgette');
    expect(courgettes.map((p) => [p.varietyName, p.actual.clear])).toEqual([
      ['Romanesco', '2026-10-10'],
      ['Defender', '2026-10-10'],
    ]);
  });

  it('sets the cover of a bed, and changes the map', async () => {
    const store = await starter();
    const { db } = store;
    await save(store);
    expect((await db.beds.toArray()).find((b) => b.name === 'Bed 6')?.cover).toBe('mesh');
    const hedges = (await db.areas.toArray()).filter((a) => a.deletedAt === null);
    expect(hedges.map((a) => a.name)).not.toContain('Hedge (south-east corner)');
    expect((await db.structures.toArray()).map((s) => s.name)).toContain('Compost');
  });

  it('is taken back in one step', async () => {
    const store = await starter();
    const { db, repo } = store;
    const stateOf = async () =>
      Promise.all(
        (['beds', 'plantings', 'amendments', 'areas', 'structures'] as const).map(async (table) =>
          (await db.table(table).toArray())
            .filter((r) => r.deletedAt === null)
            .map(({ updatedAt, rev, ...row }) => row),
        ),
      );
    const before = await stateOf();
    const { historyId } = await save(store);
    expect(await stateOf()).not.toEqual(before);
    expect(await repo.undo({ historyId: historyId ?? 0 })).toMatchObject({ ok: true });
    expect(await stateOf()).toEqual(before);
  });

  it('says which beds and crops it cannot place', async () => {
    const { db } = await starter();
    const [first] = contents.plantings;
    const plantings = [
      { ...first, bed: 'Bed 77' },
      { ...first, cropId: 'triffid' },
    ];
    const items = await plan(db, fileOf({ plantings, ledger: [], gone: [], structures: [] }));
    expect(items).toMatchObject([
      { state: 'stuck', why: 'no-bed' },
      { state: 'stuck', why: 'no-crop' },
    ]);
  });

  it('trims a place to a bed that is smaller by now', async () => {
    const store = await starter();
    const { db, repo } = store;
    const bed = (await db.beds.toArray()).find((b) => b.name === 'Bed 1');
    const shape = { type: 'rect' as const, x: 0, y: 370, w: 200, h: 120 };
    await repo.update('beds', bed?.id ?? '', { shape });
    await save(store);
    expect((await parsnips(db))[0]?.region).toMatchObject({ w: 200 });
  });

  it('is put in words to check', async () => {
    const { db } = await starter();
    const items = await plan(db);
    const words = items.map((item) => `${itemTitle(item)}: ${itemDetail(item, TODAY)}`);
    expect(words).toEqual([
      'Hedge (south-east corner): Taken off the map.',
      'Compost: New on the map, about 1.2 × 1.2 m.',
      'Parsnip: In the app already. This adds its place in the bed, dates and a note. Sown about mid Mar 2026, picked from about early Nov 2026. One row.',
      'Courgette ‘Romanesco’: Planted about early Jun 2026, cleared about early Oct 2026.',
      'Courgette ‘Defender’: Planted about early Jun 2026, cleared about early Oct 2026.',
      expect.stringContaining('About early Nov 2026.'),
      expect.stringContaining('About early Jul 2026.'),
    ]);
  });
});

describe('telling records apart', () => {
  type Dates = Planting['actual'];
  const courgette = (actual: Dates, over: object = {}) => ({
    bed: 'Bed 5',
    cropId: 'courgette',
    methodId: 'plants',
    layout: 'rows',
    seasonYear: 2026,
    actual,
    ...over,
  });
  const only = (over: object) =>
    fileOf({ plantings: [], ledger: [], gone: [], structures: [], ...over });
  const early = { plantOut: '2026-04-01', clear: '2026-06-20' };
  const late = { plantOut: '2026-07-20' };

  async function bedNamed(db: AllotmentDb, name: string) {
    const bed = (await db.beds.toArray()).find((b) => b.name === name);
    if (!bed) throw new Error(name);
    return bed;
  }
  async function plant({ db, repo }: Store, actual: Dates, over: Partial<Planting> = {}) {
    const bed = await bedNamed(db, 'Bed 5');
    const { result } = await repo.add('plantings', {
      plotId: bed.plotId,
      bedId: bed.id,
      cropId: 'courgette',
      methodId: 'plants',
      layout: 'rows',
      seasonYear: 2026,
      plan: {},
      actual,
      seed: 1,
      ...over,
    });
    return result;
  }
  const courgettes = async ({ db }: Store) =>
    (await db.plantings.toArray()).filter((p) => p.cropId === 'courgette' && !p.deletedAt);

  it('keeps two sowings apart by their dates, and asks', async () => {
    const store = await starter();
    await plant(store, { plantOut: '2026-08-01' });
    const file = only({ plantings: [courgette(early)] });
    expect(await plan(store.db, file)).toMatchObject([{ state: 'change', isDoubtful: true }]);
    await save(store, file, ['planting-0']);
    expect((await courgettes(store)).map((p) => p.actual)).toEqual([
      { plantOut: '2026-08-01' },
      early,
    ]);
  });

  it('adds only the second of two sowings, and then the first', async () => {
    const store = await starter();
    const file = only({ plantings: [courgette(early), courgette(late)] });
    await save(store, file, ['planting-1']);
    expect((await plan(store.db, file)).map((i) => i.state)).toEqual(['change', 'known']);
    await save(store, file, ['planting-0']);
    expect((await courgettes(store)).map((p) => p.actual)).toEqual([late, early]);
    expect((await plan(store.db, file)).map((i) => i.state)).toEqual(['known', 'known']);
  });

  it('gives a named crop its own row, whatever comes first in the file', async () => {
    const store = await starter();
    await plant(store, late, { varietyName: 'Romanesco' });
    const plantings = [courgette(late), courgette(late, { varietyName: 'Romanesco' })];
    const states = (await plan(store.db, only({ plantings }))).map((i) => i.state);
    expect(states).toEqual(['change', 'known']);
  });

  it('never writes dates that are out of order', async () => {
    const store = await starter();
    await plant(store, { sowIndoors: '2026-07-01' });
    const file = only({ plantings: [courgette(early)] });
    expect(await plan(store.db, file)).toMatchObject([{ isDoubtful: true, change: { op: 'add' } }]);
  });

  it('keeps the end of a crop of which only the year was known', async () => {
    const store = await starter();
    const yearOnly = { clear: '2026-10-31' };
    await plant(store, yearOnly);
    expect(await plan(store.db, only({ plantings: [courgette({})] }))).toMatchObject([
      { state: 'known' },
    ]);
    await save(store, only({ plantings: [courgette(late)] }));
    expect((await courgettes(store)).map((p) => p.actual)).toEqual([{ ...late, ...yearOnly }]);
  });

  it('says that a crop failed, and that its dates are a guess', async () => {
    const store = await starter();
    await plant(store, {});
    const file = only({ plantings: [courgette(late, { failed: true, needsConfirm: true })] });
    await save(store, file);
    expect(await courgettes(store)).toMatchObject([
      { actual: late, failed: true, needsConfirm: true },
    ]);
  });

  it('knows a crop that stays by its bed, whatever the year', async () => {
    const { db } = await starter();
    const rhubarb = {
      bed: 'Rhubarb bed',
      cropId: 'rhubarb',
      methodId: 'crowns',
      layout: 'block',
      seasonYear: 2024,
      actual: { plantOut: '2024-01-10' },
    };
    const [item] = await plan(db, only({ plantings: [rhubarb] }));
    expect(item?.state === 'change' && item.change.op).not.toBe('add');
  });

  const berries = (actual: Dates, over: object = {}) => ({
    bed: 'Strawberry bed',
    cropId: 'strawberry',
    methodId: 'plants',
    layout: 'rows',
    seasonYear: 2026,
    actual,
    ...over,
  });

  it('does not put an end to a crop that has been there since nobody knows when', async () => {
    const { db } = await starter();
    const old = { plantOut: '2020-03-10', clear: '2024-11-01' };
    const clump = berries(old, { bed: 'Rhubarb bed', cropId: 'rhubarb' });
    expect(await plan(db, only({ plantings: [clump] }))).toMatchObject([
      { isDoubtful: true, change: { op: 'add' } },
    ]);
  });

  it('keeps a new patch apart from the old one that made way for it', async () => {
    const store = await starter();
    const { db, repo } = store;
    const rows = async () =>
      (await db.plantings.toArray()).filter((p) => p.cropId === 'strawberry' && !p.deletedAt);
    const [old] = await rows();
    const over = { plantOut: '2022-04-01', clear: '2025-09-01' };
    await repo.update('plantings', old?.id ?? '', { actual: over });
    const file = only({
      plantings: [berries(over), berries({ plantOut: '2026-04-01' }, { plantCount: 20 })],
    });
    expect((await plan(db, file)).map((i) => i.state)).toEqual(['known', 'change']);
    await save(store, file, ['planting-1']);
    expect((await rows()).map((p) => [p.actual, p.plantCount])).toEqual([
      [over, undefined],
      [{ plantOut: '2026-04-01' }, 20],
    ]);
  });

  it('adds the new patch once when the old one is left out', async () => {
    const store = await starter();
    const [standing] = (await store.db.plantings.toArray()).filter(
      (p) => p.cropId === 'strawberry',
    );
    await store.repo.remove('plantings', standing?.id ?? '');
    const old = berries({ plantOut: '2022-04-01', clear: '2025-09-01' });
    const file = only({ plantings: [old, berries({ plantOut: '2026-04-01' })] });
    await save(store, file, ['planting-1']);
    expect((await plan(store.db, file)).map((i) => i.state)).toEqual(['change', 'known']);
  });

  it.each<[string, Partial<Planting>, Dates, object]>([
    ['standing', {}, { plantOut: '2022-04-10', clear: '2025-09-01' }, {}],
    ['undated', { actual: {} }, { plantOut: '2020-03-10' }, { failed: true }],
    ['later', { actual: { plantOut: '2026-04-10' } }, { plantOut: '2022-04-10' }, { failed: true }],
    [
      'planned',
      { actual: {}, plan: { plantOut: { from: '2027-04-01', to: '2027-04-14' } } },
      { plantOut: '2022-04-10', clear: '2025-09-01' },
      {},
    ],
    [
      'failed',
      { actual: { plantOut: '2022-04-10' }, failed: true },
      { plantOut: '2026-04-10' },
      { plantCount: 12 },
    ],
  ])('does not mix a %s patch with another that is over', async (_, onPlot, inFile, over) => {
    const { db, repo } = await starter();
    const row = (await db.plantings.toArray()).find((p) => p.cropId === 'strawberry');
    await repo.update('plantings', row?.id ?? '', onPlot);
    expect(await plan(db, only({ plantings: [berries(inFile, over)] }))).toMatchObject([
      { isDoubtful: true, change: { op: 'add' } },
    ]);
  });

  it('tells two patches of one crop apart by where they are', async () => {
    const store = await starter();
    const at = (x: number) => ({ region: { type: 'rect', x, y: 0, w: 140, h: 120 } });
    const file = only({ plantings: [courgette(late, at(0)), courgette(late, at(160))] });
    await save(store, file, ['planting-1']);
    expect((await plan(store.db, file)).map((i) => i.state)).toEqual(['change', 'known']);
    await save(store, file, ['planting-0']);
    expect((await courgettes(store)).map((p) => p.region)).toMatchObject([{ x: 160 }, { x: 0 }]);
  });

  it('leaves the place of crops that grow among each other', async () => {
    const store = await starter();
    const host = await plant(store, late);
    await plant(store, {}, { cropId: 'sweetcorn', methodId: 'indoor-sow', hostId: host.id });
    const region = { type: 'rect', x: 0, y: 0, w: 50, h: 50 };
    const [item] = await plan(store.db, only({ plantings: [courgette(late, { region })] }));
    expect(item?.state).toBe('known');
  });

  it('asks about work that was done some time before or after', async () => {
    const { db, repo } = await starter();
    const { id: bedId } = await bedNamed(db, 'Bed 5');
    const { result } = await repo.add('amendments', { bedId, date: '2026-07-10', kind: 'manure' });
    const ledger = [{ bed: 'Bed 5', date: '2026-11-01', kind: 'manure', fresh: true }];
    const file = only({ ledger });
    const [item] = await plan(db, file);
    expect(item).toMatchObject({ state: 'change', isDoubtful: true });
    expect(item && itemDetail(item, TODAY)).toContain('Fresh. About early Nov 2026.');
    await repo.update('amendments', result.id, { date: '2026-10-20' });
    expect(await plan(db, file)).toMatchObject([{ state: 'known' }]);
  });

  it('refuses a file in which a thing is both there and gone', () => {
    const areas = [
      { ...contents.structures[0], name: `${contents.gone[0]?.name} `, kind: 'hedge' },
    ];
    expect(readRecords(JSON.stringify({ ...contents, areas }))).toBe('damaged');
  });

  it('says so when the plot was rearranged and something is in the way', async () => {
    const { db, repo } = await starter();
    const { id } = await bedNamed(db, 'Bed 9');
    const shape = { type: 'rect' as const, x: 1200, y: 700, w: 300, h: 120, rotationDeg: 90 };
    await repo.update('beds', id, { shape });
    const file = only({ structures: contents.structures });
    const [item] = await plan(db, file);
    expect(item).toMatchObject({ standsOn: 'Bed 9', change: { data: { needsConfirm: true } } });
    const [plot] = await db.plots.toArray();
    await repo.update('plots', plot?.id ?? '', { widthCm: 1400 });
    expect(await plan(db, file)).toMatchObject([{ standsOn: null }]);
  });

  it('asks when the user has drawn one of that kind elsewhere', async () => {
    const { db, repo } = await starter();
    const [plot] = await db.plots.toArray();
    const shape = { type: 'rect' as const, x: 1250, y: 300, w: 90, h: 90 };
    const heap = { plotId: plot?.id ?? '', name: 'Heap', kind: 'compost' as const, shape, z: 9 };
    await repo.add('structures', heap);
    expect(await plan(db, only({ structures: contents.structures }))).toMatchObject([
      { state: 'change', isDoubtful: true },
    ]);
  });

  it('adds nothing twice when the button is pressed twice', async () => {
    const store = await starter();
    const file = only({ plantings: [courgette(late)] });
    const keys = new Set(['planting-0']);
    const press = () => addRecords(file, keys, builtInCatalogue.crop, store);
    const counts = (await Promise.all([press(), press()])).map((r) => r.count);
    expect(counts).toEqual([1, 0]);
    expect(await courgettes(store)).toHaveLength(1);
  });

  it('is not taken back from under a harvest', async () => {
    const store = await starter();
    await save(store, only({ plantings: [courgette(late)] }));
    const [row] = await courgettes(store);
    const { result } = await store.repo.add('harvests', {
      plantingId: row?.id,
      date: '2026-09-01',
      quantity: { kind: 'count', n: 2 },
    });
    expect(await takeBackRecords(store)).toBe('in-use');
    await store.repo.remove('harvests', result.id);
    expect(await takeBackRecords(store)).toBe('done');
    expect(await courgettes(store)).toEqual([]);
  });
});
