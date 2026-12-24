import { cn } from '@/ui/cn';
import { sourcesOf } from '../model/sources';

/** Who the figures were checked against, with links to the pages. */
export function Sources({ pages }: { pages: readonly string[] }) {
  if (pages.length === 0) return null;
  return (
    <div>
      <p>Checked against:</p>
      <ul>
        {sourcesOf(pages).map(({ name, pages: those }) => (
          <li key={name} className="flex flex-wrap">
            {those.map((page, i) => (
              <a
                key={page}
                href={page}
                target="_blank"
                rel="noreferrer"
                aria-label={i > 0 ? `${name}, page ${i + 1}` : undefined}
                className={cn(
                  'inline-flex min-h-12 min-w-12 items-center font-semibold text-leaf underline underline-offset-4',
                  i > 0 && 'justify-center',
                )}
              >
                {i === 0 ? name : i + 1}
              </a>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
