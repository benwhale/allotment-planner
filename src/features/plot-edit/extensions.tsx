import { Copy, Grid2x2Plus, Lock, LockOpen, PencilRuler, Trash2 } from 'lucide-react';
import type { MapLayer, MapTool, SheetAction, SheetProps, SheetSection } from '@/app/extensions';
import { readLayout } from '@/db';
import { duplicate } from './adding';
import { ChangedSection } from './components/ChangedSection';
import { EditOverlay } from './components/EditOverlay';
import { KindSection } from './components/KindSection';
import { Marks } from './components/Marks';
import { NameSection } from './components/NameSection';
import { RepeatPanel } from './components/RepeatPanel';
import { ShapeSection } from './components/ShapeSection';
import { NudgePeek, SizeSection } from './components/SizeSection';
import { flush, remove, setLocked } from './edits';
import { checkMe } from './layers';
import { type Thing, thingOf } from './thing';
import { editTool, startEditing } from './tool';

export const mapTools: MapTool[] = [
  {
    ...editTool,
    entry: { label: 'Edit layout', icon: PencilRuler, onPress: () => startEditing() },
    WorldOverlay: Marks,
    ScreenOverlay: EditOverlay,
  },
];

export const mapLayers: MapLayer[] = [checkMe];

const everything = ['bed', 'tree', 'structure', 'area'] as const;

export const sheetSections: SheetSection[] = [
  {
    id: 'size-and-place',
    order: 10,
    appliesTo: everything,
    mode: 'edit',
    title: 'Size and place',
    Component: SizeSection,
    Peek: NudgePeek,
  },
  {
    id: 'when-it-changed',
    order: 11,
    appliesTo: ['bed'],
    mode: 'edit',
    onlyIf: (record) => 'earlier' in record && record.earlier !== undefined,
    title: 'When it changed',
    Component: ChangedSection,
  },
  {
    id: 'shape',
    order: 12,
    appliesTo: ['bed', 'area'],
    mode: 'edit',
    title: 'Shape',
    Component: ShapeSection,
  },
  {
    id: 'what-it-is',
    order: 15,
    appliesTo: ['tree', 'structure', 'area'],
    mode: 'edit',
    title: 'What it is',
    Component: KindSection,
  },
  {
    id: 'name',
    order: 20,
    appliesTo: everything,
    mode: 'edit',
    title: 'Name',
    Component: NameSection,
  },
];

/** Does something to a thing as it is stored, once what the buttons changed is saved. */
const withThing =
  (work: (thing: Thing) => Promise<void>) =>
  async ({ target }: SheetProps) => {
    await flush();
    const layout = await readLayout();
    const thing = layout && thingOf(layout, target);
    if (thing) await work(thing);
  };

export const sheetActions: SheetAction[] = [
  // The other way in: from the thing that is in the wrong place.
  {
    id: 'edit-layout',
    order: 90,
    appliesTo: everything,
    label: 'Move or resize',
    isMinor: true,
    icon: PencilRuler,
    run: ({ target }) => startEditing(target),
  },
  {
    id: 'duplicate',
    order: 10,
    appliesTo: everything,
    mode: 'edit',
    label: 'Duplicate',
    icon: Copy,
    showsOnMap: true,
    run: ({ target }) => duplicate(target),
  },
  {
    id: 'repeat',
    order: 15,
    appliesTo: everything,
    mode: 'edit',
    label: 'Repeat',
    icon: Grid2x2Plus,
    showsOnMap: true,
    Component: RepeatPanel,
  },
  {
    id: 'lock',
    order: 20,
    appliesTo: everything,
    mode: 'edit',
    onlyIf: (record) => !record.locked,
    label: 'Lock',
    icon: Lock,
    run: withThing((thing) => setLocked(thing, true)),
  },
  {
    id: 'unlock',
    order: 20,
    appliesTo: everything,
    mode: 'edit',
    onlyIf: (record) => record.locked === true,
    label: 'Unlock',
    icon: LockOpen,
    run: withThing((thing) => setLocked(thing, false)),
  },
  {
    id: 'delete',
    order: 30,
    appliesTo: everything,
    mode: 'edit',
    label: 'Delete',
    icon: Trash2,
    run: withThing(remove),
  },
];
