/** What is on the screen around the map for editing: the edit bar and the live size. */
import { Check, Plus, Redo2, Ruler, Undo2, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Mode, ModeButton, useBackFirst, useIsComputer, useUndoKeys } from '@/app/shell';
import { useSetting, useUndoState } from '@/db';
import { boundsOfPoints, outline } from '@/domain/geometry';
import { type Scene, useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { type Copying, flush, isTypingNow, redo, scope, undo, useEdits, useSaid } from '../edits';
import { inReach, workingZoom } from '../model/handles';
import { markOf, thingOf } from '../thing';
import { finishEditing, stopEditing } from '../tool';
import { dragWords } from '../words';
import { AddPanel, AddSheet } from './AddSheet';
import { PlotSheet } from './PlotSheet';

export function EditOverlay({ scene }: { scene: Scene }) {
  const isEditing = useMapStore((s) => s.mode === 'edit');
  // Leaving the screen ends it, and so does anything else that takes the map away.
  useEffect(
    () => () => {
      if (useMapStore.getState().mode === 'edit') stopEditing();
    },
    [],
  );
  const isComputer = useIsComputer();
  if (!isEditing) return null;
  return (
    <>
      <Editing scene={scene} />
      {isComputer && <AddPanel layout={scene.layout} />}
    </>
  );
}

function Editing({ scene }: { scene: Scene }) {
  const { canUndo, canRedo } = useUndoState(scope);
  const isPending = useEdits((s) => s.isPending);
  const said = useSaid((s) => s.text);
  const hasSelection = useMapStore((s) => s.selection !== null);
  const copying = useEdits((s) => s.copying);
  /** The sheet that belongs to the mode and to nothing on the plot. */
  const [own, setOwn] = useState<'add' | 'plot' | null>(null);
  useInReach(scene);
  useSaves();
  useUndoKeys({ undo: () => void undo(), redo: () => void redo() });
  const close = () => setOwn(null);
  // One after the other. The sheet of a selected thing sees to its own.
  useBackFirst(own !== null, close);
  useBackFirst(own === null && !hasSelection, finishEditing);
  const openOwn = (sheet: 'add' | 'plot') => () => {
    // One sheet at a time: that of the thing chosen before makes way.
    useMapStore.getState().select(null);
    setOwn(sheet);
  };
  useEffect(() => {
    // And this one does, for whatever is chosen on the map or with Back while it is open.
    if (hasSelection) setOwn(null);
  }, [hasSelection]);

  if (copying) return <Copies {...copying} />;
  return (
    <>
      <Mode
        title="Edit layout"
        detail="Tap something, then drag it."
        aside={
          <Button variant="secondary" icon={Ruler} onClick={openOwn('plot')}>
            The plot
          </Button>
        }
      >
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
        <ModeButton
          icon={Plus}
          label="Add"
          // The panel has all of it there.
          className="computer:hidden"
          onClick={openOwn('add')}
        />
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
      <AddSheet open={own === 'add'} onClose={close} layout={scene.layout} />
      <PlotSheet open={own === 'plot'} onClose={close} layout={scene.layout} />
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

/** The map keeps this much clear round what it shows. */
const ROUND_PX = 16;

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
    const { reveal, isHeld, moves, camera, viewport, insets } = useMapStore.getState();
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
    const clear = {
      w: viewport.width - insets.left - insets.right - ROUND_PX * 2,
      h: viewport.height - insets.top - insets.bottom - ROUND_PX * 2,
    };
    const show = () => {
      const { zoom } = useMapStore.getState().camera;
      reveal(inReach(shape, { zoom, turn }, clear), { minZoom });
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
