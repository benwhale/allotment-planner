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

/** The space left above a full sheet, so that the page behind can still be seen. */
const TOP_GAP_PX = 24;
const HALF = 0.5;

function useWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia('(min-width: 64rem)');
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia('(min-width: 64rem)').matches,
  );
}

function useViewportHeight(): number {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('resize', onChange);
      return () => window.removeEventListener('resize', onChange);
    },
    () => window.innerHeight,
  );
}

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
  /** How many pixels at the bottom of the screen are covered. 0 on wide screens and when closed. */
  onHeightChange?: (px: number) => void;
  /** The height of something at the bottom of a phone that it rests on, such as a mode's buttons. */
  floorPx?: number;
  children: ReactNode;
}

/**
 * A sheet with three heights that leaves the page behind it usable. Its header can be dragged,
 * flicked or tapped, and has a button that does the same. On a wide screen it is a panel down the
 * right-hand side.
 */
export function BottomSheet(props: BottomSheetProps) {
  const wide = useWide();
  return wide ? <SidePanel {...props} /> : <PhoneSheet {...props} />;
}

export type ShortSheetProps = Pick<
  BottomSheetProps,
  'open' | 'onClose' | 'title' | 'onHeightChange' | 'children'
>;

/**
 * A sheet as high as what is in it, for a few choices about the page behind, which stays usable and
 * shows at once what they do. It is pulled down to close. On a wide screen it is the same panel as
 * any other sheet.
 */
export function ShortSheet(props: ShortSheetProps) {
  const wide = useWide();
  return wide ? <SidePanel {...props} /> : <ShortPhoneSheet {...props} />;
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
      className="fixed inset-y-0 right-0 z-30 flex w-(--panel-width) flex-col overflow-y-auto border-l-(length:--stroke) border-rule bg-surface px-5 pt-4 pb-8 outline-none"
    >
      <Heading title={<h2 className="text-heading">{title}</h2>} peek={peek} onClose={onClose} />
      <div className="mt-4">{children}</div>
    </aside>,
    document.body,
  );
}

const sheetFrame = 'pointer-events-none fixed inset-0 z-30 flex items-end justify-center';
const sheetPaper =
  'pointer-events-auto flex w-full max-w-2xl touch-none flex-col rounded-t-sheet bg-surface text-ink shadow-sheet outline-none transition-transform duration-250 ease-ui [transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none';

/** The short ink bar that a sheet is pulled by. */
const Handle = () => (
  <span aria-hidden className="absolute inset-x-0 top-2 mx-auto h-1.5 w-11 bg-ink" />
);

function ShortPhoneSheet({ open, onClose, title, onHeightChange, children }: ShortSheetProps) {
  const giveFocusBack = useOpener(open);
  const [paper, setPaper] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open || !paper) return;
    const observer = new ResizeObserver(() => onHeightChange?.(paper.offsetHeight));
    observer.observe(paper);
    return () => {
      observer.disconnect();
      onHeightChange?.(0);
    };
  }, [open, paper, onHeightChange]);
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      onOpenChangeComplete={(isOpen) => !isOpen && requestAnimationFrame(giveFocusBack)}
      modal={false}
      disablePointerDismissal
    >
      <Drawer.Portal>
        <Drawer.Viewport className={sheetFrame}>
          <Drawer.Popup
            ref={setPaper}
            style={{ maxHeight: `calc(100% - ${TOP_GAP_PX}px)` }}
            className={sheetPaper}
          >
            <div className="shrink-0 px-4 pt-5 pb-1">
              <Handle />
              <Heading
                title={<Drawer.Title className="text-heading">{title}</Drawer.Title>}
                onClose={onClose}
              />
            </div>
            <Drawer.Content className="min-h-0 touch-auto overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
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
  const viewport = useViewportHeight() - floorPx;
  const giveFocusBack = useOpener(open);
  const content = useRef<HTMLDivElement>(null);
  const keepPlace = usePlaceInSheet(content, { open, about, instead });
  const [peekPx, setPeekPx] = useState(120);
  const headerObserver = useRef<ResizeObserver | null>(null);

  // The lowest height shows exactly the header, whatever features put in it.
  const measureHeader = useCallback((header: HTMLElement | null) => {
    headerObserver.current?.disconnect();
    if (!header) return;
    headerObserver.current = new ResizeObserver(() => {
      setPeekPx(Math.round(header.getBoundingClientRect().height));
    });
    headerObserver.current.observe(header);
  }, []);

  const points: Record<SheetSize, number> = {
    peek: Math.min(peekPx, viewport * 0.45),
    half: Math.round(viewport * HALF),
    full: viewport - TOP_GAP_PX,
  };
  const covered = open ? points[size] + floorPx : 0;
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
      snapPoints={[points.peek, points.half, points.full]}
      snapPoint={points[size]}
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
          <Drawer.Viewport style={{ bottom: floorPx }} className={sheetFrame}>
            <Drawer.Popup
              // No padding here: the drawer measures this element, and only hears of changes to the
              // room inside its padding.
              style={
                {
                  height: points.full,
                  '--sheet-hidden': `${points.full - points[size]}px`,
                } as CSSProperties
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
                if (e.detail > 0 && isOnHeader && Math.abs(e.clientY - y) <= 8) {
                  onSizeChange(sizeAfterTap[size]);
                }
              }}
              className={sheetPaper}
            >
              <div
                ref={measureHeader}
                data-header
                className={cn(
                  'shrink-0 px-4 pt-5',
                  // What it rests on is clear of the edge of the screen already.
                  floorPx > 0 ? 'pb-3' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]',
                )}
              >
                <Handle />
                <Heading
                  title={<Drawer.Title className="text-heading">{title}</Drawer.Title>}
                  peek={peek}
                  onClose={onClose}
                >
                  <IconButton
                    icon={size === 'full' ? ChevronDown : ChevronUp}
                    label={size === 'full' ? 'Make smaller' : 'Show more'}
                    onClick={() => onSizeChange(sizeAfterTap[size])}
                  />
                </Heading>
              </div>
              {/* Reaches below the screen, and has that much room after its end to scroll clear. */}
              <Drawer.Content
                ref={content}
                inert={size === 'peek'}
                onScroll={keepPlace}
                onFocus={(e) => {
                  if (size !== 'full' && e.target.matches(TYPED_INTO)) onSizeChange('full');
                }}
                className="min-h-0 flex-1 touch-auto scroll-pb-(--sheet-hidden) overflow-y-auto overscroll-contain px-4 pb-[calc(var(--sheet-hidden)+env(safe-area-inset-bottom)+1.5rem)]"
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
  peek,
  onClose,
  children,
}: {
  title: ReactNode;
  peek?: ReactNode;
  onClose: () => void;
  /** Buttons before the cross. */
  children?: ReactNode;
}) {
  return (
    <>
      <div className="flex items-start">
        <div className="min-w-0 flex-1 py-2">{title}</div>
        {children}
        <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
      </div>
      {/* Tucked up beside the buttons, but free to use the whole width. */}
      {peek && <div className="-mt-2">{peek}</div>}
    </>
  );
}
