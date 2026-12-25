import { cropsOf } from '@/domain/rotation';
import { cropNoun } from '@/domain/schedule';
import type { Crop, RotationGroup } from '@/domain/types';

const list = new Intl.ListFormat('en-GB');

/** 'carrots and hearting lettuce' */
export const nounList = (crops: readonly Pick<Crop, 'name'>[]): string =>
  list.format([...new Set(crops.map(cropNoun))]);

/** Where the groups that were a main crop here lately do better. It is a wish, and never a rule. */
export function waitingWords(
  waiting: readonly { group: RotationGroup; backIn: number; hereIn?: number }[],
): string[] {
  const gone = waiting.filter(({ hereIn }) => hereIn === undefined);
  const until = gone.map(({ group, backIn }) => `${cropsOf(group)} until ${backIn}`).join(', ');
  return [
    ...(until ? [`If you have the choice, grow these in another bed for now: ${until}.`] : []),
    ...waiting.flatMap(({ group, backIn, hereIn }) =>
      hereIn === undefined
        ? []
        : `This bed has ${cropsOf(group)} in ${hereIn}. More of them can go beside those, and after that another bed is better for them until ${backIn}.`,
    ),
  ];
}
