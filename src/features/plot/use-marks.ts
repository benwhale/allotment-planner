import { useLayoutEffect } from 'react';
import { type GridStep, useMapStore } from '@/map';
import { keep, readKept } from './kept';

const GRID = 'map-grid';
const NAMES = 'map-names';

const steps: Record<string, GridStep | null> = { off: null, '50': 50, '10': 10 };

/**
 * The grid has a line every metre until someone changes it, and names are not there until someone
 * wants them. Either stays that way on that device.
 */
export function useKeptMarks(): void {
  useLayoutEffect(() => {
    const { setGrid, setNames } = useMapStore.getState();
    const step = steps[readKept(GRID) ?? ''];
    setGrid(step === undefined ? 100 : step);
    setNames(readKept(NAMES) === 'on');
  }, []);
}

export function chooseGrid(step: GridStep | null): void {
  useMapStore.getState().setGrid(step);
  keep(GRID, step === 100 ? null : String(step ?? 'off'));
}

export function switchNames(isOn: boolean): void {
  useMapStore.getState().setNames(isOn);
  keep(NAMES, isOn ? 'on' : null);
}
