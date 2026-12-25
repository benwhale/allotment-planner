import { useLocation, useNavigate } from 'react-router';
import type { Planting } from '@/domain/types';
import type { Grown } from '../model/grown';

/** Kept with a page of a planting that was opened from the sheet of its bed. */
interface FromBed {
  isFromBed?: boolean;
}

/** A question of the form that it can open at. */
export type FormPlace = 'support';

export const pathToBed = (bedId: string | null) =>
  bedId ? `/plot/bed/${encodeURIComponent(bedId)}` : '/plot';

/** The views of Plan that belong to the crop library and to the seed box. */
const GROW_LIST = '/plan/list';
const SEEDS = '/plan/seeds';

const about = ({ id, cropId }: Pick<Planting, 'id' | 'cropId'>) =>
  new URLSearchParams({ do: 'plant', crop: cropId, planting: id });

/** Ways between a bed and the plantings in it. Back always leads to somewhere in the app. */
export function usePlantingLinks() {
  const navigate = useNavigate();
  const { state, key } = useLocation();
  const { isFromBed = false } = (state ?? {}) as FromBed;
  const pathTo = ({ row }: Grown) => `/planting/${encodeURIComponent(row.id)}`;
  return {
    /** From the sheet of its bed. */
    open: (grown: Grown) => navigate(pathTo(grown), { state: { isFromBed: true } }),
    /** From one sowing to another, which take each other's place on the way back. */
    openInstead: (grown: Grown) =>
      navigate(pathTo(grown), { state: { isFromBed }, replace: key !== 'default' }),
    showBed: (bedId: string) => (isFromBed ? navigate(-1) : navigate(pathToBed(bedId))),
    showList: (season: number) => navigate(`${GROW_LIST}?season=${season}`),
    showPacket: (packetId: string) => navigate(`${SEEDS}?packet=${encodeURIComponent(packetId)}`),
    /** The form that it was planned with, over its bed, from its first question or from another. */
    changePlan: ({ row }: Grown, at?: FormPlace) => {
      const params = about(row);
      if (at) params.set('at', at);
      navigate(`${pathToBed(row.bedId)}?${params}`);
    },
    /** Where in its bed it stands, on the map. */
    changeSpace: ({ row }: Grown) => {
      const params = new URLSearchParams({ do: 'plant', space: row.id });
      navigate(`${pathToBed(row.bedId)}?${params}`);
    },
    /** The choice of what is to grow among it, over its bed. */
    growAmong: ({ row }: Grown) => {
      const params = new URLSearchParams({ do: 'plant', with: row.id });
      navigate(`${pathToBed(row.bedId)}?${params}`);
    },
    /** The choice of a bed belongs to the crop library as well. */
    chooseBed: ({ row }: Grown) =>
      navigate(`/crops/${encodeURIComponent(row.cropId)}?${about(row)}`),
    /** When the planting is not there any more. */
    leave: (bedId: string | null) =>
      isFromBed ? navigate(-1) : navigate(pathToBed(bedId), { replace: true }),
  };
}
