import { beforeEach, expect, it } from 'vitest';
import { db, repo } from '@/db';
import { type Draft, drafting, helperIdeas, type Placement } from '@/domain/suggest';
import type { Bed, GrowItem } from '@/domain/types';
import { aBed, aPlot } from '@/test/db';
import { crop, grew, inputFor, list, placements, plot, SEASON } from '@/test/drafting';
import { tweaksOf } from './tweaks';
import { couldBeLarger } from './words';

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
  const ideas = helperIdeas(input, page.draft);
  return { ideas, draft: page.draft, movesFor: page.movesFor, tweaks: tweaksOf(page) };
}
const the = (draft: Draft, cropId: string) => {
  const all = [...placements(draft), ...draft.unplaced, ...draft.leftOut];
  const found = all.find((one) => one.crop.id === cropId);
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
  await tweaks.resize(the(draft, 'leek'), { amount: 'lots' });
  expect(await placeOf('leek')).toMatchObject({ from: 0, to: 12 });
});

it('makes room for all of them, when a place is from before there were so many', async () => {
  await begin('leek');
  let page = await open();
  await repo.update('growItems', the(page.draft, 'leek').item.id, { plants: 80 });
  page = await open();
  expect(couldBeLarger(the(page.draft, 'leek') as Placement)).toBe(true);
  await page.tweaks.resize(the(page.draft, 'leek'), {});
  expect(await placeOf('leek')).toMatchObject({ from: 0, to: 12 });
  page = await open();
  expect(couldBeLarger(the(page.draft, 'leek') as Placement)).toBe(false);
});

it('leaves all as it is when there is no room for more', async () => {
  await begin(
    ['winter-squash', { plants: 1 }],
    ['sweetcorn', { plants: 20 }],
    ['tomato', { plants: 2 }],
  );
  const { draft, tweaks } = await open();
  expect(draft.unplaced).toEqual([]);
  const before = await items();
  await tweaks.resize(the(draft, 'tomato'), { plants: 9 });
  expect(await items()).toEqual(before);
});

it('goes by what is stored when the page has not heard of the last change yet', async () => {
  await begin('leek', 'carrot');
  const { draft, tweaks } = await open();
  const leek = the(draft, 'leek');
  // All at once, from the same page.
  await Promise.all([tweaks.resize(leek, { amount: 'lots' }), tweaks.lock(leek, true)]);
  expect(await placeOf('leek')).toMatchObject({ from: 0, to: 12, kept: true });
});

it('uses a crop where it has just been moved to', async () => {
  await begin('leek', 'carrot');
  const { draft, movesFor, tweaks } = await open();
  const [move] = movesFor(the(draft, 'carrot').item.id).filter(({ place }) => place);
  if (!move) throw new Error('There is another bed');
  await Promise.all([
    tweaks.move(the(draft, 'carrot'), move),
    tweaks.resize(the(draft, 'carrot'), { amount: 'little' }),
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
  await page.tweaks.resize(the(page.draft, 'leek'), { amount: 'little' });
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

it('drafts a second lot of what is in a bed already, when asked to', async () => {
  await begin('leek', 'broad-bean');
  let page = await open();
  const { item } = the(page.draft, 'broad-bean');
  const beans = placements(page.draft).filter(({ crop }) => crop.id === 'broad-bean');
  await page.tweaks.use(beans, 'Broad beans');
  // That planting belongs to no entry on the list any more, as if it had been logged by hand.
  const [row] = await plantings();
  if (!row) throw new Error('It is planned');
  await repo.update('plantings', row.id, { growItemId: undefined });
  page = await open();
  expect(page.draft.already.map((one) => [one.item.id, one.bed.id])).toEqual([
    [item.id, row.bedId],
  ]);
  expect(placements(page.draft).map(({ crop }) => crop.id)).toEqual(['leek']);
  await page.tweaks.draftMore({ item, crop: crop('broad-bean') });
  page = await open();
  expect(page.draft.already).toEqual([]);
  expect(placements(page.draft).map(({ crop }) => crop.id)).toContain('broad-bean');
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

const ofCrop = async (cropId: string) => (await items()).filter((item) => item.cropId === cropId);
const onions = (bedId: string) => {
  const { id: _, createdAt, updatedAt, deletedAt, rev, ...row } = grew('onion', bedId);
  return row;
};
const plotId = () => beds[0]?.plotId ?? '';

it('changes the size of what is kept in a bed there, though another bed would suit it better', async () => {
  await begin('leek');
  const { draft, tweaks } = await open();
  await tweaks.lock(the(draft, 'leek'), true);
  const bedId = (await placeOf('leek'))?.bedId ?? '';
  // Its family has just been there.
  await repo.add('plantings', { ...onions(bedId), plotId: plotId() });
  for (const change of ['ask', 'resize'] as const) {
    for (const [amount, to] of [
      ['little', 3],
      ['lots', 12],
    ] as const) {
      const page = await open();
      const leek = the(page.draft, 'leek');
      await (change === 'ask'
        ? page.tweaks.ask(leek, { amount })
        : page.tweaks.resize(leek, { amount }));
      const place = await placeOf('leek');
      expect(place).toMatchObject({ bedId, kept: true });
      expect((place?.to ?? 0) - (place?.from ?? 0)).toBe(to);
    }
  }
});

it('refuses more of what is kept in a bed than there is room for', async () => {
  const [first] = beds;
  if (!first) throw new Error('No bed');
  beds = [first];
  await begin(['sweetcorn', { plants: 9 }], ['tomato', { plants: 2 }]);
  let page = await open();
  await page.tweaks.lock(the(page.draft, 'tomato'), true);
  const before = await ofCrop('tomato');
  expect(before[0]?.place?.kept).toBe(true);
  page = await open();
  await page.tweaks.ask(the(page.draft, 'tomato'), { plants: 9 });
  expect(await ofCrop('tomato')).toEqual(before);
});

it('lets more be asked for than there is room for, and says that it has no place', async () => {
  await begin(
    ['winter-squash', { plants: 1 }],
    ['sweetcorn', { plants: 20 }],
    ['tomato', { plants: 2 }],
  );
  const { draft, tweaks } = await open();
  await tweaks.ask(the(draft, 'tomato'), { plants: 9 });
  expect(await ofCrop('tomato')).toMatchObject([{ plants: 9 }]);
  expect(await placeOf('tomato')).toBeUndefined();
  expect(await placeOf('sweetcorn')).toBeDefined();
});

it('gives a new crop a place, and a must-have before the others', async () => {
  await begin(['sweetcorn', { amount: 'lots' }], ['winter-squash', { amount: 'lots' }]);
  let page = await open();
  await page.tweaks.list([{ crop: crop('tomato') }], plotId());
  page = await open();
  await page.tweaks.ask(the(page.draft, 'tomato'), { amount: 'lots' });
  await (await open()).tweaks.placeNew();
  expect(await placeOf('tomato')).toBeUndefined();
  page = await open();
  await page.tweaks.ask(the(page.draft, 'tomato'), { mustHave: true });
  await (await open()).tweaks.placeNew();
  expect(await placeOf('tomato')).toBeDefined();
});

it('does not take the place of one must-have for another', async () => {
  const lots = { amount: 'lots', mustHave: true } as const;
  await begin(['sweetcorn', lots], ['winter-squash', lots]);
  await (await open()).tweaks.list([{ crop: crop('potato-maincrop') }], plotId());
  const page = await open();
  await page.tweaks.ask(the(page.draft, 'potato-maincrop'), lots);
  await (await open()).tweaks.placeNew();
  expect(await placeOf('sweetcorn')).toBeDefined();
  expect(await placeOf('winter-squash')).toBeDefined();
});

it('lists a crop once however often it is tapped, and takes all of it off', async () => {
  const { tweaks } = await open();
  const leek = { crop: crop('leek') };
  await Promise.all([tweaks.list([leek], plotId()), tweaks.list([leek], plotId())]);
  expect(await ofCrop('leek')).toHaveLength(1);
  await tweaks.list([leek, { crop: crop('carrot') }], plotId());
  expect(await items()).toHaveLength(2);
  await tweaks.unlist(leek.crop, await ofCrop('leek'));
  expect(await ofCrop('leek')).toEqual([]);
});

it('plans a quick crop with the crop that it grows among, also when only that one is used', async () => {
  await begin('leek', ['radish', { plants: 30 }]);
  const { draft, tweaks } = await open();
  const radish = the(draft, 'radish') as Placement;
  expect(radish.among?.crop.id).toBe('leek');
  await tweaks.use([radish], 'Radishes');
  const rows = await plantings();
  const leek = rows.find(({ cropId }) => cropId === 'leek');
  expect(leek).toBeDefined();
  expect(rows.find(({ cropId }) => cropId === 'radish')).toMatchObject({
    hostId: leek?.id,
    bedId: leek?.bedId,
  });
});

it('takes back a plan that nobody has started, and leaves the rest of it', async () => {
  await begin('leek', 'carrot', 'garlic');
  let page = await open();
  const places = (await items()).map(({ cropId, place }) => [cropId, place?.bedId]);
  await page.tweaks.use(placements(page.draft), 'Your plan');
  const garlic = (await plantings()).find(({ cropId }) => cropId === 'garlic');
  await repo.update('plantings', garlic?.id ?? '', { actual: { plantOut: '2026-11-01' } });
  page = await open();
  await page.tweaks.reopen();
  expect((await plantings()).map(({ cropId }) => cropId)).toEqual(['garlic']);
  const now = (await items()).map(({ cropId, place }) => [cropId, place?.bedId]);
  expect(now).toEqual(places.map(([id, bed]) => (id === 'garlic' ? [id, undefined] : [id, bed])));
});

it('puts a crop that is not on the list into ground that is left', async () => {
  await begin('leek');
  const { draft, tweaks } = await open();
  const free = draft.beds.find(({ placements }) => placements.length === 0)?.bed.id ?? '';
  const window = { from: '2027-05-01', to: '2027-05-31' };
  await tweaks.addTo({ crop: crop('beetroot'), bedId: free, window, methodId: 'direct-sow' });
  expect(await placeOf('beetroot')).toMatchObject({ bedId: free, seasonYear: SEASON });
  const added = the((await open()).draft, 'beetroot') as Placement;
  expect(added.sowings[0]?.plan.sowDirect).toEqual(window);
  expect(await plantings()).toEqual([]);
});

it('sees what was sown on another phone before it takes a plan back', async () => {
  await begin('leek', ['radish', { plants: 30 }]);
  const before = await open();
  await before.tweaks.use(placements(before.draft), 'Your plan');
  const page = await open();
  const radish = (await plantings()).find(({ cropId }) => cropId === 'radish');
  expect(radish?.hostId).toBeDefined();
  await repo.update('plantings', radish?.id ?? '', { actual: { sowDirect: '2027-05-01' } });
  await page.tweaks.reopen();
  expect(await plantings()).toHaveLength(2);
});

it('gives a main crop the room of quick ones, and says which lost their place', async () => {
  await begin('rocket', 'spinach', 'kohlrabi', 'turnip', 'pak-choi', 'endive', 'lambs-lettuce');
  for (const cropId of ['potato-maincrop', 'onion']) {
    const [{ id: _, createdAt, updatedAt, deletedAt, rev, ...item }] = list([
      cropId,
      { plants: 60 },
    ]) as [GrowItem];
    await repo.add('growItems', { ...item, plotId: beds[0]?.plotId ?? '' });
  }
  await (await open()).tweaks.placeNew();
  await (await open()).tweaks.placeNew();
  expect(await placeOf('potato-maincrop')).toBeDefined();
  expect(await placeOf('onion')).toBeDefined();
});

it('does not take the size of the bed for the number that was wanted', async () => {
  await begin(['leek', { plants: 400 }]);
  const page = await open();
  await page.tweaks.use(placements(page.draft), 'Your plan');
  await (await open()).tweaks.reopen();
  expect((await items())[0]?.plants).toBe(400);
});

const isWell = (one: object) =>
  'sowings' in one && (one as Placement).sowings.every(({ fit }) => !fit.tight);

it.each([{}, { plants: 3 }])('moves basil %o aside for marigolds, in one step', async (over) => {
  await begin('tomato', ['basil', over]);
  let page = await open();
  expect(the(page.draft, 'basil')).toMatchObject({ among: { crop: { id: 'tomato' } } });
  const count = (one: object) => ('sowings' in one ? (one as Placement).sowings[0]?.fit.count : 0);
  const before = count(the(page.draft, 'basil'));
  const [idea] = page.ideas;
  expect(idea?.crop.id).toBe('french-marigold');
  if (idea) await page.tweaks.addHelper(idea);
  page = await open();
  expect(the(page.draft, 'french-marigold')).toMatchObject({ among: { crop: { id: 'tomato' } } });
  const basil = the(page.draft, 'basil');
  expect(basil).toMatchObject({ among: null });
  expect(isWell(basil)).toBe(true);
  expect(count(basil)).toBe(before);
});

it('does the same for marigolds that are listed by hand', async () => {
  await begin('tomato', 'basil');
  const [{ id: _, createdAt, updatedAt, deletedAt, rev, ...flowers } = {} as GrowItem] =
    list('french-marigold');
  await repo.add('growItems', { ...flowers, plotId: beds[0]?.plotId ?? '' });
  let page = await open();
  // Until they have a place, nothing changes for the basil.
  expect(the(page.draft, 'basil')).toMatchObject({ among: { crop: { id: 'tomato' } } });
  await page.tweaks.placeNew();
  page = await open();
  expect(the(page.draft, 'french-marigold')).toMatchObject({ among: { crop: { id: 'tomato' } } });
  expect(the(page.draft, 'basil')).toMatchObject({ among: null });
  expect(isWell(the(page.draft, 'basil'))).toBe(true);
});

it('leaves basil that its owner keeps there, and offers no marigolds then', async () => {
  await begin('tomato', 'basil');
  const page = await open();
  await page.tweaks.lock(the(page.draft, 'basil'), true);
  expect((await open()).ideas.map(({ crop: { id } }) => id)).not.toContain('french-marigold');
});
