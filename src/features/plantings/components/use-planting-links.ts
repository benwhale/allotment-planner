import { useLocation, useNavigate } from 'react-router';
import type { Grown } from '../model/grown';

/** Kept with a page of a planting that was opened from the sheet of its bed. */
interface FromBed {
  isFromBed?: boolean;
}

export const pathToBed = (bedId: string | null) =>
  bedId ? `/plot/bed/${encodeURIComponent(bedId)}` : '/plot';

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
    /** When the planting is not there any more. */
    leave: (bedId: string | null) =>
      isFromBed ? navigate(-1) : navigate(pathToBed(bedId), { replace: true }),
  };
}
