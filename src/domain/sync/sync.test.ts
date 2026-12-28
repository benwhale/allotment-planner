import { describe, expect, it } from 'vitest';
import { mergeRow, restoreLost, type SyncedRow } from '.';

const base: SyncedRow = {
  id: 'a',
  createdAt: 0,
  updatedAt: 10,
  deletedAt: null,
  rev: 1,
  name: 'Bed 1',
  z: 0,
  soil: 'loam',
};
const edited = (at: number, over: Record<string, unknown>): SyncedRow => ({
  ...base,
  rev: 2,
  updatedAt: at,
  ...over,
});

describe('mergeRow', () => {
  it('takes the only side that changed', () => {
    const theirs = edited(20, { name: 'Theirs' });
    const mine = edited(20, { name: 'Mine' });
    expect(mergeRow('beds', base, base, theirs)).toEqual({ row: theirs, lost: null });
    expect(mergeRow('beds', base, mine, base)).toEqual({ row: mine, lost: null });
    expect(mergeRow('beds', undefined, undefined, theirs)).toEqual({ row: theirs, lost: null });
  });

  it('keeps changes to different fields of a thing that stays', () => {
    const { row, lost } = mergeRow(
      'beds',
      base,
      edited(30, { name: 'Mine' }),
      edited(20, { soil: 'clay' }),
    );
    expect(row).toMatchObject({ name: 'Mine', soil: 'clay' });
    expect(lost).toBeNull();
  });

  it('gives the same field to the later change, and sets the other aside', () => {
    const early = edited(20, { name: 'Early', soil: 'clay' });
    const late = edited(30, { name: 'Late' });
    for (const [mine, theirs] of [
      [early, late],
      [late, early],
    ] as const) {
      const { row, lost } = mergeRow('beds', base, mine, theirs);
      expect(row).toMatchObject({ name: 'Late', soil: 'clay' });
      expect(lost).toEqual({ keys: ['name'], values: { name: 'Early' } });
    }
  });

  it('never mixes fields that belong together', () => {
    const crop = { ...base, cropId: 'leek', varietyId: 'musselburgh', methodId: 'module' };
    const mine = { ...crop, rev: 2, updatedAt: 30, cropId: 'carrot', varietyId: undefined };
    const theirs = { ...crop, rev: 2, updatedAt: 20, methodId: 'direct', notes: 'x' };
    const { row, lost } = mergeRow('plantings', crop, mine, theirs);
    expect(row).toMatchObject({ cropId: 'carrot', methodId: 'module', notes: 'x' });
    expect(lost?.keys).toEqual(expect.arrayContaining(['cropId', 'methodId']));
    expect(lost && restoreLost(row, lost)).toMatchObject({ cropId: 'leek', methodId: 'direct' });
  });

  it('keeps the steps of a crop that were logged on both', () => {
    const crop = { ...base, actual: { sow: '2027-03-01' } };
    const mine = {
      ...crop,
      rev: 2,
      updatedAt: 30,
      actual: { ...crop.actual, plantOut: '2027-05-01' },
    };
    const theirs = { ...crop, rev: 2, updatedAt: 20, actual: { sow: '2027-03-02' } };
    const { row, lost } = mergeRow('plantings', crop, mine, theirs);
    expect(row.actual).toEqual({ sow: '2027-03-02', plantOut: '2027-05-01' });
    expect(lost).toBeNull();
  });

  it.each([
    [{ cropId: 'garlic', methodId: 'sets' }, { start: '2027-10-01' }],
    [{ methodId: 'sets', start: '2027-10-01' }, { seasonYear: 2028 }],
    [{ methodId: 'direct-sow' }, { plan: { sowIndoors: 1 } }],
  ])('takes a crop, its way of growing and its dates from one device: %o and %o', (a, b) => {
    const item = { ...base, cropId: 'leek', methodId: 'plants', seasonYear: 2027, plan: {} };
    const mine = { ...item, rev: 2, updatedAt: 20, ...a };
    const theirs = { ...item, rev: 2, updatedAt: 30, ...b };
    const { row, lost } = mergeRow('growItems', item, mine, theirs);
    expect(row).toEqual(theirs);
    expect(lost && restoreLost(row, lost)).toMatchObject({ ...item, ...a, updatedAt: 30, rev: 2 });
  });

  it('keeps a failure and its cause together, and rough dates step by step', () => {
    const crop: SyncedRow = { ...base, actual: {} };
    const on = (at: number, over: Record<string, unknown>) => ({ ...edited(at, over) });
    const blight = on(20, { actual: {}, failed: true, failedWhy: { cause: 'disease' } });
    const slugs = on(30, { actual: {}, failed: true, failedWhy: { cause: 'pest' } });
    const failed = mergeRow('plantings', crop, blight, slugs);
    expect(failed.row).toMatchObject({ failed: true, failedWhy: { cause: 'pest' } });
    expect(failed.lost?.keys).toEqual(['failed', 'failedWhy']);

    const sown = on(20, {
      actual: { sowDirect: '2027-04-15' },
      about: { sowDirect: '2027-04-15' },
    });
    const picked = on(30, {
      actual: { firstHarvest: '2027-07-01' },
      about: { firstHarvest: '2027-07-01' },
    });
    const both = mergeRow('plantings', crop, sown, picked);
    expect(both.row.about).toEqual(both.row.actual);
    expect(both.lost).toBeNull();
  });

  it('takes a day as exact or rough from whoever logged it last', () => {
    const day = { sowDirect: '2027-04-15' };
    const crop: SyncedRow = { ...base, actual: {} };
    const rough = edited(20, { actual: day, about: day });
    const exact = edited(30, { actual: day });
    expect(mergeRow('plantings', crop, rough, exact).row).toEqual(exact);
    const { row, lost } = mergeRow('plantings', crop, exact, rough);
    expect(row).toEqual(exact);
    expect(lost && restoreLost(row, lost)).toMatchObject({ about: day });

    // Put right on one device, while the other one only wrote a note.
    const was: SyncedRow = { ...base, actual: day, about: day };
    const right = edited(20, { actual: day });
    const noted = edited(30, { actual: day, about: day, notes: 'x' });
    const merged = mergeRow('plantings', was, right, noted).row;
    expect(merged).toMatchObject({ actual: day, notes: 'x' });
    expect(merged).not.toHaveProperty('about');

    // One moved the day, still roughly, and the other put the old one right. The later one says it.
    const next = { sowDirect: '2027-04-25' };
    const moved = edited(20, { actual: next, about: next });
    const sure = edited(30, { actual: day });
    const said = mergeRow('plantings', was, moved, sure);
    expect(said.row).toEqual(sure);
    expect(said.lost && restoreLost(said.row, said.lost)).toMatchObject({
      actual: next,
      about: next,
    });
    const back = mergeRow('plantings', was, edited(30, { actual: next, about: next }), right);
    expect(back.row).toMatchObject({ actual: next, about: next });
    const restored = back.lost && restoreLost(back.row, back.lost);
    expect(restored).toMatchObject({ actual: day });
    expect(restored).not.toHaveProperty('about');
  });

  it('makes a mixture a version of its own, so that it is sent', () => {
    const mine = edited(20, { soil: 'clay' });
    const theirs = edited(30, { name: 'Theirs' });
    expect(mergeRow('beds', base, mine, theirs).row).toMatchObject({ rev: 3, updatedAt: 30 });
    expect(mergeRow('beds', base, edited(20, { name: 'Mine' }), theirs).row).toEqual(theirs);
  });

  it('sets aside only the steps that lost, so that putting them back wipes no others', () => {
    const crop = { ...base, actual: { sow: '2027-03-01' } };
    const mine = { ...crop, rev: 2, updatedAt: 20, actual: { sow: '2027-03-05' } };
    const theirs = {
      ...crop,
      rev: 2,
      updatedAt: 30,
      actual: { sow: '2027-03-09', plantOut: '2027-05-01' },
    };
    const { row, lost } = mergeRow('plantings', crop, mine, theirs);
    expect(row).toEqual(theirs);
    expect(lost).toEqual({ keys: [], values: {}, entries: { actual: { sow: '2027-03-05' } } });
    expect(lost && restoreLost(row, lost).actual).toEqual({
      sow: '2027-03-05',
      plantOut: '2027-05-01',
    });
  });

  it('gives the number of plants to whoever placed them', () => {
    const crop = { ...base, bedId: 'b1', region: 'whole', plantCount: 20 };
    const mine = { ...crop, rev: 2, updatedAt: 20, region: 'half', plantCount: 10 };
    const theirs = { ...crop, rev: 2, updatedAt: 30, bedId: 'b2', region: 'there' };
    const { row, lost } = mergeRow('plantings', crop, mine, theirs);
    expect(row).toEqual(theirs);
    expect(lost?.values).toEqual({ bedId: 'b1', region: 'half', plantCount: 10 });
  });

  it('puts back a whole crop without wiping the steps that only the other had', () => {
    const mine = { ...base, updatedAt: 20, notes: 'mine', actual: { sow: '2027-03-01' } };
    const theirs = { ...base, updatedAt: 30, actual: { plantOut: '2027-05-01' } };
    const { row, lost } = mergeRow('plantings', undefined, mine, theirs);
    expect(row).toEqual(theirs);
    expect(lost && restoreLost(row, lost)).toMatchObject({
      notes: 'mine',
      actual: { sow: '2027-03-01', plantOut: '2027-05-01' },
    });
  });

  it('does not count a change that was taken back', () => {
    const undone = { ...base, rev: 3, updatedAt: 40 };
    const gone = edited(20, { deletedAt: 20 });
    expect(mergeRow('beds', base, undone, gone)).toEqual({ row: gone, lost: null });
    const theirs = edited(20, { name: 'Theirs' });
    expect(mergeRow('notes', base, undone, theirs)).toEqual({ row: theirs, lost: null });
  });

  it('removes a field that one side removed', () => {
    const noted = { ...base, notes: 'old' };
    const { notes: _, ...without } = edited(20, {});
    const { row } = mergeRow('beds', noted, edited(30, { notes: 'old', name: 'New' }), without);
    expect(row.name).toBe('New');
    expect('notes' in row).toBe(false);
  });

  it('takes a line in a log whole', () => {
    const mine = edited(30, { name: 'Mine' });
    const theirs = edited(20, { soil: 'clay' });
    const { row, lost } = mergeRow('notes', base, mine, theirs);
    expect(row).toEqual(mine);
    expect(lost?.values).toMatchObject({ soil: 'clay', name: 'Bed 1' });
  });

  it('lets the later of a deletion and a change win', () => {
    const gone = (at: number) => edited(at, { deletedAt: at });
    const kept = mergeRow('beds', base, edited(30, { name: 'Mine' }), gone(20));
    expect(kept.row.deletedAt).toBeNull();
    expect(kept.lost).toBeNull();
    const deleted = mergeRow('beds', base, edited(20, { name: 'Mine' }), gone(30));
    expect(deleted.row.deletedAt).toBe(30);
    expect(deleted.lost?.values).toMatchObject({ name: 'Mine' });
  });

  it('takes the later one whole when a mixture cannot be stored', () => {
    const mine = edited(30, { name: 'Mine' });
    const theirs = edited(20, { soil: 'clay' });
    const { row, lost } = mergeRow('beds', base, mine, theirs, () => false);
    expect(row).toEqual(mine);
    expect(lost?.values).toMatchObject({ soil: 'clay' });
  });
});
