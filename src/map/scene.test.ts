import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { layoutWith, plantsOf } from './dev/fixtures';
import { isDeepEqual } from './equal';
import {
  buildScene,
  createSceneBuilder,
  jitter,
  mergeLooks,
  shapePath,
  withDrafts,
  withExtraNodes,
} from './scene';
import { bands, type PlantsNode, type Scene, type SceneNode } from './types';

const date = '2027-07-12';
const layout = layoutWith({
  beds: [{ shape: { type: 'rect', x: 100, y: 200, w: 300, h: 120, rotationDeg: 90 } }, {}],
  trees: [{ x: 50, y: 50 }],
  structures: [{ kind: 'stump' }],
  areas: [{ kind: 'hedge' }, { kind: 'path' }],
});
const node = (nodes: readonly SceneNode[], key: string) => nodes.find((n) => n.key === key);

describe('buildScene', () => {
  it('draws every record once, bottom band first', () => {
    const { nodes } = buildScene({ layout, date });
    const order = nodes.map((n) => bands.indexOf(n.band));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(nodes.map((n) => n.key)).size).toBe(nodes.length);
    for (const key of ['plot', 'bed:bed-0', 'bed:bed-1', 'tree:tree-0', 'area:area-1']) {
      expect(node(nodes, key)).toBeDefined();
    }
    // A stump in a hedge can be seen.
    const at = (key: string) => nodes.findIndex((n) => n.key === key);
    expect(at('area:area-0')).toBeLessThan(at('structure:structure-0'));
  });

  it('puts plants where they are in a turned bed, at their size', () => {
    const { nodes } = buildScene({
      layout,
      date,
      plants: [plantsOf({ bedId: 'bed-0', positions: [{ x: 0, y: 0 }], plantCm: 40 })],
    });
    const plants = node(nodes, 'plants:planting') as PlantsNode;
    // The corner of a bed turned a quarter clockwise is at the top right of its new outline.
    expect(plants.items[0]?.x).toBeCloseTo(310);
    expect(plants.items[0]?.y).toBeCloseTo(110);
    expect(plants.items[0]?.sizeCm).toBeGreaterThan(34);
    expect(plants.items[0]?.sizeCm).toBeLessThan(46);
  });

  it('names what grows in a bed once, and skips plants of a bed that has gone', () => {
    const { nodes } = buildScene({
      layout,
      date,
      plants: [
        plantsOf({ bedId: 'bed-1' }),
        plantsOf({ bedId: 'bed-1', plantingId: 'p2' }),
        plantsOf({ bedId: 'bed-1', plantingId: 'p3', cropName: 'Beetroot' }),
        plantsOf({ bedId: 'gone', plantingId: 'p4' }),
      ],
    });
    expect(node(nodes, 'bed:bed-1:label')).toMatchObject({ detail: 'Leek, Beetroot' });
    expect(node(nodes, 'plants:p4')).toBeUndefined();
  });

  it('knows a bed by its number when there is no room for its name', () => {
    const named = layoutWith({ beds: [{ name: 'Bed 12' }, { name: 'Rhubarb bed' }] });
    const { nodes } = buildScene({ layout: named, date });
    expect(node(nodes, 'bed:bed-0:label')).toMatchObject({ text: 'Bed 12', short: '12' });
    expect(node(nodes, 'bed:bed-1:label')).not.toHaveProperty('short');
  });

  it('does not hide the beds inside a polytunnel', () => {
    const inside = layoutWith({
      beds: [{}],
      structures: [{ kind: 'polytunnel' }, { kind: 'shed' }],
    });
    const { nodes } = buildScene({ layout: inside, date });
    expect(node(nodes, 'structure:structure-0')).toMatchObject({ fill: 'none' });
    expect(node(nodes, 'structure:structure-0:cover')).toMatchObject({ opacity: 0.25 });
    expect(node(nodes, 'structure:structure-1')).toMatchObject({ fill: 'var(--map-timber)' });
  });

  it('gives the same drawing every time', () => {
    const input = { layout, date, plants: [plantsOf({ bedId: 'bed-1' })] };
    expect(buildScene(input)).toEqual(buildScene(input));
    const spread = Array.from({ length: 200 }, (_, n) => jitter(12, n));
    expect(Math.min(...spread)).toBeLessThan(0.1);
    expect(Math.max(...spread)).toBeGreaterThan(0.9);
  });
});

describe('looks', () => {
  it('are joined: later sources win field by field, and words add up', () => {
    const merged = mergeLooks([
      {
        beds: { a: { moisture: 'fine', manured: true, spoken: ['onions'] } },
        plants: [plantsOf()],
      },
      { beds: { a: { moisture: 'today', spoken: ['water today'] }, b: { weedy: true } } },
      {},
    ]);
    expect(merged.bedLooks).toEqual({
      a: { moisture: 'today', manured: true, spoken: ['onions', 'water today'] },
      b: { weedy: true },
    });
    expect(merged.plants).toHaveLength(1);
  });
});

describe('extra nodes', () => {
  it('slot into their band, and replace a node with the same key', () => {
    const { nodes } = buildScene({ layout, date });
    const extra: SceneNode[] = [
      { key: 'zone', band: 'zones', type: 'path', d: 'M0 0' },
      { key: 'bed:bed-0:label', band: 'labels', type: 'path', d: 'M1 1' },
    ];
    const all = withExtraNodes(nodes, extra);
    expect(all).toHaveLength(nodes.length + 1);
    expect(node(all, 'bed:bed-0:label')).toMatchObject({ d: 'M1 1' });
    const zone = all.findIndex((n) => n.key === 'zone');
    expect(all[zone - 1]?.band).toBe('trees');
    expect(all[zone + 1]?.band).toBe('labels');
    expect(withExtraNodes(nodes, [])).toBe(nodes);
  });
});

describe('drafts', () => {
  it('move a bed or tree for drawing only, and carry its plants', () => {
    const moved = withDrafts(layout, {
      'bed-1': { type: 'rect', x: 500, y: 0, w: 300, h: 120 },
      'tree-0': { type: 'circle', cx: 80, cy: 90, r: 120 },
    });
    expect(moved.beds[1]?.shape).toMatchObject({ x: 500 });
    expect(moved.trees[0]).toMatchObject({ x: 80, y: 90, canopyRadiusCm: 120 });
    expect(layout.trees[0]?.x).toBe(50);
    const { nodes } = buildScene({
      layout: moved,
      date,
      plants: [plantsOf({ bedId: 'bed-1', positions: [{ x: 10, y: 10 }] })],
    });
    expect((node(nodes, 'plants:planting') as PlantsNode).items[0]).toMatchObject({
      x: 510,
      y: 10,
    });
    expect(withDrafts(layout, {})).toBe(layout);
  });
});

describe('reuse', () => {
  it('keeps nodes that did not change, so React skips them', () => {
    const build = createSceneBuilder();
    const plants = [plantsOf({ bedId: 'bed-0' })];
    const before = build({ layout, plants, date });
    // The same rows read again from the database are new objects.
    const again = build({ layout: structuredClone(layout), plants: structuredClone(plants), date });
    expect(again.nodes.every((n, i) => n === before.nodes[i])).toBe(true);

    const madeAgain = (scene: Scene, last: Scene) =>
      scene.nodes.filter((n) => !last.nodes.includes(n)).map((n) => n.key);
    const wet = build({ layout, plants, date, bedLooks: { 'bed-1': { moisture: 'wet' } } });
    expect(madeAgain(wet, before)).toEqual(['bed:bed-1:shadow', 'bed:bed-1', 'bed:bed-1:label']);

    // Dragging a bed takes its plants with it, and leaves everything else alone.
    const shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120 } as const;
    const drafts = { 'bed-0': shape };
    const still = build({ layout, plants, date });
    const moved = build({ layout: withDrafts(layout, drafts), plants, date });
    expect(madeAgain(moved, still)).toEqual([
      'bed:bed-0:shadow',
      'bed:bed-0',
      'plants:planting',
      'bed:bed-0:label',
    ]);
  });

  it('compares React elements by type and props', () => {
    const badge = (text: string) => createElement('text', { x: 1 }, text);
    expect(isDeepEqual(badge('a'), badge('a'))).toBe(true);
    expect(isDeepEqual(badge('a'), badge('b'))).toBe(false);
    expect(isDeepEqual({ a: undefined }, { b: undefined })).toBe(false);
    expect(isDeepEqual([1, 2], [1, 2, 3])).toBe(false);
  });
});

describe('shapePath', () => {
  it('draws straight corners plainly and rounds them when asked', () => {
    const rect = { type: 'rect', x: 0, y: 0, w: 20, h: 10 } as const;
    expect(shapePath(rect)).toBe('M0 0L20 0L20 10L0 10Z');
    // A corner never takes more than half of a side.
    expect(shapePath(rect, 50)).toBe(
      'M0 5Q0 0 10 0L10 0Q20 0 20 5L20 5Q20 10 10 10L10 10Q0 10 0 5Z',
    );
  });

  it('turns about the middle', () => {
    const rect = { type: 'rect', x: 0, y: 0, w: 20, h: 10, rotationDeg: 90 } as const;
    expect(shapePath(rect)).toBe('M15 -5L15 15L5 15L5 -5Z');
  });
});
