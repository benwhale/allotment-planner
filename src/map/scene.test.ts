import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { layoutWith, plantsOf } from './dev/fixtures';
import { isDeepEqual } from './equal';
import {
  bedWords,
  buildScene,
  createSceneBuilder,
  isShadow,
  jitter,
  mergeLooks,
  paintBed,
  withDrafts,
  withExtraNodes,
} from './scene';
import { bands, type Moisture, type PlantsNode, type Scene, type SceneNode } from './types';

const date = '2027-07-12';
const layout = layoutWith({
  beds: [{ shape: { type: 'rect', x: 100, y: 200, w: 300, h: 120, rotationDeg: 90 } }, {}],
  trees: [{ x: 850, y: 50 }],
  structures: [{ kind: 'stump' }],
  areas: [{ kind: 'hedge' }, { kind: 'path' }],
});
const node = (nodes: readonly SceneNode[], key: string) => nodes.find((n) => n.key === key);
const keys = (nodes: readonly SceneNode[]) => nodes.map((n) => n.key);

describe('buildScene', () => {
  it('draws every record once, bottom band first', () => {
    const { nodes } = buildScene({ layout, date });
    const order = nodes.map((n) => bands.indexOf(n.band));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(keys(nodes)).size).toBe(nodes.length);
    for (const key of ['plot', 'bed:bed-0', 'bed:bed-1', 'tree:tree-0', 'area:area-1']) {
      expect(node(nodes, key)).toBeDefined();
    }
    // A stump in a hedge can be seen.
    const at = (key: string) => keys(nodes).indexOf(key);
    expect(at('area:area-0')).toBeLessThan(at('structure:structure-0'));
  });

  it('lets no thing stand in the shadow of another as high as it is', () => {
    const hedges = layoutWith({ areas: [{ kind: 'hedge' }, { kind: 'hedge' }], beds: [{}, {}] });
    const { nodes } = buildScene({ layout: hedges, date });
    for (const band of ['beds', 'structures'] as const) {
      const shadows = nodes.filter((n) => n.band === band).map(isShadow);
      expect(shadows.filter(Boolean)).toHaveLength(2);
      expect(shadows).toEqual([...shadows].sort((a, b) => Number(b) - Number(a)));
    }
  });

  it('gives what was built a key line, and what grows none', () => {
    const { nodes } = buildScene({
      layout: layoutWith({
        areas: [
          { kind: 'hedge' },
          { kind: 'fence' },
          { kind: 'path' },
          { kind: 'path', surface: 'paving' },
        ],
        structures: [{}],
        beds: [{}, { edging: 'none' }],
      }),
      date,
    });
    const isKeyed = (key: string) => (node(nodes, key) as { keyLine?: boolean }).keyLine === true;
    expect([0, 1, 2, 3].map((i) => isKeyed(`area:area-${i}`))).toEqual([false, true, false, true]);
    expect(isKeyed('structure:structure-0')).toBe(true);
    // The boards have it. A bed without boards has it round its soil, and lies flat.
    expect(isKeyed('bed:bed-0:boards')).toBe(true);
    expect(isKeyed('bed:bed-0')).toBe(false);
    expect(isKeyed('bed:bed-1')).toBe(true);
    expect(node(nodes, 'bed:bed-1:boards')).toBeUndefined();
    expect(node(nodes, 'bed:bed-1:shadow')).toBeUndefined();
  });

  it('puts plants where they are in a turned bed, and tells what is left of it by the boards', () => {
    const { nodes } = buildScene({ layout, date, plants: [plantsOf({ bedId: 'bed-0' })] });
    // The corner of a bed turned a quarter clockwise is at the top right of its new outline.
    const plants = node(nodes, 'plants:planting') as PlantsNode;
    expect(plants.at.x).toBeCloseTo(310);
    expect(plants.at.y).toBeCloseTo(110);
    expect(plants.turnDeg).toBe(90);
    expect(plants.soil).toMatchObject({ x: 5, y: 5, w: 290, h: 110 });
  });

  it('dashes a bed that is free, until the whole of it has been given to a crop', () => {
    const isEmpty = (plants: Scene['plants'], over = {}) =>
      node(buildScene({ layout, date, plants, ...over }).nodes, 'bed:bed-1:empty') !== undefined;
    expect(isEmpty([])).toBe(true);
    expect(isEmpty([plantsOf({ bedId: 'bed-1' })])).toBe(false);
    // The dashes of a crop that is still to come say by themselves that it is not there yet.
    expect(isEmpty([plantsOf({ bedId: 'bed-1', planned: true })])).toBe(false);
    const region = { type: 'rect', x: 0, y: 0, w: 60, h: 120 } as const;
    expect(isEmpty([plantsOf({ bedId: 'bed-1', planned: true, region })])).toBe(true);
    // A crop of which nothing fits has no dashes to show.
    expect(isEmpty([plantsOf({ bedId: 'bed-1', planned: true, positions: [] })])).toBe(true);
    // A layer that leaves out the crops says nothing about what is empty.
    expect(isEmpty([], { crops: 'none' })).toBe(false);
    // A bed that a tree stands in is in use.
    const orchard = layoutWith({ beds: [{}], trees: [{ x: 150, y: 60 }] });
    const { nodes } = buildScene({ layout: orchard, date });
    expect(node(nodes, 'bed:bed-0:empty')).toBeUndefined();
  });

  it('gives each of the four states of a bed a soil of its own', () => {
    const soil = (moisture?: Moisture) => {
      const bedLooks = { 'bed-1': { ...(moisture && { moisture }) } };
      const { nodes } = buildScene({ layout, date, bedLooks });
      expect(node(nodes, 'bed:bed-1:label')).toHaveProperty('text', 'Bed 2');
      return (node(nodes, 'bed:bed-1') as { fill: string }).fill;
    };
    const all = (['wet', 'fine', 'soon', 'today'] as const).map(soil);
    expect(new Set(all).size).toBe(4);
    expect(soil()).toBe('var(--map-soil)');
  });

  it('skips the plants of a bed that has gone', () => {
    const plants = [plantsOf({ bedId: 'bed-1' }), plantsOf({ bedId: 'gone', plantingId: 'p4' })];
    const { nodes } = buildScene({ layout, date, plants });
    expect(node(nodes, 'plants:planting')).toBeDefined();
    expect(node(nodes, 'plants:p4')).toBeUndefined();
  });

  it('knows a bed by a part of its name when there is no room for all of it', () => {
    const named = layoutWith({
      beds: [{ name: 'Bed 12' }, { name: 'Rhubarb bed' }, { name: 'Herbs' }],
    });
    const { nodes } = buildScene({ layout: named, date });
    expect(node(nodes, 'bed:bed-0:label')).toMatchObject({ text: 'Bed 12', short: '12' });
    expect(node(nodes, 'bed:bed-1:label')).toMatchObject({ short: 'Rhubarb' });
    expect(node(nodes, 'bed:bed-2:label')).not.toHaveProperty('short');
  });

  it('does not hide the beds inside a polytunnel, or lay a shadow over them', () => {
    const inside = layoutWith({
      beds: [{}],
      structures: [{ kind: 'polytunnel' }, { kind: 'shed' }],
    });
    const { nodes } = buildScene({ layout: inside, date });
    // Its wall alone, in full: a ring from its outline to a little further in.
    const wall = node(nodes, 'structure:structure-0');
    expect(wall).toMatchObject({ type: 'path', keyLine: true, className: 'map-wall' });
    expect(wall).not.toHaveProperty('opacity');
    expect(wall?.type === 'path' && wall.d.match(/M/g)).toHaveLength(2);
    expect(node(nodes, 'structure:structure-0:shadow')).toBeUndefined();
    expect(node(nodes, 'structure:structure-1')).toMatchObject({ fill: 'var(--map-timber)' });
    expect(node(nodes, 'structure:structure-1:shadow')).toBeDefined();
  });

  it('draws a tree see-through and without a shadow, with its trunk solid', () => {
    const { nodes } = buildScene({ layout, date });
    const canopy = node(nodes, 'tree:tree-0');
    expect(canopy).toMatchObject({ type: 'art', opacity: 0.7, at: { x: 850, y: 50 } });
    expect(node(nodes, 'tree:tree-0:shadow')).toBeUndefined();
    expect(canopy?.type === 'art' && canopy.art.layers.some((l) => l.fill === 'shadow')).toBe(
      false,
    );
    expect(node(nodes, 'tree:tree-0:trunk')).not.toHaveProperty('opacity');
  });

  it('makes room for a layer: no crops or plain rows, and trees as outlines', () => {
    const plants = [plantsOf({ bedId: 'bed-1' })];
    const none = buildScene({ layout, date, plants, crops: 'none' }).nodes;
    expect(node(none, 'plants:planting')).toBeUndefined();
    expect(node(none, 'tree:tree-0')).toMatchObject({ type: 'shape', stroke: 'var(--map-key)' });
    expect(node(none, 'tree:tree-0')).not.toHaveProperty('fill');
    const rows = buildScene({ layout, date, plants, crops: 'rows' }).nodes;
    expect(node(rows, 'plants:planting')).toMatchObject({ isPlain: true });
  });

  it('gives the same drawing every time', () => {
    const input = { layout, date, plants: [plantsOf({ bedId: 'bed-1' })] };
    expect(buildScene(input)).toEqual(buildScene(input));
    const spread = Array.from({ length: 200 }, (_, n) => jitter(12, n));
    expect(Math.min(...spread)).toBeLessThan(0.1);
    expect(Math.max(...spread)).toBeGreaterThan(0.9);
  });
});

describe('bedWords', () => {
  const wordsOf = (scene: Partial<Pick<Scene, 'plants' | 'bedLooks'>>) =>
    bedWords({ layout, plants: [], bedLooks: {}, ...scene }).get('bed-1');

  it('says what grows in a bed once, its water, and then what sources add', () => {
    const plants = [
      plantsOf({ bedId: 'bed-1' }),
      plantsOf({ bedId: 'bed-1', plantingId: 'p2' }),
      plantsOf({ bedId: 'bed-1', plantingId: 'p3', cropName: 'Beetroot' }),
    ];
    const bedLooks = { 'bed-1': { moisture: 'soon' as const, spoken: ['manured'] } };
    expect(wordsOf({ plants, bedLooks })).toBe('Bed 2, Leek, Beetroot, water soon, manured');
  });

  it('says that a bed is empty, and what comes next in it', () => {
    expect(wordsOf({})).toBe('Bed 2, empty');
    const plants = [plantsOf({ bedId: 'bed-1', cropName: 'Leek in June', planned: true })];
    expect(wordsOf({ plants })).toBe('Bed 2, empty, Leek in June');
  });
});

describe('looks', () => {
  it('are joined: later sources win field by field, and words add up', () => {
    const merged = mergeLooks([
      {
        beds: { a: { moisture: 'fine', manured: true, spoken: ['shaded'] } },
        plants: [plantsOf()],
      },
      { beds: { a: { moisture: 'today', spoken: ['weedy'] }, b: { weedy: true } } },
      {},
    ]);
    expect(merged.bedLooks).toEqual({
      a: { moisture: 'today', manured: true, spoken: ['shaded', 'weedy'] },
      b: { weedy: true },
    });
    expect(merged.plants).toHaveLength(1);
  });
});

describe('extra nodes', () => {
  it('slot into their band, and take the place of a node with the same key', () => {
    const { nodes } = buildScene({ layout, date });
    const [bed] = layout.beds;
    if (!bed) throw new Error('No bed');
    const extra: SceneNode[] = [
      { key: 'zone', band: 'zones', type: 'path', d: 'M0 0' },
      paintBed(bed, 'var(--moist-wet)'),
    ];
    const all = withExtraNodes(nodes, extra);
    expect(all).toHaveLength(nodes.length + 1);
    // The colour is over the boards of its own bed, as the soil was.
    expect(keys(all).indexOf('bed:bed-0')).toBe(keys(nodes).indexOf('bed:bed-0'));
    expect(node(all, 'bed:bed-0')).toMatchObject({ fill: 'var(--moist-wet)' });
    // The boards have the key line, so a bed without them needs one round its colour.
    expect(node(all, 'bed:bed-0')).not.toHaveProperty('keyLine');
    expect(paintBed({ ...bed, edging: 'none' }, 'var(--moist-wet)')).toMatchObject({
      keyLine: true,
      shape: bed.shape,
    });
    const zone = keys(all).indexOf('zone');
    expect(all[zone - 1]?.band).toBe('trees');
    expect(all[zone + 1]?.band).toBe('labels');
    expect(withExtraNodes(nodes, [])).toBe(nodes);
  });

  it('can move what they replace to another band', () => {
    const { nodes } = buildScene({ layout, date });
    const all = withExtraNodes(nodes, [
      { key: 'bed:bed-0', band: 'overlay', type: 'path', d: 'M0 0' },
    ]);
    expect(all).toHaveLength(nodes.length);
    expect(node(all, 'bed:bed-0')?.band).toBe('overlay');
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
    expect(layout.trees[0]?.x).toBe(850);
    const plants = [plantsOf({ bedId: 'bed-1' })];
    const { nodes } = buildScene({ layout: moved, stored: layout, date, plants });
    expect(node(nodes, 'plants:planting')).toMatchObject({ at: { x: 500, y: 0 } });
    expect(withDrafts(layout, {})).toBe(layout);
  });

  it('leave the plants where they stand when a side of their bed is dragged', () => {
    const plants = [plantsOf({ bedId: 'bed-1' })];
    const place = (shape: { x: number; y: number; w: number; h: number }) => {
      const drafts = { 'bed-1': { type: 'rect' as const, ...shape } };
      const dragged = withDrafts(layout, drafts);
      const { nodes } = buildScene({ layout: dragged, stored: layout, date, plants });
      return node(nodes, 'plants:planting') as PlantsNode;
    };
    const wider = place({ x: -60, y: -20, w: 360, h: 140 }); // by its top left corner
    expect(wider.at).toEqual({ x: 0, y: 0 });
    expect(wider.soil).toMatchObject({ x: -55, y: -15, w: 350, h: 130 });
    expect(place({ x: 0, y: 0, w: 500, h: 120 }).at).toEqual({ x: 0, y: 0 });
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
    expect(new Set(madeAgain(wet, before))).toEqual(
      new Set(['', ':shadow', ':boards', ':empty', ':label'].map((part) => `bed:bed-1${part}`)),
    );

    // Dragging a bed takes its plants with it, and leaves everything else alone.
    const shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120 } as const;
    const drafts = { 'bed-0': shape };
    const still = build({ layout, plants, date });
    const moved = build({ layout: withDrafts(layout, drafts), stored: layout, plants, date });
    expect(new Set(madeAgain(moved, still))).toEqual(
      new Set([
        ...['', ':shadow', ':boards', ':label'].map((part) => `bed:bed-0${part}`),
        'plants:planting',
      ]),
    );
  });

  it('compares React elements by type and props', () => {
    const badge = (text: string) => createElement('text', { x: 1 }, text);
    expect(isDeepEqual(badge('a'), badge('a'))).toBe(true);
    expect(isDeepEqual(badge('a'), badge('b'))).toBe(false);
    expect(isDeepEqual({ a: undefined }, { b: undefined })).toBe(false);
    expect(isDeepEqual([1, 2], [1, 2, 3])).toBe(false);
  });
});
