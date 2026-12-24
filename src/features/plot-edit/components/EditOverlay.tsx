/** What is on the screen around the map for editing: the way in, the edit bar and the live size. */
import { Check, PencilRuler, Redo2, Undo2 } from 'lucide-react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Mode, ModeButton } from '@/app/shell';
import { useSetting, useUndoState } from '@/db';
import type { Camera } from '@/domain/geometry';
import { isDeepEqual, type Scene, useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { flush, redo, scope, undo, useEdits, useSaid } from '../edits';
import { withHandles, workingZoom } from '../model/handles';
import { thingOf } from '../thing';
import { finishEditing, startEditing, stopEditing } from '../tool';
import { dragWords } from '../words';

export function EditOverlay({ scene }: { scene: Scene }) {
  const isEditing = useMapStore((s) => s.mode === 'edit');
  // Leaving the screen ends it, and so does anything else that takes the map away.
  useEffect(
    () => () => {
      if (useMapStore.getState().mode === 'edit') stopEditing();
    },
    [],
  );
  return isEditing ? <Editing scene={scene} /> : <WayIn />;
}

/** Whether Done was pressed a moment ago, so that the focus goes back to where it came from. */
let hasJustLeft = false;

const leave = () => {
  hasJustLeft = true;
  void finishEditing();
};

function WayIn() {
  const bottom = useMapStore((s) => s.insets.bottom);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (hasJustLeft) button.current?.focus({ preventScroll: true });
    hasJustLeft = false;
  }, []);
  return (
    <Button
      ref={button}
      variant="secondary"
      icon={PencilRuler}
      className="pointer-events-auto absolute left-4 transition-[bottom] duration-250 ease-ui"
      style={{ bottom: bottom + 16 }}
      onClick={startEditing}
    >
      Edit layout
    </Button>
  );
}

function Editing({ scene }: { scene: Scene }) {
  const { canUndo, canRedo } = useUndoState(scope);
  const isPending = useEdits((s) => s.isPending);
  const said = useSaid((s) => s.text);
  useInReach(scene);
  useSaves();
  useUndoKeys();
  useBackButton();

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
        <ModeButton variant="primary" icon={Check} label="Done" onClick={leave} />
      </Mode>
      <span role="status" className="sr-only">
        {said}
      </span>
      <LiveSize scene={scene} />
    </>
  );
}

/**
 * Keeps what is selected in reach with its handles. The map comes close enough to work on it, but
 * only until someone moves the map: whoever zooms out to carry a bed further has a reason.
 */
function useInReach(scene: Scene): void {
  const selection = useMapStore((s) => s.selection);
  const bottom = useMapStore((s) => s.insets.bottom);
  const drops = useMapStore((s) => s.drops);
  const cameClose = useRef<{ id: string; camera: Camera }>(null);
  const reach = useEffectEvent(() => {
    const thing = thingOf(scene.layout, selection);
    const { reveal, turn, camera, isHeld } = useMapStore.getState();
    if (!thing || isHeld) return;
    const { id } = thing.target;
    const isMoved = cameClose.current?.id === id && !isDeepEqual(cameClose.current.camera, camera);
    const minZoom = isMoved ? undefined : workingZoom(thing.shape);
    const zoom = Math.max(camera.zoom, minZoom ?? 0);
    reveal(withHandles(thing.shape, { zoom, turn }), { minZoom });
    if (!isMoved) cameClose.current = { id, camera: useMapStore.getState().camera };
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when the sheet covers more of the map, and when a finger lets go
  useEffect(reach, [selection?.id, bottom, drops]);
}

/** Saves what the buttons did to a thing before anything is done to another. */
function useSaves(): void {
  const id = useMapStore((s) => s.selection?.id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another thing is selected
  useEffect(() => () => void flush(), [id]);
  useEffect(() => {
    // The page may be gone before the pause after a button is over.
    const save = () => void flush();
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

/** On Android, Back leaves the mode when nothing is selected, and not the app. */
function useBackButton(): void {
  const hasSelection = useMapStore((s) => s.selection !== null);
  useEffect(() => {
    if (hasSelection || !('CloseWatcher' in window)) return;
    const watcher = new (window.CloseWatcher as new () => EventTarget & { destroy(): void })();
    watcher.addEventListener('close', leave);
    return () => {
      watcher.removeEventListener('close', leave);
      watcher.destroy();
    };
  }, [hasSelection]);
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
  const words = dragWords(shape, drag.grip, drag.same, { plot: { w, h }, turn, unit });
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
