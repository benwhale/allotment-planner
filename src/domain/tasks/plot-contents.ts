/** What a plot has that asks for upkeep, in the words that go into the title of a job. */
import type { JobNeed } from '../../data/tables/general-jobs';
import { ledgerFor } from '../condition';
import { dateInZone, yearOf } from '../dates';
import { areaWords, nameOf, structureWords } from '../names';
import { small } from '../reasons';
import { groundUseOn } from '../rotation';
import { cropNoun, isPerennial, statusOf, withVariety } from '../schedule';
import { replaceList } from '../seeds';
import { wayToShare } from '../sharing';
import { supportOf } from '../spacing';
import type {
  Area,
  Bed,
  Crop,
  DateWindow,
  GrowItem,
  ISODate,
  Plot,
  SeedPacket,
  Structure,
  Support,
  TaskState,
} from '../types';
import { type Placed, type PlotOutlook, type PlotRecords, placePlantings } from './gather';

/** Everything on the plot that a general job can be about. */
export interface PlotContents extends Omit<PlotRecords, 'customTasks'> {
  plot: Pick<Plot, 'ground' | 'defaults' | 'createdAt'>;
  areas: readonly Area[];
  structures: readonly Structure[];
  seedPackets: readonly SeedPacket[];
  growItems: readonly GrowItem[];
  taskStates: readonly TaskState[];
}

/** The plot in the season of a job, which is open. */
export interface InSeason {
  records: PlotContents;
  outlook: PlotOutlook;
  season: DateWindow;
}

const unique = (words: readonly string[]): string[] => [...new Set(words)];

type StructureKind = Structure['kind'];

/** 'shed', and 'cold frames' for several of them. A bed can be in a greenhouse that is not drawn. */
const structuresOf =
  (...kinds: StructureKind[]) =>
  ({ records }: InSeason): string[] =>
    kinds.flatMap((kind) => {
      const count = records.structures.filter((structure) => structure.kind === kind).length;
      const noun = small(structureWords[kind]);
      if (count > 1) return `${noun}s`;
      return count === 1 || records.beds.some((bed) => bed.cover === kind) ? noun : [];
    });

const areasOf =
  (kind: Area['kind']) =>
  ({ records }: InSeason): string[] => {
    const count = records.areas.filter((area) => area.kind === kind).length;
    const noun = small(areaWords[kind]);
    return count > 1 ? [`${noun}s`] : count === 1 ? [noun] : [];
  };

/** For what the title does not have to name. */
const word = (name: string, isThere: boolean): string[] => (isThere ? [name] : []);

const annualBeds = ({ beds }: PlotContents): Bed[] => beds.filter((bed) => bed.use === 'annual');

/** The beds for annual crops that have had no compost or manure since the summer. */
export function bareBeds({ records, outlook, season }: InSeason): Bed[] {
  const since = `${yearOf(season.from)}-08-01`;
  return annualBeds(records).filter(
    (bed) =>
      !ledgerFor(bed.id, records.amendments, outlook.today).some(
        ({ date, kind, mulch }) =>
          date >= since && (kind === 'compost' || kind === 'manure' || mulch === 'compost'),
      ),
  );
}

/** Brassicas that pigeons go for, which are the ones that stand all winter, and a fruit cage. */
function nettedInWinter({ records, outlook: { library, today } }: InSeason): string[] {
  const isNetted = (crop: Crop) =>
    crop.rotationGroup === 'brassica' && crop.protection.some(({ type }) => type === 'netting');
  const brassicas = unique(
    records.plantings.flatMap((planting) => {
      const crop = library.crop(planting.cropId);
      if (!crop || planting.failed || !isNetted(crop)) return [];
      return groundUseOn(today, planting, crop).state === 'in' ? cropNoun(crop) : [];
    }),
  );
  const hasCage = records.structures.some(({ kind }) => kind === 'fruitcage');
  return [...(brassicas.length > 2 ? ['brassicas'] : brassicas), ...word('soft fruit', hasCage)];
}

/** From here on what is picked can still be there in winter: garlic in July, and apples in October. */
const storingFrom = (season: DateWindow): ISODate => `${yearOf(season.from)}-07-01`;

const wasPicked = ({ planting, ctx }: Placed): boolean =>
  ['harvesting', 'cleared'].includes(statusOf(planting, ctx.today, ctx.crop, ctx.variety));

/** What was picked this year and keeps. */
function inStore({ records, outlook, season }: InSeason): string[] {
  const keeps = (crop: Crop) => crop.harvest.style === 'store';
  const crops = placePlantings(records, outlook)
    .filter((placed) => placed.planting.seasonYear === yearOf(season.from) && wasPicked(placed))
    .map(({ ctx }) => ctx.crop);
  const picked = new Set(
    records.harvests.filter(({ date }) => date >= storingFrom(season)).map((h) => h.treeId),
  );
  const fruit = records.trees
    .filter((tree) => picked.has(tree.id))
    .flatMap((tree) => outlook.library.crop(tree.cropId ?? '') ?? []);
  const known = unique([...crops, ...fruit].filter(keeps).map(cropNoun));
  // Whoever started with the app after the harvest had no chance to say what there was.
  const isNew = dateInZone(records.plot.createdAt) > storingFrom(season);
  return known.length > 0 || !isNew ? known : ['crops'];
}

/** What can be taken down for the winter. Wires, arches and what is not the crop's own stay up. */
const TAKEN_DOWN: Partial<Record<Support, string>> = {
  wigwam: 'canes',
  'double-row': 'canes',
  canes: 'canes',
  'stakes-and-string': 'canes',
  net: 'nets',
  cage: 'cages',
};

/** What held up the annual crops of this year. */
function supports({ records, outlook, season }: InSeason): string[] {
  const byId = new Map(records.plantings.map((planting) => [planting.id, planting]));
  const climbs = ({ hostId = '', layout }: Placed['planting'], crop: Crop) => {
    const host = outlook.library.crop(byId.get(hostId)?.cropId ?? '');
    return host !== undefined && wayToShare(host, crop, layout) === 'climbs';
  };
  return unique(
    placePlantings(records, outlook).flatMap(({ planting, ctx }) => {
      const crop = withVariety(ctx.crop, ctx.variety);
      const status = statusOf(planting, ctx.today, crop, ctx.variety);
      const isOfThisYear = planting.seasonYear === yearOf(season.from) && !isPerennial(crop);
      if (!isOfThisYear || status === 'planned' || status === 'failed') return [];
      return TAKEN_DOWN[supportOf(planting, crop, climbs(planting, crop))] ?? [];
    }),
  );
}

/** Nothing in the box, and nothing planned either, or the seed box says itself what to buy. */
function lacksSeed({ records, outlook: { library, frost, today } }: InSeason): boolean {
  if (records.seedPackets.length > 0) return false;
  const box = { ...records, packets: records.seedPackets, crops: library.crop, frost, today };
  return replaceList(box).length === 0;
}

const isGrass = ({ kind, surface }: Area) => kind === 'grass' || surface === 'grass';
/** As the map draws it, where nobody has said what a path is made of. */
const isWoodchipPath = ({ kind, surface = 'woodchip' }: Area) =>
  kind === 'path' && surface === 'woodchip';

const finders: Record<JobNeed, (at: InSeason) => string[]> = {
  'annual-bed': ({ records }) => annualBeds(records).map(nameOf),
  'bare-bed': (at) => bareBeds(at).map(nameOf),
  building: structuresOf('shed', 'greenhouse', 'polytunnel', 'coldframe'),
  butt: structuresOf('waterbutt'),
  compost: structuresOf('compost'),
  'empty-seed-box': (at) => word('seed', lacksSeed(at)),
  grass: ({ records: { plot, areas } }) =>
    word('grass', plot.ground === 'grass' || areas.some(isGrass)),
  greenhouse: structuresOf('greenhouse', 'polytunnel'),
  hedge: areasOf('hedge'),
  hose: ({ records: { plot, structures } }) =>
    word(
      'hose',
      plot.defaults.wateringMethod !== 'can' || structures.some(({ kind }) => kind === 'tap'),
    ),
  pond: areasOf('pond'),
  'stored-crop': inStore,
  support: supports,
  'timber-bed': ({ records }) => records.beds.filter((bed) => bed.edging === 'timber').map(nameOf),
  'under-cover': structuresOf('greenhouse', 'polytunnel', 'coldframe'),
  'winter-net': nettedInWinter,
  woodchip: ({ records: { plot, areas } }) =>
    word('woodchip', plot.ground === 'woodchip' || areas.some(isWoodchipPath)),
};

/** What the plot has of what a job needs, in words. Empty when it has none. */
export const foundFor = (need: JobNeed, at: InSeason): string[] => finders[need](at);
