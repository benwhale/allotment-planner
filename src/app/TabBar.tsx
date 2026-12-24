import { type LucideIcon, Settings } from 'lucide-react';
import { NavLink } from 'react-router';
import { cn } from '../ui/cn';
import { JournalIcon, PlanIcon, PlotIcon, TodayIcon } from '../ui/icons';
import { useShellStore } from './shell';

const tabs: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/today', label: 'Today', icon: TodayIcon },
  { to: '/plot', label: 'Plot', icon: PlotIcon },
  { to: '/plan', label: 'Plan', icon: PlanIcon },
  { to: '/journal', label: 'Journal', icon: JournalIcon },
];

/** A bar along the bottom of a phone; a rail down the left of a wide screen. */
export function TabBar() {
  const hidden = useShellStore((s) => s.tabBarHidden);
  if (hidden) return null;
  return (
    <nav
      aria-label="Main"
      className={cn(
        // The same hard ink rule as along the top of a sheet.
        'fixed inset-x-0 bottom-0 z-20 flex bg-surface pb-[env(safe-area-inset-bottom)] shadow-sheet',
        'lg:inset-y-0 lg:right-auto lg:w-24 lg:flex-col lg:border-r-(length:--stroke) lg:border-rule lg:pt-6 lg:shadow-none',
      )}
    >
      {tabs.map((tab) => (
        <Tab key={tab.to} {...tab} />
      ))}
      <div className="hidden lg:mt-auto lg:block lg:pb-6">
        <Tab to="/settings" label="Settings" icon={Settings} />
      </div>
    </nav>
  );
}

function Tab({ to, label, icon: Icon }: (typeof tabs)[number]) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-label font-semibold lg:flex-none',
          // The tab you are on is a solid block, so it shows with all colour removed.
          isActive ? 'bg-leaf text-on-leaf' : 'text-ink active:bg-ink active:text-ground',
        )
      }
    >
      <Icon aria-hidden className="size-6.5" />
      {label}
    </NavLink>
  );
}
