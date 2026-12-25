/**
 * What stands on the plot: water butts, the roofs that fill them, and the names and heights of all
 * the rest. Covers belong to a bed, so they are in its sheet.
 */
import type { MapLayer, MapSource, SheetSection, TargetRecord } from '@/app/extensions';
import type { Structure } from '@/domain/types';
import { hasRoof } from '@/domain/water';
import { ButtLegend } from './ButtLegend';
import { LevelPeek, LevelSection } from './LevelSection';
import { useButtLooks } from './looks';
import { BUTT_LAYER, placeTool, useAllPlaces, useOwnPlace } from './places';
import { RoofPeek, RoofSection } from './RoofSection';
import { SizeSection } from './SizeSection';
import { FenceSettings, StructureSettings } from './StructureSettings';
import { useSunNodes } from './sun/layer';
import { useSunLines } from './sun/lines';
import { SunLegend } from './sun/SunLegend';
import { SunSection } from './sun/SunSection';

/** Areas have kinds as well, but none that is called the same. */
const isWaterButt = (record: TargetRecord) => 'kind' in record && record.kind === 'waterbutt';

export const sheetSections: SheetSection[] = [
  {
    id: 'butt-level',
    order: 10,
    appliesTo: 'structure',
    onlyIf: isWaterButt,
    title: 'How full',
    Component: LevelSection,
    Peek: LevelPeek,
  },
  {
    id: 'butt-size',
    order: 20,
    appliesTo: 'structure',
    onlyIf: isWaterButt,
    title: 'Size and roof',
    Component: SizeSection,
  },
  {
    id: 'roof',
    order: 20,
    appliesTo: 'structure',
    onlyIf: (record) => hasRoof(record as Structure),
    title: 'Rain off the roof',
    Component: RoofSection,
    Peek: RoofPeek,
  },
  {
    id: 'structure-settings',
    order: 90,
    appliesTo: 'structure',
    title: 'Name and height',
    Component: StructureSettings,
  },
  {
    id: 'sun',
    order: 45,
    appliesTo: 'bed',
    title: 'Sun and shade',
    Component: SunSection,
  },
  {
    id: 'fence-settings',
    order: 90,
    appliesTo: 'area',
    onlyIf: (record) => 'kind' in record && record.kind === 'fence',
    title: 'Name and height',
    Component: FenceSettings,
  },
];

export const mapSources: MapSource[] = [{ id: 'butts', order: 30, useLooks: useButtLooks }];

export const mapLayers: MapLayer[] = [
  {
    id: 'sun',
    order: 50,
    label: 'Sun',
    useNodes: useSunNodes,
    Legend: SunLegend,
    useLines: useSunLines,
  },
  {
    id: BUTT_LAYER,
    // Its marks go over those of what is still to be checked.
    order: 95,
    label: 'Water butts',
    useNodes: useAllPlaces,
    Legend: ButtLegend,
    // It gives the beds no colour, so the plan stays as it is.
    crops: 'drawn',
  },
  {
    id: 'butt-place',
    order: 60,
    label: 'Place for a water butt',
    kind: 'always',
    useNodes: useOwnPlace,
  },
];

export const mapTools = [placeTool];
