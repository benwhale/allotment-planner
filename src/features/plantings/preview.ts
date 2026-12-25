/** What is being planted but not saved yet, for the map to show while the sheet is open. */
import { create } from 'zustand';
import { regionToWorld } from '@/domain/geometry';
import { setOut } from '@/domain/grow-list/plots';
import { withVariety } from '@/domain/schedule';
import type { Fit } from '@/domain/spacing';
import type { Bed, Planting, Shape } from '@/domain/types';
import type { PlantLook } from '@/map/types';
import type { Grown } from './model/grown';
import type { Companion } from './model/guests';
import { lookOf, toCome } from './model/looks';
import { type Among, lowFirst } from './model/mix';
import type { Proposal } from './model/propose';
import { cropLabel } from './model/words';

export interface Preview {
  looks: readonly PlantLook[];
  /** Outlines, in world centimetres. */
  outlines: readonly Shape[];
  /** The plantings that it stands for, when a plan is changed or moved. */
  instead: ReadonlySet<string>;
  /** What it grows among, which stays in sight. */
  among: ReadonlySet<string>;
  /** The first of those that is drawn over it, if any is. */
  below?: string | undefined;
}

interface PreviewState {
  preview: Preview | null;
  show(preview: Preview | null): void;
}

export const usePreview = create<PreviewState>((set) => ({
  preview: null,
  show: (preview) => set({ preview }),
}));

interface Around {
  /** The plantings that it takes the place of. */
  instead?: readonly Pick<Grown, 'row'>[] | undefined;
  /** What is planned among it in the same step, or goes along with it. */
  companions?: readonly Companion[] | undefined;
}

/** The proposal as it would stand in the bed, half grown, in place of what it changes. */
export function previewOf(
  { crop, variety, wish, sowings }: Proposal,
  bed: Pick<Bed, 'id' | 'shape'>,
  { instead = [], companions = [] }: Around = {},
): Preview {
  const { layout, support, among = [] } = wish;
  const grown = withVariety(crop, variety);
  const main = sowings.map(({ region, fit }, i) => {
    const row = { id: `preview-${i}`, region, layout, support, seed: i + 1, ...setOut(fit) };
    const spots = among.length > 0 ? spotsOf(fit) : undefined;
    return { crop, row, look: lookOf(row, grown, bed, toCome(grown), cropLabel(crop), spots) };
  });
  const beside = companions.map(({ grown: { crop, variety, row: stored }, fit }) => {
    const row = { ...stored, id: `preview-${stored.id}`, ...setOut(fit) };
    const grown = withVariety(crop, variety);
    const look = lookOf(row, grown, bed, toCome(grown), cropLabel(crop), spotsOf(fit));
    return { crop, row, look };
  });
  const replaced = [...instead, ...companions.map(({ grown }) => grown)];
  return {
    instead: new Set(replaced.map(({ row }) => row.id)),
    among: new Set(among.map(({ row }) => row.id)),
    below: main[0] && firstOver(main[0], among),
    looks: lowFirst([...main, ...beside]).map(({ look }) => look),
    outlines: sowings.map(({ region }) => (region ? regionToWorld(bed.shape, region) : bed.shape)),
  };
}

/** Where the plants stand round others. What is scattered is drawn as patches, wherever it is. */
const spotsOf = ({ pattern, positions }: Fit) => (pattern === 'scatter' ? undefined : positions);

/** The first of those that it grows among that hides it. */
function firstOver(
  one: Pick<Grown, 'crop'> & { row: Pick<Planting, 'id' | 'layout'> },
  among: Among | readonly [],
): string | undefined {
  const order = lowFirst([...among, one]);
  return order[order.indexOf(one) + 1]?.row.id;
}
