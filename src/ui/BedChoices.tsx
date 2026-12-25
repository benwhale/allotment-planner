import type { ReactNode } from 'react';
import type { BedChoice, Suits } from '../domain/grow-list/beds';
import { BedReasons } from './BedReasons';
import { List, ListRow } from './Card';
import { More } from './More';

/**
 * The beds that a crop could go in, each with its reasons, under how well they suit it. The ones
 * that are better left wait behind a button, unless there is nothing else.
 */
export function BedChoices({
  choices,
  onPick,
}: {
  /** The best first. */
  choices: readonly BedChoice[];
  onPick: (choice: BedChoice) => void;
}) {
  const rows = (suits: Suits) =>
    choices
      .filter((choice) => choice.suits === suits)
      .map((choice) => (
        <ListRow
          key={choice.bed.id}
          title={choice.bed.name}
          detail={<BedReasons choice={choice} />}
          onSelect={() => onPick(choice)}
        />
      ));
  const [good, possible, poor] = [rows('good'), rows('possible'), rows('poor')];
  const isAnyGood = good.length + possible.length > 0;
  return (
    <div className="flex flex-col gap-4">
      <Group title="Good places">{good}</Group>
      <Group title="Could work">{possible}</Group>
      {isAnyGood && poor.length > 0 ? (
        <More label={`Show ${poor.length} that are better left`}>
          <Group title="Better not">{poor}</Group>
        </More>
      ) : (
        <Group title="Better not">{poor}</Group>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <section>
      <h3 className="border-t-(length:--stroke) border-rule pt-3 pb-1 font-display text-lead">
        {title}
      </h3>
      <List label={title}>{children}</List>
    </section>
  );
}
