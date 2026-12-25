/** The last dates of a short season: from when on something is no longer going to come to anything. */
import { addDays } from '../dates';
import { cropNoun, expectationOf, frostUnderCover, withVariety } from '../schedule';
import { isInBed } from '../schedule/reflow';
import { frostOr } from '../schedule/resolve';
import type { Task } from '../types';
import type { Foreseen } from './plot';

/** Fruit that sets a week or two later than this may just make it in a warm autumn. */
const DAYS_TO_DO_IT = 14;

/**
 * Winter squashes and pumpkins have to be ripe before the first frost, or they do not keep. So there
 * is a last day for new fruit, and what sets later takes from the rest. For tomatoes the crop file
 * has a job of its own, to stop them at four trusses. Late sweetcorn has none, because nothing that
 * anyone could do would help it on.
 */
export function seasonGuards(plantings: readonly Foreseen[]): Task[] {
  return plantings.flatMap(({ planting, ctx, cover, signs }): Task[] => {
    const { crop, variety, today } = ctx;
    const { hardiness, harvest, milestones = [] } = withVariety(crop, variety);
    const ripens = milestones.find(({ key }) => key === 'fruit-set')?.daysToFirstHarvest;
    if (hardiness !== 'tender' || harvest.style !== 'store' || !ripens) return [];
    const { failed, actual, bedId } = planting;
    const isOver = failed || actual.clear || actual.lastHarvest;
    if (isOver || signs.harvests.some((h) => h.final) || !isInBed(expectationOf(planting, ctx))) {
      return [];
    }
    const { firstMedian } = frostUnderCover(frostOr(ctx.frost, today), cover);
    const from = addDays(firstMedian, -ripens[1]);
    const to = addDays(from, DAYS_TO_DO_IT);
    if (today > to) return [];
    return [
      {
        key: `${planting.id}:last-fruit`,
        kind: 'care',
        title: `Take new flowers and small fruit off the ${cropNoun(crop)}`,
        window: { from, to },
        plantingId: planting.id,
        ...(bedId && { bedId }),
        reasons: [
          { kind: 'ends-with', what: 'frost', date: firstMedian },
          {
            kind: 'text',
            text: 'What sets now will not ripen in time, and the rest will do better',
          },
        ],
      },
    ];
  });
}
