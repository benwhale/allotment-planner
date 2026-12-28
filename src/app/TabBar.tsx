import { type LucideIcon, Settings } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { cn } from '../ui/cn';
import { JournalIcon, PlanIcon, PlotIcon, TodayIcon } from '../ui/icons';
import { useShellStore } from './store';

const tabs: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/today', label: 'Today', icon: TodayIcon },
  { to: '/plot', label: 'Plot', icon: PlotIcon },
  { to: '/plan', label: 'Plan', icon: PlanIcon },
  { to: '/journal', label: 'Journal', icon: JournalIcon },
];

/**
 * A bar along the bottom of a phone, under the same hard ink rule as along the top of a sheet; a
 * rail down the left of a wide screen, and of a phone on its side, which has no height to spare.
 */
export const barFrame = cn(
  'fixed inset-x-0 bottom-0 flex min-h-(--tab-bar) bg-surface pb-[env(safe-area-inset-bottom)] shadow-sheet',
  'beside:inset-y-0 beside:right-auto beside:w-(--chrome-left) beside:flex-col beside:border-r-(length:--stroke) beside:border-rule beside:shadow-none',
);

/** The four tabs. They give way to the buttons of a `<Mode>`. */
export function TabBar() {
  const isHidden = useShellStore((s) => s.tabBarHidden || s.mode !== null);
  // On a computer Today stands beside the plot, and has no page of its own (docs/02-design.md §2).
  const isToday = useLocation().pathname.startsWith('/today');
  if (isHidden) return null;
  return (
    <nav
      aria-label="Main"
      className={cn(
        barFrame,
        'z-20 pl-[env(safe-area-inset-left)] beside:pt-[max(var(--rail-end),env(safe-area-inset-top))] beside:pb-[max(var(--rail-end),env(safe-area-inset-bottom))]',
      )}
    >
      {tabs.map((tab) => (
        <Tab
          key={tab.to}
          {...tab}
          className={cn(
            tab.to === '/today' && 'computer:hidden',
            tab.to === '/plot' && isToday && 'computer:bg-leaf computer:text-on-leaf',
          )}
        />
      ))}
      {/* Elsewhere the title bar has it. */}
      <Tab
        to="/settings"
        label="Settings"
        icon={Settings}
        className="below:hidden beside:mt-auto"
      />
    </nav>
  );
}

function Tab({ to, label, icon: Icon, className }: (typeof tabs)[number] & { className?: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-label font-semibold',
          // As high as on a phone held upright, where the screen is high enough for all of them.
          'beside:min-h-12 beside:flex-[0_1_4rem]',
          // The tab you are on is a solid block, so it shows with all colour removed.
          isActive
            ? 'bg-leaf text-on-leaf'
            : 'text-ink hover:bg-wash active:bg-ink active:text-ground',
          className,
        )
      }
    >
      <Icon aria-hidden className="size-6.5" />
      {label}
    </NavLink>
  );
}
