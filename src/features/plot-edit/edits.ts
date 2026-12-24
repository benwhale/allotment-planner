/**
 * Changes on their way from a finger or a button to the database.
 *
 * What is drawn meanwhile is a draft in the map's state. A drag is saved when the finger lifts.
 * Presses of an arrow or a stepper that follow each other closely are saved together, so that they
 * are one step to undo.
 */
import { create } from 'zustand';
import { reportUndo, toastUndo } from '@/app/shell';
import { db, type RecordPatch, repo } from '@/db';
import type { Vec } from '@/domain/geometry';
import { plural } from '@/domain/reasons';
import type { Shape } from '@/domain/types';
import { isDeepEqual, type MapTarget, useMapStore } from '@/map';
import { showToast } from '@/ui/Toast';
import type { Grip } from './model/handles';
import type { Gap, Line } from './model/snapping';
import { type Thing, tables } from './thing';

/** The undo history of the layout is its own, so that undoing a move never undoes a watering. */
export const scope = 'layout';

/** What a finger is dragging, for the marks that go with it. */
export interface Drag {
  thing: Thing;
  grip: Grip;
  /** The finger, in pixels on the map. */
  at: Vec;
  lines: readonly Line[];
  gaps: readonly Gap[];
  same: string | null;
}

interface Edits {
  drag: Drag | null;
  /** Something has been changed with buttons and is not saved yet. */
  isPending: boolean;
  /** A height that was changed, and what was stored before. It counts until something else is. */
  height: { id: string; cm: number; base: number | undefined } | null;
  /** Where the copies will be that "Repeat" is about to make. */
  copies: readonly Shape[];
}

export const useEdits = create<Edits>(() => ({
  drag: null,
  isPending: false,
  height: null,
  copies: [],
}));

export type Shaping = 'move' | 'resize' | 'turn';
const verbs: Record<Shaping, string> = { move: 'Move', resize: 'Resize', turn: 'Turn' };

// ── Saving ───────────────────────────────────────────────────────────────────

/** Saves run one after the other, so that undo finds them in the order they were made. */
let saves: Promise<void> = Promise.resolve();

/** Saves something once everything before it is saved, or puts it back and says so. */
function later(name: string, work: () => Promise<void>, putBack: () => void): Promise<void> {
  saves = saves.then(work).catch((error) => {
    putBack();
    showToast({ title: `${name} could not be changed`, detail: 'It is back as it was.' });
    console.error(error);
  });
  return saves;
}

/** Stores the shape that a thing is drawn with, as one step in the history. */
export function save({ target, name }: Thing, change: Shaping, shape: Shape): Promise<void> {
  const { id } = target;
  const map = useMapStore.getState();
  return later(
    name,
    async () => {
      await store(target, shape, `${verbs[change]} ${name}`);
      letGo(id, shape);
    },
    () => map.setDraft(id, null),
  );
}

/** The map draws what is stored again, unless the thing has been changed since. */
const letGo = (id: string, shape: Shape): void => {
  const { drafts, settleDraft } = useMapStore.getState();
  if (drafts[id] === shape) settleDraft(id);
};

/** Whoever moves a thing has looked at it, so it no longer needs to be confirmed. */
async function store({ kind, id }: MapTarget, shape: Shape, label: string): Promise<void> {
  const needsConfirm = undefined;
  if (kind !== 'tree') {
    await repo.update(tables[kind], id, { shape, needsConfirm }, label, { scope });
  } else if (shape.type === 'circle') {
    const { cx: x, cy: y, r: canopyRadiusCm } = shape;
    await repo.update('trees', id, { x, y, canopyRadiusCm, needsConfirm }, label, { scope });
  }
}

// ── Buttons ──────────────────────────────────────────────────────────────────

/** Presses that follow each other within this time are one change. */
const PAUSE_MS = 600;

/** Several presses that will be saved together. */
interface Run<T> {
  /** What of which thing they change. */
  key: string;
  /** How it was before the first press, and how it is now. */
  base: T;
  now: T;
  save: (now: T, base: T) => Promise<void>;
  timer: ReturnType<typeof setTimeout> | undefined;
}
let run: Run<unknown> | null = null;

/** One press, or one more figure of a number. Gives what it comes to. */
function press<T>(
  key: string,
  drawn: T,
  make: (now: T, base: T) => T,
  save: Run<T>['save'],
  isTyping: boolean,
): T {
  if (run && run.key !== key) void flush();
  const { base, now } = (run as Run<T> | null) ?? { base: drawn, now: drawn };
  clearTimeout(run?.timer);
  const next = make(now, base);
  const timer = isTyping ? undefined : setTimeout(() => void flush(), PAUSE_MS);
  run = { key, base, now: next, save, timer } as Run<unknown>;
  useEdits.setState({ isPending: true });
  return next;
}

/** Saves what the buttons have changed, now. Resolves when everything is saved. */
export function flush(): Promise<void> {
  if (!run) return saves;
  const { base, now, save, timer } = run;
  clearTimeout(timer);
  run = null;
  useEdits.setState({ isPending: false });
  return save(now, base);
}

/**
 * Changes a thing with a button or a typed number. `make` gets the shape from before the first of
 * several presses as well as the present one: sizes are worked out from the former, because each
 * step rounds a turned shape to whole centimetres. `isTyping` waits for the rest of the number.
 */
export function adjust(
  thing: Thing,
  change: Shaping,
  make: (now: Shape, base: Shape) => Shape,
  { isTyping = false } = {},
): void {
  const { id } = thing.target;
  const store = (shape: Shape, base: Shape) =>
    // Back where it began. The draft may still stand for an earlier change that is being saved.
    isDeepEqual(shape, base)
      ? later(
          thing.name,
          async () => letGo(id, shape),
          () => {},
        )
      : save(thing, change, shape);
  // The screen may be a press behind what is drawn.
  const drawn = useMapStore.getState().drafts[id] ?? thing.shape;
  const next = press(`${id} ${change}`, drawn, make, store, isTyping);
  useMapStore.getState().setDraft(id, next);
}

/** How tall something is. The map does not draw that, so `height` holds it until it is stored. */
export function adjustHeight(thing: Thing, cm: number, { isTyping = false } = {}): void {
  const { target, name, record } = thing;
  const stored = 'heightCm' in record ? record.heightCm : undefined;
  const store = (heightCm: number | undefined, base: number | undefined) =>
    heightCm === base
      ? saves
      : later(
          name,
          async () => void (await amend(thing, { heightCm }, `Change the height of ${name}`)),
          () => useEdits.setState({ height: null }),
        );
  press<number | undefined>(`${target.id} height`, stored, () => cm, store, isTyping);
  useEdits.setState({ height: { id: target.id, cm, base: stored } });
}

/** The height to show, which may be ahead of what is stored. */
export const heightNow = (
  { target, record }: Thing,
  height: Edits['height'],
): number | undefined => {
  const stored = 'heightCm' in record ? record.heightCm : undefined;
  return height?.id === target.id && height.base === stored ? height.cm : stored;
};

// ── Undo ─────────────────────────────────────────────────────────────────────

/** What was last undone or done again, for a screen reader. */
export const useSaid = create<{ text: string }>(() => ({ text: '' }));

export async function undo(): Promise<void> {
  await flush();
  useEdits.setState({ height: null });
  const result = await repo.undo({ scope });
  reportUndo(result);
  if (result.ok) useSaid.setState({ text: `Undone: ${result.label}` });
}

export async function redo(): Promise<void> {
  await flush();
  useEdits.setState({ height: null });
  const result = await repo.redo({ scope });
  reportUndo(result);
  if (result.ok) useSaid.setState({ text: `Done again: ${result.label}` });
}

// ── Other changes ────────────────────────────────────────────────────────────

/** Changes what is said of a thing. Whoever does that has looked at it. */
async function amend({ target }: Thing, patch: object, label: string): Promise<number | null> {
  const next = { ...patch, needsConfirm: undefined } as RecordPatch<'areas'>;
  // The repository checks every row against its table.
  const { historyId } = await repo.update(tables[target.kind], target.id, next, label, { scope });
  return historyId;
}

export async function change(thing: Thing, patch: object, label: string): Promise<number | null> {
  await flush();
  return amend(thing, patch, label);
}

export async function setLocked(thing: Thing, locked: boolean): Promise<void> {
  const { name } = thing;
  const patch = { locked: locked ? true : undefined };
  const historyId = await change(thing, patch, `${locked ? 'Lock' : 'Unlock'} ${name}`);
  toastUndo(`${name} ${locked ? 'locked' : 'unlocked'}`, historyId);
}

export async function rename(thing: Thing, name: string): Promise<void> {
  await change(thing, { name }, `Rename ${thing.name}`);
}

export async function remove({ target, name }: Thing): Promise<void> {
  await flush();
  const { kind, id } = target;
  const crops =
    kind === 'bed'
      ? await db.plantings
          .where({ bedId: id })
          .filter((p) => p.deletedAt === null)
          .count()
      : 0;
  const { historyId } = await repo.remove(tables[kind], id, `Delete ${name}`, { scope });
  const what = crops > 0 ? `${name} and its ${plural(crops, 'crop')}` : name;
  toastUndo(`${what} deleted`, historyId);
}
