import {
  BookOpen,
  CalendarRange,
  type LucideIcon,
  Map as MapIcon,
  Settings,
  Sun,
} from 'lucide-react';
import { NavLink } from 'react-router';
import { cn } from '../ui/cn';
import { useShellStore } from './shell';

const tabs: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/today', label: 'Today', icon: Sun },
  { to: '/plot', label: 'Plot', icon: MapIcon },
  { to: '/plan', label: 'Plan', icon: CalendarRange },
  { to: '/journal', label: 'Journal', icon: BookOpen },
];

/** A bar along the bottom of a phone; a rail down the left of a wide screen. */
export function TabBar() {
  const hidden = useShellStore((s) => s.tabBarHidden);
  if (hidden) return null;
  return (
    <nav
      aria-label="Main"
      className={cn(
        'fixed inset-x-0 bottom-0 z-20 flex border-t-(length:--stroke) border-line bg-surface pb-[env(safe-area-inset-bottom)]',
        'lg:inset-y-0 lg:right-auto lg:w-24 lg:flex-col lg:gap-2 lg:border-t-0 lg:border-r-(length:--stroke) lg:pt-6',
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
          isActive ? 'text-leaf' : 'text-ink-muted',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150',
              isActive && 'bg-leaf-soft',
            )}
          >
            <Icon aria-hidden className="size-6" />
          </span>
          {label}
        </>
      )}
    </NavLink>
  );
}
