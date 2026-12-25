/** The addresses of the seed box, and the ways from it to a crop and to a bed. */
import { useNavigate } from 'react-router';
import type { Start } from '@/domain/schedule';
import type { SeedPacket } from '@/domain/types';

const within = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size > 0 ? `${path}?${query}` : path;
};

/** The seed box is a view of Plan. */
export const SEEDS = '/plan/seeds';

/** Its three questions: what is there, what can be sown from it, and what should be bought? */
export type Part = 'box' | 'sow' | 'replace';

interface Shown {
  part?: Part;
  /** The packet, or the line of the shopping list, that is open. */
  packet?: string | undefined;
  line?: string | undefined;
}

export const pathToSeeds = ({ part = 'box', packet, line }: Shown = {}) =>
  within(SEEDS, { show: part === 'box' ? undefined : part, packet, line });

/** What is known of a new packet so far. Without a crop, that is asked first. */
export interface Named {
  crop?: string | undefined;
  /** The name of the variety, whether or not the library knows it. */
  variety?: string | undefined;
}

export const pathToNewPacket = ({ crop, variety }: Named = {}) =>
  within('/seeds/new', { crop, variety });

export const pathToEditPacket = (packetId: string) => `/seeds/${encodeURIComponent(packetId)}/edit`;

type Kept = Pick<SeedPacket, 'cropId' | 'varietyId'>;

export const pathToCrop = ({ cropId, varietyId }: Kept, more: Record<string, string> = {}) =>
  within(`/crops/${encodeURIComponent(cropId)}`, { variety: varietyId, ...more });

/** The choice of a bed for what is in a packet, started as was said of it. Then comes the form. */
export const pathToPlant = (
  { id, ...kept }: Kept & Pick<SeedPacket, 'id'>,
  { method }: Pick<Start, 'method'>,
) => pathToCrop(kept, { do: 'plant', packet: id, method: method.id });

/** Goes back over pages that are done with. Where there are none before them, to `instead`. */
export function useLeave() {
  const navigate = useNavigate();
  return (pages: number, instead: string) => {
    // The router numbers the pages that it has shown, from 0.
    const { idx = 0 } = (window.history.state ?? {}) as { idx?: number };
    if (pages > 0 && idx >= pages) navigate(-pages);
    else navigate(instead, { replace: true });
  };
}
