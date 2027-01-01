/** The addresses that the draft leads to. */
const id = encodeURIComponent;

export const pathToDraft = (season: number) => `/plan/draft?season=${season}`;
/** The draft with one of its crops open. */
export const pathToDrafted = (season: number, itemId: string) =>
  `${pathToDraft(season)}&crop=${id(itemId)}`;
/** What to grow, and how much of it. */
export const pathToChoose = (season: number) => `/plan/choose?season=${season}`;
export const pathToNewCrop = (name: string) => `/crops/new?name=${id(name)}`;
export const pathToCrop = (cropId: string) => `/crops/${id(cropId)}`;
export const YEAR = '/plan';
/** What grew in every bed before the app. */
export const BEFORE = '/plan/before';
export const GROW_LIST = '/plan/list';
export const CROPS = '/plan/crops';
export const SEEDS = '/plan/seeds';
/** What to replace in the seed box, by the plan. */
export const SEEDS_TO_GET = '/plan/seeds?show=replace';
export const PLOT = '/plot';
export const pathToBed = (bedId: string) => `/plot/bed/${id(bedId)}`;
export const pathToPlanting = (plantingId: string) => `/planting/${id(plantingId)}`;
/** When, how and in which variety a crop on the grow list is to be grown. */
export const pathToWish = (cropId: string, itemId: string) =>
  `/crops/${id(cropId)}?do=want&item=${id(itemId)}`;
/** The beds for a crop on the grow list, to put it in one for good. */
export const pathToBeds = (cropId: string, itemId: string) =>
  `/crops/${id(cropId)}?do=plant&item=${id(itemId)}`;
export const pathToSketch = (season: number) => `/plot?tool=sketch&season=${season}`;
