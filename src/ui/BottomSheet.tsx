import { Drawer } from '@base-ui/react/drawer';
import { X } from 'lucide-react';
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
 * A sheet with three heights that leaves the page behind it usable. It can be dragged, and the
 * handle is also a button. On a wide screen it is a panel down the right-hand side.
 */
export function BottomSheet(props: BottomSheetProps) {
  const wide = useWide();
  return wide ? <SidePanel {...props} /> : <PhoneSheet {...props} />;
}

function SidePanel({ open, onClose, title, peek, onHeightChange, children }: BottomSheetProps) {
  useEffect(() => onHeightChange?.(0), [onHeightChange]);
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
      aria-label={title}
      className="fixed inset-y-0 right-0 z-30 flex w-(--panel-width) flex-col overflow-y-auto border-l-(length:--stroke) border-line bg-surface px-5 pt-4 pb-8"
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

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      modal={false}
      disablePointerDismissal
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
            className="pointer-events-auto flex w-full max-w-2xl touch-none flex-col rounded-t-sheet bg-surface pb-[max(0px,calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] text-ink shadow-sheet outline-none transition-transform duration-250 ease-ui [transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:duration-0 data-swiping:select-none"
          >
            <div
              ref={measureHeader}
              className="shrink-0 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <button
                type="button"
                aria-label={size === 'full' ? 'Make smaller' : 'Show more'}
                onClick={() => onSizeChange(next[size])}
                className="mx-auto -mb-3 flex h-8 w-24 items-start justify-center pt-2.5"
              >
                <span className="h-1 w-10 rounded-full bg-control-line opacity-60" />
              </button>
              <Heading
                title={<Drawer.Title className="text-heading">{title}</Drawer.Title>}
                peek={peek}
                onClose={onClose}
              />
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
}: {
  title: ReactNode;
  peek?: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1 pt-2">
        {title}
        {peek}
      </div>
      <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
    </div>
  );
}
