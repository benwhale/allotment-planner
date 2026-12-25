import { describe, expect, it } from 'vitest';
import { area, bounds, outline, pivot } from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import type { MapTurn } from '@/map';
import { asForm, type Corner, type Ell, ellOf, formOf, missingCorner, withMissing } from './form';
import { isSound } from './shape';

const polygon = (points: [number, number][], rotationDeg?: number): Polygon => ({
  type: 'polygon',
  points,
  ...(rotationDeg && { rotationDeg }),
});
const rect = (rotationDeg?: number): Shape => ({
  type: 'rect',
  x: 100,
  y: 200,
  w: 300,
  h: 120,
  ...(rotationDeg && { rotationDeg }),
});
const round: Shape = { type: 'circle', cx: 700, cy: 300, r: 75 };
/** 8 by 3.4 metres, without the 5 by 0.9 at its bottom right. */
const fruitBed = polygon([
  [0, 0],
  [800, 0],
  [800, 250],
  [300, 250],
  [300, 340],
  [0, 340],
]);
const corners: Corner[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const parts = (shape: Shape): Ell => {
  const found = shape.type === 'polygon' ? ellOf(shape) : null;
  if (!found) throw new Error('Not an L');
  return found;
};

describe('an L', () => {
  it('is a box with a corner missing', () => {
    expect(parts(fruitBed)).toEqual({
      box: { x: 0, y: 0, w: 800, h: 340 },
      cut: { w: 500, h: 90 },
      missing: { x: 1, y: 1 },
    });
  });

  it('is one whichever corner is missing, and whichever way its corners go round', () => {
    for (const corner of corners) {
      const other = withMissing(fruitBed, parts(fruitBed), corner, 0);
      expect(parts(other)).toEqual({ ...parts(fruitBed), missing: corner });
      expect(isSound(other.points)).toBe(true);
      expect(area(other)).toBe(area(fruitBed));
      expect(parts(polygon([...other.points].reverse())).missing).toEqual(corner);
    }
  });

  it('is told by the corner that is seen, on a map or a bed that is turned', () => {
    // Turned a quarter clockwise, what was at the bottom right is at the bottom left.
    expect(missingCorner(fruitBed, parts(fruitBed), 90)).toEqual({ x: -1, y: 1 });
    const turned = { ...fruitBed, rotationDeg: 80 };
    expect(missingCorner(turned, parts(turned), 0)).toEqual({ x: -1, y: 1 });
    for (const turn of [0, 90, 180, 270] as MapTurn[]) {
      for (const corner of corners) {
        const other = withMissing(turned, parts(turned), corner, turn);
        expect(missingCorner(other, parts(other), turn)).toEqual(corner);
        expect(other.rotationDeg).toBe(80);
      }
    }
  });

  it('is nothing with other corners', () => {
    const slanted = fruitBed.points.with(2, [790, 250]);
    expect(ellOf(polygon(slanted))).toBeNull();
    expect(ellOf(polygon(fruitBed.points.slice(0, 5)))).toBeNull();
    // A rectangle with two more corners on its sides.
    const plain = polygon([
      [0, 0],
      [150, 0],
      [300, 0],
      [300, 120],
      [150, 120],
      [0, 120],
    ]);
    expect(ellOf(plain)).toBeNull();
    expect(formOf(plain)).toBe('own');
  });
});

describe('the form of a bed', () => {
  it('is told from its outline', () => {
    expect([rect(), round, fruitBed].map(formOf)).toEqual(['rect', 'round', 'ell']);
    expect(formOf(polygon(fruitBed.points.slice(0, 5)))).toBe('own');
  });

  it('changes in the same place, turned as it was', () => {
    const turned = rect(30);
    for (const form of ['ell', 'round', 'own'] as const) {
      const next = asForm(turned, form, 0);
      if (form !== 'own') expect(formOf(next)).toBe(form);
      expect(pivot(next)).toEqual(pivot(turned));
      if (form !== 'round') expect(next).toMatchObject({ rotationDeg: 30 });
    }
  });

  it('is an L with arms half as wide as the box, on the grid, open at the bottom right', () => {
    expect(parts(asForm(rect(), 'ell', 0))).toEqual({
      box: { x: 100, y: 200, w: 300, h: 120 },
      cut: { w: 150, h: 60 },
      missing: { x: 1, y: 1 },
    });
    // The bottom right that is seen is the top right of a plot that is turned a quarter.
    expect(parts(asForm(rect(), 'ell', 90)).missing).toEqual({ x: 1, y: -1 });
    const narrow: Shape = { type: 'rect', x: 0, y: 0, w: 300, h: 20 };
    expect(parts(asForm(narrow, 'ell', 0)).cut).toEqual({ w: 150, h: 10 });
  });

  it('is a circle as wide as the box is narrow', () => {
    expect(asForm(rect(), 'round', 0)).toEqual({ type: 'circle', cx: 250, cy: 260, r: 60 });
  });

  it('is the box round it as a rectangle', () => {
    expect(asForm(fruitBed, 'rect', 0)).toEqual({ type: 'rect', x: 0, y: 0, w: 800, h: 340 });
    expect(asForm(round, 'rect', 0)).toEqual({ type: 'rect', x: 625, y: 225, w: 150, h: 150 });
    expect(asForm({ ...fruitBed, rotationDeg: 45 }, 'rect', 0)).toMatchObject({ rotationDeg: 45 });
  });

  it('keeps its outline when its corners become its own', () => {
    expect(outline(asForm(rect(30), 'own', 0))).toEqual(outline(rect(30)));
    expect(asForm(fruitBed, 'own', 0)).toEqual(fruitBed);
    const eight = asForm(round, 'own', 0) as Polygon;
    expect(eight.points).toHaveLength(8);
    expect(isSound(eight.points)).toBe(true);
    // Its sides are straight across and down, so that they line up with what is round it.
    expect(bounds(eight)).toEqual({ x: 631, y: 231, w: 138, h: 138 });
  });

  it('stays as it is when it is that already', () => {
    for (const shape of [rect(30), round, fruitBed]) {
      expect(asForm(shape, formOf(shape), 90)).toBe(shape);
    }
  });
});
