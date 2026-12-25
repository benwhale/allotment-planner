import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BottomSheet, type BottomSheetProps } from '../ui/BottomSheet';
import { Button, type ButtonProps } from '../ui/Button';
import { cn } from '../ui/cn';
import { useReportedHeight } from './sheet/height';
import { useShellStore } from './store';
import { barFrame } from './TabBar';

/**
 * Puts the app in a mode, such as "Edit layout", for as long as this is on the page. The title bar
 * turns to ink and names the mode. The mode's buttons take the place of the tabs, and the sheet
 * rests on them, so that they stay in reach whatever is open.
 */
export function Mode({
  title,
  detail,
  aside,
  children,
}: {
  title: string;
  /** What to do now, in one short sentence. */
  detail?: string;
  /** Small controls opposite the title. An `IconButton` needs `raised` to show on the ink. */
  aside?: ReactNode;
  /** The mode's own buttons, as `ModeButton`s. One of them leaves the mode. */
  children: ReactNode;
}) {
  const setMode = useShellStore((s) => s.setMode);
  const setModeBar = useShellStore((s) => s.setModeBar);
  const asidePlace = useShellStore((s) => s.modeAside);
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => setMode({ title, detail }), [setMode, title, detail]);
  useLayoutEffect(() => () => setMode(null), [setMode]);

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    // Beside the page on a wide screen, where nothing rests on it.
    const isRail = () => getComputedStyle(el).flexDirection === 'column';
    const measure = () => setModeBar(isRail() ? 0 : el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      setModeBar(0);
    };
  }, [setModeBar]);

  // The button that turned the mode on may have gone with the old title bar, and the focus with it.
  // That happens after this has mounted, when the new title bar has its place for the controls.
  useEffect(() => {
    if (asidePlace && document.activeElement === document.body) {
      bar.current?.focus({ preventScroll: true });
    }
  }, [asidePlace]);

  return (
    <>
      {aside && asidePlace && createPortal(aside, asidePlace)}
      {createPortal(
        // biome-ignore lint/a11y/useSemanticElements: these are buttons, not the fields of a form
        <div
          ref={bar}
          role="group"
          aria-label={title}
          tabIndex={-1}
          className={cn(barFrame, 'z-40 items-center gap-3 px-4 outline-none lg:px-2')}
        >
          {children}
        </div>,
        document.body,
      )}
    </>
  );
}

/** A sheet of a mode's own, such as what can be added to the plot. It rests on the mode's buttons. */
export function ModeSheet(props: Omit<BottomSheetProps, 'floorPx' | 'onHeightChange'>) {
  const floorPx = useShellStore((s) => s.modeBarPx);
  return <BottomSheet {...props} floorPx={floorPx} onHeightChange={useReportedHeight('mode')} />;
}

/** One of a mode's buttons: beside each other on a phone, below each other on a wide screen. */
export function ModeButton({
  icon,
  label,
  small,
  variant = 'secondary',
  className,
  ...props
}: Omit<ButtonProps, 'children' | 'tall' | 'block'> & {
  icon: LucideIcon;
  label: string;
  /** Only its icon on a phone, for things everyone knows by it, such as undo. */
  small?: boolean;
}) {
  return (
    <Button
      variant={variant}
      icon={icon}
      title={label}
      className={cn(
        small ? 'w-12 shrink-0 max-lg:px-0' : 'flex-1 max-lg:px-1',
        'lg:min-h-16 lg:w-full lg:flex-none lg:flex-col lg:gap-1 lg:px-1 lg:text-small',
        className,
      )}
      {...props}
    >
      <span className={small ? 'sr-only lg:not-sr-only' : undefined}>{label}</span>
    </Button>
  );
}
