import { describe, expect, it } from 'vitest';
import { StructureSchema } from '../../domain/types';
import { commandCount } from '../core/art';
import { placingOf } from '../core/sketch';
import { isPaint } from '../style';
import { buttLevel, drawStructure, type StructureKind, WALK_IN_KINDS } from './index';

const kinds = StructureSchema.shape.kind.options;
const rect = (w: number, h: number, rotationDeg = 0) =>
  ({ type: 'rect', x: 100, y: 200, w, h, rotationDeg }) as const;
const round = { type: 'circle', cx: 50, cy: 60, r: 30 } as const;
const shapeFor = (kind: StructureKind) =>
  kind === 'waterbutt' || kind === 'stump' || kind === 'tap' ? round : rect(300, 180);

describe('structures', () => {
  it.each(kinds)('%s is flat, small and drawn from the shared style', (kind) => {
    const art = drawStructure({ kind, shape: shapeFor(kind) });
    expect(art.layers.length).toBeGreaterThan(0);
    expect(commandCount(art)).toBeLessThan(120);
    expect(art.groundLayers).toBeUndefined();
    for (const layer of art.layers) {
      expect(layer.alpha).toBeUndefined();
      expect(isPaint(layer.fill ?? layer.stroke ?? '')).toBe(true);
      // The map casts the one shadow.
      expect([layer.fill, layer.stroke]).not.toContain('shadow');
      expect(layer.d).not.toMatch(/NaN|Infinity/);
    }
    expect(art).toEqual(drawStructure({ kind, shape: shapeFor(kind) }));
  });

  it('gives every built thing the key line, and a stump none', () => {
    for (const kind of kinds) {
      const keyed = drawStructure({ kind, shape: shapeFor(kind) }).layers.some((l) => l.key);
      expect([kind, keyed]).toEqual([kind, kind !== 'stump']);
    }
  });

  it('fills nothing in a structure that beds can lie inside', () => {
    for (const kind of WALK_IN_KINDS) {
      const art = drawStructure({ kind, shape: rect(300, 400) });
      expect(art.layers.filter((l) => l.fill)).toEqual([]);
      const plain = drawStructure({
        kind,
        shape: {
          type: 'polygon',
          points: [
            [0, 0],
            [300, 0],
            [0, 300],
          ],
        },
      });
      expect(plain.layers.map((l) => l.key)).toEqual([true]);
    }
  });

  it('fills no pane of anything that stands over a bed, whatever its size', () => {
    for (const kind of WALK_IN_KINDS) {
      for (const [w, h] of [
        [130, 65],
        [65, 130],
        [300, 500],
      ] as const) {
        const art = drawStructure({ kind, shape: rect(w, h) });
        expect([kind, art.layers.filter((l) => l.fill).length]).toEqual([kind, 0]);
        expect(art.layers.some((l) => l.key)).toBe(true);
      }
    }
  });

  it('is centred on its footprint, which says where it goes', () => {
    const shape = rect(240, 180, 30);
    expect(drawStructure({ kind: 'shed', shape }).box).toEqual([-120, -90, 240, 180]);
    expect(placingOf(shape)).toMatchObject({ x: 220, y: 290, rotationDeg: 30 });
    expect(placingOf(round)).toMatchObject({ x: 50, y: 60, rotationDeg: 0 });
    const corner = placingOf({
      type: 'polygon',
      points: [
        [0, 0],
        [100, 0],
        [0, 60],
      ],
    });
    expect(corner).toMatchObject({ x: 50, y: 30, form: { w: 100, h: 60, kind: 'outline' } });
  });

  it('lights the roof pitch that faces the sun, however the shed and the map are turned', () => {
    const lit = (rotationDeg: number, mapTurnDeg = 0) =>
      drawStructure({ kind: 'shed', shape: rect(240, 180, rotationDeg) }, mapTurnDeg).layers[1]?.d;
    expect(lit(0)).toContain('-90');
    expect(lit(180)).not.toBe(lit(0));
    expect(lit(0, 180)).toBe(lit(180));
    expect(lit(360)).toBe(lit(0));
  });

  it('draws a plain key-lined shape when a kind has no drawing for the footprint', () => {
    const art = drawStructure({ kind: 'shed', shape: { type: 'circle', cx: 0, cy: 0, r: 80 } });
    expect(art.layers.map((l) => l.fill ?? (l.key ? 'key' : l.stroke))).toEqual(['slate', 'key']);
  });

  it('shows how full a butt is by how far round the ring is filled', () => {
    const water = (levelL: number, mapTurnDeg = 0) =>
      drawStructure(
        { kind: 'waterbutt', shape: round, butt: { capacityL: 200, levelL } },
        mapTurnDeg,
      ).layers.filter((l) => l.fill === 'water');
    expect(water(0)).toEqual([]);
    expect(water(50)).toHaveLength(1);
    expect(water(50)[0]?.d).not.toBe(water(100)[0]?.d);
    // A quarter full runs from the top of the screen to the right, whichever way the map is turned.
    expect(water(50)[0]?.d).toMatch(/^M0 0L0 -24A24 24 0 0 1 24 0z$/);
    expect(water(50, 90)[0]?.d).toMatch(/^M0 0L-24 0A24 24 0 0 1 0 -24z$/);
    expect(buttLevel({ capacityL: 200, levelL: 500 })).toBe(1);
    expect(buttLevel(undefined)).toBeUndefined();
    const unknown = drawStructure({ kind: 'waterbutt', shape: round });
    expect(unknown.layers.some((l) => l.fill === 'plate')).toBe(false);
  });

  it('gives a row of compost bays one heap for each bay', () => {
    const heaps = (w: number) =>
      drawStructure({ kind: 'compost', shape: rect(w, 120) })
        .layers.find((l) => l.fill === 'earthDeep')
        ?.d.split('M').length;
    expect(heaps(120)).toBe(2);
    expect(heaps(360)).toBe(4);
  });
});
