import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import type { MapTool } from '@/app/extensions';
import { onPlaceTapped, placeNodes, placeTool, TIP_SHEET, useChosenPlace } from './places';
import type { Tip } from './tips';

const tip = (key: string, x: number, over: Partial<Tip> = {}) =>
  ({
    key,
    kind: 'add',
    spot: { at: { x, y: 0 }, radiusCm: 40, walkM: 3, isShaded: false },
    place: { type: 'circle', cx: x, cy: 0, r: 40 },
    ...over,
  }) as Tip;

it('draws a place as large as the butt, with a line to it from where the butt stands', () => {
  const [ring] = placeNodes(tip('a', 100)).filter((node) => node.key === 'butt-place:a');
  expect(ring).toMatchObject({ type: 'shape', shape: { cx: 100, cy: 0, r: 40 } });
  const ways = (from: Tip['from']) =>
    placeNodes(tip('a', 100, from && { from })).flatMap((node) =>
      node.type === 'path' ? node.d : [],
    );
  expect(new Set(ways({ x: 0, y: 0 }))).toEqual(new Set(['M0 0L60 0']));
  expect(ways(undefined)).toEqual([]);
  // It hardly moves, so there is no room for a line.
  expect(ways({ x: 90, y: 0 })).toEqual([]);
  // What is only about a butt that stands there has no ring.
  const { spot: _, ...link } = tip('b', 0, { kind: 'link' });
  expect(placeNodes(link)).toEqual([]);
});

it('hears a tap on a place or just beside it, and tells the sheet which one it is', () => {
  const places = [tip('a', 100), tip('b', 400)];
  const at = (address: string) => ({
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[address]}>{children}</MemoryRouter>
    ),
  });
  const { result } = renderHook(() => useChosenPlace(places), at(`/plot?sheet=${TIP_SHEET}`));
  expect(result.current?.key).toBe('a');
  const onTap = vi.fn();
  const stop = onPlaceTapped(onTap);
  const map = { scene: { nodes: places.flatMap((place) => placeNodes(place)) }, zoom: () => 0.5 };
  const tap = (x: number, isByKey = false) => {
    let isTaken: boolean | undefined;
    act(() => {
      isTaken = placeTool.onTap?.({ world: { x, y: 0 }, isByKey } as never, map as never);
    });
    return isTaken;
  };
  expect(tap(320)).toBe(true); // 40 cm from the ring, which is 20 px
  expect(result.current?.key).toBe('b');
  expect(tap(250)).toBe(false);
  expect(onTap).toHaveBeenCalledTimes(1);
  expect(tap(400)).toBe(true); // the same one, once its sheet has been closed
  expect(onTap).toHaveBeenCalledTimes(2);
  expect(tap(100)).toBe(true);
  expect(result.current?.key).toBe('a');
  // A key presses the shed that has the focus, however near to a place its middle is.
  expect(tap(400, true)).toBe(false);
  expect(result.current?.key).toBe('a');
  stop();

  // None of them stands out on the map while there is no sheet about it.
  expect(renderHook(() => useChosenPlace(places), at('/plot')).result.current).toBeUndefined();
});

it('is only listened to while the layer is on', () => {
  const isActive = (layerId: string | null) =>
    placeTool.isActive({ mode: 'view', layerId, toolId: null } as Parameters<
      MapTool['isActive']
    >[0]);
  expect(isActive('butts')).toBe(true);
  expect(isActive('moisture')).toBe(false);
  expect(isActive(null)).toBe(false);
});
