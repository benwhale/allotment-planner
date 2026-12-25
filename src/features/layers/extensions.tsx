/** Ways to look at the beds on the map, one at a time, on any day (docs/02-design.md §3.3). */
import type { MapLayer, MapTool, SheetSection } from '@/app/extensions';
import { BedThen, BedThenPeek } from './date/BedThen';
import { DateMode } from './date/DateMode';
import { DateStrip } from './date/DateStrip';
import { DATE_TOOL } from './date/data';
import { gaps } from './gaps';
import { harvest } from './harvest';
import { moisture } from './moisture';
import { rotation } from './rotation';
import { soil } from './soil';

export const mapLayers: MapLayer[] = [moisture, rotation, soil, harvest, gaps];

export const mapTools: MapTool[] = [
  {
    id: DATE_TOOL,
    order: 90,
    mode: 'date',
    isActive: ({ mode }) => mode === 'date',
    staysUnderSheets: true,
    Strip: DateStrip,
    ScreenOverlay: DateMode,
  },
];

export const sheetSections: SheetSection[] = [
  {
    id: 'growing-then',
    order: 10,
    appliesTo: 'bed',
    mode: 'date',
    title: 'Growing then and next',
    Component: BedThen,
    Peek: BedThenPeek,
  },
];
