import type { ReactNode } from 'react';

/** One of the questions of a form, under a rule of its own. */
export function FormPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t-(length:--stroke) border-rule pt-3">
      <h4 className="font-display text-lead">{title}</h4>
      {children}
    </section>
  );
}
