import { describe, expect, it } from 'vitest';
import { colder, leek, lettuce, rhubarb } from '@/domain/schedule/test-crops';
import type { Planting } from '@/domain/types';
import { byPhase, createJoin, type Grown, grownFrom, nameOf, phaseOf, titleOf } from './grown';
import { aBed, aGrown, aRow, growing } from './test-grown';

describe('a planting with what is known about it', () => {
  it('keeps the stored row apart from the one with harvests folded in', () => {
    const picked = {
      id: 'h1',
      plantingId: 'p1',
      date: '2027-11-02',
      quantity: { kind: 'count' as const, n: 3 },
    };
    const harvests = [{ createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, ...picked }] as const;
    const out = { actual: { sowIndoors: '2027-02-20', plantOut: '2027-06-02' } };
    const grown = aGrown('2027-11-05', leek, out, { harvests });
    expect(grown.row.actual.firstHarvest).toBeUndefined();
    expect(grown.planting.actual.firstHarvest).toBe('2027-11-02');
    expect(grown.status).toBe('harvesting');
  });

  it('is nothing when the library has lost the crop', () => {
    expect(grownFrom(aRow(leek, { cropId: 'gone' }), growing('2027-01-05'))).toBeNull();
  });

  it('uses the frosts under the bed’s cover', () => {
    const bed = { ...growing('2027-01-05').beds[0], id: 'bed', cover: 'polytunnel' as const };
    const open = aGrown('2027-01-05');
    const covered = aGrown('2027-01-05', leek, {}, { beds: [bed] });
    const lastOf = (g: typeof open) => g.ctx.frost?.lastSafe ?? '';
    expect(lastOf(covered) < lastOf(open)).toBe(true);
  });
});

describe('joining all the plantings', () => {
  const rows = [aRow(leek, { id: 'a' }), aRow(lettuce, { id: 'b' })];
  const harvest = {
    id: 'h1',
    plantingId: 'b',
    date: '2027-06-20',
    quantity: { kind: 'count' as const, n: 3 },
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 1,
  };

  it('works out again only what has changed', () => {
    const join = createJoin();
    const at = growing('2027-06-25');
    const first = join(rows, at);
    const again = (over: Parameters<typeof growing>[1] = {}, today = '2027-06-25', some = rows) =>
      // Every part of the screen reads rows of its own, so nothing is the same object.
      join(structuredClone(some), growing(today, over)).map((g) => {
        const was = first.find((f) => f.row.id === g.row.id);
        return [g.row.id, g === was];
      });
    expect(again()).toEqual([
      ['a', true],
      ['b', true],
    ]);
    const changed = [rows[0] as Planting, { ...(rows[1] as Planting), rev: 2, updatedAt: 5 }];
    expect(again({}, '2027-06-25', changed)).toEqual([
      ['a', true],
      ['b', false],
    ]);
  });

  it.each([
    ['a harvest', { harvests: [harvest] }, '2027-06-25', [true, false]],
    ['a cover', { beds: [{ ...aBed, cover: 'cloche' as const }] }, '2027-06-25', [false, false]],
    ['other frost dates', { frost: colder(7) }, '2027-06-25', [false, false]],
    ['another day', {}, '2027-06-26', [false, false]],
  ])('notices %s', (_, over, today, same) => {
    const join = createJoin();
    const first = join(rows, growing('2027-06-25'));
    const next = join(rows, growing(today, over));
    expect(next.map((g, i) => g === first[i])).toEqual(same);
    const dates = (g: Grown | null) => g?.expectation.stages;
    expect(next.map(dates)).toEqual(
      rows.map((row) => dates(grownFrom(structuredClone(row), growing(today, over)))),
    );
  });

  it('forgets what is no longer on the plot', () => {
    const join = createJoin();
    join(rows, growing('2027-06-25'));
    expect(join(rows.slice(0, 1), growing('2027-06-25')).map((g) => g.row.id)).toEqual(['a']);
  });
});

describe('now, next and past', () => {
  it('goes by whether it has been put in the ground', () => {
    const phases = [
      aGrown('2027-01-05'),
      // The time for sowing has come, but nobody has sown it.
      aGrown('2027-04-10', lettuce, {
        plan: { sowDirect: { from: '2027-04-01', to: '2027-04-20' } },
      }),
      aGrown('2027-04-10', leek, { actual: { sowIndoors: '2027-02-20' } }),
      aGrown('2027-06-10', leek, { actual: { sowIndoors: '2027-02-20', plantOut: '2027-06-02' } }),
      aGrown('2027-06-10', rhubarb, { plan: {} }),
      aGrown('2028-02-10', leek, { actual: { plantOut: '2027-06-02', clear: '2028-02-01' } }),
      aGrown('2027-06-10', leek, { failed: true }),
    ].map(phaseOf);
    expect(phases).toEqual(['next', 'next', 'next', 'now', 'now', 'past', 'past']);
  });

  it('puts what comes next first, and what went last first', () => {
    const plan = (from: string) => ({ plan: { sowDirect: { from, to: from } } });
    const all = [
      aGrown('2027-01-05', lettuce, { id: 'may', ...plan('2027-05-01') }),
      aGrown('2027-01-05', lettuce, { id: 'april', ...plan('2027-04-01') }),
      aGrown('2027-01-05', leek, {
        id: 'old',
        actual: { plantOut: '2025-06-01', clear: '2026-02-01' },
      }),
      aGrown('2027-01-05', leek, {
        id: 'new',
        actual: { plantOut: '2026-06-01', clear: '2027-01-02' },
      }),
    ];
    const { next, past } = byPhase(all);
    expect(next.map((g) => g.row.id)).toEqual(['april', 'may']);
    expect(past.map((g) => g.row.id)).toEqual(['new', 'old']);
  });
});

describe('names', () => {
  it('are written as on a plant label', () => {
    expect(titleOf(leek, 'Musselburgh')).toBe('Leek ‘Musselburgh’');
    expect(titleOf(leek, undefined)).toBe('Leek');
    // A variety that is not in the library, only written down.
    expect(nameOf(aGrown('2027-01-05', leek, { varietyName: 'Grandad’s' }))).toBe(
      'Leek ‘Grandad’s’',
    );
  });
});
