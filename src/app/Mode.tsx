import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BottomSheet, type BottomSheetProps } from '../ui/BottomSheet';
import { Button, type ButtonProps } from '../ui/Button';
import { cn } from '../ui/cn';
import { useReportedHeight, useSheetFloor } from './sheet/height';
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
  shortTitle,
  shortDetail,
  aside,
  children,
}: {
  title: string;
  /** What to do now, in one short sentence. */
  detail?: string | undefined;
  /**
   * For words that change while one looks at the plot: the same on one line where there is little
   * room, or the plot would jump each time that the title bar grows a line.
   */
  shortTitle?: string | undefined;
  shortDetail?: string | undefined;
  /** Small controls opposite the title. An `IconButton` needs `raised` to show on the ink. */
  aside?: ReactNode;
  /** The mode's own buttons, as `ModeButton`s. One of them leaves the mode. */
  children: ReactNode;
}) {
  const setMode = useShellStore((s) => s.setMode);
  const setModeBar = useShellStore((s) => s.setModeBar);
  const asidePlace = useShellStore((s) => s.modeAside);
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(
    () => setMode({ title, detail, shortTitle, shortDetail }),
    [setMode, title, detail, shortTitle, shortDetail],
  );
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
          className={cn(
            barFrame,
            'z-40 items-center gap-3 px-4 outline-none beside:gap-2 beside:pt-[max(var(--rail-end),env(safe-area-inset-top),0.5rem)] beside:pr-1 beside:pl-[calc(env(safe-area-inset-left)+0.25rem)]',
          )}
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
  const onHeightChange = useReportedHeight('mode');
  return <BottomSheet {...props} floorPx={useSheetFloor()} onHeightChange={onHeightChange} />;
}

/** One of a mode's buttons: next to each other along the bottom, or below each other in a rail. */
export function ModeButton({
  icon,
  label,
  small,
  variant = 'secondary',
  className,
  ...props
}: Omit<ButtonProps, 'children' | 'tall' | 'block'> & {
  icon?: LucideIcon;
  label: string;
  /** Only its icon on a phone, for things everyone knows by it, such as undo. */
  small?: boolean;
}) {
  return (
    <Button
      variant={variant}
      {...(icon && { icon })}
      title={label}
      className={cn(
        // An icon does not grow with the letters, so its button leaves the room to the others.
        small ? 'w-[48px] shrink-0 below:px-0' : 'flex-1 below:px-1',
        'beside:min-h-fit beside:w-full beside:flex-[0_1_4rem] beside:flex-col beside:gap-1 beside:px-0.5 beside:text-small',
        className,
      )}
      {...props}
    >
      <span className={small ? 'sr-only beside:not-sr-only' : undefined}>{label}</span>
    </Button>
  );
}
