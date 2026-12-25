/** The layer "Sun": how much of it each bed gets, or where the shadows fall at one time of day. */
import { useId, useMemo } from 'react';
import {
  aboutHours,
  litWords,
  type Shadow,
  shadowsAt,
  sunLevel,
  sunlitShare,
} from '@/domain/influences';
import type { Bed } from '@/domain/types';
import { paintBed, plotShape, type Scene, type SceneNode, shapePath, useMapStore } from '@/map';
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
        : shadowsOnPlot({ layout, nodes }, month, hour),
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

/** The beds in two flat colours, sun and shade, and the same shadows on the ground between them. */
function shadowsOnPlot({ layout, nodes }: Drawn, month: number, hour: number): SceneNode[] {
  const date = midMonth(month);
  const shadows = shadowsAt(layout, date, hour);
  const soils = layout.beds.map((bed) => paintBed(bed, shadows ? sunInks.full : sunInks.shade));
  const plates = layout.beds.flatMap((bed) =>
    plateOf(bed, nodes).map((plate) => ({
      ...plate,
      spoken: litWords(sunlitShare(bed, layout, date, hour)),
    })),
  );
  if (!shadows) return [...soils, ...plates];
  const [thin, dense] = [true, false].map((isThin) =>
    pathOf(shadows.filter((s) => s.isThin === isThin)),
  ) as [string, string];
  const onGround = (
    <OnGround within={shapePath(plotShape(layout.plot))} thin={thin} dense={dense} />
  );
  const onBeds = (
    <OnBeds
      within={outlinesOf(soils)}
      // Those with boards have no line round their soil.
      lines={outlinesOf(soils.filter((soil) => 'keyLine' in soil))}
      thin={thin}
      dense={dense}
    />
  );
  return [
    { key: 'sun:ground', band: 'areas', type: 'custom', content: onGround },
    ...soils,
    { key: 'sun:beds', band: 'beds', type: 'custom', content: onBeds },
    ...plates,
  ];
}

const outlinesOf = (soils: readonly SceneNode[]): string =>
  soils.map((soil) => (soil.type === 'shape' ? shapePath(soil.shape) : '')).join('');

const pathOf = (shadows: readonly Shadow[]): string =>
  shadows
    .flatMap((s) => s.outlines)
    .map((ring) => `M${ring.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join('L')}Z`)
    .join('');

/** Paths in world centimetres. The shadows are cut off at the edge of the first. */
interface ShadeProps {
  within: string;
  thin: string;
  dense: string;
}

/** The flat tone that every shadow on the plan has. */
function OnGround({ within, thin, dense }: ShadeProps) {
  const clip = useId();
  return (
    <g clipPath={`url(#${clip})`} fill="var(--map-shadow)">
      <clipPath id={clip}>
        <path d={within} />
      </clipPath>
      <path d={thin} opacity={0.4} />
      <path d={dense} />
    </g>
  );
}

/** Flat shade, and lines of it where some of the sun comes through between the branches. */
function OnBeds({ within, lines, thin, dense }: ShadeProps & { lines: string }) {
  const [clip, hatch] = [useId(), useId()];
  const turn = useMapStore((s) => s.turn);
  return (
    <>
      <clipPath id={clip}>
        <path d={within} />
      </clipPath>
      <pattern
        id={hatch}
        patternUnits="userSpaceOnUse"
        width={15}
        height={15}
        // They lean the same way as in the key, whichever way the map is turned.
        patternTransform={`rotate(${45 - turn})`}
      >
        <path d="M0 0H5V15H0Z" fill={sunInks.shade} />
      </pattern>
      <g clipPath={`url(#${clip})`}>
        <path d={thin} fill={`url(#${hatch})`} />
        <path d={dense} fill={sunInks.shade} />
      </g>
      <path className="map-key" d={lines} fill="none" />
    </>
  );
}
