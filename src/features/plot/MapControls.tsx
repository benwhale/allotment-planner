import { Layers, Maximize, Minus, Plus } from 'lucide-react';
import { type RefObject, useEffect, useLayoutEffect, useState } from 'react';
import { homeFrame, NorthPoint, ScaleBar, useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { cn } from '@/ui/cn';
import type { LengthUnit } from '@/ui/format';
import { turnMap } from './use-turn';

const ZOOM_STEP = 1.5;

const BUTTON_PX = 48;
const GAP_PX = 8;
const EDGE_PX = 12;
/** The longest and the shortest that the scale bar may be, and what its plate adds to it. */
const SCALE_PX = 84;
const MIN_SCALE_PX = 36;
const PLATE_PX = 18;
/** Three buttons, the gaps between them and a margin at both ends. */
const COLUMN_PX = 3 * BUTTON_PX + 2 * GAP_PX + 2 * EDGE_PX;

/** How long the scale bar can be in a row on a map this wide, beside the buttons; 0 is too short. */
export function scaleRoom(mapPx: number, buttons: number): number {
  const taken = 2 * EDGE_PX + buttons * (BUTTON_PX + GAP_PX) + PLATE_PX;
  const room = Math.min(SCALE_PX, mapPx - taken);
  return room < MIN_SCALE_PX ? 0 : room;
}

/**
 * Everything a pinch does, for one thumb, with the north point and the scale bar of a printed plan,
 * and the button for how the plot is looked at. They stand in a row under the plot on a phone, and
 * on both sides of it where the map is wider than it is tall, so that nothing on the plot is ever
 * hidden behind them. They ride above the sheet, which covers `coveredPx` of the map.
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
  const isTall = useMapStore((s) => {
    // Without the panel, so that the controls stay where they are when it opens.
    const { width, height } = homeFrame(s).viewport;
    // Asked before the map has been measured, so that the plot is in its place from the start.
    return width > 0 ? height > width : window.innerHeight > window.innerWidth;
  });
  const isLow = useMapStore((s) => s.viewport.height - coveredPx < COLUMN_PX);
  const isRow = isTall || isLow;
  const isSeen = useIsSeen();
  const buttonCount = onPressView ? 5 : 4;
  const longestPx = useMapStore((s) =>
    isRow ? scaleRoom(s.viewport.width, buttonCount) : SCALE_PX,
  );

  useLayoutEffect(() => {
    // The plot keeps a margin of its own, which is the gap between it and the controls.
    const button = EDGE_PX + BUTTON_PX - 4;
    const below = isTall ? button : 0;
    const beside = isTall ? 0 : button;
    const plate = SCALE_PX + PLATE_PX - BUTTON_PX;
    setInsets('controls', { bottom: below, left: beside && beside + plate, right: beside });
    setInsets('sheet', { bottom: coveredPx && coveredPx + below });
  }, [setInsets, isTall, coveredPx]);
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
      className="pointer-events-auto"
    />,
    <IconButton
      key="out"
      raised
      icon={Minus}
      label="Zoom out"
      onClick={() => zoomBy(1 / ZOOM_STEP)}
      className="pointer-events-auto"
    />,
    <IconButton
      key="whole"
      raised
      icon={Maximize}
      label="Show the whole plot"
      onClick={fit}
      className="pointer-events-auto"
    />,
  ];
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-x-3 flex items-end justify-between gap-2',
        isSeen && 'transition-[bottom] duration-250 ease-ui',
      )}
      style={{ bottom: coveredPx + EDGE_PX }}
    >
      <div className={cn('flex gap-2', isRow ? 'items-end' : 'flex-col items-start')}>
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
      <div className={cn('flex gap-2', !isRow && 'flex-col')}>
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
