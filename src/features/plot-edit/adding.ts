/** Things that come to the plot: added from the list, copied, or turned into something else. */
import { type NewRecord, type RecordPatch, readLayout, repo, type Tx } from '@/db';
import type { Shape } from '@/domain/types';
import { isBackground, type MapLayout, type MapTarget, useMapStore } from '@/map';
import { change, flush, scope, useSaid } from './edits';
import { type Kind, type Sort, shapeAs, sorts } from './model/kinds';
import { nextName, renamedAs } from './model/naming';
import { placedBeside, placedNear } from './model/place';
import { groundOf, sortOf, type Thing, tables, thingsOn } from './thing';

/** Something to put on the plot, with its name and its place. */
interface Item {
  kind: MapTarget['kind'];
  fields: object;
  name: string;
  shape: Shape;
}

const namesOn = (layout: MapLayout): string[] => thingsOn(layout).map((thing) => thing.name);

/** On top of everything of its sort. */
const topOf = (layout: MapLayout, kind: MapTarget['kind']): number =>
  Math.max(0, ...layout[tables[kind]].map((row) => ('z' in row ? row.z : 0))) + 1;

async function put(
  tx: Tx,
  { kind, fields, name, shape }: Item,
  layout: MapLayout,
  /** How many of these have come before it. */
  count = 0,
): Promise<MapTarget> {
  const place =
    shape.type === 'circle' && kind === 'tree'
      ? { x: shape.cx, y: shape.cy, canopyRadiusCm: shape.r }
      : { shape, z: topOf(layout, kind) + count };
  const row = { ...fields, plotId: layout.plot.id, name, ...place };
  // The repository checks every row against its table.
  const { id } = await tx.add(tables[kind], row as NewRecord<'beds'>);
  return { kind, id };
}

/** Puts things on the plot as one step to undo. */
async function putAll(
  label: string,
  items: readonly Item[],
  layout: MapLayout,
): Promise<MapTarget[]> {
  const { result } = await repo.transaction(
    label,
    async (tx) => {
      const targets: MapTarget[] = [];
      for (const item of items) targets.push(await put(tx, item, layout, targets.length));
      return targets;
    },
    { scope },
  );
  return result;
}

/** What is stored now, once everything that the buttons did is saved. */
async function settledLayout(): Promise<MapLayout | null> {
  await flush();
  return (await readLayout()) ?? null;
}

// ── Adding ───────────────────────────────────────────────────────────────────

/** Paths and grass lie under everything, and a tree has room under it. */
const canLieOver = ({ kind, fields }: Kind): boolean =>
  kind === 'tree' || (kind === 'area' && isBackground(fields));

/** Puts something new where the user is looking, and selects it. */
export async function add(kind: Kind): Promise<void> {
  const layout = await settledLayout();
  if (!layout) return;
  const { centre, select } = useMapStore.getState();
  const ground = groundOf(layout);
  const shape = placedNear(
    kind.shape,
    centre(),
    canLieOver(kind) ? { ...ground, taken: [] } : ground,
  );
  const name = nextName(kind.name, namesOn(layout));
  const [target] = await putAll(`Add ${name}`, [{ ...kind, name, shape }], layout);
  if (target) select(target);
  useSaid.setState({ text: `Added: ${name}` });
}

// ── Copies ───────────────────────────────────────────────────────────────────

const storedKeys = ['id', 'createdAt', 'updatedAt', 'deletedAt', 'rev', 'plotId'];
/** What is true of the first one only: where it is, what it holds and what somebody said of it. */
const ownKeys = ['name', 'shape', 'z', 'x', 'y', 'canopyRadiusCm', 'butt', 'rotationSlot', 'notes'];

/** What a copy has in common with the first one. Nothing has been laid on a bed that is new. */
function fieldsOf({ record, target }: Thing): object {
  const without = [...storedKeys, ...ownKeys, 'needsConfirm', 'locked'];
  const fields = Object.entries(record).filter(([key]) => !without.includes(key));
  const bare = target.kind === 'bed' ? { cover: 'open', mulch: 'none' } : {};
  return { ...Object.fromEntries(fields), ...bare };
}

/** Puts a copy beside a thing, and selects it. What grows in a bed is not copied. */
export async function duplicate(thing: Thing): Promise<void> {
  const layout = await settledLayout();
  if (!layout) return;
  const { turn, select } = useMapStore.getState();
  const name = nextName(thing.name, namesOn(layout));
  const item = {
    kind: thing.target.kind,
    fields: fieldsOf(thing),
    name,
    shape: placedBeside(thing.shape, groundOf(layout), turn),
  };
  const [copy] = await putAll(`Duplicate ${thing.name}`, [item], layout);
  if (copy) select(copy);
  useSaid.setState({ text: `Added: ${name}` });
}

/** Puts copies of a thing in these places, numbered in this order. */
export async function repeat(thing: Thing, shapes: readonly Shape[]): Promise<void> {
  const layout = await settledLayout();
  if (!layout || shapes.length === 0) return;
  const names = namesOn(layout);
  const items = shapes.map((shape): Item => {
    const name = nextName(thing.name, names);
    names.push(name);
    return { kind: thing.target.kind, fields: fieldsOf(thing), name, shape };
  });
  await putAll(`Repeat ${thing.name}`, items, layout);
  const [first, last] = [items[0]?.name, items.at(-1)?.name];
  useSaid.setState({ text: `Added: ${first === last ? first : `${first} to ${last}`}` });
}

// ── What it is ───────────────────────────────────────────────────────────────

/** What it is called now that it is something else, unless something is called that already. */
function newName(name: string, before: string, now: string, layout: MapLayout): string {
  const next = renamedAs(name, before, now);
  return next === name ? name : nextName(next, namesOn(layout));
}

/** Says which tree it is, or that it is none that the crop library knows. */
export async function changeTree(
  thing: Thing,
  cropId: string | undefined,
  words: { before: string; now: string },
): Promise<void> {
  const layout = await settledLayout();
  if (!layout) return;
  const name = newName(thing.name, words.before, words.now, layout);
  await change(thing, { cropId, name }, `Change ${thing.name} to ${words.now.toLowerCase()}`);
}

/**
 * Turns a hedge into a fence, or into a tree stump, which is kept in another table and so becomes
 * another record. Whoever says what a thing is has looked at it.
 */
export async function changeSort(thing: Thing, to: Sort): Promise<void> {
  const layout = await settledLayout();
  const from = sortOf(thing);
  if (!layout || !from || from === to) return;
  const { target, record } = thing;
  const { kind, word, fields, shape: usual, isRound } = sorts[to];
  const shape = shapeAs(thing.shape, usual, isRound);
  const name = record.name && newName(record.name, sorts[from].word, word, layout);
  const label = `Change ${thing.name} to ${word.toLowerCase()}`;

  if (kind === target.kind) {
    // What only the old kind had goes with it, and so does its height: each has one of its own.
    const own = ['surface', 'evergreen', 'butt', 'heightCm'].filter((key) => key in record);
    const none = Object.fromEntries(own.map((key) => [key, undefined]));
    const patch = { ...none, ...fields, name, shape, needsConfirm: undefined };
    await repo.update(tables[kind], target.id, patch as RecordPatch<'areas'>, label, { scope });
    return;
  }
  const { result } = await repo.transaction(
    label,
    async (tx) => {
      await tx.remove(tables[target.kind], target.id);
      return await put(tx, { kind, fields, name: name ?? word, shape }, layout);
    },
    { scope },
  );
  useMapStore.getState().select(result);
}
