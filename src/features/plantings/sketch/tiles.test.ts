import { describe, expect, it } from 'vitest';
import type { Bed, Shape } from '@/domain/types';
import type { LabelNode, PlantLook, Scene } from '@/map/types';
import type { Grown } from '../model/grown';
import { aBed } from '../model/test-grown';
import { marksOn, tileAt } from './tiles';

const bed = { ...aBed, name: 'Bed 1' } as Bed;
const other = { ...bed, id: 'other', shape: { ...aBed.shape, y: 300 } } as Bed;
const plate = ({ id, shape }: Bed): LabelNode => ({
  key: `bed:${id}:label`,
  band: 'labels',
  type: 'label',
  text: 'Bed 1',
  within: shape,
});
const look = (plantingId: string, region?: Shape, bedId = 'bed'): PlantLook => ({
  plantingId,
  bedId,
  cropName: 'Lettuce',
  glyph: 'leek',
  colour: 'green',
  positions: [],
  plantCm: 20,
  spreadCm: 25,
  stage: 2,
  seed: 1,
  ...(region && { region }),
});
const third = (n: number): Shape => ({ type: 'rect', x: n * 100, y: 0, w: 100, h: 120 });
const scene = (plants: PlantLook[], beds = [bed]) =>
  ({ layout: { beds }, plants, nodes: beds.map(plate) }) as unknown as Scene;
const view = { zoom: 1, turn: 0, hasSigns: false } as const;
const planting = (
  id: string,
  status: Grown['status'] = 'planned',
  successionGroupId?: string,
  hostId?: string,
) => {
  const row = { id, cropId: id.split(' ')[0], bedId: 'bed', successionGroupId, hostId };
  return { row, status } as Pick<Grown, 'row' | 'status'>;
};
const alone = (...ids: string[]) => ids.map((id) => planting(id));
const lettuces = ['a', 'b'].map((id) => planting(id, 'planned', 'group'));

describe('the tiles on the plot', () => {
  it('are one for each crop, in its own bed', () => {
    const plants = [look('a', third(0)), look('b', third(2)), look('c', undefined, 'other')];
    const marks = marksOn(scene(plants, [bed, other]), alone('a', 'b', 'c'), view);
    expect(marks.map((m) => [m.bed.id, m.tiles.map(({ id }) => id)])).toEqual([
      ['bed', ['a', 'b']],
      ['other', ['c']],
    ]);
    // In the middle of its ground: a third of 300 cm from the left, and the bed starts at 40.
    expect(marks[0]?.tiles[1]).toMatchObject({ x: 290, y: 120 });
  });

  it('are one for all the repeat sowings of a crop, in the middle of what they take', () => {
    const [marks] = marksOn(scene([look('a', third(0)), look('b', third(1))]), lettuces, view);
    expect(marks?.tiles).toEqual([{ id: 'a', x: 140, y: 120 }]);
    expect([...(marks?.looks.keys() ?? [])]).toEqual(['a']);
    // One of them has all of the bed, so that is where they are.
    const [whole] = marksOn(scene([look('a', third(0)), look('b')]), lettuces, view);
    expect(whole?.tiles[0]).toMatchObject({ id: 'a', x: 190 });
  });

  it('are two once some of the sowings have been made, because only the others can be moved', () => {
    const plants = [0, 1, 2].map((n) => look(`sowing-${n}`, third(n)));
    const sowings = plants.map(({ plantingId: id }, i) =>
      planting(id, i === 0 ? 'sown' : 'planned', 'group'),
    );
    const [marks] = marksOn(scene(plants), sowings, view);
    expect(marks?.tiles).toEqual([
      { id: 'sowing-0', x: 90, y: 120 },
      { id: 'sowing-1', x: 240, y: 120 },
    ]);
  });

  it('are one for crops that share their ground, with the look of the main crop', () => {
    const plants = [look('squash'), look('beans'), look('corn'), look('leeks', third(2))];
    const guests = ['squash', 'beans'].map((id) => planting(id, 'planned', undefined, 'corn'));
    const others = (host: Grown['status'], more: ReturnType<typeof planting>[] = []) => {
      const all = [planting('corn', host), planting('leeks'), ...guests, ...more];
      const [marks] = marksOn(
        scene([...plants, ...more.map(({ row }) => look(row.id))]),
        all,
        view,
      );
      return marks?.tiles.map(({ id }) => [id, marks.looks.get(id)?.others]);
    };
    expect(others('planned')).toEqual([
      ['corn', 2],
      ['leeks', 0],
    ]);
    // Two sowings of one crop are still one crop.
    const again = planting('beans again', 'planned', undefined, 'corn');
    expect(others('planned', [again])?.[0]).toEqual(['corn', 2]);
    // The others can still go elsewhere once the main crop has been sown.
    expect(others('sown')).toEqual([
      ['squash', 0],
      ['beans', 0],
      ['corn', 0],
      ['leeks', 0],
    ]);
  });

  it('are none for what is only shown to see where it would go', () => {
    const [marks] = marksOn(scene([look('preview-0'), look('a')]), alone('a'), view);
    expect(marks?.tiles.map(({ id }) => id)).toEqual(['a']);
  });
});

describe('a finger on a tile', () => {
  const marks = marksOn(scene([look('a', third(0)), look('b', third(2))]), alone('a', 'b'), view);

  it('finds the nearest one, and none that is out of reach', () => {
    expect(tileAt(marks, { x: 95, y: 125 }, 1)).toBe('a');
    expect(tileAt(marks, { x: 280, y: 110 }, 1)).toBe('b');
    expect(tileAt(marks, { x: 190, y: 120 }, 1)).toBeNull();
  });

  it('reaches further over the ground when the map is far away', () => {
    expect(tileAt(marks, { x: 170, y: 120 }, 1)).toBeNull();
    expect(tileAt(marks, { x: 170, y: 120 }, 0.25)).toBe('a');
  });
});
