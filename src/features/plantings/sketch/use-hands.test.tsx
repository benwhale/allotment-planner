import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leek } from '@/domain/schedule/test-crops';
import type { Bed, GrowItem } from '@/domain/types';
import type { LabelNode, MapTap, PlantLook, Scene } from '@/map/types';
import type { Grown } from '../model/grown';
import { aBed, aGrown, growing } from '../model/test-grown';
import { usePreview } from '../preview';
import { savePlantings } from '../writes';
import type { Now } from './data';
import { atRest, take, useSketch } from './store';
import { useHands } from './use-hands';

vi.mock('../writes');

const today = '2026-12-24';
const bed = { ...aBed, name: 'Bed 1', plotId: 'plot' } as Bed;
const item = { id: 'leeks', plotId: 'plot', cropId: 'leek', seasonYear: 2027 } as GrowItem;
const plate: LabelNode = {
  key: 'bed:bed:label',
  band: 'labels',
  type: 'label',
  text: 'Bed 1',
  within: bed.shape,
};
const drawn: PlantLook = {
  plantingId: 'plan',
  bedId: 'bed',
  cropName: 'Leek',
  glyph: 'leek',
  colour: 'green',
  positions: [],
  plantCm: 20,
  spreadCm: 25,
  stage: 2,
  seed: 1,
};
const nothing: Grown[] = [];
const planned = [aGrown(today, leek, { id: 'plan', growItemId: 'leeks' })];

/** The hands of a sketch in which these plantings are stored, and all of them are drawn. */
const sketching = () =>
  renderHook(
    ({ all }) => {
      const now = { all, items: [item], beds: [bed], growing: growing(today) } as unknown as Now;
      const plants = all.length > 0 ? [drawn] : [];
      const scene = { layout: { beds: [bed] }, plants, nodes: [plate] } as unknown as Scene;
      return useHands(now, { season: 2027, scene, strip: { current: null } });
    },
    { initialProps: { all: nothing } },
  );

const middle = { x: 190, y: 120 };
const onBed: MapTap = { world: middle, screen: middle, hits: [{ kind: 'bed', id: 'bed' }] };
const tap = () => act(async () => useSketch.getState().hands?.tap(onBed, { zoom: () => 1 }));
const held = { kind: 'item', id: 'leeks' } as const;

beforeEach(() => {
  vi.mocked(savePlantings).mockResolvedValue(1);
});
afterEach(() => {
  vi.clearAllMocks();
  useSketch.setState(atRest);
});

describe('a crop that is put down', () => {
  it('is drawn at once, and has a sheet from when it is stored', async () => {
    const { rerender } = sketching();
    act(() => take(held));
    await tap();
    expect(savePlantings).toHaveBeenCalledOnce();
    expect(useSketch.getState().held).toBeNull();
    expect(useSketch.getState().said?.full).toMatch(/planned in Bed 1\.$/);
    expect(usePreview.getState().preview?.looks).toHaveLength(1);

    // The second tap of a double one would open the sheet of a bed that still seems to be bare.
    await tap();
    expect(useSketch.getState().open).toBeNull();

    rerender({ all: planned });
    expect(usePreview.getState().preview).toBeNull();
    await tap();
    expect(useSketch.getState().open).toEqual({ what: 'plan', id: 'plan' });
  });

  it('stays in hand when it could not be saved', async () => {
    vi.mocked(savePlantings).mockRejectedValue(new Error('no room'));
    sketching();
    act(() => take(held));
    await tap();
    expect(useSketch.getState()).toMatchObject({ held, said: null });
    expect(usePreview.getState().preview).toBeNull();
    await tap();
    expect(savePlantings).toHaveBeenCalledTimes(2);
  });
});
