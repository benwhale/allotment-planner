import { ArrowLeft, Settings } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ShortSheet, type ShortSheetProps } from '../ui/BottomSheet';
import { IconButton } from '../ui/Button';
import { cn } from '../ui/cn';
import { useReportedHeight } from './sheet/height';
import { useShellStore } from './store';

/** Goes a page back, or to the page given when there is none before this one in the app. */
export function useBack(otherwise: string): () => void {
  const navigate = useNavigate();
  const { key } = useLocation();
  return () => void (key === 'default' ? navigate(otherwise, { replace: true }) : navigate(-1));
}

/** Its first line is level with the buttons, which are 48 px high. */
const titleBlock = 'min-w-0 flex-1 pt-1.5';

/**
 * The frame of a screen: a title, the settings cog, and room for the tab bar. While a `<Mode>` is
 * on, its title bar belongs to the mode.
 */
export function Screen({
  title,
  subtitle,
  aside,
  back,
  fill,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  /** Small controls beside the cog. */
  aside?: ReactNode;
  /** Shows a back button. It leads here when there is no earlier page in the app. */
  back?: string;
  /** Children fill the space under the title edge to edge, for the map. */
  fill?: boolean;
  children: ReactNode;
}) {
  const goBack = useBack(back ?? '/');
  const mode = useShellStore((s) => s.mode);
  const setModeAside = useShellStore((s) => s.setModeAside);
  useEffect(() => {
    document.title = `${title} · Allotment Planner`;
  }, [title]);
  return (
    <main
      data-fill={fill || undefined}
      className={cn(
        'mx-auto flex w-full flex-col',
        fill
          ? 'min-h-0 flex-1 pb-(--chrome-bottom)'
          : // Clear of the sheet and of a message too, so that the last row or button can always be
            // brought into view.
            'max-w-2xl px-4 pb-[calc(max(var(--chrome-bottom),var(--sheet-lift))+5.5rem)]',
      )}
    >
      <header
        className={cn(
          // Lined up at the top, so that a second line under the title moves nothing.
          'flex min-h-16 items-start gap-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2',
          fill && 'px-4',
          mode && 'bg-ink text-ground',
          mode && !fill && '-mx-4 px-4',
          // To the edge of the screen, past what a phone on its side keeps there.
          mode && fill && 'mr-[calc(var(--chrome-right)*-1)] pr-[calc(var(--chrome-right)+1rem)]',
        )}
      >
        {mode ? (
          <>
            <div className={titleBlock}>
              <h1 className="text-title">{mode.title}</h1>
              {mode.detail && <p className="text-small">{mode.detail}</p>}
            </div>
            <div ref={setModeAside} className="shrink-0 [&_:focus-visible]:outline-ground" />
          </>
        ) : (
          <>
            {back && (
              <IconButton icon={ArrowLeft} label="Back" className="-ml-3" onClick={goBack} />
            )}
            <div className={titleBlock}>
              {/* On one line where a panel can take some of its width, or the map would lose height.
                  What is cut off at the end is not cut off at the foot, where a p or a y goes. */}
              <h1 className={cn('text-title', fill && 'beside:-mb-1 beside:truncate beside:pb-1')}>
                {title}
              </h1>
              {subtitle && <p className="text-small text-ink-muted">{subtitle}</p>}
            </div>
            {aside}
            {!back && (
              <Link
                to="/settings"
                aria-label="Settings"
                className="-mr-3 flex size-12 shrink-0 items-center justify-center rounded-control active:bg-ink active:text-ground beside:hidden"
              >
                <Settings aria-hidden className="size-6" />
              </Link>
            )}
          </>
        )}
      </header>
      {fill ? (
        <div className="relative min-h-0 flex-1">{children}</div>
      ) : (
        <div className="flex flex-col gap-4">{children}</div>
      )}
    </main>
  );
}

/** A short sheet of a screen's own, for a few choices about what is on it. */
export function ScreenSheet(props: Omit<ShortSheetProps, 'onHeightChange'>) {
  return <ShortSheet {...props} onHeightChange={useReportedHeight('screen')} />;
}
