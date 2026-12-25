import { Layers, Maximize, Minus, Plus } from 'lucide-react';
import { type RefObject, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useStrip } from '@/app/shell';
import { NorthPoint, ScaleBar, useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { cn } from '@/ui/cn';
import type { LengthUnit } from '@/ui/format';
import { isUpright, turnMap } from './use-turn';

const ZOOM_STEP = 1.5;

/** A button with only an icon keeps this size. The one with a word on it grows with its letters. */
const BUTTON_PX = 48;
const ICON_BUTTON = 'pointer-events-auto max-h-[48px] max-w-[48px]';
/** The longest and the shortest that the scale bar may be, and what its plate adds to it. */
const SCALE_PX = 84;
const MIN_SCALE_PX = 36;
const PLATE_PX = 18;
// With letters of the usual size. These grow with them.
const GAP_PX = 8;
const EDGE_PX = 12;
/** The gap and the margin where there is little room. */
const TIGHT_GAP_PX = 4;
const TIGHT_EDGE_PX = 8;
/** A map less wide than this has no room for a column at both sides and the plot between them. */
const TWO_COLUMNS_PX = 576;

/** The width of the row of buttons, with a gap after each of them and a margin at both ends. */
const rowPx = (hasView: boolean, letters: number, gap = GAP_PX, edge = EDGE_PX) =>
  4 * BUTTON_PX + (2 * edge + 4 * gap + (hasView ? BUTTON_PX + gap : 0)) * letters;

/** The height of a column: three buttons, the gaps between them and a margin at both ends. */
const columnPx = (letters: number) =>
  2 * BUTTON_PX + (BUTTON_PX + 2 * GAP_PX + 2 * EDGE_PX) * letters;

/** How long the scale bar can be in that row on a map this wide; 0 is too short. */
export function scaleRoom(mapPx: number, hasView: boolean, letters = 1): number {
  const room = Math.min(SCALE_PX, mapPx - rowPx(hasView, letters) - PLATE_PX);
  return room < MIN_SCALE_PX ? 0 : room;
}

/** How much larger than usual the letters are, which is a setting of some browsers. */
const readLetterScale = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/**
 * Everything a pinch does, for one thumb, with the north point and the scale bar of a printed plan,
 * and the button for how the plot is looked at. They stand in a row under the plot on a phone, and
 * on both sides of it where the map is wider than it is tall, so that nothing on the plot is ever
 * hidden behind them. They ride above the strip of the year, and above the sheet, which covers
 * `coveredPx` of the map. A panel that leaves little of the map's width brings them into a row too,
 * and with large letters into two rows.
 */
export function MapControls({
  northBearingDeg,
  unit,
  coveredPx,
  viewButton,
  isViewOpen = false,
  onPressView,
}: {
  northBearingDeg: number;
  unit: LengthUnit;
  coveredPx: number;
  viewButton?: RefObject<HTMLButtonElement | null>;
  isViewOpen?: boolean;
  /** Without it there is no such button, as in a mode, which has its own way of showing the plot. */
  onPressView?: () => void;
}) {
  const { zoomBy, fit, setInsets } = useMapStore.getState();
  const zoom = useMapStore((s) => s.camera.zoom);
  const turn = useMapStore((s) => s.turn);
  const isSwinging = useMapStore((s) => s.motion === 'swing');
  const [letters] = useState(readLetterScale);
  // Asked again when the map has another size, and not on every change of it: that is slow to ask.
  const viewport = useMapStore((s) => s.viewport);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the window has turned when the map has
  const isTall = useMemo(isUpright, [viewport]);
  const isUnder = useMapStore(
    (s) => isTall || (s.panelPx > 0 && s.viewport.width < TWO_COLUMNS_PX * letters),
  );
  const strip = useStrip();
  const footPx = Math.max(coveredPx, strip.isHidden ? 0 : strip.px);
  const isLow = useMapStore((s) => s.viewport.height - footPx < columnPx(letters));
  const isRow = isUnder || isLow;
  const isSeen = useIsSeen();
  const hasView = Boolean(onPressView);
  const longestPx = useMapStore((s) =>
    isRow ? scaleRoom(s.viewport.width, hasView, letters) : SCALE_PX,
  );
  /** Beside a panel on a small phone the buttons only fit when they stand closer together. */
  const isTight = useMapStore((s) => isRow && s.viewport.width < rowPx(hasView, letters));
  /** Those to zoom with then stand above the others. */
  const isTwoRows = useMapStore(
    (s) => isRow && s.viewport.width < rowPx(hasView, letters, TIGHT_GAP_PX, TIGHT_EDGE_PX),
  );

  useLayoutEffect(() => {
    // The plot keeps a margin of its own, which is the gap between it and the controls.
    const edge = EDGE_PX * letters - 4;
    const secondRow = isTwoRows ? BUTTON_PX + TIGHT_GAP_PX * letters : 0;
    const buttonsPx = edge + BUTTON_PX * (hasView ? Math.max(1, letters) : 1) + secondRow;
    // The strip keeps its room while a mode hides it, so that the plot stays where it is.
    const row = { bottom: strip.px + buttonsPx };
    const columns = {
      left: edge + SCALE_PX + PLATE_PX,
      right: edge + BUTTON_PX,
      bottom: strip.px,
    };
    setInsets('controls', isUnder ? row : columns, isTall ? row : columns);
    const lifted = coveredPx + (isUnder ? buttonsPx : 0);
    setInsets('sheet', coveredPx > 0 ? { bottom: lifted } : null, null);
  }, [setInsets, isTall, isUnder, isTwoRows, hasView, letters, coveredPx, strip.px]);
  useLayoutEffect(
    () => () => {
      setInsets('controls', null);
      setInsets('sheet', null);
    },
    [setInsets],
  );

  const buttons = [
    <IconButton
      key="in"
      raised
      icon={Plus}
      label="Zoom in"
      onClick={() => zoomBy(ZOOM_STEP)}
      className={ICON_BUTTON}
    />,
    <IconButton
      key="out"
      raised
      icon={Minus}
      label="Zoom out"
      onClick={() => zoomBy(1 / ZOOM_STEP)}
      className={ICON_BUTTON}
    />,
    <IconButton
      key="whole"
      raised
      icon={Maximize}
      label="Show the whole plot"
      onClick={fit}
      className={ICON_BUTTON}
    />,
  ];
  const gap = isTight ? 'gap-1' : 'gap-2';
  return (
    <div
      className={cn(
        'pointer-events-none absolute flex items-end justify-between',
        isTight ? 'inset-x-2' : 'inset-x-3',
        isTwoRows && 'flex-wrap-reverse',
        gap,
        isSeen && 'transition-[bottom] duration-250 ease-ui',
      )}
      style={{ bottom: footPx + EDGE_PX * letters }}
    >
      <div className={cn('flex', gap, isRow ? 'items-end' : 'flex-col items-start')}>
        <div className="pointer-events-auto">
          <NorthPoint
            bearingDeg={northBearingDeg + turn}
            isSwinging={isSwinging}
            onPress={() => turnMap()}
          />
        </div>
        {onPressView && (
          <IconButton
            ref={viewButton}
            raised
            icon={Layers}
            label="View options"
            word="View"
            aria-expanded={isViewOpen}
            onClick={onPressView}
            className="pointer-events-auto"
          />
        )}
        {longestPx > 0 && <ScaleBar zoom={zoom} longestPx={longestPx} unit={unit} />}
      </div>
      <div className={cn('ml-auto flex', gap, !isRow && 'flex-col')}>
        {isRow ? buttons.reverse() : buttons}
      </div>
    </div>
  );
}

/** False until the first picture. A sheet that is there from the start moves nothing. */
function useIsSeen(): boolean {
  const [isSeen, setIsSeen] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsSeen(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return isSeen;
}
