import { describe, expect, it } from 'vitest';
import { contains } from '../domain/geometry';
import type { Rect, Shape } from '../domain/types';
import { type BedMarks, marksIn } from './bed-marks';
import type { MapTurn } from './types';

const rect = (x: number, y: number, w: number, h: number, rotationDeg?: number): Rect => ({
  type: 'rect',
  x,
  y,
  w,
  h,
  ...(rotationDeg !== undefined && { rotationDeg }),
});
/** 1.2 by 3 metres, which is 30 by 75 px with the whole plot in view. */
const tall = { shape: rect(400, 200, 120, 300) };
const wide = { shape: rect(400, 200, 300, 120) };
const label = { text: 'Bed 12', short: '12', edgeCm: 5 };
const whole = { id: 'leeks', region: undefined };
const half = (id: string, nth: number, bed = tall) =>
  bed === tall
    ? { id, region: rect(0, nth * 150, 120, 150) }
    : { id, region: rect(nth * 150, 0, 150, 120) };
const marks = (
  bed: { shape: Shape },
  crops: Parameters<typeof marksIn>[2],
  { zoom = 0.25, turn = 0 as MapTurn, hasSign = false } = {},
) => marksIn(bed, label, crops, { zoom, turn, hasSign });

/** From the corner of its bed, in pixels. */
const inBed = ({ shape }: { shape: Rect }, at: { x: number; y: number } | null, zoom = 0.25) =>
  at && { x: Math.round((at.x - shape.x) * zoom), y: Math.round((at.y - shape.y) * zoom) };

/** The marks of a bed as squares from the top of it, for a bed that is taller than it is wide. */
const stack = ({ px, tiles, sign }: BedMarks, bed = tall, zoom = 0.25) =>
  [...tiles, ...(sign ? [sign] : [])]
    .map(({ y }) => (y - bed.shape.y) * zoom)
    .sort((a, b) => a - b)
    .map((middle) => [middle - px / 2, middle + px / 2] as const);

const areApart = (squares: readonly (readonly [number, number])[], from: number, to: number) =>
  squares.every(([start, end], i) => start >= (squares[i - 1]?.[1] ?? from) && end <= to);

describe('the marks in a bed', () => {
  it('leave an empty bed its whole name', () => {
    expect(marks(tall, [])).toMatchObject({ name: 'Bed 12', tiles: [], sign: null });
  });

  it('put a crop in the middle of its ground when the bed is close by', () => {
    const { name, px, tiles } = marks(tall, [half('leeks', 0), half('peas', 1)], { zoom: 1 });
    expect([name, px]).toEqual(['Bed 12', 30]);
    expect(tiles.map((tile) => [tile.id, inBed(tall, tile, 1)])).toEqual([
      ['leeks', { x: 60, y: 75 }],
      ['peas', { x: 60, y: 225 }],
    ]);
  });

  it('shorten the name to make room, with the whole plot in view', () => {
    const one = marks(tall, [whole]);
    expect(one).toMatchObject({ name: '12', px: 22 });
    // The number is read up the bed, and its plate ends at 30 px.
    expect(areApart(stack(one), 30, 75)).toBe(true);
    // Two crops are a little smaller, so that the number can stay.
    const two = marks(tall, [half('leeks', 0), half('peas', 1)]);
    expect(two).toMatchObject({ name: '12', px: 19 });
    expect(areApart(stack(two), 30, 75)).toBe(true);
    expect(two.tiles.map(({ id }) => id)).toEqual(['leeks', 'peas']);
  });

  it('shorten the name rather than leave the ground of a crop', () => {
    const eight = { ...label, text: 'Bed 8', short: '8' };
    const on = (nth: number) =>
      marksIn(tall, eight, [half('garlic', nth)], { zoom: 0.3, turn: 0, hasSign: false });
    // The bed is 90 px long, and its whole name would push the crop out of the first half.
    const [first, last] = [on(0), on(1)];
    expect(first.name).toBe('8');
    expect(inBed(tall, first.tiles[0] ?? null, 0.3)?.y).toBeLessThanOrEqual(45);
    expect(last.name).toBe('Bed 8');
    expect(inBed(tall, last.tiles[0] ?? null, 0.3)?.y).toBeGreaterThanOrEqual(45);
  });

  it('do without the name when there are more of them', () => {
    const three = marks(
      tall,
      [0, 1, 2].map((n) => ({ id: `${n}`, region: rect(0, n * 100, 120, 100) })),
    );
    expect(three).toMatchObject({ name: null, px: 22 });
    expect(areApart(stack(three), 0, 75)).toBe(true);
  });

  it('get smaller before they lie on each other', () => {
    const four = [0, 1, 2, 3].map((n) => ({ id: `${n}`, region: rect(0, n * 75, 120, 75) }));
    const squares = marks(tall, four);
    expect(squares.px).toBe(16);
    expect(areApart(stack(squares), 0, 75)).toBe(true);
    const eight = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
      id: `${n}`,
      region: rect(0, n * 37, 120, 37),
    }));
    expect(marks(tall, eight).tiles).toHaveLength(8);
  });

  it('put the sign where nothing stands yet', () => {
    const empty = marks(tall, [], { hasSign: true });
    expect(empty.name).toBe('12');
    expect(inBed(tall, empty.sign)?.x).toBe(15);
    const first = marks(tall, [half('leeks', 0)], { hasSign: true });
    const [leeks] = first.tiles;
    expect(first).toMatchObject({ name: '12', px: 19 });
    expect((first.sign?.y ?? 0) > (leeks?.y ?? 0)).toBe(true);
    const last = marks(tall, [half('leeks', 1)], { hasSign: true });
    expect((last.sign?.y ?? 0) < (last.tiles[0]?.y ?? 0)).toBe(true);
    expect(areApart(stack(last), 30, 75)).toBe(true);
  });

  it('keep the sign when there is no room for the crops beside it', () => {
    const four = [0, 1, 2, 3].map((n) => ({ id: `${n}`, region: rect(0, n * 75, 120, 75) }));
    expect(marks(tall, four, { hasSign: true })).toMatchObject({ tiles: [], name: null });
    expect(inBed(tall, marks(tall, four, { hasSign: true }).sign)).toEqual({ x: 15, y: 38 });
  });

  it('stand beside each other in a bed that is wider than it is tall', () => {
    const { name, px, tiles } = marks(wide, [half('leeks', 0, wide), half('peas', 1, wide)]);
    expect([name, px]).toEqual(['12', 19]);
    const [leeks, peas] = tiles.map((tile) => inBed(wide, tile));
    expect((leeks?.x ?? 0) - px / 2).toBeGreaterThanOrEqual(30);
    expect((peas?.x ?? 0) - (leeks?.x ?? 0)).toBeGreaterThanOrEqual(px);
    expect([leeks?.y, peas?.y]).toEqual([15, 15]);
  });

  it('go by how the map is turned, so that they keep clear of the name wherever it is', () => {
    // The top of a bed is at its right-hand side when the map is turned a quarter back.
    for (const turn of [90, 180, 270] as const) {
      const bed = turn === 180 ? tall : wide;
      const { name, px, tiles } = marks(bed, [whole], { turn });
      expect([name, px, tiles.length]).toEqual(['12', 22, 1]);
      const { x, y } = inBed(bed, tiles[0] ?? null) ?? { x: 0, y: 0 };
      const fromTop = { 90: x, 180: 75 - y, 270: 75 - x }[turn];
      expect(fromTop - px / 2).toBeGreaterThanOrEqual(30);
      expect(fromTop + px / 2).toBeLessThanOrEqual(75);
    }
  });

  it('stay inside a bed that leans, and in a round one', () => {
    const leaning = { shape: rect(400, 200, 120, 300, 20) };
    const { tiles, sign } = marks(leaning, [half('leeks', 0)], { hasSign: true });
    for (const at of [...tiles, ...(sign ? [sign] : [])]) {
      expect(contains(leaning.shape, at)).toBe(true);
    }
    const round = { shape: { type: 'circle', cx: 500, cy: 500, r: 60 } as const };
    const [tile] = marks(round, [whole]).tiles;
    expect(tile && [Math.round(tile.x), Math.round(tile.y)]).toEqual([500, 500]);
  });
});
