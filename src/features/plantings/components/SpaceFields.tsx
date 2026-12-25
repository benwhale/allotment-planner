/** The space for a crop in figures. While they are on screen it can be pulled into shape on the map. */
import { useEffect, useEffectEvent } from 'react';
import { bounds, localBedShape } from '@/domain/geometry';
import type { Bed, Rect } from '@/domain/types';
import { useMapStore } from '@/map';
import { Stepper } from '@/ui/Fields';
import { type Figure, limitsOf, STEP_CM, withFigure } from '../model/space';
import { useMarking } from '../space/store';
import { SPACE } from '../space/tool';

export function SpaceFields({
  space,
  bed,
  onChange,
}: {
  space: Rect;
  bed: Pick<Bed, 'shape'>;
  onChange: (space: Rect) => void;
}) {
  const isOnMap = useMapStore((s) => s.toolId === SPACE);
  // The sketch has the map to itself, and there are the figures.
  useEffect(() => {
    const { toolId, setTool } = useMapStore.getState();
    if (toolId !== null) return;
    setTool(SPACE);
    return () => {
      if (useMapStore.getState().toolId === SPACE) setTool(null);
    };
  }, []);
  const change = useEffectEvent(onChange);
  useEffect(() => {
    useMarking.setState({ marking: { space, bed, onChange: (next) => change(next) } });
  }, [space, bed]);
  useEffect(() => () => useMarking.setState({ marking: null }), []);

  const { w, h } = bounds(localBedShape(bed.shape));
  // A bed is spoken of by its length and width, whichever way it was drawn.
  const [long, short] = w >= h ? (['x', 'y'] as const) : (['y', 'x'] as const);
  const sizeOf = { x: 'w', y: 'h' } as const;
  const limits = limitsOf(space, bed);
  const field = (label: string, figure: Figure) => {
    const [min, max] = limits[figure];
    return (
      <Stepper
        stacked
        label={label}
        unit="cm"
        value={space[figure]}
        min={min}
        max={Math.max(min, max)}
        step={STEP_CM}
        onChange={(cm) => onChange(withFigure(space, figure, cm, bed))}
      />
    );
  };
  return (
    <>
      <p>
        {isOnMap
          ? 'Drag a corner on the map, or the space itself to move it. Or set it here.'
          : 'Set the space here.'}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {field('Along the bed', sizeOf[long])}
        {field('Across the bed', sizeOf[short])}
        {field('From the end', long)}
        {field('From the side', short)}
      </div>
    </>
  );
}
