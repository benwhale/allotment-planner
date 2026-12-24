/** The addresses of the crop screens, and the way from them to a bed. */
import { useNavigate } from 'react-router';

const within = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size > 0 ? `${path}?${query}` : path;
};

export const CROPS = '/plan/crops';

/** What is open on the page of a crop: a variety, or the choice of a bed, or the form of a variety. */
export interface CropDialog {
  variety?: string | undefined;
  do?: 'plant' | 'variety';
}

export const pathToCrop = (cropId: string, { variety, do: action }: CropDialog = {}) =>
  within(`/crops/${encodeURIComponent(cropId)}`, { variety, do: action });

/** The form for a crop of the user's own, with what is known about it so far. */
export const pathToNewCrop = (name = '', like?: string) => within('/crops/new', { name, like });

export const pathToEditCrop = (cropId: string) => `/crops/${encodeURIComponent(cropId)}/edit`;

export const pathToProblem = (problemId: string) => `/problems/${encodeURIComponent(problemId)}`;

export const pathToBed = (bedId: string) => `/plot/bed/${encodeURIComponent(bedId)}`;

/** The sheet of a bed with its planting form filled in. */
export const pathToPlant = (bedId: string, cropId: string, varietyId?: string) =>
  within(pathToBed(bedId), {
    do: 'plant',
    crop: cropId,
    variety: varietyId,
  });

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
