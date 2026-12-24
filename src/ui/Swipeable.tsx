import type { LucideIcon } from 'lucide-react';
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { cn } from './cn';

export interface SwipeAction {
  /** Stands on the block that the row uncovers: "Done", "Later". */
  label: string;
  icon: LucideIcon;
  run: () => void;
}

export interface Swipe {
  /** Pulling the row to the right, for what is done. Its block turns green. */
  right?: SwipeAction | undefined;
  /** Pulling it to the left, for anything else. Its block turns to ink. */
  left?: SwipeAction | undefined;
}

/** As far as the row goes: past the block and a gap. That far, letting go counts. */
const PULL_PX = 112;
/** Less than this is a tap with an unsteady thumb. */
const SLOP_PX = 10;
/** A swipe that starts at the edge of the screen is the phone's own way back. */
const EDGE_PX = 24;
/** How long the row stays aside when it is not gone at once, because its action has to ask first. */
const HOLD_MS = 600;
const SLIDE_MS = 200;

/** Where the finger went down, and how far the row has been pulled since. */
interface Touch {
  x: number;
  y: number;
  /** Null until it is clear that the finger moves sideways, and is not scrolling the page. */
  px: number | null;
}

/**
 * A row to pull aside with a thumb. It is a shortcut only: each action needs a button as well. Used
 * through `ListRow`.
 */
export function Swipeable({ right, left, children }: Swipe & { children: ReactNode }) {
  const touch = useRef<Touch | null>(null);
  const wasPulled = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pull, setPull] = useState<{ side: keyof Swipe; px: number; isHeld: boolean } | null>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const later = (ms: number, run: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(run, ms);
  };
  const slideBack = () => {
    setPull((was) => was && { ...was, px: 0, isHeld: false });
    later(SLIDE_MS, () => setPull(null));
  };

  const onPointerDown = (e: PointerEvent) => {
    wasPulled.current = false;
    const isAtEdge = Math.min(e.clientX, window.innerWidth - e.clientX) < EDGE_PX;
    const isFinger = e.pointerType !== 'mouse' && e.isPrimary;
    touch.current = isFinger && !isAtEdge ? { x: e.clientX, y: e.clientY, px: null } : null;
  };

  const onPointerMove = (e: PointerEvent) => {
    const from = touch.current;
    if (!from) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    if (from.px === null) {
      if (Math.hypot(dx, dy) < SLOP_PX) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        touch.current = null;
        return;
      }
      wasPulled.current = true;
      clearTimeout(timer.current);
    }
    const by = dx - Math.sign(dx) * SLOP_PX;
    from.px = Math.max(left ? -PULL_PX : 0, Math.min(right ? PULL_PX : 0, by));
    setPull({ side: by > 0 ? 'right' : 'left', px: from.px, isHeld: true });
  };

  const onPointerUp = () => {
    const px = touch.current?.px ?? null;
    touch.current = null;
    if (px === null) return;
    if (Math.abs(px) < PULL_PX) return slideBack();
    setPull({ side: px > 0 ? 'right' : 'left', px, isHeld: false });
    later(HOLD_MS, slideBack);
    (px > 0 ? right : left)?.run();
  };

  const onPointerCancel = () => {
    if (touch.current?.px != null) slideBack();
    touch.current = null;
  };

  const action = pull && { right, left }[pull.side];
  const isFull = pull !== null && Math.abs(pull.px) === PULL_PX;
  return (
    <div className={cn('relative min-w-0 flex-1', pull && 'overflow-x-clip')}>
      {pull && action && (
        <div
          aria-hidden
          className={cn(
            'absolute inset-y-0 flex w-25 items-center gap-2 border-(length:--stroke) px-3 text-small font-semibold',
            pull.side === 'right' ? 'left-0' : 'right-0 flex-row-reverse',
            !isFull && 'border-control-line bg-surface text-ink',
            isFull && pull.side === 'right' && 'border-leaf bg-leaf text-on-leaf',
            isFull && pull.side === 'left' && 'border-ink bg-ink text-ground',
          )}
        >
          <action.icon className="size-6 shrink-0" />
          {action.label}
        </div>
      )}
      <div
        className={cn(
          'relative flex min-h-14 touch-pan-y items-center gap-3 bg-ground ease-ui',
          !pull?.isHeld && 'transition-[translate] duration-200',
        )}
        style={pull ? { translate: `${pull.px}px` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        // Letting go of a row that was pulled is not a tap on it.
        onClickCapture={(e) => {
          if (!wasPulled.current) return;
          wasPulled.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {children}
      </div>
    </div>
  );
}
