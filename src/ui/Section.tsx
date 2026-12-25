import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** A titled block that opens and closes, as used in the bed sheet. It starts under an ink rule. */
export function Section({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <Collapsible.Root defaultOpen={defaultOpen} className="border-t-(length:--stroke) border-rule">
      <h3>
        <Collapsible.Trigger className="group flex min-h-14 w-full items-center justify-between gap-3 text-left text-lead">
          {title}
          <ChevronDown
            aria-hidden
            className="size-6 shrink-0 transition-[rotate] duration-200 group-data-panel-open:rotate-180"
          />
        </Collapsible.Trigger>
      </h3>
      {/* Clear of the focus ring round the title. */}
      <Collapsible.Panel className="pt-1 pb-4">{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}
