import { cropNoun } from '../schedule';
import type { Crop, RotationGroup } from '../types';
import { type CropLookup, countsAs, cropsOf } from './groups';
import type { SoilDisease } from './history';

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

/** What a disease catches: whole groups, and crops of the others by themselves. */
export function hostsOf(
  { groups, affects }: Pick<SoilDisease, 'groups' | 'affects'>,
  crops: CropLookup,
): { groups: RotationGroup[]; crops: Crop[] } {
  const whole = typedKeys(groups).filter((group) => groups[group] === 'all');
  return {
    groups: whole,
    crops: affects.flatMap((id) => {
      const crop = crops(id);
      return crop && !whole.includes(countsAs(crop)) ? crop : [];
    }),
  };
}

/** 'the onion family and chives' */
export function hostWords(disease: SoilDisease, crops: CropLookup): string {
  const hosts = hostsOf(disease, crops);
  return list.format([...new Set([...hosts.groups.map(cropsOf), ...hosts.crops.map(cropNoun)])]);
}

/** What a disease in the soil means for a season. It follows its name: 'Clubroot', 'found here…' */
export function diseaseWords(disease: SoilDisease, season: number, crops: CropLookup): string {
  const { seenYear, avoidUntilYear, persistsUntilYear } = disease;
  const hosts = hostWords(disease, crops);
  const found = `found here in ${seenYear}.`;
  const lasts = `can stay in the soil until ${persistsUntilYear}`;
  return season < avoidUntilYear
    ? `${found} Keep ${hosts} out until ${avoidUntilYear}. It ${lasts}.`
    : `${found} It ${lasts}, so another bed is safer for ${hosts}.`;
}

const typedKeys = <K extends string>(record: Partial<Record<K, unknown>>) =>
  Object.keys(record) as K[];
