import { describe, expect, it } from 'vitest';
import { at, bedsOf, grew, inputFor, list, planned, plot } from '../../test/drafting';
import { testBed } from '../../test/growing';
import type { GrowItem } from '../types';
import { drafting, type Move, withPlaces } from '.';

const lots = { amount: 'lots' as const };
const movesFor = (id: string, items: GrowItem[], records = plot()) =>
  drafting(inputFor(items, records)).movesFor(id);
const says = ({ bed, suits }: Move) => `${bed.name} ${suits}`;
/** The beds that others go to, by the id of the crop. */
const moved = (move: Move | undefined) =>
  Object.fromEntries([...(move?.moved ?? [])].map(([id, place]) => [id, place?.bedId ?? null]));

const threeBeds = ['Bed 1', 'Bed 2', 'Bed 3'].map((name, i) =>
  testBed(name, { shape: { type: 'rect', x: i * 400, y: 0, w: 300, h: 120 } }),
);

describe('the other beds for a crop', () => {
  it('come in order of how well it does there, with why', () => {
    const plantings = [grew('beetroot', 'Bed 1'), grew('parsnip', 'Bed 2'), grew('pea', 'Bed 3')];
    const items = list(['carrot', at('Bed 1', 0, 3)]);
    const moves = movesFor('carrot', items, plot({ beds: threeBeds, plantings }));
    expect(moves.map(says)).toEqual(['Bed 3 good', 'Bed 2 possible']);
    expect(moves[0]?.pros).toContainEqual({
      kind: 'rotation-clear',
      group: 'umbellifer',
      since: 2026,
    });
    expect(moves[1]?.cons[0]).toMatchObject({ level: 'caution', reasons: [{ kind: 'rotation' }] });
    expect(moves[1]).toMatchObject({ place: { bedId: 'Bed 2' }, from: expect.any(String) });
  });

  it('are all of them for one that has no place yet, and none for one that is not there', () => {
    const items = list('carrot');
    expect(movesFor('carrot', items).map(({ bed }) => bed.name)).toEqual(['Bed 1', 'Bed 2']);
    expect(movesFor('leek', items)).toEqual([]);
  });

  it('are used as they are where there is room', () => {
    const items = list(['carrot', at('Bed 1', 0, 3)], ['leek', at('Bed 2', 0, 6)]);
    const [move] = movesFor('carrot', items);
    expect(move).toMatchObject({ bed: { name: 'Bed 2' }, suits: 'good' });
    expect(move?.place?.from).toBeGreaterThanOrEqual(6);
    expect(moved(move)).toEqual({});
  });
});

describe('what makes way for a crop', () => {
  // Both want a whole bed all summer.
  const potatoes = ['potato-maincrop', { ...lots, ...at('Bed 1', 0, 12) }] as const;
  const squash = ['winter-squash', { ...lots, ...at('Bed 2', 0, 12) }] as const;

  it('goes to the bed that comes free, or to another', () => {
    const items = list([...potatoes], [...squash]);
    const [move] = movesFor('potato-maincrop', items);
    expect(move).toMatchObject({ bed: { name: 'Bed 2' }, suits: 'possible' });
    expect(moved(move)).toEqual({ 'winter-squash': 'Bed 1' });
    // With what the move says on the list, the two have swapped.
    const places = new Map([...(move?.moved ?? []), ['potato-maincrop', move?.place ?? null]]);
    const { draft } = drafting(inputFor(withPlaces(items, places), plot()));
    expect(bedsOf(draft)).toEqual({ 'potato-maincrop': 'Bed 2', 'winter-squash': 'Bed 1' });
    expect(draft.unplaced).toEqual([]);
  });

  it('is said when it would lose its place', () => {
    const corn = ['sweetcorn', { ...lots }] as const;
    const moves = movesFor('sweetcorn', list([...potatoes], [...squash], [...corn]));
    expect(moves.map(({ suits }) => suits)).toEqual(['poor', 'poor']);
    expect(moves.map(moved)).toContainEqual({ 'potato-maincrop': null });
    expect(moves.map(moved)).toContainEqual({ 'winter-squash': null });
  });

  it('is nothing that is locked, and nothing that is planned already', () => {
    const locked = list(
      [...potatoes],
      ['winter-squash', { ...lots, ...at('Bed 2', 0, 12, { kept: true }) }],
    );
    const full = { place: null, from: null, suits: 'poor' };
    expect(movesFor('potato-maincrop', locked)).toMatchObject([full]);
    const plantings = [planned('winter-squash', 'Bed 2', '2027-04-20')];
    expect(movesFor('potato-maincrop', list([...potatoes]), plot({ plantings }))).toMatchObject([
      full,
    ]);
  });

  it('is not mentioned when it stays where it is after all', () => {
    // The potatoes are over before the leeks go in.
    const items = list(
      ['potato-first-early', { ...lots, ...at('Bed 2', 0, 12) }],
      ['leek', { ...lots, ...at('Bed 1', 0, 12) }],
    );
    const [move] = movesFor('leek', items);
    expect(move?.bed.name).toBe('Bed 2');
    expect(moved(move)).toEqual({});
  });
});
