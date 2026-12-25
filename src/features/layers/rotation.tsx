/** The layer "Rotation": the families that each bed has in a season, and those it had before. */
import { type ReactNode, useId, useMemo } from 'react';
import { useLayout } from '@/db';
import { isFromPlanting } from '@/domain/condition';
import { bounds, localBedShape, outline, regionToWorld } from '@/domain/geometry';
import { treesIn } from '@/domain/influences';
import { rotationGroups } from '@/domain/rotation';
import type { Bed, ISODate, RotationGroup } from '@/domain/types';
import {
  blankBed,
  LABEL_PX,
  LabelMark,
  labelWidth,
  type MapLayer,
  type MapTurn,
  type MarkNode,
  PlateMark,
  paintBed,
  type Scene,
  type SceneNode,
  shapePath,
  soilOf,
  useMapStore,
  writePlate,
} from '@/map';
import { MapKey, MapKeyItem } from '@/ui/MapKey';
import { useDrawnDate, useGrown, useKnown, useLedger } from './data';
import {
  type Families,
  familiesOn,
  familyWords,
  lettersOf,
  namesOf,
  presentIn,
} from './model/families';

const fillOf = (group: RotationGroup) => `var(--rot-${group})`;

/** By bed. A bed of trees has what stays there among its families. */
function useFamilies(
  layout: Pick<Scene['layout'], 'beds' | 'trees'> | null | undefined,
  date: ISODate,
): ReadonlyMap<string, Families> | undefined {
  const known = useKnown();
  const grown = useGrown();
  const ledger = useLedger(layout?.beds, grown);
  return useMemo(() => {
    if (!layout || !known || !grown || !ledger) return undefined;
    const plantings = grown.map(({ planting }) => planting);
    // A green manure that was added as a planting is among those.
    const amendments = ledger.filter((line) => !isFromPlanting(line));
    const ctx = { ...known, crops: known.catalogue.crop, plantings, amendments };
    return new Map(
      layout.beds.map((bed) => {
        const families = familiesOn(bed.id, ctx, date);
        const hasTrees = treesIn(bed, layout.trees).length > 0;
        const now = hasTrees ? [...new Set([...families.now, 'perennial' as const])] : families.now;
        return [bed.id, { ...families, now }];
      }),
    );
  }, [layout, known, grown, ledger, date]);
}

function useNodes({ layout, nodes, date }: Scene) {
  const families = useFamilies(layout, date);
  const turn = useMapStore((s) => s.turn);
  return useMemo(() => {
    if (!families) return [];
    return layout.beds.flatMap((bed): SceneNode[] => {
      const grew = families.get(bed.id);
      if (!grew) return [];
      const { now, before } = grew;
      const [first] = now;
      const label = lettersOf(before);
      const words = {
        spoken: familyWords(grew),
        ...(label && { cornerPx: { w: labelWidth(label) + EDGE_PX, h: LABEL_PX + EDGE_PX } }),
      };
      return [
        ...(first
          ? [
              paintBed(bed, fillOf(first)),
              ...stripes(bed, now),
              ...writePlate({ nodes }, bed, {
                ...words,
                text: namesOf(now),
                short: lettersOf(now),
                shortest: lettersOf([first]),
              }),
            ]
          : blankBed({ nodes }, bed, words)),
        ...(label ? [lastYear(bed, label, turn)] : []),
      ];
    });
  }, [families, layout, nodes, turn]);
}

/** Families that share a bed, side by side along it. The first has given the bed its colour. */
function stripes(bed: Bed, groups: readonly RotationGroup[]): SceneNode[] {
  if (groups.length < 2) return [];
  const box = bounds(localBedShape(bed.shape));
  const isLong = box.w >= box.h;
  const size = (isLong ? box.w : box.h) / groups.length;
  const parts = groups.map((group, i) => ({
    fill: fillOf(group),
    d: shapePath(
      regionToWorld(
        bed.shape,
        isLong
          ? { type: 'rect', x: box.x + size * i, y: box.y, w: size, h: box.h }
          : { type: 'rect', x: box.x, y: box.y + size * i, w: box.w, h: size },
      ),
    ),
  }));
  const content = <Stripes within={shapePath(soilOf(bed))} parts={parts} />;
  return [{ key: `rotation:${bed.id}`, band: 'beds', type: 'custom', content }];
}

/** Paths in world centimetres. Nothing shows outside the first. */
function Stripes({ within, parts }: { within: string; parts: { fill: string; d: string }[] }) {
  const clip = useId();
  return (
    <>
      <clipPath id={clip}>
        <path d={within} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {parts.map(({ fill, d }) => (
          <path key={fill} d={d} fill={fill} />
        ))}
      </g>
      <path className="map-key" d={within} fill="none" />
    </>
  );
}

/** Between a label and the edge of the soil. */
const EDGE_PX = 3;

/** A plant label at the foot of a bed, on the right as the map is turned. */
function lastYear(bed: Bed, text: string, turn: MapTurn): MarkNode {
  const [w, h] = [labelWidth(text), LABEL_PX];
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const seen = outline(soilOf(bed)).map((at) => ({
    at,
    right: at.x * cos - at.y * sin,
    down: at.x * sin + at.y * cos,
  }));
  const corner = seen.reduce((a, b) => (b.right + b.down > a.right + a.down ? b : a));
  const span = (side: 'right' | 'down') =>
    Math.max(...seen.map((p) => p[side])) - Math.min(...seen.map((p) => p[side]));
  // There has to be room for the plate of the bed beside it, or over it.
  const [across, down] = [span('right'), span('down')];
  const beside = Math.min((w + h) / across, (h + h) / down);
  return {
    key: `rotation:${bed.id}:before`,
    band: 'badges',
    type: 'mark',
    at: corner.at,
    minZoom: Math.max((w + EDGE_PX) / across, (h + EDGE_PX) / down, beside),
    content: (
      <g transform={`translate(${-w / 2 - EDGE_PX} ${-h / 2 - EDGE_PX})`}>
        <LabelMark text={text} />
      </g>
    ),
  };
}

function Legend() {
  const families = useFamilies(useLayout(), useDrawnDate());
  if (!families) return null;
  const all = [...families.values()];
  const now = presentIn(all.map((bed) => bed.now));
  const before = presentIn(all.map((bed) => bed.before));
  if (now.length + before.length === 0) {
    return (
      <p className="text-small">
        Nothing is written down yet. Tap a bed and then Rotation, to add what grew there.
      </p>
    );
  }
  const letterOf = (group: RotationGroup) => rotationGroups[group].letter;
  return (
    <MapKey>
      {now.slice(0, 1).map((group) => (
        <MapKeyItem key="now" mark={<Sample of={<PlateMark text={letterOf(group)} />} />}>
          This season
        </MapKeyItem>
      ))}
      {before.slice(0, 1).map((group) => (
        <MapKeyItem key="before" mark={<Sample of={<LabelMark text={letterOf(group)} />} />}>
          The season before
        </MapKeyItem>
      ))}
      {now.map((group) => (
        <MapKeyItem key={group} fill={fillOf(group)} letter={letterOf(group)}>
          {rotationGroups[group].name}
        </MapKeyItem>
      ))}
      {/* These have no bed in their colour, only a label. */}
      {before
        .filter((group) => !now.includes(group))
        .map((group) => (
          <MapKeyItem key={group} mark={<Sample of={<LabelMark text={letterOf(group)} />} />}>
            {rotationGroups[group].name}
          </MapKeyItem>
        ))}
    </MapKey>
  );
}

/** A mark of the map, smaller, as it stands in the key. */
const Sample = ({ of: mark }: { of: ReactNode }) => (
  <svg aria-hidden className="size-4.5 shrink-0" viewBox="-12.5 -12.5 25 25">
    {mark}
  </svg>
);

const useLines: MapLayer['useLines'] = (layout, date) => {
  const families = useFamilies(layout, date);
  return useMemo(
    () => families && [...families].map(([bedId, grew]) => ({ bedId, words: familyWords(grew) })),
    [families],
  );
};

export const rotation: MapLayer = {
  id: 'rotation',
  order: 20,
  label: 'Rotation',
  useNodes,
  Legend,
  useLines,
};
