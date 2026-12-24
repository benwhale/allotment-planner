import { expect, it } from 'vitest';
import { defaultTab } from './default-tab';
import { sheetPath } from './sheet/navigation';
import { resolveTheme } from './theme';

it('opens on Plan in winter and Today from March to October, unless a tab is pinned', () => {
  expect(defaultTab('auto', '2026-12-23')).toBe('/plan');
  expect(defaultTab('auto', '2026-02-28')).toBe('/plan');
  expect(defaultTab('auto', '2026-03-01')).toBe('/today');
  expect(defaultTab('auto', '2026-10-31')).toBe('/today');
  expect(defaultTab('plot', '2026-12-23')).toBe('/plot');
});

it('follows the phone only when asked to', () => {
  expect(resolveTheme('system', true)).toBe('dark');
  expect(resolveTheme('system', false)).toBe('light');
  expect(resolveTheme('sun', true)).toBe('sun');
});

it('gives everything on the map an address', () => {
  expect(sheetPath({ kind: 'bed', id: 'a/b' })).toBe('/plot/bed/a%2Fb');
  expect(sheetPath({ kind: 'tree', id: '1' }, 'water')).toBe('/plot/tree/1?do=water');
});
