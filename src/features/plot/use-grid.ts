import { useLayoutEffect } from 'react';
import { useMapStore } from '@/map';
import { keep, readKept } from './kept';

const GRID = 'map-grid';

/** The metre grid is there until someone takes it off, and then it stays off on that device. */
export function useKeptGrid(): void {
  useLayoutEffect(() => useMapStore.getState().setGrid(readKept(GRID) !== 'off'), []);
}

export function switchGrid(isOn: boolean): void {
  useMapStore.getState().setGrid(isOn);
  keep(GRID, isOn ? null : 'off');
}
