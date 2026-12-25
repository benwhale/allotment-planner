import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { cropOf, forecastInShort } from '@/domain/forecast';
import { expectationOf, isInBed } from '@/domain/schedule';
import { useForecasts } from '@/services/forecast';
import { Loading } from '@/ui/EmptyState';
import { Section } from '@/ui/Section';
import { idOf, titleOf, type Watched } from './data';
import { ObserveForm } from './ObserveForm';
import { NO_KIND } from './Sections';

/** What is growing in a bed or stands as a tree, to say how far each has come. */
export function ObserveAction({ target }: SheetProps & { onDone: () => void }) {
  const all = useForecasts();
  const today = useToday();
  if (!all) return <Loading />;
  const here: Watched[] =
    target.kind === 'tree'
      ? all.trees.filter(({ tree }) => tree.id === target.id)
      : all.plantings.filter(
          ({ planting, ctx, forecast }) =>
            planting.bedId === target.id && forecast && isInBed(expectationOf(planting, ctx)),
        );
  const [only] = here;
  if (!only) {
    return (
      <p>
        {target.kind === 'tree' ? NO_KIND : 'Nothing is growing here yet that will be harvested.'}
      </p>
    );
  }
  if (here.length === 1) return <OneOf one={only} today={today} />;
  return (
    <div>
      {here.map((one, i) => (
        <Section key={idOf(one)} title={titleOf(one)} defaultOpen={i === 0}>
          <OneOf one={one} today={today} />
        </Section>
      ))}
    </div>
  );
}

function OneOf({ one, today }: { one: Watched; today: string }) {
  return (
    <div className="flex flex-col gap-3">
      {one.forecast && <p>{forecastInShort(one.forecast, cropOf(one), today)}</p>}
      <ObserveForm one={one} />
    </div>
  );
}
