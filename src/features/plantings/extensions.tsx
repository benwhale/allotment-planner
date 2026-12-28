import type { MapLayer, MapSource, MapTool, SheetAction, SheetSection } from '@/app/extensions';
import { PlantIcon } from '@/ui/icons';
import { GrowingPeek, GrowingSection } from './components/GrowingSection';
import { PlantAction } from './components/PlantAction';
import { outlines, plants, supports } from './map';
import { sketchMarks, sketchWords } from './sketch/layer';
import { sketch } from './sketch/tool';
import { spaceTool } from './space/tool';

export const sheetActions: SheetAction[] = [
  {
    id: 'plant',
    order: 20,
    appliesTo: 'bed',
    label: 'Plant',
    icon: PlantIcon,
    Component: PlantAction,
    log: { order: 10, label: 'Sowed or planted', params: { done: 'today' } },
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

export const mapSources: MapSource[] = [plants, sketchWords];
export const mapLayers: MapLayer[] = [supports, outlines, sketchMarks];
export const mapTools: MapTool[] = [sketch, spaceTool];
