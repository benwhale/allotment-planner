/** What a variety with a season of its own is grown for, in words. */
import { listOf } from '../reasons/format';
import { inMonths, spellsOf } from '../reasons/months';
import type { CropMethod, FrostDates, ISODate } from '../types';
import { bestWays, type CropChoice, firstStage, suitOf } from './crop';
import { usualMonths } from './wanted';
import { whichVariety } from './words';

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

/**
 * When a variety is best started, and after that when else it can be: 'Best sown in November.' and
 * 'You can also sow it from February to March.' Nothing for one that goes in whenever its crop does.
 */
export function bestTimes(
  { crop, variety }: Growing,
  frost: FrostDates,
  today: ISODate,
): readonly [best: string, others?: string] | null {
  if (!variety?.methods) return null;
  const say = (ways: readonly CropMethod[], [sow, plant]: readonly [string, string]) => {
    const isPlanted = (way: CropMethod) => firstStage(way) === 'plantOut';
    const partOf = (doing: string, part: readonly CropMethod[]) => {
      const months = part.flatMap((method) => usualMonths({ crop, variety, method }, frost, today));
      return part.length > 0 ? [`${doing} ${listOf(spellsOf(months).map(inMonths), 'and')}`] : [];
    };
    const [planted, sown] = [ways.filter(isPlanted), ways.filter((way) => !isPlanted(way))];
    return listOf([...partOf(plant, planted), ...partOf(sow, sown)], 'or');
  };
  const best = `Best ${say(bestWays({ crop, variety }), ['sown', 'planted'])}.`;
  const others = crop.methods.filter((way) => suitOf(variety, way) === 'second-best');
  return others.length > 0
    ? [best, `You can also ${say(others, ['sow it', 'plant it'])}.`]
    : [best];
}

/**
 * What to say beside the choice of a variety for this way of growing: when the one that is chosen is
 * best started, or which ones to look for while none is.
 */
export function varietyHint(
  { crop, variety, method }: CropChoice,
  frost: FrostDates,
  today: ISODate,
): string | null {
  if (!variety) return whichVariety(crop, method);
  return bestTimes({ crop, variety }, frost, today)?.join(' ') ?? null;
}
