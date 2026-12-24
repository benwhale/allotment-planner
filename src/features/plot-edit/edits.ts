/**
 * Changes on their way from a finger or a button to the database.
 *
 * What is drawn meanwhile is a draft in the map's state. A drag is saved when the finger lifts.
 * Presses of an arrow or a stepper that follow each other closely are saved together, so that they
 * are one step to undo.
 */
import { create } from 'zustand';
import { reportUndo, toastUndo } from '@/app/shell';
import { db, repo } from '@/db';
import { area, type Vec } from '@/domain/geometry';
import { plural } from '@/domain/reasons';
import type { Planting, Shape } from '@/domain/types';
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
}

export const useEdits = create<Edits>(() => ({ drag: null, isPending: false }));

export type Change = 'move' | 'resize' | 'turn';
const verbs: Record<Change, string> = { move: 'Move', resize: 'Resize', turn: 'Turn' };

// ── Saving ───────────────────────────────────────────────────────────────────

/** Saves run one after the other, so that undo finds them in the order they were made. */
let saves: Promise<void> = Promise.resolve();

const later = (work: () => Promise<void>): Promise<void> => {
  // One that fails must not keep those after it from being saved.
  saves = saves.then(work).catch(console.error);
  return saves;
};

/** Stores the shape that a thing is drawn with, as one step in the history. */
export function save({ target, name }: Thing, change: Change, shape: Shape): Promise<void> {
  const { id } = target;
  const map = useMapStore.getState();
  return later(async () => {
    let historyId: number | null;
    try {
      historyId = await store(target, shape, `${verbs[change]} ${name}`);
    } catch (error) {
      map.setDraft(id, null);
      showToast({ title: `${name} could not be changed`, detail: 'It is back where it was.' });
      console.error(error);
      return;
    }
    letGo(id, shape);
    await tellOfCrops(name, historyId);
  });
}

/** Whoever moves a thing has looked at it, so it no longer needs to be confirmed. */
async function store({ kind, id }: MapTarget, shape: Shape, label: string): Promise<number | null> {
  const needsConfirm = undefined;
  if (kind !== 'tree') {
    const patch = { shape, needsConfirm };
    return (await repo.update(tables[kind], id, patch, label, { scope })).historyId;
  }
  if (shape.type !== 'circle') return null;
  const { cx: x, cy: y, r: canopyRadiusCm } = shape;
  const patch = { x, y, canopyRadiusCm, needsConfirm };
  return (await repo.update('trees', id, patch, label, { scope })).historyId;
}

/**
 * A bed that got smaller has taken the ground from under some of its crops. Whoever is busy with the
 * bed would find out much later, so they are told now, with the way back.
 */
async function tellOfCrops(bed: string, historyId: number | null): Promise<void> {
  const step = historyId === null ? undefined : await db.editHistory.get(historyId);
  if (!step) return;
  let [homeless, cut] = [0, 0];
  for (const [i, { table, row }] of step.before.entries()) {
    const [was, is] = [row, step.after[i]?.row] as (Planting | null | undefined)[];
    if (table !== 'plantings' || !was || !is) continue;
    if (was.bedId && !is.bedId) homeless++;
    else if (was.region && is.region && area(is.region) < area(was.region)) cut++;
  }
  const gone = `${plural(homeless, 'crop no longer fits', 'crops no longer fit')} in ${bed}`;
  const less = `${plural(cut, 'crop has', 'crops have')} less room`;
  if (homeless > 0) toastUndo(gone, historyId, cut > 0 ? { detail: `${less} there.` } : {});
  else if (cut > 0) toastUndo(`${less} in ${bed}`, historyId);
}

// ── Buttons ──────────────────────────────────────────────────────────────────

/** Presses that follow each other within this time are one change. */
const PAUSE_MS = 600;

interface Run {
  thing: Thing;
  change: Change;
  /** How it was before the first press, and how it is now. */
  base: Shape;
  shape: Shape;
  /** It comes from a number that is not typed to its end. "1" may be on its way to "1.2". */
  isTyping: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}
let run: Run | null = null;

/**
 * Changes a thing with a button or a typed number. `make` gets the shape from before the first of
 * several presses as well as the present one: sizes are worked out from the former, because each
 * step rounds a turned shape to whole centimetres. `isTyping` waits for the rest of the number.
 */
export function adjust(
  thing: Thing,
  change: Change,
  make: (now: Shape, base: Shape) => Shape,
  { isTyping = false } = {},
): void {
  const { id } = thing.target;
  if (run && (run.thing.target.id !== id || run.change !== change)) void flush();
  // The screen may be a press behind what is drawn.
  const drawn = useMapStore.getState().drafts[id] ?? thing.shape;
  const { base, shape } = run ?? { base: drawn, shape: drawn };
  clearTimeout(run?.timer);
  const next = make(shape, base);
  const timer = isTyping ? undefined : setTimeout(() => void flush(), PAUSE_MS);
  run = { thing, change, base, shape: next, isTyping, timer };
  useMapStore.getState().setDraft(id, next);
  useEdits.setState({ isPending: true });
}

/** Saves what the buttons have changed, now. Resolves when everything is saved. */
export function flush(): Promise<void> {
  if (!run) return saves;
  const { thing, change, base, shape, timer } = run;
  clearTimeout(timer);
  run = null;
  useEdits.setState({ isPending: false });
  // Back where it began. The draft may still stand for an earlier change that is being saved.
  if (isDeepEqual(shape, base)) return settle(thing.target.id, shape);
  return save(thing, change, shape);
}

/** Whether what has been changed last is a number that is still being typed. */
export const isTypingNow = (): boolean => run?.isTyping ?? false;

/**
 * Somebody has left a field, also one that was emptied and has no number to commit. What there is
 * by then is saved like a press. Not at once: `Undo` would go out under the finger that is on it.
 */
export function endTyping(): void {
  if (!run?.isTyping) return;
  run = { ...run, isTyping: false, timer: setTimeout(() => void flush(), PAUSE_MS) };
}

/**
 * For a draft that a drag has put back, because nothing came of it: the change that it belongs to
 * was saved meanwhile, and left the draft of the drag alone.
 */
export const settle = (id: string, shape: Shape): Promise<void> =>
  later(async () => letGo(id, shape));

/** Lets the map go back to what is stored, unless the thing has been changed again meanwhile. */
const letGo = (id: string, shape: Shape) => {
  const { drafts, settleDraft } = useMapStore.getState();
  if (drafts[id] === shape) settleDraft(id);
};

// ── Undo ─────────────────────────────────────────────────────────────────────

/** What was last undone or done again, for a screen reader. */
export const useSaid = create<{ text: string }>(() => ({ text: '' }));

export async function undo(): Promise<void> {
  await flush();
  const result = await repo.undo({ scope });
  reportUndo(result);
  if (result.ok) useSaid.setState({ text: `Undone: ${result.label}` });
}

export async function redo(): Promise<void> {
  await flush();
  const result = await repo.redo({ scope });
  reportUndo(result);
  if (result.ok) useSaid.setState({ text: `Done again: ${result.label}` });
}

// ── Other changes ────────────────────────────────────────────────────────────

export async function setLocked({ target, name }: Thing, locked: boolean): Promise<void> {
  await flush();
  const label = `${locked ? 'Lock' : 'Unlock'} ${name}`;
  const patch = { locked: locked ? true : undefined };
  const { historyId } = await repo.update(tables[target.kind], target.id, patch, label, { scope });
  toastUndo(`${name} ${locked ? 'locked' : 'unlocked'}`, historyId);
}

export async function rename({ target, name: before }: Thing, name: string): Promise<void> {
  await flush();
  await repo.update(tables[target.kind], target.id, { name }, `Rename ${before}`, { scope });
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
