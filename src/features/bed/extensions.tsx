/**
 * A bed's water, condition, rotation and settings: in its sheet, on the map, and in one tap from
 * the long-press menu. Also the size of a tree or hedge, for what its roots take from the beds.
 */
import type { MapSource, SheetAction, SheetSection } from '@/app/extensions';
import { ConditionIcon, WaterIcon } from '@/ui/icons';
import { ConditionAction } from './condition/ConditionAction';
import { ConditionPeek, ConditionSection } from './condition/ConditionSection';
import { ConditionSeveral } from './condition/ConditionSeveral';
import { InfluencePeek, InfluenceSection } from './influence/InfluenceSection';
import { useBedLooks } from './looks';
import { RotationSection } from './rotation/RotationSection';
import { BedSettings } from './settings/BedSettings';
import { waterNow } from './water/log-now';
import { WaterAction } from './water/WaterAction';
import { WaterPeek } from './water/WaterPeek';
import { WaterSection } from './water/WaterSection';
import { WaterSeveral } from './water/WaterSeveral';

export const sheetActions: SheetAction[] = [
  {
    id: 'water',
    order: 10,
    appliesTo: 'bed',
    label: 'Watered',
    icon: WaterIcon,
    primary: true,
    run: waterNow,
    Component: WaterAction,
    log: { order: 30, label: 'Watered', Several: WaterSeveral },
  },
  {
    id: 'condition',
    order: 40,
    appliesTo: 'bed',
    label: 'Condition',
    icon: ConditionIcon,
    Component: ConditionAction,
    log: { order: 40, label: 'Fed or mulched', Several: ConditionSeveral },
    isMinor: true,
  },
];

export const sheetSections: SheetSection[] = [
  {
    id: 'water',
    order: 20,
    appliesTo: 'bed',
    title: 'Water',
    Component: WaterSection,
    Peek: WaterPeek,
  },
  {
    id: 'condition',
    order: 30,
    appliesTo: 'bed',
    title: 'Condition',
    Component: ConditionSection,
    Peek: ConditionPeek,
  },
  {
    id: 'rotation',
    order: 40,
    appliesTo: 'bed',
    title: 'Rotation',
    Component: RotationSection,
  },
  {
    id: 'bed-settings',
    order: 90,
    appliesTo: 'bed',
    title: 'Bed settings',
    Component: BedSettings,
  },
  {
    id: 'influence',
    order: 20,
    appliesTo: ['tree', 'area'],
    // Of the areas, only hedges have roots.
    onlyIf: (record) => !('kind' in record) || record.kind === 'hedge',
    title: 'Size and roots',
    Component: InfluenceSection,
    Peek: InfluencePeek,
  },
];

export const mapSources: MapSource[] = [{ id: 'bed', order: 20, useLooks: useBedLooks }];
