import { useSetting } from '@/db';
import { placeWords, settingOutLines } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { useDay } from './day';

/** For the moment with the seeds in hand: how deep, where the rows go and how far apart. */
export function SettingOutLines({ tasks }: { tasks: readonly Task[] }) {
  const { howTo, names } = useDay();
  const unit = useSetting('lengthUnit') === 'ft' ? 'in' : 'cm';
  const places = tasks.flatMap((task) => {
    const how = howTo(task);
    const lines = how ? settingOutLines(how, unit) : [];
    return lines.length > 0 ? [{ task, lines }] : [];
  });
  return places.map(({ task, lines }) => (
    <section key={task.key}>
      {places.length > 1 && <h3 className="text-small font-semibold">{placeWords(task, names)}</h3>}
      <dl className="divide-y divide-line">
        {lines.map(({ about, words }) => (
          <div key={about} className="flex min-h-10 items-baseline justify-between gap-4 py-2">
            <dt className="shrink-0">{about}</dt>
            <dd className="text-right font-semibold">{words}</dd>
          </div>
        ))}
      </dl>
    </section>
  ));
}
