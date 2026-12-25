import { describe, expect, it } from 'vitest';
import type { Amendment } from '@/domain/types';
import { testBed } from '@/test/growing';
import { soilOn, soilWords } from './soil';

const bed = testBed('Bed 3');
const line = (kind: Amendment['kind'], date: string, over: Partial<Amendment> = {}): Amendment => ({
  id: `${kind}:${date}`,
  bedId: bed.id,
  kind,
  date,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  ...over,
});
const on = (date: string, ...ledger: Amendment[]) => soilOn(bed, ledger, date);

describe('the soil of a bed', () => {
  it('is known by what tells most, with the month it went on', () => {
    const soil = on('2027-03-01', line('lime', '2027-02-10'), line('manure', '2026-11-15'));
    expect(soil).toMatchObject({ kind: 'manure', since: '2026-11-15' });
    expect(soil.labels).toEqual(["Manured Nov '26", "Limed Feb '27"]);
    expect(soilWords(soil)).toEqual(["Manure Nov '26", "M Nov '26", 'M']);
  });

  it('goes by the day that is shown', () => {
    const ledger = [line('compost', '2026-03-20')];
    expect(on('2026-03-19', ...ledger).kind).toBeNull();
    expect(on('2026-03-20', ...ledger).kind).toBe('compost');
    expect(on('2027-06-01', ...ledger).kind).toBeNull(); // used up by then
  });

  it('counts a mulch of compost as compost, and no other mulch', () => {
    expect(on('2026-04-01', line('mulch', '2026-03-01', { mulch: 'compost' })).kind).toBe(
      'compost',
    );
    const straw = on('2026-04-01', line('mulch', '2026-03-01', { mulch: 'straw' }));
    expect(straw).toMatchObject({ kind: null, labels: ['Straw mulch'] });
    expect(soilWords(straw)).toBeNull();
  });

  it('is a green manure for as long as that grows', () => {
    const ledger = [line('manure', '2026-03-01'), line('green-manure-sown', '2026-09-05')];
    expect(on('2026-08-01', ...ledger).kind).toBe('manure');
    expect(on('2026-10-01', ...ledger).kind).toBe('green-manure');
  });

  it('is one for a year after it was dug in, unless manure or compost went on as well', () => {
    const [sown, dugIn] = [
      line('green-manure-sown', '2025-09-10'),
      line('green-manure-dug-in', '2026-03-10'),
    ];
    const soil = on('2026-06-15', sown, dugIn);
    expect(soil).toEqual({
      kind: 'green-manure',
      since: '2026-03-10',
      labels: ["Green manure cut down Mar '26"],
    });
    expect(soilWords(soil)?.[0]).toBe("Green manure Mar '26");
    expect(on('2027-03-09', sown, dugIn).kind).toBe('green-manure');
    expect(on('2027-03-10', sown, dugIn)).toMatchObject({ kind: null, labels: [] });
    // Digging the bed over does the same.
    expect(on('2026-06-15', sown, line('dug', '2026-03-10')).kind).toBe('green-manure');
    const both = on(
      '2026-12-25',
      sown,
      dugIn,
      line('manure', '2026-11-15'),
      line('lime', '2026-02-01'),
    );
    expect(both.kind).toBe('manure');
    expect(both.labels).toEqual([
      "Manured Nov '26",
      "Limed Feb '26",
      "Green manure cut down Mar '26",
    ]);
    expect(on('2026-06-15', sown, dugIn, line('lime', '2026-02-01')).kind).toBe('green-manure');
  });

  it('remembers a feed, and a mulch of compost that is off again, for a year too', () => {
    const fed = line('fertiliser', '2026-04-01');
    expect(on('2026-04-20', fed).labels).toEqual(["Fed Apr '26"]);
    expect(on('2026-06-15', fed)).toEqual({ kind: null, since: null, labels: ["Fed Apr '26"] });
    expect(on('2027-04-01', fed).labels).toEqual([]);
    const off = [
      line('mulch', '2026-03-01', { mulch: 'compost' }),
      line('mulch-removed', '2026-05-01'),
    ];
    expect(on('2026-04-20', ...off)).toMatchObject({ kind: 'compost', labels: ['Compost mulch'] });
    expect(on('2026-06-15', ...off)).toEqual({
      kind: 'compost',
      since: '2026-03-01',
      labels: ["Compost mulch Mar '26"],
    });
  });
});
