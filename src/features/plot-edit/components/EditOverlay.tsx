/** What is on the screen around the map for editing: the edit bar and the live size. */
import { Check, Plus, Redo2, Undo2, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Mode, ModeButton } from '@/app/shell';
import { useSetting, useUndoState } from '@/db';
import { boundsOfPoints, outline } from '@/domain/geometry';
import { type Scene, useMapStore } from '@/map';
import { type Copying, flush, isTypingNow, redo, scope, undo, useEdits, useSaid } from '../edits';
import { withHandles, workingZoom } from '../model/handles';
import { markOf, thingOf } from '../thing';
import { finishEditing, stopEditing } from '../tool';
import { dragWords } from '../words';
import { AddSheet } from './AddSheet';

export function EditOverlay({ scene }: { scene: Scene }) {
  const isEditing = useMapStore((s) => s.mode === 'edit');
  // Leaving the screen ends it, and so does anything else that takes the map away.
  useEffect(
    () => () => {
      if (useMapStore.getState().mode === 'edit') stopEditing();
    },
    [],
  );
  return isEditing && <Editing scene={scene} />;
}

function Editing({ scene }: { scene: Scene }) {
  const { canUndo, canRedo } = useUndoState(scope);
  const isPending = useEdits((s) => s.isPending);
  const said = useSaid((s) => s.text);
  const hasSelection = useMapStore((s) => s.selection !== null);
  const copying = useEdits((s) => s.copying);
  const [isAdding, setIsAdding] = useState(false);
  useInReach(scene);
  useSaves();
  useUndoKeys();
  useBackButton(isAdding ? () => setIsAdding(false) : finishEditing, isAdding || !hasSelection);
  const openList = () => {
    // One sheet at a time: that of the thing chosen before makes way.
    useMapStore.getState().select(null);
    setIsAdding(true);
  };
  useEffect(() => {
    // And the list does, for whatever is chosen on the map or with Back while it is open.
    if (hasSelection) setIsAdding(false);
  }, [hasSelection]);

  if (copying) return <Copies {...copying} />;
  return (
    <>
      <Mode title="Edit layout" detail="Tap something, then drag it.">
        <ModeButton
          small
          icon={Undo2}
          label="Undo"
          disabled={!canUndo && !isPending}
          onClick={() => void undo()}
        />
        <ModeButton
          small
          icon={Redo2}
          label="Redo"
          disabled={!canRedo || isPending}
          onClick={() => void redo()}
        />
        <ModeButton icon={Plus} label="Add" onClick={openList} />
        <ModeButton
          variant="primary"
          icon={Check}
          label="Done"
          onClick={() => void finishEditing()}
        />
      </Mode>
      <span role="status" className="sr-only">
        {said}
      </span>
      <LiveSize scene={scene} />
      <AddSheet open={isAdding} onClose={() => setIsAdding(false)} layout={scene.layout} />
    </>
  );
}

/** What is left to decide when the copies are laid out on the map. */
function Copies({ label, covered, shapes, make, leave }: Copying) {
  const warning =
    covered === 1
      ? 'One of them lies on top of something.'
      : `${covered} of them lie on top of something.`;
  return (
    <>
      <Mode
        title="Edit layout"
        detail={covered > 0 ? warning : 'Set how many, and the gaps between them.'}
      >
        <ModeButton icon={X} label="Cancel" onClick={leave} />
        <ModeButton
          variant="primary"
          icon={Check}
          label={label}
          disabled={shapes.length === 0}
          onClick={() => void make()}
        />
      </Mode>
      <span role="status" className="sr-only">
        {covered > 0 && warning}
      </span>
    </>
  );
}

/**
 * Keeps what is selected in reach with its handles. The map comes close enough to work on it, but
 * only until someone moves the map: whoever zooms out to carry a bed further has a reason.
 */
function useInReach(scene: Scene): void {
  const selection = useMapStore((s) => s.selection);
  const copies = useEdits((s) => s.copying?.shapes);
  const bottom = useMapStore((s) => s.insets.bottom);
  const turn = useMapStore((s) => s.turn);
  const drops = useMapStore((s) => s.drops);
  // None yet for something new, which is chosen a moment before the plot is drawn with it.
  const shape = JSON.stringify(thingOf(scene.layout, selection)?.shape);
  /** What the map came close to last, and how often it had been moved by then. */
  const cameClose = useRef<{ id: string; moves: number }>(null);
  const reach = useEffectEvent(() => {
    const thing = thingOf(scene.layout, selection);
    const { reveal, isHeld, moves, camera } = useMapStore.getState();
    if (!thing || isHeld) return;
    const { shape, target } = thing;
    if (cameClose.current?.id !== target.id) cameClose.current = { id: target.id, moves };
    if (copies) {
      // From here on the map shows what there is around it, and stays as far off when they are made.
      cameClose.current.moves = -1;
      const all = boundsOfPoints([shape, ...copies].flatMap(outline));
      // No closer than it is, and further off if they need more room.
      reveal({ type: 'rect', ...all }, { minZoom: camera.zoom, centre: true });
      return;
    }
    const minZoom = cameClose.current.moves === moves ? workingZoom(shape) : undefined;
    const show = () => {
      const { zoom } = useMapStore.getState().camera;
      reveal(withHandles(shape, { zoom, turn }), { minZoom });
    };
    show();
    show(); // the handles keep their size on screen, so from further off they need more of the plot
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when the sheet covers more of the map, when a finger lets go, and when a button or Undo has moved it
  useEffect(reach, [selection?.id, bottom, turn, drops, shape, copies]);
}

/** Saves what the buttons did to a thing before anything is done to another. */
function useSaves(): void {
  const id = useMapStore((s) => s.selection?.id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another thing is selected
  useEffect(() => () => void flush(), [id]);
  useEffect(() => {
    // A phone may not wait for the pause after a press: an app that is put away can be gone at any
    // time. Closing or reloading a page leaves no time to save, whatever is done here.
    const save = () => {
      if (!isTypingNow()) void flush();
    };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    return () => {
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
    };
  }, []);
}

/** Ctrl or Cmd with Z, wherever the focus is, but not while something is typed. */
function useUndoKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z') return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      e.preventDefault();
      void (e.shiftKey ? redo() : undo());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/**
 * On Android, Back closes the list of what can be added, or leaves the mode when nothing is
 * selected, and not the app. The sheet of a selected thing sees to its own.
 */
function useBackButton(onBack: () => void, isOn: boolean): void {
  const back = useEffectEvent(onBack);
  useEffect(() => {
    if (!isOn || !('CloseWatcher' in window)) return;
    const watcher = new (window.CloseWatcher as new () => EventTarget & { destroy(): void })();
    const leave = () => back();
    watcher.addEventListener('close', leave);
    return () => {
      watcher.removeEventListener('close', leave);
      watcher.destroy();
    };
  }, [isOn]);
}

/** Clear of the finger, and of the edges of the map. */
const ABOVE_PX = 56;
const HALF_WIDTH_PX = 96;
const HEIGHT_PX = 56;

function LiveSize({ scene }: { scene: Scene }) {
  const drag = useEdits((s) => s.drag);
  const unit = useSetting('lengthUnit') ?? 'm';
  const turn = useMapStore((s) => s.turn);
  const width = useMapStore((s) => s.viewport.width);
  if (!drag) return null;
  const { target } = drag.thing;
  const shape = thingOf(scene.layout, target)?.shape;
  if (!shape) return null;
  const { widthCm: w, heightCm: h } = scene.layout.plot;
  const mark = markOf(target);
  const words = dragWords(shape, drag.grip, drag.same, { plot: { w, h }, turn, unit, mark });
  const isAtTop = drag.at.y < ABOVE_PX + HEIGHT_PX;
  return (
    <div
      aria-hidden
      data-testid="live-size"
      className="absolute -translate-x-1/2 rounded-tag border-(length:--stroke) border-ground bg-ink px-3 py-1 text-center font-semibold whitespace-nowrap text-ground"
      style={{
        left: Math.min(width - HALF_WIDTH_PX, Math.max(HALF_WIDTH_PX, drag.at.x)),
        top: isAtTop ? drag.at.y + ABOVE_PX : drag.at.y - ABOVE_PX - HEIGHT_PX,
      }}
    >
      {words.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
