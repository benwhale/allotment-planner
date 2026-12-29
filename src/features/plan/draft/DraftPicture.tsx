import { useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useIsComputer } from '@/app/shell';
import { bounds, contains, localBedShape, overlapFraction, regionToWorld } from '@/domain/geometry';
import { capital, formatRange } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import type { Bed, ISODate, Shape } from '@/domain/types';
import { CropMark, fitsIn, marksIn, PlotPicture, type SeenAs, useMapStore } from '@/map';
import type { LabelNode, Scene, SceneNode } from '@/map/types';
import { MonthStrip } from '@/ui/MonthStrip';
import type { Drafted } from './data';
import { aroundBeds, type Seen, seenOn } from './picture';

const dayWords = (day: ISODate) => formatRange({ from: day, to: day });

/** Not so high that nothing of the draft in words is in sight below it. */
const MOST_HIGH_PX = 340;
/** On a computer the words are beside it, and only the buttons are below. */
const MOST_HIGH_BESIDE_PX = 520;

/**
 * The beds as they would look on a day, with a tile for each crop. What is only
 * drafted is dashed. All that it shows is said below it as well.
 */
export function DraftPicture({
  drafted: { draft, input, layout },
  date: asked,
  onDate,
  onPickBed,
}: {
  drafted: Pick<Drafted, 'draft' | 'input' | 'layout'>;
  date: ISODate;
  onDate: (date: ISODate) => void;
  onPickBed: (bedId: string) => void;
}) {
  // The flag goes with a finger, and the picture follows when it can.
  const date = useDeferredValue(asked);
  const turn = useMapStore((s) => s.turn);
  const [frame, widthPx] = useWidth();
  const seen = useMemo(() => seenOn(draft, input, date), [draft, input, date]);
  const plants = useMemo(() => seen.flatMap(({ looks }) => looks), [seen]);
  const addNodes = useCallback(
    (scene: Scene, view: Required<SeenAs>) => marksFor(scene, seen, view),
    [seen],
  );
  const within = useMemo(() => aroundBeds(draft, layout.plot), [draft, layout]);
  const mostHigh = useIsComputer() ? MOST_HIGH_BESIDE_PX : MOST_HIGH_PX;
  const isSideways = turn === 90 || turn === 270;
  const high = isSideways ? within.w / within.h : within.h / within.w;
  const drawnPx = Math.min(widthPx, mostHigh / high);
  // The words come first. The picture keeps its room and follows, because it is slow to draw.
  const isDrawn = useDeferredValue(widthPx > 0, false);
  return (
    <div className="flex flex-col gap-3">
      <div
        ref={frame}
        className="-mx-4 box-content flex justify-center border-y-(length:--stroke) border-rule computer:mx-0"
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
      <MonthStrip
        label="Day shown on the plot"
        date={asked}
        today={input.today}
        flagOn={dayWords}
        spoken={`${dayWords(asked)} ${input.season}`}
        onChange={onDate}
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
    const names = namesIn(bed, label.text, crops, view);
    if (names) return [hidden(label), ...names];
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

/**
 * The names of the crops, each on the ground that it has, and under each other for those that share
 * it. One of them has the name of the bed in front, where that fits. (Its number alone would be
 * taken for that of the plants.) Null when there is no room for all of them, or when there is a
 * caution about one, and then a tile stands for each.
 */
function namesIn(
  bed: Pick<Bed, 'id' | 'shape'>,
  bedName: string,
  crops: readonly Seen[],
  view: Required<SeenAs>,
): SceneNode[] | null {
  if (crops.some(({ flag }) => flag)) return null;
  const grounds = crops.map(({ region }) =>
    region ? regionToWorld(bed.shape, region) : bed.shape,
  );
  const isShared = grounds.some((one, i) =>
    grounds.slice(i + 1).some((other) => overlapFraction(one, other) > 0.05),
  );
  const places = isShared ? stripsOf(bed.shape, crops.length) : grounds;
  let isBedNamed = false;
  const nodes = crops.flatMap(({ id, crop, isDrafted }, i): SceneNode[] => {
    const within = places[i];
    const name = capital(cropNoun(crop));
    if (!within || !fitsIn(within, name, view)) return [];
    const both = `${bedName}: ${name}`;
    const text = !isBedNamed && fitsIn(within, both, view) ? both : name;
    isBedNamed ||= text === both;
    const key = `draft:${id}`;
    return [{ key, band: 'labels', type: 'label', text, within, isDashed: isDrafted }];
  });
  return nodes.length === crops.length ? nodes : null;
}

/** A bed cut into so many strips along its longer side. */
function stripsOf(shape: Shape, count: number): Shape[] {
  const { x, y, w, h } = bounds(localBedShape(shape));
  const [across, down] = w >= h ? [w, h / count] : [w / count, h];
  return Array.from({ length: count }, (_, i) =>
    regionToWorld(shape, {
      type: 'rect',
      x: w >= h ? x : x + i * across,
      y: w >= h ? y + i * down : y,
      w: across,
      h: down,
    }),
  );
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
