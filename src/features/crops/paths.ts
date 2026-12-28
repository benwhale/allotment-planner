/** The addresses of the crop screens, and the way from them to a bed. */
import { useNavigate } from 'react-router';

const within = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size > 0 ? `${path}?${query}` : path;
};

export const CROPS = '/plan/crops';

/**
 * What is open on the page of a crop: a variety or its form (`variety`), the choice of a bed
 * (`plant`), when and how much of it to grow (`want`), or the same for a further lot (`another`). The seed box opens the choice of a bed
 * with the packet that the crop is to be started from (`packet`), and in which way (`method`).
 */
export interface CropDialog {
  variety?: string | undefined;
  do?: 'plant' | 'variety' | 'want' | 'another';
  /** The entry of the grow list that it is about. */
  item?: string | undefined;
}

export const pathToCrop = (cropId: string, { variety, do: action, item }: CropDialog = {}) =>
  within(`/crops/${encodeURIComponent(cropId)}`, { variety, do: action, item });

/** The form for a crop of the user's own, with what is known about it so far. */
export const pathToNewCrop = (name = '', like?: string) => within('/crops/new', { name, like });

export const pathToEditCrop = (cropId: string) => `/crops/${encodeURIComponent(cropId)}/edit`;

export const pathToProblem = (problemId: string) => `/problems/${encodeURIComponent(problemId)}`;

export const pathToBed = (bedId: string) => `/plot/bed/${encodeURIComponent(bedId)}`;

export const pathToPlanting = (plantingId: string) => `/planting/${encodeURIComponent(plantingId)}`;

/** A packet as the seed box shows it. */
export const pathToPacket = (packetId: string) => within('/plan/seeds', { packet: packetId });

/** The form for a packet of a variety, which is all that has to be known about it. */
export const pathToNewPacket = (cropId: string, varietyId: string) =>
  within('/seeds/new', { crop: cropId, variety: varietyId });

export const pathToTree = (treeId: string) => `/plot/tree/${encodeURIComponent(treeId)}`;

/**
 * The sheet of a bed with its planting form filled in: for a crop, with what the grow list knows
 * about it (`item`), a packet to start it from (`packet`) and the way to do that (`method`), or to
 * move a planting that is only planned (`planting`).
 */
export const pathToPlant = (
  bedId: string,
  cropId: string,
  {
    variety,
    item,
    packet,
    method,
    planting,
  }: {
    variety?: string | undefined;
    item?: string | undefined;
    packet?: string | undefined;
    method?: string | undefined;
    planting?: string | undefined;
  },
) =>
  within(pathToBed(bedId), { do: 'plant', crop: cropId, variety, item, packet, method, planting });

/**
 * The plot in the mode that puts crops in beds, on a season of the grow list. It can begin with
 * something in hand: an entry of the list (`item`), a planting that is only planned (`plan`), or
 * any crop (`crop`), with or without a variety.
 */
export const pathToSketch = (
  season: number,
  first: {
    item?: string | undefined;
    plan?: string | undefined;
    crop?: string | undefined;
    variety?: string | undefined;
  } = {},
) => within('/plot', { tool: 'sketch', season: `${season}`, ...first });

/** The screen on which the list of a season is filled quickly. */
export const pathToChoose = (season: number) => within('/plan/choose', { season: `${season}` });

/** A place in the plot and a time for everything on the grow list of a season, as a proposal. */
export const pathToDraft = (season: number) => within('/plan/draft', { season: `${season}` });

/** Goes back past pages about something that is gone. Where there are none before them, to `instead`. */
export function useLeave() {
  const navigate = useNavigate();
  return (pages: number, instead: string) => {
    // The router numbers the pages that it has shown, from 0.
    const { idx = 0 } = (window.history.state ?? {}) as { idx?: number };
    if (pages > 0 && idx >= pages) navigate(-pages);
    else navigate(instead, { replace: true });
  };
}
