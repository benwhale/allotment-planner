import { Drawer } from '@base-ui/react/drawer';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from './Button';
import { cn } from './cn';
import { type SheetSize, sizeAfterPull, sizeAfterTap } from './sheet-size';

export type { SheetSize };

/** The space left above a full sheet, so that the page behind can still be seen … */
const TOP_GAP_PX = 24;
/** … and under what the phone keeps for itself at the top, such as the Dynamic Island. */
const ISLAND_GAP_PX = 8;
const HALF = 0.5;
/** Half height shows at least this much under the head of the sheet, however much is in that. */
const UNDER_HEAD_PX = 176;
/** But it leaves some of the page in sight. */
const MOST_AT_HALF = 0.75;
/** Longer than the sheet needs to find its place after a turn of the phone. */
const TURN_MS = 400;

/** Together these are `beside:` in index.css, where there is room for a sheet beside the page. */
export const WIDE = '(min-width: 64rem)';
export const ON_ITS_SIDE = '(min-width: 41rem) and (max-height: 30rem)';

const pxOf = (length: string) => Number.parseFloat(length) || 0; // it can be `auto`, or missing

function useScreen(query: string): boolean {
  const follow = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(follow, () => window.matchMedia(query).matches);
}

const onResize = (onChange: () => void) => {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
};
const useViewportHeight = () => useSyncExternalStore(onResize, () => window.innerHeight);

/** How far from the top of the screen a full sheet begins. The short one has it in its styles. */
const useTopGap = () =>
  useSyncExternalStore(onResize, () => {
    const safe = getComputedStyle(document.documentElement).getPropertyValue('--safe-top');
    return Math.max(TOP_GAP_PX, pxOf(safe) + ISLAND_GAP_PX);
  });

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Under the title, and in view at every height: the one-line answers. */
  peek?: ReactNode;
  /** Says what the content is about. When it changes, the content scrolls back to its top. */
  about?: string;
  /**
   * What is open in place of that content for a while, such as a form. It starts at its top, and
   * afterwards the content is where it was.
   */
  instead?: string | undefined;
  size: SheetSize;
  onSizeChange: (size: SheetSize) => void;
  /** How many pixels at the bottom of the screen are covered. 0 when it is beside, or closed. */
  onHeightChange?: (px: number) => void;
  /** The height of something at the bottom of a phone that it rests on, such as a mode's buttons. */
  floorPx?: number;
  children: ReactNode;
}

/**
 * A sheet with three heights that leaves the page behind it usable. Its header can be dragged,
 * flicked or tapped, and has a button that does the same. On a wide screen it is a panel down the
 * right-hand side, and so it is on a phone on its side.
 */
export function BottomSheet(props: BottomSheetProps) {
  const isWide = useScreen(WIDE);
  return isWide ? <SidePanel {...props} /> : <PhoneSheet {...props} />;
}

export type ShortSheetProps = Pick<
  BottomSheetProps,
  'open' | 'onClose' | 'title' | 'onHeightChange' | 'floorPx' | 'children'
>;

/**
 * A sheet as high as what is in it, for a few choices about the page behind, which stays usable and
 * shows at once what they do. It is pulled down to close. Where any other sheet is a panel beside
 * the page, it is the same panel.
 */
export function ShortSheet(props: ShortSheetProps) {
  const isWide = useScreen(WIDE);
  return isWide ? <SidePanel {...props} /> : <ShortPhoneSheet {...props} />;
}

/** Fields that bring up the keyboard, which covers the lower half of the screen. */
const TYPED_INTO =
  'textarea, input:not([type=button], [type=checkbox], [type=color], [type=date], [type=file], [type=radio], [type=range], [type=submit], [type=time])';

/**
 * Remembers what had the focus when the sheet opened. The function it returns gives the focus back
 * if closing has lost it.
 */
function useOpener(open: boolean): () => void {
  const opener = useRef<HTMLElement | SVGElement | null>(null);
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement as HTMLElement | SVGElement | null;
  }, [open]);
  return useCallback(() => {
    const isLost = !document.activeElement || document.activeElement === document.body;
    if (isLost && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
  }, []);
}

/**
 * Back to the top when the content changes to something else, or when something opens in place of
 * it. When that closes, the content is where it was. Returns what to do when the element scrolls.
 */
function usePlaceInSheet(
  element: RefObject<HTMLElement | null>,
  { open, about, instead }: Pick<BottomSheetProps, 'open' | 'about' | 'instead'>,
): () => void {
  const place = useRef(0);
  // A sheet that opens again is new, and starts at its top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the content changes
  useLayoutEffect(() => {
    place.current = 0;
  }, [open, about]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the content changes
  useLayoutEffect(() => {
    if (element.current) element.current.scrollTop = instead === undefined ? place.current : 0;
  }, [about, instead, element]);
  return () => {
    // What opens in its place can be shorter, which scrolls it too, and does not count.
    if (instead === undefined && element.current) place.current = element.current.scrollTop;
  };
}

function SidePanel(props: Omit<BottomSheetProps, 'size' | 'onSizeChange'>) {
  const { open, onClose, title, peek, about, instead, onHeightChange, children } = props;
  const panel = useRef<HTMLElement>(null);
  const giveFocusBack = useOpener(open);
  const keepPlace = usePlaceInSheet(panel, { open, about, instead });
  useEffect(() => onHeightChange?.(0), [onHeightChange]);
  // The panel takes the focus and gives it back, as the sheet on a phone does.
  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    return giveFocusBack;
  }, [open, giveFocusBack]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const latest = [...document.querySelectorAll('[data-side-panel]')].at(-1);
      if (e.key !== 'Escape' || e.defaultPrevented || panel.current !== latest) return;
      e.preventDefault(); // one key closes one panel
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  // At the end of the page, so that of two panels the one opened last is on top.
  return createPortal(
    <aside
      ref={panel}
      data-side-panel
      tabIndex={-1}
      aria-label={title}
      onScroll={keepPlace}
      className="fixed inset-y-0 right-0 z-30 flex w-(--panel-width) scroll-pt-(--sheet-title) flex-col overflow-y-auto border-l-(length:--stroke) border-rule bg-surface pb-8 outline-none"
    >
      <Heading
        title={<h2 className="text-heading">{title}</h2>}
        row={cn(besideRow, 'px-5 pt-4')}
        peek={peek}
        onClose={onClose}
        className="px-5"
      />
      <div className="mt-4 px-5">{children}</div>
    </aside>,
    document.body,
  );
}

// ── On a phone ───────────────────────────────────────────────────────────────

/*
 * Over the lower part of the screen, or beside the page when the phone is on its side. It is the same
 * element in both places, so that what is in it outlasts a turn of the phone: a form keeps what was
 * typed.
 */
const phoneFrame = (isBeside: boolean) =>
  cn(
    'pointer-events-none fixed inset-0 z-30 flex',
    isBeside ? 'justify-end' : 'items-end justify-center',
  );

const phonePaper = (isBeside: boolean, isTurning: boolean) =>
  cn(
    'pointer-events-auto bg-surface text-ink outline-none',
    isBeside
      ? // All but the row with its title scrolls, as on a wide screen. A finger that was on it during
        // the turn must not hold it where it was pulled to, and a flick to the side is no way back.
        'w-(--panel-width) touch-pan-y touch-pinch-zoom scroll-pt-(--sheet-title) overflow-y-auto overscroll-contain border-l-(length:--stroke) border-rule pr-(--safe-right) pb-[calc(env(safe-area-inset-bottom)+2rem)] transform-none!'
      : 'flex w-full max-w-2xl touch-none flex-col rounded-t-sheet shadow-sheet ease-ui [transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none',
    !isBeside && !isTurning && 'transition-transform duration-250',
  );

/** Beside the page nothing is pulled. A flick to the side would close it with a form half filled. */
const besideMarks = { 'data-side-panel': '', 'data-base-ui-swipe-ignore': '' };

/** Beside the page the title stays at the top while the rest scrolls, with the cross in reach. */
const besideRow = 'sticky top-0 z-10 bg-surface';
/** Level with the title of the page. */
const besidePhoneRow = cn(besideRow, 'px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)]');

/**
 * Has the panel say how high that row is, which depends on the title: --sheet-title. What is scrolled
 * to ends under it, and so does whatever stays in sight below it.
 */
function tellPanel(row: HTMLElement | null) {
  const panel = row?.closest<HTMLElement>('[data-side-panel]');
  if (!row || !panel) return;
  const tell = () => panel.style.setProperty('--sheet-title', `${row.offsetHeight}px`);
  tell(); // at once, for what is scrolled to before the first picture
  const observer = new ResizeObserver(tell);
  observer.observe(row);
  return () => {
    observer.disconnect();
    panel.style.removeProperty('--sheet-title');
  };
}

/** The short ink bar that a sheet is pulled by. */
const Handle = () => (
  <span aria-hidden className="absolute inset-x-0 top-2 mx-auto h-1.5 w-11 bg-ink" />
);

/** True for the moment that a turn of the phone takes. The sheet is in its new place at once then. */
function useTurning(isBeside: boolean): boolean {
  const [was, setWas] = useState(isBeside);
  useEffect(() => {
    if (was === isBeside) return;
    const timer = setTimeout(() => setWas(isBeside), TURN_MS);
    return () => clearTimeout(timer);
  }, [was, isBeside]);
  return was !== isBeside;
}

/** The height of what is in an element, without the room after its end. */
const heightInside = (el: HTMLElement) =>
  Math.max(1, el.scrollHeight - pxOf(getComputedStyle(el).paddingBottom));

/**
 * After a turn of the phone another element scrolls: the whole panel, or only the content under the
 * header. This takes it to about the part of the content that was in view before, which is laid out
 * in another width by then. Returns what to do when one of them scrolls.
 */
function usePlaceAfterTurn(
  isBeside: boolean,
  paper: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  { open, about }: Pick<BottomSheetProps, 'open' | 'about'>,
): () => void {
  const read = useRef(0);
  // Nobody has read any of a sheet that has only just opened.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the content changes
  useLayoutEffect(() => {
    read.current = 0;
  }, [open, about]);
  useLayoutEffect(() => {
    if (!paper.current || !content.current || read.current === 0) return;
    const px = read.current * heightInside(content.current);
    if (isBeside) paper.current.scrollTop = px + distance(paper.current, content.current);
    else content.current.scrollTop = px;
  }, [isBeside, paper, content]);
  return () => {
    if (!paper.current || !content.current) return;
    const px = isBeside
      ? paper.current.scrollTop - distance(paper.current, content.current)
      : content.current.scrollTop;
    read.current = Math.max(0, px) / heightInside(content.current);
  };
}

/** How far to scroll an element for something in it to be at the top, under the title if that stays. */
const distance = (scroller: HTMLElement, inside: HTMLElement) =>
  inside.getBoundingClientRect().top -
  scroller.getBoundingClientRect().top +
  scroller.scrollTop -
  pxOf(getComputedStyle(scroller).scrollPaddingTop);

/**
 * A turn can take the focus out of sight, or away with the button that had it. What is being typed
 * in stays in view, and the sheet takes the focus that has been lost.
 */
function useFocusAfterTurn(
  isBeside: boolean,
  open: boolean,
  paper: RefObject<HTMLElement | null>,
): void {
  const wasBeside = useRef(isBeside);
  useLayoutEffect(() => {
    if (wasBeside.current === isBeside) return;
    wasBeside.current = isBeside;
    const focused = document.activeElement;
    if (!open || !paper.current) return;
    if (focused === null || focused === document.body) {
      paper.current.focus({ preventScroll: true });
    } else if (focused !== paper.current && paper.current.contains(focused)) {
      focused.scrollIntoView({ block: 'nearest' });
    }
  }, [isBeside, open, paper]);
}

function ShortPhoneSheet({
  open,
  onClose,
  title,
  onHeightChange,
  floorPx = 0,
  children,
}: ShortSheetProps) {
  const isBeside = useScreen(ON_ITS_SIDE);
  const isTurning = useTurning(isBeside);
  const giveFocusBack = useOpener(open);
  const [paper, setPaper] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open || !paper || isBeside) return;
    const observer = new ResizeObserver(() => onHeightChange?.(paper.offsetHeight + floorPx));
    observer.observe(paper);
    return () => {
      observer.disconnect();
      onHeightChange?.(0);
    };
  }, [open, paper, isBeside, floorPx, onHeightChange]);
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      onOpenChangeComplete={(isOpen) => !isOpen && requestAnimationFrame(giveFocusBack)}
      modal={false}
      disablePointerDismissal
    >
      <Drawer.Portal>
        <Drawer.Viewport
          style={{ bottom: isBeside ? undefined : floorPx }}
          className={phoneFrame(isBeside)}
        >
          <Drawer.Popup
            ref={setPaper}
            {...(isBeside && besideMarks)}
            style={{
              maxHeight: isBeside
                ? undefined
                : `calc(100% - max(${TOP_GAP_PX}px, var(--safe-top) + ${ISLAND_GAP_PX}px))`,
            }}
            className={phonePaper(isBeside, isTurning)}
          >
            <div className={isBeside ? 'contents' : 'shrink-0 px-4 pt-5 pb-1'}>
              {!isBeside && <Handle />}
              <Heading
                title={<Drawer.Title className="text-heading">{title}</Drawer.Title>}
                row={isBeside ? besidePhoneRow : undefined}
                onClose={onClose}
              />
            </div>
            <Drawer.Content
              className={cn(
                'px-4',
                isBeside ? 'pt-3' : 'min-h-0 touch-auto overflow-y-auto overscroll-contain',
                !isBeside && (floorPx > 0 ? 'pb-4' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'),
              )}
            >
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function PhoneSheet({
  open,
  onClose,
  title,
  peek,
  about,
  instead,
  size,
  onSizeChange,
  onHeightChange,
  floorPx = 0,
  children,
}: BottomSheetProps) {
  const isBeside = useScreen(ON_ITS_SIDE);
  const isTurning = useTurning(isBeside);
  const viewport = useViewportHeight() - floorPx;
  const topGap = useTopGap();
  const giveFocusBack = useOpener(open);
  const paper = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const keepPlace = usePlaceInSheet(isBeside ? paper : content, { open, about, instead });
  const keepPart = usePlaceAfterTurn(isBeside, paper, content, { open, about });
  useFocusAfterTurn(isBeside, open, paper);
  /** Beside the page all of it shows at any height. What is used there is in view upright too. */
  const keepInView = () => {
    if (isBeside && !isTurning && size === 'peek') onSizeChange('half');
  };
  const onScroll = () => {
    keepPlace();
    keepPart();
    // It goes to its top by itself too, when it shows something else.
    if (open && paper.current && paper.current.scrollTop > 0) keepInView();
  };
  const [peekPx, setPeekPx] = useState(120);
  const headerObserver = useRef<ResizeObserver | null>(null);

  // The lowest height shows exactly the header, whatever features put in it.
  const measureHeader = useCallback((header: HTMLElement | null) => {
    headerObserver.current?.disconnect();
    if (!header) return;
    headerObserver.current = new ResizeObserver(() => {
      const { height } = header.getBoundingClientRect();
      if (height > 0) setPeekPx(Math.round(height)); // it has no box of its own beside the page
    });
    headerObserver.current.observe(header);
  }, []);

  const points: Record<SheetSize, number> = {
    peek: Math.min(peekPx, viewport * 0.45),
    half: Math.round(
      Math.max(viewport * HALF, Math.min(peekPx + UNDER_HEAD_PX, viewport * MOST_AT_HALF)),
    ),
    full: viewport - topGap,
  };
  const covered = open && !isBeside ? points[size] + floorPx : 0;
  useLayoutEffect(() => {
    onHeightChange?.(covered);
  }, [covered, onHeightChange]);
  useEffect(() => () => onHeightChange?.(0), [onHeightChange]);

  /** Where and when the last press began, and whether it was on the header but not on a button. */
  const press = useRef({ y: 0, at: 0, isOnHeader: false });

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      // The drawer gives the focus back itself, but not to a shape on the map. It is still on the
      // page at this point, and gone by the next frame.
      onOpenChangeComplete={(isOpen) => !isOpen && requestAnimationFrame(giveFocusBack)}
      modal={false}
      disablePointerDismissal
      snapToSequentialPoints // a flick moves one height, rather than closing a full sheet
      snapPoints={isBeside ? undefined : [points.peek, points.half, points.full]}
      snapPoint={isBeside ? null : points[size]}
      onSnapPointChange={(point, { reason, event }) => {
        const found = (Object.keys(points) as SheetSize[]).find((s) => points[s] === point);
        if (!found) return;
        let next = found;
        if (found === size && reason === 'swipe') {
          // Let go before half way, and not as fast as a flick. Taps come through here too.
          const { y, at } = press.current;
          const end = 'changedTouches' in event ? event.changedTouches[0] : event;
          next = sizeAfterPull(size, (end?.clientY ?? y) - y, event.timeStamp - at);
        }
        if (next !== size) onSizeChange(next);
      }}
    >
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Viewport style={{ bottom: floorPx }} className={phoneFrame(isBeside)}>
            <Drawer.Popup
              ref={paper}
              {...(isBeside && besideMarks)}
              // No padding here: the drawer measures this element, and only hears of changes to the
              // room inside its padding.
              style={
                isBeside
                  ? undefined
                  : ({
                      height: points.full,
                      '--sheet-hidden': `${points.full - points[size]}px`,
                    } as CSSProperties)
              }
              onPointerDownCapture={(e) => {
                const pressed = e.target as Element;
                const isOnHeader =
                  pressed.closest('[data-header]') && !pressed.closest('a, button, input, select');
                press.current = { y: e.clientY, at: e.timeStamp, isOnHeader: Boolean(isOnHeader) };
              }}
              onClick={(e) => {
                // Listens here because the drawer captures the mouse, which sends the click to the
                // popup. A drag ends in a click too, but far from where it began.
                const { y, isOnHeader } = press.current;
                press.current.isOnHeader = false;
                if (!isBeside && e.detail > 0 && isOnHeader && Math.abs(e.clientY - y) <= 8) {
                  onSizeChange(sizeAfterTap[size]);
                }
              }}
              onScroll={onScroll}
              className={phonePaper(isBeside, isTurning)}
            >
              <div
                ref={measureHeader}
                data-header
                className={
                  isBeside
                    ? 'contents'
                    : cn(
                        'shrink-0 px-4 pt-5',
                        // What it rests on is clear of the edge of the screen already.
                        floorPx > 0 ? 'pb-3' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
                      )
                }
              >
                {!isBeside && <Handle />}
                <Heading
                  title={<Drawer.Title className="text-heading">{title}</Drawer.Title>}
                  row={isBeside ? besidePhoneRow : undefined}
                  peek={peek}
                  onClose={onClose}
                  className={isBeside ? 'px-4' : undefined}
                >
                  {!isBeside && (
                    <IconButton
                      icon={size === 'full' ? ChevronDown : ChevronUp}
                      label={size === 'full' ? 'Make smaller' : 'Show more'}
                      onClick={() => onSizeChange(sizeAfterTap[size])}
                    />
                  )}
                </Heading>
              </div>
              {/* Reaches below the screen, and has that much room after its end to scroll clear. */}
              <Drawer.Content
                ref={content}
                inert={size === 'peek' && !isBeside}
                onScroll={onScroll}
                onClick={keepInView}
                onFocus={(e) => {
                  if (!e.target.matches(TYPED_INTO)) keepInView();
                  else if (size !== 'full') onSizeChange('full');
                }}
                className={cn(
                  'px-4',
                  isBeside
                    ? 'pt-3'
                    : 'min-h-0 flex-1 touch-auto scroll-pb-(--sheet-hidden) overflow-y-auto overscroll-contain pb-[calc(var(--sheet-hidden)+env(safe-area-inset-bottom)+1.5rem)]',
                )}
              >
                {children}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  );
}

function Heading({
  title,
  row,
  peek,
  onClose,
  className,
  children,
}: {
  title: ReactNode;
  /** Classes for the row with the title and the cross, where that stays while the rest scrolls. */
  row?: string | undefined;
  peek?: ReactNode;
  onClose: () => void;
  /** Classes for what is under that row. */
  className?: string | undefined;
  /** Buttons before the cross. */
  children?: ReactNode;
}) {
  return (
    <>
      <div ref={row ? tellPanel : undefined} className={cn('flex items-start', row)}>
        <div className="min-w-0 flex-1 py-2">{title}</div>
        {children}
        <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
      </div>
      {/* Tucked up beside the buttons, but free to use the whole width. Never under a row that stays. */}
      {peek && <div className={cn(!row && '-mt-2', className)}>{peek}</div>}
    </>
  );
}
