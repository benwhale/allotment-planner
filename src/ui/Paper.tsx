import type { ReactNode } from 'react';
import { cn } from './cn';
import { tickSquare } from './TickBox';

/**
 * A page to print, as it is on the screen. It is black on white in every theme, and on paper it is
 * all that comes out: the rest of the app stays behind (index.css). On A4 its sections stand in two
 * columns, with the picture beside the title.
 */
export function Paper({
  title,
  detail,
  picture,
  foot,
  children,
}: {
  title: string;
  detail?: ReactNode;
  /** A drawing. How large it is is up to the paper. */
  picture?: ReactNode;
  foot?: ReactNode;
  /** `PaperSection`s. */
  children: ReactNode;
}) {
  return (
    <article
      data-paper
      data-theme="sun"
      aria-label={title}
      className="border-(length:--stroke) border-rule bg-surface p-4 text-ink print:border-0 print:p-0"
    >
      <header className="mb-4 flex flex-col gap-3 print:mb-2 print:flex-row print:items-start print:justify-between print:gap-6">
        <div className="min-w-0">
          <h2 className="text-title">{title}</h2>
          {detail && <p className="mt-1 text-small">{detail}</p>}
        </div>
        {picture && (
          <div className="max-w-md print:shrink-0 [&_svg]:h-auto [&_svg]:w-full print:[&_svg]:max-h-[48mm] print:[&_svg]:w-auto print:[&_svg]:max-w-[80mm]">
            {picture}
          </div>
        )}
      </header>
      <div className="flex flex-col gap-4 print:block print:columns-2 print:gap-x-8">
        {children}
      </div>
      {foot && <footer className="mt-4 text-small print:mt-3">{foot}</footer>}
    </article>
  );
}

/** The lines under one heading. On paper they stay together, unless there is a whole column of them. */
export function PaperSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="print:mb-2 print:break-inside-avoid">
      <h3 className="border-t-(length:--stroke) border-rule pt-1 text-lead print:pt-0.5 print:text-body">
        {title}
      </h3>
      <ul aria-label={title}>{children}</ul>
    </section>
  );
}

/** Something to do, with a box to tick with a pencil and a line to write on. */
export function PaperRow({
  title,
  aside,
  notes = [],
  hasLine = true,
}: {
  title: string;
  /** By when. */
  aside?: string;
  /** What to know while doing it, such as how deep. Each starts a line of its own, and is not bold. */
  notes?: readonly string[];
  /** Without it, twice as much goes on a page. */
  hasLine?: boolean;
}) {
  return (
    <li className="flex break-inside-avoid gap-2.5 pt-2 print:pt-1">
      <span aria-hidden className={cn(tickSquare, 'print:size-[18px]')} />
      <span className="min-w-0 flex-1">
        <span className="block text-small print:text-label">
          <span className="font-semibold">{title}</span>
          {aside && (
            <>
              , <span className="whitespace-nowrap">{aside}</span>
            </>
          )}
        </span>
        {notes.map((note) => (
          <span key={note} className="block text-small print:text-label print:font-normal">
            {note}
          </span>
        ))}
        {hasLine && <span aria-hidden className="block h-6 border-b border-line print:h-[18px]" />}
      </span>
    </li>
  );
}
