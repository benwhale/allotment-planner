import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

type Variant = 'primary' | 'water' | 'secondary' | 'quiet' | 'destructive';

const looks: Record<Variant, string> = {
  primary: 'bg-leaf text-on-leaf',
  water: 'bg-water text-on-water',
  secondary: 'border-(length:--stroke) border-control-line bg-surface text-ink',
  quiet: 'text-leaf',
  destructive: 'bg-alert text-on-alert',
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  icon?: LucideIcon;
  /** Fills the width of its container. */
  block?: boolean;
  children: ReactNode;
}

/** Labels are verbs: "Water all", "Save a backup". */
export function Button({
  variant = 'primary',
  icon: Icon,
  block,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-4 text-body font-semibold',
        'transition-[opacity,scale] duration-150 ease-ui active:scale-[0.98] disabled:opacity-50',
        looks[variant],
        block && 'w-full',
        className,
      )}
      {...props}
    >
      {Icon && <Icon aria-hidden className="size-5 shrink-0" />}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: LucideIcon;
  /** Read aloud, and shown as a tooltip by desktop browsers. */
  label: string;
  /** A filled background, for buttons that float over the map. */
  raised?: boolean;
}

export function IconButton({
  icon: Icon,
  label,
  raised,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-12 shrink-0 items-center justify-center rounded-full text-ink disabled:opacity-40',
        raised && 'border-(length:--stroke) border-line bg-surface shadow-card',
        className,
      )}
      {...props}
    >
      <Icon aria-hidden className="size-6" />
    </button>
  );
}
