import { Lock, LockOpen, Trash2 } from 'lucide-react';
import type { MapLayer, MapTool, SheetAction, SheetProps, SheetSection } from '@/app/extensions';
import { readLayout } from '@/db';
import { EditOverlay } from './components/EditOverlay';
import { Marks } from './components/Marks';
import { NameSection } from './components/NameSection';
import { NudgePeek, SizeSection } from './components/SizeSection';
import { flush, remove, setLocked } from './edits';
import { checkMe, metreGrid } from './layers';
import { type Thing, thingOf } from './thing';
import { editTool } from './tool';

export const mapTools: MapTool[] = [
  { ...editTool, WorldOverlay: Marks, ScreenOverlay: EditOverlay },
];

export const mapLayers: MapLayer[] = [metreGrid, checkMe];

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
