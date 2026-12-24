import type { MapLayer, SheetSection } from '@/app/extensions';
import { RootsPeek, RootsSection, useRootLines } from './Roots';

export const mapLayers: MapLayer[] = [
  { id: 'roots', order: 50, label: 'Roots', kind: 'always', useNodes: useRootLines },
];

export const sheetSections: SheetSection[] = [
  {
    id: 'roots-here',
    order: 80,
    appliesTo: 'bed',
    title: 'Tree and hedge roots',
    Component: RootsSection,
    Peek: RootsPeek,
  },
  {
    id: 'roots',
    order: 80,
    appliesTo: ['tree', 'area'],
    onlyIf: (record) => !('kind' in record) || record.kind === 'hedge',
    title: 'Roots',
    Component: RootsSection,
    Peek: RootsPeek,
  },
];
