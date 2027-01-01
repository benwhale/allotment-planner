/**
 * Changes on their way from a finger or a button to the database.
 *
 * What is drawn meanwhile is a draft in the map's state. A drag is saved when the finger lifts.
 * Presses of an arrow or a stepper that follow each other closely are saved together, so that they
 * are one step to undo.
 */
import { create } from 'zustand';
import { reportUndo, toastUndo } from '@/app/shell';
import { db, type HistoryRow, type RecordPatch, repo, undoStateReady } from '@/db';
import { area, type Vec } from '@/domain/geometry';
import { plural } from '@/domain/reasons';
import type { Bed, Planting, Plot, Shape } from '@/domain/types';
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

/** The copies that "Repeat" is about to make, for the map and for the buttons of the mode. */
export interface Copying {
  shapes: readonly Shape[];
  /** How many of them lie on something. */
  covered: number;
  /** What the button says that makes them. */
  label: string;
  make: () => Promise<void>;
  leave: () => void;
}

/** The numbers of the plot itself that can be changed. */
export type PlotNumbers = Pick<Plot, 'widthCm' | 'heightCm' | 'northBearingDeg'>;

interface Edits {
  drag: Drag | null;
  /** Something has been changed with buttons, and the history does not know of it yet. */
  isPending: boolean;
  /**
   * A height that was changed, which the map does not draw. Once it is stored, `rev` is that of the
   * record it is in, and it counts only until the screen has that record.
   */
  height: { id: string; cm: number; rev?: number } | null;
  /** The numbers of the plot, which count for as long. */
  plot: { now: PlotNumbers; rev?: number } | null;
  copying: Copying | null;
  /** An L-shape that somebody has called odd, so that its corners need not stay square. */
  freed: string | null;
  /** The corner of an odd shape that the arrows in its sheet move, while they are there. */
  corner: number | null;
}

export const useEdits = create<Edits>(() => ({
  drag: null,
  isPending: false,
  height: null,
  plot: null,
  copying: null,
  freed: null,
  corner: null,
}));

export type Shaping = 'move' | 'resize' | 'turn' | 'shape';
const verbs: Record<Shaping, string> = {
  move: 'Move',
  resize: 'Resize',
  turn: 'Turn',
  shape: 'Change the shape of',
};

// ── Saving ───────────────────────────────────────────────────────────────────

/** Saves run one after the other, so that undo finds them in the order they were made. */
let saves: Promise<void> = Promise.resolve();

export const later = (work: () => Promise<unknown>): Promise<void> => {
  // One that fails must not keep those after it from being saved.
  saves = saves.then(async () => void (await work())).catch(console.error);
  return saves;
};

/**
 * Stores something as one step in the history, and tells which. If it cannot be, what is stored
 * counts again. `putBack` is for what the map would go on drawing.
 */
export async function attempt(
  name: string,
  store: () => Promise<number | null>,
  putBack = () => {},
): Promise<number | null> {
  try {
    return await store();
  } catch (error) {
    putBack();
    showToast({ title: `${name} could not be changed`, detail: 'It is back as it was.' });
    console.error(error);
    return null;
  }
}

/** Stores the shape that a thing is drawn with. */
export function save({ target, name }: Thing, change: Shaping, shape: Shape): Promise<void> {
  const { id } = target;
  const label = `${verbs[change]} ${name}`;
  return later(async () => {
    const historyId = await attempt(
      name,
      () => store(target, shape, label),
      () => useMapStore.getState().setDraft(id, null),
    );
    letGo(id, shape);
    await tellOfCrops(historyId);
  });
}

/** Lets the map go back to what is stored, unless the thing has been changed again meanwhile. */
const letGo = (id: string, shape: Shape): void => {
  const { drafts, settleDraft } = useMapStore.getState();
  if (drafts[id] === shape) settleDraft(id);
};

/**
 * For a draft that a drag has put back, because nothing came of it: the change that it belongs to
 * was saved meanwhile, and left the draft of the drag alone.
 */
export const settle = (id: string, shape: Shape): Promise<void> =>
  later(async () => letGo(id, shape));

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

/** Which crops have lost ground between two states of the same rows, in words. Null if none has. */
function lostGround(
  before: readonly HistoryRow[],
  after: readonly HistoryRow[],
): { title: string; detail?: string } | null {
  let bed = '';
  let [homeless, cut] = [0, 0];
  for (const [i, { table, row }] of before.entries()) {
    const now = after[i]?.row;
    if (!row || !now) continue;
    if (table === 'beds') bed = (now as Bed).name;
    if (table !== 'plantings') continue;
    const [was, is] = [row, now] as [Planting, Planting];
    if (was.bedId && !is.bedId) homeless++;
    else if (was.region && is.region && area(is.region) < area(was.region)) cut++;
  }
  const gone = `${plural(homeless, 'crop no longer fits', 'crops no longer fit')} in ${bed}`;
  const less = `${plural(cut, 'crop has', 'crops have')} less room`;
  if (homeless > 0) return { title: gone, ...(cut > 0 && { detail: `${less} there.` }) };
  return cut > 0 ? { title: `${less} in ${bed}` } : null;
}

/** The same for a step that has just been stored. */
export async function lostIn(historyId: number | null): Promise<ReturnType<typeof lostGround>> {
  const step = historyId === null ? undefined : await db.editHistory.get(historyId);
  return step ? lostGround(step.before, step.after) : null;
}

/**
 * A bed that got smaller has taken the ground from under some of its crops. Whoever is busy with the
 * bed would find out much later, so they are told now, with the way back.
 */
async function tellOfCrops(historyId: number | null): Promise<void> {
  const lost = await lostIn(historyId);
  if (lost) toastUndo(lost.title, historyId, { detail: lost.detail });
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
  /** It comes from a number that is not typed to its end. "1" may be on its way to "1.2". */
  isTyping: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}
let run: Run<unknown> | null = null;

/** One press, or one more figure of a number. Gives what it comes to. */
export function press<T>(
  key: string,
  drawn: T,
  make: (now: T, base: T) => T,
  save: Run<T>['save'],
  isTyping: boolean,
  isTrying = false,
): T {
  if (run && run.key !== key) void flush();
  const { base, now } = (run as Run<T> | null) ?? { base: drawn, now: drawn };
  clearTimeout(run?.timer);
  const next = make(now, base);
  const timer = isTyping || isTrying ? undefined : setTimeout(() => void flush(), PAUSE_MS);
  run = { key, base, now: next, save, isTyping, timer } as Run<unknown>;
  useEdits.setState({ isPending: true });
  return next;
}

/** Saves what the buttons have changed, now. Resolves when everything is saved. */
export function flush(): Promise<void> {
  if (!run) return saves;
  const { base, now, save, timer } = run;
  clearTimeout(timer);
  run = null;
  const saved = save(now, base);
  void settlePending();
  return saved;
}

/**
 * `Undo` goes by the history once that has heard of the last change. It must not go out in between,
 * because a tap on it would be lost.
 */
async function settlePending(): Promise<void> {
  let last: Promise<void>;
  do {
    last = saves;
    await last;
    await undoStateReady(scope);
  } while (saves !== last); // a drag has ended meanwhile, and is being saved
  if (!run) useEdits.setState({ isPending: false });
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
 * Changes a thing with a button or a typed number. `make` gets the shape from before the first of
 * several presses as well as the present one: sizes are worked out from the former, because each
 * step rounds a turned shape to whole centimetres. `isTyping` waits for the rest of the number,
 * `isTrying` until something else is done, for a choice that somebody may only look at. `part` tells
 * apart what is not one change, such as the lengths of two sides. Gives both shapes, the present one
 * as it is after the change.
 */
export function adjust(
  thing: Thing,
  change: Shaping,
  make: (now: Shape, base: Shape) => Shape,
  { isTyping = false, isTrying = false, part = '' } = {},
): { now: Shape; base: Shape } {
  const { id } = thing.target;
  const store = (shape: Shape, base: Shape) =>
    // Back where it began. The draft may still stand for an earlier change that is being saved.
    isDeepEqual(shape, base) ? settle(id, shape) : save(thing, change, shape);
  // The screen may be a press behind what is drawn.
  const drawn = useMapStore.getState().drafts[id] ?? thing.shape;
  let base = drawn;
  const makeFrom = (now: Shape, first: Shape) => {
    base = first;
    return make(now, first);
  };
  const now = press(`${id} ${change} ${part}`, drawn, makeFrom, store, isTyping, isTrying);
  useMapStore.getState().setDraft(id, now);
  return { now, base };
}

/** Whether the screen still has the record from before a change that the map does not draw. */
export const isAhead = (change: { rev?: number }, record: { rev: number }): boolean =>
  change.rev === undefined || record.rev < change.rev;

/** Says which record has such a change, unless it was changed again meanwhile. */
export function handOver(
  key: 'height' | 'plot',
  change: object | null,
  record: { rev: number } | undefined,
): void {
  if (!change || useEdits.getState()[key] !== change) return;
  useEdits.setState({ [key]: record ? { ...change, rev: record.rev } : null });
}

/** How tall something is. The map does not draw that, so `height` holds it until it is stored. */
export function adjustHeight(thing: Thing, cm: number, { isTyping = false } = {}): void {
  const { target, name } = thing;
  const { id } = target;
  const store = (heightCm: number | undefined, base: number | undefined) => {
    const { height } = useEdits.getState();
    return later(async () => {
      if (heightCm !== base) {
        const label = `Change the height of ${name}`;
        await attempt(name, () => amend(target, { heightCm }, label));
      }
      handOver('height', height, await db.table<Thing['record']>(tables[target.kind]).get(id));
    });
  };
  const drawn = heightNow(thing, useEdits.getState().height);
  press<number | undefined>(`${id} height`, drawn, () => cm, store, isTyping);
  useEdits.setState({ height: { id, cm } });
}

/** The height to show, which may be ahead of the record on the screen. */
export function heightNow({ target, record }: Thing, height: Edits['height']): number | undefined {
  if (height?.id === target.id && isAhead(height, record)) return height.cm;
  return 'heightCm' in record ? record.heightCm : undefined;
}

// ── Undo ─────────────────────────────────────────────────────────────────────

/** What was last undone or done again, for a screen reader. */
export const useSaid = create<{ text: string }>(() => ({ text: '' }));

export async function undo(): Promise<void> {
  await flush();
  const result = await repo.undo({ scope });
  reportUndo(result);
  if (!result.ok) return;
  useSaid.setState({ text: `Undone: ${result.label}` });
  // A bed that was made larger may have been planted since, on the ground that has gone now.
  const step = await db.editHistory.get(result.historyId);
  const lost = step && lostGround(step.after, step.before);
  if (lost) {
    showToast({
      ...lost,
      detail: [lost.detail, 'Redo puts this right.'].filter(Boolean).join(' '),
    });
  }
}

export async function redo(): Promise<void> {
  await flush();
  const result = await repo.redo({ scope });
  reportUndo(result);
  if (!result.ok) return;
  useSaid.setState({ text: `Done again: ${result.label}` });
  await tellOfCrops(result.historyId);
}

// ── Other changes ────────────────────────────────────────────────────────────

/** Changes what is said of a thing. Whoever does that has looked at it. */
async function amend(
  { kind, id }: MapTarget,
  patch: object,
  label: string,
): Promise<number | null> {
  const next = { ...patch, needsConfirm: undefined } as RecordPatch<'areas'>;
  // The repository checks every row against its table.
  return (await repo.update(tables[kind], id, next, label, { scope })).historyId;
}

export async function change(
  { target }: Thing,
  patch: object,
  label: string,
): Promise<number | null> {
  await flush();
  return amend(target, patch, label);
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
