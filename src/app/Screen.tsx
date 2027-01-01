import { ArrowLeft, Settings } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ShortSheet, type ShortSheetProps } from '../ui/BottomSheet';
import { IconButton } from '../ui/Button';
import { cn } from '../ui/cn';
import { useIsInColumn } from './BesidePlot';
import { standingPlace } from './StandingPanel';
import { useReportedHeight, useSheetFloor } from './sheet/height';
import { noStrip, useShellStore } from './store';

/** Goes a page back, or to the page given when there is none before this one in the app. */
export function useBack(otherwise: string): () => void {
  const navigate = useNavigate();
  const { key } = useLocation();
  return () => void (key === 'default' ? navigate(otherwise, { replace: true }) : navigate(-1));
}

const titleBlock = 'min-w-0 flex-1';
/** Its first line is level with the buttons, which are 48 px high. */
const levelBlock = cn(titleBlock, 'pt-1.5');

interface ScreenProps {
  title: string;
  subtitle?: ReactNode;
  /** Small controls beside the cog. */
  aside?: ReactNode;
  /** Shows a back button. It leads here when there is no earlier page in the app. */
  back?: string;
  /** Children fill the space under the title edge to edge, for the map. */
  fill?: boolean;
  /** Takes all the width there is on a computer, for a `Split`. Other pages are a column to read. */
  wide?: boolean;
  /**
   * One line of controls, 48 px high, for a screen that fills: the strip of the year. `useStrip`
   * tells how much of the page it covers. Beside a panel it can be in a title bar with little room;
   * that is a container called `bar`, for it to go by.
   */
  strip?: ReactNode;
  /** For a mode that does without the strip. */
  hidesStrip?: boolean;
  /** What a page that scrolls ends in, always in sight above the tabs. Messages keep clear of it. */
  foot?: ReactNode;
  children: ReactNode;
}

const titleOf = (title: string) => `${title} · Allotment Planner`;

/** What was pressed in the panel that always stands there, for the way back to it. */
let opener: HTMLElement | null = null;

/** Takes the focus from what a page in the column covers, and brings it back there afterwards. */
function useCovering(isInColumn: boolean): void {
  useLayoutEffect(() => {
    if (!isInColumn) return;
    // It is covered now but still there, and would keep the focus from the title of this page.
    const { activeElement } = document;
    if (activeElement instanceof HTMLElement && activeElement.closest('[data-standing-panel]')) {
      opener = activeElement;
      activeElement.blur();
    }
    return () => {
      // Once that is in sight again. It can't take the focus while another page covers it.
      requestAnimationFrame(() => {
        const { activeElement, body } = document;
        if (activeElement === body || activeElement?.matches('main h1'))
          opener?.focus({ preventScroll: true });
      });
    };
  }, [isInColumn]);
}

/**
 * The frame of a screen: a title, the settings cog, and room for the tab bar. While a `<Mode>` is
 * on, its title bar belongs to the mode. Beside the plot on a computer it is a panel.
 */
export function Screen({
  title,
  subtitle,
  aside,
  back,
  fill,
  wide = false,
  strip,
  hidesStrip = false,
  foot,
  children,
}: ScreenProps) {
  const goBack = useBack(back ?? '/');
  const isInColumn = useIsInColumn();
  useCovering(isInColumn);
  const plotMode = useShellStore((s) => s.mode);
  // The title bar of a mode is over the plot, and what the mode works with covers this page.
  const mode = isInColumn ? null : plotMode;
  const isCovered = isInColumn && plotMode !== null;
  const setModeAside = useShellStore((s) => s.setModeAside);
  const hasStrip = Boolean(strip);
  useEffect(() => {
    const before = document.title;
    document.title = titleOf(title);
    if (!isInColumn) return;
    // The plot is still there beside it, and does not say its name again when this goes.
    return () => {
      document.title = before;
    };
  }, [title, isInColumn]);
  return (
    // The same element in the column as on a page of its own, so that what is typed in it stays when
    // the window gets wider or narrower.
    <main
      data-fill={fill || undefined}
      data-panel-page={isInColumn ? '' : undefined}
      role={isInColumn ? 'complementary' : undefined}
      aria-label={isInColumn ? title : undefined}
      className={cn(
        'flex flex-col',
        !isInColumn && 'mx-auto w-full',
        isInColumn
          ? cn(
              standingPlace,
              'z-20 overflow-y-auto bg-surface px-5',
              // A foot stands on the very end of the column.
              !foot && 'pb-8',
              isCovered && 'invisible',
            )
          : fill
            ? 'min-h-0 flex-1 pb-(--chrome-bottom)'
            : // Clear of the sheet and of a message too, so that the last row or button can always be
              // brought into view.
              cn(
                'max-w-2xl px-4',
                // Where the title of the plot is as well, so that it stays there from tab to tab.
                'computer:group-data-[tabs=shown]/shell:mx-0',
                wide && 'computer:max-w-[100rem]',
                foot
                  ? 'pb-(--chrome-bottom)'
                  : 'pb-[calc(max(var(--chrome-bottom),var(--sheet-lift))+5.5rem)]',
              ),
      )}
    >
      <header
        className={cn(
          'flex gap-2',
          // Lined up at the top, so that a second line under the title moves nothing.
          !(mode && fill) && 'min-h-16 items-start pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2',
          // As high as before the mode, so that the map stays where it is. Both lines just fit.
          mode &&
            fill &&
            'min-h-[calc(env(safe-area-inset-top)+4rem)] items-center pt-[calc(env(safe-area-inset-top)+0.125rem)] pb-0.5',
          fill && 'px-4',
          mode && 'bg-ink text-ground',
          mode && !fill && '-mx-4 px-4',
          // To the edge of the screen, past what a phone on its side keeps there.
          mode && fill && 'mr-[calc(var(--chrome-right)*-1)] pr-[calc(var(--chrome-right)+1rem)]',
          hasStrip && 'beside:@container/bar',
        )}
      >
        {mode ? (
          <div
            className={cn(
              fill ? titleBlock : levelBlock,
              '@container/title',
              hasStrip && !hidesStrip && 'beside:@max-[28rem]/bar:sr-only',
            )}
          >
            <h1 className="text-title" aria-label={mode.title}>
              <Words
                long={mode.title}
                short={mode.shortTitle}
                hide={{ long: '@max-[21rem]/title:hidden', short: '@min-[21rem]/title:hidden' }}
              />
            </h1>
            {mode.detail && (
              <p className="text-small">
                <Words
                  long={mode.detail}
                  short={mode.shortDetail}
                  hide={{ long: '@max-[20rem]/title:hidden', short: '@min-[20rem]/title:hidden' }}
                />
              </p>
            )}
          </div>
        ) : (
          <>
            {back && (
              <IconButton icon={ArrowLeft} label="Back" className="-ml-3" onClick={goBack} />
            )}
            <div className={levelBlock}>
              {/* On one line where a panel can take some of its width, or the map would lose height.
                  What is cut off at the end is not cut off at the foot, where a p or a y goes. */}
              <h1
                // For `useTitleFocus`.
                tabIndex={-1}
                className={cn(
                  'text-title outline-none',
                  fill && 'beside:-mb-1 beside:truncate beside:pb-1',
                )}
              >
                {title}
              </h1>
              {subtitle && <p className="text-small text-ink-muted">{subtitle}</p>}
            </div>
          </>
        )}
        {mode ? (
          <div ref={setModeAside} className="shrink-0 [&_:focus-visible]:outline-ground" />
        ) : (
          <div className="flex h-12 shrink-0 items-center gap-2">
            {aside}
            {!back && (
              <Link
                to="/settings"
                aria-label="Settings"
                className="-mr-3 flex size-[48px] shrink-0 items-center justify-center rounded-control active:bg-ink active:text-ground beside:hidden"
              >
                <Settings aria-hidden className="size-6" />
              </Link>
            )}
          </div>
        )}
        {/* The same element at the same place before and in a mode, for the finger that starts one. */}
        {hasStrip && (
          <Strip isInMode={mode !== null} isHidden={hidesStrip}>
            {strip}
          </Strip>
        )}
      </header>
      {fill ? (
        <div className="relative min-h-0 flex-1">{children}</div>
      ) : (
        <div className="flex flex-col gap-4">{children}</div>
      )}
      {foot && <Foot>{foot}</Foot>}
    </main>
  );
}

function Foot({ children }: { children: ReactNode }) {
  const foot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = foot.current;
    if (!el) return;
    // It stands on the tabs as the strip does, but is as high as its words make it.
    const { style } = document.documentElement;
    const measure = () => style.setProperty('--strip', `${el.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      style.removeProperty('--strip');
    };
  }, []);
  return (
    <div
      ref={foot}
      className={cn(
        'sticky bottom-(--chrome-bottom) z-10 -mx-4 mt-4 border-t-(length:--stroke) border-rule bg-ground px-4 py-3',
        // It is in sight already, although the page keeps what has the focus clear of it.
        '[&_*]:scroll-mb-[calc(var(--strip)*-1-0.5rem)]',
      )}
    >
      <div className="max-w-2xl">{children}</div>
    </div>
  );
}

/** Words that change all the time stay on one line: the short ones are for where there is no room. */
const Words = ({
  long,
  short,
  hide,
}: {
  long: string;
  short: string | undefined;
  hide: Record<'long' | 'short', string>;
}) =>
  short && short !== long ? (
    <>
      <span className={hide.long}>{long}</span>
      <span className={hide.short}>{short}</span>
    </>
  ) : (
    long
  );

/**
 * Over the foot of the page, where a thumb reaches it: on the tabs, or on the buttons of a mode. The
 * page runs on beneath it, so nothing changes its place when it comes or goes. Where the tabs are
 * beside the page it is in the title bar, and covers nothing.
 */
function Strip({
  isInMode,
  isHidden,
  children,
}: {
  isInMode: boolean;
  isHidden: boolean;
  children: ReactNode;
}) {
  const setStrip = useShellStore((s) => s.setStrip);
  const strip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => {
      const isOver = getComputedStyle(el).position === 'fixed';
      setStrip({ px: isOver ? el.offsetHeight : 0, isHidden });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [setStrip, isHidden]);
  useLayoutEffect(() => () => setStrip(noStrip), [setStrip]);
  return (
    <div
      ref={strip}
      data-strip={isHidden ? undefined : ''}
      className={cn(
        'below:fixed below:inset-x-0 below:bottom-(--tab-bar) below:bg-ground below:px-3',
        isInMode ? 'below:z-40' : 'below:z-20',
        isHidden && 'below:invisible beside:hidden',
        'beside:shrink-0 beside:@min-[28rem]/bar:-mr-2 beside:@min-[28rem]/bar:w-[min(55%,31rem)] beside:@min-[28rem]/bar:px-2',
        // On the ink of the mode's title bar, and all there is room for beside a panel.
        isInMode &&
          'text-ink beside:bg-ground beside:@max-[28rem]/bar:flex-1 beside:@max-[28rem]/bar:px-2',
      )}
    >
      {children}
    </div>
  );
}

/** A short sheet of a screen's own, for a few choices about what is on it. */
export function ScreenSheet(props: Omit<ShortSheetProps, 'onHeightChange' | 'floorPx'>) {
  const onHeightChange = useReportedHeight('screen');
  return <ShortSheet {...props} floorPx={useSheetFloor()} onHeightChange={onHeightChange} />;
}
