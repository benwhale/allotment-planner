import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

type Variant = 'primary' | 'water' | 'secondary' | 'quiet' | 'destructive';

/** Pressing a block inks it, the same reversal that marks a choice. */
export const inkWhenPressed =
  'enabled:active:border-ink enabled:active:bg-ink enabled:active:text-ground';

/** What a mouse points at says that it can be pressed: a white block is washed, a filled one underlined. */
export const washedWhenPointedAt = 'enabled:hover:bg-wash';
const underlinedWhenPointedAt =
  'enabled:hover:underline decoration-(length:--stroke) underline-offset-4';

/** What cannot be pressed yet is dashed and empty. Nothing is faded. */
export const dashedWhenDisabled =
  'disabled:border-dashed disabled:border-control-line disabled:bg-surface disabled:text-ink-muted';

const looks: Record<Variant, string> = {
  primary: cn('border-leaf bg-leaf text-on-leaf', underlinedWhenPointedAt, dashedWhenDisabled),
  water: cn('border-water bg-water text-on-water', underlinedWhenPointedAt, dashedWhenDisabled),
  secondary: cn('border-control-line bg-surface text-ink', washedWhenPointedAt, dashedWhenDisabled),
  quiet:
    'border-transparent text-ink underline decoration-(length:--stroke) underline-offset-4 enabled:hover:bg-wash disabled:text-ink-muted disabled:no-underline',
  destructive: cn('border-alert bg-surface text-alert', washedWhenPointedAt, dashedWhenDisabled),
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  icon?: LucideIcon;
  /** Fills the width of its container. */
  block?: boolean;
  /** 64 px high with the icon above the word: the row of main actions on a sheet. */
  tall?: boolean;
  children: ReactNode;
}

/**
 * An action is a block, with its word inside it. Green is "do this", blue is water, and the rest
 * are outlined. Labels are verbs: "Water all", "Save a backup".
 */
export function Button({
  variant = 'primary',
  icon: Icon,
  block,
  tall,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center rounded-control border-(length:--stroke) font-semibold',
        // From the top, so that the icons of a row stand in line when one of its labels wraps.
        tall
          ? 'min-h-16 flex-col gap-1 px-2 py-1.5 text-small'
          : 'min-h-12 justify-center gap-2 px-4 text-body',
        looks[variant],
        inkWhenPressed,
        block && 'w-full',
        className,
      )}
      {...props}
    >
      {Icon && <Icon aria-hidden className="size-6 shrink-0" />}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: LucideIcon;
  /** Read aloud, and shown as a tooltip by desktop browsers. */
  label: string;
  /** A white block with an outline, for buttons that sit over the map or at the end of a row. */
  raised?: boolean;
  /** For one that is a switch. While it is on, it is ink reversed to white. */
  pressed?: boolean;
  /**
   * Stands under an icon that says too little by itself, in a block of the same size. One short word
   * that is in the label too, because somebody may say it to press the button.
   */
  word?: string;
}

export function IconButton({
  icon: Icon,
  label,
  raised,
  pressed,
  word,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control border-(length:--stroke)',
        // An icon by itself does not grow with the letters, which have better use for the room.
        word ? 'size-12' : 'size-[48px]',
        pressed
          ? 'border-control-line bg-ink text-ground'
          : cn(
              'text-ink',
              washedWhenPointedAt,
              raised ? 'border-control-line bg-surface' : 'border-transparent',
            ),
        word && 'flex-col text-label font-semibold',
        dashedWhenDisabled,
        inkWhenPressed,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden className={word ? 'size-5' : 'size-6'} />
      {word}
    </button>
  );
}
