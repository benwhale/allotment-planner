import { beforeEach, expect, it } from 'vitest';
import { db, repo } from '@/db';
import { type Draft, drafting } from '@/domain/suggest';
import type { Bed, GrowItem } from '@/domain/types';
import { aBed, aPlot } from '@/test/db';
import { inputFor, list, placements, plot, SEASON } from '@/test/drafting';
import { tweaksOf } from './tweaks';

let beds: Bed[];

beforeEach(async () => {
  await db.delete();
  await db.open();
  const { result: ground } = await repo.add('plots', aPlot());
  const shape = { type: 'rect', x: 400, y: 0, w: 300, h: 120 } as const;
  beds = [
    (await repo.add('beds', aBed(ground.id, { name: 'Bed 1', shape: { ...shape, x: 0 } }))).result,
    (await repo.add('beds', aBed(ground.id, { name: 'Bed 2', shape }))).result,
  ];
});

const live = <Row extends { deletedAt: number | null }>(rows: Row[]) =>
  rows.filter(({ deletedAt }) => deletedAt === null);
const items = async (): Promise<GrowItem[]> => live(await db.growItems.toArray());
const plantings = async () => live(await db.plantings.toArray());

/** The page as it is now. */
async function open() {
  const records = plot({ beds, plantings: await plantings() });
  const input = inputFor(await items(), records);
  const page = Object.assign(drafting(input), { input });
  return { draft: page.draft, movesFor: page.movesFor, tweaks: tweaksOf(page) };
}
const the = (draft: Draft, cropId: string) => {
  const all = [...placements(draft), ...draft.unplaced, ...draft.leftOut];
  const found = all.find(({ crop }) => crop.id === cropId);
  if (!found) throw new Error(`No ${cropId}`);
  return found;
};
const placeOf = async (cropId: string) =>
  (await items()).find((item) => item.cropId === cropId)?.place;

async function begin(...wanted: Parameters<typeof list>) {
  for (const { id: _, createdAt, updatedAt, deletedAt, rev, ...item } of list(...wanted)) {
    await repo.add('growItems', { ...item, plotId: beds[0]?.plotId ?? '' });
  }
  await (await open()).tweaks.begin();
}

it('begins with a place for each crop, and plans nothing', async () => {
  await begin('leek', 'carrot');
  expect((await items()).every(({ place }) => place?.seasonYear === SEASON)).toBe(true);
  expect(await plantings()).toEqual([]);
});

it('moves a crop, which then stays through another draft, and can be let go again', async () => {
  await begin('leek', 'carrot');
  let page = await open();
  const [move] = page.movesFor(the(page.draft, 'leek').item.id);
  if (!move) throw new Error('There is another bed');
  await page.tweaks.move(the(page.draft, 'leek'), move);
  expect(await placeOf('leek')).toMatchObject({ bedId: move.bed.id, kept: true });
  await (await open()).tweaks.tryAnother();
  expect(await placeOf('leek')).toMatchObject({ bedId: move.bed.id, kept: true });
  page = await open();
  await page.tweaks.lock(the(page.draft, 'leek'), false);
  expect(await placeOf('leek')).not.toHaveProperty('kept');
});

it('makes a crop larger', async () => {
  await begin('leek');
  const { draft, tweaks } = await open();
  await tweaks.resize(the(draft, 'leek'), 'lots');
  expect(await placeOf('leek')).toMatchObject({ from: 0, to: 12 });
});

it('leaves all as it is when there is no room for more', async () => {
  await begin('winter-squash', ['sweetcorn', { amount: 'lots' }], ['tomato', { amount: 'little' }]);
  const { draft, tweaks } = await open();
  expect(draft.unplaced).toEqual([]);
  const before = await items();
  await tweaks.resize(the(draft, 'tomato'), 'lots');
  expect(await items()).toEqual(before);
});

it('goes by what is stored when the page has not heard of the last change yet', async () => {
  await begin('leek', 'carrot');
  const { draft, tweaks } = await open();
  const leek = the(draft, 'leek');
  // All at once, from the same page.
  await Promise.all([tweaks.resize(leek, 'lots'), tweaks.lock(leek, true)]);
  expect(await placeOf('leek')).toMatchObject({ from: 0, to: 12, kept: true });
});

it('uses a crop where it has just been moved to', async () => {
  await begin('leek', 'carrot');
  const { draft, movesFor, tweaks } = await open();
  const [move] = movesFor(the(draft, 'carrot').item.id).filter(({ place }) => place);
  if (!move) throw new Error('There is another bed');
  await Promise.all([
    tweaks.move(the(draft, 'carrot'), move),
    tweaks.resize(the(draft, 'carrot'), 'little'),
    tweaks.use(placements(draft), 'Your plan'),
  ]);
  const rows = await plantings();
  expect(rows).toHaveLength(2);
  expect(rows.find(({ cropId }) => cropId === 'carrot')?.bedId).toBe(move.bed.id);
});

it('lets go of a bed that is gone, also when the crop was kept there', async () => {
  await begin('leek');
  let page = await open();
  await page.tweaks.lock(the(page.draft, 'leek'), true);
  const gone = beds.find(({ id }) => id === the(page.draft, 'leek').item.place?.bedId);
  beds = beds.filter((bed) => bed !== gone);
  page = await open();
  await page.tweaks.resize(the(page.draft, 'leek'), 'little');
  expect((await items())[0]?.amount).toBe('little');
  expect(await placeOf('leek')).toMatchObject({ bedId: beds[0]?.id });

  await repo.update('growItems', the(page.draft, 'leek').item.id, {
    place: { seasonYear: SEASON, bedId: gone?.id ?? '', from: 0, to: 6, kept: true },
  });
  page = await open();
  await page.tweaks.setMustHave(the(page.draft, 'leek'), true);
  expect(await placeOf('leek')).toMatchObject({ bedId: beds[0]?.id });
});

it('leaves a crop out and puts it back', async () => {
  await begin('leek', 'carrot');
  let page = await open();
  await page.tweaks.leaveOut(the(page.draft, 'leek'));
  page = await open();
  expect(page.draft.leftOut.map(({ crop }) => crop.id)).toEqual(['leek']);
  expect(await placeOf('leek')).toBeUndefined();
  await page.tweaks.putBack(the(page.draft, 'leek'));
  expect((await open()).draft.leftOut).toEqual([]);
  expect(await placeOf('leek')).toBeDefined();
});

it('gives a must a place before the others', async () => {
  const lots = { amount: 'lots' as const };
  await begin(['winter-squash', lots], ['sweetcorn', lots], ['potato-maincrop', lots]);
  const page = await open();
  const [left] = page.draft.unplaced;
  if (!left) throw new Error('There is room for two of them');
  await page.tweaks.setMustHave(left, true);
  const { draft } = await open();
  expect(placements(draft).map(({ item }) => item.id)).toContain(left.item.id);
  expect(draft.unplaced).toHaveLength(1);
});

it('turns the draft into plans once, linked to the list, which one undo takes back', async () => {
  await begin('leek', ['radish', { amount: 'little', succession: true }]);
  const drafted = await items();
  const { draft, tweaks } = await open();
  await tweaks.use(placements(draft), 'Your plan');
  // A second press, before the page has heard of the first.
  await tweaks.use(placements(draft), 'Your plan');
  const rows = await plantings();
  const [leeks, radishes] = ['leek', 'radish'].map((id) => rows.filter((r) => r.cropId === id));
  expect(leeks).toHaveLength(1);
  expect(leeks?.[0]).not.toHaveProperty('successionGroupId');
  expect(radishes?.length).toBeGreaterThan(1);
  expect(new Set(radishes?.map((row) => row.successionGroupId)).size).toBe(1);
  expect(radishes?.map((row) => row.successionIndex).sort()).toEqual(radishes?.map((_, i) => i));
  const wanted = new Set((await items()).map(({ id }) => id));
  expect(rows.every((row) => wanted.has(row.growItemId ?? ''))).toBe(true);
  expect((await items()).some(({ place }) => place)).toBe(false);

  const steps = (await db.editHistory.toArray()).filter(({ label }) => label === 'Your plan');
  for (const { id } of steps.reverse()) await repo.undo({ historyId: id as number });
  expect(await plantings()).toEqual([]);
  expect((await items()).map(({ place }) => place)).toEqual(drafted.map(({ place }) => place));
});
