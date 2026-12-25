import { useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { contains } from '@/domain/geometry';
import { dayOf, SEASON_NAMES, SEASON_PARTS, type SeasonPart } from '@/domain/grow-list/season-days';
import { CropMark, marksIn, PlotPicture, type SeenAs, useMapStore } from '@/map';
import type { LabelNode, Scene, SceneNode } from '@/map/types';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Drafted } from './data';
import { aroundBeds, type Seen, seenOn } from './picture';

/** Not so high that nothing of the draft in words is in sight below it. */
const MOST_HIGH_PX = 340;

/**
 * The beds as they would look in each part of the season, with a tile for each crop. What is only
 * drafted is dashed. All that it shows is said below it as well.
 */
export function DraftPicture({
  drafted: { draft, input, layout },
  onPickBed,
}: {
  drafted: Pick<Drafted, 'draft' | 'input' | 'layout'>;
  onPickBed: (bedId: string) => void;
}) {
  const [part, setPart] = useState<SeasonPart>('summer');
  const turn = useMapStore((s) => s.turn);
  const [frame, widthPx] = useWidth();
  const date = dayOf(part, input.season);
  const seen = useMemo(() => seenOn(draft, input, date), [draft, input, date]);
  const plants = useMemo(() => seen.flatMap(({ looks }) => looks), [seen]);
  const addNodes = useCallback(
    (scene: Scene, view: Required<SeenAs>) => marksFor(scene, seen, view),
    [seen],
  );
  const within = useMemo(() => aroundBeds(draft, layout.plot), [draft, layout]);
  const isSideways = turn === 90 || turn === 270;
  const high = isSideways ? within.w / within.h : within.h / within.w;
  const drawnPx = Math.min(widthPx, MOST_HIGH_PX / high);
  // The words come first. The picture keeps its room and follows, because it is slow to draw.
  const isDrawn = useDeferredValue(widthPx > 0, false);
  return (
    <div className="flex flex-col gap-3">
      <div
        ref={frame}
        className="-mx-4 box-content flex justify-center border-y-(length:--stroke) border-rule"
        style={{ height: drawnPx * high }}
      >
        {isDrawn && (
          <PlotPicture
            layout={layout}
            within={within}
            widthPx={drawnPx}
            date={date}
            turn={turn}
            plants={plants}
            addNodes={addNodes}
            onTap={(at) => {
              const picked = draft.beds.find(({ bed: { shape } }) => contains(shape, at));
              if (picked) onPickBed(picked.bed.id);
            }}
          />
        )}
      </div>
      <SegmentedControl<SeasonPart>
        label="Show the plot in"
        value={part}
        options={SEASON_PARTS.map((value) => ({ value, label: SEASON_NAMES[value] }))}
        onChange={setPart}
      />
    </div>
  );
}

/** A tile for each crop, and as much of the names of the beds as there is room for beside them. */
function marksFor(
  { layout, nodes }: Pick<Scene, 'layout' | 'nodes'>,
  seen: readonly Seen[],
  view: Required<SeenAs>,
): SceneNode[] {
  const labels = new Map(nodes.flatMap((n) => (n.type === 'label' ? [[n.key, n] as const] : [])));
  return layout.beds.flatMap((bed): SceneNode[] => {
    const label = labels.get(`bed:${bed.id}:label`);
    const crops = seen.filter(({ bedId }) => bedId === bed.id);
    if (!label || crops.length === 0) return [];
    const { name, px, tiles } = marksIn(bed, label, crops, { ...view, hasSign: false });
    const { short: _, ...plate } = label;
    return [
      name === null ? hidden(label) : { ...plate, text: name },
      ...tiles.flatMap(({ id, x, y }): SceneNode[] => {
        const crop = crops.find((one) => one.id === id);
        if (!crop) return [];
        return [
          {
            key: `draft:${id}`,
            band: 'badges',
            type: 'mark',
            at: { x, y },
            content: (
              <CropMark crop={crop.crop} px={px} isPlanned={crop.isDrafted} flag={crop.flag} />
            ),
          },
        ];
      }),
    ];
  });
}

const hidden = ({ key }: LabelNode): SceneNode => ({
  key,
  band: 'labels',
  type: 'custom',
  content: null,
});

/** How wide something is, in pixels: 0 until it is on the screen. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
