import {
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { useReportedHeight, useStrip } from '@/app/shell';
import { CropTile } from '@/art';
import type { Vec } from '@/domain/geometry';
import type { SeasonList } from '@/domain/grow-list/season';
import { varietyNameOf } from '@/domain/grow-list/words';
import type { Crop } from '@/domain/types';
import { useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { plural } from '@/ui/format';
import { Tile, TileRow } from '@/ui/Tile';
import type { WayOut } from '../../model/plan';
import { lostWords } from '../../model/words';
import type { Hand, Held } from '../hand';
import { wayOf } from '../pull';
import { type Hands, show, take, useSketch } from '../store';

export interface StripProps {
  /** Filled in here, for whoever has to know where it is. */
  strip: RefObject<HTMLElement | null>;
  waiting: Pick<SeasonList, 'wishes' | 'homeless'>;
  hand: Hand | null;
  hands: Hands;
  season: number;
  /** Something is planned for the season, in a bed. */
  hasPlans: boolean;
}

interface Waiting {
  held: Held;
  crop: Crop;
  detail: string | undefined;
}

/** The crops that have no bed yet: plans that have lost theirs, and then what is on the list. */
export const useWaiting = ({ homeless, wishes }: StripProps['waiting']): Waiting[] =>
  useMemo(
    () => [
      ...homeless.map(({ row, crop, variety }) => ({
        held: { kind: 'plan', id: row.id } as const,
        crop,
        detail: varietyNameOf(row, variety),
      })),
      ...wishes.map(({ item, crop, variety }) => ({
        held: { kind: 'item', id: item.id } as const,
        crop,
        detail: varietyNameOf(item, variety),
      })),
    ],
    [homeless, wishes],
  );

/**
 * At the foot of the plot: the crops that have no bed yet. One is taken in hand with a tap, or
 * pulled up onto the plot. A plan that is carried back here leaves its bed.
 */
export function CropStrip({ strip, waiting, hand, hands, season, hasPlans }: StripProps) {
  useRoomBelow(strip);
  const crops = useWaiting(waiting);
  return (
    <section
      ref={strip}
      aria-label="Crops without a bed"
      className="pointer-events-auto absolute inset-x-0 bottom-0 border-t-(length:--stroke) border-rule bg-surface pt-2 pb-1"
    >
      {hand && !crops.some(({ held }) => held.id === hand.held.id) ? (
        <InHand hand={hand} />
      ) : crops.length > 0 ? (
        <>
          <Heading>No bed yet: {plural(crops.length, 'crop')}</Heading>
          <TileRow label="No bed yet">
            {crops.map((waiting) => (
              <WaitingTile
                key={`${waiting.held.kind} ${waiting.held.id}`}
                {...waiting}
                isInHand={hand?.held.id === waiting.held.id}
                hands={hands}
              />
            ))}
          </TileRow>
        </>
      ) : (
        <>
          <Heading>No bed yet: nothing</Heading>
          <div className={cn(ROW, 'px-4')}>
            <p className="flex-1">
              {hasPlans
                ? `Everything on your list for ${season} has a bed.`
                : `Your list for ${season} is empty. Add what you want to grow.`}
            </p>
            <Button variant="secondary" onClick={() => show({ what: 'crops' })}>
              Add crops
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <p className="truncate px-4 computer:px-0 text-small font-semibold">{children}</p>
);

/** As high as the row of tiles, so that the plot keeps its place whatever the strip shows. */
const ROW = 'my-1 flex h-25.5 items-center gap-3 computer:h-auto computer:min-h-25.5 computer:py-2';

/**
 * What is in hand and not among the crops, in place of them. That is a plan, which can be dropped
 * here to have it out of its bed, or a crop that the page of the crop has sent.
 */
export function InHand({ hand: { name, subject, way } }: { hand: Hand }) {
  const isOver = useSketch((s) => s.carried?.isOverStrip ?? false);
  const { bed, plantings = [] } = subject.plan ?? {};
  return (
    <>
      <Heading>
        In hand: {name}
        {bed && `, from ${bed.name}`}
      </Heading>
      <div
        className={cn(
          ROW,
          'mx-4 computer:mx-0 rounded-control border-(length:--stroke) border-dashed border-control-line px-3',
          isOver && 'bg-ink text-ground',
        )}
      >
        <span className="shrink-0">
          <CropTile crop={subject.crop} />
        </span>
        <p>
          {way
            ? `Tap a bed, or drag it here to ${outWords(way)}. ${lostWords(plantings) ?? ''}`
            : 'Tap the bed that it should go in.'}
        </p>
      </div>
    </>
  );
}

const outWords = ({ isOpen, hasBegun }: WayOut) =>
  isOpen ? 'take it out of its bed' : hasBegun ? 'drop the sowings to come' : 'drop it';

export function WaitingTile({
  held,
  crop,
  detail,
  isInHand,
  hands,
  isBeside = false,
}: Waiting & {
  isInHand: boolean;
  hands: Hands;
  /** Down the side of the plot, and not at its foot. */
  isBeside?: boolean;
}) {
  const grip = useRef<{ pointerId: number; from: Vec; isOut: boolean } | null>(null);
  /** The click that ends a pull is not a tap. */
  const wasPulled = useRef(false);

  const onMap = (e: PointerEvent): Vec => {
    const box = document.querySelector('.map-overlay')?.getBoundingClientRect();
    return { x: e.clientX - (box?.left ?? 0), y: e.clientY - (box?.top ?? 0) };
  };
  const end = (e: PointerEvent, isDropped: boolean) => {
    const { current } = grip;
    if (current?.pointerId !== e.pointerId) return;
    grip.current = null;
    if (!current.isOut) return;
    if (isDropped) hands.drop();
    else hands.letGo();
  };
  return (
    <Tile
      picture={<CropTile crop={crop} />}
      name={crop.name}
      detail={detail}
      selected={isInHand}
      onPointerDown={(e) => {
        wasPulled.current = false;
        if (!e.isPrimary || e.button !== 0) return;
        grip.current = { pointerId: e.pointerId, from: onMap(e), isOut: false };
        // Its first move can end outside the tile already. A finger is held by the tile it is on.
        if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const { current } = grip;
        if (current?.pointerId !== e.pointerId) return;
        // The button came up where nobody could tell, such as outside the window.
        if (e.buttons === 0) return end(e, false);
        const finger = onMap(e);
        const type = e.pointerType as 'touch' | 'mouse' | 'pen';
        if (!current.isOut) {
          const { from } = current;
          const way = wayOf({ x: finger.x - from.x, y: finger.y - from.y }, type, isBeside);
          if (way === 'along') grip.current = null;
          if (way !== 'out') return;
          current.isOut = true;
          wasPulled.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        hands.carry(held, current.from, finger, type);
      }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      onClick={() => {
        if (wasPulled.current) wasPulled.current = false;
        else if (isInHand) hands.letGo();
        else take(held);
      }}
    />
  );
}

/** Keeps the plot, the controls of the map and the notices clear of the strip. */
function useRoomBelow(strip: RefObject<HTMLElement | null>): void {
  // The controls leave room for the strip of the year, and this one stands in its place.
  const year = useStrip().px;
  const controls = useMapStore((s) => s.insetsByOwner.controls?.bottom ?? 0) - year;
  // Beside a panel they can be somewhere else, and the plot keeps its size all the same.
  const atHome = useMapStore((s) => s.homeInsetsByOwner.controls?.bottom ?? 0) - year;
  const report = useReportedHeight('sketch');
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const { setInsets } = useMapStore.getState();
    const makeRoom = () => {
      const height = el.offsetHeight;
      setInsets('sketch', { bottom: height + controls }, { bottom: height + atHome });
      report(window.innerHeight - el.getBoundingClientRect().top);
    };
    makeRoom(); // before the first picture, so that the plot comes in at its place
    const observer = new ResizeObserver(makeRoom);
    observer.observe(el);
    return () => {
      observer.disconnect();
      setInsets('sketch', null);
      report(0);
    };
  }, [strip, controls, atHome, report]);
}
