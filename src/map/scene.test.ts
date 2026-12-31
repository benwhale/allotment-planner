import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { WALK_IN_KINDS } from '../art';
import { contains, outline } from '../domain/geometry';
import { type Shape, type Structure, StructureSchema } from '../domain/types';
import { layoutWith, plantsOf } from './dev/fixtures';
import { isDeepEqual } from './equal';
import { isWalkIn } from './hit-test';
import {
  blankBed,
  buildScene,
  createSceneBuilder,
  isShadow,
  jitter,
  mergeLooks,
  paintBed,
  spokenWords,
  withDrafts,
  withExtraNodes,
  writePlate,
} from './scene';
import {
  type BedLook,
  bands,
  type LabelNode,
  type Moisture,
  type PlantsNode,
  type Scene,
  type SceneNode,
} from './types';

const date = '2027-07-12';
const layout = layoutWith({
  beds: [{ shape: { type: 'rect', x: 100, y: 200, w: 300, h: 120, rotationDeg: 90 } }, {}],
  trees: [{ x: 850, y: 50 }],
  structures: [{ kind: 'stump' }],
  areas: [{ kind: 'hedge' }, { kind: 'path' }],
});
const node = (nodes: readonly SceneNode[], key: string) => nodes.find((n) => n.key === key);
const keys = (nodes: readonly SceneNode[]) => nodes.map((n) => n.key);

/** Points along a path of lines and quadratic curves. */
function walk(d: string): [number, number][] {
  let from: [number, number] = [0, 0];
  return [...d.matchAll(/([MLQ])([^MLQZ]+)/g)].flatMap(([, way, numbers = '']) => {
    const [a = 0, b = 0, c = a, e = b] = numbers.trim().split(' ').map(Number);
    const [x, y] = from;
    from = [c, e];
    if (way !== 'Q') return [from];
    return [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((t): [number, number] => {
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      return [p * x + q * a + r * c, p * y + q * b + r * e];
    });
  });
}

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

  it('keeps the soil of a bed at ground level inside its edge, also at the corners', () => {
    const rect = (w: number, h: number) => ({ type: 'rect', x: 0, y: 0, w, h }) as const;
    const odd = [
      [-150, -60],
      [150, -60],
      [90, 60],
      [-150, 60],
    ] as [number, number][];
    const shapes: Shape[] = [
      rect(30, 30),
      rect(300, 120),
      rect(1000, 130),
      { ...rect(240, 90), rotationDeg: 30 },
      { type: 'circle', cx: 0, cy: 0, r: 75 },
      { type: 'polygon', points: odd },
    ];
    for (const shape of shapes) {
      const { nodes } = buildScene({ layout: layoutWith({ beds: [{ shape }] }), date });
      const [edge, soil] = [node(nodes, 'bed:bed-0:edge'), node(nodes, 'bed:bed-0')];
      if (edge?.type !== 'path' || soil?.type !== 'shape') throw new Error('Not drawn');
      const lip: Shape = { type: 'polygon', points: walk(edge.d) };
      for (const corner of outline(soil.shape)) expect(contains(lip, corner)).toBe(true);
    }
  });

  it('lets no thing stand in the shadow of another as high as it is', () => {
    const hedges = layoutWith({
      areas: [{ kind: 'hedge' }, { kind: 'hedge' }],
      beds: [{ raised: true }, { raised: true }],
    });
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
        beds: [{ raised: true }, {}, { raised: true, edging: 'none' }],
      }),
      date,
    });
    const isKeyed = (key: string) => (node(nodes, key) as { keyLine?: boolean }).keyLine === true;
    expect([0, 1, 2, 3].map((i) => isKeyed(`area:area-${i}`))).toEqual([false, true, false, true]);
    // A structure is a drawing from the art library, which carries its own key line.
    const built = node(nodes, 'structure:structure-0');
    expect(built?.type === 'art' && 'layers' in built.art).toBe(false);
    expect(
      built?.type === 'art' && !('layers' in built.art) && built.art[0].layers.some((l) => l.key),
    ).toBe(true);
    // The boards of a raised bed have it. One at ground level has an edge of soil, and lies flat.
    expect(isKeyed('bed:bed-0:boards')).toBe(true);
    expect(node(nodes, 'bed:bed-0:edge')).toBeUndefined();
    expect(node(nodes, 'bed:bed-1:edge')).toBeDefined();
    expect(isKeyed('bed:bed-1:edge')).toBe(false);
    expect(node(nodes, 'bed:bed-1:boards')).toBeUndefined();
    expect(node(nodes, 'bed:bed-1:shadow')).toBeUndefined();
    // A mound without boards stands up all the same.
    expect(node(nodes, 'bed:bed-2:edge')).toBeDefined();
    expect(node(nodes, 'bed:bed-2:shadow')).toBeDefined();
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

  it('marks the plate of a bed only when it is to be watered, however dry it is', () => {
    const markOn = (look: BedLook) => {
      const { nodes } = buildScene({ layout, date, bedLooks: { 'bed-1': look } });
      return (node(nodes, 'bed:bed-1:label') as LabelNode).moisture;
    };
    expect(markOn({ moisture: 'wet' })).toBeUndefined();
    expect(markOn({ moisture: 'today' })).toBeUndefined();
    expect(markOn({ moisture: 'today', needsWater: 'today' })).toBe('today');
    expect(markOn({ moisture: 'soon', needsWater: 'soon' })).toBe('soon');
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
    expect(node(nodes, 'structure:structure-1')).toMatchObject({ type: 'art', turnDeg: 0 });
    expect(node(nodes, 'structure:structure-1:shadow')).toBeDefined();
  });

  it('prints the marks of the ground over its flat colour, and leaves them out under a layer', () => {
    const worn = layoutWith({
      areas: [{ kind: 'hedge' }, { kind: 'fence' }, { kind: 'path' }, { kind: 'pond' }],
      beds: [{ mulch: 'straw' }, { cover: 'mesh' }],
    });
    const bedLooks = {
      'bed-0': { weedy: true },
      'bed-1': { moisture: 'today', manured: true },
    } as const;
    const { nodes } = buildScene({ layout: worn, date, bedLooks });
    const marks = keys(nodes).filter((key) => key.includes(':marks:'));
    expect(marks).toEqual([
      'plot:marks:grass',
      'area:area-2:marks:woodchip',
      'area:area-3:marks:water',
      'bed:bed-0:marks:mulchStraw',
      'bed:bed-0:marks:weedy',
      'bed:bed-1:marks:manured',
      'area:area-0:marks:hedge',
      'bed:bed-1:cover:marks:mesh',
    ]);
    // Each is the same shape again, filled with a pattern, and quiet when the plot is far off.
    const straw = node(nodes, 'bed:bed-0:marks:mulchStraw');
    expect(straw).toMatchObject({ fill: 'url(#art-mulch-straw)', minZoom: 0.2, band: 'beds' });
    expect(straw).toMatchObject({ shape: (node(nodes, 'bed:bed-0') as { shape: unknown }).shape });
    // The soil keeps its key and its tone, which a layer replaces.
    expect(node(nodes, 'bed:bed-1')).toMatchObject({ fill: 'var(--map-soil-dry)' });
    // A cover lies over the crops.
    const at = (key: string) => keys(nodes).indexOf(key);
    const planted = buildScene({
      layout: worn,
      date,
      plants: [plantsOf({ bedId: 'bed-1' })],
    }).nodes;
    expect(keys(planted).indexOf('plants:planting')).toBeLessThan(
      keys(planted).indexOf('bed:bed-1:cover:marks:mesh'),
    );
    expect(at('bed:bed-1:cover:marks:mesh')).toBeGreaterThan(at('bed:bed-1'));
    for (const crops of ['none', 'rows'] as const) {
      const flat = buildScene({ layout: worn, date, bedLooks, crops }).nodes;
      expect(keys(flat).filter((key) => key.includes(':marks:'))).toEqual([]);
    }
  });

  it('leaves out only the marks that say nothing when textures are off', () => {
    const beds = [{}, { mulch: 'compost' }, { cover: 'mesh' }] as const;
    const input = {
      layout: layoutWith({ areas: [{ kind: 'path' }], beds: [...beds] }),
      date,
      bedLooks: { 'bed-0': { weedy: true }, 'bed-2': { moisture: 'today' } },
    } as const;
    const marks = (hasTextures: boolean) =>
      keys(buildScene({ ...input, hasTextures }).nodes).flatMap((key) =>
        key.includes(':marks:') ? key.replace(/^.*:marks:/, '') : [],
      );
    const said = ['weedy', 'mulchCompost', 'mesh'];
    expect(marks(true)).toEqual([
      'grass',
      'woodchip',
      'soil',
      ...said.slice(0, 2),
      'soilDry',
      'mesh',
    ]);
    expect(marks(false)).toEqual(said);
  });

  it('shows the cover a bed had on the day, when its look says so', () => {
    const covered = layoutWith({ beds: [{ cover: 'fleece' }] });
    const marks = (bedLooks: Parameters<typeof buildScene>[0]['bedLooks']) =>
      keys(buildScene({ layout: covered, date, ...(bedLooks && { bedLooks }) }).nodes).filter((k) =>
        k.includes(':cover:'),
      );
    expect(marks(undefined)).toEqual(['bed:bed-0:cover:marks:fleece']);
    expect(marks({ 'bed-0': { cover: 'open' } })).toEqual([]);
    expect(marks({ 'bed-0': { cover: 'cloche' } })).toEqual(['bed:bed-0:cover:marks:glass']);
  });

  it('draws a structure where its footprint lies, lit for each way the map can be turned', () => {
    const shape = { type: 'rect', x: 100, y: 200, w: 240, h: 180, rotationDeg: 30 } as const;
    const built = layoutWith({ structures: [{ kind: 'shed', shape }, { kind: 'stump' }] });
    const { nodes } = buildScene({ layout: built, date });
    const shed = node(nodes, 'structure:structure-0');
    expect(shed).toMatchObject({ type: 'art', at: { x: 220, y: 290 }, widthCm: 240, turnDeg: 30 });
    const arts = shed?.type === 'art' && !('layers' in shed.art) ? shed.art : undefined;
    expect(Object.keys(arts ?? {})).toEqual(['0', '90', '180', '270']);
    // The paler pitch of the roof changes sides when the map is turned right round.
    expect(arts?.[0].layers[1]?.d).not.toBe(arts?.[180].layers[1]?.d);
    expect(arts?.[0].layers.some((l) => l.fill === 'shadow')).toBe(false);
    expect(node(nodes, 'structure:structure-0:shadow')).toBeDefined();
    expect(node(nodes, 'structure:structure-1:shadow')).toBeUndefined();
  });

  it('draws the water in a butt by what a source says of it, else by what was last seen', () => {
    const butt = { capacityL: 200, levelL: 200, levelAt: '2027-05-01' };
    const built = layoutWith({ structures: [{ kind: 'waterbutt', butt }] });
    const drawn = (levelL?: number | null) => {
      const structureLooks = { 'structure-0': levelL === undefined ? {} : { levelL } };
      const found = node(
        buildScene({ layout: built, structureLooks, date }).nodes,
        'structure:structure-0',
      );
      return found?.type === 'art' && !('layers' in found.art) ? found.art[0].layers : [];
    };
    expect(drawn(200)).toEqual(drawn());
    expect(drawn(50)).not.toEqual(drawn());
    // Nobody knows how full it is, so it has no ring.
    expect(drawn(null).length).toBeLessThan(drawn().length);
  });

  it('lays nothing with a filled pane over the plants: the two lists of walk-in kinds agree', () => {
    for (const kind of StructureSchema.shape.kind.options) {
      const one = layoutWith({ structures: [{ kind }] });
      expect([kind, isWalkIn(one.structures[0] as Structure)]).toEqual([
        kind,
        WALK_IN_KINDS.includes(kind),
      ]);
      const { nodes } = buildScene({ layout: one, date });
      const over = nodes.filter((n) => n.type === 'art' && n.band === 'trees');
      expect([kind, over.length]).toEqual([kind, WALK_IN_KINDS.includes(kind) ? 1 : 0]);
      for (const n of over) {
        const arts = n.type === 'art' && !('layers' in n.art) ? Object.values(n.art) : [];
        expect(arts).toHaveLength(4);
        for (const art of arts) expect(art.layers.filter((l) => l.fill)).toEqual([]);
      }
    }
  });

  it('lays the frame of a greenhouse over what grows inside, but not over a layer', () => {
    const glass = layoutWith({ structures: [{ kind: 'greenhouse' }], beds: [{}] });
    const plants = [plantsOf({ bedId: 'bed-0' })];
    const { nodes } = buildScene({ layout: glass, date, plants });
    const at = (key: string) => keys(nodes).indexOf(key);
    expect(node(nodes, 'structure:structure-0:frame')).toMatchObject({
      type: 'art',
      band: 'trees',
    });
    expect(at('structure:structure-0:frame')).toBeGreaterThan(at('plants:planting'));
    expect(at('structure:structure-0')).toBeLessThan(at('plants:planting'));
    const layered = buildScene({ layout: glass, date, plants, crops: 'rows' }).nodes;
    expect(node(layered, 'structure:structure-0:frame')).toBeUndefined();
    expect(node(layered, 'structure:structure-0')).toMatchObject({ className: 'map-wall' });
  });

  it('gives a tree the canopy of the season, and one that bears nothing no blossom', () => {
    const orchard = layoutWith({ trees: [{ cropId: 'apple' }, {}, { evergreen: true }] });
    const canopies = (on: string) => {
      const { nodes } = buildScene({ layout: orchard, date: on });
      return [0, 1, 2].map((i) => {
        const canopy = node(nodes, `tree:tree-${i}`);
        const art = canopy?.type === 'art' && 'layers' in canopy.art ? canopy.art : undefined;
        return art?.layers.map((l) => l.fill ?? l.stroke).join(' ');
      });
    };
    const [apple, plain, evergreen] = canopies('2027-04-20');
    expect(apple).toContain('blossom');
    expect(plain).not.toContain('blossom');
    expect(evergreen).toBe(plain);
    const winter = canopies('2027-01-10');
    expect(winter[0]).toContain('woodDeep');
    expect(winter[2]).toBe(evergreen);
    expect(canopies('2027-09-01')[0]).toContain('accent');
    // A tree is made again when its season changes, and not for every day.
    const build = createSceneBuilder();
    const tree = (on: string) => node(build({ layout: orchard, date: on }).nodes, 'tree:tree-0');
    expect(tree('2027-06-01')).toBe(tree('2027-07-01'));
    expect(tree('2027-07-01')).not.toBe(tree('2027-09-01'));
  });

  it('draws a tree see-through and without a shadow, with its trunk solid', () => {
    const { nodes } = buildScene({ layout, date });
    const canopy = node(nodes, 'tree:tree-0');
    expect(canopy).toMatchObject({ type: 'art', opacity: 0.7, at: { x: 850, y: 50 } });
    expect(node(nodes, 'tree:tree-0:shadow')).toBeUndefined();
    const layers = canopy?.type === 'art' && 'layers' in canopy.art ? canopy.art.layers : [];
    expect(layers.length).toBeGreaterThan(0);
    expect(layers.some((l) => l.fill === 'shadow')).toBe(false);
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

describe('spokenWords', () => {
  const noLooks = { plants: [], bedLooks: {}, structureLooks: {} };
  const wordsOf = (scene: Partial<Pick<Scene, 'plants' | 'bedLooks'>>) =>
    spokenWords({ layout, ...noLooks, ...scene }).get('bed-1');

  it('says what grows in a bed once, that it needs water, and then what sources add', () => {
    const plants = [
      plantsOf({ bedId: 'bed-1' }),
      plantsOf({ bedId: 'bed-1', plantingId: 'p2' }),
      plantsOf({ bedId: 'bed-1', plantingId: 'p3', cropName: 'Beetroot' }),
    ];
    const bedLooks = { 'bed-1': { needsWater: 'soon' as const, spoken: ['manured'] } };
    expect(wordsOf({ plants, bedLooks })).toBe('Bed 2, Leek, Beetroot, water soon, manured');
    // Dry ground that nobody has to water is seen, and not said.
    expect(wordsOf({ bedLooks: { 'bed-1': { moisture: 'today' } } })).toBe('Bed 2, empty');
  });

  it('says that a bed is empty, and what comes next in it', () => {
    expect(wordsOf({})).toBe('Bed 2, empty');
    const plants = [plantsOf({ bedId: 'bed-1', cropName: 'Leek in June', planned: true })];
    expect(wordsOf({ plants })).toBe('Bed 2, empty, Leek in June');
  });

  it('says what a source adds to a structure', () => {
    const say = (structureLooks: Scene['structureLooks']) =>
      spokenWords({ layout, ...noLooks, structureLooks }).get('structure-0');
    const { name } = layout.structures[0] as Structure;
    expect(say({})).toBe(name);
    expect(say({ 'structure-0': { spoken: ['half full'] } })).toBe(`${name}, half full`);
  });
});

describe('looks', () => {
  it('are joined: later sources win field by field, and words add up', () => {
    const merged = mergeLooks([
      {
        beds: { a: { moisture: 'fine', manured: true, spoken: ['shaded'] } },
        plants: [plantsOf()],
      },
      {
        beds: { a: { moisture: 'today', spoken: ['weedy'] }, b: { weedy: true } },
        structures: { butt: { levelL: 120 } },
      },
      { structures: { butt: { spoken: ['half full'] } } },
      {},
    ]);
    expect(merged.structureLooks).toEqual({ butt: { levelL: 120, spoken: ['half full'] } });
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
    // What is round the soil still shows, with boards or without.
    expect(paintBed({ ...bed, raised: true }, 'var(--moist-wet)')).toEqual(
      paintBed(bed, 'var(--moist-wet)'),
    );
    const zone = keys(all).indexOf('zone');
    expect(all[zone - 1]?.band).toBe('trees');
    expect(all[zone + 1]?.band).toBe('labels');
    expect(withExtraNodes(nodes, [])).toBe(nodes);
  });

  it('can write something else on the plate of a bed, which is then said as well', () => {
    const bedLooks = { 'bed-0': { needsWater: 'today' as const } };
    const scene = buildScene({ layout, date, bedLooks });
    const [bed] = layout.beds;
    if (!bed) throw new Error('No bed');
    const plate = (words?: Parameters<typeof writePlate>[2]) => {
      const all = withExtraNodes(scene.nodes, writePlate(scene, bed, words));
      expect(all).toHaveLength(scene.nodes.length);
      return node(all, 'bed:bed-0:label') as LabelNode;
    };
    expect(node(scene.nodes, 'bed:bed-0:label')).toMatchObject({ short: '1', moisture: 'today' });
    // Its name and what that is shortened to go together. The mark for its water is no part of it.
    expect(plate()).toMatchObject({ text: 'Bed 1', short: '1' });
    expect(plate()).not.toHaveProperty('moisture');
    expect(plate({ text: 'Wet', spoken: 'wet' })).toMatchObject({ text: 'Wet', spoken: 'wet' });
    expect(plate({ text: 'Wet' })).not.toHaveProperty('short');
    expect(plate({ text: 'Water today', moisture: 'today' })).toHaveProperty('moisture', 'today');
  });

  it('can draw a bed with nothing to show, in white and dashed', () => {
    const { nodes } = buildScene({ layout, date });
    const [bed] = layout.beds;
    if (!bed) throw new Error('No bed');
    const all = withExtraNodes(nodes, blankBed({ nodes }, bed, { spoken: 'nothing yet' }));
    expect(node(all, 'bed:bed-0')).toMatchObject({ fill: 'var(--map-plate)' });
    expect(node(all, 'bed:bed-0:empty')).toMatchObject({ stroke: 'var(--map-key)' });
    expect(node(all, 'bed:bed-0:empty')).toHaveProperty('dashPx');
    expect(node(all, 'bed:bed-0:label')).toMatchObject({ text: 'Bed 1', spoken: 'nothing yet' });
    expect(keys(all)).toHaveLength(new Set(keys(all)).size);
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
      new Set(
        ['', ':edge', ':empty', ':label', ':marks:soilWet'].map((part) => `bed:bed-1${part}`),
      ),
    );

    // Dragging a bed takes its plants with it, and leaves everything else alone.
    const shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120 } as const;
    const drafts = { 'bed-0': shape };
    const still = build({ layout, plants, date });
    const moved = build({ layout: withDrafts(layout, drafts), stored: layout, plants, date });
    expect(new Set(madeAgain(moved, still))).toEqual(
      new Set([
        ...['', ':edge', ':label', ':marks:soil'].map((part) => `bed:bed-0${part}`),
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
