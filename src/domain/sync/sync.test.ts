import { describe, expect, it } from 'vitest';
import { mergeRow, type SyncedRow } from '.';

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
    expect(lost?.keys).toEqual(['methodId']);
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
