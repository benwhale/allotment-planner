import { Maximize, Minus, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { homeFrame, NorthPoint, ScaleBar, useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { cn } from '@/ui/cn';
import type { LengthUnit } from '@/ui/format';
import { turnMap } from './use-turn';

const ZOOM_STEP = 1.5;

const BUTTON_PX = 48;
const EDGE_PX = 12;
/** The longest that the scale bar may be, and how much wider than a button that makes its plate. */
const SCALE_PX = 84;
const PLATE_PX = SCALE_PX + 18 - BUTTON_PX;
/** Three buttons, the gaps between them and a margin at both ends. */
const COLUMN_PX = 3 * BUTTON_PX + 2 * 8 + 2 * EDGE_PX;

/**
 * Everything a pinch does, for one thumb, with the north point and the scale bar of a printed plan.
 * They stand in a row under the plot on a phone, and on both sides of it where the map is wider
 * than it is tall, so that nothing on the plot is ever hidden behind them. They ride above the
 * sheet, which covers `coveredPx` of the map.
 */
export function MapControls({
  northBearingDeg,
  unit,
  coveredPx,
}: {
  northBearingDeg: number;
  unit: LengthUnit;
  coveredPx: number;
}) {
  const { zoomBy, fit, setInsets } = useMapStore.getState();
  const zoom = useMapStore((s) => s.camera.zoom);
  const turn = useMapStore((s) => s.turn);
  const isTall = useMapStore((s) => {
    // Without the panel, so that the controls stay where they are when it opens.
    const { width, height } = homeFrame(s).viewport;
    // Asked before the map has been measured, so that the plot is in its place from the start.
    return width > 0 ? height > width : window.innerHeight > window.innerWidth;
  });
  const isLow = useMapStore((s) => s.viewport.height - coveredPx < COLUMN_PX);
  const isRow = isTall || isLow;
  const isSeen = useIsSeen();

  useLayoutEffect(() => {
    // The plot keeps a margin of its own, which is the gap between it and the controls.
    const button = EDGE_PX + BUTTON_PX - 4;
    const below = isTall ? button : 0;
    const beside = isTall ? 0 : button;
    setInsets('controls', { bottom: below, left: beside && beside + PLATE_PX, right: beside });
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
          <NorthPoint bearingDeg={northBearingDeg + turn} onPress={turnMap} />
        </div>
        <ScaleBar zoom={zoom} longestPx={SCALE_PX} unit={unit} />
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
