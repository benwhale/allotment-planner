import { firstStage, harvestWords, STAGES, stageWords } from '@/domain/schedule';
import type { ISODate, StageKey } from '@/domain/types';
import type { Proposal, Sowing } from '../model/propose';
import { dayWords, windowWords } from '../model/words';

/** The dates that follow from each other: sow, harden off, plant out, pick. */
export function DateChain({ proposal, today }: { proposal: Proposal; today: ISODate }) {
  const { sowings } = proposal;
  const [first] = sowings;
  if (!first) return null;
  return sowings.length > 1 ? (
    <SeriesDates proposal={proposal} today={today} />
  ) : (
    <Dates proposal={proposal} sowing={first} today={today} />
  );
}

/** From the first picking to the last one, or until it is cleared. */
function harvestSeason({ plan: { firstHarvest, lastHarvest } }: Sowing, today: ISODate) {
  if (!firstHarvest) return undefined;
  const season = { from: firstHarvest.from, to: (lastHarvest ?? firstHarvest).to };
  return windowWords('firstHarvest', season, today);
}

function Dates({
  proposal: { crop, wish },
  sowing,
  today,
}: {
  proposal: Proposal;
  sowing: Sowing;
  today: ISODate;
}) {
  const { plan, actual } = sowing;
  const rows = STAGES.flatMap((stage): [StageKey, string, string][] => {
    const when = plan[stage];
    const words = stageWords(stage, crop, wish.method);
    const done = actual[stage];
    if (done) return [[stage, words.done, dayWords(done, today)]];
    if (!when || stage === 'lastHarvest' || (stage === 'clear' && plan.firstHarvest)) return [];
    if (stage !== 'firstHarvest') return [[stage, words.todo, windowWords(stage, when, today)]];
    return [[stage, harvestWords(crop).verb, `About ${harvestSeason(sowing, today)}`]];
  });
  return (
    <dl className="divide-y divide-line">
      {rows.map(([stage, label, when]) => (
        <div key={stage} className="flex min-h-10 items-center justify-between gap-4">
          <dt>{label}</dt>
          <dd className="text-right font-semibold">{when}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Repeat sowings side by side: when each is sown, and when it is picked. */
function SeriesDates({
  proposal: { crop, wish, sowings },
  today,
}: {
  proposal: Proposal;
  today: ISODate;
}) {
  const start = firstStage(wish.method);
  return (
    <table className="w-full text-left">
      <thead className="text-small">
        <tr className="border-b border-line">
          <th className="h-10 pr-4 font-semibold">{stageWords(start, crop, wish.method).todo}</th>
          <th className="h-10 text-right font-semibold">{harvestWords(crop).verb}, about</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {sowings.map((sowing) => {
          const when = sowing.plan[start];
          return (
            <tr key={sowing.from}>
              <td className="h-10 pr-4">{when && windowWords(start, when, today)}</td>
              <td className="h-10 text-right">{harvestSeason(sowing, today)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
