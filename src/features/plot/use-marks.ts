import { useLayoutEffect } from 'react';
import { useMapStore } from '@/map';
import { keep, readKept } from './kept';

const GRID = 'map-grid';
const NAMES = 'map-names';

/**
 * The grid is there until someone takes it off, and names are not until someone wants them. Either
 * stays that way on that device. An older version kept how fine the grid was, which it now sees to
 * by itself, so all but "off" means on.
 */
export function useKeptMarks(): void {
  useLayoutEffect(() => {
    const { setGrid, setNames } = useMapStore.getState();
    setGrid(readKept(GRID) !== 'off');
    setNames(readKept(NAMES) === 'on');
  }, []);
}

export function switchGrid(isOn: boolean): void {
  useMapStore.getState().setGrid(isOn);
  keep(GRID, isOn ? null : 'off');
}

export function switchNames(isOn: boolean): void {
  useMapStore.getState().setNames(isOn);
  keep(NAMES, isOn ? 'on' : null);
}
