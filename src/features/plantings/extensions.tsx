import type { MapLayer, MapSource, SheetAction, SheetSection } from '@/app/extensions';
import { PlantIcon } from '@/ui/icons';
import { GrowingPeek, GrowingSection } from './components/GrowingSection';
import { PlantAction } from './components/PlantAction';
import { outlines, plants } from './map';

export const sheetActions: SheetAction[] = [
  {
    id: 'plant',
    order: 20,
    appliesTo: 'bed',
    label: 'Plant',
    icon: PlantIcon,
    Component: PlantAction,
  },
];

export const sheetSections: SheetSection[] = [
  {
    id: 'growing',
    order: 10,
    appliesTo: 'bed',
    title: 'Growing now and next',
    Component: GrowingSection,
    Peek: GrowingPeek,
  },
];

export const mapSources: MapSource[] = [plants];
export const mapLayers: MapLayer[] = [outlines];
