/** The layer "Sun": how much of it each bed gets, or where the shadows fall at one time of day. */
import { useId, useMemo } from 'react';
import { aboutHours, type Shadow, shadowsAt, sunLevel } from '@/domain/influences';
import type { Bed, Plot } from '@/domain/types';
import { paintBed, type Scene, type SceneNode } from '@/map';
import { midMonth, useSunChoice } from './choice';
import { sunOnBeds } from './hours';

export const sunInks = {
  full: 'var(--sun-full)',
  part: 'var(--sun-part)',
  shade: 'var(--sun-shade)',
} as const;

export function useSunNodes(scene: Scene): readonly SceneNode[] {
  const { month, hour } = useSunChoice();
  const { layout, nodes } = scene;
  return useMemo(
    () =>
      hour === null
        ? hoursOnBeds({ layout, nodes }, month)
        : [
            ...shadowsOnPlot(layout, month, hour),
            ...layout.beds.flatMap((bed) => plateOf(bed, nodes)),
          ],
    [layout, nodes, month, hour],
  );
}

type Drawn = Pick<Scene, 'layout' | 'nodes'>;

/** Each bed in the colour of its sun, with the hours on its plate. */
const hoursOnBeds = ({ layout, nodes }: Drawn, month: number) =>
  layout.beds.flatMap((bed): SceneNode[] => {
    const { hours = 0 } = sunOnBeds(layout, month).get(bed.id) ?? {};
    const spoken = `${aboutHours(hours)} of sun`;
    return [
      paintBed(bed, sunInks[sunLevel(hours)]),
      ...plateOf(bed, nodes).map(({ short: _, ...plate }) => ({
        ...plate,
        text: `${Math.round(hours)} h`,
        spoken,
      })),
    ];
  });

/** The name on a bed, without the state of its water, which this layer is not about. */
const plateOf = ({ id }: Bed, nodes: Scene['nodes']) =>
  nodes.flatMap((node) => {
    if (node.key !== `bed:${id}:label` || node.type !== 'label') return [];
    const { moisture: _, ...plate } = node;
    return [plate];
  });

/** A thing that stops less than this much of the sun has a thin shadow: glass, or bare branches. */
const DENSE = 0.5;

/** They lie on the ground and on the beds, and under all that stands there. */
function shadowsOnPlot(layout: Scene['layout'], month: number, hour: number): SceneNode[] {
  const shadows = shadowsAt(layout, midMonth(month), hour) ?? [];
  const [dense, thin] = [true, false].map((isDense) =>
    shadows.filter((s) => s.opacity >= DENSE === isDense),
  ) as [Shadow[], Shadow[]];
  return [
    {
      key: 'sun:shadows',
      band: 'beds',
      type: 'custom',
      content: <Shadows plot={layout.plot} dense={pathOf(dense)} thin={pathOf(thin)} />,
    },
  ];
}

const pathOf = (shadows: readonly Shadow[]): string =>
  shadows
    .flatMap((s) => s.outlines)
    .map((ring) => `M${ring.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join('L')}Z`)
    .join('');

/** Two flat tones, which end at the edge of the plot, as the plan does. */
function Shadows({ plot, dense, thin }: { plot: Plot; dense: string; thin: string }) {
  const clip = useId();
  return (
    <g clipPath={`url(#${clip})`} fill="var(--map-shadow)">
      <clipPath id={clip}>
        <path d={`M0 0H${plot.widthCm}V${plot.heightCm}H0Z`} />
      </clipPath>
      <path d={thin} opacity={0.4} />
      <path d={dense} />
    </g>
  );
}
