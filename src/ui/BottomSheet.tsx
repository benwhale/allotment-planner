import { Drawer } from '@base-ui/react/drawer';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { IconButton } from './Button';

export type SheetSize = 'peek' | 'half' | 'full';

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
  size: SheetSize;
  onSizeChange: (size: SheetSize) => void;
  /** How many pixels at the bottom of the screen are covered. 0 on wide screens and when closed. */
  onHeightChange?: (px: number) => void;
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

function SidePanel({ open, onClose, title, peek, onHeightChange, children }: BottomSheetProps) {
  const panel = useRef<HTMLElement>(null);
  const giveFocusBack = useOpener(open);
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
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label={title}
      className="fixed inset-y-0 right-0 z-30 flex w-(--panel-width) flex-col overflow-y-auto border-l-(length:--stroke) border-line bg-surface px-5 pt-4 pb-8 outline-none"
    >
      <Heading title={<h2 className="text-heading">{title}</h2>} peek={peek} onClose={onClose} />
      <div className="mt-4">{children}</div>
    </aside>
  );
}

function PhoneSheet({
  open,
  onClose,
  title,
  peek,
  size,
  onSizeChange,
  onHeightChange,
  children,
}: BottomSheetProps) {
  const viewport = useViewportHeight();
  const giveFocusBack = useOpener(open);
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
  const covered = open ? points[size] : 0;
  useLayoutEffect(() => {
    onHeightChange?.(covered);
  }, [covered, onHeightChange]);
  useEffect(() => () => onHeightChange?.(0), [onHeightChange]);

  const next: Record<SheetSize, SheetSize> = { peek: 'half', half: 'full', full: 'peek' };
  /** Where a press on the header began, unless it was on one of its buttons. */
  const headerPress = useRef<number | null>(null);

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
      onSnapPointChange={(point) => {
        const found = (Object.keys(points) as SheetSize[]).find((s) => points[s] === point);
        if (found) onSizeChange(found);
      }}
    >
      <Drawer.Portal>
        <Drawer.Viewport className="pointer-events-none fixed inset-0 z-30 flex items-end justify-center">
          <Drawer.Popup
            style={{ height: points.full }}
            onPointerDownCapture={() => {
              headerPress.current = null;
            }}
            onClick={(e) => {
              // Listens here because the drawer captures the mouse, which sends the click to the
              // popup. A drag ends in a click too, but far from where it began.
              const from = headerPress.current;
              headerPress.current = null;
              if (e.detail > 0 && from !== null && Math.abs(e.clientY - from) <= 8) {
                onSizeChange(next[size]);
              }
            }}
            className="pointer-events-auto flex w-full max-w-2xl touch-none flex-col rounded-t-sheet bg-surface pb-[max(0px,calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] text-ink shadow-sheet outline-none transition-transform duration-250 ease-ui [transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none"
          >
            <div
              ref={measureHeader}
              onPointerDown={(e) => {
                const onControl = (e.target as Element).closest('a, button, input, select');
                headerPress.current = onControl ? null : e.clientY;
              }}
              className="shrink-0 px-4 pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <span
                aria-hidden
                className="absolute inset-x-0 top-2.5 mx-auto h-1 w-10 rounded-full bg-control-line opacity-60"
              />
              <Heading
                title={<Drawer.Title className="text-heading">{title}</Drawer.Title>}
                peek={peek}
                onClose={onClose}
              >
                <IconButton
                  icon={size === 'full' ? ChevronDown : ChevronUp}
                  label={size === 'full' ? 'Make smaller' : 'Show more'}
                  onClick={() => onSizeChange(next[size])}
                />
              </Heading>
            </div>
            <Drawer.Content
              inert={size === 'peek'}
              className="min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
            >
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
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
        <div className="min-w-0 flex-1 pt-2">{title}</div>
        {children}
        <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
      </div>
      {/* Tucked up beside the buttons, but free to use the whole width. */}
      {peek && <div className="-mt-2">{peek}</div>}
    </>
  );
}
